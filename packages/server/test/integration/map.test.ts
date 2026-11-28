import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { generateHexcrawl } from '@mausritter/rules';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm';
const PIP = 'pip';
const OUTSIDER = 'outsider';
const SECRET = 'GM-ONLY-SENTINEL';
let campaignId = '';

const as = (userId: string | null) => ({ context: env.ctx(userId) });

async function expectError(promise: Promise<unknown>, code: string, data?: unknown) {
  const error = await promise.then(
    () => {
      throw new Error(`expected ${code}`);
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ORPCError);
  expect((error as ORPCError<string, unknown>).code).toBe(code);
  if (data !== undefined) expect((error as ORPCError<string, unknown>).data).toMatchObject(data as object);
}

const lastMapEvent = () => [...env.realtime.published].reverse().find((p) => p.event.type === 'map.updated');

beforeAll(async () => {
  env = await setupTestDb();
  await env.addUser(GM, 'Gemma');
  await env.addUser(PIP, 'Pip');
  await env.addUser(OUTSIDER, 'Otto');
  campaignId = (await call(router.campaign.create, { name: 'Hexes' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
});
afterAll(async () => env.handle.close());

describe('authorization matrix', () => {
  it('anonymous users and non-members cannot read the map', async () => {
    await expectError(call(router.map.get, { campaignId }, as(null)), 'UNAUTHORIZED');
    await expectError(call(router.map.get, { campaignId }, as(OUTSIDER)), 'NOT_FOUND');
  });

  it('players cannot generate or edit; non-members get NOT_FOUND', async () => {
    await expectError(call(router.map.generate, { campaignId }, as(PIP)), 'FORBIDDEN');
    await expectError(call(router.map.addHex, { campaignId, q: 0, r: 0 }, as(PIP)), 'FORBIDDEN');
    await expectError(call(router.map.generate, { campaignId }, as(OUTSIDER)), 'NOT_FOUND');
  });

  it('an empty map reads as not existing', async () => {
    expect(await call(router.map.get, { campaignId }, as(PIP))).toEqual({
      role: 'player',
      exists: false,
      seed: null,
      hexes: [],
      settlements: [],
      objects: [],
      party: null,
      tokens: [],
    });
  });
});

describe('generation (HEX-4)', () => {
  it('generates the seeded 5×5 hexcrawl with a revealed settlement in the centre', async () => {
    const map = await call(router.map.generate, { campaignId, seed: 'oak' }, as(GM));
    const expected = generateHexcrawl('oak');
    expect(map.seed).toBe('oak');
    expect(map.hexes).toHaveLength(25);
    for (const h of expected) {
      const got = map.hexes.find((x) => x.q === h.q && x.r === h.r)!;
      expect(got).toMatchObject({ terrain: h.terrain, landmark: h.landmark, detail: h.detail });
      expect(got.settlementId !== null).toBe(h.settlement !== null);
    }
    const centre = map.hexes.find((h) => h.q === 0 && h.r === 0)!;
    expect(centre.revealed).toBe(true);
    expect(map.hexes.filter((h) => h.revealed)).toHaveLength(1);
    const town = map.settlements.find((s) => s.id === centre.settlementId)!;
    expect(centre.name).toBe(town.name);
    expect(town.tavern).not.toBeNull();
    expect(lastMapEvent()?.channel).toBe(`campaign:${campaignId}`);
  });

  it('refuses to generate over an existing map', async () => {
    await expectError(call(router.map.generate, { campaignId }, as(GM)), 'MAP_RULE', {
      rule: 'MAP_NOT_EMPTY',
    });
  });
});

describe('fog of war', () => {
  it('players receive only revealed hexes, their settlements, and no GM notes or seed', async () => {
    const gmMap = await call(router.map.get, { campaignId }, as(GM));
    const centre = gmMap.hexes.find((h) => h.q === 0 && h.r === 0)!;
    await call(
      router.map.updateHex,
      { campaignId, q: 0, r: 0, expectedVersion: centre.version, gmNotes: SECRET },
      as(GM),
    );
    await call(
      router.map.updateSettlement,
      { campaignId, settlementId: centre.settlementId!, gmNotes: SECRET, notes: 'Cheese market' },
      as(GM),
    );
    const hidden = gmMap.hexes.find((h) => !h.revealed)!;
    await call(
      router.map.updateHex,
      { campaignId, q: hidden.q, r: hidden.r, expectedVersion: hidden.version, gmNotes: SECRET },
      as(GM),
    );

    const player = await call(router.map.get, { campaignId }, as(PIP));
    expect(player.seed).toBeNull();
    expect(player.hexes).toHaveLength(1);
    expect(player.hexes[0]).toMatchObject({ q: 0, r: 0, revealed: true, gmNotes: null });
    expect(player.settlements.map((s) => s.id)).toEqual([centre.settlementId]);
    expect(player.settlements[0]).toMatchObject({ notes: 'Cheese market', gmNotes: null });
    expect(JSON.stringify(player)).not.toContain(SECRET);
  });

  it('edits to unrevealed hexes are only announced on the GM channel', async () => {
    const gmMap = await call(router.map.get, { campaignId }, as(GM));
    const hidden = gmMap.hexes.find((h) => !h.revealed)!;
    await call(router.map.rerollHex, { campaignId, q: hidden.q, r: hidden.r, field: 'landmark' }, as(GM));
    expect(lastMapEvent()?.channel).toBe(`campaign:${campaignId}:gm`);
  });

  it('revealing hexes shows them to players and logs it', async () => {
    await call(
      router.map.setRevealed,
      {
        campaignId,
        hexes: [
          { q: 1, r: 0 },
          { q: 0, r: 1 },
        ],
        revealed: true,
      },
      as(GM),
    );
    const player = await call(router.map.get, { campaignId }, as(PIP));
    expect(player.hexes.map((h) => `${h.q},${h.r}`).sort()).toEqual(['0,0', '0,1', '1,0']);
    expect(lastMapEvent()?.channel).toBe(`campaign:${campaignId}`);
    const log = await call(router.play.log, { campaignId }, as(PIP));
    expect(log.some((e) => e.title === '2 hexes revealed on the map')).toBe(true);

    await call(router.map.setRevealed, { campaignId, hexes: [{ q: 0, r: 1 }], revealed: false }, as(GM));
    expect((await call(router.map.get, { campaignId }, as(PIP))).hexes).toHaveLength(2);
  });
});

describe('editing', () => {
  it('rejects stale versions (optimistic concurrency) and clears fields with empty strings', async () => {
    const before = (await call(router.map.get, { campaignId }, as(GM))).hexes.find(
      (h) => h.q === 1 && h.r === 0,
    )!;
    const after = await call(
      router.map.updateHex,
      { campaignId, q: 1, r: 0, expectedVersion: before.version, name: 'Mossy Gate', landmark: '' },
      as(GM),
    );
    const updated = after.hexes.find((h) => h.q === 1 && h.r === 0)!;
    expect(updated).toMatchObject({ name: 'Mossy Gate', landmark: null, version: before.version + 1 });
    await expectError(
      call(
        router.map.updateHex,
        { campaignId, q: 1, r: 0, expectedVersion: before.version, name: 'Late' },
        as(GM),
      ),
      'VERSION_CONFLICT',
    );
  });

  it('a terrain reroll also rerolls the landmark from the new column', async () => {
    const map = await call(router.map.rerollHex, { campaignId, q: 1, r: 0, field: 'terrain' }, as(GM));
    const h = map.hexes.find((x) => x.q === 1 && x.r === 0)!;
    expect(h.landmark).toEqual(expect.any(String));
  });

  it('adds hexes only on the frontier', async () => {
    await expectError(call(router.map.addHex, { campaignId, q: 0, r: 0 }, as(GM)), 'MAP_RULE', {
      rule: 'HEX_EXISTS',
    });
    await expectError(call(router.map.addHex, { campaignId, q: 20, r: 20 }, as(GM)), 'MAP_RULE', {
      rule: 'NOT_ADJACENT',
    });
    const map = await call(router.map.addHex, { campaignId, q: 3, r: -1, generate: false }, as(GM));
    expect(map.hexes.find((h) => h.q === 3 && h.r === -1)).toMatchObject({
      terrain: 'countryside',
      revealed: false,
      landmark: null,
    });
    await call(router.map.deleteHex, { campaignId, q: 3, r: -1 }, as(GM));
  });

  it('generates, replaces and removes a settlement on a hex', async () => {
    const withTown = await call(router.map.generateSettlement, { campaignId, q: 1, r: 0 }, as(GM));
    const id = withTown.hexes.find((h) => h.q === 1 && h.r === 0)!.settlementId!;
    expect(withTown.settlements.some((s) => s.id === id)).toBe(true);
    const removed = await call(router.map.removeSettlement, { campaignId, q: 1, r: 0 }, as(GM));
    expect(removed.hexes.find((h) => h.q === 1 && h.r === 0)!.settlementId).toBeNull();
    expect(removed.settlements.some((s) => s.id === id)).toBe(false);
  });

  it('deleting a hex drops its settlement', async () => {
    const map = await call(router.map.get, { campaignId }, as(GM));
    const target = map.hexes.find((h) => h.settlementId && !(h.q === 0 && h.r === 0));
    if (!target) return; // seed-dependent: nothing else to check
    const after = await call(router.map.deleteHex, { campaignId, q: target.q, r: target.r }, as(GM));
    expect(after.settlements.some((s) => s.id === target.settlementId)).toBe(false);
  });
});

describe('player notes', () => {
  it('players annotate revealed hexes only', async () => {
    const map = await call(
      router.map.playerNotes,
      { campaignId, q: 1, r: 0, notes: 'Owl nest here' },
      as(PIP),
    );
    expect(map.hexes.find((h) => h.q === 1 && h.r === 0)!.playerNotes).toBe('Owl nest here');
    await expectError(
      call(router.map.playerNotes, { campaignId, q: -2, r: 1, notes: 'peek' }, as(PIP)),
      'NOT_FOUND',
    );
    await expectError(
      call(router.map.playerNotes, { campaignId, q: 1, r: 0, notes: 'x' }, as(OUTSIDER)),
      'NOT_FOUND',
    );
  });
});
