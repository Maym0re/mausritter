import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  MOUSE_LAYOUT,
  STARTING_WEAPON_KEYS,
  applyDamage,
  bonusRuleFor,
  encumbrance,
  finalizeMouse,
  fullRest,
  longRest,
  parseBackgroundItem,
  resolveStrSave,
  rollAttribute,
  rollMouseDraft,
  scoreEffects,
  scriptedRng,
  seededRng,
  shortRest,
  srd,
  validateInventory,
  wornArmour,
  type MouseState,
} from '../src';

const counter = () => {
  let n = 0;
  return () => `e${++n}`;
};

describe('background items', () => {
  it('every SRD background item parses to an inventory item or a hireling', () => {
    const texts = srd.BACKGROUNDS.flatMap((b) => [b.itemA, b.itemB]);
    expect(texts).toHaveLength(72);
    const parsed = texts.map((t) => parseBackgroundItem(t, 'x'));
    expect(
      parsed.filter((p) => p.kind === 'hireling').map((p) => (p.kind === 'hireling' ? p.name : '')),
    ).toEqual(['Loyal beetle', 'Drunken torchbearer', 'Pack rat']);
  });

  it.each([
    ['Dagger (Light, d6)', { name: 'Dagger', category: 'weapon', damage: 'd6', size: 1 }],
    ['Hammer (Medium, d6/d8)', { name: 'Hammer', damage: 'd6/d8', size: 1 }],
    ['Trashhook (Heavy, d10)', { name: 'Trashhook', damage: 'd10', size: 2 }],
    ['Shield & jerkin (Light armour)', { name: 'Shield & jerkin', category: 'armour', armour: 1, size: 2 }],
    ['Lead coat (Heavy armour)', { name: 'Lead coat', catalogKey: 'armour.heavy', size: 2 }],
    ['Spell: Magic missile', { name: 'Magic missile', category: 'spell', spellKey: 'magic-missile' }],
    ['Dried mushroom (as rations)', { name: 'Dried mushroom', category: 'ration' }],
    ['Electric lantern', { category: 'light', maxUsage: 6 }],
    ['Cookpots', { name: 'Cookpots', category: 'gear', size: 1 }],
  ])('%s', (text, expected) => {
    const p = parseBackgroundItem(text, 'x');
    expect(p.kind).toBe('item');
    if (p.kind === 'item') expect(p.entry).toMatchObject(expected);
  });
});

describe('making a mouse', () => {
  it('MOUSE-1: 3d6 keep the two highest', () => {
    expect(rollAttribute(scriptedRng([2, 6, 5]))).toEqual({ dice: [2, 6, 5], value: 11 });
  });

  it('MOUSE-5: bonus rule thresholds', () => {
    expect([12, 10, 9, 8, 7, 2].map(bonusRuleFor)).toEqual([
      'none',
      'none',
      'choose-one',
      'choose-one',
      'both',
      'both',
    ]);
  });

  it('MOUSE-1…6: rolls in SRD order and cross-references the background', () => {
    // STR 6,6,1 → 12; DEX 3,3,3 → 6; WIL 4,4,4 → 8; HP 2; pips 4 → Fishermouse; birthsign, coat ×2, detail d66
    const draft = rollMouseDraft(scriptedRng([6, 6, 1, 3, 3, 3, 4, 4, 4, 2, 4, 5, 2, 3, 1, 1]));
    expect(draft.attributes.str.value).toBe(12);
    expect(draft.background.name).toBe('Fishermouse');
    expect(draft.bonus).toBeNull();
    expect(draft.birthsign.value.sign).toBe('Moon');
    expect(draft.coat.color.value).toBe('Black');
    expect(draft.coat.pattern.value).toBe('Patchy');
    expect(draft.physicalDetail.value).toBe('Scarred body');
  });

  it('MOUSE-5: a weak mouse rolls a second background and takes both items when highest ≤ 7', () => {
    // all attributes 7 (4+3); HP 1, pips 1 (Test subject); bonus background 6/6 (Pauper noblemouse)
    const draft = rollMouseDraft(scriptedRng([4, 3, 1, 4, 3, 1, 4, 3, 1, 1, 1, 6, 6, 1, 1, 1, 1, 1]));
    expect(draft.bonus).toMatchObject({ takeBoth: true, background: { name: 'Pauper noblemouse' } });
    const mouse = finalizeMouse(
      draft,
      { name: 'Pip', weapon: 'weapon.light', weaponName: 'Needle' },
      counter(),
    );
    const names = mouse.state.inventory.entries.map((e) => (e.kind === 'item' ? e.name : e.conditionKey));
    expect(names).toEqual(
      expect.arrayContaining([
        'Needle',
        'Torches',
        'Rations',
        'Magic missile',
        'Lead coat',
        'Felt hat',
        'Perfume',
      ]),
    );
  });

  it('MOUSE-2: swapping two attributes; MOUSE-4: weapon of choice placed in paw, armour worn', () => {
    const draft = rollMouseDraft(scriptedRng([6, 6, 1, 3, 3, 3, 4, 4, 4, 1, 2, 1, 1, 1, 1, 1]));
    const mouse = finalizeMouse(
      draft,
      { name: '  Bramble ', swap: ['str', 'dex'], weapon: 'weapon.medium', weaponName: 'Sword' },
      counter(),
    );
    expect(mouse.name).toBe('Bramble');
    expect(mouse.state.attributes.str).toEqual({ current: 6, max: 6 });
    expect(mouse.state.attributes.dex).toEqual({ current: 12, max: 12 });
    const sword = mouse.state.inventory.entries.find((e) => e.kind === 'item' && e.name === 'Sword');
    const armour = mouse.state.inventory.entries.find((e) => e.kind === 'item' && e.category === 'armour');
    expect(sword?.slots).toEqual(['mainPaw']); // Kitchen forager: Shield & jerkin + Cookpots
    expect(armour?.slots).toEqual(['offPaw', 'body1']);
  });

  it('hireling backgrounds become hirelings, not inventory items', () => {
    const draft = rollMouseDraft(scriptedRng([6, 6, 1, 6, 6, 1, 6, 6, 1, 2, 2, 1, 1, 1, 1, 1]));
    expect(draft.background.name).toBe('Beetleherd');
    const mouse = finalizeMouse(draft, { name: 'B', weapon: 'weapon.light' }, counter());
    expect(mouse.hirelings).toEqual(['Loyal beetle']);
  });

  it('every possible starting mouse has a structurally valid inventory (property-based)', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.constantFrom(...STARTING_WEAPON_KEYS),
        fc.constantFrom('A' as const, 'B' as const),
        (seed, weapon, bonusItem) => {
          const draft = rollMouseDraft(seededRng(seed));
          const mouse = finalizeMouse(draft, { name: 'M', weapon, bonusItem }, counter());
          expect(validateInventory(mouse.state.inventory, { layout: MOUSE_LAYOUT, level: 1 })).toEqual([]);
          expect(mouse.state.hp.current).toBeGreaterThanOrEqual(1);
          for (const a of ['str', 'dex', 'wil'] as const) {
            expect(mouse.state.attributes[a].current).toBeGreaterThanOrEqual(2);
            expect(mouse.state.attributes[a].current).toBeLessThanOrEqual(12);
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});

const baseState = (): MouseState => ({
  attributes: { str: { current: 10, max: 10 }, dex: { current: 9, max: 9 }, wil: { current: 8, max: 8 } },
  hp: { current: 4, max: 5 },
  pips: 3,
  xp: 0,
  level: 1,
  status: 'active',
  inventory: { schemaVersion: 1, entries: [] },
});

describe('damage', () => {
  it('HP-1: damage goes to HP first, then STR, after armour', () => {
    const out = applyDamage(baseState(), 7, 1);
    expect(out).toMatchObject({ prevented: 1, hpLost: 4, strLost: 2, needsStrSave: true, died: false });
    expect(out.state.hp.current).toBe(0);
    expect(out.state.attributes.str.current).toBe(8);
  });

  it('no STR damage → no save', () => {
    expect(applyDamage(baseState(), 3).needsStrSave).toBe(false);
  });

  it('HP-4: STR reduced to 0 means death', () => {
    const out = applyDamage(baseState(), 50);
    expect(out).toMatchObject({ died: true, needsStrSave: false });
    expect(out.state.status).toBe('dead');
    expect(scoreEffects(out.state).dead).toBe(true);
  });

  it('HP-3: a failed STR save adds Injured and incapacitates', () => {
    const hurt = applyDamage(baseState(), 6).state;
    const failed = resolveStrSave(hurt, false, counter());
    expect(failed.status).toBe('incapacitated');
    expect(failed.inventory.entries).toEqual([
      { id: 'e1', kind: 'condition', conditionKey: 'injured', slots: ['pack1'] },
    ]);
    expect(resolveStrSave(hurt, true, counter())).toBe(hurt);
  });

  it('worn armour counts; packed armour does not', () => {
    const s = baseState();
    const jerkin = {
      id: 'a',
      kind: 'item' as const,
      name: 'Jerkin',
      category: 'armour' as const,
      size: 2 as const,
      usage: 0,
      maxUsage: 3,
      armour: 1,
    };
    expect(
      wornArmour({
        ...s,
        inventory: { schemaVersion: 1, entries: [{ ...jerkin, slots: ['offPaw', 'body1'] }] },
      }),
    ).toBe(1);
    expect(
      wornArmour({
        ...s,
        inventory: { schemaVersion: 1, entries: [{ ...jerkin, slots: ['pack1', 'pack2'] }] },
      }),
    ).toBe(0);
  });
});

describe('rest', () => {
  it('REST-1: short rest restores d6+1 HP (capped) and ends incapacitation', () => {
    const r = shortRest(
      { ...baseState(), status: 'incapacitated', hp: { current: 0, max: 5 } },
      scriptedRng([3]),
    );
    expect(r.ok && r.value).toMatchObject({
      roll: 3,
      restored: 4,
      state: { status: 'active', hp: { current: 4 } },
    });
    const capped = shortRest(baseState(), scriptedRng([6]));
    expect(capped.ok && capped.value.state.hp.current).toBe(5);
  });

  it('REST-2: long rest heals all HP; at full HP restores d6 to a chosen attribute', () => {
    const healed = longRest(baseState(), scriptedRng([]));
    expect(healed.ok && healed.value.state.hp.current).toBe(5);
    const full = {
      ...baseState(),
      hp: { current: 5, max: 5 },
      attributes: { ...baseState().attributes, str: { current: 4, max: 10 } },
    };
    expect(longRest(full, scriptedRng([]))).toEqual({ ok: false, error: { code: 'ATTRIBUTE_REQUIRED' } });
    const str = longRest(full, scriptedRng([5]), 'str');
    expect(str.ok && str.value).toMatchObject({
      roll: 5,
      restored: 5,
      attribute: 'str',
      state: { attributes: { str: { current: 9 } } },
    });
  });

  it('REST-3: full rest restores attributes and HP; the dead cannot rest', () => {
    const hurt = applyDamage(baseState(), 8).state;
    const r = fullRest(hurt);
    expect(r.ok && r.value.state.attributes.str.current).toBe(10);
    expect(r.ok && r.value.state.hp.current).toBe(5);
    expect(fullRest({ ...baseState(), status: 'dead' })).toEqual({
      ok: false,
      error: { code: 'MOUSE_DEAD' },
    });
  });

  it('encumbrance still works on created mice', () => {
    const mouse = finalizeMouse(
      rollMouseDraft(seededRng('enc')),
      { name: 'M', weapon: 'weapon.light' },
      counter(),
    );
    expect(encumbrance(mouse.state.inventory, { layout: MOUSE_LAYOUT, level: 1 }).capacity).toBe(10);
  });
});
