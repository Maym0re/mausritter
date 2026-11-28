import { randomUUID } from 'node:crypto';
import { and, asc, count, eq } from 'drizzle-orm';
import {
  addProgress,
  canFieldWarband,
  cryptoRng,
  currentGoal,
  goalIsValid,
  isComplete,
  rollGoalProgress,
  srd,
  type GoalRoll,
} from '@mausritter/rules';
import {
  MAX_FACTIONS_PER_CAMPAIGN,
  campaignChannel,
  type CampaignEvent,
  type FactionDto,
  type LogEntryDto,
} from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import type { Db, Tx } from '../../db/client';
import { faction } from '../../db/schema';
import { fail } from '../../errors';
import { appendLog, findMember } from '../campaigns/repo';
import { getLogEntry } from '../play/log';

type Conn = Db | Tx;
type Row = typeof faction.$inferSelect;
type Goal = Row['goals'][number];
type Ref = { campaignId: string; factionId: string };

async function requireGm(ctx: AuthedCtx, conn: Conn, campaignId: string) {
  const member = (await findMember(conn, campaignId, ctx.userId)) ?? fail('NOT_FOUND');
  if (member.role !== 'gm') fail('FORBIDDEN');
}

/** Factions are GM-only, so their changes and rolls go to the GM channel only. */
async function notify(ctx: AuthedCtx, campaignId: string, event: CampaignEvent) {
  try {
    await ctx.realtime.publish(campaignChannel(campaignId, 'gm'), event);
  } catch (e) {
    console.error('realtime publish failed', { campaignId, error: String(e) });
  }
}

export const toDto = (row: Row): FactionDto => ({
  id: row.id,
  name: row.name,
  notes: row.notes,
  resources: row.resources,
  goals: row.goals.map((g) => ({ ...g, complete: isComplete(g) })),
  currentGoalId: currentGoal(row.goals)?.id ?? null,
  canFieldWarband: canFieldWarband(row.resources),
  version: row.version,
  updatedAt: row.updatedAt.toISOString(),
});

async function findFaction(conn: Conn, ref: Ref, lock = false) {
  const query = conn
    .select()
    .from(faction)
    .where(and(eq(faction.id, ref.factionId), eq(faction.campaignId, ref.campaignId)))
    .limit(1);
  const [row] = lock ? await query.for('update') : await query;
  return row ?? fail('NOT_FOUND');
}

const changed = (campaignId: string): CampaignEvent => ({ type: 'factions.changed', campaignId });

export async function listFactions(ctx: AuthedCtx, input: { campaignId: string }): Promise<FactionDto[]> {
  await requireGm(ctx, ctx.db, input.campaignId);
  const rows = await ctx.db
    .select()
    .from(faction)
    .where(eq(faction.campaignId, input.campaignId))
    .orderBy(asc(faction.createdAt), asc(faction.name));
  return rows.map(toDto);
}

export async function createFaction(
  ctx: AuthedCtx,
  input: { campaignId: string; name: string; example?: string },
): Promise<FactionDto> {
  const example = input.example === undefined ? null : srd.EXAMPLE_FACTIONS_BY_KEY.get(input.example);
  if (example === undefined) fail('FACTION_RULE', { rule: 'UNKNOWN_EXAMPLE' });
  const row = await ctx.db.transaction(async (tx) => {
    await requireGm(ctx, tx, input.campaignId);
    const [{ n } = { n: 0 }] = await tx
      .select({ n: count() })
      .from(faction)
      .where(eq(faction.campaignId, input.campaignId));
    if (n >= MAX_FACTIONS_PER_CAMPAIGN) fail('FACTION_RULE', { rule: 'TOO_MANY_FACTIONS' });
    const [created] = await tx
      .insert(faction)
      .values({
        campaignId: input.campaignId,
        name: input.name,
        resources: example?.resources.map((name) => ({ id: randomUUID(), name })) ?? [],
        goals:
          example?.goals.map((g) => ({ id: randomUUID(), name: g.name, marks: g.marks, progress: 0 })) ?? [],
        createdAt: ctx.now(),
        updatedAt: ctx.now(),
      })
      .returning();
    return created!;
  });
  await notify(ctx, input.campaignId, changed(input.campaignId));
  return toDto(row);
}

export async function updateFaction(
  ctx: AuthedCtx,
  input: Ref & {
    expectedVersion: number;
    name?: string;
    notes?: string;
    resources?: { id?: string; name: string }[];
    goals?: { id?: string; name: string; marks: number; progress: number }[];
  },
): Promise<FactionDto> {
  const goals = input.goals?.map((g) => ({ ...g, id: g.id ?? randomUUID() }));
  if (goals?.some((g) => !goalIsValid(g))) fail('FACTION_RULE', { rule: 'PROGRESS_OVER_MARKS' });
  const row = await ctx.db.transaction(async (tx) => {
    await requireGm(ctx, tx, input.campaignId);
    const current = await findFaction(tx, input, true);
    if (current.version !== input.expectedVersion)
      fail('VERSION_CONFLICT', { currentVersion: current.version });
    const [updated] = await tx
      .update(faction)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.resources !== undefined
          ? { resources: input.resources.map((r) => ({ id: r.id ?? randomUUID(), name: r.name })) }
          : {}),
        ...(goals !== undefined ? { goals } : {}),
        version: current.version + 1,
        updatedAt: ctx.now(),
      })
      .where(eq(faction.id, current.id))
      .returning();
    return updated!;
  });
  await notify(ctx, input.campaignId, changed(input.campaignId));
  return toDto(row);
}

export async function deleteFaction(ctx: AuthedCtx, input: Ref) {
  await ctx.db.transaction(async (tx) => {
    await requireGm(ctx, tx, input.campaignId);
    await findFaction(tx, input);
    await tx.delete(faction).where(eq(faction.id, input.factionId));
  });
  await notify(ctx, input.campaignId, changed(input.campaignId));
  return { ok: true as const };
}

/** Saves a goal change and logs it to the GM's log; returns the new row and the log id. */
async function saveGoal(
  ctx: AuthedCtx,
  tx: Tx,
  row: Row,
  goal: Goal,
  log: { type: string; payload: Record<string, unknown> },
) {
  const [updated] = await tx
    .update(faction)
    .set({
      goals: row.goals.map((g) => (g.id === goal.id ? goal : g)),
      version: row.version + 1,
      updatedAt: ctx.now(),
    })
    .where(eq(faction.id, row.id))
    .returning();
  const id = await appendLog(tx, {
    campaignId: row.campaignId,
    actorUserId: ctx.userId,
    type: log.type,
    payload: {
      factionName: row.name,
      goalName: goal.name,
      goalMarks: goal.marks,
      progress: goal.progress,
      ...log.payload,
    },
    visibility: 'gm',
    at: ctx.now(),
  });
  return { row: updated!, logId: id };
}

/** FAC-3 (and FAC-4: `completed` reminds the GM to add a resource). Rolled on the server. */
export async function advanceFaction(
  ctx: AuthedCtx,
  input: Ref & { relevantResourceIds: string[]; rival?: { factionId: string; resourceIds: string[] } },
): Promise<{ faction: FactionDto; goalId: string; roll: GoalRoll; completed: boolean; log: LogEntryDto }> {
  if (input.rival?.factionId === input.factionId) fail('FACTION_RULE', { rule: 'RIVAL_IS_SELF' });
  const result = await ctx.db.transaction(async (tx) => {
    await requireGm(ctx, tx, input.campaignId);
    const row = await findFaction(tx, input, true);
    const goal = currentGoal(row.goals) ?? fail('FACTION_RULE', { rule: 'NO_CURRENT_GOAL' });
    const own = new Set(row.resources.map((r) => r.id));
    const relevant = new Set(input.relevantResourceIds);
    if ([...relevant].some((id) => !own.has(id))) fail('FACTION_RULE', { rule: 'UNKNOWN_RESOURCE' });
    let rivalName: string | null = null;
    let rivalCount = 0;
    if (input.rival) {
      const rival = await findFaction(tx, { campaignId: input.campaignId, factionId: input.rival.factionId });
      const theirs = new Set(rival.resources.map((r) => r.id));
      const picked = new Set(input.rival.resourceIds);
      if ([...picked].some((id) => !theirs.has(id))) fail('FACTION_RULE', { rule: 'UNKNOWN_RESOURCE' });
      rivalName = rival.name;
      rivalCount = picked.size;
    }
    const roll = rollGoalProgress(cryptoRng(), {
      relevantResources: relevant.size,
      rivalResources: rivalCount,
    });
    const { goal: after, completed } = addProgress(goal, roll.marks);
    const saved = await saveGoal(ctx, tx, row, after, {
      type: 'faction.progress',
      payload: { ...roll, rivalName, completed },
    });
    return { ...saved, goalId: goal.id, roll, completed };
  });
  await notify(ctx, input.campaignId, changed(input.campaignId));
  await notify(ctx, input.campaignId, {
    type: 'log.appended',
    campaignId: input.campaignId,
    id: result.logId,
  });
  return {
    faction: toDto(result.row),
    goalId: result.goalId,
    roll: result.roll,
    completed: result.completed,
    log: (await getLogEntry(ctx.db, result.logId, ctx.locale))!,
  };
}

/** FAC-5: the mice helped (positive) or interfered (negative) with a goal. */
export async function interfere(
  ctx: AuthedCtx,
  input: Ref & { goalId: string; amount: number; note?: string },
): Promise<{ faction: FactionDto; completed: boolean; log: LogEntryDto }> {
  const result = await ctx.db.transaction(async (tx) => {
    await requireGm(ctx, tx, input.campaignId);
    const row = await findFaction(tx, input, true);
    const goal =
      row.goals.find((g) => g.id === input.goalId) ?? fail('FACTION_RULE', { rule: 'UNKNOWN_GOAL' });
    const { goal: after, completed } = addProgress(goal, input.amount);
    const saved = await saveGoal(ctx, tx, row, after, {
      type: 'faction.interference',
      payload: { amount: input.amount, note: input.note ?? null, completed },
    });
    return { ...saved, completed };
  });
  await notify(ctx, input.campaignId, changed(input.campaignId));
  await notify(ctx, input.campaignId, {
    type: 'log.appended',
    campaignId: input.campaignId,
    id: result.logId,
  });
  return {
    faction: toDto(result.row),
    completed: result.completed,
    log: (await getLogEntry(ctx.db, result.logId, ctx.locale))!,
  };
}
