import { and, eq, gte } from 'drizzle-orm';
import { PRESENCE_WINDOW_SECONDS, campaignChannel, type PresenceDto } from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import { campaignMember, presence, user } from '../../db/schema';
import { fail } from '../../errors';
import { findMember } from '../campaigns/repo';

type Place = PresenceDto['where'];

const requireMember = async (ctx: AuthedCtx, campaignId: string) =>
  (await findMember(ctx.db, campaignId, ctx.userId)) ?? fail('NOT_FOUND');

async function online(ctx: AuthedCtx, campaignId: string): Promise<PresenceDto[]> {
  const since = new Date(ctx.now().getTime() - PRESENCE_WINDOW_SECONDS * 1000);
  const rows = await ctx.db
    .select({
      userId: presence.userId,
      where: presence.location,
      lastSeenAt: presence.lastSeenAt,
      displayName: user.name,
      role: campaignMember.role,
    })
    .from(presence)
    .innerJoin(
      campaignMember,
      and(eq(campaignMember.campaignId, presence.campaignId), eq(campaignMember.userId, presence.userId)),
    )
    .innerJoin(user, eq(user.id, presence.userId))
    .where(and(eq(presence.campaignId, campaignId), gte(presence.lastSeenAt, since)))
    .orderBy(user.name);
  return rows.map((r) => ({
    ...r,
    where: r.where as Place,
    role: r.role as PresenceDto['role'],
    lastSeenAt: r.lastSeenAt.toISOString(),
  }));
}

export async function list(ctx: AuthedCtx, input: { campaignId: string }) {
  await requireMember(ctx, input.campaignId);
  return online(ctx, input.campaignId);
}

/** Members only. Others hear about it when someone arrives or moves to another page, not on every heartbeat. */
export async function heartbeat(ctx: AuthedCtx, input: { campaignId: string; where: Place }) {
  await requireMember(ctx, input.campaignId);
  const now = ctx.now();
  const [before] = await ctx.db
    .select()
    .from(presence)
    .where(and(eq(presence.campaignId, input.campaignId), eq(presence.userId, ctx.userId)))
    .limit(1);
  await ctx.db
    .insert(presence)
    .values({ campaignId: input.campaignId, userId: ctx.userId, location: input.where, lastSeenAt: now })
    .onConflictDoUpdate({
      target: [presence.campaignId, presence.userId],
      set: { location: input.where, lastSeenAt: now },
    });
  const wasOnline = before && now.getTime() - before.lastSeenAt.getTime() < PRESENCE_WINDOW_SECONDS * 1000;
  if (!wasOnline || before.location !== input.where) {
    try {
      await ctx.realtime.publish(campaignChannel(input.campaignId), {
        type: 'presence.changed',
        campaignId: input.campaignId,
      });
    } catch (e) {
      console.error('realtime publish failed', { campaignId: input.campaignId, error: String(e) });
    }
  }
  return online(ctx, input.campaignId);
}
