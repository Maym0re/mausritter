import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { finalizeMouse, rollMouseDraft, seededRng } from '@mausritter/rules';
import { router, readMapAsset } from '../../src';
import { asset } from '../../src/db/schema';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OLIVE = 'player-olive';
const OUTSIDER = 'outsider';
let campaignId = '';
let siteId = '';
let pipMouse = '';
let n = 0;

const as = (userId: string | null) => ({ context: env.ctx(userId) });
const authed = (userId: string) => ({ ...env.ctx(userId), userId });
const ref = () => ({ campaignId, siteId });

async function expectError(promise: Promise<unknown>, code: string, data?: Record<string, unknown>) {
  const error = await promise.then(
    () => {
      throw new Error(`expected ${code}`);
    },
    (e: unknown) => e,
  );
  if (code === 'NOT_FOUND' && !(error instanceof ORPCError)) {
    expect((error as { code?: string }).code).toBe('NOT_FOUND');
    return;
  }
  expect(error).toBeInstanceOf(ORPCError);
  expect((error as ORPCError<string, unknown>).code).toBe(code);
  if (data) expect((error as ORPCError<string, unknown>).data).toMatchObject(data);
}

function png(width: number, height: number): File {
  const b = new Uint8Array(64);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return new File([b], 'mill.png', { type: 'image/png' });
}

function newMouse(seed: string) {
  const mouse = finalizeMouse(
    rollMouseDraft(seededRng(seed)),
    { name: `Mouse ${seed}`, weapon: 'weapon.medium', weaponName: 'Sword' },
    () => `loc-${++n}`,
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

const assetIdOf = (url: string | null) => url!.split('/').at(-1)!;
const assetCount = async () => (await env.handle.db.select({ id: asset.id }).from(asset)).length;
const update = (userId: string, patch: Record<string, unknown>) =>
  call(router.sites.updateLocation, { ...ref(), ...patch } as never, as(userId));

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OLIVE, 'Olive'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Places' }, as(GM))).id;
  for (const player of [PIP, OLIVE]) {
    const { token } = await call(router.invite.create, { campaignId }, as(GM));
    await call(router.invite.accept, { token }, as(player));
  }
  siteId = (await call(router.sites.generate, { campaignId, name: 'Old Mill', rooms: 3 }, as(GM))).id;
  pipMouse = (await call(router.character.create, newMouse('pip'), as(PIP))).id;
});
afterAll(async () => env.handle.close());

describe('location maps', () => {
  it('only GMs upload a map; anything that is not a real image is refused', async () => {
    await expectError(
      call(router.sites.setLocationImage, { ...ref(), file: png(800, 600) }, as(PIP)),
      'FORBIDDEN',
    );
    await expectError(
      call(router.sites.setLocationImage, { ...ref(), file: png(800, 600) }, as(OUTSIDER)),
      'NOT_FOUND',
    );
    await expectError(
      call(router.sites.setLocationImage, { ...ref(), file: png(800, 600) }, as(null)),
      'UNAUTHORIZED',
    );
    const fake = new File([new TextEncoder().encode('<svg/>')], 'x.png', { type: 'image/png' });
    await expectError(call(router.sites.setLocationImage, { ...ref(), file: fake }, as(GM)), 'SITE_RULE', {
      rule: 'BAD_IMAGE',
    });
    const loc = await call(router.sites.setLocationImage, { ...ref(), file: png(800, 600) }, as(GM));
    expect(loc).toMatchObject({ name: 'Old Mill', aspect: 0.75, shared: false });
    expect(loc.rooms.map((r) => r.pin)).toEqual([null, null, null]);
    expect(loc.rooms.every((r) => r.type !== null)).toBe(true);
  });

  it('an unshared map does not exist for players, not even its image', async () => {
    const loc = await call(router.sites.location, ref(), as(GM));
    await expectError(call(router.sites.location, ref(), as(PIP)), 'NOT_FOUND');
    expect(await call(router.sites.locations, { campaignId }, as(PIP))).toEqual([]);
    expect(await call(router.sites.locations, { campaignId }, as(GM))).toEqual([
      { siteId, name: 'Old Mill', shared: false },
    ]);
    await expectError(readMapAsset(authed(PIP), campaignId, assetIdOf(loc.imageUrl)), 'NOT_FOUND');
    await expectError(update(PIP, { shared: true }), 'FORBIDDEN');
  });

  it('the GM pins and reveals rooms; players see only revealed rooms, by number, without their type', async () => {
    await update(GM, { room: { index: 0, pin: { x: 0.2, y: 0.3 } } });
    await update(GM, { room: { index: 1, pin: { x: 0.6, y: 0.5 }, revealed: true } });
    // Revealing a room that isn't on the map changes nothing.
    await update(GM, { room: { index: 2, revealed: true } });
    env.realtime.published.length = 0;
    const shared = await update(GM, { shared: true });
    expect(env.realtime.published.at(-1)).toEqual({
      channel: `campaign:${campaignId}`,
      event: { type: 'location.changed', campaignId, siteId },
    });
    expect(shared.rooms.map((r) => [r.pin, r.revealed])).toEqual([
      [{ x: 0.2, y: 0.3 }, false],
      [{ x: 0.6, y: 0.5 }, true],
      [null, false],
    ]);

    const seen = await call(router.sites.location, ref(), as(PIP));
    expect(seen.rooms).toEqual([{ index: 1, type: null, pin: { x: 0.6, y: 0.5 }, revealed: true }]);
    expect((await readMapAsset(authed(PIP), campaignId, assetIdOf(seen.imageUrl))).contentType).toBe(
      'image/png',
    );
    // Site prep stays GM-only.
    await expectError(call(router.sites.get, ref(), as(PIP)), 'FORBIDDEN');
    await expectError(update(GM, { room: { index: 7, pin: { x: 0, y: 0 } } }), 'SITE_RULE', {
      rule: 'ROOM_NOT_FOUND',
    });
  });

  it('players move their own mouse on a shared map; nobody else’s', async () => {
    const olive = (await call(router.character.create, newMouse('olive'), as(OLIVE))).id;
    const moved = await call(
      router.sites.moveLocationToken,
      { ...ref(), characterId: pipMouse, position: { x: 0.5, y: 0.9 } },
      as(PIP),
    );
    expect(moved.tokens.find((t) => t.characterId === pipMouse)).toMatchObject({
      position: { x: 0.5, y: 0.9 },
      canMove: true,
    });
    expect(moved.tokens.find((t) => t.characterId === olive)).toMatchObject({
      position: null,
      canMove: false,
    });
    await expectError(
      call(
        router.sites.moveLocationToken,
        { ...ref(), characterId: olive, position: { x: 0.1, y: 0.1 } },
        as(PIP),
      ),
      'FORBIDDEN',
    );
    await expectError(
      call(
        router.sites.moveLocationToken,
        { ...ref(), characterId: pipMouse, position: { x: 1.5, y: 0.1 } },
        as(PIP),
      ),
      'BAD_REQUEST',
    );
  });

  it('when the GM stops sharing, players lose the map, its image and their tokens on it', async () => {
    const loc = await update(GM, { shared: false });
    await expectError(call(router.sites.location, ref(), as(PIP)), 'NOT_FOUND');
    await expectError(readMapAsset(authed(PIP), campaignId, assetIdOf(loc.imageUrl)), 'NOT_FOUND');
    await expectError(
      call(router.sites.moveLocationToken, { ...ref(), characterId: pipMouse, position: null }, as(PIP)),
      'NOT_FOUND',
    );
  });

  it('removing a room drops its pin and keeps the others on their rooms', async () => {
    await call(router.sites.removeRoom, { ...ref(), index: 0 }, as(GM));
    const loc = await call(router.sites.location, ref(), as(GM));
    expect(loc.rooms.map((r) => r.pin)).toEqual([{ x: 0.6, y: 0.5 }, null]);
  });

  it('replacing the image keeps the pins and deletes the old image; deleting the site deletes its image', async () => {
    const before = await assetCount();
    const loc = await call(router.sites.setLocationImage, { ...ref(), file: png(400, 400) }, as(GM));
    expect(loc.aspect).toBe(1);
    expect(loc.rooms[0]?.pin).toEqual({ x: 0.6, y: 0.5 });
    expect(await assetCount()).toBe(before);

    await call(router.sites.delete, ref(), as(GM));
    expect(await assetCount()).toBe(before - 1);
    expect(await call(router.sites.locations, { campaignId }, as(GM))).toEqual([]);
  });

  it('removing a location map deletes its image', async () => {
    const other = (await call(router.sites.generate, { campaignId, name: 'Burrow', rooms: 1 }, as(GM))).id;
    const target = { campaignId, siteId: other };
    const before = await assetCount();
    await call(router.sites.setLocationImage, { ...target, file: png(300, 200) }, as(GM));
    expect(await call(router.sites.removeLocation, target, as(GM))).toEqual({ ok: true });
    expect(await assetCount()).toBe(before);
    await expectError(call(router.sites.removeLocation, target, as(GM)), 'SITE_RULE', {
      rule: 'NO_LOCATION',
    });
  });
});

describe('fog and pings on location maps', () => {
  const FOG_COLS = 32;
  let hollow = { campaignId: '', siteId: '' };
  let original = '';
  // A 32×24 grid: the left half hidden, the right half clear.
  const halfFog = Array.from({ length: 24 }, () => '1'.repeat(16) + '0'.repeat(16)).join('');
  const setFog = (userId: string, input: Record<string, unknown>) =>
    call(router.sites.setFog, { ...hollow, ...input } as never, as(userId));
  const ping = (userId: string, x: number, y: number) =>
    call(
      router.map.ping,
      { campaignId, pingId: crypto.randomUUID(), siteId: hollow.siteId, x, y },
      as(userId),
    );

  beforeAll(async () => {
    const id = (await call(router.sites.generate, { campaignId, name: 'Hollow', rooms: 2 }, as(GM))).id;
    hollow = { campaignId, siteId: id };
    const loc = await call(router.sites.setLocationImage, { ...hollow, file: png(800, 600) }, as(GM));
    original = assetIdOf(loc.imageUrl);
    await call(
      router.sites.updateLocation,
      { ...hollow, shared: true, room: { index: 0, pin: { x: 0.25, y: 0.5 } } },
      as(GM),
    );
  });

  it('only GMs set fog, and fog always comes with the fogged picture for players', async () => {
    await expectError(setFog(PIP, { fog: halfFog, playerImage: png(800, 600) }), 'FORBIDDEN');
    await expectError(setFog(GM, { fog: halfFog }), 'SITE_RULE', { rule: 'FOG_IMAGE_REQUIRED' });
    await expectError(setFog(GM, { fog: '01'.repeat(5), playerImage: png(800, 600) }), 'BAD_REQUEST');
  });

  it('with fog, players get only the fogged copy; the original picture is GM-only', async () => {
    const gmView = await setFog(GM, { fog: halfFog, playerImage: png(800, 600) });
    expect(gmView.fog).toEqual({ cols: FOG_COLS, rows: 24, hidden: halfFog });
    expect(assetIdOf(gmView.imageUrl)).toBe(original);
    const copy = assetIdOf(gmView.playersImageUrl);
    expect(copy).not.toBe(original);

    const seen = await call(router.sites.location, hollow, as(PIP));
    expect(assetIdOf(seen.imageUrl)).toBe(copy);
    expect((await readMapAsset(authed(PIP), campaignId, copy)).contentType).toBe('image/png');
    await expectError(readMapAsset(authed(PIP), campaignId, original), 'NOT_FOUND');
  });

  it('revealing a room can update the fog in the same step, and the old copy is deleted', async () => {
    const before = await assetCount();
    const cleared = '0'.repeat(FOG_COLS * 24);
    const loc = await setFog(GM, {
      fog: cleared,
      playerImage: png(800, 600),
      room: { index: 0, revealed: true },
    });
    expect(loc.rooms[0]).toMatchObject({ revealed: true });
    expect(await assetCount()).toBe(before);
    await setFog(GM, { fog: halfFog, playerImage: png(800, 600) });
  });

  it('a GM’s ping in the fog reaches GMs only; in the clear, everyone; a player’s ping always everyone', async () => {
    env.clock.now = new Date(env.clock.now.getTime() + 60_000);
    expect(await ping(GM, 0.2, 0.5)).toEqual({ delivered: true });
    expect(env.realtime.published.at(-1)).toMatchObject({
      channel: `campaign:${campaignId}:gm`,
      event: { type: 'map.ping', siteId: hollow.siteId, x: 0.2, y: 0.5 },
    });
    await ping(GM, 0.8, 0.5);
    expect(env.realtime.published.at(-1)?.channel).toBe(`campaign:${campaignId}`);
    await ping(PIP, 0.2, 0.5);
    expect(env.realtime.published.at(-1)?.channel).toBe(`campaign:${campaignId}`);
    // Off the picture: dropped.
    expect(await ping(PIP, 1.5, 0.5)).toEqual({ delivered: false });
  });

  it('players cannot ping a map they cannot open; GMs ping an unshared map for GMs only', async () => {
    env.clock.now = new Date(env.clock.now.getTime() + 60_000);
    await call(router.sites.updateLocation, { ...hollow, shared: false }, as(GM));
    expect(await ping(PIP, 0.8, 0.5)).toEqual({ delivered: false });
    await ping(GM, 0.8, 0.5);
    expect(env.realtime.published.at(-1)?.channel).toBe(`campaign:${campaignId}:gm`);
    await expectError(ping(OUTSIDER, 0.8, 0.5), 'NOT_FOUND');
    await call(router.sites.updateLocation, { ...hollow, shared: true }, as(GM));
  });

  it('replacing the picture drops the fogged copy until a new one is sent; clearing the fog shows the original', async () => {
    await call(router.sites.setLocationImage, { ...hollow, file: png(800, 600) }, as(GM));
    const waiting = await call(router.sites.location, hollow, as(PIP));
    expect(waiting.imageUrl).toBeNull();
    expect(waiting.fog?.hidden).toBe(halfFog);

    const before = await assetCount();
    const clear = await setFog(GM, { fog: null });
    expect(clear.fog).toBeNull();
    const seen = await call(router.sites.location, hollow, as(PIP));
    expect(seen.imageUrl).toBe(clear.imageUrl);
    expect(await assetCount()).toBe(before);
  });

  it('deleting the site deletes the original and the fogged copy', async () => {
    await setFog(GM, { fog: halfFog, playerImage: png(800, 600) });
    const before = await assetCount();
    await call(router.sites.delete, hollow, as(GM));
    expect(await assetCount()).toBe(before - 2);
  });
});
