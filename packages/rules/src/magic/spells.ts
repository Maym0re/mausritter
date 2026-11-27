import type { Rng } from '../dice/rng';
import { err, ok, type Result } from '../result';
import { rollOnTable } from '../tables/engine';
import { MOUSE_LAYOUT, type ItemEntry, type SlotLayout } from '../inventory/model';
import { addEntry } from '../inventory/operations';
import { itemFromTemplate } from '../inventory/catalog';
import { SPELLS, SPELLS_BY_KEY, type Spell } from '../srd/magic';
import type { MouseState } from '../mouse/model';

/**
 * SRD "Magic" (rule ids MAGIC-1 … MAGIC-7):
 * MAGIC-1 to cast, the mouse holds the spell tablet in a paw
 * MAGIC-2 power is chosen from 1 up to the usage dots remaining; a depleted spell cannot be cast
 * MAGIC-3 roll [power]d6; each 4, 5 or 6 marks one usage
 * MAGIC-4 the effect uses [DICE] = power and [SUM] = total of the dice
 * MAGIC-5 miscast: for each 6 rolled, d6 WIL damage; then a WIL save, failure gives Drained
 * MAGIC-6 recharge: meeting the spell's recharge requirement clears all its usage dots
 * MAGIC-7 spells found as loot: roll 2d8 on the list of spells
 *
 * Not in the SRD, so not enforced: what Drained does while carried (condition card, open question Q-R1).
 * Derived, not invented: at WIL 0 a WIL save (d20 ≤ 0) cannot succeed, so Drained is applied directly.
 */

export type CastError =
  | { code: 'ENTRY_NOT_FOUND' }
  | { code: 'NOT_A_SPELL' }
  | { code: 'MOUSE_DEAD' }
  | { code: 'NOT_IN_PAW' }
  | { code: 'SPELL_DEPLETED' }
  | { code: 'POWER_OUT_OF_RANGE'; max: number }
  | { code: 'BAD_DICE'; expected: number };

export type CastOutcome = {
  readonly state: MouseState;
  readonly spellName: string;
  readonly spellKey: string | null;
  readonly power: number;
  readonly dice: readonly number[];
  readonly sum: number;
  readonly marked: number;
  readonly depleted: boolean;
  readonly sixes: number;
  readonly wilDamageDice: readonly number[];
  readonly wilLost: number;
  readonly needsWilSave: boolean;
  readonly drained: boolean;
  /** The SRD effect with [DICE] and [SUM] filled in, or null for spells not on the SRD list. */
  readonly effect: string | null;
};

const PAWS = new Set(['mainPaw', 'offPaw']);

function findSpell(state: MouseState, entryId: string): Result<ItemEntry, CastError> {
  const entry = state.inventory.entries.find((e) => e.id === entryId);
  if (!entry) return err({ code: 'ENTRY_NOT_FOUND' });
  if (entry.kind !== 'item' || entry.category !== 'spell') return err({ code: 'NOT_A_SPELL' });
  return ok(entry);
}

/** MAGIC-4: fill [DICE] and [SUM] into an SRD effect text. */
export function spellEffect(spell: Pick<Spell, 'effect'>, power: number, sum: number): string {
  return spell.effect.replaceAll('[DICE]', String(power)).replaceAll('[SUM]', String(sum));
}

export function remainingUsage(entry: Pick<ItemEntry, 'usage' | 'maxUsage'>): number {
  return Math.max(0, entry.maxUsage - entry.usage);
}

/** Adds a Drained condition (to a free slot, or carried if none is free). */
function addDrained(state: MouseState, newId: () => string, layout: SlotLayout): MouseState {
  const added = addEntry(
    state.inventory,
    { id: newId(), kind: 'condition', conditionKey: 'drained', slots: [] },
    { layout, level: state.level },
  );
  return added.ok ? { ...state, inventory: added.value } : state;
}

/**
 * MAGIC-1…5. `dice` lets a player enter physical dice for the power roll; miscast WIL damage is rolled with `rng`.
 */
export function castSpell(
  state: MouseState,
  input: { entryId: string; power: number; dice?: readonly number[] },
  rng: Rng,
  newId: () => string,
  layout: SlotLayout = MOUSE_LAYOUT,
): Result<CastOutcome, CastError> {
  const found = findSpell(state, input.entryId);
  if (!found.ok) return found;
  const spell = found.value;
  if (state.status === 'dead') return err({ code: 'MOUSE_DEAD' });
  if (!spell.slots.some((s) => PAWS.has(s))) return err({ code: 'NOT_IN_PAW' });
  const remaining = remainingUsage(spell);
  if (remaining === 0) return err({ code: 'SPELL_DEPLETED' });
  if (!Number.isInteger(input.power) || input.power < 1 || input.power > remaining) {
    return err({ code: 'POWER_OUT_OF_RANGE', max: remaining });
  }
  if (
    input.dice &&
    (input.dice.length !== input.power || input.dice.some((d) => !Number.isInteger(d) || d < 1 || d > 6))
  ) {
    return err({ code: 'BAD_DICE', expected: input.power });
  }
  const dice = input.dice ? [...input.dice] : Array.from({ length: input.power }, () => rng.int(1, 6));
  const sum = dice.reduce((a, b) => a + b, 0);
  const marked = Math.min(remaining, dice.filter((d) => d >= 4).length);
  const usage = spell.usage + marked;

  const sixes = dice.filter((d) => d === 6).length;
  const wilDamageDice = Array.from({ length: sixes }, () => rng.int(1, 6));
  const wilBefore = state.attributes.wil.current;
  const wilLost = Math.min(
    wilBefore,
    wilDamageDice.reduce((a, b) => a + b, 0),
  );
  const wil = wilBefore - wilLost;

  let next: MouseState = {
    ...state,
    attributes: { ...state.attributes, wil: { ...state.attributes.wil, current: wil } },
    inventory: {
      ...state.inventory,
      entries: state.inventory.entries.map((e) => (e.id === spell.id ? { ...spell, usage } : e)),
    },
  };
  const autoDrained = sixes > 0 && wil === 0;
  if (autoDrained) next = addDrained(next, newId, layout);

  const srd = spell.spellKey ? SPELLS_BY_KEY.get(spell.spellKey) : undefined;
  return ok({
    state: next,
    spellName: spell.name,
    spellKey: spell.spellKey ?? null,
    power: input.power,
    dice,
    sum,
    marked,
    depleted: usage >= spell.maxUsage,
    sixes,
    wilDamageDice,
    wilLost,
    needsWilSave: sixes > 0 && !autoDrained,
    drained: autoDrained,
    effect: srd ? spellEffect(srd, input.power, sum) : null,
  });
}

/** MAGIC-5: resolve the WIL save after a miscast. Failure adds Drained. */
export function resolveMiscast(
  state: MouseState,
  passed: boolean,
  newId: () => string,
  layout: SlotLayout = MOUSE_LAYOUT,
): MouseState {
  return passed ? state : addDrained(state, newId, layout);
}

/** MAGIC-6: the recharge requirement was met; clear all usage dots. */
export function rechargeSpell(state: MouseState, entryId: string): Result<MouseState, CastError> {
  const found = findSpell(state, entryId);
  if (!found.ok) return found;
  return ok({
    ...state,
    inventory: {
      ...state.inventory,
      entries: state.inventory.entries.map((e) => (e.id === entryId ? { ...found.value, usage: 0 } : e)),
    },
  });
}

/** MAGIC-7: roll 2d8 on the SRD list of spells. */
export function rollSpellLoot(rng: Rng): { roll: number; spell: Spell } {
  const { roll, value } = rollOnTable(SPELLS, rng);
  return { roll, spell: value };
}

/** A spell tablet as an inventory item (one slot, three usage dots). */
export function spellItem(spell: Spell, id: string): ItemEntry {
  return { ...itemFromTemplate('spell.generic', id, spell.name), spellKey: spell.key };
}
