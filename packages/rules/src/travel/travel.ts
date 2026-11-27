import type { Rng } from '../dice/rng';
import { hexKey, neighbours, type Axial } from '../hex/coords';

/**
 * SRD "Overland travel" (How to play; Running Mausritter) and "Foraging" (rule ids TRAVEL-1 … TRAVEL-4):
 * TRAVEL-1 the party travels one hex (one mile) per Watch; difficult terrain (streams, human roads, large rocks,
 *          hills, etc.) takes two Watches per hex
 * TRAVEL-2 (app) the cheapest route between two known hexes counts Watches with TRAVEL-1
 * TRAVEL-3 foraging: spend a Watch; find d3 uses of rations
 * TRAVEL-4 poor weather: each Watch spent travelling in it, each mouse makes a STR save or gains Exhausted
 *
 * Which hexes are difficult is the GM's call (the SRD gives examples, not a hex type), so hexes carry a flag.
 */

export type TravelHex = Axial & { readonly difficult: boolean };

/** TRAVEL-1: Watches to move into a hex. */
export const watchesToEnter = (hex: Pick<TravelHex, 'difficult'>): 1 | 2 => (hex.difficult ? 2 : 1);

export const isAdjacent = (a: Axial, b: Axial) => neighbours(a).some((n) => n.q === b.q && n.r === b.r);

/** TRAVEL-2: the cheapest route in Watches over known hexes (Dijkstra). Null when unreachable. */
export function planRoute(
  hexes: readonly TravelHex[],
  from: Axial,
  to: Axial,
): { path: TravelHex[]; watches: number } | null {
  const byKey = new Map(hexes.map((h) => [hexKey(h), h] as const));
  const start = hexKey(from);
  const goal = hexKey(to);
  if (!byKey.has(start) || !byKey.has(goal)) return null;
  if (start === goal) return { path: [], watches: 0 };
  const cost = new Map<string, number>([[start, 0]]);
  const prev = new Map<string, string>();
  const open = new Set([start]);
  while (open.size) {
    let current = '';
    let best = Infinity;
    for (const k of open) {
      const c = cost.get(k)!;
      if (c < best) [current, best] = [k, c];
    }
    open.delete(current);
    if (current === goal) break;
    for (const n of neighbours(byKey.get(current)!)) {
      const key = hexKey(n);
      const hex = byKey.get(key);
      if (!hex) continue;
      const next = best + watchesToEnter(hex);
      if (next < (cost.get(key) ?? Infinity)) {
        cost.set(key, next);
        prev.set(key, current);
        open.add(key);
      }
    }
  }
  if (!cost.has(goal)) return null;
  const path: TravelHex[] = [];
  for (let k = goal; k !== start; k = prev.get(k)!) path.unshift(byKey.get(k)!);
  return { path, watches: cost.get(goal)! };
}

/** TRAVEL-3 */
export function forage(rng: Rng): { rations: number } {
  return { rations: rng.int(1, 3) };
}

/** TRAVEL-4: STR saves each mouse must make for this stretch of travel. */
export const poorWeatherSaves = (watches: number, poorWeather: boolean): number =>
  poorWeather ? watches : 0;
