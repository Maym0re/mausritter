import { err, ok, type Result } from '../result';
import { gritCapacity } from '../mouse/progression';
import {
  GRIT_SLOT_IDS,
  MOUSE_LAYOUT,
  entrySize,
  slotGroup,
  type AnySlotId,
  type GritSlotId,
  type InventoryDocument,
  type InventoryEntry,
  type SlotId,
  type SlotLayout,
} from './model';

/**
 * Inventory rules (ids referenced from docs/rules/inventory.md):
 * INV-SLOT-1  an entry occupies 0 slots (carried but unslotted) or exactly `size` slots
 * INV-SLOT-2  a slot holds at most one entry
 * INV-SLOT-3  a size-2 entry spans one of the layout's allowed pairs
 * INV-GRIT-1  only conditions may be placed in grit slots, up to the level's grit capacity
 * INV-USE-1   0 ≤ usage ≤ maxUsage; depleted when usage = maxUsage
 * INV-ENC-1   encumbered when entries (+ pip slots) need more slots than the layout has
 * INV-PIP-1   pips need one slot per 250 beyond the first 250 (SRD "Pip purse")
 * INV-GIVE-1  an item can be handed to another character, keeping its usage; conditions can't (app convention)
 */

export type InventoryContext = { readonly layout: SlotLayout; readonly level: number };
export const MOUSE_CONTEXT_LEVEL_1: InventoryContext = { layout: MOUSE_LAYOUT, level: 1 };

export type InventoryError =
  | { code: 'ENTRY_NOT_FOUND'; entryId: string }
  | { code: 'DUPLICATE_ENTRY_ID'; entryId: string }
  | { code: 'SLOT_COUNT_MISMATCH'; entryId: string; expected: 1 | 2 }
  | { code: 'DUPLICATE_SLOT'; entryId: string }
  | { code: 'UNKNOWN_SLOT'; slot: string }
  | { code: 'SLOT_OCCUPIED'; slot: AnySlotId; by: string }
  | { code: 'INVALID_PAIR'; slots: readonly AnySlotId[] }
  | { code: 'GRIT_ONLY_FOR_CONDITIONS'; entryId: string }
  | { code: 'GRIT_SLOT_UNAVAILABLE'; slot: GritSlotId; capacity: number }
  | { code: 'USAGE_OUT_OF_RANGE'; entryId: string }
  | { code: 'CONDITION_NOT_GIVEABLE'; entryId: string };

export function occupantOf(doc: InventoryDocument, slot: AnySlotId): InventoryEntry | undefined {
  return doc.entries.find((e) => (e.slots as readonly string[]).includes(slot));
}

export function availableGritSlots(level: number): GritSlotId[] {
  return GRIT_SLOT_IDS.slice(0, gritCapacity(level));
}

function isPair(layout: SlotLayout, a: AnySlotId, b: AnySlotId): boolean {
  return layout.pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

/** Checks whether `entry` may sit in `slots`, ignoring the entry's own current position. */
export function checkPlacement(
  doc: InventoryDocument,
  entry: InventoryEntry,
  slots: readonly AnySlotId[],
  ctx: InventoryContext,
): InventoryError | null {
  if (slots.length === 0) return null;
  const size = entrySize(entry);
  if (slots.length !== size) return { code: 'SLOT_COUNT_MISMATCH', entryId: entry.id, expected: size };
  if (new Set(slots).size !== slots.length) return { code: 'DUPLICATE_SLOT', entryId: entry.id };
  const grit = availableGritSlots(ctx.level);
  for (const slot of slots) {
    if (slotGroup(slot) === 'grit') {
      if (entry.kind !== 'condition') return { code: 'GRIT_ONLY_FOR_CONDITIONS', entryId: entry.id };
      if (!grit.includes(slot as GritSlotId)) {
        return { code: 'GRIT_SLOT_UNAVAILABLE', slot: slot as GritSlotId, capacity: grit.length };
      }
    } else if (!(ctx.layout.slots as readonly string[]).includes(slot)) {
      return { code: 'UNKNOWN_SLOT', slot };
    }
    const occupant = occupantOf(doc, slot);
    if (occupant && occupant.id !== entry.id) return { code: 'SLOT_OCCUPIED', slot, by: occupant.id };
  }
  if (size === 2 && !isPair(ctx.layout, slots[0]!, slots[1]!)) return { code: 'INVALID_PAIR', slots };
  return null;
}

/** Full structural validation of a stored document (used on writes and after JSONB reads). */
export function validateInventory(doc: InventoryDocument, ctx: InventoryContext): InventoryError[] {
  const problems: InventoryError[] = [];
  const ids = new Set<string>();
  const taken = new Map<string, string>();
  for (const entry of doc.entries) {
    if (ids.has(entry.id)) problems.push({ code: 'DUPLICATE_ENTRY_ID', entryId: entry.id });
    ids.add(entry.id);
    if (entry.kind === 'item' && entry.usage > entry.maxUsage) {
      problems.push({ code: 'USAGE_OUT_OF_RANGE', entryId: entry.id });
    }
    for (const slot of entry.slots) {
      const by = taken.get(slot);
      if (by) problems.push({ code: 'SLOT_OCCUPIED', slot, by });
      taken.set(slot, entry.id);
    }
    const empty: InventoryDocument = { schemaVersion: 1, entries: [] };
    const placement = checkPlacement(empty, entry, entry.slots, ctx);
    if (placement) problems.push(placement);
  }
  return problems;
}

function withEntry(doc: InventoryDocument, entry: InventoryEntry): InventoryDocument {
  return { ...doc, entries: doc.entries.map((e) => (e.id === entry.id ? entry : e)) };
}

function slotted<T extends InventoryEntry>(entry: T, slots: readonly AnySlotId[]): T {
  return { ...entry, slots: [...slots] } as T;
}

/** Move an entry to `to` (or to no slots: carried but unslotted). Rules INV-SLOT-1..3, INV-GRIT-1. */
export function moveEntry(
  doc: InventoryDocument,
  entryId: string,
  to: readonly AnySlotId[],
  ctx: InventoryContext,
): Result<InventoryDocument, InventoryError> {
  const entry = doc.entries.find((e) => e.id === entryId);
  if (!entry) return err({ code: 'ENTRY_NOT_FOUND', entryId });
  const problem = checkPlacement(doc, entry, to, ctx);
  if (problem) return err(problem);
  return ok(withEntry(doc, slotted(entry, to)));
}

const PREFERRED_ORDER: readonly SlotId[] = [
  'pack1',
  'pack2',
  'pack3',
  'pack4',
  'pack5',
  'pack6',
  'body1',
  'body2',
  'mainPaw',
  'offPaw',
];

/** First free placement for an entry of the given size: pack first, then body, then paws. */
export function findFreePlacement(
  doc: InventoryDocument,
  entry: InventoryEntry,
  ctx: InventoryContext,
): SlotId[] | null {
  const order = PREFERRED_ORDER.filter((s) => ctx.layout.slots.includes(s));
  if (entrySize(entry) === 1) {
    const free = order.find((s) => !occupantOf(doc, s));
    return free ? [free] : null;
  }
  const rank = (s: SlotId) => order.indexOf(s);
  const pairs = [...ctx.layout.pairs].sort(
    (p, q) => Math.min(rank(p[0]), rank(p[1])) - Math.min(rank(q[0]), rank(q[1])),
  );
  const pair = pairs.find(([a, b]) => !occupantOf(doc, a) && !occupantOf(doc, b));
  return pair ? [pair[0], pair[1]] : null;
}

/**
 * Add an entry. If `entry.slots` is empty, it is placed automatically; when nothing fits it stays
 * unslotted, which makes the mouse encumbered (INV-ENC-1) rather than being refused.
 */
export function addEntry(
  doc: InventoryDocument,
  entry: InventoryEntry,
  ctx: InventoryContext,
): Result<InventoryDocument, InventoryError> {
  if (doc.entries.some((e) => e.id === entry.id))
    return err({ code: 'DUPLICATE_ENTRY_ID', entryId: entry.id });
  if (entry.kind === 'item' && entry.usage > entry.maxUsage) {
    return err({ code: 'USAGE_OUT_OF_RANGE', entryId: entry.id });
  }
  let slots: readonly AnySlotId[] = entry.slots;
  if (slots.length === 0) slots = findFreePlacement(doc, entry, ctx) ?? [];
  const placed = slotted(entry, slots);
  const problem = checkPlacement(doc, placed, slots, ctx);
  if (problem) return err(problem);
  return ok({ ...doc, entries: [...doc.entries, placed] });
}

export function removeEntry(
  doc: InventoryDocument,
  entryId: string,
): Result<InventoryDocument, InventoryError> {
  if (!doc.entries.some((e) => e.id === entryId)) return err({ code: 'ENTRY_NOT_FOUND', entryId });
  return ok({ ...doc, entries: doc.entries.filter((e) => e.id !== entryId) });
}

/**
 * INV-GIVE-1 (app convention; the SRD is silent): hand an item to another character. It keeps its usage dots and
 * notes, and lands in the receiver's first free slot (pack first), or is carried without a slot when nothing is
 * free (the receiver is encumbered, INV-ENC-1). Conditions belong to the mouse and can't be handed over.
 */
export function giveEntry(
  from: InventoryDocument,
  to: InventoryDocument,
  entryId: string,
  toCtx: InventoryContext,
  newId: () => string,
): Result<{ from: InventoryDocument; to: InventoryDocument; entry: InventoryEntry }, InventoryError> {
  const entry = from.entries.find((e) => e.id === entryId);
  if (!entry) return err({ code: 'ENTRY_NOT_FOUND', entryId });
  if (entry.kind !== 'item') return err({ code: 'CONDITION_NOT_GIVEABLE', entryId });
  const moved: InventoryEntry = {
    ...entry,
    id: to.entries.some((e) => e.id === entry.id) ? newId() : entry.id,
    slots: [],
  };
  const added = addEntry(to, moved, toCtx);
  if (!added.ok) return added;
  const removed = removeEntry(from, entryId);
  if (!removed.ok) return removed;
  const placed = added.value.entries.find((e) => e.id === moved.id)!;
  return ok({ from: removed.value, to: added.value, entry: placed });
}

/** Mark (positive) or clear (negative) usage dots, clamped to [0, maxUsage]. Rule INV-USE-1. */
export function markUsage(
  doc: InventoryDocument,
  entryId: string,
  delta: number,
): Result<{ doc: InventoryDocument; depleted: boolean }, InventoryError> {
  const entry = doc.entries.find((e) => e.id === entryId);
  if (!entry || entry.kind !== 'item') return err({ code: 'ENTRY_NOT_FOUND', entryId });
  const usage = Math.max(0, Math.min(entry.maxUsage, entry.usage + Math.trunc(delta)));
  const next = { ...entry, usage };
  return ok({ doc: withEntry(doc, next), depleted: usage === entry.maxUsage });
}

export type Encumbrance = {
  readonly capacity: number;
  readonly requiredSlots: number;
  readonly pipSlots: number;
  readonly freeSlots: number;
  readonly unslottedEntryIds: readonly string[];
  readonly encumbered: boolean;
};

/** Slots needed to carry pips: the first 250 are free, then one slot per 250 (SRD "Pip purse"). Rule INV-PIP-1. */
export function pipSlots(pips: number): number {
  return Math.max(0, Math.ceil((Math.max(0, pips) - 250) / 250));
}

/** Rule INV-ENC-1. Conditions parked in grit don't count. */
export function encumbrance(doc: InventoryDocument, ctx: InventoryContext, pips = 0): Encumbrance {
  const carried = doc.entries.filter(
    (e) => !(e.slots as readonly string[]).some((s) => s.startsWith('grit')),
  );
  const occupied = new Set(carried.flatMap((e) => e.slots as readonly string[]));
  const capacity = ctx.layout.slots.length;
  const pip = pipSlots(pips);
  const requiredSlots = carried.reduce((sum, e) => sum + entrySize(e), 0) + pip;
  return {
    capacity,
    requiredSlots,
    pipSlots: pip,
    freeSlots: Math.max(0, capacity - occupied.size - pip),
    unslottedEntryIds: carried.filter((e) => e.slots.length === 0).map((e) => e.id),
    encumbered: requiredSlots > capacity,
  };
}
