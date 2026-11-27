import { z } from 'zod';
import {
  MAP_QUOTAS,
  MARKER_ICONS,
  OBJECT_VISIBILITIES,
  SETTLEMENT_SIZES_LIST,
  TERRAIN_LIST,
} from './map-constants';

/**
 * Hexcrawl map file, version 1 (B-060). A GM's backup or a map shared between campaigns.
 * Settlements are referenced by local ids ("s1", "s2"…) so the file has no database ids.
 * Uploaded images are not included (they can be large); markers are.
 */
export const MAP_FILE_FORMAT = 'burrow.hexmap';
export const MAP_FILE_LIMITS = { hexes: 2000, settlements: 500 } as const;

const Coord = z.int().min(-200).max(200);
const LocalId = z.string().regex(/^s\d{1,4}$/);
const Text = (max: number) => z.string().max(max);

const SettlementFile = z.strictObject({
  id: LocalId,
  name: Text(60).min(1),
  size: z.enum(SETTLEMENT_SIZES_LIST),
  sizeLabel: Text(60),
  governance: Text(120),
  inhabitants: Text(120),
  features: z.array(Text(120)).max(4),
  industries: z.array(Text(120)).max(4),
  event: Text(200),
  tavern: z.strictObject({ name: Text(80), specialty: Text(120) }).nullable(),
  notes: Text(2000),
  gmNotes: Text(5000),
});

const HexFile = z.strictObject({
  q: Coord,
  r: Coord,
  terrain: z.enum(TERRAIN_LIST),
  name: Text(60).nullable(),
  landmark: Text(120).nullable(),
  detail: Text(200).nullable(),
  settlement: LocalId.nullable(),
  revealed: z.boolean(),
  difficult: z.boolean(),
  playerNotes: Text(2000),
  gmNotes: Text(5000),
});

const MarkerFile = z.strictObject({
  x: z.number().min(-400).max(400),
  y: z.number().min(-400).max(400),
  icon: z.enum(MARKER_ICONS),
  label: Text(40).nullable(),
  visibility: z.enum(OBJECT_VISIBILITIES),
});

export const MapFileSchema = z
  .strictObject({
    format: z.literal(MAP_FILE_FORMAT),
    version: z.literal(1),
    exportedAt: z.iso.datetime({ offset: true }),
    seed: Text(40).nullable(),
    party: z.strictObject({ q: Coord, r: Coord }).nullable(),
    hexes: z.array(HexFile).min(1).max(MAP_FILE_LIMITS.hexes),
    settlements: z.array(SettlementFile).max(MAP_FILE_LIMITS.settlements),
    markers: z.array(MarkerFile).max(MAP_QUOTAS.markersPerMap),
  })
  .superRefine((file, ctx) => {
    const keys = new Set<string>();
    for (const [i, h] of file.hexes.entries()) {
      const key = `${h.q},${h.r}`;
      if (keys.has(key))
        ctx.addIssue({ code: 'custom', path: ['hexes', i], message: `Hex ${key} appears twice` });
      keys.add(key);
    }
    const ids = new Set<string>();
    for (const [i, s] of file.settlements.entries()) {
      if (ids.has(s.id))
        ctx.addIssue({
          code: 'custom',
          path: ['settlements', i, 'id'],
          message: `Settlement ${s.id} appears twice`,
        });
      ids.add(s.id);
    }
    for (const [i, h] of file.hexes.entries()) {
      if (h.settlement && !ids.has(h.settlement))
        ctx.addIssue({
          code: 'custom',
          path: ['hexes', i, 'settlement'],
          message: `Unknown settlement ${h.settlement}`,
        });
    }
    if (file.party && !keys.has(`${file.party.q},${file.party.r}`))
      ctx.addIssue({ code: 'custom', path: ['party'], message: 'The party is not on a hex of this map' });
  });
export type MapFile = z.infer<typeof MapFileSchema>;
