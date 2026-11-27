import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { finalizeMouse, rollMouseDraft, seededRng, TURNS_PER_WATCH } from '@mausritter/rules';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm';
const PIP = 'pip';
const OUTSIDER = 'outsider';
let campaignId = '';
let mouseId = '';

const as = (userId: string | null) => ({ context: env.ctx(userId) });

async function expectError(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => {
      throw new Error(`expected ${code}`);
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ORPCError);
  expect((error as ORPCError<string, unknown>).code).toBe(code);
}

beforeAll(async () => {
  env = await setupTestDb();
  await env.addUser(GM, 'Gemma');
  await env.addUser(PIP, 'Pip');
  await env.addUser(OUTSIDER, 'Otto');
  campaignId = (await call(router.campaign.create, { name: 'Table' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
  const mouse = finalizeMouse(
    rollMouseDraft(seededRng('play')),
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

describe('clock', () => {
  it('starts at day 1, Morning Watch, Turn 1 in site mode', async () => {
    const state = await call(router.play.state, { campaignId }, as(PIP));
    expect(state).toEqual({
      clock: { elapsedTurns: 0, day: 1, watch: 0, watchName: 'Morning', turnInWatch: 1, mode: 'site' },
      season: 'spring',
      weather: null,
    });
  });

  it('only the GM moves time; advancing returns the SRD reminders', async () => {
    await expectError(call(router.play.advance, { campaignId, turns: 1 }, as(PIP)), 'FORBIDDEN');
    const r = await call(router.play.advance, { campaignId, turns: 6 }, as(GM));
    expect(r.state.clock).toMatchObject({ elapsedTurns: 6, turnInWatch: 7 });
    expect(r.prompts).toEqual([
      { type: 'encounter-check', reason: 'site', count: 2 },
      { type: 'light-usage', count: 1 },
    ]);
    expect(env.realtime.published.map((p) => p.event.type)).toEqual(
      expect.arrayContaining(['play.updated', 'log.appended']),
    );
  });

  it('wilderness mode reminds at Morning/Evening Watches and new days', async () => {
    await call(router.play.setMode, { campaignId, mode: 'wilderness' }, as(GM));
    const r = await call(router.play.advance, { campaignId, turns: 4 * TURNS_PER_WATCH }, as(GM));
    expect(r.prompts.map((p) => p.type)).toEqual(['encounter-check', 'encounter-check', 'new-day']);
    expect(r.state.clock.day).toBe(2);
    await call(router.play.setMode, { campaignId, mode: 'site' }, as(GM));
  });
});

describe('weather and season', () => {
  it('weather is rolled for the current day by season and logged', async () => {
    await call(router.play.setSeason, { campaignId, season: 'winter' }, as(GM));
    const { state, entry } = await call(router.play.rollWeather, { campaignId }, as(GM));
    expect(state.season).toBe('winter');
    expect(state.weather?.day).toBe(state.clock.day);
    expect(['Snow storm', 'Sleet', 'Bitter cold', 'Overcast', 'Clear and crisp']).toContain(
      state.weather?.text,
    );
    expect(entry.kind).toBe('weather');
    await expectError(call(router.play.rollWeather, { campaignId }, as(PIP)), 'FORBIDDEN');
  });
});

describe('rolls and log', () => {
  it('anyone at the table rolls dice server-side; bad notation is a typed error', async () => {
    const entry = await call(router.play.roll, { campaignId, notation: '2d6+1', label: 'Damage' }, as(PIP));
    expect(entry).toMatchObject({ kind: 'roll', title: 'Damage: 2d6+1', actorName: 'Pip', hidden: false });
    expect(entry.result).toBeGreaterThanOrEqual(3);
    expect(entry.result).toBeLessThanOrEqual(13);
    await expectError(call(router.play.roll, { campaignId, notation: 'banana' }, as(PIP)), 'BAD_NOTATION');
    await expectError(call(router.play.roll, { campaignId, notation: 'd6' }, as(OUTSIDER)), 'NOT_FOUND');
  });

  it('hidden rolls are GM-only and never reach players', async () => {
    await expectError(
      call(router.play.roll, { campaignId, notation: 'd6', hidden: true }, as(PIP)),
      'FORBIDDEN',
    );
    const hidden = await call(router.play.rollEncounter, { campaignId }, as(GM));
    expect(hidden.hidden).toBe(true);
    const playerLog = await call(router.play.log, { campaignId }, as(PIP));
    expect(playerLog.some((e) => e.id === hidden.id)).toBe(false);
    const gmLog = await call(router.play.log, { campaignId }, as(GM));
    expect(gmLog.some((e) => e.id === hidden.id)).toBe(true);
    expect(env.realtime.published).toContainEqual({
      channel: `campaign:${campaignId}:gm`,
      event: { type: 'log.appended', campaignId, id: hidden.id },
    });
  });

  it('saves are rolled against the mouse’s current attribute; only owner/GM may roll them', async () => {
    const save = await call(
      router.play.rollSave,
      { campaignId, characterId: mouseId, attribute: 'str', mode: 'advantage' },
      as(PIP),
    );
    expect(save.title).toBe('Bramble: STR save with Advantage');
    expect(save.success).toBe(save.used <= save.target);
    const { token } = await call(router.invite.create, { campaignId }, as(GM));
    await env.addUser('other', 'Olive');
    await call(router.invite.accept, { token }, as('other'));
    await expectError(
      call(router.play.rollSave, { campaignId, characterId: mouseId, attribute: 'dex' }, as('other')),
      'FORBIDDEN',
    );
  });

  it('luck and reaction rolls; character events appear in the log with names', async () => {
    const luck = await call(
      router.play.rollLuck,
      { campaignId, chance: 2, label: 'Is the bridge out?' },
      as(GM),
    );
    expect(luck.title).toBe('Is the bridge out? (2-in-6)');
    const reaction = await call(router.play.rollReaction, { campaignId, hidden: false }, as(GM));
    expect(reaction.title).toMatch(/^Reaction: (Hostile|Unfriendly|Unsure|Talkative|Helpful)$/);
    await call(
      router.character.applyDamage,
      { campaignId, characterId: mouseId, amount: 1, useArmour: false },
      as(GM),
    );
    const log = await call(router.play.log, { campaignId, limit: 10 }, as(PIP));
    expect(log[0]).toMatchObject({ kind: 'character', title: 'Bramble takes 1 damage' });
    expect(log.map((e) => e.kind)).toEqual(
      expect.arrayContaining(['luck', 'reaction', 'save', 'roll', 'clock', 'weather']),
    );
    const ids = log.map((e) => e.id);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
    const older = await call(router.play.log, { campaignId, before: ids[2], limit: 2 }, as(PIP));
    expect(older.every((e) => e.id < ids[2]!)).toBe(true);
  });
});
