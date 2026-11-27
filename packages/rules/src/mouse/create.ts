import type { Rng } from '../dice/rng';
import { rollOnTable, type TableRoll } from '../tables/engine';
import {
  BIRTHSIGNS,
  COAT_COLORS,
  COAT_PATTERNS,
  PHYSICAL_DETAILS,
  backgroundFor,
  type Background,
  type Birthsign,
} from '../srd/character';
import {
  EMPTY_INVENTORY,
  MOUSE_LAYOUT,
  type InventoryDocument,
  type ItemEntry,
  type SlotId,
} from '../inventory/model';
import { addEntry, checkPlacement } from '../inventory/operations';
import { itemFromTemplate, parseBackgroundItem, type StartingWeaponKey } from '../inventory/catalog';
import { ATTRIBUTES, score, type Attribute, type MouseState } from './model';

/**
 * SRD "Make a mouse" (rule ids MOUSE-1 … MOUSE-6, docs/rules/mouse.md):
 * MOUSE-1 attributes: 3d6 keep two highest, in order STR, DEX, WIL
 * MOUSE-2 optionally swap any two attributes
 * MOUSE-3 HP d6, pips d6; background = cross-reference HP × pips
 * MOUSE-4 starting gear: torches, rations, both background items, a weapon of choice
 * MOUSE-5 highest attribute ≤ 9: roll the background table again and take item A or B; ≤ 7: take both
 * MOUSE-6 birthsign d6, coat colour d6 + pattern d6, physical detail d66
 */

export type AttributeRoll = { readonly dice: readonly [number, number, number]; readonly value: number };

export type MouseDraft = {
  readonly attributes: Readonly<Record<Attribute, AttributeRoll>>;
  readonly hp: number;
  readonly pips: number;
  readonly background: Background;
  /** Present when the highest attribute is ≤ 9 (MOUSE-5). */
  readonly bonus: { readonly background: Background; readonly takeBoth: boolean } | null;
  readonly birthsign: TableRoll<Birthsign>;
  readonly coat: { readonly color: TableRoll<string>; readonly pattern: TableRoll<string> };
  readonly physicalDetail: TableRoll<string>;
};

export function rollAttribute(rng: Rng): AttributeRoll {
  const dice = [rng.int(1, 6), rng.int(1, 6), rng.int(1, 6)] as const;
  const [a, b] = [...dice].sort((x, y) => y - x) as [number, number, number];
  return { dice, value: a + b };
}

export function highestAttribute(values: Readonly<Record<Attribute, number>>): number {
  return Math.max(values.str, values.dex, values.wil);
}

export function bonusRuleFor(highest: number): 'none' | 'choose-one' | 'both' {
  if (highest <= 7) return 'both';
  if (highest <= 9) return 'choose-one';
  return 'none';
}

export function rollMouseDraft(rng: Rng): MouseDraft {
  const attributes = { str: rollAttribute(rng), dex: rollAttribute(rng), wil: rollAttribute(rng) };
  const hp = rng.int(1, 6);
  const pips = rng.int(1, 6);
  const background = backgroundFor(hp, pips);
  const rule = bonusRuleFor(
    highestAttribute({ str: attributes.str.value, dex: attributes.dex.value, wil: attributes.wil.value }),
  );
  const bonus =
    rule === 'none'
      ? null
      : { background: backgroundFor(rng.int(1, 6), rng.int(1, 6)), takeBoth: rule === 'both' };
  return {
    attributes,
    hp,
    pips,
    background,
    bonus,
    birthsign: rollOnTable(BIRTHSIGNS, rng),
    coat: { color: rollOnTable(COAT_COLORS, rng), pattern: rollOnTable(COAT_PATTERNS, rng) },
    physicalDetail: rollOnTable(PHYSICAL_DETAILS, rng),
  };
}

/** Rerolls one detail of a draft (birthsign, coat, detail) without touching the rest. */
export function rerollDetail(
  draft: MouseDraft,
  rng: Rng,
  part: 'birthsign' | 'coat' | 'physicalDetail',
): MouseDraft {
  if (part === 'birthsign') return { ...draft, birthsign: rollOnTable(BIRTHSIGNS, rng) };
  if (part === 'coat')
    return {
      ...draft,
      coat: { color: rollOnTable(COAT_COLORS, rng), pattern: rollOnTable(COAT_PATTERNS, rng) },
    };
  return { ...draft, physicalDetail: rollOnTable(PHYSICAL_DETAILS, rng) };
}

export type MouseChoices = {
  readonly name: string;
  /** MOUSE-2: swap these two attributes (or none). */
  readonly swap?: readonly [Attribute, Attribute] | null;
  readonly weapon: StartingWeaponKey;
  readonly weaponName?: string;
  /** MOUSE-5 "choose-one": which bonus item to take. Ignored when none or both apply. */
  readonly bonusItem?: 'A' | 'B';
};

export type CreatedMouse = {
  readonly name: string;
  readonly state: MouseState;
  readonly background: string;
  readonly birthsign: string;
  readonly disposition: string;
  readonly coat: string;
  readonly physicalDetail: string;
  readonly hirelings: readonly string[];
};

function swapped(values: Record<Attribute, number>, swap: MouseChoices['swap']): Record<Attribute, number> {
  if (!swap || swap[0] === swap[1]) return values;
  const [a, b] = swap;
  return { ...values, [a]: values[b], [b]: values[a] };
}

/** Preferred starting positions: weapon in paw(s), armour worn, everything else packed. */
function preferredSlots(entry: ItemEntry): SlotId[][] {
  if (entry.category === 'weapon')
    return entry.size === 2 ? [['mainPaw', 'offPaw']] : [['mainPaw'], ['offPaw']];
  if (entry.category === 'armour') {
    return entry.catalogKey === 'armour.heavy'
      ? [['body1', 'body2']]
      : [
          ['offPaw', 'body1'],
          ['body1', 'body2'],
        ];
  }
  if (entry.category === 'ammo') return [['body1'], ['body2']];
  return [];
}

export function placeStartingKit(items: readonly ItemEntry[]): InventoryDocument {
  const ctx = { layout: MOUSE_LAYOUT, level: 1 };
  // Armour first so a heavy weapon falls back to the pack rather than displacing worn armour.
  const order = [...items].sort((a, b) => rank(a) - rank(b));
  let doc = EMPTY_INVENTORY;
  for (const item of order) {
    const preferred = preferredSlots(item).find(
      (slots) => checkPlacement(doc, { ...item, slots }, slots, ctx) === null,
    );
    const result = addEntry(doc, { ...item, slots: preferred ?? [] }, ctx);
    if (result.ok) doc = result.value;
  }
  // Restore a stable display order (weapon, armour, rest as given).
  return { ...doc, entries: items.map((i) => doc.entries.find((e) => e.id === i.id)!).filter(Boolean) };
}

function rank(item: ItemEntry): number {
  if (item.category === 'armour') return 0;
  if (item.category === 'weapon') return 1;
  return 2;
}

/** Applies the player's choices to a draft and builds the starting mouse (MOUSE-2 … MOUSE-5). */
export function finalizeMouse(draft: MouseDraft, choices: MouseChoices, newId: () => string): CreatedMouse {
  const values = swapped(
    { str: draft.attributes.str.value, dex: draft.attributes.dex.value, wil: draft.attributes.wil.value },
    choices.swap,
  );

  const backgroundItems = [draft.background.itemA, draft.background.itemB];
  if (draft.bonus) {
    if (draft.bonus.takeBoth)
      backgroundItems.push(draft.bonus.background.itemA, draft.bonus.background.itemB);
    else
      backgroundItems.push(
        choices.bonusItem === 'B' ? draft.bonus.background.itemB : draft.bonus.background.itemA,
      );
  }

  const items: ItemEntry[] = [
    itemFromTemplate(choices.weapon, newId(), choices.weaponName),
    itemFromTemplate('light.torches', newId()),
    itemFromTemplate('ration.rations', newId()),
  ];
  const hirelings: string[] = [];
  for (const text of backgroundItems) {
    const parsed = parseBackgroundItem(text, newId());
    if (parsed.kind === 'hireling') hirelings.push(parsed.name);
    else items.push(parsed.entry);
  }

  const attributes = Object.fromEntries(ATTRIBUTES.map((a) => [a, score(values[a])])) as Record<
    Attribute,
    ReturnType<typeof score>
  >;
  return {
    name: choices.name.trim(),
    state: {
      attributes,
      hp: score(draft.hp),
      pips: draft.pips,
      xp: 0,
      level: 1,
      status: 'active',
      inventory: placeStartingKit(items),
    },
    background: draft.background.name,
    birthsign: draft.birthsign.value.sign,
    disposition: draft.birthsign.value.disposition,
    coat: `${draft.coat.color.value} ${draft.coat.pattern.value.toLowerCase()}`,
    physicalDetail: draft.physicalDetail.value,
    hirelings,
  };
}
