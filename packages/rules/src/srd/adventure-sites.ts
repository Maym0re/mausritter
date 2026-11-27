// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.
import type { RollTable } from '../tables/engine';

export const SITE_CONSTRUCTION: RollTable<string> = {
  id: 'site-construction',
  die: 'd20',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Adventure site toolbox › Adventure site theme › History › Construction',
  },
  entries: [
    { min: 1, max: 1, value: 'Ancient bat cult temple' },
    { min: 2, max: 2, value: 'Long-abandoned watchtower' },
    { min: 3, max: 3, value: "Noblemouse's country manor" },
    { min: 4, max: 4, value: 'Hidden winter storehouse' },
    { min: 5, max: 5, value: 'Burial site of ancient mice' },
    { min: 6, max: 6, value: 'Warren dug by rabbits or foxes' },
    { min: 7, max: 7, value: 'Human house or other building' },
    { min: 8, max: 8, value: 'Sewer or drainage pipes' },
    { min: 9, max: 9, value: 'Claustrophobic ant-dug tunnels' },
    { min: 10, max: 10, value: 'Massive tree, carved out by mice' },
    { min: 11, max: 11, value: "Wizard's tower" },
    { min: 12, max: 12, value: "Settlement's grain mill" },
    { min: 13, max: 13, value: "Rat King's nest" },
    { min: 14, max: 14, value: 'Skeleton of a great beast' },
    { min: 15, max: 15, value: "Witch's academy" },
    { min: 16, max: 16, value: 'Gatehouse to faerie realm' },
    { min: 17, max: 17, value: 'Deep mine' },
    { min: 18, max: 18, value: "Bandit's hideout" },
    { min: 19, max: 19, value: 'Natural cave' },
    { min: 20, max: 20, value: 'Mouse settlement' },
  ],
};

export const SITE_RUINATION: RollTable<string> = {
  id: 'site-ruination',
  die: 'd12',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Adventure site toolbox › Adventure site theme › History › Ruination',
  },
  entries: [
    { min: 1, max: 1, value: 'Flooding' },
    { min: 2, max: 2, value: 'Magical mishap' },
    { min: 3, max: 3, value: 'Age and rot' },
    { min: 4, max: 4, value: 'Human destruction' },
    { min: 5, max: 5, value: 'Overrun by mold' },
    { min: 6, max: 6, value: 'Shifted between realms' },
    { min: 7, max: 7, value: 'Attacked by great beast' },
    { min: 8, max: 8, value: 'Disastrous storm' },
    { min: 9, max: 9, value: 'Haunting spirits' },
    { min: 10, max: 10, value: 'Mysterious abandonment' },
    { min: 11, max: 11, value: 'Internal warfare' },
    { min: 12, max: 12, value: 'Disease' },
  ],
};

export const SITE_INHABITANTS: RollTable<string> = {
  id: 'site-inhabitants',
  die: 'd10',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Adventure site toolbox › Adventure site theme › Denizens › Inhabitants',
  },
  entries: [
    { min: 1, max: 1, value: 'Mice, driven mad or desperate' },
    { min: 2, max: 2, value: 'Mice, magically altered' },
    { min: 3, max: 3, value: 'Rat bandits' },
    { min: 4, max: 4, value: 'Creatures from a distant land' },
    { min: 5, max: 5, value: 'Original residents, strangely twisted' },
    { min: 6, max: 6, value: 'Ghostly spirits' },
    { min: 7, max: 7, value: 'Faerie advance guard' },
    { min: 8, max: 8, value: 'Foul-tempered snake' },
    { min: 9, max: 9, value: 'Infestation of insects' },
    { min: 10, max: 10, value: 'Cat lord and their servants' },
  ],
};

export const SITE_GOALS: RollTable<string> = {
  id: 'site-goals',
  die: 'd8',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Adventure site toolbox › Adventure site theme › Denizens › Searching for or protecting',
  },
  entries: [
    { min: 1, max: 1, value: 'A safe place to live or hide' },
    { min: 2, max: 2, value: 'Cache of fine food' },
    { min: 3, max: 3, value: 'Lost family or friend' },
    { min: 4, max: 4, value: 'Ancient, valuable artworks' },
    { min: 5, max: 5, value: 'The last scraps in a picked-over ruin' },
    { min: 6, max: 6, value: 'Rare alchemical mushrooms' },
    { min: 7, max: 7, value: 'Strange and powerful spell' },
    { min: 8, max: 8, value: 'Vast horde of pips' },
  ],
};

export const SITE_SECRETS: RollTable<string> = {
  id: 'site-secrets',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Adventure site toolbox › Adventure site theme › Secret' },
  entries: [
    { min: 1, max: 1, value: 'Monolith humming with arcane energy' },
    { min: 2, max: 2, value: 'Preserved precursor beast' },
    { min: 3, max: 3, value: 'Signs of human experimentation' },
    { min: 4, max: 4, value: 'Forgotten grave of an ancient queen' },
    { min: 5, max: 5, value: 'Path into the veins of the earth' },
    { min: 6, max: 6, value: 'Portal to faerie realm' },
  ],
};

export const ROOM_TYPES = ['empty', 'obstacle', 'trap', 'puzzle', 'lair'] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export const ROOM_TYPE: RollTable<RoomType> = {
  id: 'room-type',
  die: 'd6',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Adventure site toolbox › Randomly stocking rooms › Room type',
  },
  entries: [
    { min: 1, max: 2, value: 'empty' },
    { min: 3, max: 3, value: 'obstacle' },
    { min: 4, max: 4, value: 'trap' },
    { min: 5, max: 5, value: 'puzzle' },
    { min: 6, max: 6, value: 'lair' },
  ],
};

/** SRD "Room has a creature?": the d6 results that mean yes, by room type. */
export const ROOM_CREATURE: Readonly<Record<RoomType, readonly number[]>> = {
  empty: [1, 2, 3],
  obstacle: [1, 2],
  trap: [1],
  puzzle: [1],
  lair: [1, 2, 3, 4, 5],
};

/** SRD "Room has a treasure?": the d6 results that mean yes, by room type. */
export const ROOM_TREASURE: Readonly<Record<RoomType, readonly number[]>> = {
  empty: [1],
  obstacle: [1],
  trap: [1, 2],
  puzzle: [1, 2, 3, 4, 5],
  lair: [1, 2, 3, 4],
};

export const LAIRS: RollTable<string> = {
  id: 'lairs',
  die: 'd6',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Adventure site toolbox › Randomly stocking rooms › Creatures and lairs',
  },
  entries: [
    { min: 1, max: 1, value: 'Temporary encampment' },
    { min: 2, max: 2, value: 'Recently taken from another creature' },
    { min: 3, max: 3, value: 'Built by mice to hold the creature' },
    { min: 4, max: 4, value: 'Protecting young' },
    { min: 5, max: 5, value: 'Permanent home, newly settled' },
    { min: 6, max: 6, value: 'Permanent home, comfortably appointed' },
  ],
};

export const EMPTY_ROOM_FEATURES: RollTable<string> = {
  id: 'empty-room-features',
  die: 'd20',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Adventure site toolbox › Randomly stocking rooms › Empty rooms',
  },
  entries: [
    { min: 1, max: 1, value: 'Abandoned insect nest' },
    { min: 2, max: 2, value: 'Cluster of mushrooms' },
    { min: 3, max: 3, value: 'Collapsed wall or ceiling' },
    { min: 4, max: 4, value: 'Dried bug shells on the walls' },
    { min: 5, max: 5, value: 'Furniture made of repurposed trash' },
    { min: 6, max: 6, value: 'Huge drawing of bat face on wall' },
    { min: 7, max: 7, value: 'Mess of tables and chairs' },
    { min: 8, max: 8, value: 'Newspaper clipping wallpaper' },
    { min: 9, max: 9, value: 'Overgrown with moss' },
    { min: 10, max: 10, value: 'Painted mural, now faded' },
    { min: 11, max: 11, value: 'Platforms hanging over rapidly flowing water' },
    { min: 12, max: 12, value: 'Roots bursting out of walls/floor/ceiling' },
    { min: 13, max: 13, value: 'Rotting pile of acorns' },
    { min: 14, max: 14, value: 'Scattering of animal teeth' },
    { min: 15, max: 15, value: 'Shiny candy-wrapper banners' },
    { min: 16, max: 16, value: 'Snake skull doorway' },
    { min: 17, max: 17, value: 'Steady drip of water from ceiling' },
    { min: 18, max: 18, value: 'Stern statue of an ancient mouse' },
    { min: 19, max: 19, value: 'Uneven and deeply cracked floor' },
    { min: 20, max: 20, value: 'White quartz altar' },
  ],
};

export const OBSTACLES: RollTable<string> = {
  id: 'obstacles',
  die: 'd8',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Adventure site toolbox › Randomly stocking rooms › Obstacles',
  },
  entries: [
    {
      min: 1,
      max: 1,
      value:
        'Locked door. Key can be found in another room. Knocking the door down takes time and makes noise.',
    },
    { min: 2, max: 2, value: 'Steep climb. Without special equipment, mice risk exhaustion or falling.' },
    { min: 3, max: 3, value: 'Room with an exit in the centre of the roof, 6" away from any wall.' },
    {
      min: 4,
      max: 4,
      value:
        'Device that creates an high-pitched scream. Each Turn spent here or in adjacent rooms gives Frightened Condition.',
    },
    { min: 5, max: 5, value: 'Caved-in section of tunnel, leaving a gap too small to crawl through.' },
    { min: 6, max: 6, value: 'Tunnel completely filled with water.' },
    {
      min: 7,
      max: 7,
      value: 'Wide, deep puddle of mud blocking the way. Gives an Exhausted Condition per 6" traveled.',
    },
    { min: 8, max: 8, value: 'Long, smooth, upwards sloping metal or plastic tube.' },
  ],
};

export const TRAPS: RollTable<string> = {
  id: 'traps',
  die: 'd8',
  source: { doc: 'Mausritter SRD 2.3', section: 'Adventure site toolbox › Randomly stocking rooms › Traps' },
  entries: [
    {
      min: 1,
      max: 1,
      value:
        'Large stone door, chiseled loose from frame. Device behind the door tips it forward when handle is turned.',
    },
    { min: 2, max: 2, value: 'Long hallway flooded with water, electrified by large battery in an alcove.' },
    {
      min: 3,
      max: 3,
      value:
        'Dark room filled with noxious, explosive gas. Distinct smell of rotten eggs. d20 damage if ignited.',
    },
    {
      min: 4,
      max: 4,
      value: 'Thin thread stretched across deadly fall. Safe if traveling slowly, one at a time.',
    },
    { min: 5, max: 5, value: 'Pit blocking the way. A snake is asleep at the bottom.' },
    {
      min: 6,
      max: 6,
      value:
        'Door with three handles in the shape of mushrooms, one safe, the others poison. Poison handles deal d12 magical damage.',
    },
    {
      min: 7,
      max: 7,
      value:
        'Circle of enchanted mushrooms, with a young mouse inside. Those within try desperately to get others to enter.',
    },
    { min: 8, max: 8, value: 'Floor is covered in sticky glue. Requires a STR save to break a foot loose.' },
  ],
};

export const PUZZLES: RollTable<string> = {
  id: 'puzzles',
  die: 'd6',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Adventure site toolbox › Randomly stocking rooms › Puzzles',
  },
  entries: [
    {
      min: 1,
      max: 1,
      value:
        'Room with a floor made of an electrified copper plate. A piece of valuable treasure sits in the centre.',
    },
    {
      min: 2,
      max: 2,
      value:
        'Three feeding bottles with different-colored liquid inside. Each is inert individually but powerful/dangerous when mixed.',
    },
    {
      min: 3,
      max: 3,
      value:
        'A crystal, a magic sword embedded inside. The crystal is very hard, but will dissolve in stomach acid.',
    },
    { min: 4, max: 4, value: 'Treasure is at the bottom of deep well.' },
    {
      min: 5,
      max: 5,
      value: 'Large smooth steel bowl, upside down. Treasure taped to the inside ceiling of the bowl.',
    },
    {
      min: 6,
      max: 6,
      value:
        'Baited mousetrap. The lever is wired to a stone in the wall and will collapse the corridor if triggered',
    },
  ],
};

export type TreasureRoll =
  | {
      readonly kind: 'magic-sword' | 'spell' | 'trinket' | 'valuable' | 'unusual' | 'large' | 'useful';
      readonly text: string;
    }
  | { readonly kind: 'pips'; readonly text: string; readonly container: string; readonly multiplier: number };

export const TREASURE: RollTable<TreasureRoll> = {
  id: 'treasure',
  die: 'd20',
  source: { doc: 'Mausritter SRD 2.3', section: 'Adventure site toolbox › Treasure › Treasure tables' },
  entries: [
    { min: 1, max: 1, value: { kind: 'magic-sword', text: 'Magic sword' } },
    { min: 2, max: 2, value: { kind: 'spell', text: 'Random spell' } },
    { min: 3, max: 3, value: { kind: 'trinket', text: 'Roll for Trinket' } },
    { min: 4, max: 4, value: { kind: 'valuable', text: 'Roll for Valuable treasure' } },
    { min: 5, max: 5, value: { kind: 'unusual', text: 'Roll for Unusual treasure' } },
    { min: 6, max: 8, value: { kind: 'large', text: 'Roll for Large treasure' } },
    { min: 9, max: 10, value: { kind: 'useful', text: 'Roll for Useful treasure' } },
    {
      min: 11,
      max: 11,
      value: { kind: 'pips', text: 'Box containing d6 x 100 pips', container: 'Box', multiplier: 100 },
    },
    {
      min: 12,
      max: 14,
      value: { kind: 'pips', text: 'Bag containing d6 x 50 pips', container: 'Bag', multiplier: 50 },
    },
    {
      min: 15,
      max: 17,
      value: { kind: 'pips', text: 'Purse containing d6 x 10 pips', container: 'Purse', multiplier: 10 },
    },
    {
      min: 18,
      max: 20,
      value: {
        kind: 'pips',
        text: 'Loose scattering of d6 x 5 pips',
        container: 'Loose scattering',
        multiplier: 5,
      },
    },
  ],
};

/** `slots` and `value` (pips) when the SRD gives them, e.g. "Silver chain (2 slots, 500p)". */
export type TreasureItem = { readonly text: string; readonly slots?: number; readonly value?: number };

export const TRINKETS: RollTable<TreasureItem> = {
  id: 'trinkets',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Adventure site toolbox › Treasure › Treasure tables' },
  entries: [
    { min: 1, max: 1, value: { text: 'Ghost lantern (casts a light that banishes ghosts)' } },
    { min: 2, max: 2, value: { text: 'Speaking shells (one speaks what the other hears)' } },
    { min: 3, max: 3, value: { text: 'Breathing straw (tube that always contains air)' } },
    { min: 4, max: 4, value: { text: "Bat cultist's dagger (grants passage into sanctum)" } },
    { min: 5, max: 5, value: { text: 'Magic beans (grow fully in d6 Turns)' } },
    { min: 6, max: 6, value: { text: 'Working human device (make up something fun)' } },
  ],
};

export const VALUABLE_TREASURE: RollTable<TreasureItem> = {
  id: 'valuable-treasure',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Adventure site toolbox › Treasure › Treasure tables' },
  entries: [
    { min: 1, max: 1, value: { text: 'Wheel of fine aged cheese (100p)', value: 100 } },
    { min: 2, max: 2, value: { text: 'Silver chain (2 slots, 500p)', slots: 2, value: 500 } },
    { min: 3, max: 3, value: { text: 'Jeweled pendant (400p)', value: 400 } },
    { min: 4, max: 4, value: { text: 'Gold ring (500p)', value: 500 } },
    { min: 5, max: 5, value: { text: 'Polished diamond (1000p)', value: 1000 } },
    { min: 6, max: 6, value: { text: 'String of pearls (2 slots, 1500p)', slots: 2, value: 1500 } },
  ],
};

export const LARGE_TREASURE: RollTable<TreasureItem> = {
  id: 'large-treasure',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Adventure site toolbox › Treasure › Treasure tables' },
  entries: [
    { min: 1, max: 1, value: { text: 'Oversized silver spoon (2 slots, 300p)', slots: 2, value: 300 } },
    { min: 2, max: 2, value: { text: 'Ivory comb (4 slots, 400p)', slots: 4, value: 400 } },
    { min: 3, max: 3, value: { text: 'Huge bottle of fine brandy (4 slots, 500p)', slots: 4, value: 500 } },
    { min: 4, max: 4, value: { text: 'Ancient mouse statue (4 slots, 500p)', slots: 4, value: 500 } },
    { min: 5, max: 5, value: { text: 'Ancient mouse throne (6 slots, 1000p)', slots: 6, value: 1000 } },
    { min: 6, max: 6, value: { text: 'Giant golden wristwatch (4 slots, 1000p)', slots: 4, value: 1000 } },
  ],
};

export const UNUSUAL_TREASURE: RollTable<TreasureItem> = {
  id: 'unusual-treasure',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Adventure site toolbox › Treasure › Treasure tables' },
  entries: [
    { min: 1, max: 1, value: { text: 'Bundle of pungent herbs (200p to an apothecary)' } },
    { min: 2, max: 2, value: { text: 'Odd-coloured dried mushrooms (200p to a witch)' } },
    { min: 3, max: 3, value: { text: 'Eerily glowing stone (300p to a wizard)' } },
    { min: 4, max: 4, value: { text: 'Heirloom of sentimental value to a noblemouse' } },
    { min: 5, max: 5, value: { text: 'Legal documents granting land rights to the holder' } },
    { min: 6, max: 6, value: { text: 'Treasure map' } },
  ],
};

export const USEFUL_TREASURE: RollTable<TreasureItem> = {
  id: 'useful-treasure',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Adventure site toolbox › Treasure › Treasure tables' },
  entries: [
    { min: 1, max: 1, value: { text: 'd6 packs of rations, well preserved' } },
    { min: 2, max: 2, value: { text: 'd6 bundles of torches' } },
    { min: 3, max: 3, value: { text: 'Mundane weapon' } },
    { min: 4, max: 4, value: { text: 'Mundane armour' } },
    { min: 5, max: 5, value: { text: 'Mundane utility item' } },
    { min: 6, max: 6, value: { text: 'Lost mouse, willing to help' } },
  ],
};

export type MagicSword = { readonly name: string; readonly power: string };
export const MAGIC_SWORDS: RollTable<MagicSword> = {
  id: 'magic-swords',
  die: 'd10',
  source: { doc: 'Mausritter SRD 2.3', section: 'Adventure site toolbox › Magic swords' },
  entries: [
    {
      min: 1,
      max: 1,
      value: { name: 'Wrought iron', power: 'While wielded: You roll critical damage Saves with Advantage' },
    },
    {
      min: 2,
      max: 2,
      value: {
        name: 'Intricate Fae design',
        power: 'While wielded: You may disguise yourself as any mouse-sized creature',
      },
    },
    { min: 3, max: 3, value: { name: 'Rusty nail', power: 'Critical damage: Give a Frightened Condition' } },
    {
      min: 4,
      max: 4,
      value: { name: 'Snake fang', power: 'Critical damage: Deal d6 additional damage to DEX' },
    },
    {
      min: 5,
      max: 5,
      value: {
        name: "Toy soldier's sabre",
        power: 'While wielded: If you lead a warband, they have +1 Armour',
      },
    },
    {
      min: 6,
      max: 6,
      value: { name: 'Water-worn glass', power: 'While wielded: You can hold breath underwater for 1 Turn' },
    },
    { min: 7, max: 7, value: { name: 'Wolf tooth', power: 'Critical damage: Your next attack is Enhanced' } },
    {
      min: 8,
      max: 8,
      value: {
        name: 'Silver sewing needle',
        power: 'Critical damage: Clear all usage dots from a non-spell item in your inventory',
      },
    },
    { min: 9, max: 9, value: { name: 'Thorny rose stem', power: 'Critical damage: Remove a Condition' } },
    {
      min: 10,
      max: 10,
      value: {
        name: 'Congealed shadow',
        power: 'While wielded: You are invisible when standing perfectly still',
      },
    },
  ],
};

export type SwordCurse = { readonly curse: string; readonly liftedBy: string };
export const SWORD_CURSES: RollTable<SwordCurse> = {
  id: 'sword-curses',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Adventure site toolbox › Magic swords › Cursed swords' },
  entries: [
    {
      min: 1,
      max: 1,
      value: {
        curse: 'Roll critical damage saves with Disadvantage',
        liftedBy: 'Making a selfless sacrifice in a life or death situation',
      },
    },
    {
      min: 2,
      max: 2,
      value: {
        curse: 'When you gain an Exhausted Condition, gain another',
        liftedBy: 'Trading places with a poor farmer for a season',
      },
    },
    {
      min: 3,
      max: 3,
      value: {
        curse: 'Make a WIL save to not attack when threatened',
        liftedBy: 'Making lasting peace with a mortal enemy',
      },
    },
    {
      min: 4,
      max: 4,
      value: {
        curse: 'Reaction rolls are made with -1 modifier',
        liftedBy: 'Giving away everything you own, no cheating',
      },
    },
    {
      min: 5,
      max: 5,
      value: {
        curse: 'If you see an ally take damage, take a Frightened Condition',
        liftedBy: "Fulfilling a mouse's dying wish",
      },
    },
    {
      min: 6,
      max: 6,
      value: {
        curse: 'Spells cast in your presence always mark usage',
        liftedBy: "Destroying an owl sorcerer's source of power",
      },
    },
  ],
};
