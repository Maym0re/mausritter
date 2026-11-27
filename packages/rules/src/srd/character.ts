// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.
import type { RollTable } from '../tables/engine';

export type Background = {
  readonly key: string;
  readonly hp: number;
  readonly pips: number;
  readonly name: string;
  readonly itemA: string;
  readonly itemB: string;
};

/** SRD "Backgrounds": cross-reference HP (d6) with pips (d6). */
export const BACKGROUNDS: readonly Background[] = [
  {
    key: 'test-subject',
    hp: 1,
    pips: 1,
    name: 'Test subject',
    itemA: 'Spell: Magic missile',
    itemB: 'Lead coat (Heavy armour)',
  },
  {
    key: 'kitchen-forager',
    hp: 1,
    pips: 2,
    name: 'Kitchen forager',
    itemA: 'Shield & jerkin (Light armour)',
    itemB: 'Cookpots',
  },
  {
    key: 'cage-dweller',
    hp: 1,
    pips: 3,
    name: 'Cage dweller',
    itemA: 'Spell: Be understood',
    itemB: 'Bottle of milk',
  },
  { key: 'hedge-witch', hp: 1, pips: 4, name: 'Hedge witch', itemA: 'Spell: Heal', itemB: 'Incense stick' },
  {
    key: 'leatherworker',
    hp: 1,
    pips: 5,
    name: 'Leatherworker',
    itemA: 'Shield & jerkin (Light armour)',
    itemB: 'Shears',
  },
  {
    key: 'street-tough',
    hp: 1,
    pips: 6,
    name: 'Street tough',
    itemA: 'Dagger (Light, d6)',
    itemB: 'Flask of coffee',
  },
  {
    key: 'mendicant-priest',
    hp: 2,
    pips: 1,
    name: 'Mendicant priest',
    itemA: 'Spell: Restore',
    itemB: 'Holy symbol',
  },
  {
    key: 'beetleherd',
    hp: 2,
    pips: 2,
    name: 'Beetleherd',
    itemA: 'Hireling: Loyal beetle',
    itemB: 'Pole, 6"',
  },
  {
    key: 'ale-brewer',
    hp: 2,
    pips: 3,
    name: 'Ale brewer',
    itemA: 'Hireling: Drunken torchbearer',
    itemB: 'Small barrel of ale',
  },
  { key: 'fishermouse', hp: 2, pips: 4, name: 'Fishermouse', itemA: 'Net', itemB: 'Needle (Light, d6)' },
  {
    key: 'blacksmith',
    hp: 2,
    pips: 5,
    name: 'Blacksmith',
    itemA: 'Hammer (Medium, d6/d8)',
    itemB: 'Metal file',
  },
  { key: 'wireworker', hp: 2, pips: 6, name: 'Wireworker', itemA: 'Wire, spool', itemB: 'Electric lantern' },
  {
    key: 'woodcutter',
    hp: 3,
    pips: 1,
    name: 'Woodcutter',
    itemA: 'Axe (Medium, d6/d8)',
    itemB: 'Twine, roll',
  },
  {
    key: 'bat-cultist',
    hp: 3,
    pips: 2,
    name: 'Bat cultist',
    itemA: 'Spell: Darkness',
    itemB: 'Bag of bat teeth',
  },
  { key: 'tin-miner', hp: 3, pips: 3, name: 'Tin miner', itemA: 'Pickaxe (Medium, d6/d8)', itemB: 'Lantern' },
  {
    key: 'trash-collector',
    hp: 3,
    pips: 4,
    name: 'Trash collector',
    itemA: 'Trashhook (Heavy, d10)',
    itemB: 'Mirror',
  },
  { key: 'wall-rover', hp: 3, pips: 5, name: 'Wall rover', itemA: 'Fishhook', itemB: 'Thread, spool' },
  {
    key: 'merchant',
    hp: 3,
    pips: 6,
    name: 'Merchant',
    itemA: 'Hireling: Pack rat',
    itemB: '20p IOU from a noblemouse',
  },
  {
    key: 'raft-crew',
    hp: 4,
    pips: 1,
    name: 'Raft crew',
    itemA: 'Hammer (Medium, d6/d8)',
    itemB: 'Wooden spikes',
  },
  { key: 'worm-wrangler', hp: 4, pips: 2, name: 'Worm wrangler', itemA: 'Pole, 6"', itemB: 'Soap' },
  { key: 'sparrow-rider', hp: 4, pips: 3, name: 'Sparrow rider', itemA: 'Fishhook', itemB: 'Goggles' },
  { key: 'sewer-guide', hp: 4, pips: 4, name: 'Sewer guide', itemA: 'Metal file', itemB: 'Thread, spool' },
  {
    key: 'prison-guard',
    hp: 4,
    pips: 5,
    name: 'Prison guard',
    itemA: 'Chain, 6"',
    itemB: 'Spear (Heavy, d10)',
  },
  {
    key: 'fungus-farmer',
    hp: 4,
    pips: 6,
    name: 'Fungus farmer',
    itemA: 'Dried mushroom (as rations)',
    itemB: 'Spore mask',
  },
  { key: 'dam-builder', hp: 5, pips: 1, name: 'Dam builder', itemA: 'Shovel', itemB: 'Wooden spikes' },
  { key: 'cartographer', hp: 5, pips: 2, name: 'Cartographer', itemA: 'Quill & ink', itemB: 'Compass' },
  { key: 'trap-thief', hp: 5, pips: 3, name: 'Trap thief', itemA: 'Block of cheese', itemB: 'Glue' },
  { key: 'vagabond', hp: 5, pips: 4, name: 'Vagabond', itemA: 'Tent', itemB: 'Treasure map, dubious' },
  {
    key: 'grain-farmer',
    hp: 5,
    pips: 5,
    name: 'Grain farmer',
    itemA: 'Spear (Heavy, d10)',
    itemB: 'Whistle',
  },
  {
    key: 'message-runner',
    hp: 5,
    pips: 6,
    name: 'Message runner',
    itemA: 'Bedroll',
    itemB: 'Documents, sealed',
  },
  {
    key: 'troubadour',
    hp: 6,
    pips: 1,
    name: 'Troubadour',
    itemA: 'Musical instrument',
    itemB: 'Disguise kit',
  },
  { key: 'gambler', hp: 6, pips: 2, name: 'Gambler', itemA: 'Set of loaded dice', itemB: 'Mirror' },
  { key: 'sap-tapper', hp: 6, pips: 3, name: 'Sap tapper', itemA: 'Bucket', itemB: 'Wooden spikes' },
  { key: 'bee-keeper', hp: 6, pips: 4, name: 'Bee keeper', itemA: 'Jar of honey', itemB: 'Net' },
  {
    key: 'librarian',
    hp: 6,
    pips: 5,
    name: 'Librarian',
    itemA: 'Scrap of obscure book',
    itemB: 'Quill & ink',
  },
  {
    key: 'pauper-noblemouse',
    hp: 6,
    pips: 6,
    name: 'Pauper noblemouse',
    itemA: 'Felt hat',
    itemB: 'Perfume',
  },
];

export function backgroundFor(hp: number, pips: number): Background {
  const b = BACKGROUNDS.find((x) => x.hp === hp && x.pips === pips);
  if (!b) throw new RangeError(`No background for HP ${hp}, pips ${pips}`);
  return b;
}

export type Birthsign = { readonly key: string; readonly sign: string; readonly disposition: string };
export const BIRTHSIGNS: RollTable<Birthsign> = {
  id: 'birthsign',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Make a mouse › Birthsign' },
  entries: [
    { min: 1, max: 1, value: { key: 'star', sign: 'Star', disposition: 'Brave / Reckless' } },
    { min: 2, max: 2, value: { key: 'wheel', sign: 'Wheel', disposition: 'Industrious / Unimaginative' } },
    { min: 3, max: 3, value: { key: 'acorn', sign: 'Acorn', disposition: 'Inquisitive / Stubborn' } },
    { min: 4, max: 4, value: { key: 'storm', sign: 'Storm', disposition: 'Generous / Wrathful' } },
    { min: 5, max: 5, value: { key: 'moon', sign: 'Moon', disposition: 'Wise / Mysterious' } },
    { min: 6, max: 6, value: { key: 'mother', sign: 'Mother', disposition: 'Nurturing / Worrying' } },
  ],
};

export const COAT_COLORS: RollTable<string> = {
  id: 'coat-color',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Make a mouse › Coat › Color' },
  entries: [
    { min: 1, max: 1, value: 'Chocolate' },
    { min: 2, max: 2, value: 'Black' },
    { min: 3, max: 3, value: 'White' },
    { min: 4, max: 4, value: 'Tan' },
    { min: 5, max: 5, value: 'Grey' },
    { min: 6, max: 6, value: 'Blue' },
  ],
};

export const COAT_PATTERNS: RollTable<string> = {
  id: 'coat-pattern',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Make a mouse › Coat › Pattern' },
  entries: [
    { min: 1, max: 1, value: 'Solid' },
    { min: 2, max: 2, value: 'Brindle' },
    { min: 3, max: 3, value: 'Patchy' },
    { min: 4, max: 4, value: 'Banded' },
    { min: 5, max: 5, value: 'Marbled' },
    { min: 6, max: 6, value: 'Flecked' },
  ],
};

export const PHYSICAL_DETAILS: RollTable<string> = {
  id: 'physical-detail',
  die: 'd66',
  source: { doc: 'Mausritter SRD 2.3', section: 'Make a mouse › Detail' },
  entries: [
    { min: 11, max: 11, value: 'Scarred body' },
    { min: 12, max: 12, value: 'Corpulent body' },
    { min: 13, max: 13, value: 'Skeletal body' },
    { min: 14, max: 14, value: 'Willowy body' },
    { min: 15, max: 15, value: 'Tiny body' },
    { min: 16, max: 16, value: 'Massive body' },
    { min: 21, max: 21, value: 'War paint' },
    { min: 22, max: 22, value: 'Foreign clothes' },
    { min: 23, max: 23, value: 'Elegant clothes' },
    { min: 24, max: 24, value: 'Patched clothes' },
    { min: 25, max: 25, value: 'Fashionable clothes' },
    { min: 26, max: 26, value: 'Unwashed clothes' },
    { min: 31, max: 31, value: 'Missing ear' },
    { min: 32, max: 32, value: 'Lumpy face' },
    { min: 33, max: 33, value: 'Beautiful face' },
    { min: 34, max: 34, value: 'Round face' },
    { min: 35, max: 35, value: 'Delicate face' },
    { min: 36, max: 36, value: 'Elongated face' },
    { min: 41, max: 41, value: 'Groomed fur' },
    { min: 42, max: 42, value: 'Dreadlocks' },
    { min: 43, max: 43, value: 'Dyed fur' },
    { min: 44, max: 44, value: 'Shaved fur' },
    { min: 45, max: 45, value: 'Frizzy fur' },
    { min: 46, max: 46, value: 'Silky fur' },
    { min: 51, max: 51, value: 'Night black eyes' },
    { min: 52, max: 52, value: 'Eye patch' },
    { min: 53, max: 53, value: 'Blood red eyes' },
    { min: 54, max: 54, value: 'Wise eyes' },
    { min: 55, max: 55, value: 'Sharp eyes' },
    { min: 56, max: 56, value: 'Luminous eyes' },
    { min: 61, max: 61, value: 'Cropped tail' },
    { min: 62, max: 62, value: 'Whip-like tail' },
    { min: 63, max: 63, value: 'Tufted tail' },
    { min: 64, max: 64, value: 'Stubby tail' },
    { min: 65, max: 65, value: 'Prehensile tail' },
    { min: 66, max: 66, value: 'Curly tail' },
  ],
};
