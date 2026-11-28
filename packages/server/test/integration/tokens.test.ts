import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { axialToPixel, finalizeMouse, rollMouseDraft, seededRng } from '@mausritter/rules';
import { router } from '../../src';
import { PING_LIMIT } from '../../src/modules/map/service';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OLIVE = 'player-olive';
const OUTSIDER = 'outsider';
let campaignId = '';
let pipMouse = '';
let oliveMouse = '';
let n = 0;
const shown = { q: 1, r: 0 };
let hiddenHex = { q: 0, r: 0 };

const as = (userId: string | null) => ({ context: env.ctx(userId) });
const at = (h: { q: number; r: number }, nudge = 0) => {
  const p = axialToPixel(h, 1);
  return { x: p.x + nudge, y: p.y + nudge };
};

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

function newMouse(seed: string) {
  const mouse = finalizeMouse(
    rollMouseDraft(seededRng(seed)),
    { name: `Mouse ${seed}`, weapon: 'weapon.medium', weaponName: 'Sword' },
    () => `tk-${++n}`,
  );
  return {
    campaignId,
    name: mouse.name,
    background: mouse.background,
    birthsign: mouse.birthsign,
    disposition: mouse.disposition,
    coat: mouse.coat,
    physicalDetail: mouse.physicalDetail,
    state: mouse.state,
    hirelings: [...mouse.hirelings],
  };
}

const tokensFor = async (userId: string) => (await call(router.map.get, { campaignId }, as(userId))).tokens;
const move = (userId: string | null, characterId: string, position: { x: number; y: number } | null) =>
  call(router.map.moveToken, { campaignId, characterId, position }, as(userId));
const lastEvent = () => env.realtime.published.at(-1);
const ping = (userId: string | null, p: { x: number; y: number }) =>
  call(router.map.ping, { campaignId, pingId: crypto.randomUUID(), ...p }, as(userId));

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OLIVE, 'Olive'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Tokens' }, as(GM))).id;
  for (const player of [PIP, OLIVE]) {
    const { token } = await call(router.invite.create, { campaignId }, as(GM));
    await call(router.invite.accept, { token }, as(player));
  }
  const map = await call(router.map.generate, { campaignId, seed: 'tokens' }, as(GM));
  const hidden = map.hexes.find((h) => !h.revealed && !(h.q === shown.q && h.r === shown.r))!;
  hiddenHex = { q: hidden.q, r: hidden.r };
  await call(router.map.setRevealed, { campaignId, hexes: [shown], revealed: true }, as(GM));
  await call(router.play.placeParty, { campaignId, hex: { q: 0, r: 0 } }, as(GM));
  pipMouse = (await call(router.character.create, newMouse('pip'), as(PIP))).id;
  oliveMouse = (await call(router.character.create, newMouse('olive'), as(OLIVE))).id;
});
afterAll(async () => env.handle.close());

describe('mouse tokens', () => {
  it('every living mouse starts with the party; only its player and the GM may move it', async () => {
    const tokens = await tokensFor(PIP);
    expect(tokens.map((t) => [t.characterId, t.position, t.canMove])).toEqual([
      [pipMouse, null, true],
      [oliveMouse, null, false],
    ]);
    expect((await tokensFor(GM)).every((t) => t.canMove)).toBe(true);
  });

  it('authorisation matrix: anonymous, outsider, another player, owner, GM', async () => {
    await expectError(move(null, pipMouse, at(shown)), 'UNAUTHORIZED');
    await expectError(move(OUTSIDER, pipMouse, at(shown)), 'NOT_FOUND');
    await expectError(move(OLIVE, pipMouse, at(shown)), 'FORBIDDEN');
    const mine = await move(PIP, pipMouse, at(shown, 0.1));
    expect(mine.tokens.find((t) => t.characterId === pipMouse)?.position).toEqual(at(shown, 0.1));
    const gm = await move(GM, oliveMouse, at(shown));
    expect(gm.tokens.find((t) => t.characterId === oliveMouse)?.position).toEqual(at(shown));
    expect(lastEvent()).toEqual({
      channel: `campaign:${campaignId}`,
      event: { type: 'map.updated', campaignId },
    });
  });

  it('players move only onto revealed hexes and get the same answer for hidden hexes as for empty space', async () => {
    await expectError(move(PIP, pipMouse, at(hiddenHex)), 'MAP_RULE', { rule: 'OFF_MAP' });
    await expectError(move(PIP, pipMouse, { x: 300, y: 300 }), 'MAP_RULE', { rule: 'OFF_MAP' });
    await expectError(move(GM, pipMouse, { x: 300, y: 300 }), 'MAP_RULE', { rule: 'OFF_MAP' });
  });

  it('a mouse the GM puts on a hidden hex disappears for players, and moves there are told to GMs only', async () => {
    await move(GM, oliveMouse, at(hiddenHex));
    expect(lastEvent()?.channel).toBe(`campaign:${campaignId}`); // it left a hex players can see
    expect((await tokensFor(PIP)).map((t) => t.characterId)).toEqual([pipMouse]);
    expect((await tokensFor(OLIVE)).map((t) => t.characterId)).toEqual([pipMouse]);
    expect((await tokensFor(GM)).find((t) => t.characterId === oliveMouse)?.position).toEqual(at(hiddenHex));

    await move(GM, oliveMouse, at(hiddenHex, 0.1));
    expect(lastEvent()?.channel).toBe(`campaign:${campaignId}:gm`);
  });

  it('sending a mouse back puts it with the party again', async () => {
    const back = await move(GM, oliveMouse, null);
    expect(back.tokens.find((t) => t.characterId === oliveMouse)?.position).toBeNull();
    expect((await tokensFor(PIP)).map((t) => t.characterId)).toEqual([pipMouse, oliveMouse]);
    await move(PIP, pipMouse, null);
  });

  it('dead mice leave the map and cannot be moved', async () => {
    const sheet = await call(router.character.get, { campaignId, characterId: oliveMouse }, as(OLIVE));
    await call(
      router.character.setStats,
      { campaignId, characterId: oliveMouse, expectedVersion: sheet.version, status: 'dead' },
      as(GM),
    );
    expect((await tokensFor(GM)).map((t) => t.characterId)).toEqual([pipMouse]);
    await expectError(move(GM, oliveMouse, at(shown)), 'NOT_FOUND');
  });
});

describe('pings', () => {
  it('members only; outsiders and anonymous users are refused', async () => {
    await expectError(ping(OUTSIDER, at(shown)), 'NOT_FOUND');
    await expectError(ping(null, at(shown)), 'UNAUTHORIZED');
  });

  it('a ping goes to everyone with the position and the name of who pinged; nothing is stored', async () => {
    const before = env.realtime.published.length;
    expect(await ping(PIP, at(shown))).toEqual({ delivered: true });
    expect(env.realtime.published.length).toBe(before + 1);
    expect(lastEvent()).toMatchObject({
      channel: `campaign:${campaignId}`,
      event: { type: 'map.ping', campaignId, ...at(shown), userId: PIP, name: 'Pip' },
    });
  });

  it('a GM ping off the revealed map reaches GMs only; a player ping always reaches everyone', async () => {
    await ping(GM, at(hiddenHex));
    expect(lastEvent()?.channel).toBe(`campaign:${campaignId}:gm`);
    await ping(GM, at(shown));
    expect(lastEvent()?.channel).toBe(`campaign:${campaignId}`);
    await ping(OLIVE, at(hiddenHex));
    expect(lastEvent()?.channel).toBe(`campaign:${campaignId}`);
  });

  it(`drops pings beyond ${PING_LIMIT.count} per ${PING_LIMIT.windowMs} ms instead of refusing them`, async () => {
    env.clock.now = new Date(env.clock.now.getTime() + 60_000);
    for (let i = 0; i < PING_LIMIT.count; i++) expect((await ping(PIP, at(shown))).delivered).toBe(true);
    expect((await ping(PIP, at(shown))).delivered).toBe(false);
    env.clock.now = new Date(env.clock.now.getTime() + PING_LIMIT.windowMs);
    expect((await ping(PIP, at(shown))).delivered).toBe(true);
  });
});
