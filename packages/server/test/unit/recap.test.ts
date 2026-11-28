import { describe, expect, it } from 'vitest';
import { TURNS_PER_WATCH } from '@mausritter/rules';
import { buildRecap } from '../../src/modules/sessions/recap';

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
});
