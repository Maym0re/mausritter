import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  castSpell,
  rechargeSpell,
  resolveMiscast,
  rollSpellLoot,
  scriptedRng,
  seededRng,
  spellEffect,
  spellItem,
  validateInventory,
  MOUSE_LAYOUT,
  type ItemEntry,
  type MouseState,
} from '../src';
import { SPELLS, SPELLS_BY_KEY } from '../src/srd';

const counter = () => {
  let n = 0;
  return () => `id-${++n}`;
};

function mouse(spellSlots: ItemEntry['slots'] = ['mainPaw'], usage = 0, wil = 9): MouseState {
  const heal = { ...spellItem(SPELLS_BY_KEY.get('heal')!, 'spell-1'), slots: spellSlots, usage };
  return {
    attributes: { str: { current: 8, max: 8 }, dex: { current: 9, max: 9 }, wil: { current: wil, max: 9 } },
    hp: { current: 4, max: 4 },
    pips: 0,
    xp: 0,
    level: 1,
    status: 'active',
    inventory: { schemaVersion: 1, entries: [heal] },
  };
}

const conditions = (s: MouseState) => s.inventory.entries.filter((e) => e.kind === 'condition');

describe('casting (MAGIC-1…4)', () => {
  it('MAGIC-1: the tablet must be in a paw', () => {
    const r = castSpell(mouse(['pack1']), { entryId: 'spell-1', power: 1 }, scriptedRng([3]), counter());
    expect(r).toEqual({ ok: false, error: { code: 'NOT_IN_PAW' } });
    expect(
      castSpell(mouse(['offPaw']), { entryId: 'spell-1', power: 1 }, scriptedRng([3]), counter()).ok,
    ).toBe(true);
  });

  it('MAGIC-2: power is 1…remaining dots; a depleted spell cannot be cast', () => {
    const m = mouse(['mainPaw'], 1);
    expect(castSpell(m, { entryId: 'spell-1', power: 3 }, scriptedRng([]), counter())).toEqual({
      ok: false,
      error: { code: 'POWER_OUT_OF_RANGE', max: 2 },
    });
    expect(castSpell(m, { entryId: 'spell-1', power: 0 }, scriptedRng([]), counter()).ok).toBe(false);
    expect(
      castSpell(mouse(['mainPaw'], 3), { entryId: 'spell-1', power: 1 }, scriptedRng([]), counter()),
    ).toEqual({
      ok: false,
      error: { code: 'SPELL_DEPLETED' },
    });
  });

  it('MAGIC-3/4: each 4–6 marks usage; [DICE] and [SUM] fill the effect', () => {
    const r = castSpell(mouse(), { entryId: 'spell-1', power: 3 }, scriptedRng([2, 4, 5]), counter());
    if (!r.ok) throw new Error(r.error.code);
    expect(r.value).toMatchObject({
      dice: [2, 4, 5],
      sum: 11,
      marked: 2,
      depleted: false,
      sixes: 0,
      needsWilSave: false,
    });
    expect(r.value.effect).toBe('Heal 11 STR damage and remove the Injured Condition from a creature.');
    expect(r.value.state.inventory.entries[0]).toMatchObject({ usage: 2 });
  });

  it('accepts physical dice and validates them', () => {
    const r = castSpell(mouse(), { entryId: 'spell-1', power: 2, dice: [1, 4] }, scriptedRng([]), counter());
    expect(r.ok && r.value.marked).toBe(1);
    expect(
      castSpell(mouse(), { entryId: 'spell-1', power: 2, dice: [7, 1] }, scriptedRng([]), counter()),
    ).toEqual({
      ok: false,
      error: { code: 'BAD_DICE', expected: 2 },
    });
    expect(
      castSpell(mouse(), { entryId: 'spell-1', power: 2, dice: [4] }, scriptedRng([]), counter()).ok,
    ).toBe(false);
  });

  it('rejects non-spells, missing entries and dead casters', () => {
    const m = mouse();
    const withTorch: MouseState = {
      ...m,
      inventory: {
        ...m.inventory,
        entries: [
          ...m.inventory.entries,
          {
            id: 't',
            kind: 'item',
            name: 'Torches',
            category: 'light',
            size: 1,
            usage: 0,
            maxUsage: 3,
            slots: ['offPaw'],
          },
        ],
      },
    };
    expect(castSpell(withTorch, { entryId: 't', power: 1 }, scriptedRng([]), counter())).toEqual({
      ok: false,
      error: { code: 'NOT_A_SPELL' },
    });
    expect(castSpell(m, { entryId: 'nope', power: 1 }, scriptedRng([]), counter())).toEqual({
      ok: false,
      error: { code: 'ENTRY_NOT_FOUND' },
    });
    expect(
      castSpell({ ...m, status: 'dead' }, { entryId: 'spell-1', power: 1 }, scriptedRng([]), counter()),
    ).toEqual({
      ok: false,
      error: { code: 'MOUSE_DEAD' },
    });
  });

  it('a spell without an SRD key has no effect text', () => {
    const m = mouse();
    const custom: MouseState = {
      ...m,
      inventory: {
        ...m.inventory,
        entries: [{ ...m.inventory.entries[0]!, spellKey: undefined, name: 'Homebrew' } as never],
      },
    };
    const r = castSpell(custom, { entryId: 'spell-1', power: 1 }, scriptedRng([2]), counter());
    expect(r.ok && r.value.effect).toBeNull();
  });
});

describe('miscasts (MAGIC-5)', () => {
  it('each 6 deals d6 WIL damage and asks for a WIL save', () => {
    const r = castSpell(mouse(), { entryId: 'spell-1', power: 2 }, scriptedRng([6, 6, 3, 2]), counter());
    if (!r.ok) throw new Error(r.error.code);
    expect(r.value).toMatchObject({
      sixes: 2,
      wilDamageDice: [3, 2],
      wilLost: 5,
      needsWilSave: true,
      drained: false,
      marked: 2,
    });
    expect(r.value.state.attributes.wil.current).toBe(4);
    expect(conditions(r.value.state)).toHaveLength(0);
  });

  it('a failed WIL save adds Drained; a passed one does not', () => {
    const m = mouse();
    expect(conditions(resolveMiscast(m, true, counter()))).toHaveLength(0);
    const drained = resolveMiscast(m, false, counter());
    expect(conditions(drained)).toMatchObject([{ kind: 'condition', conditionKey: 'drained' }]);
    expect(validateInventory(drained.inventory, { layout: MOUSE_LAYOUT, level: 1 })).toEqual([]);
  });

  it('WIL reduced to 0 makes the save impossible, so Drained is applied directly', () => {
    const r = castSpell(
      mouse(['mainPaw'], 0, 3),
      { entryId: 'spell-1', power: 1 },
      scriptedRng([6, 5]),
      counter(),
    );
    if (!r.ok) throw new Error(r.error.code);
    expect(r.value).toMatchObject({ wilLost: 3, needsWilSave: false, drained: true });
    expect(r.value.state.attributes.wil.current).toBe(0);
    expect(conditions(r.value.state)).toHaveLength(1);
  });

  it('property: usage never exceeds the maximum and WIL never goes below 0', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer(),
        (used, wil, seed) => {
          const m = mouse(['mainPaw'], used, wil);
          const power = 3 - used;
          const r = castSpell(m, { entryId: 'spell-1', power }, seededRng(String(seed)), counter());
          if (!r.ok) return false;
          const spell = r.value.state.inventory.entries[0]!;
          return (
            spell.kind === 'item' &&
            spell.usage <= spell.maxUsage &&
            r.value.state.attributes.wil.current >= 0
          );
        },
      ),
    );
  });
});

describe('recharge and loot (MAGIC-6, MAGIC-7)', () => {
  it('recharging clears all usage dots', () => {
    const r = rechargeSpell(mouse(['pack1'], 3), 'spell-1');
    expect(r.ok && r.value.inventory.entries[0]).toMatchObject({ usage: 0 });
    expect(rechargeSpell(mouse(), 'nope').ok).toBe(false);
  });

  it('loot rolls 2d8 on the SRD list and becomes a one-slot tablet with three dots', () => {
    const { roll, spell } = rollSpellLoot(scriptedRng([1, 1]));
    expect(roll).toBe(2);
    expect(spell.key).toBe('fireball');
    expect(spellItem(spell, 'x')).toMatchObject({
      category: 'spell',
      size: 1,
      maxUsage: 3,
      usage: 0,
      spellKey: 'fireball',
      name: 'Fireball',
    });
    expect(rollSpellLoot(scriptedRng([8, 8])).spell.key).toBe('catnip');
    expect(SPELLS.entries).toHaveLength(15);
  });

  it('spellEffect substitutes every placeholder', () => {
    expect(spellEffect({ effect: '[DICE] and [DICE], [SUM]' }, 2, 7)).toBe('2 and 2, 7');
  });
});
