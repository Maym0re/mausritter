import { oc } from '@orpc/contract';
import { z } from 'zod';
import { srd } from '@mausritter/rules';
import { ROOM_TYPES_LIST, MAX_SITE_ROOMS } from './sites-constants';
import { CampaignIdSchema, errors } from './common';

/**
 * Encounter cards (docs/design/tabletop.md): the GM shows one thing to the whole table, large on the shared
 * screen and in a dialog on players' screens. The card is a snapshot taken when it is shown, so players get
 * exactly what the GM chose and nothing else from the source (no GM notes, no hidden stats).
 */

const CREATURE_KEYS = srd.CREATURES.map((c) => c.key) as [string, ...string[]];
const Text = (max: number) => z.string().trim().max(max);

export const CardContentDto = z.discriminatedUnion('kind', [
  /** A character sheet of the campaign (usually a creature): its name and portrait. */
  z.object({ kind: z.literal('creature'), name: z.string(), portraitUrl: z.string().nullable() }),
  /** An SRD creature from the bestiary; the client draws its public stat block. */
  z.object({ kind: z.literal('bestiary'), key: z.enum(CREATURE_KEYS) }),
  /** A note or handout as it read when shown. */
  z.object({ kind: z.literal('note'), title: z.string(), body: z.string() }),
  /** A room of an adventure site: its type and the SRD detail, never the GM's room notes. */
  z.object({
    kind: z.literal('room'),
    siteName: z.string(),
    room: z.int(),
    type: z.enum(ROOM_TYPES_LIST),
    detail: z.string(),
  }),
  z.object({ kind: z.literal('custom'), title: z.string(), text: z.string() }),
]);
export type CardContentDto = z.infer<typeof CardContentDto>;

export const ShownCardDto = z.object({
  /** New for every show, so screens can tell a new card from the same one. */
  id: z.uuid(),
  shownAt: z.iso.datetime({ offset: true }),
  /** The GM's line for the table, e.g. "It watches you from the rafters". */
  caption: z.string().nullable(),
  content: CardContentDto,
});
export type ShownCardDto = z.infer<typeof ShownCardDto>;

export const CardSourceInput = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('creature'), characterId: z.uuid() }),
  z.strictObject({ kind: z.literal('bestiary'), key: z.enum(CREATURE_KEYS) }),
  z.strictObject({ kind: z.literal('note'), noteId: z.uuid() }),
  z.strictObject({
    kind: z.literal('room'),
    siteId: z.uuid(),
    room: z
      .int()
      .min(0)
      .max(MAX_SITE_ROOMS - 1),
  }),
  z.strictObject({ kind: z.literal('custom'), title: Text(80).min(1), text: Text(1000).default('') }),
]);
export type CardSourceInput = z.infer<typeof CardSourceInput>;

export const CardRefInput = z.strictObject({ campaignId: CampaignIdSchema });
export const ShowCardInput = z.strictObject({
  campaignId: CampaignIdSchema,
  source: CardSourceInput,
  caption: Text(200).optional(),
});

const read = { UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND } as const;
const gm = { ...read, FORBIDDEN: errors.FORBIDDEN } as const;

export const cardsContract = {
  /** The card on the table now, for any member, or null. */
  shown: oc.errors(read).input(CardRefInput).output(ShownCardDto.nullable()),
  /** GM: show a card to everyone (replaces the current one). */
  show: oc.errors(gm).input(ShowCardInput).output(ShownCardDto),
  /** GM: take the card off the table. */
  hide: oc
    .errors(gm)
    .input(CardRefInput)
    .output(z.object({ hidden: z.boolean() })),
};
