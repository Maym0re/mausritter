import { randomUUID } from 'node:crypto';
import { and, eq, inArray, ne, or } from 'drizzle-orm';
import {
  cryptoRng,
  frontier,
  generateHexContent,
  generateHexcrawl,
  generateSettlement as rulesGenerateSettlement,
  hexKey,
  pixelToAxial,
  rollLandmark,
  rollLandmarkDetail,
  rollTerrain,
  type GeneratedSettlement,
  type srd,
} from '@mausritter/rules';
import {
  campaignChannel,
  type CampaignEvent,
  MAP_FILE_FORMAT,
  MAP_QUOTAS,
  type MapFile,
  type HexDto,
  type MapDto,
  type MapObjectDto,
  type MapTokenDto,
  type SettlementDto,
} from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import type { Db, Tx } from '../../db/client';
import {
  asset,
  campaign,
  character,
  hex,
  hexMap,
  mapObject,
  mapToken,
  settlement,
  user,
} from '../../db/schema';
import { portraitUrl } from '../characters/projections';
import { isShownAsset } from '../cards/service';
import { isSharedLocationAsset, locationPingAudience } from '../sites/location';
import { allowPing } from './ping-limit';
import { canCharacter } from '../characters/policy';
import { sniffImage } from '../../assets/image';
import { assetUsage, deleteAsset, getAsset, putAsset } from '../../assets/store';
import { fail } from '../../errors';
import { appendLog, findMember, lockCampaign } from '../campaigns/repo';
import { can, type Member } from '../campaigns/policy';

type Terrain = srd.Terrain;
type HexRow = typeof hex.$inferSelect;
type SettlementRow = typeof settlement.$inferSelect;
type MapRow = typeof hexMap.$inferSelect;
type Coord = { q: number; r: number };

/**
 * Hexcrawl map (docs/rebuild/07). Fog of war is a server projection: players only ever receive revealed hexes,
 * settlements on revealed hexes, and no GM notes (audit H1).
 */

// ---------- Projections

function toSettlementDto(row: SettlementRow, isGm: boolean): SettlementDto {
  return {
    id: row.id,
    name: row.name,
    size: row.size as SettlementDto['size'],
    sizeLabel: row.sizeLabel,
    governance: row.governance,
    inhabitants: row.inhabitants,
    features: row.features,
    industries: row.industries,
    event: row.event,
    tavern: row.tavern ?? null,
    notes: row.notes,
    gmNotes: isGm ? row.gmNotes : null,
  };
}

function toHexDto(row: HexRow, isGm: boolean): HexDto {
  return {
    q: row.q,
    r: row.r,
    terrain: row.terrain as Terrain,
    name: row.name,
    landmark: row.landmark,
    detail: row.detail,
    settlementId: row.settlementId,
    revealed: isGm ? row.revealed : true,
    difficult: row.difficult,
    playerNotes: row.playerNotes,
    gmNotes: isGm ? row.gmNotes : null,
    version: row.version,
  };
}

async function loadMap(ctx: AuthedCtx, campaignId: string, member: Member): Promise<MapDto> {
  const isGm = can.editCampaign(member);
  const [map] = await ctx.db.select().from(hexMap).where(eq(hexMap.campaignId, campaignId)).limit(1);
  if (!map)
    return {
      role: member.role,
      exists: false,
      seed: null,
      hexes: [],
      settlements: [],
      objects: [],
      party: null,
      tokens: [],
    };
  const rows = await ctx.db
    .select()
    .from(hex)
    .where(isGm ? eq(hex.mapId, map.id) : and(eq(hex.mapId, map.id), eq(hex.revealed, true)));
  const settlementIds = rows.map((h) => h.settlementId).filter((id): id is string => id !== null);
  const settlements = isGm
    ? await ctx.db.select().from(settlement).where(eq(settlement.campaignId, campaignId))
    : settlementIds.length
      ? await ctx.db.select().from(settlement).where(inArray(settlement.id, settlementIds))
      : [];
  const party = await partyFor(ctx, campaignId, rows, isGm);
  return {
    role: member.role,
    exists: true,
    seed: isGm ? map.seed : null,
    hexes: rows.map((h) => toHexDto(h, isGm)),
    settlements: settlements.map((s) => toSettlementDto(s, isGm)),
    objects: await loadObjects(ctx.db, campaignId, map.id, isGm),
    party,
    tokens: await loadTokens(ctx.db, campaignId, map.id, member, {
      revealed: new Set(rows.filter((h) => h.revealed).map(hexKey)),
      partyVisible: party !== null,
    }),
  };
}

/** The party's hex; players only learn it when that hex is revealed to them (it normally is). */
async function partyFor(ctx: AuthedCtx, campaignId: string, visibleHexes: HexRow[], isGm: boolean) {
  const [row] = await ctx.db
    .select({ q: campaign.partyQ, r: campaign.partyR })
    .from(campaign)
    .where(eq(campaign.id, campaignId))
    .limit(1);
  if (!row || row.q === null || row.r === null) return null;
  if (!isGm && !visibleHexes.some((h) => h.q === row.q && h.r === row.r)) return null;
  return { q: row.q, r: row.r };
}

// ---------- Annotations (markers and images, ADR 0012)

type ObjectRow = typeof mapObject.$inferSelect;
type ObjectWithAsset = { obj: ObjectRow; assetWidth: number | null; assetHeight: number | null };

/** The hex an annotation sits on (positions are in hex units). */
const hexAt = (x: number, y: number) => hexKey(pixelToAxial(x, y, 1));

async function revealedKeys(conn: Db | Tx, mapId: string): Promise<Set<string>> {
  const rows = await conn
    .select({ q: hex.q, r: hex.r })
    .from(hex)
    .where(and(eq(hex.mapId, mapId), eq(hex.revealed, true)));
  return new Set(rows.map(hexKey));
}

/** Players see an annotation only when it is shown to all and sits on a revealed hex (fog of war). */
const playerCanSee = (o: Pick<ObjectRow, 'visibility' | 'x' | 'y'>, revealed: Set<string>) =>
  o.visibility === 'all' && revealed.has(hexAt(o.x, o.y));

async function selectObjects(conn: Db | Tx, mapId: string): Promise<ObjectWithAsset[]> {
  return conn
    .select({ obj: mapObject, assetWidth: asset.width, assetHeight: asset.height })
    .from(mapObject)
    .leftJoin(asset, eq(asset.id, mapObject.assetId))
    .where(eq(mapObject.mapId, mapId))
    .orderBy(mapObject.createdAt);
}

function toObjectDto({ obj, assetWidth, assetHeight }: ObjectWithAsset, campaignId: string): MapObjectDto {
  const width = obj.width ?? 0;
  return {
    id: obj.id,
    kind: obj.kind as MapObjectDto['kind'],
    x: obj.x,
    y: obj.y,
    visibility: obj.visibility as MapObjectDto['visibility'],
    icon: (obj.icon as MapObjectDto['icon']) ?? null,
    label: obj.label,
    image:
      obj.kind === 'image' && obj.assetId && assetWidth && assetHeight
        ? {
            url: `/api/assets/${campaignId}/${obj.assetId}`,
            width,
            height: (width * assetHeight) / assetWidth,
          }
        : null,
    version: obj.version,
  };
}

async function loadObjects(
  conn: Db | Tx,
  campaignId: string,
  mapId: string,
  isGm: boolean,
): Promise<MapObjectDto[]> {
  const rows = await selectObjects(conn, mapId);
  const revealed = isGm ? null : await revealedKeys(conn, mapId);
  return rows.filter((r) => isGm || playerCanSee(r.obj, revealed!)).map((r) => toObjectDto(r, campaignId));
}

// ---------- Mouse tokens (docs/design/tabletop.md)

/** Mice on the map: living mice of the campaign. Dead mice leave the map. */
const onMap = (campaignId: string) =>
  and(eq(character.campaignId, campaignId), eq(character.kind, 'mouse'), ne(character.status, 'dead'));

/**
 * Players see a mouse with the party only when they can see the party, and a mouse that split off only on a
 * revealed hex, so a token never gives away a hidden hex.
 */
async function loadTokens(
  conn: Db | Tx,
  campaignId: string,
  mapId: string,
  member: Member,
  seen: { revealed: Set<string>; partyVisible: boolean },
): Promise<MapTokenDto[]> {
  const isGm = can.editCampaign(member);
  const rows = await conn
    .select({
      id: character.id,
      name: character.name,
      ownerUserId: character.ownerUserId,
      campaignId: character.campaignId,
      portraitAssetId: character.portraitAssetId,
      x: mapToken.x,
      y: mapToken.y,
    })
    .from(character)
    .leftJoin(mapToken, and(eq(mapToken.characterId, character.id), eq(mapToken.mapId, mapId)))
    .where(onMap(campaignId))
    .orderBy(character.createdAt);
  return rows
    .filter((r) =>
      isGm ? true : r.x === null || r.y === null ? seen.partyVisible : seen.revealed.has(hexAt(r.x, r.y)),
    )
    .map((r) => ({
      characterId: r.id,
      name: r.name,
      portraitUrl: portraitUrl(r),
      position: r.x === null || r.y === null ? null : { x: r.x, y: r.y },
      canMove: canCharacter.edit(member, r),
    }));
}

// ---------- Helpers

async function requireMember(ctx: AuthedCtx, campaignId: string): Promise<Member> {
  return (await findMember(ctx.db, campaignId, ctx.userId)) ?? fail('NOT_FOUND');
}

async function notify(ctx: AuthedCtx, campaignId: string, audience: 'all' | 'gm', event?: CampaignEvent) {
  try {
    await ctx.realtime.publish(
      campaignChannel(campaignId, audience),
      event ?? { type: 'map.updated', campaignId },
    );
  } catch (e) {
    console.error('realtime publish failed', { campaignId, error: String(e) });
  }
}

/** Runs a GM map change in one transaction (campaign row lock serialises map edits), then notifies. */
async function gmChange(
  ctx: AuthedCtx,
  campaignId: string,
  fn: (
    tx: Tx,
    map: MapRow,
  ) => Promise<{ visible: boolean; log?: { type: string; payload: Record<string, unknown> } }>,
): Promise<MapDto> {
  const member = await requireMember(ctx, campaignId);
  if (!can.editCampaign(member)) fail('FORBIDDEN');
  const { visible, logId } = await ctx.db.transaction(async (tx) => {
    if (!(await lockCampaign(tx, campaignId))) fail('NOT_FOUND');
    let [map] = await tx.select().from(hexMap).where(eq(hexMap.campaignId, campaignId)).limit(1);
    if (!map) [map] = await tx.insert(hexMap).values({ campaignId }).returning();
    const result = await fn(tx, map!);
    await tx.update(hexMap).set({ updatedAt: ctx.now() }).where(eq(hexMap.id, map!.id));
    const logId = result.log
      ? await appendLog(tx, {
          campaignId,
          actorUserId: ctx.userId,
          type: result.log.type,
          payload: result.log.payload,
          visibility: result.visible ? 'all' : 'gm',
          at: ctx.now(),
        })
      : null;
    return { visible: result.visible, logId };
  });
  // GM-only edits (unrevealed hexes) are announced to GMs only, so players can't even infer them.
  const audience = visible ? 'all' : 'gm';
  await notify(ctx, campaignId, audience);
  if (logId !== null)
    await notify(ctx, campaignId, audience, { type: 'log.appended', campaignId, id: logId });
  return loadMap(ctx, campaignId, member);
}

async function insertSettlement(tx: Tx, campaignId: string, s: GeneratedSettlement): Promise<string> {
  const [row] = await tx
    .insert(settlement)
    .values({
      campaignId,
      name: s.name,
      size: s.size,
      sizeLabel: s.sizeLabel,
      governance: s.governance,
      inhabitants: s.inhabitants,
      features: [...s.features],
      industries: [...s.industries],
      event: s.event,
      tavern: s.tavern,
    })
    .returning({ id: settlement.id });
  return row!.id;
}

async function lockHex(tx: Tx, mapId: string, c: Coord): Promise<HexRow> {
  const [row] = await tx
    .select()
    .from(hex)
    .where(and(eq(hex.mapId, mapId), eq(hex.q, c.q), eq(hex.r, c.r)))
    .limit(1)
    .for('update');
  return row ?? fail('NOT_FOUND');
}

async function saveHex(tx: Tx, row: HexRow, patch: Partial<typeof hex.$inferInsert>, now: Date) {
  await tx
    .update(hex)
    .set({ ...patch, version: row.version + 1, updatedAt: now })
    .where(and(eq(hex.mapId, row.mapId), eq(hex.q, row.q), eq(hex.r, row.r)));
}

async function dropSettlement(tx: Tx, id: string | null) {
  if (id) await tx.delete(settlement).where(eq(settlement.id, id));
}

// ---------- Queries and commands

export async function getMap(ctx: AuthedCtx, campaignId: string): Promise<MapDto> {
  return loadMap(ctx, campaignId, await requireMember(ctx, campaignId));
}

/** HEX-4: generate a 5×5 hexcrawl on an empty map. The centre (friendly settlement) starts revealed. */
export function generateMap(ctx: AuthedCtx, input: { campaignId: string; seed?: string }) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    const existing = await tx.select({ q: hex.q }).from(hex).where(eq(hex.mapId, map.id)).limit(1);
    if (existing.length) fail('MAP_RULE', { rule: 'MAP_NOT_EMPTY' });
    const seed = input.seed?.trim() || randomUUID().slice(0, 8);
    const now = ctx.now();
    for (const h of generateHexcrawl(seed)) {
      const settlementId = h.settlement ? await insertSettlement(tx, input.campaignId, h.settlement) : null;
      const centre = h.q === 0 && h.r === 0;
      await tx.insert(hex).values({
        mapId: map.id,
        q: h.q,
        r: h.r,
        terrain: h.terrain,
        name: centre && h.settlement ? h.settlement.name : null,
        landmark: h.landmark,
        detail: h.detail,
        settlementId,
        revealed: centre,
        updatedAt: now,
      });
    }
    await tx.update(hexMap).set({ seed }).where(eq(hexMap.id, map.id));
    return { visible: true, log: { type: 'map.generated', payload: { seed } } };
  });
}

export function addHex(ctx: AuthedCtx, input: Coord & { campaignId: string; generate: boolean }) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    const all = await tx.select({ q: hex.q, r: hex.r }).from(hex).where(eq(hex.mapId, map.id));
    if (all.some((h) => h.q === input.q && h.r === input.r)) fail('MAP_RULE', { rule: 'HEX_EXISTS' });
    if (all.length > 0 && !frontier(all).some((f) => hexKey(f) === hexKey(input)))
      fail('MAP_RULE', { rule: 'NOT_ADJACENT' });
    const content = input.generate ? generateHexContent(cryptoRng()) : null;
    const settlementId = content?.settlement
      ? await insertSettlement(tx, input.campaignId, content.settlement)
      : null;
    await tx.insert(hex).values({
      mapId: map.id,
      q: input.q,
      r: input.r,
      terrain: content?.terrain ?? 'countryside',
      landmark: content?.landmark ?? null,
      detail: content?.detail ?? null,
      settlementId,
      revealed: false,
      updatedAt: ctx.now(),
    });
    return { visible: false };
  });
}

export function updateHex(
  ctx: AuthedCtx,
  input: Coord & {
    campaignId: string;
    expectedVersion: number;
    terrain?: Terrain;
    name?: string | null;
    landmark?: string | null;
    detail?: string | null;
    difficult?: boolean;
    gmNotes?: string;
  },
) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    const row = await lockHex(tx, map.id, input);
    if (row.version !== input.expectedVersion) fail('VERSION_CONFLICT', { currentVersion: row.version });
    const patch: Partial<typeof hex.$inferInsert> = {};
    if (input.terrain !== undefined) patch.terrain = input.terrain;
    if (input.difficult !== undefined) patch.difficult = input.difficult;
    // Empty strings clear a field (the old app could not clear fields — audit H4).
    for (const key of ['name', 'landmark', 'detail'] as const) {
      if (input[key] !== undefined) patch[key] = input[key] ? input[key] : null;
    }
    if (input.gmNotes !== undefined) patch.gmNotes = input.gmNotes;
    await saveHex(tx, row, patch, ctx.now());
    return { visible: row.revealed };
  });
}

export function rerollHex(
  ctx: AuthedCtx,
  input: Coord & { campaignId: string; field: 'terrain' | 'landmark' | 'detail' | 'all' },
) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    const row = await lockHex(tx, map.id, input);
    const rng = cryptoRng();
    const patch: Partial<typeof hex.$inferInsert> = {};
    let terrain = row.terrain as Terrain;
    if (input.field === 'terrain' || input.field === 'all') {
      terrain = rollTerrain(rng);
      patch.terrain = terrain;
      patch.landmark = rollLandmark(rng, terrain); // a landmark always belongs to its terrain's column
    }
    if (input.field === 'landmark') patch.landmark = rollLandmark(rng, terrain);
    if (input.field === 'detail' || input.field === 'all') {
      const detail = rollLandmarkDetail(rng);
      patch.detail = detail.text;
      if (detail.settlement && !row.settlementId)
        patch.settlementId = await insertSettlement(tx, input.campaignId, rulesGenerateSettlement(rng));
    }
    await saveHex(tx, row, patch, ctx.now());
    return { visible: row.revealed };
  });
}

export function setRevealed(
  ctx: AuthedCtx,
  input: { campaignId: string; hexes: Coord[]; revealed: boolean },
) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    await tx
      .update(hex)
      .set({ revealed: input.revealed, updatedAt: ctx.now() })
      .where(and(eq(hex.mapId, map.id), or(...input.hexes.map((c) => and(eq(hex.q, c.q), eq(hex.r, c.r))))));
    return {
      visible: true,
      log: input.revealed ? { type: 'map.revealed', payload: { count: input.hexes.length } } : undefined,
    };
  });
}

export function deleteHex(ctx: AuthedCtx, input: Coord & { campaignId: string }) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    const row = await lockHex(tx, map.id, input);
    await tx.delete(hex).where(and(eq(hex.mapId, map.id), eq(hex.q, input.q), eq(hex.r, input.r)));
    await dropSettlement(tx, row.settlementId);
    return { visible: row.revealed };
  });
}

/** Players may annotate revealed hexes; GMs any hex. */
export async function playerNotes(
  ctx: AuthedCtx,
  input: Coord & { campaignId: string; notes: string },
): Promise<MapDto> {
  const member = await requireMember(ctx, input.campaignId);
  const isGm = can.editCampaign(member);
  const visible = await ctx.db.transaction(async (tx) => {
    const [map] = await tx.select().from(hexMap).where(eq(hexMap.campaignId, input.campaignId)).limit(1);
    if (!map) return fail('NOT_FOUND');
    const row = await lockHex(tx, map.id, input);
    if (!row.revealed && !isGm) fail('NOT_FOUND');
    await saveHex(tx, row, { playerNotes: input.notes }, ctx.now());
    return row.revealed;
  });
  await notify(ctx, input.campaignId, visible ? 'all' : 'gm');
  return loadMap(ctx, input.campaignId, member);
}

export function generateSettlementOnHex(ctx: AuthedCtx, input: Coord & { campaignId: string }) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    const row = await lockHex(tx, map.id, input);
    const id = await insertSettlement(tx, input.campaignId, rulesGenerateSettlement(cryptoRng()));
    await saveHex(tx, row, { settlementId: id }, ctx.now());
    await dropSettlement(tx, row.settlementId);
    return { visible: row.revealed };
  });
}

export function removeSettlement(ctx: AuthedCtx, input: Coord & { campaignId: string }) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    const row = await lockHex(tx, map.id, input);
    await saveHex(tx, row, { settlementId: null }, ctx.now());
    await dropSettlement(tx, row.settlementId);
    return { visible: row.revealed };
  });
}

export function updateSettlement(
  ctx: AuthedCtx,
  input: { campaignId: string; settlementId: string; name?: string; notes?: string; gmNotes?: string },
) {
  return gmChange(ctx, input.campaignId, async (tx) => {
    const patch: Partial<typeof settlement.$inferInsert> = { updatedAt: ctx.now() };
    if (input.name !== undefined) patch.name = input.name;
    if (input.notes !== undefined) patch.notes = input.notes;
    if (input.gmNotes !== undefined) patch.gmNotes = input.gmNotes;
    const updated = await tx
      .update(settlement)
      .set(patch)
      .where(and(eq(settlement.id, input.settlementId), eq(settlement.campaignId, input.campaignId)))
      .returning({ id: settlement.id });
    if (!updated.length) fail('NOT_FOUND');
    const [onHex] = await tx
      .select({ revealed: hex.revealed })
      .from(hex)
      .where(eq(hex.settlementId, input.settlementId))
      .limit(1);
    return { visible: onHex?.revealed ?? false };
  });
}

// ---------- Annotation commands

export function addMarker(
  ctx: AuthedCtx,
  input: { campaignId: string; x: number; y: number; icon: string; label?: string; visibility: 'all' | 'gm' },
) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    const markers = await tx
      .select({ id: mapObject.id })
      .from(mapObject)
      .where(and(eq(mapObject.mapId, map.id), eq(mapObject.kind, 'marker')));
    if (markers.length >= MAP_QUOTAS.markersPerMap) fail('MAP_RULE', { rule: 'QUOTA_EXCEEDED' });
    await tx.insert(mapObject).values({
      mapId: map.id,
      kind: 'marker',
      x: input.x,
      y: input.y,
      icon: input.icon,
      label: input.label || null,
      visibility: input.visibility,
      updatedAt: ctx.now(),
    });
    return { visible: playerCanSee(input, await revealedKeys(tx, map.id)) };
  });
}

/** Upload and place an image in one transaction. The bytes decide the type, not the client (ADR 0012). */
export async function addImage(
  ctx: AuthedCtx,
  input: {
    campaignId: string;
    file: File;
    x: number;
    y: number;
    width: number;
    label?: string;
    visibility: 'all' | 'gm';
  },
) {
  const bytes = new Uint8Array(await input.file.arrayBuffer());
  const info = sniffImage(bytes);
  if (
    !info ||
    bytes.byteLength > MAP_QUOTAS.imageBytes ||
    Math.max(info.width, info.height) > MAP_QUOTAS.imageMaxSide
  ) {
    fail('MAP_RULE', { rule: 'BAD_IMAGE' });
  }
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    // Only images placed on the map count towards the map quota (portraits have their own limits).
    const usage = await assetUsage(tx, input.campaignId, map.id);
    if (
      usage.count >= MAP_QUOTAS.imagesPerCampaign ||
      usage.bytes + bytes.byteLength > MAP_QUOTAS.campaignImageBytes
    ) {
      fail('MAP_RULE', { rule: 'QUOTA_EXCEEDED' });
    }
    const stored = await putAsset(
      tx,
      {
        campaignId: input.campaignId,
        uploaderUserId: ctx.userId,
        contentType: info!.contentType,
        width: info!.width,
        height: info!.height,
        bytes,
      },
      ctx.blobs,
    );
    await tx.insert(mapObject).values({
      mapId: map.id,
      kind: 'image',
      x: input.x,
      y: input.y,
      assetId: stored.id,
      width: input.width,
      label: input.label || null,
      visibility: input.visibility,
      updatedAt: ctx.now(),
    });
    return { visible: playerCanSee(input, await revealedKeys(tx, map.id)) };
  });
}

async function lockObject(tx: Tx, mapId: string, objectId: string): Promise<ObjectRow> {
  const [row] = await tx
    .select()
    .from(mapObject)
    .where(and(eq(mapObject.id, objectId), eq(mapObject.mapId, mapId)))
    .limit(1)
    .for('update');
  return row ?? fail('NOT_FOUND');
}

export function updateObject(
  ctx: AuthedCtx,
  input: {
    campaignId: string;
    objectId: string;
    expectedVersion: number;
    x?: number;
    y?: number;
    icon?: string;
    label?: string | null;
    visibility?: 'all' | 'gm';
    width?: number;
  },
) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    const row = await lockObject(tx, map.id, input.objectId);
    if (row.version !== input.expectedVersion) fail('VERSION_CONFLICT', { currentVersion: row.version });
    const next = {
      x: input.x ?? row.x,
      y: input.y ?? row.y,
      visibility: input.visibility ?? (row.visibility as 'all' | 'gm'),
    };
    await tx
      .update(mapObject)
      .set({
        ...next,
        ...(input.icon !== undefined && row.kind === 'marker' ? { icon: input.icon } : {}),
        ...(input.label !== undefined ? { label: input.label || null } : {}),
        ...(input.width !== undefined && row.kind === 'image' ? { width: input.width } : {}),
        version: row.version + 1,
        updatedAt: ctx.now(),
      })
      .where(eq(mapObject.id, row.id));
    // Announce to everyone if players could see it before or after (it may have just disappeared for them).
    const revealed = await revealedKeys(tx, map.id);
    return { visible: playerCanSee(row, revealed) || playerCanSee(next, revealed) };
  });
}

export function deleteObject(ctx: AuthedCtx, input: { campaignId: string; objectId: string }) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    const row = await lockObject(tx, map.id, input.objectId);
    await tx.delete(mapObject).where(eq(mapObject.id, row.id));
    if (row.assetId) await deleteAsset(tx, row.assetId);
    return { visible: playerCanSee(row, await revealedKeys(tx, map.id)) };
  });
}

/**
 * For GET /api/assets: members only; players only get images placed on the map that they can see.
 * Throws NOT_FOUND otherwise, so a hidden image is indistinguishable from a missing one.
 */
/**
 * Serves a campaign asset to members who may see it: GMs always; players a map image visible to them on the map,
 * or the portrait of a character they can see (docs/design/portraits.md). Anything else answers 404.
 */
export async function readMapAsset(ctx: AuthedCtx, campaignId: string, assetId: string) {
  const member = await requireMember(ctx, campaignId);
  const [portraitOf] = await ctx.db
    .select({ kind: character.kind })
    .from(character)
    .where(and(eq(character.campaignId, campaignId), eq(character.portraitAssetId, assetId)))
    .limit(1);
  if (portraitOf) {
    // A creature's portrait is GM prep, until the GM shows its card to the table.
    if (!canCharacter.view(member, portraitOf) && !(await isShownAsset(ctx.db, campaignId, assetId)))
      fail('NOT_FOUND');
  } else if (!can.editCampaign(member) && !(await isSharedLocationAsset(ctx.db, campaignId, assetId))) {
    const [map] = await ctx.db
      .select({ id: hexMap.id })
      .from(hexMap)
      .where(eq(hexMap.campaignId, campaignId))
      .limit(1);
    if (!map) fail('NOT_FOUND');
    const placed = await ctx.db
      .select({ x: mapObject.x, y: mapObject.y, visibility: mapObject.visibility })
      .from(mapObject)
      .where(and(eq(mapObject.mapId, map!.id), eq(mapObject.assetId, assetId)));
    const revealed = await revealedKeys(ctx.db, map!.id);
    if (!placed.some((o) => playerCanSee(o, revealed))) fail('NOT_FOUND');
  }
  return (await getAsset(ctx.db, campaignId, assetId, ctx.blobs)) ?? fail('NOT_FOUND');
}

// ---------- Export and import (B-060, map file version 1)

/** The whole map as a file: hexes, settlements (local ids), markers and the party. Images are not included. */
export async function exportMap(ctx: AuthedCtx, campaignId: string): Promise<MapFile> {
  const member = await requireMember(ctx, campaignId);
  if (!can.editCampaign(member)) fail('FORBIDDEN');
  const [map] = await ctx.db.select().from(hexMap).where(eq(hexMap.campaignId, campaignId)).limit(1);
  const hexes = map ? await ctx.db.select().from(hex).where(eq(hex.mapId, map.id)).orderBy(hex.q, hex.r) : [];
  if (!map || !hexes.length) fail('MAP_RULE', { rule: 'NO_MAP' });
  const settlements = await ctx.db
    .select()
    .from(settlement)
    .where(eq(settlement.campaignId, campaignId))
    .orderBy(settlement.createdAt);
  const localId = new Map(settlements.map((s, i) => [s.id, `s${i + 1}`] as const));
  const markers = await ctx.db
    .select()
    .from(mapObject)
    .where(and(eq(mapObject.mapId, map!.id), eq(mapObject.kind, 'marker')))
    .orderBy(mapObject.createdAt);
  const [party] = await ctx.db
    .select({ q: campaign.partyQ, r: campaign.partyR })
    .from(campaign)
    .where(eq(campaign.id, campaignId));
  return {
    format: MAP_FILE_FORMAT,
    version: 1,
    exportedAt: ctx.now().toISOString(),
    seed: map!.seed,
    party: party && party.q !== null && party.r !== null ? { q: party.q, r: party.r } : null,
    hexes: hexes.map((h) => ({
      q: h.q,
      r: h.r,
      terrain: h.terrain as Terrain,
      name: h.name,
      landmark: h.landmark,
      detail: h.detail,
      settlement: h.settlementId ? (localId.get(h.settlementId) ?? null) : null,
      revealed: h.revealed,
      difficult: h.difficult,
      playerNotes: h.playerNotes,
      gmNotes: h.gmNotes,
    })),
    settlements: settlements.map((s) => ({
      id: localId.get(s.id)!,
      name: s.name,
      size: s.size as MapFile['settlements'][number]['size'],
      sizeLabel: s.sizeLabel,
      governance: s.governance,
      inhabitants: s.inhabitants,
      features: s.features,
      industries: s.industries,
      event: s.event,
      tavern: s.tavern ?? null,
      notes: s.notes,
      gmNotes: s.gmNotes,
    })),
    markers: markers.map((m) => ({
      x: m.x,
      y: m.y,
      icon: m.icon as MapFile['markers'][number]['icon'],
      label: m.label,
      visibility: m.visibility as 'all' | 'gm',
    })),
  };
}

/** Import a map file into an empty map, or replace the current map when `replace` is set. */
export function importMap(ctx: AuthedCtx, input: { campaignId: string; file: MapFile; replace: boolean }) {
  return gmChange(ctx, input.campaignId, async (tx, map) => {
    const existing = await tx.select({ q: hex.q }).from(hex).where(eq(hex.mapId, map.id)).limit(1);
    if (existing.length && !input.replace) fail('MAP_RULE', { rule: 'MAP_NOT_EMPTY' });
    if (input.replace) {
      const images = await tx
        .select({ assetId: mapObject.assetId })
        .from(mapObject)
        .where(and(eq(mapObject.mapId, map.id), eq(mapObject.kind, 'image')));
      await tx.delete(mapObject).where(eq(mapObject.mapId, map.id));
      for (const { assetId } of images) if (assetId) await deleteAsset(tx, assetId);
      await tx.delete(hex).where(eq(hex.mapId, map.id));
      await tx.delete(settlement).where(eq(settlement.campaignId, input.campaignId));
    }
    const now = ctx.now();
    const settlementIds = new Map<string, string>();
    for (const s of input.file.settlements) {
      const [row] = await tx
        .insert(settlement)
        .values({
          campaignId: input.campaignId,
          name: s.name,
          size: s.size,
          sizeLabel: s.sizeLabel,
          governance: s.governance,
          inhabitants: s.inhabitants,
          features: [...s.features],
          industries: [...s.industries],
          event: s.event,
          tavern: s.tavern,
          notes: s.notes,
          gmNotes: s.gmNotes,
        })
        .returning({ id: settlement.id });
      settlementIds.set(s.id, row!.id);
    }
    for (const h of input.file.hexes) {
      await tx.insert(hex).values({
        mapId: map.id,
        q: h.q,
        r: h.r,
        terrain: h.terrain,
        name: h.name,
        landmark: h.landmark,
        detail: h.detail,
        settlementId: h.settlement ? settlementIds.get(h.settlement)! : null,
        revealed: h.revealed,
        difficult: h.difficult,
        playerNotes: h.playerNotes,
        gmNotes: h.gmNotes,
        updatedAt: now,
      });
    }
    for (const m of input.file.markers) {
      await tx.insert(mapObject).values({ mapId: map.id, kind: 'marker', ...m, updatedAt: now });
    }
    await tx.update(hexMap).set({ seed: input.file.seed }).where(eq(hexMap.id, map.id));
    await tx
      .update(campaign)
      .set({ partyQ: input.file.party?.q ?? null, partyR: input.file.party?.r ?? null })
      .where(eq(campaign.id, input.campaignId));
    return {
      visible: true,
      log: { type: 'map.imported', payload: { hexes: input.file.hexes.length, replaced: input.replace } },
    };
  });
}

// ---------- Mouse tokens and pings (docs/design/tabletop.md)

/**
 * Split a mouse off onto a hex, or send it back to the party (`position: null`). Its player or a GM may move it;
 * players only onto revealed hexes, GMs onto any hex of the map. Token moves are not logged.
 */
export async function moveToken(
  ctx: AuthedCtx,
  input: { campaignId: string; characterId: string; position: { x: number; y: number } | null },
): Promise<MapDto> {
  const member = await requireMember(ctx, input.campaignId);
  const isGm = can.editCampaign(member);
  const audience = await ctx.db.transaction(async (tx): Promise<'all' | 'gm'> => {
    const [mouse] = await tx
      .select({ id: character.id, ownerUserId: character.ownerUserId })
      .from(character)
      .where(and(eq(character.id, input.characterId), onMap(input.campaignId)))
      .limit(1)
      .for('update');
    if (!mouse) return fail('NOT_FOUND');
    if (!canCharacter.edit(member, mouse)) fail('FORBIDDEN');
    const [map] = await tx.select().from(hexMap).where(eq(hexMap.campaignId, input.campaignId)).limit(1);
    if (!map) return fail('MAP_RULE', { rule: 'NO_MAP' });
    const [prev] = await tx.select().from(mapToken).where(eq(mapToken.characterId, mouse.id)).limit(1);
    const revealed = await revealedKeys(tx, map.id);
    const wasSeen = !prev || revealed.has(hexAt(prev.x, prev.y));
    if (input.position === null) {
      await tx.delete(mapToken).where(eq(mapToken.characterId, mouse.id));
      return 'all';
    }
    const { x, y } = input.position;
    const target = pixelToAxial(x, y, 1);
    const [onHex] = await tx
      .select({ revealed: hex.revealed })
      .from(hex)
      .where(and(eq(hex.mapId, map.id), eq(hex.q, target.q), eq(hex.r, target.r)))
      .limit(1);
    // Players get the same answer for a hidden hex as for empty space, so they can't probe the fog.
    if (!onHex || (!isGm && !onHex.revealed)) fail('MAP_RULE', { rule: 'OFF_MAP' });
    await tx
      .insert(mapToken)
      .values({ characterId: mouse.id, mapId: map.id, x, y, updatedAt: ctx.now() })
      .onConflictDoUpdate({
        target: mapToken.characterId,
        set: { mapId: map.id, x, y, updatedAt: ctx.now() },
      });
    // A move between hidden hexes is announced to GMs only.
    return wasSeen || onHex!.revealed ? 'all' : 'gm';
  });
  await notify(ctx, input.campaignId, audience);
  return loadMap(ctx, input.campaignId, member);
}

export { PING_LIMIT } from './ping-limit';

/**
 * A brief ripple on everyone's map; nothing is stored. A player's ping goes to everyone (players only know
 * revealed hexes, so it can't give anything away). A GM's ping off the revealed map goes to GMs only. Pings on a
 * site's location map follow that map's sharing and fog (sites/location.ts).
 */
export async function ping(
  ctx: AuthedCtx,
  input: { campaignId: string; pingId: string; siteId?: string; x: number; y: number },
): Promise<{ delivered: boolean }> {
  const member = await requireMember(ctx, input.campaignId);
  if (!allowPing(`${input.campaignId}:${ctx.userId}`, ctx.now().getTime())) return { delivered: false };
  let audience: 'all' | 'gm' | null = 'all';
  if (input.siteId) {
    audience = await locationPingAudience(ctx.db, member, input.campaignId, input.siteId, input);
  } else {
    const [map] = await ctx.db.select().from(hexMap).where(eq(hexMap.campaignId, input.campaignId)).limit(1);
    if (!map) return { delivered: false };
    if (can.editCampaign(member)) audience = await hexPingAudience(ctx, map.id, input);
  }
  if (!audience) return { delivered: false };
  const [me] = await ctx.db.select({ name: user.name }).from(user).where(eq(user.id, ctx.userId)).limit(1);
  await notify(ctx, input.campaignId, audience, {
    type: 'map.ping',
    campaignId: input.campaignId,
    pingId: input.pingId,
    ...(input.siteId ? { siteId: input.siteId } : {}),
    x: input.x,
    y: input.y,
    userId: ctx.userId,
    name: me?.name ?? '',
  });
  return { delivered: true };
}

/** A GM's ping on a hidden hex, or off the map, is for GMs only. */
async function hexPingAudience(ctx: AuthedCtx, mapId: string, at: { x: number; y: number }) {
  const target = pixelToAxial(at.x, at.y, 1);
  const [onHex] = await ctx.db
    .select({ revealed: hex.revealed })
    .from(hex)
    .where(and(eq(hex.mapId, mapId), eq(hex.q, target.q), eq(hex.r, target.r)))
    .limit(1);
  return onHex?.revealed ? ('all' as const) : ('gm' as const);
}
