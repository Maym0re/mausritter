import type { Rng } from '../dice/rng';
import { rollSave, type SaveMode, type SaveResult } from '../dice/checks';
import { rollOnTable } from '../tables/engine';
import {
  ADVENTURE_SEEDS,
  NPC_APPEARANCE,
  NPC_BIRTHSIGNS,
  NPC_QUIRK,
  NPC_RELATIONSHIP,
  NPC_SOCIAL_POSITION,
  NPC_WANTS,
  type AdventureSeed,
} from '../srd/useful-tables';

/**
 * SRD "Useful tables" and "Running Mausritter › Morale" (rule ids GEN-1 … GEN-3):
 * GEN-1 non-player mouse: social position d6 (with payment for a service, e.g. d6 × 10p), birthsign d6 with its
 *       disposition, and d20 each for appearance, quirk, wants and relationship
 * GEN-2 adventure seed: d66 and read across, or roll each column (creature, problem, complication) separately
 * GEN-3 morale: an antagonist that is outmatched, takes critical damage for the first time, or sees an ally flee
 *       or fall makes a WIL save; on failure it flees or surrenders
 */

export type NpcMouse = {
  readonly socialPosition: string;
  /** Pips this mouse asks for a service, already rolled. */
  readonly payment: number;
  readonly paymentRoll: string;
  readonly birthsign: string;
  readonly disposition: string;
  readonly appearance: string;
  readonly quirk: string;
  readonly wants: string;
  readonly relationship: string;
};

/** GEN-1 */
export function generateNpcMouse(rng: Rng): NpcMouse {
  const position = rollOnTable(NPC_SOCIAL_POSITION, rng).value;
  const { die, multiplier } = position.payment;
  const face = rng.int(1, die === 'd4' ? 4 : 6);
  const birthsign = rollOnTable(NPC_BIRTHSIGNS, rng).value;
  return {
    socialPosition: position.position,
    payment: face * multiplier,
    paymentRoll: multiplier > 1 ? `${die} × ${multiplier}p (rolled ${face})` : `${die}p (rolled ${face})`,
    birthsign: birthsign.sign,
    disposition: birthsign.disposition,
    appearance: rollOnTable(NPC_APPEARANCE, rng).value,
    quirk: rollOnTable(NPC_QUIRK, rng).value,
    wants: rollOnTable(NPC_WANTS, rng).value,
    relationship: rollOnTable(NPC_RELATIONSHIP, rng).value,
  };
}

/** GEN-2. `across` reads one row; `mixed` rolls each column on its own. */
export function rollAdventureSeed(
  rng: Rng,
  mode: 'across' | 'mixed' = 'across',
): AdventureSeed & { rolls: number[] } {
  if (mode === 'across') {
    const { roll, value } = rollOnTable(ADVENTURE_SEEDS, rng);
    return { ...value, rolls: [roll] };
  }
  const a = rollOnTable(ADVENTURE_SEEDS, rng);
  const b = rollOnTable(ADVENTURE_SEEDS, rng);
  const c = rollOnTable(ADVENTURE_SEEDS, rng);
  return {
    creature: a.value.creature,
    problem: b.value.problem,
    complication: c.value.complication,
    rolls: [a.roll, b.roll, c.roll],
  };
}

/** GEN-3: the creature's WIL save; failure means it flees or surrenders. */
export function rollMorale(
  rng: Rng,
  wil: number,
  mode: SaveMode = 'normal',
): { save: SaveResult; holds: boolean } {
  const save = rollSave(rng, wil, mode);
  return { save, holds: save.success };
}
