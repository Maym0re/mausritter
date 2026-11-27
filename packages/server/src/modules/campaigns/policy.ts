import type { MemberRole } from '@mausritter/contracts';

export type Member = { readonly campaignId: string; readonly userId: string; readonly role: MemberRole };

/**
 * The single place that answers "may this member do that?" (docs/rebuild/04 §8).
 * Every service calls it; the authorization matrix tests exercise it through the procedures.
 */
export const can = {
  viewCampaign: (m: Member | null): m is Member => m !== null,
  editCampaign: (m: Member | null) => m?.role === 'gm',
  deleteCampaign: (m: Member | null) => m?.role === 'gm',
  manageInvites: (m: Member | null) => m?.role === 'gm',
  /** GMs remove others; everyone uses `leave` for themselves. */
  removeMember: (m: Member | null, target: Member) => m?.role === 'gm' && target.userId !== m.userId,
} as const;
