import type { Rng } from '../dice/rng';
import { err, ok, type Result } from '../result';
import { MOUSE_LAYOUT, type SlotLayout } from '../inventory/model';
import { addEntry } from '../inventory/operations';
import type { Attribute, MouseState } from './model';

/**
 * SRD "Hit Protection and damage", "Attribute score loss and death", "Rest and healing".
 * HP-1  damage goes to HP first, the rest to STR (after armour)
 * HP-2  after taking STR damage, make a STR save; failure = critical damage
 * HP-3  critical damage: gain Injured and become incapacitated
 * HP-4  STR 0 = dead; DEX 0 = unable to move; WIL 0 = insensible
 * REST-1 short rest: restore d6+1 HP (also ends incapacitation, which requires being tended + a short rest)
 * REST-2 long rest: restore all HP; if HP was already full, restore d6 to an attribute (player's choice)
 * REST-3 full rest: fully restore attributes (and HP). Removing "most long-term conditions" is left
 *        to the table: the SRD doesn't say which conditions are long-term.
 */

export type DamageOutcome = {
  readonly state: MouseState;
  readonly prevented: number;
  readonly hpLost: number;
  readonly strLost: number;
  readonly needsStrSave: boolean;
  readonly died: boolean;
};

export function applyDamage(state: MouseState, amount: number, armour = 0): DamageOutcome {
  const raw = Math.max(0, Math.trunc(amount));
  const prevented = Math.min(raw, Math.max(0, Math.trunc(armour)));
  const effective = raw - prevented;
  const hpLost = Math.min(state.hp.current, effective);
  const strLost = Math.min(state.attributes.str.current, effective - hpLost);
  const str = state.attributes.str.current - strLost;
  const died = strLost > 0 && str === 0;
  return {
    state: {
      ...state,
      hp: { ...state.hp, current: state.hp.current - hpLost },
      attributes: { ...state.attributes, str: { ...state.attributes.str, current: str } },
      status: died ? 'dead' : state.status,
    },
    prevented,
    hpLost,
    strLost,
    needsStrSave: strLost > 0 && !died,
    died,
  };
}

/** HP-2/HP-3: resolve the STR save after STR damage. Failure adds Injured and incapacitates. */
export function resolveStrSave(
  state: MouseState,
  passed: boolean,
  newId: () => string,
  level = state.level,
  layout: SlotLayout = MOUSE_LAYOUT,
): MouseState {
  if (passed || state.status === 'dead') return state;
  const added = addEntry(
    state.inventory,
    { id: newId(), kind: 'condition', conditionKey: 'injured', slots: [] },
    { layout, level },
  );
  return { ...state, status: 'incapacitated', inventory: added.ok ? added.value : state.inventory };
}

export type ScoreEffects = {
  readonly dead: boolean;
  readonly cannotMove: boolean;
  readonly insensible: boolean;
};

/** HP-4 */
export function scoreEffects(state: MouseState): ScoreEffects {
  return {
    dead: state.status === 'dead' || state.attributes.str.current === 0,
    cannotMove: state.attributes.dex.current === 0,
    insensible: state.attributes.wil.current === 0,
  };
}

/** Sum of armour from worn armour (armour in a body slot or the off paw). */
export function wornArmour(state: MouseState): number {
  return state.inventory.entries
    .filter(
      (e) =>
        e.kind === 'item' &&
        e.category === 'armour' &&
        e.slots.some((s) => s.startsWith('body') || s === 'offPaw'),
    )
    .reduce((sum, e) => sum + (e.kind === 'item' ? (e.armour ?? 0) : 0), 0);
}

export type RestError = { code: 'MOUSE_DEAD' } | { code: 'ATTRIBUTE_REQUIRED' };
export type RestOutcome = {
  readonly state: MouseState;
  readonly roll: number | null;
  readonly restored: number;
  readonly attribute?: Attribute;
};

export function shortRest(state: MouseState, rng: Rng): Result<RestOutcome, RestError> {
  if (state.status === 'dead') return err({ code: 'MOUSE_DEAD' });
  const roll = rng.int(1, 6);
  const current = Math.min(state.hp.max, state.hp.current + roll + 1);
  return ok({
    state: { ...state, hp: { ...state.hp, current }, status: 'active' },
    roll,
    restored: current - state.hp.current,
  });
}

export function longRest(state: MouseState, rng: Rng, attribute?: Attribute): Result<RestOutcome, RestError> {
  if (state.status === 'dead') return err({ code: 'MOUSE_DEAD' });
  if (state.hp.current < state.hp.max) {
    return ok({
      state: { ...state, hp: { ...state.hp, current: state.hp.max }, status: 'active' },
      roll: null,
      restored: state.hp.max - state.hp.current,
    });
  }
  if (!attribute) return err({ code: 'ATTRIBUTE_REQUIRED' });
  const roll = rng.int(1, 6);
  const s = state.attributes[attribute];
  const current = Math.min(s.max, s.current + roll);
  return ok({
    state: {
      ...state,
      attributes: { ...state.attributes, [attribute]: { ...s, current } },
      status: 'active',
    },
    roll,
    restored: current - s.current,
    attribute,
  });
}

export function fullRest(state: MouseState): Result<RestOutcome, RestError> {
  if (state.status === 'dead') return err({ code: 'MOUSE_DEAD' });
  const restore = (s: { current: number; max: number }) => ({ ...s, current: s.max });
  const restored =
    state.hp.max -
    state.hp.current +
    (['str', 'dex', 'wil'] as const).reduce(
      (n, a) => n + state.attributes[a].max - state.attributes[a].current,
      0,
    );
  return ok({
    state: {
      ...state,
      hp: restore(state.hp),
      attributes: {
        str: restore(state.attributes.str),
        dex: restore(state.attributes.dex),
        wil: restore(state.attributes.wil),
      },
      status: 'active',
    },
    roll: null,
    restored,
  });
}
