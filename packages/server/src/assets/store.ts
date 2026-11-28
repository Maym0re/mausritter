import { createHash } from 'node:crypto';
import { and, count, eq, sum } from 'drizzle-orm';
import type { Db, Tx } from '../db/client';
import { asset, mapObject } from '../db/schema';

type Conn = Db | Tx;

/**
 * Asset-store port (ADR 0012). This adapter keeps bytes in Postgres; an object-storage adapter (R2) can replace
 * these functions without changes to the map module.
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
): Promise<StoredAsset> {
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
      data: input.bytes,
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

export async function getAsset(conn: Conn, campaignId: string, id: string) {
  const [row] = await conn
    .select({
      data: asset.data,
      contentType: asset.contentType,
      sha256: asset.sha256,
      byteSize: asset.byteSize,
    })
    .from(asset)
    .where(and(eq(asset.id, id), eq(asset.campaignId, campaignId)))
    .limit(1);
  return row ?? null;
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
