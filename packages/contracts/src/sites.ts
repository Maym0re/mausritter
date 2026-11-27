import { oc } from '@orpc/contract';
import { z } from 'zod';
import { MAX_SITE_ROOMS, ROOM_TYPES_LIST, SiteDocumentSchema, THEME_PARTS } from './sites-constants';
import { CampaignIdSchema, errors } from './common';

/** Adventure sites (B-054): GM-only prep documents generated from the SRD tables. */

const Coord = z.int().min(-200).max(200);
const HexRef = z.strictObject({ q: Coord, r: Coord });
const SiteRef = { campaignId: CampaignIdSchema, siteId: z.uuid() };
const Name = z.string().trim().min(1).max(80);

export const SiteHexDto = z.object({ q: z.int(), r: z.int(), label: z.string() }).nullable();

export const SiteSummaryDto = z.object({
  id: z.uuid(),
  name: z.string(),
  hex: SiteHexDto,
  construction: z.string(),
  roomCount: z.int(),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type SiteSummaryDto = z.infer<typeof SiteSummaryDto>;

export const SiteDto = z.object({
  id: z.uuid(),
  name: z.string(),
  seed: z.string(),
  hex: SiteHexDto,
  document: SiteDocumentSchema,
  version: z.int(),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type SiteDto = z.infer<typeof SiteDto>;

export const ListSitesInput = z.strictObject({ campaignId: CampaignIdSchema, hex: HexRef.optional() });
export const SiteRefInput = z.strictObject(SiteRef);
export const GenerateSiteInput = z.strictObject({
  campaignId: CampaignIdSchema,
  name: Name,
  rooms: z.int().min(1).max(MAX_SITE_ROOMS).default(6),
  seed: z.string().trim().max(40).optional(),
  hex: HexRef.nullable().default(null),
});
const RoomEdit = z.strictObject({
  index: z
    .int()
    .min(0)
    .max(MAX_SITE_ROOMS - 1),
  type: z.enum(ROOM_TYPES_LIST).optional(),
  creature: z.boolean().optional(),
  treasure: z.boolean().optional(),
  detail: z.string().max(300).optional(),
  notes: z.string().max(2000).optional(),
});
export const UpdateSiteInput = z.strictObject({
  ...SiteRef,
  expectedVersion: z.int().min(0),
  name: Name.optional(),
  hex: HexRef.nullable().optional(),
  encounters: z.array(z.string().max(200)).length(6).optional(),
  room: RoomEdit.optional(),
});
export const RerollSiteInput = z.strictObject({
  ...SiteRef,
  target: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('theme'), part: z.enum(THEME_PARTS) }),
    z.strictObject({
      kind: z.literal('room'),
      index: z
        .int()
        .min(0)
        .max(MAX_SITE_ROOMS - 1),
    }),
    /** SITE-4: `bonuses` = how many of the four treasure questions are true. */
    z.strictObject({
      kind: z.literal('hoard'),
      index: z
        .int()
        .min(0)
        .max(MAX_SITE_ROOMS - 1),
      bonuses: z.int().min(0).max(4),
    }),
  ]),
});
export const RoomIndexInput = z.strictObject({
  ...SiteRef,
  index: z
    .int()
    .min(0)
    .max(MAX_SITE_ROOMS - 1),
});

const SITE_RULE = {
  status: 422,
  message: 'That change to the site is not possible',
  data: z.object({ rule: z.enum(['TOO_MANY_ROOMS', 'ROOM_NOT_FOUND', 'LINK_NOT_FOUND', 'LAST_ROOM']) }),
} as const;
const gm = {
  UNAUTHORIZED: errors.UNAUTHORIZED,
  NOT_FOUND: errors.NOT_FOUND,
  FORBIDDEN: errors.FORBIDDEN,
} as const;
const write = { ...gm, SITE_RULE } as const;

export const sitesContract = {
  list: oc.errors(gm).input(ListSitesInput).output(z.array(SiteSummaryDto)),
  get: oc.errors(gm).input(SiteRefInput).output(SiteDto),
  generate: oc.errors(write).input(GenerateSiteInput).output(SiteDto),
  update: oc
    .errors({ ...write, VERSION_CONFLICT: errors.VERSION_CONFLICT })
    .input(UpdateSiteInput)
    .output(SiteDto),
  reroll: oc.errors(write).input(RerollSiteInput).output(SiteDto),
  addRoom: oc.errors(write).input(SiteRefInput).output(SiteDto),
  removeRoom: oc.errors(write).input(RoomIndexInput).output(SiteDto),
  /** SITE-5: roll d6 on the site's encounter table (hidden GM roll in the log). */
  rollEncounter: oc
    .errors(gm)
    .input(SiteRefInput)
    .output(z.object({ roll: z.int(), entry: z.string() })),
  delete: oc
    .errors(gm)
    .input(SiteRefInput)
    .output(z.object({ ok: z.literal(true) })),
};
