import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  EMPTY_INVENTORY,
  HIRELING_LAYOUT,
  MOUSE_LAYOUT,
  SLOT_IDS,
  GRIT_SLOT_IDS,
  addEntry,
  encumbrance,
  giveEntry,
  gritCapacity,
  levelForXp,
  markUsage,
  moveEntry,
  pipSlots,
  removeEntry,
  validateInventory,
  xpForLevel,
  type AnySlotId,
  type ConditionEntry,
  type InventoryContext,
  type InventoryDocument,
  type ItemEntry,
} from '../src';

const ctx: InventoryContext = { layout: MOUSE_LAYOUT, level: 1 };
const item = (id: string, over: Partial<ItemEntry> = {}): ItemEntry => ({
  id,
  kind: 'item',
  name: id,
  category: 'gear',
  size: 1,
  usage: 0,
  maxUsage: 3,
  slots: [],
  ...over,
});
const condition = (id: string, over: Partial<ConditionEntry> = {}): ConditionEntry => ({
  id,
  kind: 'condition',
  conditionKey: 'exhausted',
  slots: [],
  ...over,
});
const unwrap = <T>(r: { ok: true; value: T } | { ok: false; error: unknown }): T => {
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
};

describe('placement', () => {
  it('auto-places new items in the pack first', () => {
    const doc = unwrap(addEntry(EMPTY_INVENTORY, item('torches'), ctx));
    expect(doc.entries[0]!.slots).toEqual(['pack1']);
  });

  it('INV-SLOT-2: refuses to move onto an occupied slot', () => {
    let doc = unwrap(addEntry(EMPTY_INVENTORY, item('a', { slots: ['mainPaw'] }), ctx));
    doc = unwrap(addEntry(doc, item('b', { slots: ['offPaw'] }), ctx));
    expect(moveEntry(doc, 'b', ['mainPaw'], ctx)).toEqual({
      ok: false,
      error: { code: 'SLOT_OCCUPIED', slot: 'mainPaw', by: 'a' },
    });
  });

  it('INV-SLOT-1: a size-2 item needs exactly two slots', () => {
    const doc = unwrap(
      addEntry(EMPTY_INVENTORY, item('spear', { size: 2, category: 'weapon', damage: 'd10' }), ctx),
    );
    expect(moveEntry(doc, 'spear', ['mainPaw'], ctx).ok).toBe(false);
    expect(unwrap(moveEntry(doc, 'spear', ['mainPaw', 'offPaw'], ctx)).entries[0]!.slots).toEqual([
      'mainPaw',
      'offPaw',
    ]);
  });

  it('INV-SLOT-3: light armour can span off paw + a body slot; arbitrary pairs are rejected', () => {
    const doc = unwrap(
      addEntry(EMPTY_INVENTORY, item('jerkin', { size: 2, category: 'armour', armour: 1 }), ctx),
    );
    expect(moveEntry(doc, 'jerkin', ['offPaw', 'body1'], ctx).ok).toBe(true);
    expect(moveEntry(doc, 'jerkin', ['mainPaw', 'body1'], ctx)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_PAIR' },
    });
    expect(moveEntry(doc, 'jerkin', ['pack1', 'pack6'], ctx)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_PAIR' },
    });
  });

  it('INV-GRIT-1: grit holds conditions only, up to the level capacity', () => {
    let doc = unwrap(addEntry(EMPTY_INVENTORY, condition('ex'), ctx));
    expect(moveEntry(doc, 'ex', ['grit1'], ctx)).toMatchObject({
      ok: false,
      error: { code: 'GRIT_SLOT_UNAVAILABLE' },
    });
    const level2 = { layout: MOUSE_LAYOUT, level: 2 };
    doc = unwrap(moveEntry(doc, 'ex', ['grit1'], level2));
    expect(doc.entries[0]!.slots).toEqual(['grit1']);
    doc = unwrap(addEntry(doc, item('rope'), level2));
    expect(moveEntry(doc, 'rope', ['grit1'], level2)).toMatchObject({
      ok: false,
      error: { code: 'GRIT_ONLY_FOR_CONDITIONS' },
    });
  });

  it('allows several copies of the same condition (SRD "Conditions")', () => {
    let doc = unwrap(addEntry(EMPTY_INVENTORY, condition('ex1'), ctx));
    doc = unwrap(addEntry(doc, condition('ex2'), ctx));
    expect(doc.entries.map((e) => e.slots)).toEqual([['pack1'], ['pack2']]);
  });

  it('rejects unknown slots for the layout (hirelings have 6 slots)', () => {
    const hctx = { layout: HIRELING_LAYOUT, level: 1 };
    const doc = unwrap(addEntry(EMPTY_INVENTORY, item('a'), hctx));
    expect(moveEntry(doc, 'a', ['pack5'], hctx)).toMatchObject({
      ok: false,
      error: { code: 'UNKNOWN_SLOT' },
    });
  });
});

describe('usage', () => {
  it('INV-USE-1: clamps to [0, maxUsage] and reports depletion', () => {
    const doc = unwrap(addEntry(EMPTY_INVENTORY, item('torches', { usage: 2 }), ctx));
    const r = unwrap(markUsage(doc, 'torches', 5));
    expect(r.depleted).toBe(true);
    expect((r.doc.entries[0] as ItemEntry).usage).toBe(3);
    expect((unwrap(markUsage(doc, 'torches', -9)).doc.entries[0] as ItemEntry).usage).toBe(0);
  });
});

describe('encumbrance', () => {
  it('INV-ENC-1: 10 single-slot entries fit; an 11th makes the mouse encumbered', () => {
    let doc = EMPTY_INVENTORY;
    for (let i = 0; i < 10; i++) doc = unwrap(addEntry(doc, item(`i${i}`), ctx));
    expect(encumbrance(doc, ctx).encumbered).toBe(false);
    doc = unwrap(addEntry(doc, condition('hungry', { conditionKey: 'hungry' }), ctx));
    const enc = encumbrance(doc, ctx);
    expect(enc).toMatchObject({ encumbered: true, requiredSlots: 11, unslottedEntryIds: ['hungry'] });
  });

  it('conditions parked in grit do not count', () => {
    const lvl2 = { layout: MOUSE_LAYOUT, level: 2 };
    let doc = EMPTY_INVENTORY;
    for (let i = 0; i < 10; i++) doc = unwrap(addEntry(doc, item(`i${i}`), lvl2));
    doc = unwrap(addEntry(doc, condition('ex', { slots: ['grit1'] }), lvl2));
    expect(encumbrance(doc, lvl2).encumbered).toBe(false);
  });

  it('INV-PIP-1: first 250 pips are free, then one slot per 250', () => {
    expect([0, 250, 251, 500, 501, 1000].map(pipSlots)).toEqual([0, 0, 1, 1, 2, 3]);
    let doc = EMPTY_INVENTORY;
    for (let i = 0; i < 10; i++) doc = unwrap(addEntry(doc, item(`i${i}`), ctx));
    expect(encumbrance(doc, ctx, 300).encumbered).toBe(true);
  });
});

describe('progression', () => {
  it('ADV-1/ADV-2: XP thresholds and grit capacity follow the SRD level table', () => {
    expect([1, 2, 3, 4, 5, 6].map(xpForLevel)).toEqual([0, 1000, 3000, 6000, 11000, 16000]);
    expect([0, 999, 1000, 5999, 6000, 11000].map(levelForXp)).toEqual([1, 1, 2, 3, 4, 5]);
    expect([1, 2, 3, 4, 5, 9].map(gritCapacity)).toEqual([0, 1, 2, 2, 3, 3]);
  });
});

describe('invariants under random operation sequences (property-based)', () => {
  const allSlots: AnySlotId[] = [...SLOT_IDS, ...GRIT_SLOT_IDS];
  const op = fc.oneof(
    fc.record({
      t: fc.constant('add' as const),
      size: fc.constantFrom(1 as const, 2 as const),
      cond: fc.boolean(),
    }),
    fc.record({
      t: fc.constant('move' as const),
      idx: fc.nat(30),
      to: fc.array(fc.constantFrom(...allSlots), { maxLength: 2 }),
    }),
    fc.record({ t: fc.constant('remove' as const), idx: fc.nat(30) }),
    fc.record({ t: fc.constant('use' as const), idx: fc.nat(30), delta: fc.integer({ min: -4, max: 4 }) }),
  );

  it('never produces an invalid document, and entry counts only change via add/remove', () => {
    fc.assert(
      fc.property(fc.array(op, { maxLength: 60 }), fc.integer({ min: 1, max: 6 }), (ops, level) => {
        const c: InventoryContext = { layout: MOUSE_LAYOUT, level };
        let doc: InventoryDocument = EMPTY_INVENTORY;
        let n = 0;
        for (const o of ops) {
          const before = doc.entries.length;
          const target = doc.entries[('idx' in o ? o.idx : 0) % Math.max(1, doc.entries.length)];
          if (o.t === 'add') {
            const e = o.cond ? condition(`c${n++}`) : item(`i${n++}`, { size: o.size });
            const r = addEntry(doc, e, c);
            if (r.ok) {
              doc = r.value;
              expect(doc.entries.length).toBe(before + 1);
            }
          } else if (o.t === 'move' && target) {
            const r = moveEntry(doc, target.id, o.to, c);
            if (r.ok) doc = r.value;
            expect(doc.entries.length).toBe(before);
          } else if (o.t === 'remove' && target) {
            doc = unwrap(removeEntry(doc, target.id));
            expect(doc.entries.length).toBe(before - 1);
          } else if (o.t === 'use' && target && target.kind === 'item') {
            doc = unwrap(markUsage(doc, target.id, o.delta)).doc;
          }
          expect(validateInventory(doc, c)).toEqual([]);
          const enc = encumbrance(doc, c);
          const carried = doc.entries.filter((e) => !e.slots.some((s) => s.startsWith('grit')));
          const needed = carried.reduce((s, e) => s + (e.kind === 'item' ? e.size : 1), 0);
          expect(enc.encumbered).toBe(needed > c.layout.slots.length);
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe('giving items (INV-GIVE-1)', () => {
  const doc = (...entries: Array<ItemEntry | ConditionEntry>): InventoryDocument => ({
    schemaVersion: 1,
    entries,
  });
  let n = 0;
  const newId = () => `new-${++n}`;

  it('INV-GIVE-1: an item moves with its usage and lands in the receiver’s first free slot', () => {
    const torch = item('torch', { usage: 2, slots: ['pack1'] });
    const r = unwrap(giveEntry(doc(torch), doc(), 'torch', ctx, newId));
    expect(r.from.entries).toEqual([]);
    expect(r.to.entries).toHaveLength(1);
    expect(r.entry).toMatchObject({ id: 'torch', usage: 2 });
    expect(r.entry.slots).toHaveLength(1);
  });

  it('INV-GIVE-1: a full receiver carries it without a slot (encumbered), and a clashing id is renamed', () => {
    const full = doc(...MOUSE_LAYOUT.slots.map((s) => item(`f-${s}`, { slots: [s] })), item('torch'));
    const r = unwrap(giveEntry(doc(item('torch', { slots: ['pack1'] })), full, 'torch', ctx, newId));
    expect(r.entry.id).toMatch(/^new-/);
    expect(r.entry.slots).toEqual([]);
    expect(encumbrance(r.to, ctx).encumbered).toBe(true);
  });

  it('INV-GIVE-1: conditions stay with the mouse; unknown entries are refused', () => {
    expect(giveEntry(doc(condition('c1')), doc(), 'c1', ctx, newId)).toEqual({
      ok: false,
      error: { code: 'CONDITION_NOT_GIVEABLE', entryId: 'c1' },
    });
    expect(giveEntry(doc(), doc(), 'nope', ctx, newId)).toMatchObject({
      ok: false,
      error: { code: 'ENTRY_NOT_FOUND' },
    });
  });
});
