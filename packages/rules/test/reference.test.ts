import { describe, expect, it } from 'vitest';
import { CONDITION_KEYS } from '../src';
import { CONDITION_SOURCES, REFERENCE_GROUPS, REFERENCE_SECTIONS, WEATHER } from '../src/srd';

describe('SRD rules reference (B-034)', () => {
  it('every group has sections and section ids are unique', () => {
    for (const g of REFERENCE_GROUPS) expect(REFERENCE_SECTIONS.some((s) => s.group === g.id)).toBe(true);
    const ids = REFERENCE_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('covers the sections players and GMs look up most', () => {
    const ids = new Set(REFERENCE_SECTIONS.map((s) => s.id));
    for (const id of [
      'saves',
      'combat',
      'rest-and-healing',
      'conditions',
      'usage',
      'weapons',
      'armour',
      'list-of-spells',
      'hirelings',
      'encounters',
    ])
      expect(ids, id).toContain(id);
  });

  it('was transcribed cleanly: no link markup, tables are rectangular, no empty blocks', () => {
    for (const s of REFERENCE_SECTIONS) {
      expect(s.blocks.length, s.id).toBeGreaterThan(0);
      for (const b of s.blocks) {
        const texts =
          b.type === 'p' || b.type === 'h'
            ? [b.text]
            : b.type === 'table'
              ? [...b.header, ...b.rows.flat()]
              : b.items;
        for (const t of texts) expect(t, s.id).not.toMatch(/\]\(|^#|<[a-z]/);
        if (b.type === 'table') for (const row of b.rows) expect(row.length, s.id).toBe(b.header.length);
        if (b.type === 'p') expect(b.text.length, s.id).toBeGreaterThan(0);
      }
    }
  });

  it('cites where every SRD Condition the app knows comes from', () => {
    for (const key of CONDITION_KEYS.filter((k) => k !== 'custom')) {
      const name = (key[0]!.toUpperCase() + key.slice(1)) as keyof typeof CONDITION_SOURCES;
      expect(CONDITION_SOURCES[name]?.length, key).toBeGreaterThan(0);
      for (const src of CONDITION_SOURCES[name])
        expect(REFERENCE_SECTIONS.some((s) => s.id === src.section)).toBe(true);
    }
  });

  it("the transcribed weather table matches the generator's weather data", () => {
    const table = REFERENCE_SECTIONS.find((s) => s.id === 'gm-overland-travel')!.blocks.find(
      (b) => b.type === 'table',
    );
    expect(table?.type).toBe('table');
    if (table?.type !== 'table') return;
    for (const [col, season] of (['spring', 'summer', 'autumn', 'winter'] as const).entries()) {
      const cells = table.rows.map((r) => r[col + 1]);
      for (const entry of WEATHER[season].entries) expect(cells).toContain(entry.value.text);
    }
  });
});
