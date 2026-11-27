import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  forage,
  hexDistance,
  isAdjacent,
  planRoute,
  poorWeatherSaves,
  rectangle,
  scriptedRng,
  watchesToEnter,
  type TravelHex,
} from '../src';

const grid = (difficult: string[] = []): TravelHex[] =>
  rectangle(5, 5).map((h) => ({ ...h, difficult: difficult.includes(`${h.q},${h.r}`) }));

describe('travel (TRAVEL-1…4)', () => {
  it('one Watch per hex, two for difficult terrain', () => {
    expect(watchesToEnter({ difficult: false })).toBe(1);
    expect(watchesToEnter({ difficult: true })).toBe(2);
  });

  it('plans the cheapest route and goes around difficult terrain when it is cheaper', () => {
    const straight = planRoute(grid(), { q: 0, r: 0 }, { q: 2, r: 0 });
    expect(straight).toMatchObject({ watches: 2 });
    expect(straight!.path.map((h) => `${h.q},${h.r}`)).toEqual(['1,0', '2,0']);

    // (0,0) → (1,1) has two equal routes, via (1,0) or (0,1). Make (1,0) difficult: the planner takes (0,1).
    const detour = planRoute(grid(['1,0']), { q: 0, r: 0 }, { q: 1, r: 1 });
    expect(detour!.watches).toBe(2);
    expect(detour!.path.map((h) => `${h.q},${h.r}`)).toEqual(['0,1', '1,1']);
    // (0,0) → (2,0): through the difficult hex costs 2 + 1, the detour 1 + 1 + 1 — either way 3 Watches.
    expect(planRoute(grid(['1,0']), { q: 0, r: 0 }, { q: 2, r: 0 })).toMatchObject({ watches: 3 });

    // Entering a difficult destination always costs two.
    expect(planRoute(grid(['1,0']), { q: 0, r: 0 }, { q: 1, r: 0 })).toMatchObject({ watches: 2 });
  });

  it('only travels over known hexes; same hex is free; unknown ends are null', () => {
    expect(planRoute(grid(), { q: 0, r: 0 }, { q: 0, r: 0 })).toEqual({ path: [], watches: 0 });
    expect(planRoute(grid(), { q: 0, r: 0 }, { q: 9, r: 9 })).toBeNull();
    const island = [...grid(), { q: 9, r: 9, difficult: false }];
    expect(planRoute(island, { q: 0, r: 0 }, { q: 9, r: 9 })).toBeNull();
  });

  it('property: on open ground a route takes exactly the hex distance, each step adjacent', () => {
    const hexes = grid();
    fc.assert(
      fc.property(fc.constantFrom(...hexes), fc.constantFrom(...hexes), (a, b) => {
        const r = planRoute(hexes, a, b)!;
        const steps = [a, ...r.path];
        return r.watches === hexDistance(a, b) && r.path.every((h, i) => isAdjacent(steps[i]!, h));
      }),
    );
  });

  it('foraging finds d3 rations; poor weather asks one STR save per Watch', () => {
    expect(forage(scriptedRng([3]))).toEqual({ rations: 3 });
    expect(poorWeatherSaves(2, true)).toBe(2);
    expect(poorWeatherSaves(2, false)).toBe(0);
  });
});
