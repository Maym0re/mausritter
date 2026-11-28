import { and, asc, count, eq } from 'drizzle-orm';
import {
  cryptoRng,
  entriesMatchDie,
  resizeEntries,
  rollCustomTable,
  type CustomTableDie,
  type CustomTableKind,
} from '@mausritter/rules';
import {
  campaignChannel,
  type CampaignEvent,
  type CustomTableDto,
  type LogEntryDto,
} from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import type { Db, Tx } from '../../db/client';
import { customTable } from '../../db/schema';
import { fail } from '../../errors';
import { appendLog, findMember } from '../campaigns/repo';
import { getLogEntry } from '../play/log';

type Conn = Db | Tx;
type Row = typeof customTable.$inferSelect;
type Ref = { campaignId: string; tableId: string };

/** Per-campaign limit, so a runaway script can't fill the database. */
export const MAX_TABLES_PER_CAMPAIGN = 50;

async function requireGm(ctx: AuthedCtx, conn: Conn, campaignId: string) {
  const member = (await findMember(conn, campaignId, ctx.userId)) ?? fail('NOT_FOUND');
  if (member.role !== 'gm') fail('FORBIDDEN');
}

async function notify(
  ctx: AuthedCtx,
  campaignId: string,
  event: CampaignEvent,
  audience: 'all' | 'gm' = 'gm',
) {
  try {
    await ctx.realtime.publish(campaignChannel(campaignId, audience), event);
  } catch (e) {
    console.error('realtime publish failed', { campaignId, error: String(e) });
  }
}

const toDto = (row: Row): CustomTableDto => ({
  id: row.id,
  name: row.name,
  kind: row.kind as CustomTableKind,
  die: row.die as CustomTableDie,
  entries: row.entries,
  version: row.version,
  updatedAt: row.updatedAt.toISOString(),
});

async function findTable(conn: Conn, ref: Ref) {
  const [row] = await conn
    .select()
    .from(customTable)
    .where(and(eq(customTable.id, ref.tableId), eq(customTable.campaignId, ref.campaignId)))
    .limit(1);
  return row ?? fail('NOT_FOUND');
}

export async function listTables(ctx: AuthedCtx, input: { campaignId: string }): Promise<CustomTableDto[]> {
  await requireGm(ctx, ctx.db, input.campaignId);
  const rows = await ctx.db
    .select()
    .from(customTable)
    .where(eq(customTable.campaignId, input.campaignId))
    .orderBy(asc(customTable.kind), asc(customTable.name));
  return rows.map(toDto);
}

export async function createTable(
  ctx: AuthedCtx,
  input: { campaignId: string; name: string; kind: CustomTableKind; die: CustomTableDie; entries: string[] },
): Promise<CustomTableDto> {
  const row = await ctx.db.transaction(async (tx) => {
    await requireGm(ctx, tx, input.campaignId);
    const [{ n } = { n: 0 }] = await tx
      .select({ n: count() })
      .from(customTable)
      .where(eq(customTable.campaignId, input.campaignId));
    if (n >= MAX_TABLES_PER_CAMPAIGN) fail('TABLE_RULE', { rule: 'TOO_MANY_TABLES' });
    const [created] = await tx
      .insert(customTable)
      .values({
        campaignId: input.campaignId,
        name: input.name,
        kind: input.kind,
        die: input.die,
        entries: resizeEntries(input.entries, input.die),
        createdAt: ctx.now(),
        updatedAt: ctx.now(),
      })
      .returning();
    return created!;
  });
  await notify(ctx, input.campaignId, { type: 'tables.changed', campaignId: input.campaignId });
  return toDto(row);
}

export async function updateTable(
  ctx: AuthedCtx,
  input: Ref & {
    expectedVersion: number;
    name?: string;
    kind?: CustomTableKind;
    die?: CustomTableDie;
    entries?: string[];
  },
): Promise<CustomTableDto> {
  const row = await ctx.db.transaction(async (tx) => {
    await requireGm(ctx, tx, input.campaignId);
    await tx
      .select({ id: customTable.id })
      .from(customTable)
      .where(eq(customTable.id, input.tableId))
      .for('update');
    const current = await findTable(tx, input);
    if (current.version !== input.expectedVersion)
      fail('VERSION_CONFLICT', { currentVersion: current.version });
    const die = input.die ?? (current.die as CustomTableDie);
    const entries = input.entries ?? resizeEntries(current.entries, die);
    if (!entriesMatchDie(die, entries)) fail('TABLE_RULE', { rule: 'ENTRIES_DO_NOT_MATCH_DIE' });
    const [updated] = await tx
      .update(customTable)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.kind !== undefined ? { kind: input.kind } : {}),
        die,
        entries,
        version: current.version + 1,
        updatedAt: ctx.now(),
      })
      .where(eq(customTable.id, current.id))
      .returning();
    return updated!;
  });
  await notify(ctx, input.campaignId, { type: 'tables.changed', campaignId: input.campaignId });
  return toDto(row);
}

export async function deleteTable(ctx: AuthedCtx, input: Ref) {
  await ctx.db.transaction(async (tx) => {
    await requireGm(ctx, tx, input.campaignId);
    await findTable(tx, input);
    await tx.delete(customTable).where(eq(customTable.id, input.tableId));
  });
  await notify(ctx, input.campaignId, { type: 'tables.changed', campaignId: input.campaignId });
  return { ok: true as const };
}

/** TABLE-1, rolled on the server. Public rolls show the table's name and the entry to everyone. */
export async function rollTable(
  ctx: AuthedCtx,
  input: Ref & { hidden: boolean },
): Promise<{ roll: number; entry: string; log: LogEntryDto }> {
  await requireGm(ctx, ctx.db, input.campaignId);
  const table = await findTable(ctx.db, input);
  const { roll, entry } = rollCustomTable(cryptoRng(), {
    die: table.die as CustomTableDie,
    entries: table.entries,
  });
  const audience = input.hidden ? 'gm' : 'all';
  const id = await ctx.db.transaction((tx) =>
    appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'table.roll',
      payload: { tableName: table.name, die: table.die, roll, entry },
      visibility: audience,
      at: ctx.now(),
    }),
  );
  await notify(ctx, input.campaignId, { type: 'log.appended', campaignId: input.campaignId, id }, audience);
  return { roll, entry, log: (await getLogEntry(ctx.db, id, ctx.locale))! };
}
