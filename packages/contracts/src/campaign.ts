import { oc } from '@orpc/contract';
import { z } from 'zod';
import {
  CampaignIdSchema,
  CampaignRefInput,
  InviteIdSchema,
  IsoDateSchema,
  MemberRoleSchema,
  SeasonSchema,
  UserIdSchema,
  errors,
} from './common';

// ---------- DTOs (role-shaped responses; never ORM rows, never emails of other users)

export const CampaignDto = z.object({
  id: CampaignIdSchema,
  name: z.string(),
  description: z.string().nullable(),
  season: SeasonSchema,
  role: MemberRoleSchema,
  version: z.int(),
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
});
export type CampaignDto = z.infer<typeof CampaignDto>;

export const CampaignSummaryDto = CampaignDto.pick({
  id: true,
  name: true,
  description: true,
  role: true,
  updatedAt: true,
}).extend({
  memberCount: z.int(),
});
export type CampaignSummaryDto = z.infer<typeof CampaignSummaryDto>;

export const MemberDto = z.object({
  userId: UserIdSchema,
  displayName: z.string(),
  role: MemberRoleSchema,
  joinedAt: IsoDateSchema,
  isYou: z.boolean(),
});
export type MemberDto = z.infer<typeof MemberDto>;

export const InviteStatusSchema = z.enum(['active', 'expired', 'revoked', 'used-up']);

export const InviteDto = z.object({
  id: InviteIdSchema,
  role: MemberRoleSchema,
  status: InviteStatusSchema,
  expiresAt: IsoDateSchema,
  maxUses: z.int().nullable(),
  uses: z.int(),
  createdAt: IsoDateSchema,
});
export type InviteDto = z.infer<typeof InviteDto>;

/** The raw token is returned exactly once, at creation; only its hash is stored. */
export const CreatedInviteDto = z.object({ invite: InviteDto, token: z.string() });

export const InvitePreviewDto = z.object({
  campaignName: z.string(),
  gmNames: z.array(z.string()),
  memberCount: z.int(),
  role: MemberRoleSchema,
  alreadyMember: z.boolean(),
  campaignId: CampaignIdSchema.nullable(),
});
export type InvitePreviewDto = z.infer<typeof InvitePreviewDto>;

export const MeDto = z.object({
  userId: UserIdSchema,
  displayName: z.string(),
  /** Set while signed in to a throwaway demo account (ADR 0013). */
  demoExpiresAt: z.iso.datetime({ offset: true }).nullable(),
});

// ---------- Inputs (strict, intent-shaped)

const Name = z.string().trim().min(1).max(80);
const Description = z.string().trim().max(2000).nullable();
const InviteToken = z.string().min(16).max(128);

export const CreateCampaignInput = z.strictObject({ name: Name, description: Description.optional() });
export const UpdateCampaignInput = z.strictObject({
  campaignId: CampaignIdSchema,
  expectedVersion: z.int().min(0),
  name: Name.optional(),
  description: Description.optional(),
  season: SeasonSchema.optional(),
});
export const RemoveMemberInput = z.strictObject({ campaignId: CampaignIdSchema, userId: UserIdSchema });
export const CreateInviteInput = z.strictObject({
  campaignId: CampaignIdSchema,
  role: MemberRoleSchema.default('player'),
  expiresInDays: z.int().min(1).max(30).default(7),
  maxUses: z.int().min(1).max(50).nullable().default(null),
});
export const InviteRefInput = z.strictObject({ campaignId: CampaignIdSchema, inviteId: InviteIdSchema });
export const InviteTokenInput = z.strictObject({ token: InviteToken });

const Ok = z.object({ ok: z.literal(true) });

// ---------- Contract

export const campaignContract = {
  list: oc.errors({ UNAUTHORIZED: errors.UNAUTHORIZED }).output(z.array(CampaignSummaryDto)),
  create: oc.errors({ UNAUTHORIZED: errors.UNAUTHORIZED }).input(CreateCampaignInput).output(CampaignDto),
  get: oc
    .errors({ UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND })
    .input(CampaignRefInput)
    .output(CampaignDto),
  update: oc
    .errors({
      UNAUTHORIZED: errors.UNAUTHORIZED,
      NOT_FOUND: errors.NOT_FOUND,
      FORBIDDEN: errors.FORBIDDEN,
      VERSION_CONFLICT: errors.VERSION_CONFLICT,
    })
    .input(UpdateCampaignInput)
    .output(CampaignDto),
  delete: oc
    .errors({ UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND, FORBIDDEN: errors.FORBIDDEN })
    .input(CampaignRefInput)
    .output(Ok),
  members: oc
    .errors({ UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND })
    .input(CampaignRefInput)
    .output(z.array(MemberDto)),
  removeMember: oc
    .errors({
      UNAUTHORIZED: errors.UNAUTHORIZED,
      NOT_FOUND: errors.NOT_FOUND,
      FORBIDDEN: errors.FORBIDDEN,
      LAST_GM: errors.LAST_GM,
    })
    .input(RemoveMemberInput)
    .output(Ok),
  leave: oc
    .errors({ UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND, LAST_GM: errors.LAST_GM })
    .input(CampaignRefInput)
    .output(Ok),
};

export const inviteContract = {
  create: oc
    .errors({ UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND, FORBIDDEN: errors.FORBIDDEN })
    .input(CreateInviteInput)
    .output(CreatedInviteDto),
  list: oc
    .errors({ UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND, FORBIDDEN: errors.FORBIDDEN })
    .input(CampaignRefInput)
    .output(z.array(InviteDto)),
  revoke: oc
    .errors({ UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND, FORBIDDEN: errors.FORBIDDEN })
    .input(InviteRefInput)
    .output(Ok),
  preview: oc
    .errors({ UNAUTHORIZED: errors.UNAUTHORIZED, INVITE_INVALID: errors.INVITE_INVALID })
    .input(InviteTokenInput)
    .output(InvitePreviewDto),
  accept: oc
    .errors({ UNAUTHORIZED: errors.UNAUTHORIZED, INVITE_INVALID: errors.INVITE_INVALID })
    .input(InviteTokenInput)
    .output(CampaignDto),
};

export const meContract = {
  get: oc.errors({ UNAUTHORIZED: errors.UNAUTHORIZED }).output(MeDto),
};
