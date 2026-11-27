import { deriveSeed, seededRng, type Rng } from '../dice/rng';
import { lookup, rollDie, rollOnTable } from '../tables/engine';
import {
  HEX_TYPES,
  LANDMARKS,
  LANDMARK_DETAIL_GROUPS,
  LANDMARK_DETAIL_SETTLEMENT,
  type Terrain,
} from '../srd/hexcrawl';
import {
  GOVERNANCE,
  INDUSTRIES,
  INHABITANTS,
  NOTABLE_FEATURES,
  SETTLEMENT_EVENTS,
  SETTLEMENT_NAME_SEEDS,
  SETTLEMENT_SIZE,
  TAVERNS,
  type SettlementSize,
} from '../srd/settlements';
import { hexKey, rectangle, type Axial } from './coords';

/**
 * SRD "Hex contents" and "Mouse settlements" (rule ids HEX-1 … HEX-4, SET-1 … SET-6):
 * HEX-1 hex type d6 (1–2 countryside, 3–4 forest, 5 river, 6 human town)
 * HEX-2 landmark d20 on the hex type's column
 * HEX-3 landmark detail: d6 group; 1 = "Mouse settlement…", otherwise d8 within the group
 * HEX-4 a 5×5 hexcrawl with a friendly settlement in the centre
 * SET-1 size: 2d6, use the lowest
 * SET-2 governance: d6 + size value, banded table
 * SET-3 inhabitants, notable feature, industry, event: d20 each; cities have two features; towns and cities two industries
 * SET-4 name: d12 start + d12 end (each from column A or B)
 * SET-5 hamlets and larger have a tavern or inn
 *
 * App conventions: the A/B column for names and taverns is picked with a coin flip; the tavern's
 * name parts and specialty use three separate d12 rolls.
 */

export type HexContent = {
  readonly terrain: Terrain;
  readonly landmark: string;
  readonly detail: string;
  readonly settlement: GeneratedSettlement | null;
};

export type GeneratedSettlement = {
  readonly name: string;
  readonly size: SettlementSize;
  readonly sizeLabel: string;
  readonly governance: string;
  readonly inhabitants: string;
  readonly features: readonly string[];
  readonly industries: readonly string[];
  readonly event: string;
  readonly tavern: { readonly name: string; readonly specialty: string } | null;
};

const SIZE_ORDER: Record<SettlementSize, number> = {
  farm: 1,
  crossroads: 2,
  hamlet: 3,
  village: 4,
  town: 5,
  city: 6,
};

export function rollTerrain(rng: Rng): Terrain {
  return rollOnTable(HEX_TYPES, rng).value;
}

export function rollLandmark(rng: Rng, terrain: Terrain): string {
  return rollOnTable(LANDMARKS[terrain], rng).value.name;
}

/** HEX-3. Returns the detail text and whether it calls for a settlement. */
export function rollLandmarkDetail(rng: Rng): { text: string; settlement: boolean } {
  const group = rng.int(1, 6);
  if (group === 1) return { text: LANDMARK_DETAIL_SETTLEMENT.text, settlement: true };
  const table = LANDMARK_DETAIL_GROUPS[group as 2 | 3 | 4 | 5 | 6];
  return { text: rollOnTable(table, rng).value.text, settlement: false };
}

function coin<T>(rng: Rng, a: T, b: T): T {
  return rng.int(0, 1) === 0 ? a : b;
}

/** SET-5: a tavern or inn, from three d12 rolls (name start, name end, specialty). */
export function rollTavern(rng: Rng): { name: string; specialty: string } {
  const a = lookup(TAVERNS, rollDie(rng, 'd12'));
  const b = lookup(TAVERNS, rollDie(rng, 'd12'));
  const meal = lookup(TAVERNS, rollDie(rng, 'd12'));
  return { name: `The ${a.nameA} ${b.nameB}`, specialty: meal.specialty };
}

export function generateSettlement(rng: Rng, minimumSize?: SettlementSize): GeneratedSettlement {
  let sizeRoll = Math.min(rng.int(1, 6), rng.int(1, 6));
  if (minimumSize) sizeRoll = Math.max(sizeRoll, SIZE_ORDER[minimumSize]);
  const size = lookup(SETTLEMENT_SIZE, sizeRoll);
  const governance = lookup(GOVERNANCE, rng.int(1, 6) + size.value);
  const featureCount = size.key === 'city' ? 2 : 1;
  const industryCount = size.key === 'town' || size.key === 'city' ? 2 : 1;
  const distinct = (table: typeof NOTABLE_FEATURES, n: number) => {
    const out: string[] = [];
    while (out.length < n) {
      const v = rollOnTable(table, rng).value;
      if (!out.includes(v)) out.push(v);
    }
    return out;
  };
  const start = lookup(SETTLEMENT_NAME_SEEDS, rollDie(rng, 'd12'));
  const end = lookup(SETTLEMENT_NAME_SEEDS, rollDie(rng, 'd12'));
  const name = coin(rng, start.startA, start.startB) + coin(rng, end.endA, end.endB);
  const tavern = size.value >= SIZE_ORDER.hamlet ? rollTavern(rng) : null;
  return {
    name,
    size: size.key,
    sizeLabel: size.label,
    governance,
    inhabitants: rollOnTable(INHABITANTS, rng).value,
    features: distinct(NOTABLE_FEATURES, featureCount),
    industries: distinct(INDUSTRIES, industryCount),
    event: rollOnTable(SETTLEMENT_EVENTS, rng).value,
    tavern,
  };
}

export function generateHexContent(rng: Rng): HexContent {
  const terrain = rollTerrain(rng);
  const landmark = rollLandmark(rng, terrain);
  const detail = rollLandmarkDetail(rng);
  return {
    terrain,
    landmark,
    detail: detail.text,
    settlement: detail.settlement ? generateSettlement(rng) : null,
  };
}

export type GeneratedHex = Axial & HexContent;

/**
 * HEX-4: generate a hexcrawl from a seed. Deterministic: the same seed gives the same map, and each hex uses
 * its own derived seed so regenerating one hex never reshuffles the others. The centre hex holds a friendly
 * settlement (at least a hamlet, so it has an inn — app convention).
 */
export function generateHexcrawl(seed: string, cols = 5, rows = 5): GeneratedHex[] {
  return rectangle(cols, rows).map((h) => {
    const rng = seededRng(deriveSeed(seed, hexKey(h)));
    if (h.q === 0 && h.r === 0) {
      const terrain = rollTerrain(rng);
      return {
        ...h,
        terrain,
        landmark: rollLandmark(rng, terrain),
        detail: LANDMARK_DETAIL_SETTLEMENT.text,
        settlement: generateSettlement(rng, 'hamlet'),
      };
    }
    return { ...h, ...generateHexContent(rng) };
  });
}
