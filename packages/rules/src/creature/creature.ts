import { z } from 'zod';
import type { Rng } from '../dice/rng';
import { EMPTY_INVENTORY, MOUSE_LAYOUT, type SlotLayout } from '../inventory/model';
import { resolveStrSave } from '../mouse/health';
import type { MouseState } from '../mouse/model';
import type { Creature } from '../srd/creatures';

/**
 * SRD "Creatures" (rule ids BEAST-1 … BEAST-3):
 * BEAST-1 a creature uses its stat block: HP, STR, DEX, WIL and Armour; attacks as listed
 * BEAST-2 when a creature lists critical damage, that happens instead of the standard critical damage effect
 *         (so it does not gain Injured and become incapacitated)
 * BEAST-3 each creature has a d6 list of variants (cat lords, crow songs, spider species…) to roll or choose
 */

const Text = (max: number) => z.string().max(max);

/** What a creature sheet keeps besides its scores. */
export const CreatureInfoSchema = z.strictObject({
  /** SRD creature key, or null for a creature the GM made up. */
  key: z.string().max(40).nullable(),
  kind: Text(60).min(1),
  armour: z.int().min(0).max(5),
  attacks: Text(200).nullable(),
  critical: Text(200).nullable(),
  abilities: z.array(Text(200)).max(6),
  wants: Text(300).nullable(),
  warband: z.boolean(),
  variant: z.strictObject({ title: Text(60), name: Text(60).nullable(), text: Text(200) }).nullable(),
});
export type CreatureInfo = z.infer<typeof CreatureInfoSchema>;

/** BEAST-1: a fresh sheet from a stat block. */
export function creatureState(stats: { hp: number; str: number; dex: number; wil: number }): MouseState {
  const score = (v: number) => ({ current: v, max: v });
  return {
    attributes: { str: score(stats.str), dex: score(stats.dex), wil: score(stats.wil) },
    hp: score(stats.hp),
    pips: 0,
    xp: 0,
    level: 1,
    status: 'active',
    inventory: EMPTY_INVENTORY,
  };
}

/** BEAST-3 */
export function rollCreatureVariant(rng: Rng, creature: Pick<Creature, 'variants'>) {
  const roll = rng.int(1, 6);
  return { roll, variant: creature.variants[roll - 1]! };
}

export function creatureInfo(
  creature: Creature,
  variant: Creature['variants'][number] | null = null,
): CreatureInfo {
  return {
    key: creature.key,
    kind: creature.name,
    armour: creature.armour,
    attacks: creature.attacks,
    critical: creature.critical,
    abilities: [...creature.abilities],
    wants: creature.wants,
    warband: creature.warband,
    variant: variant ? { title: creature.variantTitle, name: variant.name, text: variant.text } : null,
  };
}

/** BEAST-2: resolve the STR save after STR damage for a creature. */
export function resolveCreatureStrSave(
  state: MouseState,
  passed: boolean,
  critical: string | null,
  newId: () => string,
  layout: SlotLayout = MOUSE_LAYOUT,
): MouseState {
  if (critical) return state; // its own critical damage happens instead (told to the GM)
  return resolveStrSave(state, passed, newId, state.level, layout);
}
