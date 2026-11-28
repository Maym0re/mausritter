import { and, desc, eq, isNull, max } from 'drizzle-orm';
import { campaignChannel, type CampaignEvent, type SessionDto } from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import type { Db, Tx } from '../../db/client';
import { gameSession } from '../../db/schema';
import { fail } from '../../errors';
import { appendLog, findMember, lockCampaign } from '../campaigns/repo';
import { listPublicLogBetween } from '../play/log';
import type { LogLocale } from '../play/log-messages';
import { buildRecap, gameTimeSpan } from './recap';
import type { Member } from '../campaigns/policy';

type Conn = Db | Tx;
type Row = typeof gameSession.$inferSelect;

async function requireMember(ctx: AuthedCtx, conn: Conn, campaignId: string): Promise<Member> {
  return (await findMember(conn, campaignId, ctx.userId)) ?? fail('NOT_FOUND');
}

async function requireGm(ctx: AuthedCtx, conn: Conn, campaignId: string) {
  const member = await requireMember(ctx, conn, campaignId);
  if (member.role !== 'gm') fail('FORBIDDEN');
  return member;
}

async function notify(ctx: AuthedCtx, campaignId: string, event: CampaignEvent) {
  try {
    await ctx.realtime.publish(campaignChannel(campaignId), event);
  } catch (e) {
    console.error('realtime publish failed', { campaignId, error: String(e) });
  }
}

function gameTime(row: Row, locale: LogLocale | undefined): string | null {
  return row.endTurns === null ? null : gameTimeSpan(row.startTurns, row.endTurns, locale);
}

/** Players see the session list; a recap only once the GM shares it. */
function toDto(row: Row, member: Member, locale?: LogLocale): SessionDto {
  const isGm = member.role === 'gm';
  return {
    id: row.id,
    number: row.number,
    title: row.title,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    gameTime: gameTime(row, locale),
    recap: isGm || row.shared ? row.recap : null,
    shared: row.shared,
    version: row.version,
  };
}

/** Written in the language of the GM who ends the session (or rewrites the draft); the GM edits it before sharing. */
async function draftRecap(conn: Conn, row: Row, locale: LogLocale | undefined): Promise<string> {
  const entries = await listPublicLogBetween(conn, row.campaignId, row.startLogId, row.endLogId!, locale);
  return buildRecap({
    number: row.number,
    title: row.title,
    startTurns: row.startTurns,
    endTurns: row.endTurns!,
    entries,
    locale,
  });
}

export async function listSessions(ctx: AuthedCtx, input: { campaignId: string }): Promise<SessionDto[]> {
  const member = await requireMember(ctx, ctx.db, input.campaignId);
  const rows = await ctx.db
    .select()
    .from(gameSession)
    .where(eq(gameSession.campaignId, input.campaignId))
    .orderBy(desc(gameSession.number));
  return rows.map((r) => toDto(r, member, ctx.locale));
}

export async function startSession(
  ctx: AuthedCtx,
  input: { campaignId: string; title: string },
): Promise<SessionDto> {
  const now = ctx.now();
  const { row, member, logId } = await ctx.db.transaction(async (tx) => {
    const member = await requireGm(ctx, tx, input.campaignId);
    const current = (await lockCampaign(tx, input.campaignId)) ?? fail('NOT_FOUND');
    const [open] = await tx
      .select({ id: gameSession.id })
      .from(gameSession)
      .where(and(eq(gameSession.campaignId, input.campaignId), isNull(gameSession.endedAt)))
      .limit(1);
    if (open) fail('SESSION_RULE', { rule: 'SESSION_OPEN' });
    const [{ last } = { last: 0 }] = await tx
      .select({ last: max(gameSession.number) })
      .from(gameSession)
      .where(eq(gameSession.campaignId, input.campaignId));
    const number = (last ?? 0) + 1;
    const logId = await appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'session.started',
      payload: { number, title: input.title },
      at: now,
    });
    const [row] = await tx
      .insert(gameSession)
      .values({
        campaignId: input.campaignId,
        number,
        title: input.title,
        startedAt: now,
        startLogId: logId,
        startTurns: current.elapsedTurns,
      })
      .returning();
    return { row: row!, member, logId };
  });
  await notify(ctx, input.campaignId, { type: 'sessions.changed', campaignId: input.campaignId });
  await notify(ctx, input.campaignId, { type: 'log.appended', campaignId: input.campaignId, id: logId });
  return toDto(row, member, ctx.locale);
}

export async function endSession(ctx: AuthedCtx, input: { campaignId: string }): Promise<SessionDto> {
  const now = ctx.now();
  const { row, member, logId } = await ctx.db.transaction(async (tx) => {
    const member = await requireGm(ctx, tx, input.campaignId);
    const current = (await lockCampaign(tx, input.campaignId)) ?? fail('NOT_FOUND');
    const [open] = await tx
      .select()
      .from(gameSession)
      .where(and(eq(gameSession.campaignId, input.campaignId), isNull(gameSession.endedAt)))
      .limit(1)
      .for('update');
    if (!open) return fail('SESSION_RULE', { rule: 'NO_OPEN_SESSION' });
    const logId = await appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'session.ended',
      payload: { number: open.number, title: open.title },
      at: now,
    });
    const ended: Row = { ...open, endedAt: now, endLogId: logId, endTurns: current.elapsedTurns };
    const [row] = await tx
      .update(gameSession)
      .set({
        endedAt: now,
        endLogId: logId,
        endTurns: current.elapsedTurns,
        recap: await draftRecap(tx, ended, ctx.locale),
        version: open.version + 1,
      })
      .where(eq(gameSession.id, open.id))
      .returning();
    return { row: row!, member, logId };
  });
  await notify(ctx, input.campaignId, { type: 'sessions.changed', campaignId: input.campaignId });
  await notify(ctx, input.campaignId, { type: 'log.appended', campaignId: input.campaignId, id: logId });
  return toDto(row, member, ctx.locale);
}

async function changeSession(
  ctx: AuthedCtx,
  input: { campaignId: string; sessionId: string },
  expectedVersion: number | undefined,
  fn: (row: Row, tx: Tx) => Promise<Partial<Pick<Row, 'title' | 'recap' | 'shared'>>>,
): Promise<SessionDto> {
  const { row, member } = await ctx.db.transaction(async (tx) => {
    const member = await requireGm(ctx, tx, input.campaignId);
    const [current] = await tx
      .select()
      .from(gameSession)
      .where(and(eq(gameSession.id, input.sessionId), eq(gameSession.campaignId, input.campaignId)))
      .limit(1)
      .for('update');
    if (!current) return fail('NOT_FOUND');
    if (expectedVersion !== undefined && current.version !== expectedVersion) {
      fail('VERSION_CONFLICT', { currentVersion: current.version });
    }
    const patch = await fn(current, tx);
    const [row] = await tx
      .update(gameSession)
      .set({ ...patch, version: current.version + 1 })
      .where(eq(gameSession.id, current.id))
      .returning();
    return { row: row!, member };
  });
  await notify(ctx, input.campaignId, { type: 'sessions.changed', campaignId: input.campaignId });
  return toDto(row, member, ctx.locale);
}

export function updateSession(
  ctx: AuthedCtx,
  input: {
    campaignId: string;
    sessionId: string;
    expectedVersion: number;
    title?: string;
    recap?: string;
    shared?: boolean;
  },
) {
  return changeSession(ctx, input, input.expectedVersion, async () => ({
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.recap !== undefined ? { recap: input.recap } : {}),
    ...(input.shared !== undefined ? { shared: input.shared } : {}),
  }));
}

export function regenerateRecap(ctx: AuthedCtx, input: { campaignId: string; sessionId: string }) {
  return changeSession(ctx, input, undefined, async (row, tx) => {
    if (row.endLogId === null) fail('SESSION_RULE', { rule: 'NOT_ENDED' });
    return { recap: await draftRecap(tx, row, ctx.locale) };
  });
}
