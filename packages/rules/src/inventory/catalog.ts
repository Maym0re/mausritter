import type { ItemCategory, ItemEntry } from './model';

/**
 * Item templates from SRD 2.3 "Weapons", "Armour", "Essential items" and "Gear and prices".
 * Size 2 for two-handed weapons and armour (SRD "Inventory slots": "larger items, such as
 * two-handed weapons and armour take up two slots").
 *
 * SRD inconsistency kept as written: heavy armour says "Prevents 1 damage" and costs 150p in
 * "Armour", but 500p in "Gear and prices". We use the "Armour" text for protection and the
 * price list for value. Review against the printed book (docs/rules/inventory.md).
 */
export type ItemTemplate = Omit<ItemEntry, 'id' | 'slots' | 'usage'> & { readonly key: string };

const t = (tpl: ItemTemplate): ItemTemplate => tpl;

export const ITEM_TEMPLATES = {
  'weapon.improvised': t({
    key: 'weapon.improvised',
    kind: 'item',
    name: 'Improvised weapon',
    category: 'weapon',
    size: 1,
    maxUsage: 3,
    damage: 'd6',
    value: 1,
    notes: 'Always mark usage after a fight.',
  }),
  'weapon.light': t({
    key: 'weapon.light',
    kind: 'item',
    name: 'Light weapon',
    category: 'weapon',
    size: 1,
    maxUsage: 3,
    damage: 'd6',
    value: 10,
    notes: 'Two weapons: roll both, use the best.',
  }),
  'weapon.medium': t({
    key: 'weapon.medium',
    kind: 'item',
    name: 'Medium weapon',
    category: 'weapon',
    size: 1,
    maxUsage: 3,
    damage: 'd6/d8',
    value: 20,
    notes: 'd6 in one paw, d8 in both.',
  }),
  'weapon.heavy': t({
    key: 'weapon.heavy',
    kind: 'item',
    name: 'Heavy weapon',
    category: 'weapon',
    size: 2,
    maxUsage: 3,
    damage: 'd10',
    value: 40,
    notes: 'Wielded in both paws.',
  }),
  'weapon.light-ranged': t({
    key: 'weapon.light-ranged',
    kind: 'item',
    name: 'Light ranged weapon',
    category: 'weapon',
    size: 1,
    maxUsage: 3,
    damage: 'd6',
    value: 10,
  }),
  'weapon.heavy-ranged': t({
    key: 'weapon.heavy-ranged',
    kind: 'item',
    name: 'Heavy ranged weapon',
    category: 'weapon',
    size: 2,
    maxUsage: 3,
    damage: 'd8',
    value: 40,
    notes: 'Wielded in both paws.',
  }),
  'ammo.stones': t({
    key: 'ammo.stones',
    kind: 'item',
    name: 'Stones, pouch',
    category: 'ammo',
    size: 1,
    maxUsage: 3,
    value: 1,
    notes: 'Carried in a body slot.',
  }),
  'ammo.arrows': t({
    key: 'ammo.arrows',
    kind: 'item',
    name: 'Arrows, quiver',
    category: 'ammo',
    size: 1,
    maxUsage: 3,
    value: 5,
    notes: 'Carried in a body slot.',
  }),
  'armour.light': t({
    key: 'armour.light',
    kind: 'item',
    name: 'Light armour',
    category: 'armour',
    size: 2,
    maxUsage: 3,
    armour: 1,
    value: 150,
    notes: 'Worn in off paw and one body slot.',
  }),
  'armour.heavy': t({
    key: 'armour.heavy',
    kind: 'item',
    name: 'Heavy armour',
    category: 'armour',
    size: 2,
    maxUsage: 3,
    armour: 1,
    value: 500,
    notes: 'Worn in two body slots.',
  }),
  'light.torches': t({
    key: 'light.torches',
    kind: 'item',
    name: 'Torches',
    category: 'light',
    size: 1,
    maxUsage: 3,
    value: 10,
    notes: 'Mark usage every 6 Turns.',
  }),
  'light.lantern': t({
    key: 'light.lantern',
    kind: 'item',
    name: 'Lantern',
    category: 'light',
    size: 1,
    maxUsage: 3,
    value: 50,
    notes: 'Mark usage every 6 Turns. Refill with oil.',
  }),
  'light.electric-lantern': t({
    key: 'light.electric-lantern',
    kind: 'item',
    name: 'Electric lantern',
    category: 'light',
    size: 1,
    maxUsage: 6,
    value: 200,
    notes: 'Mark usage every 6 Turns. Recharge with batteries.',
  }),
  'ration.rations': t({
    key: 'ration.rations',
    kind: 'item',
    name: 'Rations',
    category: 'ration',
    size: 1,
    maxUsage: 3,
    value: 5,
    notes: 'Mark usage after a meal. A ration and a Watch of rest heal all HP.',
  }),
  'gear.generic': t({
    key: 'gear.generic',
    kind: 'item',
    name: 'Gear',
    category: 'gear',
    size: 1,
    maxUsage: 3,
  }),
  'spell.generic': t({
    key: 'spell.generic',
    kind: 'item',
    name: 'Spell',
    category: 'spell',
    size: 1,
    maxUsage: 3,
  }),
} as const satisfies Record<string, ItemTemplate>;

export type ItemTemplateKey = keyof typeof ITEM_TEMPLATES;

export const STARTING_WEAPON_KEYS = [
  'weapon.light',
  'weapon.medium',
  'weapon.heavy',
  'weapon.light-ranged',
  'weapon.heavy-ranged',
  'weapon.improvised',
] as const satisfies readonly ItemTemplateKey[];
export type StartingWeaponKey = (typeof STARTING_WEAPON_KEYS)[number];

/** Builds a fresh entry (usage 0, unslotted) from a template, with an optional custom name. */
export function itemFromTemplate(key: ItemTemplateKey, id: string, name?: string): ItemEntry {
  const { key: catalogKey, ...tpl } = ITEM_TEMPLATES[key];
  return { ...tpl, catalogKey, id, name: name?.trim() || tpl.name, usage: 0, slots: [] };
}

export type ParsedBackgroundItem =
  { readonly kind: 'item'; readonly entry: ItemEntry } | { readonly kind: 'hireling'; readonly name: string };

const WEAPON_CLASS: Record<string, ItemTemplateKey> = {
  light: 'weapon.light',
  medium: 'weapon.medium',
  heavy: 'weapon.heavy',
};

/**
 * Turns a background item string from the SRD table into an inventory entry, e.g.
 * "Dagger (Light, d6)" → light weapon named Dagger; "Shield & jerkin (Light armour)" → light armour;
 * "Spell: Heal" → spell; "Hireling: Loyal beetle" → a hireling (not an inventory item).
 */
export function parseBackgroundItem(text: string, id: string): ParsedBackgroundItem {
  const hireling = /^Hireling:\s*(.+)$/.exec(text);
  if (hireling) return { kind: 'hireling', name: hireling[1]!.trim() };

  const spell = /^Spell:\s*(.+)$/.exec(text);
  if (spell) {
    const name = spell[1]!.trim();
    const spellKey = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return { kind: 'item', entry: { ...itemFromTemplate('spell.generic', id, name), spellKey } };
  }

  const weapon = /^(.+?)\s*\((Light|Medium|Heavy),\s*d\d+(?:\/d\d+)?\)$/.exec(text);
  if (weapon) {
    const key = WEAPON_CLASS[weapon[2]!.toLowerCase()]!;
    return { kind: 'item', entry: itemFromTemplate(key, id, weapon[1]) };
  }

  const armour = /^(.+?)\s*\((Light|Heavy) armour\)$/.exec(text);
  if (armour) {
    const key: ItemTemplateKey = armour[2] === 'Light' ? 'armour.light' : 'armour.heavy';
    return { kind: 'item', entry: itemFromTemplate(key, id, armour[1]) };
  }

  const ration = /^(.+?)\s*\(as rations\)$/.exec(text);
  if (ration) return { kind: 'item', entry: itemFromTemplate('ration.rations', id, ration[1]) };

  if (text === 'Lantern') return { kind: 'item', entry: itemFromTemplate('light.lantern', id) };
  if (text === 'Electric lantern')
    return { kind: 'item', entry: itemFromTemplate('light.electric-lantern', id) };

  return { kind: 'item', entry: itemFromTemplate('gear.generic', id, text) };
}

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  weapon: 'Weapon',
  armour: 'Armour',
  ammo: 'Ammunition',
  light: 'Light',
  ration: 'Rations',
  spell: 'Spell',
  gear: 'Gear',
  treasure: 'Treasure',
  other: 'Other',
};
