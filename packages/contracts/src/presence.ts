import { oc } from '@orpc/contract';
import { z } from 'zod';
import { CampaignIdSchema, MemberRoleSchema, UserIdSchema, errors } from './common';

/** Who is at the table (B-061). "Online" = a heartbeat within the last 75 seconds. */
export const PRESENCE_PLACES = ['campaign', 'table', 'map', 'sheet', 'notes', 'sessions', 'other'] as const;
export const PRESENCE_WINDOW_SECONDS = 75;
export const PRESENCE_HEARTBEAT_SECONDS = 30;

export const PresenceDto = z.object({
  userId: UserIdSchema,
  displayName: z.string(),
  role: MemberRoleSchema,
  where: z.enum(PRESENCE_PLACES),
  lastSeenAt: z.iso.datetime({ offset: true }),
});
export type PresenceDto = z.infer<typeof PresenceDto>;

export const HeartbeatInput = z.strictObject({
  campaignId: CampaignIdSchema,
  where: z.enum(PRESENCE_PLACES).default('campaign'),
});
export const PresenceListInput = z.strictObject({ campaignId: CampaignIdSchema });

const read = { UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND } as const;

export const presenceContract = {
  /** Mark yourself as here; returns who is online. */
  heartbeat: oc.errors(read).input(HeartbeatInput).output(z.array(PresenceDto)),
  list: oc.errors(read).input(PresenceListInput).output(z.array(PresenceDto)),
};
