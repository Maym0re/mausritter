import { describe as suite, expect, it } from 'vitest';
import { describe } from '../../src/modules/play/log';

const row = (type: string, payload: Record<string, unknown>) =>
  ({
    id: 1,
    campaignId: '00000000-0000-4000-8000-000000000000',
    at: new Date('2026-11-28T12:00:00Z'),
    actorUserId: null,
    type,
    payload,
    visibility: 'gm',
  }) as Parameters<typeof describe>[0];

suite('log lines', () => {
  it('a made-up creature named after its kind is not repeated (PT-009)', () => {
    expect(
      describe(row('character.creature', { name: 'Cursed bee', kind: 'Cursed bee' }), null, null).title,
    ).toBe('Cursed bee enters the fray');
    expect(describe(row('character.creature', { name: 'Grey rat', kind: 'Rat' }), null, null).title).toBe(
      'Grey rat enters the fray (Rat)',
    );
    expect(describe(row('character.creature', { name: 'Шига', kind: 'шига' }), null, null, 'ru').title).toBe(
      'Шига вступает в бой',
    );
  });

  it('handing an item over reads naturally (PT-004)', () => {
    expect(
      describe(row('inventory.given', { toName: 'Thorne', item: 'Bee-sting dagger' }), null, 'Sorrel').title,
    ).toBe('Sorrel gives Thorne the Bee-sting dagger');
  });
});
