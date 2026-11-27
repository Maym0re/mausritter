import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { generateSite } from '@mausritter/rules';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OUTSIDER = 'outsider';
let campaignId = '';
let siteId = '';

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

const site = () => call(router.sites.get, { campaignId, siteId }, as(GM));

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Dungeons' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
  await call(router.map.generate, { campaignId, seed: 'sites' }, as(GM));
});
afterAll(async () => env.handle.close());

describe('authorization: sites are GM prep', () => {
  it('players get FORBIDDEN, non-members NOT_FOUND, anonymous UNAUTHORIZED', async () => {
    await expectError(call(router.sites.list, { campaignId }, as(PIP)), 'FORBIDDEN');
    await expectError(call(router.sites.generate, { campaignId, name: 'x' }, as(PIP)), 'FORBIDDEN');
    await expectError(call(router.sites.list, { campaignId }, as(OUTSIDER)), 'NOT_FOUND');
    await expectError(call(router.sites.list, { campaignId }, as(null)), 'UNAUTHORIZED');
  });

  it('changes are announced on the GM channel only', async () => {
    env.realtime.published.length = 0;
    await call(router.sites.generate, { campaignId, name: 'Scratch', rooms: 1 }, as(GM));
    const channels = env.realtime.published
      .filter((p) => p.event.type === 'sites.changed')
      .map((p) => p.channel);
    expect(channels).toEqual([`campaign:${campaignId}:gm`]);
  });
});

describe('generation (SITE-1…4)', () => {
  it('generates from a seed exactly like the rules, linked to a hex', async () => {
    const s = await call(
      router.sites.generate,
      { campaignId, name: 'The Old Mill', rooms: 8, seed: 'mill', hex: { q: 0, r: 0 } },
      as(GM),
    );
    siteId = s.id;
    expect(s.document).toEqual(generateSite('mill', 8));
    expect(s.hex).toMatchObject({ q: 0, r: 0 });
    expect(s.hex!.label).not.toMatch(/^Hex/); // the centre hex shows its settlement or name

    const atHex = await call(router.sites.list, { campaignId, hex: { q: 0, r: 0 } }, as(GM));
    expect(atHex.map((x) => x.name)).toEqual(['The Old Mill']);
    expect(atHex[0]).toMatchObject({ roomCount: 8, construction: s.document.theme.construction });
  });

  it('refuses links to hexes that do not exist', async () => {
    await expectError(
      call(router.sites.generate, { campaignId, name: 'Nowhere', hex: { q: 50, r: 50 } }, as(GM)),
      'SITE_RULE',
      { rule: 'LINK_NOT_FOUND' },
    );
  });
});

describe('editing', () => {
  it('edits names, encounters and rooms with optimistic versions', async () => {
    const s = await site();
    const updated = await call(
      router.sites.update,
      {
        campaignId,
        siteId,
        expectedVersion: s.version,
        name: 'The Drowned Mill',
        encounters: ['Rats', 'Rats', 'Rats', 'Owl', 'Owl', 'The miller’s ghost'],
        room: { index: 0, notes: 'Water up to the whiskers', type: 'trap' },
      },
      as(GM),
    );
    expect(updated).toMatchObject({ name: 'The Drowned Mill', version: s.version + 1 });
    expect(updated.document.rooms[0]).toMatchObject({ type: 'trap', notes: 'Water up to the whiskers' });
    await expectError(
      call(router.sites.update, { campaignId, siteId, expectedVersion: s.version, name: 'Late' }, as(GM)),
      'VERSION_CONFLICT',
    );
  });

  it('rerolls a theme part, a room (keeping its notes) or a hoard with bonus questions', async () => {
    const before = await site();
    const theme = await call(
      router.sites.reroll,
      { campaignId, siteId, target: { kind: 'theme', part: 'secret' } },
      as(GM),
    );
    expect(theme.document.theme.construction).toBe(before.document.theme.construction);

    const room = await call(
      router.sites.reroll,
      { campaignId, siteId, target: { kind: 'room', index: 0 } },
      as(GM),
    );
    expect(room.document.rooms[0]!.notes).toBe('Water up to the whiskers');

    const hoard = await call(
      router.sites.reroll,
      { campaignId, siteId, target: { kind: 'hoard', index: 1, bonuses: 3 } },
      as(GM),
    );
    expect(hoard.document.rooms[1]).toMatchObject({ treasure: true });
    expect(hoard.document.rooms[1]!.hoard).toHaveLength(5);
  });

  it('adds and removes rooms within the limits', async () => {
    const added = await call(router.sites.addRoom, { campaignId, siteId }, as(GM));
    expect(added.document.rooms).toHaveLength(9);
    const removed = await call(router.sites.removeRoom, { campaignId, siteId, index: 8 }, as(GM));
    expect(removed.document.rooms).toHaveLength(8);
    await expectError(call(router.sites.removeRoom, { campaignId, siteId, index: 20 }, as(GM)), 'SITE_RULE', {
      rule: 'ROOM_NOT_FOUND',
    });
    const tiny = await call(router.sites.generate, { campaignId, name: 'Hut', rooms: 1 }, as(GM));
    await expectError(
      call(router.sites.removeRoom, { campaignId, siteId: tiny.id, index: 0 }, as(GM)),
      'SITE_RULE',
      {
        rule: 'LAST_ROOM',
      },
    );
  });
});

describe('encounters (SITE-5)', () => {
  it('rolls d6 on the table as a hidden GM roll', async () => {
    const { roll, entry } = await call(router.sites.rollEncounter, { campaignId, siteId }, as(GM));
    expect(roll).toBeGreaterThanOrEqual(1);
    expect(roll).toBeLessThanOrEqual(6);
    expect(['Rats', 'Owl', 'The miller’s ghost']).toContain(entry);
    const gmLog = await call(router.play.log, { campaignId }, as(GM));
    expect(gmLog[0]).toMatchObject({
      title: 'Encounter table — The Drowned Mill',
      hidden: true,
      result: roll,
    });
    const playerLog = await call(router.play.log, { campaignId }, as(PIP));
    expect(playerLog.some((e) => e.title.startsWith('Encounter table'))).toBe(false);
  });

  it('deletes a site', async () => {
    await call(router.sites.delete, { campaignId, siteId }, as(GM));
    await expectError(site(), 'NOT_FOUND');
  });
});
