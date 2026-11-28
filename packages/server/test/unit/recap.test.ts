import { describe, expect, it } from 'vitest';
import { TURNS_PER_WATCH } from '@mausritter/rules';
import { buildRecap, gameTimeSpan } from '../../src/modules/sessions/recap';

describe('session recap draft (B-063)', () => {
  it('summarises the game time and groups log lines into sections', () => {
    const recap = buildRecap({
      number: 3,
      title: 'The Drowned Mill',
      startTurns: 0,
      endTurns: 5 * TURNS_PER_WATCH,
      entries: [
        { type: 'travel', payload: {}, title: 'The party travels to Owlford (1 Watch)' },
        { type: 'weather', payload: {}, title: 'Weather: Drizzle' },
        { type: 'character.str-save', payload: { passed: true }, title: 'Bramble passes the STR save' },
        {
          type: 'character.str-save',
          payload: { passed: false },
          title: 'Bramble fails the STR save — Injured',
        },
        { type: 'table.roll', payload: {}, title: 'Rumours (d6)' },
        { type: 'table.roll', payload: {}, title: 'Rumours (d6)' },
        { type: 'table.roll', payload: {}, title: 'Rumours (d6)' },
        { type: 'clock', payload: {}, title: 'Time passes' },
      ],
    });
    expect(recap).toBe(
      [
        'Session 3: The Drowned Mill',
        'Day 1, Morning Watch → Day 2, Afternoon Watch (5 Watches)',
        '',
        'Travel',
        '- The party travels to Owlford (1 Watch)',
        '',
        'Weather',
        '- Weather: Drizzle',
        '',
        'Danger',
        '- Bramble fails the STR save — Injured',
        '',
        'Encounters',
        '- Rumours (d6) (×3)',
      ].join('\n'),
    );
  });

  it('says so when nothing public happened, and handles short sessions', () => {
    expect(buildRecap({ number: 1, title: '', startTurns: 10, endTurns: 10, entries: [] })).toBe(
      'Session 1\nDay 1, Morning Watch (no game time passed)\n\nNothing was logged for everyone this session.',
    );
    expect(buildRecap({ number: 2, title: '', startTurns: 0, endTurns: 3, entries: [] }).split('\n')[1]).toBe(
      'Day 1, Morning Watch (3 Turns)',
    );
  });

  it('writes headings and the time line in Russian, with Russian plural forms', () => {
    expect(gameTimeSpan(0, 2, 'ru')).toBe('День 1, утренняя вахта (2 хода)');
    expect(gameTimeSpan(0, 21, 'ru')).toBe('День 1, утренняя вахта (21 ход)');
    expect(gameTimeSpan(0, 5 * TURNS_PER_WATCH, 'ru')).toBe(
      'День 1, утренняя вахта → День 2, дневная вахта (5 вахт)',
    );
    expect(
      buildRecap({
        number: 4,
        title: 'Мельница',
        startTurns: 0,
        endTurns: 0,
        entries: [{ type: 'weather', payload: {}, title: 'День 1: Drizzle' }],
        locale: 'ru',
      }),
    ).toBe(
      'Сессия 4: Мельница\nДень 1, утренняя вахта (игровое время не прошло)\n\nПогода\n- День 1: Drizzle',
    );
    expect(
      buildRecap({ number: 5, title: '', startTurns: 0, endTurns: 0, entries: [], locale: 'ru' }),
    ).toMatch(/\n\nВ этой сессии в общий журнал ничего не попало\.$/);
  });
});
