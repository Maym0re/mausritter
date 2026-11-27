import { randomUUID } from 'node:crypto';
import {
  MOUSE_LAYOUT,
  addEntry,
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
  resolveStrSave as rulesResolveStrSave,
  shortRest,
  validateInventory,
  wornArmour,
  type AnySlotId,
  type Attribute,
  type InventoryEntry,
  type MouseState,
  type Result,
} from '@mausritter/rules';
import {
  campaignChannel,
  type CharacterSheetDto,
  type CharacterSummaryDto,
  type CampaignEvent,
} from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import { fail } from '../../errors';
import { findMember, appendLog } from '../campaigns/repo';
import type { Member } from '../campaigns/policy';
import { canCharacter } from './policy';
import { toSheetDto, toSummaryDto } from './projections';
import * as repo from './repo';

type Ref = { campaignId: string; characterId: string };

const newId = () => randomUUID();

async function notify(ctx: AuthedCtx, campaignId: string, event: CampaignEvent) {
  try {
    await ctx.realtime.publish(campaignChannel(campaignId), event);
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
function assertValidInventory(state: MouseState) {
  const problems = validateInventory(state.inventory, { layout: MOUSE_LAYOUT, level: state.level });
  if (problems.length > 0) fail('RULE_VIOLATION', { rule: problems[0]!.code, details: { problems } });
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
    if (!canCharacter.edit(member, row)) fail('FORBIDDEN');
    if (expectedVersion !== undefined && row.version !== expectedVersion) {
      fail('VERSION_CONFLICT', { currentVersion: row.version });
    }
    const change = fn(row, repo.rowToState(row), member);
    if (change.state) assertValidInventory(change.state);
    const updated = await repo.updateCharacter(tx, row.id, {
      ...(change.state ? repo.stateToColumns(change.state) : {}),
      ...change.columns,
      version: row.version + 1,
      updatedAt: now,
    });
    const logId = await appendLog(tx, {
      campaignId: ref.campaignId,
      actorUserId: ctx.userId,
      type: change.log.type,
      payload: { characterId: row.id, ...change.log.payload },
      at: now,
    });
    return { updated, member, extra: change.extra, logId };
  });
  await notify(ctx, ref.campaignId, {
    type: 'character.updated',
    campaignId: ref.campaignId,
    characterId: result.updated.id,
    version: result.updated.version,
  });
  await notify(ctx, ref.campaignId, { type: 'log.appended', campaignId: ref.campaignId, id: result.logId });
  const owner = await repo.ownerName(ctx.db, result.updated.ownerUserId);
  return { sheet: toSheetDto(result.updated, owner, result.member), extra: result.extra };
}

// ---------- Queries

export async function listCharacters(ctx: AuthedCtx, campaignId: string): Promise<CharacterSummaryDto[]> {
  const member = await requireMember(ctx, ctx.db, campaignId);
  return (await repo.listCharacters(ctx.db, campaignId)).map(({ row, ownerName }) =>
    toSummaryDto(row, ownerName, member),
  );
}

export async function getCharacter(ctx: AuthedCtx, ref: Ref): Promise<CharacterSheetDto> {
  const member = await requireMember(ctx, ctx.db, ref.campaignId);
  const found = (await repo.getCharacter(ctx.db, ref.campaignId, ref.characterId)) ?? fail('NOT_FOUND');
  return toSheetDto(found.row, found.ownerName, member);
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
  return toSheetDto(row, await repo.ownerName(ctx.db, row.ownerUserId), member);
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
  const { sheet, extra } = await mutate(ctx, input, undefined, (_row, state) => {
    const outcome = rulesApplyDamage(state, input.amount, input.useArmour ? wornArmour(state) : 0);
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
  const { sheet } = await mutate(ctx, input, undefined, (_row, state) => ({
    state: rulesResolveStrSave(state, input.passed, newId),
    log: { type: 'character.str-save', payload: { passed: input.passed } },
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
  const { sheet } = await mutate(ctx, input, undefined, (_row, state) => {
    const entry = { ...input.entry, id: newId(), slots: input.slots } as InventoryEntry;
    const inventory = unwrapRule(
      addEntry(state.inventory, entry, { layout: MOUSE_LAYOUT, level: state.level }),
    );
    return {
      state: { ...state, inventory },
      log: { type: 'inventory.added', payload: { entryId: entry.id, kind: entry.kind } },
      extra: null,
    };
  });
  return sheet;
}

export async function moveInventoryEntry(ctx: AuthedCtx, input: Ref & { entryId: string; to: AnySlotId[] }) {
  const { sheet } = await mutate(ctx, input, undefined, (_row, state) => {
    const inventory = unwrapRule(
      rulesMoveEntry(state.inventory, input.entryId, input.to, { layout: MOUSE_LAYOUT, level: state.level }),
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

// ---------- Magic (docs/rules/magic.md)

export async function castSpell(
  ctx: AuthedCtx,
  input: Ref & { entryId: string; power: number; dice?: number[] },
) {
  const rng = cryptoRng();
  const { sheet, extra } = await mutate(ctx, input, undefined, (_row, state) => {
    const { state: next, ...outcome } = unwrapRule(
      rulesCastSpell(state, { entryId: input.entryId, power: input.power, dice: input.dice }, rng, newId),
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
  const { sheet } = await mutate(ctx, input, undefined, (_row, state) => ({
    state: rulesResolveMiscast(state, input.passed, newId),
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
  const { sheet, extra } = await mutate(ctx, input, undefined, (_row, state) => {
    const picked =
      input.spellKey === null
        ? rollSpellLoot(rng)
        : {
            roll: null,
            spell: srd.SPELLS_BY_KEY.get(input.spellKey) ?? fail('RULE_VIOLATION', { rule: 'UNKNOWN_SPELL' }),
          };
    const inventory = unwrapRule(
      addEntry(state.inventory, spellItem(picked.spell, newId()), {
        layout: MOUSE_LAYOUT,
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
