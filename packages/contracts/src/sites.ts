import { oc } from '@orpc/contract';
import { z } from 'zod';
import { MAX_SITE_ROOMS, ROOM_TYPES_LIST, SiteDocumentSchema, THEME_PARTS } from './sites-constants';
import { CampaignIdSchema, errors } from './common';
import { IMAGE_TYPES, MAP_QUOTAS } from './map-constants';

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

// ---------- Location maps (docs/design/tabletop.md)

/** A point on a location map, as fractions of the image's width and height. */
const Fraction = z.number().min(0).max(1);
const Point = z.strictObject({ x: Fraction, y: Fraction });

/** Fog grid width; the number of rows follows the picture's shape (at most FOG_MAX_ROWS). */
export const FOG_COLS = 32;
export const FOG_MAX_ROWS = 64;

export const LocationSummaryDto = z.object({ siteId: z.uuid(), name: z.string(), shared: z.boolean() });
export type LocationSummaryDto = z.infer<typeof LocationSummaryDto>;

/**
 * A site's location map, projected by role. Players only get a shared map, only revealed rooms that are placed,
 * and never a room's type (a "trap" pin would give it away); they see room numbers.
 */
export const LocationDto = z.object({
  siteId: z.uuid(),
  name: z.string(),
  /**
   * The picture this viewer gets: the original for GMs, the fogged copy for players (null while that copy is
   * being made).
   */
  imageUrl: z.string().nullable(),
  /** What players get (the shared screen draws this). */
  playersImageUrl: z.string().nullable(),
  /** The fog grid, or null without fog. `hidden` has one character per cell: '1' hidden, '0' clear. */
  fog: z.object({ cols: z.int(), rows: z.int(), hidden: z.string() }).nullable(),
  /** Height divided by width, so the map keeps its shape before the image loads. */
  aspect: z.number(),
  shared: z.boolean(),
  rooms: z.array(
    z.object({
      index: z.int(),
      type: z.enum(ROOM_TYPES_LIST).nullable(),
      pin: z.object({ x: z.number(), y: z.number() }).nullable(),
      revealed: z.boolean(),
    }),
  ),
  tokens: z.array(
    z.object({
      characterId: z.uuid(),
      name: z.string(),
      portraitUrl: z.string().nullable(),
      position: z.object({ x: z.number(), y: z.number() }).nullable(),
      canMove: z.boolean(),
    }),
  ),
  version: z.int(),
});
export type LocationDto = z.infer<typeof LocationDto>;

export const LocationListInput = z.strictObject({ campaignId: CampaignIdSchema });
export const SetLocationImageInput = z.strictObject({
  ...SiteRef,
  file: z
    .file()
    .max(MAP_QUOTAS.imageBytes)
    .mime([...IMAGE_TYPES]),
});
export const UpdateLocationInput = z.strictObject({
  ...SiteRef,
  shared: z.boolean().optional(),
  room: z
    .strictObject({
      index: z
        .int()
        .min(0)
        .max(MAX_SITE_ROOMS - 1),
      pin: Point.nullable().optional(),
      revealed: z.boolean().optional(),
    })
    .optional(),
});
/**
 * Set the fog (or remove it with null). With fog, `playerImage` is the picture with the fog painted in, rendered by
 * the GM's browser, and is all players ever receive. `room` reveals or hides a room in the same step.
 */
export const SetFogInput = z.strictObject({
  ...SiteRef,
  fog: z
    .string()
    .regex(/^[01]+$/)
    .max(FOG_COLS * FOG_MAX_ROWS)
    .refine((s) => s.length % FOG_COLS === 0)
    .nullable(),
  playerImage: z
    .file()
    .max(MAP_QUOTAS.imageBytes)
    .mime([...IMAGE_TYPES])
    .optional(),
  room: z
    .strictObject({
      index: z
        .int()
        .min(0)
        .max(MAX_SITE_ROOMS - 1),
      revealed: z.boolean(),
    })
    .optional(),
});
export const MoveLocationTokenInput = z.strictObject({
  ...SiteRef,
  characterId: z.uuid(),
  position: Point.nullable(),
});

const SITE_RULE = {
  status: 422,
  message: 'That change to the site is not possible',
  data: z.object({
    rule: z.enum([
      'TOO_MANY_ROOMS',
      'ROOM_NOT_FOUND',
      'LINK_NOT_FOUND',
      'LAST_ROOM',
      'BAD_IMAGE',
      'NO_LOCATION',
      'FOG_IMAGE_REQUIRED',
    ]),
  }),
} as const;
const gm = {
  UNAUTHORIZED: errors.UNAUTHORIZED,
  NOT_FOUND: errors.NOT_FOUND,
  FORBIDDEN: errors.FORBIDDEN,
} as const;
const write = { ...gm, SITE_RULE } as const;

const read = { UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND } as const;

export const sitesContract = {
  /** Location maps a member may open: GMs every site with a map, players the shared ones. */
  locations: oc.errors(read).input(LocationListInput).output(z.array(LocationSummaryDto)),
  location: oc.errors(read).input(SiteRefInput).output(LocationDto),
  setLocationImage: oc.errors(write).input(SetLocationImageInput).output(LocationDto),
  removeLocation: oc
    .errors(write)
    .input(SiteRefInput)
    .output(z.object({ ok: z.literal(true) })),
  updateLocation: oc.errors(write).input(UpdateLocationInput).output(LocationDto),
  setFog: oc.errors(write).input(SetFogInput).output(LocationDto),
  /** A mouse's player or a GM; players only on a shared map. */
  moveLocationToken: oc
    .errors({ ...write })
    .input(MoveLocationTokenInput)
    .output(LocationDto),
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
