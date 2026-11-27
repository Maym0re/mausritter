import { oc } from '@orpc/contract';
import { z } from 'zod';
import { SETTLEMENT_SIZES_LIST, TERRAIN_LIST } from './map-constants';
import { CampaignIdSchema, MemberRoleSchema, errors } from './common';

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
  playerNotes: z.string(),
  gmNotes: z.string().nullable(),
  version: z.int(),
});
export type HexDto = z.infer<typeof HexDto>;

export const MapDto = z.object({
  role: MemberRoleSchema,
  exists: z.boolean(),
  seed: z.string().nullable(),
  hexes: z.array(HexDto),
  settlements: z.array(SettlementDto),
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
  data: z.object({ rule: z.enum(['MAP_NOT_EMPTY', 'HEX_EXISTS', 'NOT_ADJACENT']) }),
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
};
