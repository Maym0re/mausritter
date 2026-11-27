import { err, ok, type Result } from '../result';
import type { Rng } from './rng';

/**
 * Supported notation (one dice term plus an optional modifier):
 *   d20, 2d6, 3d6kh2 (keep highest 2), 2d6kl1 (keep lowest 1), d6+1, 2d8-2, d%, d66
 * d66 rolls two d6 read as tens and units (11–66), as used by SRD tables.
 */
export type DiceExpression = {
  readonly count: number;
  readonly sides: number;
  readonly keep?: { readonly mode: 'highest' | 'lowest'; readonly n: number };
  readonly modifier: number;
  readonly d66: boolean;
};

export type DieRoll = { readonly sides: number; readonly value: number; readonly kept: boolean };

export type DiceRoll = {
  readonly notation: string;
  readonly dice: readonly DieRoll[];
  readonly total: number;
};

export type NotationError = { code: 'INVALID_NOTATION'; message: string };

const MAX_DICE = 100;
const MAX_SIDES = 1000;
const PATTERN = /^(\d*)d(\d+|%)(?:k([hl])(\d+))?([+-]\d+)?$/;

export function parseNotation(input: string): Result<DiceExpression, NotationError> {
  const text = input.replace(/\s+/g, '').toLowerCase();
  if (text === 'd66') return ok({ count: 2, sides: 6, modifier: 0, d66: true });
  const m = PATTERN.exec(text);
  if (!m) return err({ code: 'INVALID_NOTATION', message: `Cannot read "${input}"` });
  const count = m[1] ? Number(m[1]) : 1;
  const sides = m[2] === '%' ? 100 : Number(m[2]);
  if (count < 1 || count > MAX_DICE)
    return err({ code: 'INVALID_NOTATION', message: `Roll 1–${MAX_DICE} dice` });
  if (sides < 2 || sides > MAX_SIDES)
    return err({ code: 'INVALID_NOTATION', message: `Dice need 2–${MAX_SIDES} sides` });
  const modifier = m[5] ? Number(m[5]) : 0;
  if (Math.abs(modifier) > 1000) return err({ code: 'INVALID_NOTATION', message: 'Modifier too large' });
  if (m[3]) {
    const n = Number(m[4]);
    if (n < 1 || n > count) return err({ code: 'INVALID_NOTATION', message: `Keep 1–${count} dice` });
    return ok({ count, sides, modifier, d66: false, keep: { mode: m[3] === 'h' ? 'highest' : 'lowest', n } });
  }
  return ok({ count, sides, modifier, d66: false });
}

export function formatNotation(e: DiceExpression): string {
  if (e.d66) return 'd66';
  const base = `${e.count === 1 ? '' : e.count}d${e.sides}`;
  const keep = e.keep ? `k${e.keep.mode === 'highest' ? 'h' : 'l'}${e.keep.n}` : '';
  const mod = e.modifier === 0 ? '' : e.modifier > 0 ? `+${e.modifier}` : `${e.modifier}`;
  return base + keep + mod;
}

export function rollExpression(rng: Rng, e: DiceExpression): DiceRoll {
  const values = Array.from({ length: e.count }, () => rng.int(1, e.sides));
  if (e.d66) {
    const [tens, units] = values as [number, number];
    return {
      notation: 'd66',
      dice: values.map((value) => ({ sides: 6, value, kept: true })),
      total: tens * 10 + units,
    };
  }
  let keptIdx = new Set(values.map((_, i) => i));
  if (e.keep) {
    const order = values
      .map((value, i) => ({ value, i }))
      .sort((a, b) => (e.keep!.mode === 'highest' ? b.value - a.value : a.value - b.value) || a.i - b.i);
    keptIdx = new Set(order.slice(0, e.keep.n).map((o) => o.i));
  }
  const dice = values.map((value, i) => ({ sides: e.sides, value, kept: keptIdx.has(i) }));
  const total = dice.filter((d) => d.kept).reduce((s, d) => s + d.value, 0) + e.modifier;
  return { notation: formatNotation(e), dice, total };
}

export function roll(rng: Rng, notation: string): Result<DiceRoll, NotationError> {
  const parsed = parseNotation(notation);
  return parsed.ok ? ok(rollExpression(rng, parsed.value)) : parsed;
}
