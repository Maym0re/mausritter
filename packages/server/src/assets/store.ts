import { createHash, randomUUID } from 'node:crypto';
import { and, count, eq, inArray, lt, sql, sum } from 'drizzle-orm';
import type { Db, Tx } from '../db/client';
import { asset, blobTombstone, mapObject } from '../db/schema';
import type { BlobStore } from './blobs';

type Conn = Db | Tx;

/**
 * Asset store (ADR 0012, ADR 0016). Metadata always lives in the `asset` table. The bytes go to object storage
 * when a BlobStore is configured, otherwise into the row itself; both kinds can coexist, so switching storage on
 * needs no data copy (old images keep loading from Postgres).
 */
export type StoredAsset = {
  id: string;
  contentType: string;
  width: number;
  height: number;
  byteSize: number;
};

export async function putAsset(
  tx: Tx,
  input: {
    campaignId: string;
    uploaderUserId: string;
    contentType: string;
    width: number;
    height: number;
    bytes: Uint8Array;
  },
  blobs?: BlobStore,
): Promise<StoredAsset> {
  // Upload first: if the transaction then fails, the object is left over (rare, harmless), never a row without bytes.
  const storageKey = blobs ? `${input.campaignId}/${randomUUID()}` : null;
  if (blobs && storageKey) {
    await blobs.put(storageKey, input.bytes, input.contentType);
    await sweepTombstones(tx, blobs);
  }
  const [row] = await tx
    .insert(asset)
    .values({
      campaignId: input.campaignId,
      uploaderUserId: input.uploaderUserId,
      contentType: input.contentType,
      width: input.width,
      height: input.height,
      byteSize: input.bytes.byteLength,
      sha256: createHash('sha256').update(input.bytes).digest('hex'),
      data: storageKey ? null : input.bytes,
      storageKey,
    })
    .returning({
      id: asset.id,
      contentType: asset.contentType,
      width: asset.width,
      height: asset.height,
      byteSize: asset.byteSize,
    });
  return row!;
}

export async function getAsset(
  conn: Conn,
  campaignId: string,
  id: string,
  blobs?: BlobStore,
): Promise<{ data: Uint8Array; contentType: string; sha256: string; byteSize: number } | null> {
  const [row] = await conn
    .select({
      data: asset.data,
      storageKey: asset.storageKey,
      contentType: asset.contentType,
      sha256: asset.sha256,
      byteSize: asset.byteSize,
    })
    .from(asset)
    .where(and(eq(asset.id, id), eq(asset.campaignId, campaignId)))
    .limit(1);
  if (!row) return null;
  const { storageKey, data, ...meta } = row;
  if (data) return { ...meta, data };
  if (!storageKey || !blobs) {
    console.error('asset bytes unavailable', {
      id,
      storage: storageKey ? 'object storage not configured' : 'none',
    });
    return null;
  }
  const bytes = await blobs.get(storageKey);
  return bytes ? { ...meta, data: bytes } : null;
}

/**
 * Deletes objects whose asset rows are gone (the trigger in migration 0022 records them). Only tombstones older
 * than a minute, so an object deleted in a transaction that is still open (and might roll back) is never touched.
 */
export async function sweepTombstones(conn: Conn, blobs: BlobStore, limit = 20): Promise<number> {
  const due = await conn
    .select({ key: blobTombstone.key })
    .from(blobTombstone)
    .where(lt(blobTombstone.createdAt, sql`now() - interval '1 minute'`))
    .limit(limit);
  const done: string[] = [];
  for (const { key } of due) {
    try {
      await blobs.delete(key);
      done.push(key);
    } catch (e) {
      console.error('object delete failed', { key, error: String(e) });
    }
  }
  if (done.length) await conn.delete(blobTombstone).where(inArray(blobTombstone.key, done));
  return done.length;
}

export async function deleteAsset(tx: Tx, id: string) {
  await tx.delete(asset).where(eq(asset.id, id));
}

/** Count and total size of the images placed on a campaign's map, for the map quota. */
export async function assetUsage(
  conn: Conn,
  campaignId: string,
  mapId: string,
): Promise<{ count: number; bytes: number }> {
  const [row] = await conn
    .select({ count: count(), bytes: sum(asset.byteSize) })
    .from(asset)
    .innerJoin(mapObject, and(eq(mapObject.assetId, asset.id), eq(mapObject.mapId, mapId)))
    .where(eq(asset.campaignId, campaignId));
  return { count: row?.count ?? 0, bytes: Number(row?.bytes ?? 0) };
}
