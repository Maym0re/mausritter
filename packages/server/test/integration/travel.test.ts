import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { TURNS_PER_WATCH } from '@mausritter/rules';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
let campaignId = '';

const as = (userId: string | null) => ({ context: env.ctx(userId) });

async function expectError(promise: Promise<unknown>, code: string, data?: Record<string, unknown>) {
  const error = await promise.then(
    () => {
      throw new Error(`expected ${code}`);
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ORPCError);
  expect((error as ORPCError<string, unknown>).code).toBe(code);
  if (data) expect((error as ORPCError<string, unknown>).data).toMatchObject(data);
}

const turns = async () => (await call(router.play.state, { campaignId }, as(GM))).clock.elapsedTurns;

beforeAll(async () => {
  env = await setupTestDb();
  await env.addUser(GM, 'Gemma');
  await env.addUser(PIP, 'Pip');
  campaignId = (await call(router.campaign.create, { name: 'Travel' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
  await call(router.map.generate, { campaignId, seed: 'trip' }, as(GM));
});
afterAll(async () => env.handle.close());

describe('placing the party', () => {
  it('only the GM moves the party; travel needs a placed party', async () => {
    await expectError(call(router.play.travel, { campaignId, to: { q: 1, r: 0 } }, as(GM)), 'TRAVEL_RULE', {
      rule: 'NO_PARTY',
    });
    await expectError(
      call(router.play.placeParty, { campaignId, hex: { q: 0, r: 0 } }, as(PIP)),
      'FORBIDDEN',
    );
    await expectError(
      call(router.play.placeParty, { campaignId, hex: { q: 40, r: 40 } }, as(GM)),
      'TRAVEL_RULE',
      {
        rule: 'NOT_ON_MAP',
      },
    );
    await call(router.play.placeParty, { campaignId, hex: { q: 0, r: 0 } }, as(GM));
    expect((await call(router.map.get, { campaignId }, as(PIP))).party).toEqual({ q: 0, r: 0 });
  });
});

describe('travel (TRAVEL-1, TRAVEL-4)', () => {
  it('moves one hex per Watch in wilderness mode, reveals the hex and logs the trip', async () => {
    const before = await turns();
    const r = await call(router.play.travel, { campaignId, to: { q: 1, r: 0 } }, as(GM));
    expect(r).toMatchObject({
      watches: 1,
      difficult: false,
      party: { q: 1, r: 0 },
      poorWeatherSaves: 0,
      weatherKnown: false,
    });
    expect(r.state.clock).toMatchObject({ elapsedTurns: before + TURNS_PER_WATCH, mode: 'wilderness' });

    const playerMap = await call(router.map.get, { campaignId }, as(PIP));
    expect(playerMap.party).toEqual({ q: 1, r: 0 });
    expect(playerMap.hexes.some((h) => h.q === 1 && h.r === 0)).toBe(true);
    const log = await call(router.play.log, { campaignId }, as(PIP));
    expect(log[0]!.title).toMatch(/^The party travels to .+ \(1 Watch\)$/);
  });

  it('refuses hexes that are not adjacent, and players', async () => {
    await expectError(call(router.play.travel, { campaignId, to: { q: -2, r: 1 } }, as(GM)), 'TRAVEL_RULE', {
      rule: 'NOT_ADJACENT',
    });
    await expectError(call(router.play.travel, { campaignId, to: { q: 2, r: 0 } }, as(PIP)), 'FORBIDDEN');
  });

  it('difficult terrain takes two Watches; poor weather asks one STR save per Watch', async () => {
    const map = await call(router.map.get, { campaignId }, as(GM));
    const target = map.hexes.find((h) => h.q === 2 && h.r === -1)!;
    await call(
      router.map.updateHex,
      { campaignId, q: 2, r: -1, expectedVersion: target.version, difficult: true },
      as(GM),
    );
    const weather = await call(router.play.rollWeather, { campaignId }, as(GM));
    const before = await turns();
    const r = await call(router.play.travel, { campaignId, to: { q: 2, r: -1 } }, as(GM));
    expect(r).toMatchObject({ watches: 2, difficult: true, weatherKnown: true });
    expect(r.poorWeatherSaves).toBe(weather.state.weather!.poor ? 2 : 0);
    expect(await turns()).toBe(before + 2 * TURNS_PER_WATCH);
    expect(
      (await call(router.map.get, { campaignId }, as(PIP))).hexes.find((h) => h.q === 2 && h.r === -1)
        ?.difficult,
    ).toBe(true);
  });

  it('travel through the day raises the wilderness reminders (Evening Watch encounter check, new day)', async () => {
    const prompts = [];
    for (const to of [
      { q: 2, r: 0 },
      { q: 1, r: 0 },
      { q: 0, r: 0 },
    ])
      prompts.push(...(await call(router.play.travel, { campaignId, to }, as(GM))).prompts);
    expect(prompts.map((p) => p.type)).toEqual(expect.arrayContaining(['encounter-check', 'new-day']));
  });
});

describe('foraging (TRAVEL-3)', () => {
  it('spends a Watch and finds d3 uses of rations', async () => {
    const before = await turns();
    const r = await call(router.play.forage, { campaignId }, as(GM));
    expect(r.rations).toBeGreaterThanOrEqual(1);
    expect(r.rations).toBeLessThanOrEqual(3);
    expect(await turns()).toBe(before + TURNS_PER_WATCH);
    const log = await call(router.play.log, { campaignId }, as(PIP));
    expect(log[0]!.title).toMatch(/^The party forages: [1-3] uses? of rations$/);
  });
});
