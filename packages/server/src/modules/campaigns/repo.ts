import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import type { MemberRole } from '@mausritter/contracts';
import type { Db, Tx } from '../../db/client';
import { campaign, campaignInvite, campaignLog, campaignMember, user } from '../../db/schema';
import type { Member } from './policy';

type Conn = Db | Tx;

export type CampaignRow = typeof campaign.$inferSelect;
export type InviteRow = typeof campaignInvite.$inferSelect;
export type MemberWithName = Member & { displayName: string; joinedAt: Date };

export async function findMember(db: Conn, campaignId: string, userId: string): Promise<Member | null> {
  const rows = await db
    .select({
      campaignId: campaignMember.campaignId,
      userId: campaignMember.userId,
      role: campaignMember.role,
    })
    .from(campaignMember)
    .where(and(eq(campaignMember.campaignId, campaignId), eq(campaignMember.userId, userId)))
    .limit(1);
  const row = rows[0];
  return row ? { ...row, role: row.role as MemberRole } : null;
}

export async function getCampaign(db: Conn, id: string): Promise<CampaignRow | null> {
  const rows = await db.select().from(campaign).where(eq(campaign.id, id)).limit(1);
  return rows[0] ?? null;
}

/** Row lock: serialises concurrent changes to one campaign (membership, settings). */
export async function lockCampaign(tx: Tx, id: string): Promise<CampaignRow | null> {
  const rows = await tx.select().from(campaign).where(eq(campaign.id, id)).limit(1).for('update');
  return rows[0] ?? null;
}

export async function listCampaignsForUser(db: Conn, userId: string) {
  const memberCounts = db
    .select({ campaignId: campaignMember.campaignId, n: count().as('n') })
    .from(campaignMember)
    .groupBy(campaignMember.campaignId)
    .as('member_counts');
  return db
    .select({ campaign, role: campaignMember.role, memberCount: memberCounts.n })
    .from(campaignMember)
    .innerJoin(campaign, eq(campaign.id, campaignMember.campaignId))
    .innerJoin(memberCounts, eq(memberCounts.campaignId, campaign.id))
    .where(eq(campaignMember.userId, userId))
    .orderBy(desc(campaign.updatedAt));
}

export async function insertCampaign(
  tx: Tx,
  values: { name: string; description: string | null; createdBy: string; now: Date },
): Promise<CampaignRow> {
  const rows = await tx
    .insert(campaign)
    .values({
      name: values.name,
      description: values.description,
      createdBy: values.createdBy,
      createdAt: values.now,
      updatedAt: values.now,
    })
    .returning();
  return rows[0]!;
}

export async function updateCampaign(
  tx: Tx,
  id: string,
  patch: { name?: string; description?: string | null; season?: string },
  nextVersion: number,
  now: Date,
): Promise<CampaignRow> {
  const rows = await tx
    .update(campaign)
    .set({ ...patch, version: nextVersion, updatedAt: now })
    .where(eq(campaign.id, id))
    .returning();
  return rows[0]!;
}

export async function deleteCampaign(tx: Tx, id: string): Promise<void> {
  await tx.delete(campaign).where(eq(campaign.id, id));
}

export async function touchCampaign(tx: Tx, id: string, now: Date): Promise<void> {
  await tx.update(campaign).set({ updatedAt: now }).where(eq(campaign.id, id));
}

export async function listMembers(db: Conn, campaignId: string): Promise<MemberWithName[]> {
  const rows = await db
    .select({
      campaignId: campaignMember.campaignId,
      userId: campaignMember.userId,
      role: campaignMember.role,
      joinedAt: campaignMember.joinedAt,
      displayName: user.name,
    })
    .from(campaignMember)
    .innerJoin(user, eq(user.id, campaignMember.userId))
    .where(eq(campaignMember.campaignId, campaignId))
    .orderBy(asc(campaignMember.joinedAt));
  return rows.map((r) => ({ ...r, role: r.role as MemberRole }));
}

export async function insertMember(tx: Tx, m: Member & { joinedAt: Date }): Promise<void> {
  await tx.insert(campaignMember).values(m);
}

export async function deleteMember(tx: Tx, campaignId: string, userId: string): Promise<void> {
  await tx
    .delete(campaignMember)
    .where(and(eq(campaignMember.campaignId, campaignId), eq(campaignMember.userId, userId)));
}

export async function countGms(tx: Tx, campaignId: string): Promise<number> {
  const rows = await tx
    .select({ n: count() })
    .from(campaignMember)
    .where(and(eq(campaignMember.campaignId, campaignId), eq(campaignMember.role, 'gm')));
  return rows[0]?.n ?? 0;
}

export async function insertInvite(
  tx: Tx,
  values: {
    campaignId: string;
    tokenHash: string;
    role: MemberRole;
    expiresAt: Date;
    maxUses: number | null;
    createdBy: string;
    now: Date;
  },
): Promise<InviteRow> {
  const { now, ...rest } = values;
  const rows = await tx
    .insert(campaignInvite)
    .values({ ...rest, createdAt: now })
    .returning();
  return rows[0]!;
}

export async function listInvites(db: Conn, campaignId: string): Promise<InviteRow[]> {
  return db
    .select()
    .from(campaignInvite)
    .where(eq(campaignInvite.campaignId, campaignId))
    .orderBy(desc(campaignInvite.createdAt));
}

export async function findInviteByHash(db: Conn, tokenHash: string): Promise<InviteRow | null> {
  const rows = await db.select().from(campaignInvite).where(eq(campaignInvite.tokenHash, tokenHash)).limit(1);
  return rows[0] ?? null;
}

export async function lockInviteByHash(tx: Tx, tokenHash: string): Promise<InviteRow | null> {
  const rows = await tx
    .select()
    .from(campaignInvite)
    .where(eq(campaignInvite.tokenHash, tokenHash))
    .limit(1)
    .for('update');
  return rows[0] ?? null;
}

export async function revokeInvite(
  tx: Tx,
  campaignId: string,
  inviteId: string,
  now: Date,
): Promise<boolean> {
  const rows = await tx
    .update(campaignInvite)
    .set({ revokedAt: now })
    .where(
      and(
        eq(campaignInvite.id, inviteId),
        eq(campaignInvite.campaignId, campaignId),
        sql`${campaignInvite.revokedAt} is null`,
      ),
    )
    .returning({ id: campaignInvite.id });
  return rows.length > 0;
}

export async function incrementInviteUses(tx: Tx, inviteId: string): Promise<void> {
  await tx
    .update(campaignInvite)
    .set({ uses: sql`${campaignInvite.uses} + 1` })
    .where(eq(campaignInvite.id, inviteId));
}

export async function gmNames(db: Conn, campaignId: string): Promise<string[]> {
  const rows = await db
    .select({ name: user.name })
    .from(campaignMember)
    .innerJoin(user, eq(user.id, campaignMember.userId))
    .where(and(eq(campaignMember.campaignId, campaignId), eq(campaignMember.role, 'gm')));
  return rows.map((r) => r.name);
}

export async function memberCount(db: Conn, campaignId: string): Promise<number> {
  const rows = await db
    .select({ n: count() })
    .from(campaignMember)
    .where(eq(campaignMember.campaignId, campaignId));
  return rows[0]?.n ?? 0;
}

export async function appendLog(
  tx: Tx,
  entry: {
    campaignId: string;
    actorUserId: string | null;
    type: string;
    payload?: Record<string, unknown>;
    visibility?: 'all' | 'gm';
    at: Date;
  },
): Promise<number> {
  const rows = await tx
    .insert(campaignLog)
    .values({
      campaignId: entry.campaignId,
      actorUserId: entry.actorUserId,
      type: entry.type,
      payload: entry.payload ?? {},
      visibility: entry.visibility ?? 'all',
      at: entry.at,
    })
    .returning({ id: campaignLog.id });
  return rows[0]!.id;
}
