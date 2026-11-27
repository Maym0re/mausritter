import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  giveShare,
  hirelingNames,
  payWages,
  recruitHirelings,
  resolveStrSave,
  rollHireling,
  scriptedRng,
  seededRng,
  validateInventory,
  HIRELING_LAYOUT,
  RECRUIT_COST,
  type MouseState,
} from '../src';
import { HIRELING_TYPES } from '../src/srd';

const employer = (pips = 50, wil = 9): MouseState => ({
  attributes: { str: { current: 8, max: 8 }, dex: { current: 9, max: 9 }, wil: { current: wil, max: wil } },
  hp: { current: 4, max: 4 },
  pips,
  xp: 0,
  level: 1,
  status: 'active',
  inventory: { schemaVersion: 1, entries: [] },
});

describe('recruiting (HIRE-1)', () => {
  it('paying 20p always finds some; the Number die says how many', () => {
    const r = recruitHirelings(
      employer(),
      { typeKey: 'torchbearer', method: 'pay', want: 2 },
      scriptedRng([4]),
    );
    expect(r.ok && r.value).toMatchObject({
      paid: RECRUIT_COST,
      success: true,
      available: 4,
      hired: 2,
      saveRoll: null,
    });
    expect(r.ok && r.value.employer.pips).toBe(30);
  });

  it('paying needs 20p', () => {
    expect(
      recruitHirelings(employer(19), { typeKey: 'torchbearer', method: 'pay', want: 1 }, scriptedRng([])),
    ).toEqual({
      ok: false,
      error: { code: 'NOT_ENOUGH_PIPS', needed: 20, have: 19 },
    });
  });

  it('a WIL save instead: success rolls availability, failure finds no one and costs nothing', () => {
    const pass = recruitHirelings(
      employer(),
      { typeKey: 'knight', method: 'save', want: 6 },
      scriptedRng([9, 3]),
    );
    expect(pass.ok && pass.value).toMatchObject({
      saveRoll: 9,
      success: true,
      available: 3,
      hired: 3,
      paid: 0,
    });
    const fail = recruitHirelings(
      employer(),
      { typeKey: 'knight', method: 'save', want: 1 },
      scriptedRng([10]),
    );
    expect(fail.ok && fail.value).toMatchObject({ saveRoll: 10, success: false, available: null, hired: 0 });
    expect(fail.ok && fail.value.employer.pips).toBe(50);
  });

  it('accepts a physical save result', () => {
    const r = recruitHirelings(
      employer(),
      { typeKey: 'scholar', method: 'save', want: 1, physicalSave: true },
      scriptedRng([2]),
    );
    expect(r.ok && r.value).toMatchObject({ saveRoll: null, success: true, available: 2, hired: 1 });
  });

  it('rejects unknown types and dead employers', () => {
    expect(
      recruitHirelings(employer(), { typeKey: 'wizard', method: 'pay', want: 1 }, scriptedRng([])).ok,
    ).toBe(false);
    expect(
      recruitHirelings(
        { ...employer(), status: 'dead' },
        { typeKey: 'labourer', method: 'pay', want: 1 },
        scriptedRng([]),
      ),
    ).toEqual({ ok: false, error: { code: 'MOUSE_DEAD' } });
  });

  it('property: hired never exceeds availability, the request, or the die size', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...HIRELING_TYPES),
        fc.integer({ min: 1, max: 6 }),
        fc.integer(),
        (type, want, seed) => {
          const r = recruitHirelings(
            employer(),
            { typeKey: type.key, method: 'pay', want },
            seededRng(String(seed)),
          );
          if (!r.ok) return false;
          const sides = Number(type.number.slice(1));
          return (
            r.value.hired <= want &&
            r.value.hired <= (r.value.available ?? 0) &&
            (r.value.available ?? 0) <= sides
          );
        },
      ),
    );
  });
});

describe('hireling sheets (HIRE-2, HIRE-3)', () => {
  it('rolls d6 HP and 2d6 for each attribute, in the SRD order, with an empty inventory', () => {
    const h = rollHireling(scriptedRng([3, 4, 5, 6, 1, 1, 2]));
    expect(h.hp).toEqual({ current: 3, max: 3 });
    expect(h.attributes).toEqual({
      str: { current: 9, max: 9 },
      dex: { current: 7, max: 7 },
      wil: { current: 3, max: 3 },
    });
    expect(h.inventory.entries).toEqual([]);
  });

  it('conditions land in the hireling layout, never in mouse-only slots', () => {
    const injured = resolveStrSave(
      {
        ...rollHireling(seededRng('h')),
        inventory: {
          schemaVersion: 1,
          entries: [
            {
              id: 'a',
              kind: 'item',
              name: 'Pack',
              category: 'gear',
              size: 1,
              usage: 0,
              maxUsage: 3,
              slots: ['pack1'],
            },
            {
              id: 'b',
              kind: 'item',
              name: 'Pack',
              category: 'gear',
              size: 1,
              usage: 0,
              maxUsage: 3,
              slots: ['pack2'],
            },
          ],
        },
      },
      false,
      () => 'c',
      1,
      HIRELING_LAYOUT,
    );
    expect(validateInventory(injured.inventory, { layout: HIRELING_LAYOUT, level: 1 })).toEqual([]);
    expect(injured.inventory.entries.find((e) => e.id === 'c')!.slots).not.toContain('pack3');
  });

  it('names a batch', () => {
    expect(hirelingNames({ name: 'Torchbearer' }, 1)).toEqual(['Torchbearer']);
    expect(hirelingNames({ name: 'Torchbearer' }, 2)).toEqual(['Torchbearer 1', 'Torchbearer 2']);
  });
});

describe('wages and shares (HIRE-4, HIRE-6)', () => {
  it('pays wages per day from the employer', () => {
    expect(payWages(employer(30), 10, 3)).toEqual({ ok: true, value: { employer: employer(0), paid: 30 } });
    expect(payWages(employer(29), 10, 3).ok).toBe(false);
  });

  it('a share gives 1 XP per pip above the daily wage', () => {
    const r = giveShare(employer(100), rollHireling(seededRng('x')), 10, 60);
    expect(r.ok && r.value.xp).toBe(50);
    expect(r.ok && r.value.hireling).toMatchObject({ pips: 60, xp: 50 });
    expect(r.ok && r.value.employer.pips).toBe(40);
    const small = giveShare(employer(100), rollHireling(seededRng('y')), 10, 5);
    expect(small.ok && small.value.xp).toBe(0);
    expect(giveShare(employer(5), rollHireling(seededRng('z')), 1, 6).ok).toBe(false);
  });
});
