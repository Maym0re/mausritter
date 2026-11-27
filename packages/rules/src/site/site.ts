import { z } from 'zod';
import { deriveSeed, seededRng, type Rng } from '../dice/rng';
import { rollOnTable } from '../tables/engine';
import { SPELLS } from '../srd/magic';
import {
  EMPTY_ROOM_FEATURES,
  LAIRS,
  LARGE_TREASURE,
  MAGIC_SWORDS,
  OBSTACLES,
  PUZZLES,
  ROOM_CREATURE,
  ROOM_TREASURE,
  ROOM_TYPE,
  ROOM_TYPES,
  SITE_CONSTRUCTION,
  SITE_GOALS,
  SITE_INHABITANTS,
  SITE_RUINATION,
  SITE_SECRETS,
  SWORD_CURSES,
  TRAPS,
  TREASURE,
  TRINKETS,
  UNUSUAL_TREASURE,
  USEFUL_TREASURE,
  VALUABLE_TREASURE,
  type RoomType,
} from '../srd/adventure-sites';

/**
 * SRD "Adventure site toolbox" (rule ids SITE-1 … SITE-5):
 * SITE-1 theme: construction d20, ruination d12, inhabitants d10 … searching for/protecting d8, secret d6
 * SITE-2 stock a room with three d6: room type, whether a creature is present, whether treasure is here
 *        (the yes-results depend on the room type)
 * SITE-3 room detail by type: empty-room feature d20, obstacle d8, trap d8, puzzle d6, lair d6
 * SITE-4 treasure hoard: d20 twice on Treasure, plus one d20 for each true question (former settlement/castle/
 *        dungeon; highly magical; defended by a great beast or devious trap; great adversity). Sub-rolls: magic
 *        sword d10 (1-in-6 cursed, curse d6), random spell 2d8, trinket/valuable/large/unusual/useful d6,
 *        pips d6 × the container's multiplier
 * SITE-5 a d6 encounter table for the site, written by the GM (1–3 common, 4–5 uncommon, 6 strange or dangerous)
 */

export const THEME_PARTS = ['construction', 'ruination', 'inhabitants', 'goal', 'secret'] as const;
export type ThemePart = (typeof THEME_PARTS)[number];

const Text = (max: number) => z.string().max(max);

export const SiteThemeSchema = z.strictObject({
  construction: Text(120),
  ruination: Text(120),
  inhabitants: Text(120),
  goal: Text(120),
  secret: Text(120),
});
export type SiteTheme = z.infer<typeof SiteThemeSchema>;

export const TREASURE_KINDS = [
  'magic-sword',
  'spell',
  'trinket',
  'valuable',
  'unusual',
  'large',
  'useful',
  'pips',
] as const;

export const TreasureFindSchema = z.strictObject({
  kind: z.enum(TREASURE_KINDS),
  text: Text(200),
  pips: z.int().min(0).optional(),
  slots: z.int().min(1).max(6).optional(),
  value: z.int().min(0).optional(),
  spellKey: z.string().max(60).optional(),
  sword: z
    .strictObject({
      name: Text(60),
      power: Text(200),
      curse: z.strictObject({ curse: Text(200), liftedBy: Text(200) }).nullable(),
    })
    .optional(),
});
export type TreasureFind = z.infer<typeof TreasureFindSchema>;

export const SiteRoomSchema = z.strictObject({
  type: z.enum(ROOM_TYPES),
  creature: z.boolean(),
  treasure: z.boolean(),
  /** The type's detail: empty-room feature, obstacle, trap, puzzle or lair. */
  detail: Text(300),
  hoard: z.array(TreasureFindSchema).max(8),
  notes: Text(2000),
});
export type SiteRoom = z.infer<typeof SiteRoomSchema>;

export const MAX_SITE_ROOMS = 30;
export const SiteDocumentSchema = z.strictObject({
  schemaVersion: z.literal(1),
  theme: SiteThemeSchema,
  rooms: z.array(SiteRoomSchema).max(MAX_SITE_ROOMS),
  /** SITE-5: the GM's d6 encounter table. */
  encounters: z.array(Text(200)).length(6),
});
export type SiteDocument = z.infer<typeof SiteDocumentSchema>;

const THEME_TABLES = {
  construction: SITE_CONSTRUCTION,
  ruination: SITE_RUINATION,
  inhabitants: SITE_INHABITANTS,
  goal: SITE_GOALS,
  secret: SITE_SECRETS,
} as const;

/** SITE-1 */
export function rollThemePart(rng: Rng, part: ThemePart): string {
  return rollOnTable(THEME_TABLES[part], rng).value;
}

export function rollTheme(rng: Rng): SiteTheme {
  return {
    construction: rollThemePart(rng, 'construction'),
    ruination: rollThemePart(rng, 'ruination'),
    inhabitants: rollThemePart(rng, 'inhabitants'),
    goal: rollThemePart(rng, 'goal'),
    secret: rollThemePart(rng, 'secret'),
  };
}

/** SITE-3 */
export function rollRoomDetail(rng: Rng, type: RoomType): string {
  switch (type) {
    case 'empty':
      return rollOnTable(EMPTY_ROOM_FEATURES, rng).value;
    case 'obstacle':
      return rollOnTable(OBSTACLES, rng).value;
    case 'trap':
      return rollOnTable(TRAPS, rng).value;
    case 'puzzle':
      return rollOnTable(PUZZLES, rng).value;
    case 'lair':
      return rollOnTable(LAIRS, rng).value;
  }
}

/** SITE-4 (magic swords): d10 for the sword, then 1-in-6 that it is cursed (d6 for the curse). */
export function rollMagicSword(rng: Rng): {
  name: string;
  power: string;
  curse: { curse: string; liftedBy: string } | null;
} {
  const sword = rollOnTable(MAGIC_SWORDS, rng).value;
  const cursed = rng.int(1, 6) === 1;
  const curse = cursed ? rollOnTable(SWORD_CURSES, rng).value : null;
  return { name: sword.name, power: sword.power, curse: curse ? { ...curse } : null };
}

/** SITE-4: one roll on the Treasure table, resolved through its sub-table. */
export function rollTreasureFind(rng: Rng): TreasureFind {
  const roll = rollOnTable(TREASURE, rng).value;
  switch (roll.kind) {
    case 'pips': {
      const pips = rng.int(1, 6) * roll.multiplier;
      return { kind: 'pips', text: `${roll.container} of ${pips} pips`, pips };
    }
    case 'magic-sword': {
      const sword = rollMagicSword(rng);
      return {
        kind: 'magic-sword',
        text: `Magic sword: ${sword.name}${sword.curse ? ' (cursed)' : ''}`,
        sword,
      };
    }
    case 'spell': {
      const spell = rollOnTable(SPELLS, rng).value;
      return { kind: 'spell', text: `Spell: ${spell.name}`, spellKey: spell.key };
    }
    default: {
      const table = {
        trinket: TRINKETS,
        valuable: VALUABLE_TREASURE,
        large: LARGE_TREASURE,
        unusual: UNUSUAL_TREASURE,
        useful: USEFUL_TREASURE,
      }[roll.kind];
      const item = rollOnTable(table, rng).value;
      return { kind: roll.kind, ...item };
    }
  }
}

/** SITE-4: a hoard is 2 rolls plus one per true question (0–4). */
export function rollHoard(rng: Rng, bonuses = 0): TreasureFind[] {
  const count = 2 + Math.max(0, Math.min(4, Math.trunc(bonuses)));
  return Array.from({ length: count }, () => rollTreasureFind(rng));
}

/** SITE-2/3 (+ SITE-4 when the room has treasure, with no bonus questions answered yet). */
export function stockRoom(rng: Rng): SiteRoom {
  const type = rollOnTable(ROOM_TYPE, rng).value;
  const creature = ROOM_CREATURE[type].includes(rng.int(1, 6));
  const treasure = ROOM_TREASURE[type].includes(rng.int(1, 6));
  const detail = rollRoomDetail(rng, type);
  return { type, creature, treasure, detail, hoard: treasure ? rollHoard(rng) : [], notes: '' };
}

/** A whole site from a seed. Each part has its own derived seed, so rerolling one never reshuffles the others. */
export function generateSite(seed: string, roomCount: number): SiteDocument {
  const rooms = Math.max(1, Math.min(MAX_SITE_ROOMS, Math.trunc(roomCount)));
  return {
    schemaVersion: 1,
    theme: rollTheme(seededRng(deriveSeed(seed, 'theme'))),
    rooms: Array.from({ length: rooms }, (_, i) => stockRoom(seededRng(deriveSeed(seed, `room-${i + 1}`)))),
    encounters: ['', '', '', '', '', ''],
  };
}
