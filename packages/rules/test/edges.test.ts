import { describe, expect, it } from 'vitest';
import {
  EMPTY_INVENTORY,
  MOUSE_LAYOUT,
  coverageProblems,
  evaluateSave,
  formatNotation,
  hitDiceCount,
  lookup,
  markUsage,
  parseNotation,
  removeEntry,
  resolveOpposed,
  rollOnTable,
  rollSave,
  scriptedRng,
  seededRng,
  sequential,
  srd,
  validateInventory,
  xpForLevel,
  gritCapacity,
  type InventoryDocument,
  type RollTable,
} from '../src';

const ctx = { layout: MOUSE_LAYOUT, level: 1 };

describe('table engine edges', () => {
  const broken: RollTable<string> = {
    id: 'broken',
    die: 'd6',
    source: { doc: 'custom' },
    entries: [
      { min: 1, max: 3, value: 'a' },
      { min: 3, max: 4, value: 'b' },
      { min: 8, max: 9, value: 'c' },
      { min: 6, max: 5, value: 'd' },
    ],
  };

  it('reports gaps, overlaps, unreachable and inverted entries', () => {
    const p = coverageProblems(broken);
    expect(p).toContain('broken: 2 entries for 3');
    expect(p).toContain('broken: no entry for 5');
    expect(p).toContain('broken: entry 8-9 can never be rolled');
    expect(p).toContain('broken: entry 6-5 is inverted');
  });

  it('lookup throws for values without an entry; computed tables require lookup', () => {
    expect(() => lookup(broken, 5)).toThrow(RangeError);
    expect(() => rollOnTable(srd.GOVERNANCE, seededRng('x'))).toThrow(TypeError);
  });

  it('rolls every die kind within its range', () => {
    const rng = seededRng('dice');
    for (const die of ['d6', 'd8', 'd12', 'd20', 'd66', '2d6', '2d8'] as const) {
      const t: RollTable<number> = {
        id: die,
        die,
        source: { doc: 'custom' },
        entries: [{ min: 0, max: 99, value: 1 }],
      };
      const r = rollOnTable(t, rng);
      expect(r.value).toBe(1);
    }
    expect(sequential(['x', 'y'], 2)).toEqual([
      { min: 2, max: 2, value: 'x' },
      { min: 3, max: 3, value: 'y' },
    ]);
  });
});

describe('dice edges', () => {
  it('formats parsed expressions back to canonical notation', () => {
    for (const text of ['d20', '2d6', '3d6kh2', '2d6kl1', 'd6+1', '2d8-2', 'd66']) {
      const r = parseNotation(text);
      expect(r.ok && formatNotation(r.value)).toBe(text);
    }
  });

  it('evaluates manual saves and opposed edge cases', () => {
    expect(evaluateSave(10, 10)).toBe(true);
    expect(evaluateSave(10, 11)).toBe(false);
    const fail = rollSave(scriptedRng([20]), 10);
    const five = rollSave(scriptedRng([5]), 10);
    expect(resolveOpposed(fail, fail)).toBe('none');
    expect(resolveOpposed(five, five)).toBe('tie');
  });
});

describe('progression edges', () => {
  it('validates levels', () => {
    expect(() => xpForLevel(0)).toThrow(RangeError);
    expect(() => gritCapacity(21)).toThrow(RangeError);
    expect([1, 2, 3, 4, 7].map(hitDiceCount)).toEqual([1, 2, 3, 4, 4]);
  });
});

describe('inventory validation edges', () => {
  it('flags duplicate ids, overlapping slots, bad usage and bad placements in stored documents', () => {
    const doc = {
      schemaVersion: 1,
      entries: [
        {
          id: 'a',
          kind: 'item',
          name: 'a',
          category: 'gear',
          size: 1,
          usage: 4,
          maxUsage: 3,
          slots: ['pack1'],
        },
        {
          id: 'a',
          kind: 'item',
          name: 'b',
          category: 'gear',
          size: 1,
          usage: 0,
          maxUsage: 3,
          slots: ['pack1'],
        },
        {
          id: 'c',
          kind: 'item',
          name: 'c',
          category: 'gear',
          size: 1,
          usage: 0,
          maxUsage: 3,
          slots: ['grit1'],
        },
      ],
    } as unknown as InventoryDocument;
    const codes = validateInventory(doc, ctx).map((p) => p.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'DUPLICATE_ENTRY_ID',
        'SLOT_OCCUPIED',
        'USAGE_OUT_OF_RANGE',
        'GRIT_ONLY_FOR_CONDITIONS',
      ]),
    );
  });

  it('reports missing entries', () => {
    expect(removeEntry(EMPTY_INVENTORY, 'nope')).toMatchObject({
      ok: false,
      error: { code: 'ENTRY_NOT_FOUND' },
    });
    expect(markUsage(EMPTY_INVENTORY, 'nope', 1)).toMatchObject({
      ok: false,
      error: { code: 'ENTRY_NOT_FOUND' },
    });
  });
});
