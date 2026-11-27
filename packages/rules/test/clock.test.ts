import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  MAX_ADVANCE_TURNS,
  TURNS_PER_DAY,
  TURNS_PER_WATCH,
  advanceClock,
  readClock,
  rollEncounterCheck,
  rollReaction,
  rollWeather,
  scriptedRng,
} from '../src';

describe('clock', () => {
  it('CLOCK-1: 36 Turns per Watch, 4 Watches per day', () => {
    expect(readClock(0)).toEqual({ elapsedTurns: 0, day: 1, watch: 0, watchName: 'Morning', turnInWatch: 1 });
    expect(readClock(35)).toMatchObject({ watch: 0, turnInWatch: 36 });
    expect(readClock(36)).toMatchObject({ watch: 1, watchName: 'Afternoon', turnInWatch: 1 });
    expect(readClock(TURNS_PER_DAY)).toMatchObject({ day: 2, watch: 0 });
  });

  it('CLOCK-2/3: in a site, encounter checks every 3 Turns and light usage every 6', () => {
    expect(advanceClock(0, 2, 'site').prompts).toEqual([]);
    expect(advanceClock(2, 1, 'site').prompts).toEqual([
      { type: 'encounter-check', reason: 'site', count: 1 },
    ]);
    expect(advanceClock(5, 1, 'site').prompts).toEqual([
      { type: 'encounter-check', reason: 'site', count: 1 },
      { type: 'light-usage', count: 1 },
    ]);
    expect(advanceClock(0, 12, 'site').prompts).toContainEqual({ type: 'light-usage', count: 2 });
  });

  it('CLOCK-4: in the wilderness, checks at the start of Morning and Evening Watches', () => {
    expect(advanceClock(0, TURNS_PER_WATCH, 'wilderness').prompts).toEqual([]); // → Afternoon
    expect(advanceClock(TURNS_PER_WATCH, TURNS_PER_WATCH, 'wilderness').prompts).toEqual([
      { type: 'encounter-check', reason: 'evening', count: 1 },
    ]);
    expect(advanceClock(3 * TURNS_PER_WATCH, TURNS_PER_WATCH, 'wilderness').prompts).toEqual([
      { type: 'encounter-check', reason: 'morning', count: 1 },
      { type: 'new-day', day: 2 },
    ]);
  });

  it('advances compose and stay within bounds (property-based)', () => {
    fc.assert(
      fc.property(fc.nat(10_000), fc.nat(500), fc.nat(500), (start, a, b) => {
        const one = advanceClock(advanceClock(start, a, 'site').elapsedTurns, b, 'site').elapsedTurns;
        expect(one).toBe(advanceClock(start, a + b, 'site').elapsedTurns);
        const r = readClock(one);
        expect(r.turnInWatch).toBeGreaterThanOrEqual(1);
        expect(r.turnInWatch).toBeLessThanOrEqual(36);
      }),
    );
    expect(advanceClock(0, 10 ** 9, 'site').elapsedTurns).toBe(MAX_ADVANCE_TURNS);
    expect(advanceClock(10, -5, 'site').elapsedTurns).toBe(10);
  });
});

describe('table rolls', () => {
  it('CLOCK-5: d6 1 encounter, 2 omen; wilderness encounters get a d12 hour', () => {
    expect(rollEncounterCheck(scriptedRng([1, 7]), 'wilderness')).toEqual({
      roll: 1,
      result: 'encounter',
      hour: 7,
    });
    expect(rollEncounterCheck(scriptedRng([1]), 'site')).toEqual({
      roll: 1,
      result: 'encounter',
      hour: null,
    });
    expect(rollEncounterCheck(scriptedRng([2]), 'site').result).toBe('omen');
    expect(rollEncounterCheck(scriptedRng([6]), 'site').result).toBe('none');
  });

  it('CLOCK-6: weather is 2d6 on the season table', () => {
    expect(rollWeather(scriptedRng([1, 1]), 'winter')).toMatchObject({
      roll: 2,
      value: { text: 'Snow storm', poor: true },
    });
    expect(rollWeather(scriptedRng([6, 6]), 'summer').value.text).toBe('Beautifully warm');
  });

  it('reaction is 2d6', () => {
    expect(rollReaction(scriptedRng([6, 6])).value.label).toBe('Helpful');
  });
});
