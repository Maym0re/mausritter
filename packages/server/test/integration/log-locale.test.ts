import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call } from '@orpc/server';
import { finalizeMouse, rollMouseDraft, seededRng } from '@mausritter/rules';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
let campaignId = '';
let mouseId = '';

const as = (userId: string) => ({ context: env.ctx(userId) });
const asRu = (userId: string) => ({ context: { ...env.ctx(userId), locale: 'ru' as const } });

beforeAll(async () => {
  env = await setupTestDb();
  await env.addUser(GM, 'Gemma');
  await env.addUser(PIP, 'Pip');
  campaignId = (await call(router.campaign.create, { name: 'Locale' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
  const mouse = finalizeMouse(
    rollMouseDraft(seededRng('locale')),
    { name: 'Bramble', weapon: 'weapon.light' },
    () => crypto.randomUUID(),
  );
  mouseId = (
    await call(
      router.character.create,
      { campaignId, name: mouse.name, state: mouse.state, hirelings: [...mouse.hirelings] },
      as(PIP),
    )
  ).id;
});
afterAll(async () => env.handle.close());

describe('campaign log in the reader’s language', () => {
  it('writes the app’s wording in Russian and leaves stored data as it is', async () => {
    const started = await call(router.sessions.start, { campaignId, title: 'Old Mill' }, asRu(GM));
    expect(started.gameTime).toBeNull();
    await call(router.play.advance, { campaignId, turns: 6 }, asRu(GM));
    const { entry: weather } = await call(router.play.rollWeather, { campaignId }, asRu(GM));
    expect(weather.title).toMatch(/^День 1: .+/);
    const roll = await call(router.play.roll, { campaignId, notation: 'd6' }, asRu(PIP));
    expect(roll.title).toBe('Бросок: d6');
    const save = await call(
      router.play.rollSave,
      { campaignId, characterId: mouseId, attribute: 'str', mode: 'advantage', label: 'Bridge' },
      asRu(PIP),
    );
    expect(save.title).toBe('Bramble: спасбросок СИЛЫ с преимуществом (Bridge)');
    expect(save.detail).toMatch(/^\d+ и \d+ против \d+ → (успех|провал)$/);

    const log = await call(router.play.log, { campaignId }, asRu(PIP));
    const titles = log.map((e) => e.title).reverse();
    expect(titles.slice(0, 4)).toEqual([
      'Pip присоединяется к столу',
      'Bramble присоединяется к отряду',
      'Начало сессии 1: Old Mill',
      'Время идёт: +6 ходов',
    ]);
    expect(log.find((e) => e.kind === 'clock')!.detail).toBe('День 1, утренняя вахта, ход 7');

    // The same entries still read in English without a locale.
    const english = await call(router.play.log, { campaignId }, as(PIP));
    expect(
      english
        .map((e) => e.title)
        .reverse()
        .slice(0, 4),
    ).toEqual([
      'Pip joined the table',
      'Bramble joins the party',
      'Session 1 begins: Old Mill',
      'Time passes: +6 Turns',
    ]);
    expect(english.find((e) => e.kind === 'clock')!.detail).toBe('Day 1, Morning Watch, Turn 7');
  });

  it('drafts the recap in the language of the GM who ends the session', async () => {
    await call(router.play.forage, { campaignId }, asRu(GM));
    const ended = await call(router.sessions.end, { campaignId }, asRu(GM));
    expect(ended.gameTime).toBe('День 1, утренняя вахта → День 1, дневная вахта (1 вахта)');
    const lines = ended.recap!.split('\n');
    expect(lines.slice(0, 2)).toEqual([
      'Сессия 1: Old Mill',
      'День 1, утренняя вахта → День 1, дневная вахта (1 вахта)',
    ]);
    expect(ended.recap).toMatch(/\n\nПутешествие\n- Отряд добывает пропитание: \d применени[еяй] пайков\n/);
    expect(ended.recap).toMatch(/\n\nПогода\n- День 1: /);
    const log = await call(router.play.log, { campaignId }, asRu(PIP));
    expect(log[0]!.title).toBe('Конец сессии 1');

    // The game time follows the reader; the stored recap stays as drafted.
    const [english] = await call(router.sessions.list, { campaignId }, as(GM));
    expect(english!.gameTime).toBe('Day 1, Morning Watch → Day 1, Afternoon Watch (1 Watch)');
  });
});
