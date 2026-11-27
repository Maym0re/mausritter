import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  axialToPixel,
  frontier,
  generateHexContent,
  generateHexcrawl,
  generateSettlement,
  hexDistance,
  hexKey,
  hexagon,
  neighbours,
  parseHexKey,
  pixelToAxial,
  rectangle,
  rollLandmarkDetail,
  scriptedRng,
  seededRng,
  srd,
} from '../src';

const axial = fc.record({ q: fc.integer({ min: -50, max: 50 }), r: fc.integer({ min: -50, max: 50 }) });

describe('hex coordinates', () => {
  it('pixel round-trips and distance properties hold', () => {
    fc.assert(
      fc.property(axial, axial, (a, b) => {
        const p = axialToPixel(a, 40);
        expect(pixelToAxial(p.x, p.y, 40)).toEqual(a);
        expect(hexDistance(a, b)).toBe(hexDistance(b, a));
        expect(neighbours(a).every((n) => hexDistance(a, n) === 1)).toBe(true);
        expect(parseHexKey(hexKey(a))).toEqual(a);
      }),
    );
  });

  it('shapes: hexagon radius 2 has 19 hexes, 5×5 rectangle has 25 unique hexes centred on the origin', () => {
    expect(hexagon(2)).toHaveLength(19);
    const rect = rectangle(5, 5);
    expect(new Set(rect.map(hexKey)).size).toBe(25);
    expect(rect).toContainEqual({ q: 0, r: 0 });
  });

  it('frontier lists unoccupied neighbours only', () => {
    const f = frontier([{ q: 0, r: 0 }]);
    expect(f).toHaveLength(6);
    expect(frontier(hexagon(1))).toHaveLength(12);
  });
});

describe('hex contents (SRD)', () => {
  it('HEX-3: group 1 is a mouse settlement; other groups roll d8', () => {
    expect(rollLandmarkDetail(scriptedRng([1]))).toEqual({ text: 'Mouse settlement...', settlement: true });
    expect(rollLandmarkDetail(scriptedRng([3, 4])).text).toBe(
      "Crow coven's spire (What spells do they caw?)",
    );
  });

  it('HEX-1/2: landmark comes from the terrain column (river and human town included)', () => {
    // terrain d6=5 (river), landmark d20=20, detail group 2 + d8 1
    const hex = generateHexContent(scriptedRng([5, 20, 2, 1]));
    expect(hex).toMatchObject({ terrain: 'river', landmark: 'Wooden bridge', settlement: null });
    expect(generateHexContent(scriptedRng([6, 1, 2, 1])).landmark).toBe('Abandoned car');
  });

  it('every generated landmark belongs to its terrain (property-based)', () => {
    fc.assert(
      fc.property(fc.string(), (seed) => {
        const hex = generateHexContent(seededRng(seed));
        expect(srd.LANDMARKS[hex.terrain].entries.map((e) => e.value.name)).toContain(hex.landmark);
      }),
      { numRuns: 300 },
    );
  });
});

describe('settlements (SRD)', () => {
  it('SET-1/2/3: size keeps the lowest of 2d6; governance banded by d6+size; cities get two features and industries', () => {
    // size 6,6 → city; governance d6 6 → 12; name d12 1, d12 1, coins A/A; tavern d12 ×3; inhabitants; 2 features; 2 industries; event
    const rng = scriptedRng([6, 6, 6, 1, 1, 0, 0, 1, 1, 1, 1, 1, 2, 1, 2, 1]);
    const s = generateSettlement(rng);
    expect(s).toMatchObject({ size: 'city', governance: 'Seat of baronial power', name: 'Oaksthorpe' });
    expect(s.features).toHaveLength(2);
    expect(s.industries).toHaveLength(2);
    expect(s.tavern).toEqual({ name: 'The White Beetle', specialty: 'Spiced baked carrot' });
  });

  it('small settlements have no tavern; minimum size is respected', () => {
    fc.assert(
      fc.property(fc.string(), (seed) => {
        const s = generateSettlement(seededRng(seed));
        expect(s.tavern === null).toBe(s.size === 'farm' || s.size === 'crossroads');
        expect(['hamlet', 'village', 'town', 'city']).toContain(
          generateSettlement(seededRng(seed), 'hamlet').size,
        );
      }),
      { numRuns: 200 },
    );
  });
});

describe('hexcrawl', () => {
  it('HEX-4: 25 hexes, deterministic per seed, settlement in the centre', () => {
    const a = generateHexcrawl('poppy');
    expect(a).toHaveLength(25);
    expect(generateHexcrawl('poppy')).toEqual(a);
    expect(generateHexcrawl('other')).not.toEqual(a);
    const centre = a.find((h) => h.q === 0 && h.r === 0)!;
    expect(centre.settlement).not.toBeNull();
    expect(centre.settlement!.tavern).not.toBeNull();
  });
});
