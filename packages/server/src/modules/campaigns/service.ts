import { createHash, randomBytes } from 'node:crypto';
import {
  campaignChannel,
  type CampaignDto,
  type CampaignEvent,
  type CampaignSummaryDto,
  type InviteDto,
  type InvitePreviewDto,
  type MemberDto,
  type MemberRole,
} from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import { fail } from '../../errors';
import { can, type Member } from './policy';
import * as repo from './repo';
import { inviteStatus, toCampaignDto, toInviteDto, toMemberDto } from './projections';

const DAY_MS = 24 * 60 * 60 * 1000;

export const hashInviteToken = (token: string) => createHash('sha256').update(token).digest('hex');
const newInviteToken = () => randomBytes(24).toString('base64url');

/** Publish after commit; a failed notification never fails the command (clients converge on refetch). */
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

/** Non-members get NOT_FOUND (not FORBIDDEN) so campaign ids can't be probed. */
async function requireMember(
  ctx: AuthedCtx,
  conn: Parameters<typeof repo.findMember>[0],
  campaignId: string,
): Promise<Member> {
  const member = await repo.findMember(conn, campaignId, ctx.userId);
  return member ?? fail('NOT_FOUND');
}

export async function listCampaigns(ctx: AuthedCtx): Promise<CampaignSummaryDto[]> {
  const rows = await repo.listCampaignsForUser(ctx.db, ctx.userId);
  return rows.map((r) => {
    const dto = toCampaignDto(r.campaign, r.role as MemberRole);
    return {
      id: dto.id,
      name: dto.name,
      description: dto.description,
      role: dto.role,
      updatedAt: dto.updatedAt,
      memberCount: r.memberCount,
    };
  });
}

export async function createCampaign(
  ctx: AuthedCtx,
  input: { name: string; description?: string | null },
): Promise<CampaignDto> {
  const now = ctx.now();
  const row = await ctx.db.transaction(async (tx) => {
    const created = await repo.insertCampaign(tx, {
      name: input.name,
      description: input.description ?? null,
      createdBy: ctx.userId,
      now,
    });
    await repo.insertMember(tx, { campaignId: created.id, userId: ctx.userId, role: 'gm', joinedAt: now });
    await repo.appendLog(tx, {
      campaignId: created.id,
      actorUserId: ctx.userId,
      type: 'campaign.created',
      at: now,
    });
    return created;
  });
  return toCampaignDto(row, 'gm');
}

export async function getCampaign(ctx: AuthedCtx, campaignId: string): Promise<CampaignDto> {
  const member = await requireMember(ctx, ctx.db, campaignId);
  const row = (await repo.getCampaign(ctx.db, campaignId)) ?? fail('NOT_FOUND');
  return toCampaignDto(row, member.role);
}

export async function updateCampaign(
  ctx: AuthedCtx,
  input: {
    campaignId: string;
    expectedVersion: number;
    name?: string;
    description?: string | null;
    season?: CampaignDto['season'];
  },
): Promise<CampaignDto> {
  const now = ctx.now();
  const row = await ctx.db.transaction(async (tx) => {
    const current = (await repo.lockCampaign(tx, input.campaignId)) ?? fail('NOT_FOUND');
    const member = await requireMember(ctx, tx, input.campaignId);
    if (!can.editCampaign(member)) fail('FORBIDDEN');
    if (current.version !== input.expectedVersion)
      fail('VERSION_CONFLICT', { currentVersion: current.version });
    // Explicit field list: nothing else can reach the ORM (audit C1).
    const patch: { name?: string; description?: string | null; season?: string } = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.description !== undefined) patch.description = input.description;
    if (input.season !== undefined) patch.season = input.season;
    const updated = await repo.updateCampaign(tx, current.id, patch, current.version + 1, now);
    await repo.appendLog(tx, {
      campaignId: current.id,
      actorUserId: ctx.userId,
      type: 'campaign.updated',
      payload: { fields: Object.keys(patch) },
      at: now,
    });
    return { updated, role: member.role };
  });
  await notify(ctx, row.updated.id, {
    type: 'campaign.updated',
    campaignId: row.updated.id,
    version: row.updated.version,
  });
  return toCampaignDto(row.updated, row.role);
}

export async function deleteCampaign(ctx: AuthedCtx, campaignId: string): Promise<{ ok: true }> {
  await ctx.db.transaction(async (tx) => {
    if (!(await repo.lockCampaign(tx, campaignId))) fail('NOT_FOUND');
    const member = await requireMember(ctx, tx, campaignId);
    if (!can.deleteCampaign(member)) fail('FORBIDDEN');
    await repo.deleteCampaign(tx, campaignId);
  });
  await notify(ctx, campaignId, { type: 'campaign.deleted', campaignId });
  return { ok: true };
}

export async function listMembers(ctx: AuthedCtx, campaignId: string): Promise<MemberDto[]> {
  await requireMember(ctx, ctx.db, campaignId);
  const members = await repo.listMembers(ctx.db, campaignId);
  return members.map((m) => toMemberDto(m, ctx.userId));
}

export async function removeMember(
  ctx: AuthedCtx,
  input: { campaignId: string; userId: string },
): Promise<{ ok: true }> {
  const now = ctx.now();
  await ctx.db.transaction(async (tx) => {
    if (!(await repo.lockCampaign(tx, input.campaignId))) fail('NOT_FOUND');
    const actor = await requireMember(ctx, tx, input.campaignId);
    const target = (await repo.findMember(tx, input.campaignId, input.userId)) ?? fail('NOT_FOUND');
    if (!can.removeMember(actor, target)) fail('FORBIDDEN');
    if (target.role === 'gm' && (await repo.countGms(tx, input.campaignId)) <= 1) fail('LAST_GM');
    await repo.deleteMember(tx, input.campaignId, input.userId);
    await repo.touchCampaign(tx, input.campaignId, now);
    await repo.appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'member.removed',
      payload: { userId: input.userId },
      at: now,
    });
  });
  await notify(ctx, input.campaignId, { type: 'members.changed', campaignId: input.campaignId });
  return { ok: true };
}

export async function leaveCampaign(ctx: AuthedCtx, campaignId: string): Promise<{ ok: true }> {
  const now = ctx.now();
  await ctx.db.transaction(async (tx) => {
    if (!(await repo.lockCampaign(tx, campaignId))) fail('NOT_FOUND');
    const member = await requireMember(ctx, tx, campaignId);
    if (member.role === 'gm' && (await repo.countGms(tx, campaignId)) <= 1) fail('LAST_GM');
    await repo.deleteMember(tx, campaignId, ctx.userId);
    await repo.touchCampaign(tx, campaignId, now);
    await repo.appendLog(tx, { campaignId, actorUserId: ctx.userId, type: 'member.left', at: now });
  });
  await notify(ctx, campaignId, { type: 'members.changed', campaignId });
  return { ok: true };
}

export async function createInvite(
  ctx: AuthedCtx,
  input: { campaignId: string; role: MemberRole; expiresInDays: number; maxUses: number | null },
): Promise<{ invite: InviteDto; token: string }> {
  const now = ctx.now();
  const token = newInviteToken();
  const row = await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, input.campaignId);
    if (!can.manageInvites(member)) fail('FORBIDDEN');
    const invite = await repo.insertInvite(tx, {
      campaignId: input.campaignId,
      tokenHash: hashInviteToken(token),
      role: input.role,
      expiresAt: new Date(now.getTime() + input.expiresInDays * DAY_MS),
      maxUses: input.maxUses,
      createdBy: ctx.userId,
      now,
    });
    await repo.appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'invite.created',
      payload: { inviteId: invite.id },
      visibility: 'gm',
      at: now,
    });
    return invite;
  });
  await notify(ctx, input.campaignId, { type: 'invites.changed', campaignId: input.campaignId }, 'gm');
  return { invite: toInviteDto(row, now), token };
}

export async function listInvites(ctx: AuthedCtx, campaignId: string): Promise<InviteDto[]> {
  const member = await requireMember(ctx, ctx.db, campaignId);
  if (!can.manageInvites(member)) fail('FORBIDDEN');
  const now = ctx.now();
  return (await repo.listInvites(ctx.db, campaignId)).map((r) => toInviteDto(r, now));
}

export async function revokeInvite(
  ctx: AuthedCtx,
  input: { campaignId: string; inviteId: string },
): Promise<{ ok: true }> {
  const now = ctx.now();
  await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, input.campaignId);
    if (!can.manageInvites(member)) fail('FORBIDDEN');
    if (!(await repo.revokeInvite(tx, input.campaignId, input.inviteId, now))) fail('NOT_FOUND');
    await repo.appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'invite.revoked',
      payload: { inviteId: input.inviteId },
      visibility: 'gm',
      at: now,
    });
  });
  await notify(ctx, input.campaignId, { type: 'invites.changed', campaignId: input.campaignId }, 'gm');
  return { ok: true };
}

export async function previewInvite(ctx: AuthedCtx, token: string): Promise<InvitePreviewDto> {
  const invite =
    (await repo.findInviteByHash(ctx.db, hashInviteToken(token))) ??
    fail('INVITE_INVALID', { reason: 'not-found' });
  const member = await repo.findMember(ctx.db, invite.campaignId, ctx.userId);
  const status = inviteStatus(invite, ctx.now());
  if (status !== 'active' && !member) fail('INVITE_INVALID', { reason: status });
  const row =
    (await repo.getCampaign(ctx.db, invite.campaignId)) ?? fail('INVITE_INVALID', { reason: 'not-found' });
  return {
    campaignName: row.name,
    gmNames: await repo.gmNames(ctx.db, row.id),
    memberCount: await repo.memberCount(ctx.db, row.id),
    role: invite.role as MemberRole,
    alreadyMember: member !== null,
    campaignId: member ? row.id : null,
  };
}

export async function acceptInvite(ctx: AuthedCtx, token: string): Promise<CampaignDto> {
  const now = ctx.now();
  const result = await ctx.db.transaction(async (tx) => {
    const invite =
      (await repo.lockInviteByHash(tx, hashInviteToken(token))) ??
      fail('INVITE_INVALID', { reason: 'not-found' });
    const campaignRow =
      (await repo.lockCampaign(tx, invite.campaignId)) ?? fail('INVITE_INVALID', { reason: 'not-found' });
    const existing = await repo.findMember(tx, invite.campaignId, ctx.userId);
    if (existing) return { campaignRow, role: existing.role, joined: false };
    const status = inviteStatus(invite, now);
    if (status !== 'active') fail('INVITE_INVALID', { reason: status });
    const role = invite.role as MemberRole;
    await repo.insertMember(tx, { campaignId: invite.campaignId, userId: ctx.userId, role, joinedAt: now });
    await repo.incrementInviteUses(tx, invite.id);
    await repo.touchCampaign(tx, invite.campaignId, now);
    await repo.appendLog(tx, {
      campaignId: invite.campaignId,
      actorUserId: ctx.userId,
      type: 'member.joined',
      payload: { inviteId: invite.id, role },
      at: now,
    });
    return { campaignRow, role, joined: true };
  });
  if (result.joined) {
    await notify(ctx, result.campaignRow.id, { type: 'members.changed', campaignId: result.campaignRow.id });
    await notify(
      ctx,
      result.campaignRow.id,
      { type: 'invites.changed', campaignId: result.campaignRow.id },
      'gm',
    );
  }
  return toCampaignDto(result.campaignRow, result.role);
}
