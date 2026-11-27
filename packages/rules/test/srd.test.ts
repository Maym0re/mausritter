import { describe, expect, it } from 'vitest';
import { coverageProblems, lookup, possibleValues, srd, type RollTable } from '../src';

const isTable = (v: unknown): v is RollTable<unknown> =>
  typeof v === 'object' && v !== null && 'entries' in v && 'die' in v;
const tables: RollTable<unknown>[] = (Object.values(srd) as unknown[]).filter(isTable);

describe('SRD tables', () => {
  it('exports a meaningful number of tables', () => {
    expect(tables.length).toBeGreaterThanOrEqual(30);
  });

  it.each(tables.map((t) => [t.id, t] as const))('%s covers its die exactly once per face', (_id, table) => {
    expect(coverageProblems(table)).toEqual([]);
    expect(table.source.doc).toBe('Mausritter SRD 2.3');
  });

  it('has all 36 backgrounds, one per HP × pips', () => {
    const keys = new Set(srd.BACKGROUNDS.map((b) => `${b.hp}/${b.pips}`));
    expect(keys.size).toBe(36);
    expect(srd.backgroundFor(1, 1)).toMatchObject({ name: 'Test subject', itemA: 'Spell: Magic missile' });
    expect(srd.backgroundFor(6, 6)).toMatchObject({ name: 'Pauper noblemouse', itemB: 'Perfume' });
  });

  it('reads physical details as d66 (11 Scarred body … 66 Curly tail)', () => {
    expect(possibleValues(srd.PHYSICAL_DETAILS.die)).toHaveLength(36);
    expect(lookup(srd.PHYSICAL_DETAILS, 11)).toBe('Scarred body');
    expect(lookup(srd.PHYSICAL_DETAILS, 66)).toBe('Curly tail');
  });

  it('marks poor weather exactly as highlighted in the SRD', () => {
    const poor = Object.entries(srd.WEATHER).flatMap(([season, t]) =>
      t.entries.filter((e) => e.value.poor).map((e) => `${season}:${e.value.text}`),
    );
    expect(poor).toEqual([
      'spring:Rain storm',
      'summer:Thunder storm',
      'summer:Very hot',
      'autumn:Wild winds',
      'autumn:Heavy rain',
      'winter:Snow storm',
      'winter:Sleet',
      'winter:Bitter cold',
    ]);
  });

  it('uses 2-value bands for governance (the old app indexed one row per value)', () => {
    expect(lookup(srd.GOVERNANCE, 2)).toBe('Guided by village elders');
    expect(lookup(srd.GOVERNANCE, 3)).toBe('Guided by village elders');
    expect(lookup(srd.GOVERNANCE, 4)).toMatch(/knight/);
    expect(lookup(srd.GOVERNANCE, 12)).toBe('Seat of baronial power');
  });

  it('has landmark tables for all four terrains and five d8 detail groups', () => {
    expect(Object.keys(srd.LANDMARKS)).toEqual([...srd.TERRAINS]);
    for (const g of [2, 3, 4, 5, 6] as const) expect(srd.LANDMARK_DETAIL_GROUPS[g].entries).toHaveLength(8);
    expect(lookup(srd.LANDMARKS.river, 20).name).toBe('Wooden bridge');
  });

  it('has 15 spells on 2d8 with unique keys', () => {
    expect(srd.SPELLS.entries).toHaveLength(15);
    expect(srd.SPELLS_BY_KEY.size).toBe(15);
    expect(lookup(srd.SPELLS, 2).name).toBe('Fireball');
  });
});
