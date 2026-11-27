import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  generateSite,
  rollHoard,
  rollRoomDetail,
  rollTheme,
  rollTreasureFind,
  scriptedRng,
  seededRng,
  stockRoom,
  SiteDocumentSchema,
} from '../src';
import { ROOM_CREATURE, ROOM_TREASURE } from '../src/srd';

describe('theme (SITE-1)', () => {
  it('rolls construction, ruination, inhabitants, goal and secret in that order', () => {
    expect(rollTheme(scriptedRng([11, 2, 8, 7, 6]))).toEqual({
      construction: "Wizard's tower",
      ruination: 'Magical mishap',
      inhabitants: 'Foul-tempered snake',
      goal: 'Strange and powerful spell',
      secret: 'Portal to faerie realm',
    });
  });
});

describe('stocking rooms (SITE-2, SITE-3)', () => {
  it('type, creature and treasure come from three d6, then the type’s detail', () => {
    // Lair (6); creature on 3 (yes for lairs); treasure on 5 (no for lairs); lair detail d6 = 4.
    expect(stockRoom(scriptedRng([6, 3, 5, 4]))).toEqual({
      type: 'lair',
      creature: true,
      treasure: false,
      detail: 'Protecting young',
      hoard: [],
      notes: '',
    });
  });

  it('the yes-results depend on the room type, as in the SRD', () => {
    expect(ROOM_CREATURE.empty).toEqual([1, 2, 3]);
    expect(ROOM_TREASURE.puzzle).toEqual([1, 2, 3, 4, 5]);
    // Empty room (1): creature on 3 → yes; treasure on 2 → no for empty rooms.
    expect(stockRoom(scriptedRng([1, 3, 2, 20]))).toMatchObject({
      type: 'empty',
      creature: true,
      treasure: false,
      detail: 'White quartz altar',
    });
  });

  it('a room with treasure gets a two-roll hoard', () => {
    // Puzzle (5), no creature (6), treasure (1), puzzle detail 4, then two treasure rolls: 18 (d6 × 5) and 12 (d6 × 50).
    const room = stockRoom(scriptedRng([5, 6, 1, 4, 18, 3, 12, 2]));
    expect(room).toMatchObject({
      type: 'puzzle',
      creature: false,
      treasure: true,
      detail: 'Treasure is at the bottom of deep well.',
    });
    expect(room.hoard).toEqual([
      { kind: 'pips', text: 'Loose scattering of 15 pips', pips: 15 },
      { kind: 'pips', text: 'Bag of 100 pips', pips: 100 },
    ]);
  });

  it('every room type has a detail table', () => {
    for (const type of ['empty', 'obstacle', 'trap', 'puzzle', 'lair'] as const)
      expect(rollRoomDetail(seededRng(type), type).length).toBeGreaterThan(3);
  });
});

describe('treasure (SITE-4)', () => {
  it('resolves each kind through its sub-table', () => {
    expect(rollTreasureFind(scriptedRng([2, 1, 1]))).toEqual({
      kind: 'spell',
      text: 'Spell: Fireball',
      spellKey: 'fireball',
    });
    expect(rollTreasureFind(scriptedRng([4, 6]))).toEqual({
      kind: 'valuable',
      text: 'String of pearls (2 slots, 1500p)',
      slots: 2,
      value: 1500,
    });
    expect(rollTreasureFind(scriptedRng([11, 6]))).toEqual({
      kind: 'pips',
      text: 'Box of 600 pips',
      pips: 600,
    });
  });

  it('a magic sword is cursed on a 1 in 6', () => {
    const plain = rollTreasureFind(scriptedRng([1, 7, 4]));
    expect(plain).toMatchObject({
      kind: 'magic-sword',
      text: 'Magic sword: Wolf tooth',
      sword: { curse: null },
    });
    const cursed = rollTreasureFind(scriptedRng([1, 3, 1, 2]));
    expect(cursed).toMatchObject({
      text: 'Magic sword: Rusty nail (cursed)',
      sword: { name: 'Rusty nail', curse: { liftedBy: 'Trading places with a poor farmer for a season' } },
    });
  });

  it('a hoard is two rolls plus one per true question, at most four', () => {
    expect(rollHoard(seededRng('h'), 0)).toHaveLength(2);
    expect(rollHoard(seededRng('h'), 3)).toHaveLength(5);
    expect(rollHoard(seededRng('h'), 9)).toHaveLength(6);
  });
});

describe('whole sites', () => {
  it('are deterministic per seed, valid, and clamp the room count', () => {
    const a = generateSite('owl', 6);
    expect(generateSite('owl', 6)).toEqual(a);
    expect(generateSite('other', 6)).not.toEqual(a);
    expect(a.rooms).toHaveLength(6);
    expect(a.encounters).toEqual(['', '', '', '', '', '']);
    expect(generateSite('x', 99).rooms).toHaveLength(30);
    expect(generateSite('x', 0).rooms).toHaveLength(1);
  });

  it('property: any seed gives a document that passes its schema', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.integer({ min: 1, max: 30 }),
        (seed, rooms) => SiteDocumentSchema.safeParse(generateSite(seed, rooms)).success,
      ),
      { numRuns: 200 },
    );
  });
});
