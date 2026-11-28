import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call } from '@orpc/server';
import { eq, sql } from 'drizzle-orm';
import { router, readMapAsset } from '../../src';
import { MemoryBlobStore } from '../../src/assets/blobs';
import { sweepTombstones } from '../../src/assets/store';
import { asset, blobTombstone } from '../../src/db/schema';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const blobs = new MemoryBlobStore();
let campaignId = '';

/** Every request in this file runs with object storage configured (ADR 0016). */
const ctx = (userId: string | null) => ({ ...env.ctx(userId), blobs });
const as = (userId: string | null) => ({ context: ctx(userId) });

function png(width: number, height: number): File {
  const b = new Uint8Array(64);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return new File([b], 'p.png', { type: 'image/png' });
}

const tombstones = async () => (await env.handle.db.select().from(blobTombstone)).map((t) => t.key);
/** Tombstones are swept only after a minute; age them instead of waiting. */
const ageTombstones = () =>
  env.handle.db.update(blobTombstone).set({ createdAt: sql`now() - interval '2 minutes'` });

beforeAll(async () => {
  env = await setupTestDb();
  await env.addUser(GM, 'Gemma');
  await env.addUser(PIP, 'Pip');
  campaignId = (await call(router.campaign.create, { name: 'Bucket' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
});
afterAll(async () => env.handle.close());

describe('object storage for images', () => {
  let ratId = '';
  let key = '';

  it('stores new image bytes in object storage, not in Postgres, and serves them back', async () => {
    const rat = await call(router.character.createCreature, { campaignId, creatureKey: 'rat' }, as(GM));
    ratId = rat.id;
    const sheet = await call(
      router.character.setPortrait,
      { campaignId, characterId: rat.id, file: png(480, 600) },
      as(GM),
    );
    const assetId = sheet.portraitUrl!.split('/').at(-1)!;
    const [row] = await env.handle.db.select().from(asset).where(eq(asset.id, assetId));
    expect(row?.data).toBeNull();
    key = row!.storageKey!;
    expect(key).toMatch(new RegExp(`^${campaignId}/[0-9a-f-]{36}$`));
    expect(blobs.objects.get(key)?.contentType).toBe('image/png');

    const served = await readMapAsset({ ...ctx(GM), userId: GM }, campaignId, assetId);
    expect([...served.data]).toEqual([...blobs.objects.get(key)!.bytes]);
  });

  it('deleting an asset leaves a tombstone in the same transaction; a later upload sweeps the object away', async () => {
    await call(router.character.removePortrait, { campaignId, characterId: ratId }, as(GM));
    expect(await tombstones()).toEqual([key]);
    expect(blobs.objects.has(key)).toBe(true); // not yet: the delete might still have rolled back

    await ageTombstones();
    await call(router.character.setPortrait, { campaignId, characterId: ratId, file: png(10, 10) }, as(GM));
    expect(blobs.objects.has(key)).toBe(false);
    expect(await tombstones()).toEqual([]);
  });

  it('fresh tombstones are left alone by the sweep', async () => {
    await call(router.character.removePortrait, { campaignId, characterId: ratId }, as(GM));
    expect(await sweepTombstones(env.handle.db, blobs)).toBe(0);
    await ageTombstones();
    expect(await sweepTombstones(env.handle.db, blobs)).toBe(1);
  });

  it('deleting a whole campaign tombstones its objects too (cascade)', async () => {
    const rat = await call(router.character.createCreature, { campaignId, creatureKey: 'rat' }, as(GM));
    await call(router.character.setPortrait, { campaignId, characterId: rat.id, file: png(20, 20) }, as(GM));
    const keys = [...blobs.objects.keys()];
    expect(keys).toHaveLength(1);
    await call(router.campaign.delete, { campaignId }, as(GM));
    expect(await tombstones()).toEqual(keys);
    await ageTombstones();
    await sweepTombstones(env.handle.db, blobs);
    expect(blobs.objects.size).toBe(0);
  });

  it('images saved in Postgres before object storage was switched on still load', async () => {
    const other = (await call(router.campaign.create, { name: 'Old' }, { context: env.ctx(GM) })).id;
    const rat = await call(
      router.character.createCreature,
      { campaignId: other, creatureKey: 'rat' },
      {
        context: env.ctx(GM),
      },
    );
    const sheet = await call(
      router.character.setPortrait,
      { campaignId: other, characterId: rat.id, file: png(30, 30) },
      { context: env.ctx(GM) },
    );
    const assetId = sheet.portraitUrl!.split('/').at(-1)!;
    const served = await readMapAsset({ ...ctx(GM), userId: GM }, other, assetId);
    expect(served.contentType).toBe('image/png');
  });
});
