import { and, eq, inArray, ne } from 'drizzle-orm';
import {
  MAP_QUOTAS,
  campaignChannel,
  type LocationDto,
  type LocationSummaryDto,
} from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import type { Db, Tx } from '../../db/client';
import { adventureSite, asset, character, siteLocation, siteToken, type LocationPin } from '../../db/schema';
import { sniffImage } from '../../assets/image';
import { deleteAsset, putAsset } from '../../assets/store';
import { fail } from '../../errors';
import { findMember } from '../campaigns/repo';
import { can, type Member } from '../campaigns/policy';
import { canCharacter } from '../characters/policy';
import { portraitUrl } from '../characters/projections';

type Conn = Db | Tx;
type Ref = { campaignId: string; siteId: string };
type Point = { x: number; y: number };

/**
 * Location maps for adventure sites (docs/design/tabletop.md). The GM uploads a map image, pins rooms on it and
 * reveals them one by one; once the map is shared, players open it, see the revealed rooms' numbers, and move
 * their own mice on it. A site's prep (room types, details, notes) never reaches players through it.
 */

async function requireMember(ctx: AuthedCtx, conn: Conn, campaignId: string): Promise<Member> {
  return (await findMember(conn, campaignId, ctx.userId)) ?? fail('NOT_FOUND');
}

async function notify(ctx: AuthedCtx, ref: Ref, audience: 'all' | 'gm') {
  try {
    await ctx.realtime.publish(campaignChannel(ref.campaignId, audience), {
      type: 'location.changed',
      campaignId: ref.campaignId,
      siteId: ref.siteId,
    });
  } catch (e) {
    console.error('realtime publish failed', { campaignId: ref.campaignId, error: String(e) });
  }
}

async function loadRow(conn: Conn, ref: Ref, lock = false) {
  const query = conn
    .select({
      siteId: adventureSite.id,
      name: adventureSite.name,
      document: adventureSite.document,
      location: siteLocation,
      width: asset.width,
      height: asset.height,
    })
    .from(adventureSite)
    .leftJoin(siteLocation, eq(siteLocation.siteId, adventureSite.id))
    .leftJoin(asset, eq(asset.id, siteLocation.assetId))
    .where(and(eq(adventureSite.id, ref.siteId), eq(adventureSite.campaignId, ref.campaignId)))
    .limit(1);
  const [row] = lock ? await query.for('update', { of: adventureSite }) : await query;
  return row ?? fail('NOT_FOUND');
}

async function project(conn: Conn, ref: Ref, member: Member): Promise<LocationDto> {
  const row = await loadRow(conn, ref);
  const isGm = can.editCampaign(member);
  const loc = row.location;
  if (!loc || (!isGm && !loc.shared)) return fail('NOT_FOUND');
  const rooms = row.document.rooms.map((room, index) => {
    const pin = loc.pins[index] ?? null;
    return {
      index,
      type: isGm ? room.type : null,
      pin: pin ? { x: pin.x, y: pin.y } : null,
      revealed: pin?.revealed ?? false,
    };
  });
  const mice = await conn
    .select({
      id: character.id,
      name: character.name,
      ownerUserId: character.ownerUserId,
      campaignId: character.campaignId,
      portraitAssetId: character.portraitAssetId,
      x: siteToken.x,
      y: siteToken.y,
    })
    .from(character)
    .leftJoin(siteToken, and(eq(siteToken.characterId, character.id), eq(siteToken.siteId, ref.siteId)))
    .where(
      and(
        eq(character.campaignId, ref.campaignId),
        eq(character.kind, 'mouse'),
        ne(character.status, 'dead'),
      ),
    )
    .orderBy(character.createdAt);
  return {
    siteId: row.siteId,
    name: row.name,
    imageUrl: `/api/assets/${ref.campaignId}/${loc.assetId}`,
    aspect: row.width && row.height ? row.height / row.width : 0.75,
    shared: loc.shared,
    rooms: isGm ? rooms : rooms.filter((r) => r.revealed && r.pin),
    tokens: mice.map((m) => ({
      characterId: m.id,
      name: m.name,
      portraitUrl: portraitUrl(m),
      position: m.x === null || m.y === null ? null : { x: m.x, y: m.y },
      canMove: canCharacter.edit(member, m),
    })),
    version: loc.version,
  };
}

// ---------- Queries

export async function listLocations(
  ctx: AuthedCtx,
  input: { campaignId: string },
): Promise<LocationSummaryDto[]> {
  const member = await requireMember(ctx, ctx.db, input.campaignId);
  const rows = await ctx.db
    .select({ siteId: adventureSite.id, name: adventureSite.name, shared: siteLocation.shared })
    .from(siteLocation)
    .innerJoin(adventureSite, eq(adventureSite.id, siteLocation.siteId))
    .where(eq(adventureSite.campaignId, input.campaignId))
    .orderBy(adventureSite.name);
  return can.editCampaign(member) ? rows : rows.filter((r) => r.shared);
}

export async function getLocation(ctx: AuthedCtx, ref: Ref): Promise<LocationDto> {
  return project(ctx.db, ref, await requireMember(ctx, ctx.db, ref.campaignId));
}

// ---------- GM commands

async function gmLocationChange(
  ctx: AuthedCtx,
  ref: Ref,
  fn: (
    tx: Tx,
    row: Awaited<ReturnType<typeof loadRow>>,
  ) => Promise<{ wasShared: boolean; isShared: boolean }>,
): Promise<LocationDto> {
  const member = await requireMember(ctx, ctx.db, ref.campaignId);
  if (!can.editCampaign(member)) fail('FORBIDDEN');
  const seen = await ctx.db.transaction(async (tx) => fn(tx, await loadRow(tx, ref, true)));
  await notify(ctx, ref, seen.wasShared || seen.isShared ? 'all' : 'gm');
  return project(ctx.db, ref, member);
}

/** Upload (or replace) the map image. Room pins stay where they were, so a cleaner redraw keeps the layout. */
export async function setLocationImage(ctx: AuthedCtx, input: Ref & { file: File }): Promise<LocationDto> {
  const bytes = new Uint8Array(await input.file.arrayBuffer());
  const info = sniffImage(bytes);
  if (
    !info ||
    bytes.byteLength > MAP_QUOTAS.imageBytes ||
    Math.max(info.width, info.height) > MAP_QUOTAS.imageMaxSide
  )
    fail('SITE_RULE', { rule: 'BAD_IMAGE' });
  return gmLocationChange(ctx, input, async (tx, row) => {
    const stored = await putAsset(tx, {
      campaignId: input.campaignId,
      uploaderUserId: ctx.userId,
      contentType: info!.contentType,
      width: info!.width,
      height: info!.height,
      bytes,
    });
    const old = row.location;
    if (old) {
      await tx
        .update(siteLocation)
        .set({ assetId: stored.id, version: old.version + 1, updatedAt: ctx.now() })
        .where(eq(siteLocation.siteId, row.siteId));
      await deleteAsset(tx, old.assetId);
    } else {
      await tx.insert(siteLocation).values({ siteId: row.siteId, assetId: stored.id, updatedAt: ctx.now() });
    }
    return { wasShared: old?.shared ?? false, isShared: old?.shared ?? false };
  });
}

export async function removeLocation(ctx: AuthedCtx, input: Ref): Promise<{ ok: true }> {
  const member = await requireMember(ctx, ctx.db, input.campaignId);
  if (!can.editCampaign(member)) fail('FORBIDDEN');
  const wasShared = await ctx.db.transaction(async (tx) => {
    const row = await loadRow(tx, input, true);
    if (!row.location) return fail('SITE_RULE', { rule: 'NO_LOCATION' });
    // The location row goes with its image (on delete cascade).
    await deleteAsset(tx, row.location.assetId);
    await tx.delete(siteToken).where(eq(siteToken.siteId, row.siteId));
    return row.location.shared;
  });
  await notify(ctx, input, wasShared ? 'all' : 'gm');
  return { ok: true };
}

export async function updateLocation(
  ctx: AuthedCtx,
  input: Ref & { shared?: boolean; room?: { index: number; pin?: Point | null; revealed?: boolean } },
): Promise<LocationDto> {
  return gmLocationChange(ctx, input, async (tx, row) => {
    const loc = row.location ?? fail('SITE_RULE', { rule: 'NO_LOCATION' });
    const pins: Array<LocationPin | null> = [...loc.pins];
    if (input.room) {
      const { index, pin, revealed } = input.room;
      if (index >= row.document.rooms.length) fail('SITE_RULE', { rule: 'ROOM_NOT_FOUND' });
      while (pins.length <= index) pins.push(null);
      const current = pins[index] ?? null;
      if (pin === null) pins[index] = null;
      else if (pin) pins[index] = { x: pin.x, y: pin.y, revealed: current?.revealed ?? false };
      // Only a placed room can be revealed: there is nothing to show players otherwise.
      if (revealed !== undefined && pins[index]) pins[index] = { ...pins[index]!, revealed };
    }
    const shared = input.shared ?? loc.shared;
    await tx
      .update(siteLocation)
      .set({ pins, shared, version: loc.version + 1, updatedAt: ctx.now() })
      .where(eq(siteLocation.siteId, row.siteId));
    return { wasShared: loc.shared, isShared: shared };
  });
}

// ---------- Tokens

/** A mouse's player or a GM moves it on the map (`null` takes it off). Players only on a shared map. */
export async function moveLocationToken(
  ctx: AuthedCtx,
  input: Ref & { characterId: string; position: Point | null },
): Promise<LocationDto> {
  const member = await requireMember(ctx, ctx.db, input.campaignId);
  const shared = await ctx.db.transaction(async (tx) => {
    const row = await loadRow(tx, input);
    if (!row.location || (!can.editCampaign(member) && !row.location.shared)) return fail('NOT_FOUND');
    const [mouse] = await tx
      .select({ id: character.id, ownerUserId: character.ownerUserId })
      .from(character)
      .where(
        and(
          eq(character.id, input.characterId),
          eq(character.campaignId, input.campaignId),
          eq(character.kind, 'mouse'),
          ne(character.status, 'dead'),
        ),
      )
      .limit(1);
    if (!mouse) return fail('NOT_FOUND');
    if (!canCharacter.edit(member, mouse)) fail('FORBIDDEN');
    if (input.position === null) {
      await tx
        .delete(siteToken)
        .where(and(eq(siteToken.siteId, row.siteId), eq(siteToken.characterId, mouse.id)));
    } else {
      const { x, y } = input.position;
      await tx
        .insert(siteToken)
        .values({ siteId: row.siteId, characterId: mouse.id, x, y, updatedAt: ctx.now() })
        .onConflictDoUpdate({
          target: [siteToken.siteId, siteToken.characterId],
          set: { x, y, updatedAt: ctx.now() },
        });
    }
    return row.location.shared;
  });
  await notify(ctx, input, shared ? 'all' : 'gm');
  return project(ctx.db, input, member);
}

// ---------- Hooks for the rest of the sites module and the asset route

/** Keeps pins aligned with rooms when a room is removed. */
export async function dropRoomPin(tx: Tx, siteId: string, index: number) {
  const [loc] = await tx.select().from(siteLocation).where(eq(siteLocation.siteId, siteId)).limit(1);
  if (!loc || index >= loc.pins.length) return;
  await tx
    .update(siteLocation)
    .set({ pins: loc.pins.filter((_, i) => i !== index), version: loc.version + 1 })
    .where(eq(siteLocation.siteId, siteId));
}

/** Deletes a site's map image before the site goes (the location row would otherwise leave it behind). */
export async function dropLocationImages(tx: Tx, siteIds: string[]) {
  if (!siteIds.length) return;
  const rows = await tx
    .select({ assetId: siteLocation.assetId })
    .from(siteLocation)
    .where(inArray(siteLocation.siteId, siteIds));
  for (const { assetId } of rows) await deleteAsset(tx, assetId);
}

/** Whether an asset is the image of a location map players may open. */
export async function isSharedLocationAsset(conn: Conn, campaignId: string, assetId: string) {
  const [row] = await conn
    .select({ shared: siteLocation.shared })
    .from(siteLocation)
    .innerJoin(adventureSite, eq(adventureSite.id, siteLocation.siteId))
    .where(and(eq(adventureSite.campaignId, campaignId), eq(siteLocation.assetId, assetId)))
    .limit(1);
  return row?.shared === true;
}
