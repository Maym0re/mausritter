import { oc } from '@orpc/contract';
import { z } from 'zod';
import {
  IMAGE_TYPES,
  MAP_QUOTAS,
  MARKER_ICONS,
  OBJECT_VISIBILITIES,
  SETTLEMENT_SIZES_LIST,
  TERRAIN_LIST,
} from './map-constants';
import { CampaignIdSchema, MemberRoleSchema, errors } from './common';
import { MapFileSchema } from './map-export';

const Coord = z.int().min(-200).max(200);
const HexRef = { campaignId: CampaignIdSchema, q: Coord, r: Coord };
const Text = (max: number) => z.string().trim().max(max);

export const TerrainSchema = z.enum(TERRAIN_LIST);

// ---------- DTOs (projected by role: players only ever receive revealed hexes and no GM notes)

export const SettlementDto = z.object({
  id: z.uuid(),
  name: z.string(),
  size: z.enum(SETTLEMENT_SIZES_LIST),
  sizeLabel: z.string(),
  governance: z.string(),
  inhabitants: z.string(),
  features: z.array(z.string()),
  industries: z.array(z.string()),
  event: z.string(),
  tavern: z.object({ name: z.string(), specialty: z.string() }).nullable(),
  notes: z.string(),
  gmNotes: z.string().nullable(),
});
export type SettlementDto = z.infer<typeof SettlementDto>;

export const HexDto = z.object({
  q: z.int(),
  r: z.int(),
  terrain: TerrainSchema,
  name: z.string().nullable(),
  landmark: z.string().nullable(),
  detail: z.string().nullable(),
  settlementId: z.uuid().nullable(),
  /** Always true for players (they only receive revealed hexes). */
  revealed: z.boolean(),
  /** TRAVEL-1: takes two Watches to cross. */
  difficult: z.boolean(),
  playerNotes: z.string(),
  gmNotes: z.string().nullable(),
  version: z.int(),
});
export type HexDto = z.infer<typeof HexDto>;

export const MarkerIconSchema = z.enum(MARKER_ICONS);
export const ObjectVisibilitySchema = z.enum(OBJECT_VISIBILITIES);

/** A marker or image on the map, in hex units. Players only receive visible objects on revealed hexes. */
export const MapObjectDto = z.object({
  id: z.uuid(),
  kind: z.enum(['marker', 'image']),
  x: z.number(),
  y: z.number(),
  visibility: ObjectVisibilitySchema,
  icon: MarkerIconSchema.nullable(),
  label: z.string().nullable(),
  image: z
    .object({
      url: z.string(),
      width: z.number(),
      /** Height in hex units, from the image's aspect ratio. */
      height: z.number(),
    })
    .nullable(),
  version: z.int(),
});
export type MapObjectDto = z.infer<typeof MapObjectDto>;

/**
 * A mouse on the map (docs/design/tabletop.md). `position` null means it travels with the party token.
 * Players only receive tokens they could see: with a visible party, or split off onto a revealed hex.
 */
export const MapTokenDto = z.object({
  characterId: z.uuid(),
  name: z.string(),
  portraitUrl: z.string().nullable(),
  position: z.object({ x: z.number(), y: z.number() }).nullable(),
  /** The viewer may move it: the mouse's player or a GM. */
  canMove: z.boolean(),
});
export type MapTokenDto = z.infer<typeof MapTokenDto>;

export const MapDto = z.object({
  role: MemberRoleSchema,
  exists: z.boolean(),
  seed: z.string().nullable(),
  hexes: z.array(HexDto),
  settlements: z.array(SettlementDto),
  objects: z.array(MapObjectDto),
  /** Where the party is; players only get it on a revealed hex. */
  party: z.object({ q: z.int(), r: z.int() }).nullable(),
  tokens: z.array(MapTokenDto),
});
export type MapDto = z.infer<typeof MapDto>;

// ---------- Inputs

export const MapRefInput = z.strictObject({ campaignId: CampaignIdSchema });
export const GenerateMapInput = z.strictObject({ campaignId: CampaignIdSchema, seed: Text(40).optional() });
export const AddHexInput = z.strictObject({ ...HexRef, generate: z.boolean().default(true) });
export const HexRefInput = z.strictObject(HexRef);
export const UpdateHexInput = z.strictObject({
  ...HexRef,
  expectedVersion: z.int().min(0),
  terrain: TerrainSchema.optional(),
  name: Text(60).nullable().optional(),
  landmark: Text(120).nullable().optional(),
  detail: Text(200).nullable().optional(),
  difficult: z.boolean().optional(),
  gmNotes: Text(5000).optional(),
});
export const RerollHexInput = z.strictObject({
  ...HexRef,
  field: z.enum(['terrain', 'landmark', 'detail', 'all']),
});
export const SetRevealedInput = z.strictObject({
  campaignId: CampaignIdSchema,
  hexes: z
    .array(z.strictObject({ q: Coord, r: Coord }))
    .min(1)
    .max(200),
  revealed: z.boolean(),
});
export const PlayerNotesInput = z.strictObject({ ...HexRef, notes: Text(2000) });
const WorldCoord = z.number().min(-400).max(400);
const ObjectLabel = z.string().trim().max(40);
export const AddMarkerInput = z.strictObject({
  campaignId: CampaignIdSchema,
  x: WorldCoord,
  y: WorldCoord,
  icon: MarkerIconSchema,
  label: ObjectLabel.optional(),
  visibility: ObjectVisibilitySchema.default('gm'),
});
/** Upload and place an image in one step, so no orphaned uploads exist (ADR 0012). */
export const AddImageInput = z.strictObject({
  campaignId: CampaignIdSchema,
  file: z
    .file()
    .max(MAP_QUOTAS.imageBytes)
    .mime([...IMAGE_TYPES]),
  x: WorldCoord,
  y: WorldCoord,
  width: z.number().min(0.5).max(20).default(3),
  label: ObjectLabel.optional(),
  visibility: ObjectVisibilitySchema.default('gm'),
});
export const UpdateObjectInput = z.strictObject({
  campaignId: CampaignIdSchema,
  objectId: z.uuid(),
  expectedVersion: z.int().min(0),
  x: WorldCoord.optional(),
  y: WorldCoord.optional(),
  icon: MarkerIconSchema.optional(),
  label: ObjectLabel.nullable().optional(),
  visibility: ObjectVisibilitySchema.optional(),
  width: z.number().min(0.5).max(20).optional(),
});
export const ObjectRefInput = z.strictObject({ campaignId: CampaignIdSchema, objectId: z.uuid() });
/** Split a mouse off onto a hex (`position`), or send it back to the party (`null`). */
export const MoveTokenInput = z.strictObject({
  campaignId: CampaignIdSchema,
  characterId: z.uuid(),
  position: z.strictObject({ x: WorldCoord, y: WorldCoord }).nullable(),
});
/**
 * A brief ripple on everyone's map; nothing is stored. `pingId` lets the sender ignore its own echo. With `siteId`
 * the ping is on that site's location map and `x`/`y` are fractions of its picture.
 */
export const PingInput = z.strictObject({
  campaignId: CampaignIdSchema,
  pingId: z.uuid(),
  siteId: z.uuid().optional(),
  x: WorldCoord,
  y: WorldCoord,
});
export const PingResult = z.object({ delivered: z.boolean() });
/** Replace = delete the current map (hexes, settlements, markers, images) before importing. */
export const ImportMapInput = z.strictObject({
  campaignId: CampaignIdSchema,
  file: MapFileSchema,
  replace: z.boolean().default(false),
});
export const UpdateSettlementInput = z.strictObject({
  campaignId: CampaignIdSchema,
  settlementId: z.uuid(),
  name: Text(60).min(1).optional(),
  notes: Text(2000).optional(),
  gmNotes: Text(5000).optional(),
});

// ---------- Contract

const MAP_RULE = {
  status: 409,
  message: 'That map change is not possible',
  data: z.object({
    rule: z.enum([
      'MAP_NOT_EMPTY',
      'HEX_EXISTS',
      'NOT_ADJACENT',
      'NO_MAP',
      'QUOTA_EXCEEDED',
      'BAD_IMAGE',
      'OFF_MAP',
    ]),
  }),
} as const;
const read = { UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND } as const;
const write = { ...read, FORBIDDEN: errors.FORBIDDEN } as const;

export const mapContract = {
  get: oc.errors(read).input(MapRefInput).output(MapDto),
  generate: oc
    .errors({ ...write, MAP_RULE })
    .input(GenerateMapInput)
    .output(MapDto),
  addHex: oc
    .errors({ ...write, MAP_RULE })
    .input(AddHexInput)
    .output(MapDto),
  updateHex: oc
    .errors({ ...write, VERSION_CONFLICT: errors.VERSION_CONFLICT })
    .input(UpdateHexInput)
    .output(MapDto),
  rerollHex: oc.errors(write).input(RerollHexInput).output(MapDto),
  setRevealed: oc.errors(write).input(SetRevealedInput).output(MapDto),
  deleteHex: oc.errors(write).input(HexRefInput).output(MapDto),
  playerNotes: oc.errors(write).input(PlayerNotesInput).output(MapDto),
  generateSettlement: oc.errors(write).input(HexRefInput).output(MapDto),
  removeSettlement: oc.errors(write).input(HexRefInput).output(MapDto),
  updateSettlement: oc.errors(write).input(UpdateSettlementInput).output(MapDto),
  addMarker: oc
    .errors({ ...write, MAP_RULE })
    .input(AddMarkerInput)
    .output(MapDto),
  addImage: oc
    .errors({ ...write, MAP_RULE })
    .input(AddImageInput)
    .output(MapDto),
  updateObject: oc
    .errors({ ...write, VERSION_CONFLICT: errors.VERSION_CONFLICT })
    .input(UpdateObjectInput)
    .output(MapDto),
  deleteObject: oc.errors(write).input(ObjectRefInput).output(MapDto),
  moveToken: oc
    .errors({ ...write, MAP_RULE })
    .input(MoveTokenInput)
    .output(MapDto),
  ping: oc.errors(read).input(PingInput).output(PingResult),
  /** B-060: the whole map as a version-1 file (GM only; includes GM notes). */
  exportMap: oc.errors(write).input(MapRefInput).output(MapFileSchema),
  importMap: oc
    .errors({ ...write, MAP_RULE })
    .input(ImportMapInput)
    .output(MapDto),
};
