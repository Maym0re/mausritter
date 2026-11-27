import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  generateNpcMouse,
  rollAdventureSeed,
  rollMagicSword,
  rollMorale,
  rollTavern,
  scriptedRng,
  seededRng,
} from '../src';

describe('non-player mice (GEN-1)', () => {
  it('rolls position with payment, birthsign, then four d20 details', () => {
    // Guildmouse (5) pays d4 × 100 (rolled 3); Storm (4); appearance 13, quirk 5, wants 11, relationship 10.
    expect(generateNpcMouse(scriptedRng([5, 3, 4, 13, 5, 11, 10]))).toEqual({
      socialPosition: 'Guildmouse',
      payment: 300,
      paymentRoll: 'd4 × 100p (rolled 3)',
      birthsign: 'Storm',
      disposition: 'Generous / Wrathful',
      appearance: 'Missing an ear',
      quirk: 'Cursed by a wizard',
      wants: 'To protect',
      relationship: 'Drinking buddies',
    });
    expect(generateNpcMouse(scriptedRng([1, 4, 1, 1, 1, 1, 1]))).toMatchObject({
      payment: 4,
      paymentRoll: 'd6p (rolled 4)',
    });
  });

  it('property: payment always fits the position’s die and multiplier', () => {
    const ranges: Record<string, [number, number]> = {
      Poor: [1, 6],
      Common: [10, 60],
      Burghermouse: [50, 300],
      Guildmouse: [100, 400],
      Noblemouse: [1000, 4000],
    };
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        const npc = generateNpcMouse(seededRng(String(seed)));
        const [lo, hi] = ranges[npc.socialPosition]!;
        return npc.payment >= lo && npc.payment <= hi;
      }),
    );
  });
});

describe('adventure seeds (GEN-2)', () => {
  it('reads one row across, or mixes three rolls', () => {
    expect(rollAdventureSeed(scriptedRng([5, 3]), 'across')).toEqual({
      creature: 'Owl sorcerer',
      problem: 'Want to retrieve a rare spell',
      complication: 'It is deep in a cave',
      rolls: [53],
    });
    const mixed = rollAdventureSeed(scriptedRng([1, 1, 6, 6, 2, 6]), 'mixed');
    expect(mixed).toEqual({
      creature: 'Fishermouse',
      problem: 'Cannot get home',
      complication: "It's very urgent",
      rolls: [11, 66, 26],
    });
  });
});

describe('morale (GEN-3), swords and taverns', () => {
  it('a creature holds on a successful WIL save and flees on a failure', () => {
    expect(rollMorale(scriptedRng([7]), 7).holds).toBe(true);
    expect(rollMorale(scriptedRng([8]), 7).holds).toBe(false);
    expect(rollMorale(scriptedRng([15, 3]), 7, 'advantage')).toMatchObject({
      holds: true,
      save: { used: 3 },
    });
  });

  it('magic swords and taverns roll on their SRD tables', () => {
    expect(rollMagicSword(scriptedRng([10, 2]))).toEqual({
      name: 'Congealed shadow',
      power: 'While wielded: You are invisible when standing perfectly still',
      curse: null,
    });
    expect(rollTavern(seededRng('inn')).name).toMatch(/^The \S+ \S+/);
  });
});
