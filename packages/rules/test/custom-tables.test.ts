import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  CUSTOM_TABLE_DICE,
  entriesMatchDie,
  placeholderFor,
  resizeEntries,
  rollCustomTable,
  scriptedRng,
  seededRng,
  sidesOf,
} from '../src';

describe('custom tables (TABLE-1, TABLE-2)', () => {
  it('rolls the die and reads that face; blank faces read as (empty)', () => {
    const table = { die: 'd6' as const, entries: ['Rats', 'Rats', ' ', 'Owl', 'Owl', 'Cat lord'] };
    expect(rollCustomTable(scriptedRng([6]), table)).toEqual({ roll: 6, entry: 'Cat lord' });
    expect(rollCustomTable(scriptedRng([3]), table)).toEqual({ roll: 3, entry: '(empty)' });
  });

  it('entries must match the die; resizing keeps order and pads or cuts', () => {
    expect(entriesMatchDie('d4', ['a', 'b', 'c', 'd'])).toBe(true);
    expect(entriesMatchDie('d6', ['a'])).toBe(false);
    expect(resizeEntries(['a', 'b', 'c'], 'd4')).toEqual(['a', 'b', 'c', '']);
    expect(resizeEntries(['a', 'b', 'c', 'd', 'e', 'f'], 'd4')).toEqual(['a', 'b', 'c', 'd']);
  });

  it('property: every roll lands on a face of the die', () => {
    fc.assert(
      fc.property(fc.constantFrom(...CUSTOM_TABLE_DICE), fc.integer(), (die, seed) => {
        const entries = resizeEntries([], die).map((_, i) => `e${i + 1}`);
        const { roll, entry } = rollCustomTable(seededRng(String(seed)), { die, entries });
        return roll >= 1 && roll <= sidesOf(die) && entry === `e${roll}`;
      }),
    );
  });

  it('encounter tables on a d6 carry the SRD guidance as hints', () => {
    expect(placeholderFor('encounter', 'd6', 1)).toBe('common — what is it doing?');
    expect(placeholderFor('encounter', 'd6', 6)).toBe('dangerous or weird — what is it doing?');
    expect(placeholderFor('encounter', 'd8', 1)).toBe('');
    expect(placeholderFor('rumour', 'd6', 2)).toMatch(/rumour/);
  });
});
