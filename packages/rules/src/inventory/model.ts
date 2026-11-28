import { z } from 'zod';

/**
 * SRD "Inventory": two paw slots, two body slots, six pack slots.
 * Hirelings (SRD "Recruiting hirelings") have two paw, two body, two pack.
 * Grit slots (SRD "Grit") hold conditions only; capacity depends on level.
 */
export const SLOT_IDS = [
  'mainPaw',
  'offPaw',
  'body1',
  'body2',
  'pack1',
  'pack2',
  'pack3',
  'pack4',
  'pack5',
  'pack6',
] as const;
export type SlotId = (typeof SLOT_IDS)[number];

export const GRIT_SLOT_IDS = ['grit1', 'grit2', 'grit3'] as const;
export type GritSlotId = (typeof GRIT_SLOT_IDS)[number];

export type AnySlotId = SlotId | GritSlotId;

export type SlotGroup = 'paws' | 'body' | 'pack' | 'grit';

export function slotGroup(slot: AnySlotId): SlotGroup {
  if (slot === 'mainPaw' || slot === 'offPaw') return 'paws';
  if (slot === 'body1' || slot === 'body2') return 'body';
  if (slot.startsWith('grit')) return 'grit';
  return 'pack';
}

export type SlotLayout = {
  readonly id: 'mouse' | 'hireling';
  readonly slots: readonly SlotId[];
  /** Unordered pairs of slots a size-2 entry may span. */
  readonly pairs: readonly (readonly [SlotId, SlotId])[];
};

/**
 * Pairs: both paws (heavy weapons), both body slots (heavy armour), off paw + a body slot (light armour,
 * "worn in: off paw and one body slot"), and horizontally/vertically adjacent pack slots on a 3×2 grid
 * (pack1 pack2 pack3 / pack4 pack5 pack6). The adjacency rule is an app convention matching the card layout
 * of the character sheet; the SRD does not restrict which pack slots a 2-slot item uses.
 */
export const MOUSE_LAYOUT: SlotLayout = {
  id: 'mouse',
  slots: SLOT_IDS,
  pairs: [
    ['mainPaw', 'offPaw'],
    ['body1', 'body2'],
    ['offPaw', 'body1'],
    ['offPaw', 'body2'],
    ['pack1', 'pack2'],
    ['pack2', 'pack3'],
    ['pack4', 'pack5'],
    ['pack5', 'pack6'],
    ['pack1', 'pack4'],
    ['pack2', 'pack5'],
    ['pack3', 'pack6'],
  ],
};

export const HIRELING_LAYOUT: SlotLayout = {
  id: 'hireling',
  slots: ['mainPaw', 'offPaw', 'body1', 'body2', 'pack1', 'pack2'],
  pairs: [
    ['mainPaw', 'offPaw'],
    ['body1', 'body2'],
    ['offPaw', 'body1'],
    ['offPaw', 'body2'],
    ['pack1', 'pack2'],
  ],
};

export const ITEM_CATEGORIES = [
  'weapon',
  'armour',
  'ammo',
  'light',
  'ration',
  'spell',
  'gear',
  'treasure',
  'other',
] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const DAMAGE_DICE = ['d4', 'd6', 'd6/d8', 'd8', 'd10', 'd12'] as const;

export const CONDITION_KEYS = ['exhausted', 'frightened', 'hungry', 'injured', 'drained', 'custom'] as const;
export type ConditionKey = (typeof CONDITION_KEYS)[number];

const EntryIdSchema = z.string().min(1).max(40);
const SlotIdSchema = z.enum(SLOT_IDS);
const AnySlotIdSchema = z.enum([...SLOT_IDS, ...GRIT_SLOT_IDS]);

export const ItemEntrySchema = z.strictObject({
  id: EntryIdSchema,
  kind: z.literal('item'),
  catalogKey: z.string().max(60).optional(),
  name: z.string().trim().min(1).max(60),
  category: z.enum(ITEM_CATEGORIES),
  size: z.union([z.literal(1), z.literal(2)]),
  usage: z.int().min(0).max(6),
  maxUsage: z.int().min(1).max(6),
  damage: z.enum(DAMAGE_DICE).optional(),
  armour: z.int().min(0).max(3).optional(),
  spellKey: z.string().max(60).optional(),
  value: z.int().min(0).max(1_000_000).optional(),
  notes: z.string().max(500).optional(),
  slots: z.array(SlotIdSchema).max(2),
});

export const ConditionEntrySchema = z.strictObject({
  id: EntryIdSchema,
  kind: z.literal('condition'),
  conditionKey: z.enum(CONDITION_KEYS),
  label: z.string().trim().min(1).max(40).optional(),
  /** What a custom condition does and how to clear it (e.g. an adventure's curse). */
  notes: z.string().trim().max(300).optional(),
  slots: z.array(AnySlotIdSchema).max(1),
});

export const InventoryEntrySchema = z.discriminatedUnion('kind', [ItemEntrySchema, ConditionEntrySchema]);

export const InventoryDocumentSchema = z.strictObject({
  schemaVersion: z.literal(1),
  entries: z.array(InventoryEntrySchema).max(40),
});

export type ItemEntry = z.infer<typeof ItemEntrySchema>;
export type ConditionEntry = z.infer<typeof ConditionEntrySchema>;
export type InventoryEntry = z.infer<typeof InventoryEntrySchema>;
export type InventoryDocument = z.infer<typeof InventoryDocumentSchema>;

export const EMPTY_INVENTORY: InventoryDocument = { schemaVersion: 1, entries: [] };

export function entrySize(entry: InventoryEntry): 1 | 2 {
  return entry.kind === 'item' ? entry.size : 1;
}
