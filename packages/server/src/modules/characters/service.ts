import { randomUUID } from 'node:crypto';
import {
  MOUSE_LAYOUT,
  addEntry,
  creatureInfo,
  creatureState,
  resolveCreatureStrSave,
  rollCreatureVariant,
  giveShare as rulesGiveShare,
  hirelingNames,
  payWages as rulesPayWages,
  recruitHirelings as rulesRecruitHirelings,
  rollHireling,
  castSpell as rulesCastSpell,
  rechargeSpell as rulesRechargeSpell,
  resolveMiscast as rulesResolveMiscast,
  rollSpellLoot,
  spellItem,
  srd,
  applyDamage as rulesApplyDamage,
  cryptoRng,
  fullRest,
  longRest,
  markUsage as rulesMarkUsage,
  moveEntry as rulesMoveEntry,
  removeEntry as rulesRemoveEntry,
  giveEntry as rulesGiveEntry,
  resolveStrSave as rulesResolveStrSave,
  shortRest,
  validateInventory,
  wornArmour,
  type AnySlotId,
  type Attribute,
  type CreatureInfo,
  type InventoryEntry,
  type SlotLayout,
  type MouseState,
  type Result,
} from '@mausritter/rules';
import {
  campaignChannel,
  type CharacterSheetDto,
  type CharacterSummaryDto,
  type CampaignEvent,
  PORTRAIT_LIMITS,
} from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import type { Db } from '../../db/client';
import { fail } from '../../errors';
import { findMember, appendLog } from '../campaigns/repo';
import { deleteAsset, putAsset } from '../../assets/store';
import { sniffImage } from '../../assets/image';
import type { Member } from '../campaigns/policy';
import { canCharacter } from './policy';
import { layoutFor, toSheetDto, toSummaryDto } from './projections';
import * as repo from './repo';
import { recordPips } from '../purse/ledger';

type Ref = { campaignId: string; characterId: string };

const newId = () => randomUUID();

async function notify(
  ctx: AuthedCtx,
  campaignId: string,
  event: CampaignEvent,
  audience: 'all' | 'gm' = 'all',
) {
  try {
    await ctx.realtime.publish(campaignChannel(campaignId, audience), event);
  } catch (e) {
    console.error('realtime publish failed', { campaignId, type: event.type, error: String(e) });
  }
}

function unwrapRule<T>(result: Result<T, { code: string }>): T {
  if (!result.ok) {
    const { code, ...details } = result.error;
    return fail('RULE_VIOLATION', { rule: code, details });
  }
  return result.value;
}

/** Structural invariants are re-checked before every write (docs/rebuild/04 §3). */
function assertValidInventory(state: MouseState, layout: SlotLayout = MOUSE_LAYOUT) {
  const problems = validateInventory(state.inventory, { layout, level: state.level });
  if (problems.length > 0) fail('RULE_VIOLATION', { rule: problems[0]!.code, details: { problems } });
}

async function sheetFor(db: Db, row: repo.CharacterRow, member: Member, ownerName?: string | null) {
  return toSheetDto(
    row,
    ownerName !== undefined ? ownerName : await repo.ownerName(db, row.ownerUserId),
    member,
    await repo.employerOf(db, row),
  );
}

async function requireMember(
  ctx: AuthedCtx,
  conn: Parameters<typeof findMember>[0],
  campaignId: string,
): Promise<Member> {
  return (await findMember(conn, campaignId, ctx.userId)) ?? fail('NOT_FOUND');
}

type Mutation<X> = {
  state?: MouseState;
  columns?: Partial<Omit<repo.CharacterRow, 'id' | 'campaignId' | 'version' | 'createdAt' | 'updatedAt'>>;
  log: { type: string; payload?: Record<string, unknown> };
  extra: X;
};

/**
 * The single write path for a character: lock → policy → (version) → rules → validate → save → log;
 * notify after commit. Intent commands omit expectedVersion and apply to the latest state.
 */
async function mutate<X>(
  ctx: AuthedCtx,
  ref: Ref,
  expectedVersion: number | undefined,
  fn: (row: repo.CharacterRow, state: MouseState, member: Member) => Mutation<X>,
): Promise<{ sheet: CharacterSheetDto; extra: X }> {
  const now = ctx.now();
  const result = await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, ref.campaignId);
    const row = (await repo.lockCharacter(tx, ref.campaignId, ref.characterId)) ?? fail('NOT_FOUND');
    if (!canCharacter.view(member, row)) fail('NOT_FOUND');
    if (!canCharacter.edit(member, row)) fail('FORBIDDEN');
    if (expectedVersion !== undefined && row.version !== expectedVersion) {
      fail('VERSION_CONFLICT', { currentVersion: row.version });
    }
    const change = fn(row, repo.rowToState(row), member);
    if (change.state) assertValidInventory(change.state, layoutFor(row.kind));
    const updated = await repo.updateCharacter(tx, row.id, {
      ...(change.state ? repo.stateToColumns(change.state) : {}),
      ...change.columns,
      version: row.version + 1,
      updatedAt: now,
    });
    // Pips edited directly on the sheet still show in the ledger, so it always adds up to the purse.
    if (updated.pips !== row.pips)
      await recordPips(tx, {
        campaignId: ref.campaignId,
        characterId: row.id,
        kind: 'adjust',
        delta: updated.pips - row.pips,
        purseAfter: updated.pips,
        actorUserId: ctx.userId,
        at: now,
      });
    const logId = await appendLog(tx, {
      campaignId: ref.campaignId,
      actorUserId: ctx.userId,
      type: change.log.type,
      payload: { characterId: row.id, ...change.log.payload },
      // Creature sheets are GM prep: their changes are logged for GMs only.
      visibility: row.kind === 'npc' ? 'gm' : 'all',
      at: now,
    });
    return { updated, member, extra: change.extra, logId };
  });
  const audience = result.updated.kind === 'npc' ? 'gm' : 'all';
  await notify(
    ctx,
    ref.campaignId,
    {
      type: 'character.updated',
      campaignId: ref.campaignId,
      characterId: result.updated.id,
      version: result.updated.version,
    },
    audience,
  );
  await notify(
    ctx,
    ref.campaignId,
    { type: 'log.appended', campaignId: ref.campaignId, id: result.logId },
    audience,
  );
  return { sheet: await sheetFor(ctx.db, result.updated, result.member), extra: result.extra };
}

// ---------- Queries

export async function listCharacters(ctx: AuthedCtx, campaignId: string): Promise<CharacterSummaryDto[]> {
  const member = await requireMember(ctx, ctx.db, campaignId);
  return (await repo.listCharacters(ctx.db, campaignId))
    .filter(({ row }) => canCharacter.view(member, row))
    .map(({ row, ownerName }) => toSummaryDto(row, ownerName, member));
}

export async function getCharacter(ctx: AuthedCtx, ref: Ref): Promise<CharacterSheetDto> {
  const member = await requireMember(ctx, ctx.db, ref.campaignId);
  const found = (await repo.getCharacter(ctx.db, ref.campaignId, ref.characterId)) ?? fail('NOT_FOUND');
  if (!canCharacter.view(member, found.row)) fail('NOT_FOUND');
  return sheetFor(ctx.db, found.row, member, found.ownerName);
}

// ---------- Commands

export async function createCharacter(
  ctx: AuthedCtx,
  input: {
    campaignId: string;
    name: string;
    background: string | null;
    birthsign: string | null;
    disposition: string | null;
    coat: string | null;
    physicalDetail: string | null;
    state: MouseState;
    hirelings: string[];
  },
): Promise<CharacterSheetDto> {
  const now = ctx.now();
  assertValidInventory(input.state);
  const { row, member } = await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, input.campaignId);
    if (!canCharacter.create(member)) fail('FORBIDDEN');
    const row = await repo.insertCharacter(tx, {
      campaignId: input.campaignId,
      ownerUserId: ctx.userId,
      name: input.name,
      background: input.background,
      birthsign: input.birthsign,
      disposition: input.disposition,
      coat: input.coat,
      physicalDetail: input.physicalDetail,
      hirelings: input.hirelings,
      ...repo.stateToColumns(input.state),
      createdAt: now,
      updatedAt: now,
    });
    await appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'character.created',
      payload: { characterId: row.id, name: row.name },
      at: now,
    });
    return { row, member };
  });
  await notify(ctx, input.campaignId, { type: 'characters.changed', campaignId: input.campaignId });
  return sheetFor(ctx.db, row, member);
}

export async function updateDetails(
  ctx: AuthedCtx,
  input: Ref & {
    expectedVersion: number;
    name?: string;
    background?: string | null;
    birthsign?: string | null;
    disposition?: string | null;
    coat?: string | null;
    physicalDetail?: string | null;
    hirelings?: string[];
    notes?: string;
    gmNotes?: string;
  },
) {
  const { sheet } = await mutate(ctx, input, input.expectedVersion, (_row, _state, member) => {
    if (input.gmNotes !== undefined && !canCharacter.editGmNotes(member)) fail('FORBIDDEN');
    const columns: Mutation<null>['columns'] = {};
    for (const key of [
      'name',
      'background',
      'birthsign',
      'disposition',
      'coat',
      'physicalDetail',
      'hirelings',
      'notes',
      'gmNotes',
    ] as const) {
      if (input[key] !== undefined) (columns as Record<string, unknown>)[key] = input[key];
    }
    return {
      columns,
      log: { type: 'character.details', payload: { fields: Object.keys(columns) } },
      extra: null,
    };
  });
  return sheet;
}

export async function setStats(
  ctx: AuthedCtx,
  input: Ref & {
    expectedVersion: number;
    attributes?: MouseState['attributes'];
    hp?: MouseState['hp'];
    pips?: number;
    xp?: number;
    level?: number;
    status?: MouseState['status'];
  },
) {
  const { sheet } = await mutate(ctx, input, input.expectedVersion, (_row, state) => {
    const next: MouseState = {
      ...state,
      ...(input.attributes ? { attributes: input.attributes } : {}),
      ...(input.hp ? { hp: input.hp } : {}),
      ...(input.pips !== undefined ? { pips: input.pips } : {}),
      ...(input.xp !== undefined ? { xp: input.xp } : {}),
      ...(input.level !== undefined ? { level: input.level } : {}),
      ...(input.status ? { status: input.status } : {}),
    };
    return {
      state: next,
      log: {
        type: 'character.stats',
        payload: {
          fields: Object.keys(input).filter(
            (k) => !['campaignId', 'characterId', 'expectedVersion'].includes(k),
          ),
        },
      },
      extra: null,
    };
  });
  return sheet;
}

export async function applyDamage(ctx: AuthedCtx, input: Ref & { amount: number; useArmour: boolean }) {
  const { sheet, extra } = await mutate(ctx, input, undefined, (row, state) => {
    // Creatures have natural armour (BEAST-1) on top of anything they wear.
    const armour = (row.creature?.armour ?? 0) + wornArmour(state);
    const outcome = rulesApplyDamage(state, input.amount, input.useArmour ? armour : 0);
    const { state: next, ...summary } = outcome;
    return {
      state: next,
      log: { type: 'character.damaged', payload: { amount: input.amount, ...summary } },
      extra: summary,
    };
  });
  return { sheet, outcome: extra };
}

export async function resolveStrSave(ctx: AuthedCtx, input: Ref & { passed: boolean }) {
  const { sheet } = await mutate(ctx, input, undefined, (row, state) => ({
    // BEAST-2: a creature's own critical damage replaces Injured and incapacitation.
    state: row.creature
      ? resolveCreatureStrSave(state, input.passed, row.creature.critical, newId, layoutFor(row.kind))
      : rulesResolveStrSave(state, input.passed, newId, state.level, layoutFor(row.kind)),
    log: {
      type: 'character.str-save',
      payload: { passed: input.passed, critical: !input.passed ? (row.creature?.critical ?? null) : null },
    },
    extra: null,
  }));
  return sheet;
}

export async function rest(
  ctx: AuthedCtx,
  input: Ref & { kind: 'short' | 'long' | 'full'; attribute?: Attribute },
) {
  const rng = cryptoRng();
  const { sheet, extra } = await mutate(ctx, input, undefined, (_row, state) => {
    const outcome = unwrapRule(
      input.kind === 'short'
        ? shortRest(state, rng)
        : input.kind === 'long'
          ? longRest(state, rng, input.attribute)
          : fullRest(state),
    );
    return {
      state: outcome.state,
      log: {
        type: 'character.rest',
        payload: {
          kind: input.kind,
          roll: outcome.roll,
          restored: outcome.restored,
          attribute: outcome.attribute,
        },
      },
      extra: { roll: outcome.roll, restored: outcome.restored },
    };
  });
  return { sheet, ...extra };
}

type NewEntry =
  | Omit<Extract<InventoryEntry, { kind: 'item' }>, 'id' | 'slots'>
  | {
      kind: 'condition';
      conditionKey: Extract<InventoryEntry, { kind: 'condition' }>['conditionKey'];
      label?: string;
    };

export async function addInventoryEntry(
  ctx: AuthedCtx,
  input: Ref & { entry: NewEntry; slots: AnySlotId[] },
) {
  const { sheet } = await mutate(ctx, input, undefined, (row, state) => {
    const entry = { ...input.entry, id: newId(), slots: input.slots } as InventoryEntry;
    const inventory = unwrapRule(
      addEntry(state.inventory, entry, { layout: layoutFor(row.kind), level: state.level }),
    );
    return {
      state: { ...state, inventory },
      log: { type: 'inventory.added', payload: { entryId: entry.id, kind: entry.kind } },
      extra: null,
    };
  });
  return sheet;
}

/**
 * INV-GIVE-1: hand an item to another character of the campaign. The giver's player or a GM may do it; the
 * receiver must be a sheet the member can see (players never reach creature sheets).
 */
export async function giveInventoryEntry(
  ctx: AuthedCtx,
  input: Ref & { entryId: string; toCharacterId: string },
): Promise<CharacterSheetDto> {
  if (input.toCharacterId === input.characterId)
    fail('RULE_VIOLATION', { rule: 'SAME_CHARACTER', details: {} });
  const now = ctx.now();
  const result = await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, input.campaignId);
    const locked = new Map<string, repo.CharacterRow>();
    // A fixed lock order, so two crossing gifts can't deadlock.
    for (const id of [input.characterId, input.toCharacterId].sort())
      locked.set(id, (await repo.lockCharacter(tx, input.campaignId, id)) ?? fail('NOT_FOUND'));
    const from = locked.get(input.characterId)!;
    const to = locked.get(input.toCharacterId)!;
    if (!canCharacter.view(member, from) || !canCharacter.view(member, to)) fail('NOT_FOUND');
    if (!canCharacter.edit(member, from)) fail('FORBIDDEN');
    const fromState = repo.rowToState(from);
    const toState = repo.rowToState(to);
    const moved = unwrapRule(
      rulesGiveEntry(
        fromState.inventory,
        toState.inventory,
        input.entryId,
        { layout: layoutFor(to.kind), level: toState.level },
        newId,
      ),
    );
    const nextFrom = { ...fromState, inventory: moved.from };
    const nextTo = { ...toState, inventory: moved.to };
    assertValidInventory(nextFrom, layoutFor(from.kind));
    assertValidInventory(nextTo, layoutFor(to.kind));
    const savedFrom = await repo.updateCharacter(tx, from.id, {
      ...repo.stateToColumns(nextFrom),
      version: from.version + 1,
      updatedAt: now,
    });
    const savedTo = await repo.updateCharacter(tx, to.id, {
      ...repo.stateToColumns(nextTo),
      version: to.version + 1,
      updatedAt: now,
    });
    const hidden = from.kind === 'npc' || to.kind === 'npc';
    const logId = await appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'inventory.given',
      payload: {
        characterId: from.id,
        toName: to.name,
        item: moved.entry.kind === 'item' ? moved.entry.name : '',
      },
      visibility: hidden ? 'gm' : 'all',
      at: now,
    });
    return { member, savedFrom, savedTo, logId, audience: hidden ? ('gm' as const) : ('all' as const) };
  });
  for (const row of [result.savedFrom, result.savedTo])
    await notify(
      ctx,
      input.campaignId,
      { type: 'character.updated', campaignId: input.campaignId, characterId: row.id, version: row.version },
      row.kind === 'npc' ? 'gm' : 'all',
    );
  await notify(
    ctx,
    input.campaignId,
    { type: 'log.appended', campaignId: input.campaignId, id: result.logId },
    result.audience,
  );
  return sheetFor(ctx.db, result.savedFrom, result.member);
}

export async function moveInventoryEntry(ctx: AuthedCtx, input: Ref & { entryId: string; to: AnySlotId[] }) {
  const { sheet } = await mutate(ctx, input, undefined, (row, state) => {
    const inventory = unwrapRule(
      rulesMoveEntry(state.inventory, input.entryId, input.to, {
        layout: layoutFor(row.kind),
        level: state.level,
      }),
    );
    return {
      state: { ...state, inventory },
      log: { type: 'inventory.moved', payload: { entryId: input.entryId, to: input.to } },
      extra: null,
    };
  });
  return sheet;
}

export async function removeInventoryEntry(ctx: AuthedCtx, input: Ref & { entryId: string }) {
  const { sheet } = await mutate(ctx, input, undefined, (_row, state) => {
    const inventory = unwrapRule(rulesRemoveEntry(state.inventory, input.entryId));
    return {
      state: { ...state, inventory },
      log: { type: 'inventory.removed', payload: { entryId: input.entryId } },
      extra: null,
    };
  });
  return sheet;
}

export async function markInventoryUsage(ctx: AuthedCtx, input: Ref & { entryId: string; delta: number }) {
  const { sheet } = await mutate(ctx, input, undefined, (_row, state) => {
    const { doc, depleted } = unwrapRule(rulesMarkUsage(state.inventory, input.entryId, input.delta));
    return {
      state: { ...state, inventory: doc },
      log: { type: 'inventory.usage', payload: { entryId: input.entryId, delta: input.delta, depleted } },
      extra: null,
    };
  });
  return sheet;
}

export async function deleteCharacter(ctx: AuthedCtx, ref: Ref): Promise<{ ok: true }> {
  const now = ctx.now();
  await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, ref.campaignId);
    const row = (await repo.lockCharacter(tx, ref.campaignId, ref.characterId)) ?? fail('NOT_FOUND');
    if (!canCharacter.edit(member, row)) fail('FORBIDDEN');
    await repo.deleteCharacter(tx, row.id);
    if (row.portraitAssetId) await deleteAsset(tx, row.portraitAssetId);
    await appendLog(tx, {
      campaignId: ref.campaignId,
      actorUserId: ctx.userId,
      type: 'character.deleted',
      payload: { characterId: row.id, name: row.name },
      at: now,
    });
  });
  await notify(ctx, ref.campaignId, { type: 'characters.changed', campaignId: ref.campaignId });
  return { ok: true };
}

// ---------- Portraits (docs/design/portraits.md)

/**
 * Replaces (or, with `file: null`, removes) the portrait. Owner or GM, like any other edit. The bytes are checked
 * here, never trusted from the client: PNG, JPEG or WebP by signature, size and dimensions within PORTRAIT_LIMITS.
 * The previous image is deleted, so a character holds at most one portrait asset.
 */
async function changePortrait(ctx: AuthedCtx, ref: Ref, file: File | null): Promise<CharacterSheetDto> {
  let bytes: Uint8Array | null = null;
  let info: ReturnType<typeof sniffImage> = null;
  if (file) {
    bytes = new Uint8Array(await file.arrayBuffer());
    info = sniffImage(bytes);
    if (
      !info ||
      bytes.byteLength > PORTRAIT_LIMITS.bytes ||
      Math.max(info.width, info.height) > PORTRAIT_LIMITS.maxSide
    ) {
      fail('PORTRAIT_RULE', { rule: 'BAD_IMAGE' });
    }
  }
  const now = ctx.now();
  const result = await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, ref.campaignId);
    const row = (await repo.lockCharacter(tx, ref.campaignId, ref.characterId)) ?? fail('NOT_FOUND');
    if (!canCharacter.view(member, row)) fail('NOT_FOUND');
    if (!canCharacter.edit(member, row)) fail('FORBIDDEN');
    const stored =
      bytes && info
        ? await putAsset(
            tx,
            {
              campaignId: ref.campaignId,
              uploaderUserId: ctx.userId,
              contentType: info.contentType,
              width: info.width,
              height: info.height,
              bytes,
            },
            ctx.blobs,
          )
        : null;
    const updated = await repo.updateCharacter(tx, row.id, {
      portraitAssetId: stored?.id ?? null,
      version: row.version + 1,
      updatedAt: now,
    });
    if (row.portraitAssetId) await deleteAsset(tx, row.portraitAssetId);
    return { updated, member };
  });
  await notify(
    ctx,
    ref.campaignId,
    {
      type: 'character.updated',
      campaignId: ref.campaignId,
      characterId: result.updated.id,
      version: result.updated.version,
    },
    result.updated.kind === 'npc' ? 'gm' : 'all',
  );
  return sheetFor(ctx.db, result.updated, result.member);
}

export const setPortrait = (ctx: AuthedCtx, input: Ref & { file: File }) =>
  changePortrait(ctx, input, input.file);
export const removePortrait = (ctx: AuthedCtx, ref: Ref) => changePortrait(ctx, ref, null);

// ---------- Magic (docs/rules/magic.md)

export async function castSpell(
  ctx: AuthedCtx,
  input: Ref & { entryId: string; power: number; dice?: number[] },
) {
  const rng = cryptoRng();
  const { sheet, extra } = await mutate(ctx, input, undefined, (row, state) => {
    const { state: next, ...outcome } = unwrapRule(
      rulesCastSpell(
        state,
        { entryId: input.entryId, power: input.power, dice: input.dice },
        rng,
        newId,
        layoutFor(row.kind),
      ),
    );
    return {
      state: next,
      log: {
        type: 'character.cast',
        payload: { ...outcome, physical: Boolean(input.dice) },
      },
      extra: { ...outcome, dice: [...outcome.dice], wilDamageDice: [...outcome.wilDamageDice] },
    };
  });
  return { sheet, outcome: extra };
}

export async function resolveMiscast(ctx: AuthedCtx, input: Ref & { passed: boolean }) {
  const { sheet } = await mutate(ctx, input, undefined, (row, state) => ({
    state: rulesResolveMiscast(state, input.passed, newId, layoutFor(row.kind)),
    log: { type: 'character.miscast-save', payload: { passed: input.passed } },
    extra: null,
  }));
  return sheet;
}

export async function rechargeSpell(ctx: AuthedCtx, input: Ref & { entryId: string }) {
  const { sheet } = await mutate(ctx, input, undefined, (_row, state) => {
    const spell = state.inventory.entries.find((e) => e.id === input.entryId);
    return {
      state: unwrapRule(rulesRechargeSpell(state, input.entryId)),
      log: {
        type: 'character.spell-recharged',
        payload: { spellName: spell?.kind === 'item' ? spell.name : null },
      },
      extra: null,
    };
  });
  return sheet;
}

export async function addSpell(ctx: AuthedCtx, input: Ref & { spellKey: string | null }) {
  const rng = cryptoRng();
  const { sheet, extra } = await mutate(ctx, input, undefined, (row, state) => {
    const picked =
      input.spellKey === null
        ? rollSpellLoot(rng)
        : {
            roll: null,
            spell: srd.SPELLS_BY_KEY.get(input.spellKey) ?? fail('RULE_VIOLATION', { rule: 'UNKNOWN_SPELL' }),
          };
    const inventory = unwrapRule(
      addEntry(state.inventory, spellItem(picked.spell, newId()), {
        layout: layoutFor(row.kind),
        level: state.level,
      }),
    );
    return {
      state: { ...state, inventory },
      log: {
        type: 'character.spell-found',
        payload: { spellName: picked.spell.name, roll: picked.roll },
      },
      extra: { spell: { key: picked.spell.key, name: picked.spell.name }, roll: picked.roll },
    };
  });
  return { sheet, ...extra };
}

// ---------- Hirelings (docs/rules/hirelings.md)

/** HIRE-1/2: search a settlement for hirelings and hire up to `want` of those available. */
export async function recruitHirelings(
  ctx: AuthedCtx,
  input: Ref & { type: string; method: 'pay' | 'save'; physicalSave?: boolean; want: number },
) {
  const rng = cryptoRng();
  const now = ctx.now();
  const result = await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, input.campaignId);
    const employer = (await repo.lockCharacter(tx, input.campaignId, input.characterId)) ?? fail('NOT_FOUND');
    if (!canCharacter.edit(member, employer)) fail('FORBIDDEN');
    if (employer.kind !== 'mouse') fail('RULE_VIOLATION', { rule: 'NOT_AN_EMPLOYER' });
    const outcome = unwrapRule(
      rulesRecruitHirelings(
        repo.rowToState(employer),
        { typeKey: input.type, method: input.method, want: input.want, physicalSave: input.physicalSave },
        rng,
      ),
    );
    const updated = await repo.updateCharacter(tx, employer.id, {
      ...repo.stateToColumns(outcome.employer),
      version: employer.version + 1,
      updatedAt: now,
    });
    if (updated.pips !== employer.pips)
      await recordPips(tx, {
        campaignId: input.campaignId,
        characterId: employer.id,
        kind: 'recruit',
        delta: updated.pips - employer.pips,
        purseAfter: updated.pips,
        actorUserId: ctx.userId,
        at: now,
      });
    const hired: { id: string; name: string }[] = [];
    for (const name of hirelingNames(outcome.type, outcome.hired)) {
      const row = await repo.insertCharacter(tx, {
        campaignId: input.campaignId,
        ownerUserId: employer.ownerUserId,
        kind: 'hireling',
        employerId: employer.id,
        hirelingType: outcome.type.key,
        wage: outcome.type.wage,
        name,
        ...repo.stateToColumns(rollHireling(rng)),
        createdAt: now,
        updatedAt: now,
      });
      hired.push({ id: row.id, name: row.name });
    }
    const logId = await appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'hireling.recruited',
      payload: {
        characterId: employer.id,
        typeName: outcome.type.name,
        method: outcome.method,
        paid: outcome.paid,
        saveRoll: outcome.saveRoll,
        success: outcome.success,
        available: outcome.available,
        hired: hired.length,
      },
      at: now,
    });
    return { updated, member, outcome, hired, logId };
  });
  await notify(ctx, input.campaignId, {
    type: 'character.updated',
    campaignId: input.campaignId,
    characterId: result.updated.id,
    version: result.updated.version,
  });
  if (result.hired.length)
    await notify(ctx, input.campaignId, { type: 'characters.changed', campaignId: input.campaignId });
  await notify(ctx, input.campaignId, {
    type: 'log.appended',
    campaignId: input.campaignId,
    id: result.logId,
  });
  const { outcome } = result;
  return {
    employer: await sheetFor(ctx.db, result.updated, result.member),
    outcome: {
      typeName: outcome.type.name,
      method: outcome.method,
      paid: outcome.paid,
      saveRoll: outcome.saveRoll,
      success: outcome.success,
      available: outcome.available,
      hired: result.hired,
    },
  };
}

/** Locks a hireling and its employer (in id order, so concurrent payments can't deadlock) and pays from the employer. */
async function employerPays(
  ctx: AuthedCtx,
  ref: Ref,
  pay: (
    employer: MouseState,
    hireling: MouseState,
    wage: number,
  ) => Result<{ employer: MouseState; hireling?: MouseState; paid: number; xp: number }, { code: string }>,
  log: (paid: number, xp: number, hirelingName: string) => { type: string; payload: Record<string, unknown> },
) {
  const now = ctx.now();
  const result = await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, ref.campaignId);
    const peek = (await repo.getCharacter(tx, ref.campaignId, ref.characterId)) ?? fail('NOT_FOUND');
    if (!canCharacter.edit(member, peek.row)) fail('FORBIDDEN');
    if (peek.row.kind !== 'hireling' || !peek.row.employerId) fail('RULE_VIOLATION', { rule: 'NO_EMPLOYER' });
    const ids = [peek.row.id, peek.row.employerId!].sort();
    const locked = new Map<string, repo.CharacterRow>();
    for (const id of ids)
      locked.set(id, (await repo.lockCharacter(tx, ref.campaignId, id)) ?? fail('NOT_FOUND'));
    const hireling = locked.get(peek.row.id)!;
    const employer = locked.get(peek.row.employerId!)!;
    const change = unwrapRule(pay(repo.rowToState(employer), repo.rowToState(hireling), hireling.wage ?? 0));
    const updatedEmployer = await repo.updateCharacter(tx, employer.id, {
      ...repo.stateToColumns(change.employer),
      version: employer.version + 1,
      updatedAt: now,
    });
    const updatedHireling = change.hireling
      ? await repo.updateCharacter(tx, hireling.id, {
          ...repo.stateToColumns(change.hireling),
          version: hireling.version + 1,
          updatedAt: now,
        })
      : hireling;
    const entry = log(change.paid, change.xp, hireling.name);
    const kind = entry.type === 'hireling.wages' ? 'wages' : 'share';
    await recordPips(tx, {
      campaignId: ref.campaignId,
      characterId: employer.id,
      kind,
      delta: updatedEmployer.pips - employer.pips,
      purseAfter: updatedEmployer.pips,
      otherCharacterId: hireling.id,
      otherName: hireling.name,
      actorUserId: ctx.userId,
      at: now,
    });
    if (change.hireling && updatedHireling.pips !== hireling.pips)
      await recordPips(tx, {
        campaignId: ref.campaignId,
        characterId: hireling.id,
        kind: 'share-received',
        delta: updatedHireling.pips - hireling.pips,
        purseAfter: updatedHireling.pips,
        xp: change.xp,
        otherCharacterId: employer.id,
        otherName: employer.name,
        actorUserId: ctx.userId,
        at: now,
      });
    const logId = await appendLog(tx, {
      campaignId: ref.campaignId,
      actorUserId: ctx.userId,
      type: entry.type,
      payload: { characterId: employer.id, hirelingId: hireling.id, ...entry.payload },
      at: now,
    });
    return { member, updatedEmployer, updatedHireling, paid: change.paid, xp: change.xp, logId };
  });
  for (const row of [result.updatedEmployer, result.updatedHireling]) {
    await notify(ctx, ref.campaignId, {
      type: 'character.updated',
      campaignId: ref.campaignId,
      characterId: row.id,
      version: row.version,
    });
  }
  await notify(ctx, ref.campaignId, { type: 'log.appended', campaignId: ref.campaignId, id: result.logId });
  return {
    hireling: await sheetFor(ctx.db, result.updatedHireling, result.member),
    paid: result.paid,
    xp: result.xp,
  };
}

/** HIRE-4: the employer pays `days` of the hireling's wages. */
export function payWages(ctx: AuthedCtx, input: Ref & { days: number }) {
  return employerPays(
    ctx,
    input,
    (employer, _hireling, wage) => {
      const r = rulesPayWages(employer, wage, input.days);
      return r.ok ? { ok: true, value: { employer: r.value.employer, paid: r.value.paid, xp: 0 } } : r;
    },
    (paid, _xp, hirelingName) => ({
      type: 'hireling.wages',
      payload: { paid, days: input.days, hirelingName },
    }),
  );
}

/** HIRE-6: the employer gives the hireling a share of treasure; 1 XP per pip above the daily wage. */
export function giveShare(ctx: AuthedCtx, input: Ref & { pips: number }) {
  return employerPays(
    ctx,
    input,
    (employer, hireling, wage) => {
      const r = rulesGiveShare(employer, hireling, wage, input.pips);
      return r.ok ? { ok: true, value: { ...r.value, paid: input.pips } } : r;
    },
    (paid, xp, hirelingName) => ({ type: 'hireling.share', payload: { paid, xp, hirelingName } }),
  );
}

// ---------- Creature sheets (docs/rules/creatures.md)

/** BEAST-1/3: a creature sheet from the bestiary or a custom stat block. GM only; players never see it. */
export async function createCreature(
  ctx: AuthedCtx,
  input: {
    campaignId: string;
    creatureKey: string | null;
    name?: string;
    rollVariant: boolean;
    custom?: {
      kind: string;
      hp: number;
      str: number;
      dex: number;
      wil: number;
      armour: number;
      attacks?: string;
    };
  },
): Promise<CharacterSheetDto> {
  const now = ctx.now();
  let state: MouseState;
  let info: CreatureInfo;
  let name: string;
  if (input.creatureKey) {
    const creature =
      srd.CREATURES_BY_KEY.get(input.creatureKey) ?? fail('RULE_VIOLATION', { rule: 'UNKNOWN_CREATURE' });
    const variant = input.rollVariant ? rollCreatureVariant(cryptoRng(), creature).variant : null;
    state = creatureState(creature);
    info = creatureInfo(creature, variant);
    name = input.name ?? (variant?.name ? `${variant.name} (${creature.name})` : creature.name);
  } else {
    const c = input.custom ?? fail('RULE_VIOLATION', { rule: 'CUSTOM_STATS_REQUIRED' });
    state = creatureState(c);
    info = {
      key: null,
      kind: c.kind,
      armour: c.armour,
      attacks: c.attacks || null,
      critical: null,
      abilities: [],
      wants: null,
      warband: false,
      variant: null,
    };
    name = input.name ?? c.kind;
  }
  const { row, member, logId } = await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, input.campaignId);
    if (member.role !== 'gm') fail('FORBIDDEN');
    const row = await repo.insertCharacter(tx, {
      campaignId: input.campaignId,
      ownerUserId: ctx.userId,
      kind: 'npc',
      name: name.slice(0, 60),
      creature: info,
      ...repo.stateToColumns(state),
      createdAt: now,
      updatedAt: now,
    });
    const logId = await appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'character.creature',
      payload: { characterId: row.id, name: row.name, kind: info.kind },
      visibility: 'gm',
      at: now,
    });
    return { row, member, logId };
  });
  await notify(ctx, input.campaignId, { type: 'characters.changed', campaignId: input.campaignId }, 'gm');
  await notify(
    ctx,
    input.campaignId,
    { type: 'log.appended', campaignId: input.campaignId, id: logId },
    'gm',
  );
  return sheetFor(ctx.db, row, member);
}
