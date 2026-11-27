import { describe, expect, it } from 'vitest';
import {
  applyDamage,
  creatureInfo,
  creatureState,
  resolveCreatureStrSave,
  rollCreatureVariant,
  scriptedRng,
  CreatureInfoSchema,
} from '../src';
import { CREATURES, CREATURES_BY_KEY } from '../src/srd';

describe('SRD creatures (BEAST-1…3)', () => {
  it('transcribes all eleven creatures with six variants each', () => {
    expect(CREATURES.map((c) => c.key)).toEqual([
      'cat',
      'centipede',
      'crow',
      'faerie',
      'frog',
      'ghost',
      'mouse',
      'owl',
      'rat',
      'snake',
      'spider',
    ]);
    for (const c of CREATURES) {
      expect(c.variants, c.key).toHaveLength(6);
      expect(c.hp, c.key).toBeGreaterThan(0);
      expect(CreatureInfoSchema.safeParse(creatureInfo(c)).success, c.key).toBe(true);
    }
    expect(CREATURES_BY_KEY.get('cat')).toMatchObject({
      warband: true,
      hp: 15,
      armour: 1,
      attacks: 'd6 swipe, d8 bite',
    });
    expect(CREATURES_BY_KEY.get('snake')).toMatchObject({
      armour: 2,
      critical: expect.stringMatching(/^Swallow whole/),
    });
  });

  it('BEAST-1: a sheet starts at the stat block', () => {
    const rat = CREATURES_BY_KEY.get('rat')!;
    expect(creatureState(rat)).toMatchObject({
      hp: { current: 3, max: 3 },
      attributes: { str: { current: 12, max: 12 }, dex: { current: 8, max: 8 }, wil: { current: 8, max: 8 } },
      status: 'active',
    });
  });

  it('BEAST-2: a listed critical damage replaces Injured; otherwise the standard rule applies', () => {
    const spider = CREATURES_BY_KEY.get('spider')!;
    const hurt = applyDamage(creatureState(spider), 8, spider.armour).state;
    expect(resolveCreatureStrSave(hurt, false, spider.critical, () => 'c')).toBe(hurt);
    const mouse = CREATURES_BY_KEY.get('mouse')!;
    const hurtMouse = applyDamage(creatureState(mouse), 5).state;
    const injured = resolveCreatureStrSave(hurtMouse, false, mouse.critical, () => 'c');
    expect(injured.status).toBe('incapacitated');
    expect(injured.inventory.entries).toMatchObject([{ conditionKey: 'injured' }]);
  });

  it('BEAST-3: rolls a d6 variant', () => {
    expect(rollCreatureVariant(scriptedRng([6]), CREATURES_BY_KEY.get('cat')!)).toEqual({
      roll: 6,
      variant: { name: 'Zenobia', text: 'Forming an army of conquest, wants to rule' },
    });
    expect(
      creatureInfo(CREATURES_BY_KEY.get('crow')!, { name: 'Dawn', text: 'Create a blindingly bright light' })
        .variant,
    ).toEqual({
      title: 'Crow songs',
      name: 'Dawn',
      text: 'Create a blindingly bright light',
    });
  });
});
