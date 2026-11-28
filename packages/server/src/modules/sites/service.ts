import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import {
  MAX_SITE_ROOMS,
  SiteDocumentSchema,
  cryptoRng,
  generateSite,
  rollHoard,
  rollThemePart,
  stockRoom,
  type SiteDocument,
  type ThemePart,
} from '@mausritter/rules';
import {
  campaignChannel,
  type CampaignEvent,
  type SiteDto,
  type SiteSummaryDto,
} from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import type { Db, Tx } from '../../db/client';
import { adventureSite, hex, hexMap, settlement } from '../../db/schema';
import { fail } from '../../errors';
import { appendLog, findMember } from '../campaigns/repo';
import { dropLocationImages, dropRoomPin } from './location';

type Conn = Db | Tx;
type SiteRow = typeof adventureSite.$inferSelect;
type Ref = { campaignId: string; siteId: string };
type HexRef = { q: number; r: number };

// ---------- Helpers

/** Sites are GM prep: non-members get NOT_FOUND, players FORBIDDEN. */
async function requireGm(ctx: AuthedCtx, conn: Conn, campaignId: string) {
  const member = (await findMember(conn, campaignId, ctx.userId)) ?? fail('NOT_FOUND');
  if (member.role !== 'gm') fail('FORBIDDEN');
  return member;
}

async function notify(ctx: AuthedCtx, campaignId: string, event: CampaignEvent) {
  try {
    await ctx.realtime.publish(campaignChannel(campaignId, 'gm'), event);
  } catch (e) {
    console.error('realtime publish failed', { campaignId, error: String(e) });
  }
}

/** A hex on this campaign's map, with a readable label; null when there is no such hex. */
async function findHex(conn: Conn, campaignId: string, at: HexRef) {
  const [row] = await conn
    .select({ q: hex.q, r: hex.r, name: hex.name, settlementName: settlement.name })
    .from(hex)
    .innerJoin(hexMap, eq(hexMap.id, hex.mapId))
    .leftJoin(settlement, eq(settlement.id, hex.settlementId))
    .where(and(eq(hexMap.campaignId, campaignId), eq(hex.q, at.q), eq(hex.r, at.r)))
    .limit(1);
  return row
    ? { q: row.q, r: row.r, label: row.name ?? row.settlementName ?? `Hex ${row.q},${row.r}` }
    : null;
}

async function hexOf(conn: Conn, row: SiteRow) {
  return row.hexQ !== null && row.hexR !== null
    ? ((await findHex(conn, row.campaignId, { q: row.hexQ, r: row.hexR })) ?? {
        q: row.hexQ,
        r: row.hexR,
        label: `Hex ${row.hexQ},${row.hexR} (removed)`,
      })
    : null;
}

async function toDto(conn: Conn, row: SiteRow): Promise<SiteDto> {
  return {
    id: row.id,
    name: row.name,
    seed: row.seed,
    hex: await hexOf(conn, row),
    document: row.document,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** The single write path: lock → GM → (version) → change → validate → save → notify. */
async function change(
  ctx: AuthedCtx,
  ref: Ref,
  expectedVersion: number | undefined,
  fn: (
    row: SiteRow,
    doc: SiteDocument,
    tx: Tx,
  ) => Promise<Partial<Pick<SiteRow, 'name' | 'hexQ' | 'hexR' | 'document'>>>,
): Promise<SiteDto> {
  const updated = await ctx.db.transaction(async (tx) => {
    await requireGm(ctx, tx, ref.campaignId);
    const [row] = await tx
      .select()
      .from(adventureSite)
      .where(and(eq(adventureSite.id, ref.siteId), eq(adventureSite.campaignId, ref.campaignId)))
      .limit(1)
      .for('update');
    if (!row) return fail('NOT_FOUND');
    if (expectedVersion !== undefined && row.version !== expectedVersion) {
      fail('VERSION_CONFLICT', { currentVersion: row.version });
    }
    const patch = await fn(row, row.document, tx);
    if (patch.document) SiteDocumentSchema.parse(patch.document);
    const [next] = await tx
      .update(adventureSite)
      .set({ ...patch, version: row.version + 1, updatedAt: ctx.now() })
      .where(eq(adventureSite.id, row.id))
      .returning();
    return next!;
  });
  await notify(ctx, ref.campaignId, { type: 'sites.changed', campaignId: ref.campaignId });
  return toDto(ctx.db, updated);
}

const roomAt = (doc: SiteDocument, index: number) =>
  doc.rooms[index] ?? fail('SITE_RULE', { rule: 'ROOM_NOT_FOUND' });
const withRoom = (doc: SiteDocument, index: number, room: SiteDocument['rooms'][number]): SiteDocument => ({
  ...doc,
  rooms: doc.rooms.map((r, i) => (i === index ? room : r)),
});

// ---------- Queries

export async function listSites(
  ctx: AuthedCtx,
  input: { campaignId: string; hex?: HexRef },
): Promise<SiteSummaryDto[]> {
  await requireGm(ctx, ctx.db, input.campaignId);
  const rows = await ctx.db
    .select()
    .from(adventureSite)
    .where(
      input.hex
        ? and(
            eq(adventureSite.campaignId, input.campaignId),
            eq(adventureSite.hexQ, input.hex.q),
            eq(adventureSite.hexR, input.hex.r),
          )
        : eq(adventureSite.campaignId, input.campaignId),
    )
    .orderBy(desc(adventureSite.updatedAt));
  return Promise.all(
    rows.map(async (row) => ({
      id: row.id,
      name: row.name,
      hex: await hexOf(ctx.db, row),
      construction: row.document.theme.construction,
      roomCount: row.document.rooms.length,
      updatedAt: row.updatedAt.toISOString(),
    })),
  );
}

export async function getSite(ctx: AuthedCtx, ref: Ref): Promise<SiteDto> {
  await requireGm(ctx, ctx.db, ref.campaignId);
  const [row] = await ctx.db
    .select()
    .from(adventureSite)
    .where(and(eq(adventureSite.id, ref.siteId), eq(adventureSite.campaignId, ref.campaignId)))
    .limit(1);
  return toDto(ctx.db, row ?? fail('NOT_FOUND'));
}

// ---------- Commands

/** SITE-1…4: a whole site from a seed (random when none is given). */
export async function generateSiteCommand(
  ctx: AuthedCtx,
  input: { campaignId: string; name: string; rooms: number; seed?: string; hex: HexRef | null },
): Promise<SiteDto> {
  const row = await ctx.db.transaction(async (tx) => {
    await requireGm(ctx, tx, input.campaignId);
    if (input.hex && !(await findHex(tx, input.campaignId, input.hex)))
      fail('SITE_RULE', { rule: 'LINK_NOT_FOUND' });
    const seed = input.seed?.trim() || randomUUID().slice(0, 8);
    const [created] = await tx
      .insert(adventureSite)
      .values({
        campaignId: input.campaignId,
        name: input.name,
        seed,
        hexQ: input.hex?.q ?? null,
        hexR: input.hex?.r ?? null,
        document: generateSite(seed, input.rooms),
        createdAt: ctx.now(),
        updatedAt: ctx.now(),
      })
      .returning();
    return created!;
  });
  await notify(ctx, input.campaignId, { type: 'sites.changed', campaignId: input.campaignId });
  return toDto(ctx.db, row);
}

export function updateSite(
  ctx: AuthedCtx,
  input: Ref & {
    expectedVersion: number;
    name?: string;
    hex?: HexRef | null;
    encounters?: string[];
    room?: {
      index: number;
      type?: SiteDocument['rooms'][number]['type'];
      creature?: boolean;
      treasure?: boolean;
      detail?: string;
      notes?: string;
    };
  },
) {
  return change(ctx, input, input.expectedVersion, async (_row, doc, tx) => {
    const patch: Partial<Pick<SiteRow, 'name' | 'hexQ' | 'hexR' | 'document'>> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.hex !== undefined) {
      if (input.hex && !(await findHex(tx, input.campaignId, input.hex)))
        fail('SITE_RULE', { rule: 'LINK_NOT_FOUND' });
      patch.hexQ = input.hex?.q ?? null;
      patch.hexR = input.hex?.r ?? null;
    }
    let next = doc;
    if (input.encounters) next = { ...next, encounters: input.encounters };
    if (input.room) {
      const { index, ...fields } = input.room;
      const defined = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
      next = withRoom(next, index, { ...roomAt(next, index), ...defined });
    }
    if (next !== doc) patch.document = next;
    return patch;
  });
}

/** Rerolls use the server's crypto RNG and are not reproducible from the seed. */
export function rerollSite(
  ctx: AuthedCtx,
  input: Ref & {
    target:
      | { kind: 'theme'; part: ThemePart }
      | { kind: 'room'; index: number }
      | { kind: 'hoard'; index: number; bonuses: number };
  },
) {
  return change(ctx, input, undefined, async (_row, doc) => {
    const rng = cryptoRng();
    const t = input.target;
    if (t.kind === 'theme')
      return { document: { ...doc, theme: { ...doc.theme, [t.part]: rollThemePart(rng, t.part) } } };
    const room = roomAt(doc, t.index);
    if (t.kind === 'room')
      return { document: withRoom(doc, t.index, { ...stockRoom(rng), notes: room.notes }) };
    return {
      document: withRoom(doc, t.index, { ...room, treasure: true, hoard: rollHoard(rng, t.bonuses) }),
    };
  });
}

export function addRoom(ctx: AuthedCtx, input: Ref) {
  return change(ctx, input, undefined, async (_row, doc) => {
    if (doc.rooms.length >= MAX_SITE_ROOMS) fail('SITE_RULE', { rule: 'TOO_MANY_ROOMS' });
    return { document: { ...doc, rooms: [...doc.rooms, stockRoom(cryptoRng())] } };
  });
}

export function removeRoom(ctx: AuthedCtx, input: Ref & { index: number }) {
  return change(ctx, input, undefined, async (row, doc, tx) => {
    roomAt(doc, input.index);
    if (doc.rooms.length <= 1) fail('SITE_RULE', { rule: 'LAST_ROOM' });
    await dropRoomPin(tx, row.id, input.index);
    return { document: { ...doc, rooms: doc.rooms.filter((_, i) => i !== input.index) } };
  });
}

/** SITE-5: roll d6 on the site's encounter table; logged as a hidden GM roll. */
export async function rollEncounter(ctx: AuthedCtx, input: Ref) {
  const site = await getSite(ctx, input);
  const roll = cryptoRng().int(1, 6);
  const entry = site.document.encounters[roll - 1] || '(no entry written yet)';
  const id = await ctx.db.transaction((tx) =>
    appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'site.encounter',
      payload: { siteName: site.name, roll, entry },
      visibility: 'gm',
      at: ctx.now(),
    }),
  );
  await notify(ctx, input.campaignId, { type: 'log.appended', campaignId: input.campaignId, id });
  return { roll, entry };
}

export async function deleteSite(ctx: AuthedCtx, input: Ref) {
  await ctx.db.transaction(async (tx) => {
    await requireGm(ctx, tx, input.campaignId);
    const [site] = await tx
      .select({ id: adventureSite.id })
      .from(adventureSite)
      .where(and(eq(adventureSite.id, input.siteId), eq(adventureSite.campaignId, input.campaignId)))
      .limit(1);
    if (site) await dropLocationImages(tx, [site.id]);
    const deleted = await tx
      .delete(adventureSite)
      .where(and(eq(adventureSite.id, input.siteId), eq(adventureSite.campaignId, input.campaignId)))
      .returning({ id: adventureSite.id });
    if (!deleted.length) fail('NOT_FOUND');
  });
  await notify(ctx, input.campaignId, { type: 'sites.changed', campaignId: input.campaignId });
  return { ok: true as const };
}
