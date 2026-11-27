import type { Rng } from '../dice/rng';
import { rollOnTable, type TableRoll } from '../tables/engine';
import { REACTIONS, type Reaction } from '../srd/encounters';
import { WEATHER, type Season, type Weather } from '../srd/seasons';

/**
 * SRD "Time", "Exploration and time", "Encounters", "Overland travel › Weather".
 * CLOCK-1  Turn ≈ 10 minutes; Watch = 36 Turns; 4 Watches per day
 * CLOCK-2  in an adventure site: encounter check every 3 Turns (also on noise — GM's call)
 * CLOCK-3  light sources mark usage every 6 Turns
 * CLOCK-4  in the wilderness: encounter check at the start of the Morning and the Evening Watch; on an
 *          encounter roll d12 for the hour
 * CLOCK-5  encounter check: d6 — 1 encounter, 2 omen
 * CLOCK-6  weather: 2d6 per day by season; poor weather → STR save per travelling Watch or Exhausted
 * CLOCK-7  a day without a Watch of rest → Exhausted (reminder at the start of each new day)
 *
 * App convention (not in the SRD): the four Watches are named Morning, Afternoon, Evening, Night,
 * and the clock starts at Turn 1 of the Morning Watch on day 1.
 */
export const TURNS_PER_WATCH = 36;
export const WATCHES_PER_DAY = 4;
export const TURNS_PER_DAY = TURNS_PER_WATCH * WATCHES_PER_DAY;
export const WATCH_NAMES = ['Morning', 'Afternoon', 'Evening', 'Night'] as const;
export type WatchName = (typeof WATCH_NAMES)[number];

export const CLOCK_MODES = ['site', 'wilderness'] as const;
export type ClockMode = (typeof CLOCK_MODES)[number];

/** Largest single advance (a week) — keeps prompt lists bounded. */
export const MAX_ADVANCE_TURNS = TURNS_PER_DAY * 7;

export type ClockReading = {
  readonly elapsedTurns: number;
  readonly day: number;
  readonly watch: number;
  readonly watchName: WatchName;
  readonly turnInWatch: number;
};

export function readClock(elapsedTurns: number): ClockReading {
  const t = Math.max(0, Math.trunc(elapsedTurns));
  const day = Math.floor(t / TURNS_PER_DAY) + 1;
  const watch = Math.floor((t % TURNS_PER_DAY) / TURNS_PER_WATCH);
  return {
    elapsedTurns: t,
    day,
    watch,
    watchName: WATCH_NAMES[watch]!,
    turnInWatch: (t % TURNS_PER_WATCH) + 1,
  };
}

export type ClockPrompt =
  | {
      readonly type: 'encounter-check';
      readonly reason: 'site' | 'morning' | 'evening';
      readonly count: number;
    }
  | { readonly type: 'light-usage'; readonly count: number }
  | { readonly type: 'new-day'; readonly day: number };

const crossings = (from: number, to: number, every: number) =>
  Math.floor(to / every) - Math.floor(from / every);

/** Advance the clock; returns the new elapsed count and the reminders the SRD procedures call for. */
export function advanceClock(
  elapsedTurns: number,
  by: number,
  mode: ClockMode,
): { elapsedTurns: number; prompts: ClockPrompt[] } {
  const from = Math.max(0, Math.trunc(elapsedTurns));
  const step = Math.max(0, Math.min(MAX_ADVANCE_TURNS, Math.trunc(by)));
  const to = from + step;
  const prompts: ClockPrompt[] = [];
  if (mode === 'site') {
    const checks = crossings(from, to, 3);
    if (checks > 0) prompts.push({ type: 'encounter-check', reason: 'site', count: checks });
    const light = crossings(from, to, 6);
    if (light > 0) prompts.push({ type: 'light-usage', count: light });
  } else {
    // Starts of the Morning (watch 0) and Evening (watch 2) Watches crossed by this advance.
    let morning = 0;
    let evening = 0;
    for (let w = Math.floor(from / TURNS_PER_WATCH) + 1; w <= Math.floor(to / TURNS_PER_WATCH); w++) {
      const index = w % WATCHES_PER_DAY;
      if (index === 0) morning++;
      if (index === 2) evening++;
    }
    if (morning > 0) prompts.push({ type: 'encounter-check', reason: 'morning', count: morning });
    if (evening > 0) prompts.push({ type: 'encounter-check', reason: 'evening', count: evening });
  }
  const newDays = crossings(from, to, TURNS_PER_DAY);
  if (newDays > 0) prompts.push({ type: 'new-day', day: readClock(to).day });
  return { elapsedTurns: to, prompts };
}

export type EncounterCheck = {
  readonly roll: number;
  readonly result: 'encounter' | 'omen' | 'none';
  /** Wilderness only: d12 hour the encounter happens in. */
  readonly hour: number | null;
};

/** CLOCK-5 (+ CLOCK-4 hour). */
export function rollEncounterCheck(rng: Rng, mode: ClockMode): EncounterCheck {
  const roll = rng.int(1, 6);
  const result = roll === 1 ? 'encounter' : roll === 2 ? 'omen' : 'none';
  return { roll, result, hour: result === 'encounter' && mode === 'wilderness' ? rng.int(1, 12) : null };
}

/** CLOCK-6 */
export function rollWeather(rng: Rng, season: Season): TableRoll<Weather> {
  return rollOnTable(WEATHER[season], rng);
}

/** SRD "Reactions": 2d6 for a creature's disposition. */
export function rollReaction(rng: Rng): TableRoll<Reaction> {
  return rollOnTable(REACTIONS, rng);
}
