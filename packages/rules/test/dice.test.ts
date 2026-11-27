import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  cryptoRng,
  parseNotation,
  roll,
  rollLuck,
  rollSave,
  resolveOpposed,
  scriptedRng,
  seededRng,
} from '../src';

describe('rng', () => {
  it('seededRng is deterministic per seed', () => {
    const a = seededRng('map-1');
    const b = seededRng('map-1');
    const c = seededRng('map-2');
    const seqA = Array.from({ length: 20 }, () => a.int(1, 20));
    expect(Array.from({ length: 20 }, () => b.int(1, 20))).toEqual(seqA);
    expect(Array.from({ length: 20 }, () => c.int(1, 20))).not.toEqual(seqA);
  });

  it('seeded and crypto rngs stay within bounds', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.integer({ min: -50, max: 50 }),
        fc.integer({ min: 0, max: 100 }),
        (seed, min, span) => {
          const max = min + span;
          for (const rng of [seededRng(seed), cryptoRng()]) {
            const v = rng.int(min, max);
            expect(v).toBeGreaterThanOrEqual(min);
            expect(v).toBeLessThanOrEqual(max);
          }
        },
      ),
    );
  });

  it('cryptoRng hits every face of a d6', () => {
    const rng = cryptoRng();
    const seen = new Set(Array.from({ length: 600 }, () => rng.int(1, 6)));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('scriptedRng returns queued values and rejects out-of-range ones', () => {
    const rng = scriptedRng([4, 7]);
    expect(rng.int(1, 6)).toBe(4);
    expect(() => rng.int(1, 6)).toThrow(RangeError);
  });
});

describe('notation', () => {
  it.each([
    ['d20', { count: 1, sides: 20, modifier: 0 }],
    ['2d6', { count: 2, sides: 6, modifier: 0 }],
    ['3d6kh2', { count: 3, sides: 6, keep: { mode: 'highest', n: 2 } }],
    ['2d6kl1', { count: 2, sides: 6, keep: { mode: 'lowest', n: 1 } }],
    ['d6+1', { count: 1, sides: 6, modifier: 1 }],
    ['2d8 - 2', { count: 2, sides: 8, modifier: -2 }],
    ['d%', { count: 1, sides: 100 }],
  ])('parses %s', (text, expected) => {
    const r = parseNotation(text);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toMatchObject(expected);
  });

  it.each(['', 'd', '0d6', '101d6', 'd1', '2d6kh3', 'hello', 'd6+5000'])('rejects %j', (text) => {
    expect(parseNotation(text).ok).toBe(false);
  });

  it('3d6kh2 keeps the two highest (SRD attribute roll)', () => {
    const r = roll(scriptedRng([2, 6, 5]), '3d6kh2');
    expect(r.ok && r.value.total).toBe(11);
    expect(r.ok && r.value.dice.map((d) => d.kept)).toEqual([false, true, true]);
  });

  it('d66 reads tens then units', () => {
    const r = roll(scriptedRng([3, 5]), 'd66');
    expect(r.ok && r.value.total).toBe(35);
  });

  it('totals stay within the expression bounds', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }),
        fc.constantFrom(4, 6, 8, 10, 12, 20),
        fc.integer({ min: -5, max: 5 }),
        fc.string(),
        (n, s, m, seed) => {
          const r = roll(seededRng(seed), `${n}d${s}${m >= 0 ? '+' : ''}${m}`);
          expect(r.ok).toBe(true);
          if (r.ok) {
            expect(r.value.total).toBeGreaterThanOrEqual(n + m);
            expect(r.value.total).toBeLessThanOrEqual(n * s + m);
          }
        },
      ),
    );
  });
});

describe('saves and luck', () => {
  it('SAVE-1: success when d20 ≤ attribute', () => {
    expect(rollSave(scriptedRng([9]), 9).success).toBe(true);
    expect(rollSave(scriptedRng([10]), 9).success).toBe(false);
  });

  it('SAVE-2: advantage uses the lowest of 2d20, disadvantage the highest', () => {
    expect(rollSave(scriptedRng([15, 4]), 8, 'advantage')).toMatchObject({ used: 4, success: true });
    expect(rollSave(scriptedRng([15, 4]), 8, 'disadvantage')).toMatchObject({ used: 15, success: false });
  });

  it('opposed saves: lowest successful roll wins', () => {
    const a = rollSave(scriptedRng([3]), 10);
    const b = rollSave(scriptedRng([7]), 10);
    expect(resolveOpposed(a, b)).toBe('a');
    expect(resolveOpposed(rollSave(scriptedRng([12]), 10), b)).toBe('b');
  });

  it('LUCK-1: happens when d6 ≤ chance', () => {
    expect(rollLuck(scriptedRng([2]), 2).happens).toBe(true);
    expect(rollLuck(scriptedRng([3]), 2).happens).toBe(false);
  });
});
