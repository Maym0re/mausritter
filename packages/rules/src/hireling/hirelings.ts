import type { Rng } from '../dice/rng';
import { rollSave } from '../dice/checks';
import { roll } from '../dice/notation';
import { err, ok, type Result } from '../result';
import { EMPTY_INVENTORY } from '../inventory/model';
import { HIRELING_TYPES_BY_KEY, type HirelingType } from '../srd/hirelings';
import type { MouseState } from '../mouse/model';

/**
 * SRD "Recruiting help › Hirelings" (rule ids HIRE-1 … HIRE-6):
 * HIRE-1 recruiting: make a WIL save or pay 20p; on success (or payment) roll the type's Number to see how many
 *        are looking for work
 * HIRE-2 typical hireling: d6 HP, STR 2d6, DEX 2d6, WIL 2d6
 * HIRE-3 hirelings have 6 inventory slots: two paw, two body, two pack (HIRELING_LAYOUT)
 * HIRE-4 wages are per day, by type
 * HIRE-5 morale: in a stressful situation, without pay or food, or asked to do something more dangerous than
 *        agreed: WIL save or flee (Advantage if especially well paid or loyal)
 * HIRE-6 advancement: 1 XP per pip of treasure given above the daily wage; levels as for player mice
 *
 * App conventions: the employer decides how many they want before the roll and hires up to that many of those
 * available. Which types a settlement offers is left to the GM ("smaller settlements may not have skilled mice";
 * the SRD gives no table).
 */

export const RECRUIT_COST = 20;

export type HirelingError =
  | { code: 'UNKNOWN_HIRELING_TYPE' }
  | { code: 'NOT_ENOUGH_PIPS'; needed: number; have: number }
  | { code: 'MOUSE_DEAD' };

export type RecruitOutcome = {
  readonly employer: MouseState;
  readonly type: HirelingType;
  readonly method: 'pay' | 'save';
  readonly paid: number;
  /** The d20 used for the WIL save (null when paying or when a physical result was given). */
  readonly saveRoll: number | null;
  readonly success: boolean;
  /** How many are looking for work (null when the search failed). */
  readonly available: number | null;
  readonly hired: number;
};

export function hirelingType(key: string): Result<HirelingType, HirelingError> {
  const type = HIRELING_TYPES_BY_KEY.get(key);
  return type ? ok(type) : err({ code: 'UNKNOWN_HIRELING_TYPE' });
}

/** HIRE-1. `physicalSave` reports a save rolled at the table instead of rolling it here. */
export function recruitHirelings(
  employer: MouseState,
  input: { typeKey: string; method: 'pay' | 'save'; want: number; physicalSave?: boolean },
  rng: Rng,
): Result<RecruitOutcome, HirelingError> {
  const type = hirelingType(input.typeKey);
  if (!type.ok) return type;
  if (employer.status === 'dead') return err({ code: 'MOUSE_DEAD' });
  let next = employer;
  let paid = 0;
  let saveRoll: number | null = null;
  let success: boolean;
  if (input.method === 'pay') {
    if (employer.pips < RECRUIT_COST)
      return err({ code: 'NOT_ENOUGH_PIPS', needed: RECRUIT_COST, have: employer.pips });
    paid = RECRUIT_COST;
    next = { ...employer, pips: employer.pips - RECRUIT_COST };
    success = true;
  } else if (input.physicalSave !== undefined) {
    success = input.physicalSave;
  } else {
    const save = rollSave(rng, employer.attributes.wil.current);
    saveRoll = save.used;
    success = save.success;
  }
  let available: number | null = null;
  if (success) {
    const rolled = roll(rng, type.value.number);
    if (!rolled.ok) throw new Error(`Bad SRD die "${type.value.number}"`);
    available = rolled.value.total;
  }
  const hired = available === null ? 0 : Math.max(0, Math.min(Math.trunc(input.want), available));
  return ok({
    employer: next,
    type: type.value,
    method: input.method,
    paid,
    saveRoll,
    success,
    available,
    hired,
  });
}

/** HIRE-2: a typical hireling's scores. Slots follow HIRELING_LAYOUT (HIRE-3). */
export function rollHireling(rng: Rng): MouseState {
  const d6 = () => rng.int(1, 6);
  const score = () => {
    const v = d6() + d6();
    return { current: v, max: v };
  };
  const hp = d6();
  return {
    attributes: { str: score(), dex: score(), wil: score() },
    hp: { current: hp, max: hp },
    pips: 0,
    xp: 0,
    level: 1,
    status: 'active',
    inventory: EMPTY_INVENTORY,
  };
}

/** Default names for a batch: "Torchbearer", or "Torchbearer 1", "Torchbearer 2"… */
export function hirelingNames(type: Pick<HirelingType, 'name'>, count: number): string[] {
  return count === 1 ? [type.name] : Array.from({ length: count }, (_, i) => `${type.name} ${i + 1}`);
}

/** HIRE-4: the employer pays `days` of wages. */
export function payWages(
  employer: MouseState,
  wage: number,
  days: number,
): Result<{ employer: MouseState; paid: number }, HirelingError> {
  const paid = wage * days;
  if (employer.pips < paid) return err({ code: 'NOT_ENOUGH_PIPS', needed: paid, have: employer.pips });
  return ok({ employer: { ...employer, pips: employer.pips - paid }, paid });
}

/** HIRE-6: the employer gives a share of treasure; the hireling gains 1 XP per pip above the daily wage. */
export function giveShare(
  employer: MouseState,
  hireling: MouseState,
  wage: number,
  pips: number,
): Result<{ employer: MouseState; hireling: MouseState; xp: number }, HirelingError> {
  if (employer.pips < pips) return err({ code: 'NOT_ENOUGH_PIPS', needed: pips, have: employer.pips });
  const xp = Math.max(0, pips - wage);
  return ok({
    employer: { ...employer, pips: employer.pips - pips },
    hireling: { ...hireling, pips: hireling.pips + pips, xp: hireling.xp + xp },
    xp,
  });
}
