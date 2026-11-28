import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OUTSIDER = 'outsider';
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

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Sessions' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
  await call(router.map.generate, { campaignId, seed: 'sessions' }, as(GM));
  await call(router.play.placeParty, { campaignId, hex: { q: 0, r: 0 } }, as(GM));
});
afterAll(async () => env.handle.close());

describe('sessions (B-063)', () => {
  it('only GMs start and end sessions; members list them; outsiders cannot', async () => {
    await expectError(call(router.sessions.start, { campaignId }, as(PIP)), 'FORBIDDEN');
    await expectError(call(router.sessions.list, { campaignId }, as(OUTSIDER)), 'NOT_FOUND');
    await expectError(call(router.sessions.end, { campaignId }, as(GM)), 'SESSION_RULE', {
      rule: 'NO_OPEN_SESSION',
    });
  });

  it('numbers sessions, allows one open at a time, and logs the start for everyone', async () => {
    const s1 = await call(router.sessions.start, { campaignId, title: 'Into the Old Wood' }, as(GM));
    expect(s1).toMatchObject({ number: 1, title: 'Into the Old Wood', endedAt: null, gameTime: null });
    await expectError(call(router.sessions.start, { campaignId }, as(GM)), 'SESSION_RULE', {
      rule: 'SESSION_OPEN',
    });
    const log = await call(router.play.log, { campaignId }, as(PIP));
    expect(log[0]!.title).toBe('Session 1 begins: Into the Old Wood');
  });

  it('ending writes a recap from the public log only, with the game time covered', async () => {
    await call(router.play.travel, { campaignId, to: { q: 1, r: 0 } }, as(GM));
    await call(router.play.forage, { campaignId }, as(GM));
    await call(router.play.rollReaction, { campaignId, hidden: false }, as(GM));
    await call(router.play.rollEncounter, { campaignId, hidden: true }, as(GM)); // hidden: must not appear
    const ended = await call(router.sessions.end, { campaignId }, as(GM));
    expect(ended.gameTime).toBe('Day 1, Morning Watch → Day 1, Evening Watch (2 Watches)');
    expect(ended.recap).toMatch(/^Session 1: Into the Old Wood\n/);
    expect(ended.recap).toContain('Travel\n- The party travels to');
    expect(ended.recap).toContain('- The party forages:');
    expect(ended.recap).toContain('Encounters\n- Reaction');
    expect(ended.recap).not.toMatch(/Encounter check/i);
    const log = await call(router.play.log, { campaignId }, as(PIP));
    expect(log[0]!.title).toBe('Session 1 ends');
  });

  it('players see the recap only once the GM shares it; GMs edit it with versions', async () => {
    let [s1] = await call(router.sessions.list, { campaignId }, as(PIP));
    expect(s1).toMatchObject({ number: 1, recap: null, shared: false });
    const [gmView] = await call(router.sessions.list, { campaignId }, as(GM));
    const edited = await call(
      router.sessions.update,
      {
        campaignId,
        sessionId: gmView!.id,
        expectedVersion: gmView!.version,
        recap: 'We found the mill.',
        shared: true,
      },
      as(GM),
    );
    [s1] = await call(router.sessions.list, { campaignId }, as(PIP));
    expect(s1).toMatchObject({ recap: 'We found the mill.', shared: true });
    await expectError(
      call(
        router.sessions.update,
        { campaignId, sessionId: gmView!.id, expectedVersion: gmView!.version, title: 'late' },
        as(GM),
      ),
      'VERSION_CONFLICT',
    );
    await expectError(
      call(
        router.sessions.update,
        { campaignId, sessionId: gmView!.id, expectedVersion: edited.version, shared: false },
        as(PIP),
      ),
      'FORBIDDEN',
    );
  });

  it('regenerates the draft from the log, and the next session is number 2', async () => {
    const [s1] = await call(router.sessions.list, { campaignId }, as(GM));
    const again = await call(router.sessions.regenerateRecap, { campaignId, sessionId: s1!.id }, as(GM));
    expect(again.recap).toContain('Travel');
    const s2 = await call(router.sessions.start, { campaignId }, as(GM));
    expect(s2.number).toBe(2);
    await expectError(
      call(router.sessions.regenerateRecap, { campaignId, sessionId: s2.id }, as(GM)),
      'SESSION_RULE',
      {
        rule: 'NOT_ENDED',
      },
    );
  });
});
