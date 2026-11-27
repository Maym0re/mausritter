import { z } from 'zod';

export const CampaignIdSchema = z.uuid();
export const InviteIdSchema = z.uuid();
/** Better Auth generates string ids for users. */
export const UserIdSchema = z.string().min(1).max(64);

export const MEMBER_ROLES = ['gm', 'player'] as const;
export const MemberRoleSchema = z.enum(MEMBER_ROLES);
export type MemberRole = z.infer<typeof MemberRoleSchema>;

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export const SeasonSchema = z.enum(SEASONS);

export const IsoDateSchema = z.iso.datetime({ offset: true });

export const CampaignRefInput = z.strictObject({ campaignId: CampaignIdSchema });

/**
 * Error codes shared by procedures. Each procedure declares the subset it can return,
 * so clients can switch on `error.code` with full typing.
 */
export const errors = {
  UNAUTHORIZED: { status: 401, message: 'Sign in required' },
  FORBIDDEN: { status: 403, message: 'Not allowed' },
  NOT_FOUND: { status: 404, message: 'Not found' },
  VERSION_CONFLICT: {
    status: 409,
    message: 'Someone else changed this first',
    data: z.object({ currentVersion: z.int() }),
  },
  INVITE_INVALID: {
    status: 410,
    message: 'This invite link is no longer valid',
    data: z.object({ reason: z.enum(['not-found', 'expired', 'revoked', 'used-up']) }),
  },
  LAST_GM: { status: 409, message: 'A campaign needs at least one GM' },
} as const;
