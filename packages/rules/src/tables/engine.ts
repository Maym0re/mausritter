import type { Rng } from '../dice/rng';

/** Where a table comes from. Every SRD table carries this for attribution and review. */
export type TableSource =
  | { readonly doc: 'Mausritter SRD 2.3'; readonly section: string }
  | { readonly doc: 'house' | 'custom'; readonly section?: string };

/**
 * The die a table is read with. A `{min,max}` range means the caller computes the roll
 * (e.g. SRD governance: d6 + settlement size) and uses `lookup`.
 */
export type TableDie =
  | 'd6'
  | 'd8'
  | 'd10'
  | 'd12'
  | 'd20'
  | 'd66'
  | '2d6'
  | '2d8'
  | { readonly min: number; readonly max: number };

export type TableEntry<T> = { readonly min: number; readonly max: number; readonly value: T };

export type RollTable<T> = {
  readonly id: string;
  readonly die: TableDie;
  readonly entries: readonly TableEntry<T>[];
  readonly source: TableSource;
};

export type TableRoll<T> = { readonly roll: number; readonly value: T };

/** All values the die can produce, ascending. */
export function possibleValues(die: TableDie): number[] {
  if (typeof die === 'object') return range(die.min, die.max);
  switch (die) {
    case 'd6':
      return range(1, 6);
    case 'd8':
      return range(1, 8);
    case 'd10':
      return range(1, 10);
    case 'd12':
      return range(1, 12);
    case 'd20':
      return range(1, 20);
    case '2d6':
      return range(2, 12);
    case '2d8':
      return range(2, 16);
    case 'd66':
      return range(1, 6).flatMap((t) => range(1, 6).map((u) => t * 10 + u));
  }
}

export function rollDie(rng: Rng, die: Exclude<TableDie, { min: number }>): number {
  switch (die) {
    case 'd6':
      return rng.int(1, 6);
    case 'd8':
      return rng.int(1, 8);
    case 'd10':
      return rng.int(1, 10);
    case 'd12':
      return rng.int(1, 12);
    case 'd20':
      return rng.int(1, 20);
    case '2d6':
      return rng.int(1, 6) + rng.int(1, 6);
    case '2d8':
      return rng.int(1, 8) + rng.int(1, 8);
    case 'd66':
      return rng.int(1, 6) * 10 + rng.int(1, 6);
  }
}

export function lookup<T>(table: RollTable<T>, roll: number): T {
  const entry = table.entries.find((e) => roll >= e.min && roll <= e.max);
  if (!entry) throw new RangeError(`Table "${table.id}" has no entry for ${roll}`);
  return entry.value;
}

export function rollOnTable<T>(table: RollTable<T>, rng: Rng): TableRoll<T> {
  if (typeof table.die === 'object') {
    throw new TypeError(`Table "${table.id}" uses a computed roll; call lookup() with the result`);
  }
  const r = rollDie(rng, table.die);
  return { roll: r, value: lookup(table, r) };
}

/** Coverage check: every possible die value maps to exactly one entry, and no entry covers impossible values. */
export function coverageProblems(table: RollTable<unknown>): string[] {
  const problems: string[] = [];
  const values = possibleValues(table.die);
  const allowed = new Set(values);
  for (const v of values) {
    const hits = table.entries.filter((e) => v >= e.min && v <= e.max).length;
    if (hits === 0) problems.push(`${table.id}: no entry for ${v}`);
    if (hits > 1) problems.push(`${table.id}: ${hits} entries for ${v}`);
  }
  for (const e of table.entries) {
    if (e.min > e.max) problems.push(`${table.id}: entry ${e.min}-${e.max} is inverted`);
    const covered = range(e.min, e.max).filter((v) => allowed.has(v));
    if (covered.length === 0) problems.push(`${table.id}: entry ${e.min}-${e.max} can never be rolled`);
  }
  return problems;
}

/** Builds entries for a table whose rows are consecutive single values starting at `start`. */
export function sequential<T>(values: readonly T[], start = 1): TableEntry<T>[] {
  return values.map((value, i) => ({ min: start + i, max: start + i, value }));
}

function range(min: number, max: number): number[] {
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}
