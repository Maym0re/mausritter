import type { CampaignDto, InviteDto, MemberDto, MemberRole } from '@mausritter/contracts';
import type { CampaignRow, InviteRow, MemberWithName } from './repo';

/** Row → DTO mappings. The only place database rows are turned into API shapes. */

export function toCampaignDto(row: CampaignRow, role: MemberRole): CampaignDto {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    season: row.season as CampaignDto['season'],
    role,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** No emails: members see display names only (audit H2). */
export function toMemberDto(m: MemberWithName, viewerUserId: string): MemberDto {
  return {
    userId: m.userId,
    displayName: m.displayName,
    role: m.role,
    joinedAt: m.joinedAt.toISOString(),
    isYou: m.userId === viewerUserId,
  };
}

export function inviteStatus(row: InviteRow, now: Date): InviteDto['status'] {
  if (row.revokedAt) return 'revoked';
  if (row.expiresAt.getTime() <= now.getTime()) return 'expired';
  if (row.maxUses !== null && row.uses >= row.maxUses) return 'used-up';
  return 'active';
}

export function toInviteDto(row: InviteRow, now: Date): InviteDto {
  return {
    id: row.id,
    role: row.role as MemberRole,
    status: inviteStatus(row, now),
    expiresAt: row.expiresAt.toISOString(),
    maxUses: row.maxUses,
    uses: row.uses,
    createdAt: row.createdAt.toISOString(),
  };
}
