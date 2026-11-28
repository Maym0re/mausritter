import { and, desc, eq, lt } from 'drizzle-orm';
import {
  deposit as rulesDeposit,
  selflessXp,
  takePips,
  withdraw as rulesWithdraw,
  addPips,
  type PurseError,
  type Result,
} from '@mausritter/rules';
import {
  campaignChannel,
  type CampaignEvent,
  type PipEntryDto,
  type PipEntryKind,
  type PurseDto,
} from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import type { Db, Tx } from '../../db/client';
import { bankAccount, hex, hexMap, pipEntry, settlement, user } from '../../db/schema';
import { fail } from '../../errors';
import { appendLog, findMember } from '../campaigns/repo';
import { can, type Member } from '../campaigns/policy';
import { canCharacter } from '../characters/policy';
import * as repo from '../characters/repo';
import { recordPips } from './ledger';

type Conn = Db | Tx;
type Ref = { campaignId: string; characterId: string };
type Row = repo.CharacterRow;

/**
 * The pip purse (docs/rules/purse.md): earning, spending, gifts, community spending (ADV-4) and banks (BANK-1/2).
 * Each command locks the character(s), applies the rules, saves the new pips, writes the ledger and the campaign
 * log, and notifies after commit.
 */

async function requireMember(ctx: AuthedCtx, conn: Conn, campaignId: string): Promise<Member> {
  return (await findMember(conn, campaignId, ctx.userId)) ?? fail('NOT_FOUND');
}

function unwrap<T>(r: Result<T, PurseError>): T {
  if (r.ok) return r.value;
  const { code, ...rest } = r.error;
  return fail('PURSE_RULE', { rule: code, ...rest });
}

async function notify(ctx: AuthedCtx, campaignId: string, event: CampaignEvent, audience: 'all' | 'gm') {
  try {
    await ctx.realtime.publish(campaignChannel(campaignId, audience), event);
  } catch (e) {
    console.error('realtime publish failed', { campaignId, type: event.type, error: String(e) });
  }
}

/** Loads a character the member may use; players never see creature sheets (NOT_FOUND, not FORBIDDEN). */
async function lockUsable(tx: Tx, member: Member, ref: Ref): Promise<Row> {
  const row = (await repo.lockCharacter(tx, ref.campaignId, ref.characterId)) ?? fail('NOT_FOUND');
  if (!canCharacter.view(member, row)) fail('NOT_FOUND');
  if (!canCharacter.edit(member, row)) fail('FORBIDDEN');
  return row;
}

async function save(ctx: AuthedCtx, tx: Tx, row: Row, patch: { pips: number; xp?: number }) {
  return repo.updateCharacter(tx, row.id, { ...patch, version: row.version + 1, updatedAt: ctx.now() });
}

/** Runs a purse command and announces the changed characters and the log line after commit. */
async function command(
  ctx: AuthedCtx,
  ref: Ref,
  fn: (
    tx: Tx,
    member: Member,
  ) => Promise<{ changed: Row[]; log: { type: string; payload: Record<string, unknown> } }>,
): Promise<PurseDto> {
  const member = await requireMember(ctx, ctx.db, ref.campaignId);
  const { changed, logId, audience } = await ctx.db.transaction(async (tx) => {
    const { changed, log } = await fn(tx, member);
    // Creature sheets are GM prep: their pips are logged and announced to GMs only.
    const audience: 'all' | 'gm' = changed.some((r) => r.kind === 'npc') ? 'gm' : 'all';
    const logId = await appendLog(tx, {
      campaignId: ref.campaignId,
      actorUserId: ctx.userId,
      type: log.type,
      payload: { characterId: ref.characterId, ...log.payload },
      visibility: audience,
      at: ctx.now(),
    });
    return { changed, logId, audience };
  });
  for (const row of changed)
    await notify(
      ctx,
      ref.campaignId,
      { type: 'character.updated', campaignId: ref.campaignId, characterId: row.id, version: row.version },
      row.kind === 'npc' ? 'gm' : 'all',
    );
  await notify(
    ctx,
    ref.campaignId,
    { type: 'log.appended', campaignId: ref.campaignId, id: logId },
    audience,
  );
  return purseOf(ctx.db, member, ref, { limit: 20 });
}

// ---------- Query

async function purseOf(conn: Conn, member: Member, ref: Ref, page: { before?: number; limit: number }) {
  const row = (await repo.getCharacter(conn, ref.campaignId, ref.characterId))?.row ?? fail('NOT_FOUND');
  if (!canCharacter.view(member, row)) fail('NOT_FOUND');
  const accounts = await conn
    .select()
    .from(bankAccount)
    .where(eq(bankAccount.characterId, row.id))
    .orderBy(bankAccount.label);
  const lines = await conn
    .select({ entry: pipEntry, actorName: user.name })
    .from(pipEntry)
    .leftJoin(user, eq(user.id, pipEntry.actorUserId))
    .where(
      page.before
        ? and(eq(pipEntry.characterId, row.id), lt(pipEntry.id, page.before))
        : eq(pipEntry.characterId, row.id),
    )
    .orderBy(desc(pipEntry.id))
    .limit(page.limit + 1);
  const entries: PipEntryDto[] = lines.slice(0, page.limit).map(({ entry, actorName }) => ({
    id: entry.id,
    at: entry.at.toISOString(),
    kind: entry.kind as PipEntryKind,
    delta: entry.delta,
    purseAfter: entry.purseAfter,
    bankDelta: entry.bankDelta,
    bankLabel: entry.bankLabel,
    fee: entry.fee,
    xp: entry.xp,
    otherName: entry.otherName,
    note: entry.note,
    actorName,
  }));
  return {
    characterId: row.id,
    pips: row.pips,
    canEdit: canCharacter.edit(member, row),
    accounts: accounts.map((a) => ({ id: a.id, label: a.label, settlementId: a.settlementId, pips: a.pips })),
    entries,
    hasMore: lines.length > page.limit,
  };
}

export async function getPurse(
  ctx: AuthedCtx,
  input: Ref & { before?: number; limit: number },
): Promise<PurseDto> {
  const member = await requireMember(ctx, ctx.db, input.campaignId);
  return purseOf(ctx.db, member, input, input);
}

// ---------- Commands

export function earnSpend(
  ctx: AuthedCtx,
  input: Ref & { kind: 'earn' | 'spend'; amount: number; note: string },
) {
  return command(ctx, input, async (tx, member) => {
    const row = await lockUsable(tx, member, input);
    const pips = unwrap(
      input.kind === 'earn' ? addPips(row.pips, input.amount) : takePips(row.pips, input.amount),
    );
    const saved = await save(ctx, tx, row, { pips });
    await recordPips(tx, {
      campaignId: input.campaignId,
      characterId: row.id,
      kind: input.kind,
      delta: pips - row.pips,
      purseAfter: pips,
      note: input.note,
      actorUserId: ctx.userId,
      at: ctx.now(),
    });
    return {
      changed: [saved],
      log: {
        type: input.kind === 'earn' ? 'pips.earned' : 'pips.spent',
        payload: { amount: input.amount, note: input.note },
      },
    };
  });
}

/** PURSE-2: give pips to another character of the campaign. */
export function give(ctx: AuthedCtx, input: Ref & { toCharacterId: string; amount: number; note: string }) {
  return command(ctx, input, async (tx, member) => {
    if (input.toCharacterId === input.characterId) fail('PURSE_RULE', { rule: 'SAME_CHARACTER' });
    // Lock both in a fixed order so two crossing gifts can't deadlock.
    const ids = [input.characterId, input.toCharacterId].sort();
    const locked = new Map<string, Row>();
    for (const id of ids)
      locked.set(id, (await repo.lockCharacter(tx, input.campaignId, id)) ?? fail('NOT_FOUND'));
    const from = locked.get(input.characterId)!;
    const to = locked.get(input.toCharacterId)!;
    if (!canCharacter.view(member, from) || !canCharacter.view(member, to)) fail('NOT_FOUND');
    if (!canCharacter.edit(member, from)) fail('FORBIDDEN');
    const fromPips = unwrap(takePips(from.pips, input.amount));
    const toPips = to.pips + input.amount;
    const savedFrom = await save(ctx, tx, from, { pips: fromPips });
    const savedTo = await save(ctx, tx, to, { pips: toPips });
    const common = { campaignId: input.campaignId, note: input.note, actorUserId: ctx.userId, at: ctx.now() };
    await recordPips(tx, {
      ...common,
      characterId: from.id,
      kind: 'give',
      delta: -input.amount,
      purseAfter: fromPips,
      otherCharacterId: to.id,
      otherName: to.name,
    });
    await recordPips(tx, {
      ...common,
      characterId: to.id,
      kind: 'receive',
      delta: input.amount,
      purseAfter: toPips,
      otherCharacterId: from.id,
      otherName: from.name,
    });
    return {
      changed: [savedFrom, savedTo],
      log: { type: 'pips.given', payload: { amount: input.amount, toName: to.name, note: input.note } },
    };
  });
}

/** ADV-4: spend pips on improvements for the whole community; 1 XP per 10 pips. */
export function selfless(ctx: AuthedCtx, input: Ref & { amount: number; note: string }) {
  return command(ctx, input, async (tx, member) => {
    const row = await lockUsable(tx, member, input);
    const pips = unwrap(takePips(row.pips, input.amount));
    const xp = selflessXp(input.amount);
    const saved = await save(ctx, tx, row, { pips, xp: row.xp + xp });
    await recordPips(tx, {
      campaignId: input.campaignId,
      characterId: row.id,
      kind: 'selfless',
      delta: -input.amount,
      purseAfter: pips,
      xp,
      note: input.note,
      actorUserId: ctx.userId,
      at: ctx.now(),
    });
    return {
      changed: [saved],
      log: { type: 'pips.selfless', payload: { amount: input.amount, xp, note: input.note } },
    };
  });
}

/** BANK-1: store pips in a settlement's bank. Players can only use settlements they know of (on revealed hexes). */
export function deposit(ctx: AuthedCtx, input: Ref & { settlementId: string; amount: number }) {
  return command(ctx, input, async (tx, member) => {
    const row = await lockUsable(tx, member, input);
    const place = await knownSettlement(tx, member, input.campaignId, input.settlementId);
    const [existing] = await tx
      .select()
      .from(bankAccount)
      .where(and(eq(bankAccount.characterId, row.id), eq(bankAccount.settlementId, place.id)))
      .limit(1)
      .for('update');
    const moved = unwrap(rulesDeposit(row.pips, existing?.pips ?? 0, input.amount));
    const [account] = existing
      ? await tx
          .update(bankAccount)
          .set({ pips: moved.bank, label: place.name, updatedAt: ctx.now() })
          .where(eq(bankAccount.id, existing.id))
          .returning()
      : await tx
          .insert(bankAccount)
          .values({
            campaignId: input.campaignId,
            characterId: row.id,
            settlementId: place.id,
            label: place.name,
            pips: moved.bank,
            updatedAt: ctx.now(),
          })
          .returning();
    const saved = await save(ctx, tx, row, { pips: moved.purse });
    await recordPips(tx, {
      campaignId: input.campaignId,
      characterId: row.id,
      kind: 'deposit',
      delta: -input.amount,
      purseAfter: moved.purse,
      bankDelta: input.amount,
      bankAccountId: account!.id,
      bankLabel: place.name,
      actorUserId: ctx.userId,
      at: ctx.now(),
    });
    return {
      changed: [saved],
      log: { type: 'pips.deposited', payload: { amount: input.amount, bank: place.name } },
    };
  });
}

/** BANK-2: take pips out of a bank; the 1% fee comes out of what is retrieved. */
export function withdraw(ctx: AuthedCtx, input: Ref & { accountId: string; amount: number }) {
  return command(ctx, input, async (tx, member) => {
    const row = await lockUsable(tx, member, input);
    const [account] = await tx
      .select()
      .from(bankAccount)
      .where(and(eq(bankAccount.id, input.accountId), eq(bankAccount.characterId, row.id)))
      .limit(1)
      .for('update');
    if (!account) return fail('NOT_FOUND');
    const moved = unwrap(rulesWithdraw(row.pips, account.pips, input.amount));
    await tx
      .update(bankAccount)
      .set({ pips: moved.bank, updatedAt: ctx.now() })
      .where(eq(bankAccount.id, account.id));
    const saved = await save(ctx, tx, row, { pips: moved.purse });
    await recordPips(tx, {
      campaignId: input.campaignId,
      characterId: row.id,
      kind: 'withdraw',
      delta: moved.purse - row.pips,
      purseAfter: moved.purse,
      bankDelta: -input.amount,
      bankAccountId: account.id,
      bankLabel: account.label,
      fee: moved.fee,
      actorUserId: ctx.userId,
      at: ctx.now(),
    });
    return {
      changed: [saved],
      log: { type: 'pips.withdrawn', payload: { amount: input.amount, fee: moved.fee, bank: account.label } },
    };
  });
}

/** A settlement of this campaign that the member knows: any for GMs, on a revealed hex for players. */
async function knownSettlement(tx: Tx, member: Member, campaignId: string, settlementId: string) {
  const [place] = await tx
    .select({ id: settlement.id, name: settlement.name })
    .from(settlement)
    .where(and(eq(settlement.id, settlementId), eq(settlement.campaignId, campaignId)))
    .limit(1);
  if (!place) return fail('NOT_FOUND');
  if (can.editCampaign(member)) return place;
  const [onHex] = await tx
    .select({ revealed: hex.revealed })
    .from(hex)
    .innerJoin(hexMap, eq(hexMap.id, hex.mapId))
    .where(and(eq(hexMap.campaignId, campaignId), eq(hex.settlementId, settlementId)))
    .limit(1);
  return onHex?.revealed ? place : fail('NOT_FOUND');
}
