import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { axialToPixel } from '@mausritter/rules';
import { router, readMapAsset } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OUTSIDER = 'outsider';
const SECRET = 'GM-ONLY-MARKER';
let campaignId = '';
let hidden = { x: 0, y: 0 };
let hiddenHex = { q: 0, r: 0 };

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const png = () => new File([PNG], 'sketch.png', { type: 'image/png' });

const as = (userId: string | null) => ({ context: env.ctx(userId) });
const authed = (userId: string) => ({ ...env.ctx(userId), userId });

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

const playerObjects = async () => (await call(router.map.get, { campaignId }, as(PIP))).objects;

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Annotated' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
  const map = await call(router.map.generate, { campaignId, seed: 'pins' }, as(GM));
  const h = map.hexes.find((x) => !x.revealed)!;
  hiddenHex = { q: h.q, r: h.r };
  hidden = axialToPixel(hiddenHex, 1);
});
afterAll(async () => env.handle.close());

describe('markers', () => {
  it('only GMs annotate; outsiders and anonymous users are refused', async () => {
    await expectError(
      call(router.map.addMarker, { campaignId, x: 0, y: 0, icon: 'pin' }, as(PIP)),
      'FORBIDDEN',
    );
    await expectError(
      call(router.map.addMarker, { campaignId, x: 0, y: 0, icon: 'pin' }, as(OUTSIDER)),
      'NOT_FOUND',
    );
    await expectError(
      call(router.map.addMarker, { campaignId, x: 0, y: 0, icon: 'pin' }, as(null)),
      'UNAUTHORIZED',
    );
  });

  it('players see shown markers on revealed hexes only; GM-only markers never reach them', async () => {
    await call(
      router.map.addMarker,
      { campaignId, x: 0.1, y: 0.1, icon: 'party', label: 'We are here', visibility: 'all' },
      as(GM),
    );
    await call(router.map.addMarker, { campaignId, x: 0, y: 0, icon: 'danger', label: SECRET }, as(GM));
    const gmMap = await call(
      router.map.addMarker,
      { campaignId, ...hidden, icon: 'treasure', label: 'Buried cheese', visibility: 'all' },
      as(GM),
    );
    expect(gmMap.objects).toHaveLength(3);

    const seen = await playerObjects();
    expect(seen.map((o) => o.label)).toEqual(['We are here']);
    expect(JSON.stringify(await call(router.map.get, { campaignId }, as(PIP)))).not.toContain(SECRET);

    await call(router.map.setRevealed, { campaignId, hexes: [hiddenHex], revealed: true }, as(GM));
    expect((await playerObjects()).map((o) => o.label).sort()).toEqual(['Buried cheese', 'We are here']);
    await call(router.map.setRevealed, { campaignId, hexes: [hiddenHex], revealed: false }, as(GM));
  });

  it('moving a shown marker onto a hidden hex removes it for players and tells them', async () => {
    const marker = (await call(router.map.get, { campaignId }, as(GM))).objects.find(
      (o) => o.label === 'We are here',
    )!;
    env.realtime.published.length = 0;
    await call(
      router.map.updateObject,
      { campaignId, objectId: marker.id, expectedVersion: marker.version, ...hidden },
      as(GM),
    );
    expect(await playerObjects()).toEqual([]);
    expect(
      env.realtime.published.some(
        (p) => p.channel === `campaign:${campaignId}` && p.event.type === 'map.updated',
      ),
    ).toBe(true);
    await expectError(
      call(
        router.map.updateObject,
        { campaignId, objectId: marker.id, expectedVersion: marker.version, x: 0, y: 0 },
        as(GM),
      ),
      'VERSION_CONFLICT',
    );
  });
});

describe('images (ADR 0012)', () => {
  let imageId = '';
  let assetId = '';

  it('uploads and places an image in one step; the bytes decide the type', async () => {
    const map = await call(router.map.addImage, { campaignId, file: png(), x: 0, y: 0, width: 2 }, as(GM));
    const image = map.objects.find((o) => o.kind === 'image')!;
    expect(image.image).toMatchObject({ width: 2, height: 2 });
    expect(image.image!.url).toMatch(new RegExp(`^/api/assets/${campaignId}/[0-9a-f-]{36}$`));
    imageId = image.id;
    assetId = image.image!.url.split('/').pop()!;

    const fake = new File([Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')], 'evil.png', {
      type: 'image/png',
    });
    await expectError(call(router.map.addImage, { campaignId, file: fake, x: 0, y: 0 }, as(GM)), 'MAP_RULE', {
      rule: 'BAD_IMAGE',
    });
    await expectError(
      call(router.map.addImage, { campaignId, file: png(), x: 0, y: 0 }, as(PIP)),
      'FORBIDDEN',
    );
  });

  it('serves images to GMs, and to players only once shown on a revealed hex', async () => {
    expect((await readMapAsset(authed(GM), campaignId, assetId)).contentType).toBe('image/png');
    await expectError(readMapAsset(authed(PIP), campaignId, assetId), 'NOT_FOUND');
    await expectError(readMapAsset(authed(OUTSIDER), campaignId, assetId), 'NOT_FOUND');

    const image = (await call(router.map.get, { campaignId }, as(GM))).objects.find((o) => o.id === imageId)!;
    await call(
      router.map.updateObject,
      { campaignId, objectId: imageId, expectedVersion: image.version, visibility: 'all' },
      as(GM),
    );
    const served = await readMapAsset(authed(PIP), campaignId, assetId);
    expect(Buffer.from(served.data).equals(PNG)).toBe(true);
  });

  it('enforces the per-campaign image quota', async () => {
    for (let i = 1; i < 20; i++)
      await call(router.map.addImage, { campaignId, file: png(), x: 0, y: 0 }, as(GM));
    await expectError(
      call(router.map.addImage, { campaignId, file: png(), x: 0, y: 0 }, as(GM)),
      'MAP_RULE',
      {
        rule: 'QUOTA_EXCEEDED',
      },
    );
  });

  it('deleting an image deletes its stored bytes', async () => {
    await call(router.map.deleteObject, { campaignId, objectId: imageId }, as(GM));
    await expectError(readMapAsset(authed(GM), campaignId, assetId), 'NOT_FOUND');
    // One slot is free again.
    await call(router.map.addImage, { campaignId, file: png(), x: 0, y: 0 }, as(GM));
  });
});
