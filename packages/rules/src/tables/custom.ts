import { z } from 'zod';
import type { Rng } from '../dice/rng';

/**
 * Custom roll tables kept by the GM (backlog B-055).
 * TABLE-1 roll the table's die and read the entry for that face; an empty face reads as "(empty)"
 * TABLE-2 SRD "Encounters" guidance for d6 encounter tables: 1–3 variations of a common encounter, 4–5 an uncommon
 *         one, 6 something dangerous or weird; give each entry something it is already doing (shown as hints)
 */
export const CUSTOM_TABLE_DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'] as const;
export type CustomTableDie = (typeof CUSTOM_TABLE_DICE)[number];
export const CUSTOM_TABLE_KINDS = ['encounter', 'rumour', 'other'] as const;
export type CustomTableKind = (typeof CUSTOM_TABLE_KINDS)[number];

export const sidesOf = (die: CustomTableDie): number => Number(die.slice(1));

export const CustomTableEntrySchema = z.string().max(200);

/** Entries must match the die: one per face. */
export function entriesMatchDie(die: CustomTableDie, entries: readonly string[]): boolean {
  return entries.length === sidesOf(die);
}

/** Changing the die keeps existing entries in order, cutting or padding with empty faces. */
export function resizeEntries(entries: readonly string[], die: CustomTableDie): string[] {
  const n = sidesOf(die);
  return Array.from({ length: n }, (_, i) => entries[i] ?? '');
}

/** TABLE-1 */
export function rollCustomTable(rng: Rng, table: { die: CustomTableDie; entries: readonly string[] }) {
  const roll = rng.int(1, sidesOf(table.die));
  const entry = table.entries[roll - 1]?.trim() || '(empty)';
  return { roll, entry };
}

/** TABLE-2 hints for a d6 encounter table (SRD "Encounters › Encounter tables"). */
export const ENCOUNTER_HINTS = [
  'common',
  'common',
  'common',
  'uncommon',
  'uncommon',
  'dangerous or weird',
] as const;

export function placeholderFor(kind: CustomTableKind, die: CustomTableDie, face: number): string {
  if (kind === 'encounter' && die === 'd6') return `${ENCOUNTER_HINTS[face - 1]} — what is it doing?`;
  if (kind === 'rumour') return 'a rumour (true, half-true or false)';
  return '';
}
