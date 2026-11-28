import { z } from 'zod';
import { CampaignIdSchema } from './common';

/**
 * Realtime events are notifications, not data (docs/rebuild/08 §3).
 * Clients react by invalidating queries and refetching through the authorised API.
 * The one exception is `map.ping`: an ephemeral pointer that is never stored. It carries only a position
 * and the pinging member's display name, and a GM's ping off the revealed map goes to GMs only.
 */
export const CampaignEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('campaign.updated'), campaignId: CampaignIdSchema, version: z.int() }),
  z.object({ type: z.literal('campaign.deleted'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('members.changed'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('invites.changed'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('characters.changed'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('play.updated'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('map.updated'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('notes.changed'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('sites.changed'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('tables.changed'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('sessions.changed'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('presence.changed'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('factions.changed'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('card.changed'), campaignId: CampaignIdSchema }),
  z.object({ type: z.literal('location.changed'), campaignId: CampaignIdSchema, siteId: z.uuid() }),
  z.object({ type: z.literal('log.appended'), campaignId: CampaignIdSchema, id: z.int() }),
  z.object({
    type: z.literal('map.ping'),
    campaignId: CampaignIdSchema,
    pingId: z.uuid(),
    /** On a site's location map (x/y are fractions of its picture); the hex map when absent. */
    siteId: z.uuid().optional(),
    x: z.number(),
    y: z.number(),
    userId: z.string(),
    name: z.string(),
  }),
  z.object({
    type: z.literal('character.updated'),
    campaignId: CampaignIdSchema,
    characterId: z.uuid(),
    version: z.int(),
  }),
]);
export type CampaignEvent = z.infer<typeof CampaignEventSchema>;

/** Channel naming: everyone in the campaign, or GM-only events. */
export const campaignChannel = (campaignId: string, audience: 'all' | 'gm' = 'all') =>
  audience === 'gm' ? `campaign:${campaignId}:gm` : `campaign:${campaignId}`;
