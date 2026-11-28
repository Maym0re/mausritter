import { and, eq, inArray } from 'drizzle-orm';
import { campaignChannel, type NoteDto, type NoteVisibility } from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import type { Db, Tx } from '../../db/client';
import { hex, hexMap, note, noteReader, settlement, user } from '../../db/schema';
import { fail } from '../../errors';
import { appendLog, findMember, listMembers } from '../campaigns/repo';
import type { Member } from '../campaigns/policy';
import { audienceOf, canDelete, canEdit, canRead, type NoteAccess } from './policy';

type Conn = Db | Tx;
type NoteRow = typeof note.$inferSelect;
type LinkInput = { type: 'hex'; q: number; r: number } | { type: 'settlement'; settlementId: string } | null;

// ---------- Loading and projection

type Loaded = { row: NoteRow; readers: string[]; access: NoteAccess };

export async function loadNotes(
  conn: Conn,
  campaignId: string,
  where?: { noteId?: string },
): Promise<Loaded[]> {
  const rows = await conn
    .select()
    .from(note)
    .where(
      where?.noteId
        ? and(eq(note.campaignId, campaignId), eq(note.id, where.noteId))
        : eq(note.campaignId, campaignId),
    )
    .orderBy(note.updatedAt);
  if (!rows.length) return [];
  const readerRows = await conn
    .select()
    .from(noteReader)
    .where(
      inArray(
        noteReader.noteId,
        rows.map((r) => r.id),
      ),
    );
  const gms = new Set(
    (await listMembers(conn, campaignId)).filter((m) => m.role === 'gm').map((m) => m.userId),
  );
  return rows.map((row) => {
    const readers = readerRows.filter((r) => r.noteId === row.id).map((r) => r.userId);
    return {
      row,
      readers,
      access: {
        authorUserId: row.authorUserId,
        visibility: row.visibility as NoteVisibility,
        readers,
        authorIsGm: row.authorUserId !== null && gms.has(row.authorUserId),
      },
    };
  });
}

/** Links are projected through the map's fog of war: players only see links to revealed hexes. */
async function project(conn: Conn, campaignId: string, notes: Loaded[], member: Member): Promise<NoteDto[]> {
  const isGm = member.role === 'gm';
  const names = new Map((await listMembers(conn, campaignId)).map((m) => [m.userId, m.displayName] as const));
  const authorIds = [...new Set(notes.map((n) => n.row.authorUserId).filter((id): id is string => !!id))];
  const formerAuthors = authorIds.filter((id) => !names.has(id));
  if (formerAuthors.length) {
    for (const u of await conn
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(inArray(user.id, formerAuthors)))
      names.set(u.id, u.name);
  }
  const [map] = await conn
    .select({ id: hexMap.id })
    .from(hexMap)
    .where(eq(hexMap.campaignId, campaignId))
    .limit(1);
  const hexes = map
    ? await conn
        .select({
          q: hex.q,
          r: hex.r,
          name: hex.name,
          revealed: hex.revealed,
          settlementId: hex.settlementId,
        })
        .from(hex)
        .where(eq(hex.mapId, map.id))
    : [];
  const settlementIds = [...new Set(notes.map((n) => n.row.settlementId).filter((id): id is string => !!id))];
  const settlements = settlementIds.length
    ? await conn
        .select({ id: settlement.id, name: settlement.name })
        .from(settlement)
        .where(inArray(settlement.id, settlementIds))
    : [];

  return notes.map(({ row, readers, access }) => {
    let link: NoteDto['link'] = null;
    if (row.hexQ !== null && row.hexR !== null) {
      const h = hexes.find((x) => x.q === row.hexQ && x.r === row.hexR);
      if (h && (isGm || h.revealed))
        link = { type: 'hex', q: h.q, r: h.r, label: h.name ?? `Hex ${h.q},${h.r}` };
    } else if (row.settlementId) {
      const s = settlements.find((x) => x.id === row.settlementId);
      const onHex = hexes.find((x) => x.settlementId === row.settlementId);
      if (s && (isGm || onHex?.revealed)) link = { type: 'settlement', settlementId: s.id, label: s.name };
    }
    return {
      id: row.id,
      title: row.title,
      body: row.body,
      visibility: access.visibility,
      members: readers.map((userId) => ({ userId, displayName: names.get(userId) ?? 'Former member' })),
      author: {
        userId: row.authorUserId,
        displayName: row.authorUserId ? (names.get(row.authorUserId) ?? null) : null,
      },
      isYours: row.authorUserId === member.userId,
      canEdit: canEdit(access, member),
      canDelete: canDelete(access, member),
      link,
      version: row.version,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

// ---------- Helpers

async function requireMember(ctx: AuthedCtx, conn: Conn, campaignId: string): Promise<Member> {
  return (await findMember(conn, campaignId, ctx.userId)) ?? fail('NOT_FOUND');
}

async function notify(ctx: AuthedCtx, campaignId: string, ...visibilities: NoteVisibility[]) {
  const audiences = new Set(visibilities.map(audienceOf).filter((a): a is 'all' | 'gm' => a !== null));
  // Everyone already hears an 'all' notification; GMs are on both channels.
  const channels = audiences.has('all') ? (['all'] as const) : [...audiences];
  for (const audience of channels) {
    try {
      await ctx.realtime.publish(campaignChannel(campaignId, audience), {
        type: 'notes.changed',
        campaignId,
      });
    } catch (e) {
      console.error('realtime publish failed', { campaignId, error: String(e) });
    }
  }
}

/** Members must belong to the campaign; links must point at this campaign's map (and be visible to a player). */
async function validate(
  conn: Conn,
  campaignId: string,
  member: Member,
  visibility: NoteVisibility,
  memberIds: string[],
  link: LinkInput,
) {
  if (visibility === 'members') {
    const others = memberIds.filter((id) => id !== member.userId);
    if (!others.length) fail('NOTE_RULE', { rule: 'MEMBERS_REQUIRED' });
    const ids = new Set((await listMembers(conn, campaignId)).map((m) => m.userId));
    if (others.some((id) => !ids.has(id))) fail('NOTE_RULE', { rule: 'NOT_A_MEMBER' });
  }
  if (!link) return;
  const isGm = member.role === 'gm';
  const [map] = await conn
    .select({ id: hexMap.id })
    .from(hexMap)
    .where(eq(hexMap.campaignId, campaignId))
    .limit(1);
  if (link.type === 'hex') {
    const [h] = map
      ? await conn
          .select({ revealed: hex.revealed })
          .from(hex)
          .where(and(eq(hex.mapId, map.id), eq(hex.q, link.q), eq(hex.r, link.r)))
          .limit(1)
      : [];
    if (!h || (!isGm && !h.revealed)) fail('NOTE_RULE', { rule: 'LINK_NOT_FOUND' });
  } else {
    const [s] = await conn
      .select({ id: settlement.id })
      .from(settlement)
      .where(and(eq(settlement.id, link.settlementId), eq(settlement.campaignId, campaignId)))
      .limit(1);
    const [onHex] = map
      ? await conn
          .select({ revealed: hex.revealed })
          .from(hex)
          .where(eq(hex.settlementId, link.settlementId))
          .limit(1)
      : [];
    if (!s || (!isGm && !onHex?.revealed)) fail('NOTE_RULE', { rule: 'LINK_NOT_FOUND' });
  }
}

const linkColumns = (link: LinkInput) => ({
  hexQ: link?.type === 'hex' ? link.q : null,
  hexR: link?.type === 'hex' ? link.r : null,
  settlementId: link?.type === 'settlement' ? link.settlementId : null,
});

async function setReaders(
  tx: Tx,
  noteId: string,
  visibility: NoteVisibility,
  memberIds: string[],
  authorId: string | null,
) {
  await tx.delete(noteReader).where(eq(noteReader.noteId, noteId));
  if (visibility !== 'members') return;
  const ids = [...new Set(memberIds.filter((id) => id !== authorId))];
  if (ids.length) await tx.insert(noteReader).values(ids.map((userId) => ({ noteId, userId })));
}

/** Shared with the whole table: one log line, so players notice a new handout. */
async function logShared(ctx: AuthedCtx, tx: Tx, campaignId: string, title: string) {
  return appendLog(tx, {
    campaignId,
    actorUserId: ctx.userId,
    type: 'note.shared',
    payload: { title },
    visibility: 'all',
    at: ctx.now(),
  });
}

// ---------- Queries and commands

export async function listNotes(
  ctx: AuthedCtx,
  input: { campaignId: string; hex?: { q: number; r: number } },
) {
  const member = await requireMember(ctx, ctx.db, input.campaignId);
  const notes = (await loadNotes(ctx.db, input.campaignId)).filter((n) => canRead(n.access, member));
  const projected = await project(ctx.db, input.campaignId, notes, member);
  if (input.hex) {
    const { q, r } = input.hex;
    // Filter on the projected link, so players can't probe unrevealed hexes for notes.
    return projected.filter((n) => n.link?.type === 'hex' && n.link.q === q && n.link.r === r).reverse();
  }
  return projected.reverse();
}

export async function createNote(
  ctx: AuthedCtx,
  input: {
    campaignId: string;
    title: string;
    body: string;
    visibility: NoteVisibility;
    memberIds: string[];
    link: LinkInput;
  },
): Promise<NoteDto> {
  const now = ctx.now();
  const { id, member, logId } = await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, input.campaignId);
    await validate(tx, input.campaignId, member, input.visibility, input.memberIds, input.link);
    const [row] = await tx
      .insert(note)
      .values({
        campaignId: input.campaignId,
        authorUserId: ctx.userId,
        title: input.title,
        body: input.body,
        visibility: input.visibility,
        ...linkColumns(input.link),
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: note.id });
    await setReaders(tx, row!.id, input.visibility, input.memberIds, ctx.userId);
    const logId =
      input.visibility === 'party' ? await logShared(ctx, tx, input.campaignId, input.title) : null;
    return { id: row!.id, member, logId };
  });
  await notify(ctx, input.campaignId, input.visibility);
  if (logId !== null)
    await ctx.realtime
      .publish(campaignChannel(input.campaignId), {
        type: 'log.appended',
        campaignId: input.campaignId,
        id: logId,
      })
      .catch(() => {});
  const [loaded] = await loadNotes(ctx.db, input.campaignId, { noteId: id });
  return (await project(ctx.db, input.campaignId, [loaded!], member))[0]!;
}

export async function updateNote(
  ctx: AuthedCtx,
  input: {
    campaignId: string;
    noteId: string;
    expectedVersion: number;
    title?: string;
    body?: string;
    visibility?: NoteVisibility;
    memberIds?: string[];
    link?: LinkInput;
  },
): Promise<NoteDto> {
  const now = ctx.now();
  const { member, before, after, logId } = await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, input.campaignId);
    await tx.select({ id: note.id }).from(note).where(eq(note.id, input.noteId)).for('update');
    const current = (await loadNotes(tx, input.campaignId, { noteId: input.noteId }))[0] ?? fail('NOT_FOUND');
    if (!canRead(current.access, member)) fail('NOT_FOUND');
    if (!canEdit(current.access, member)) fail('FORBIDDEN');
    if (current.row.version !== input.expectedVersion)
      fail('VERSION_CONFLICT', { currentVersion: current.row.version });
    const visibility = input.visibility ?? current.access.visibility;
    const memberIds = input.memberIds ?? current.readers;
    const link: LinkInput =
      input.link !== undefined
        ? input.link
        : current.row.hexQ !== null
          ? { type: 'hex', q: current.row.hexQ, r: current.row.hexR! }
          : current.row.settlementId
            ? { type: 'settlement', settlementId: current.row.settlementId }
            : null;
    if (input.visibility !== undefined || input.memberIds !== undefined || input.link !== undefined) {
      await validate(
        tx,
        input.campaignId,
        member,
        visibility,
        memberIds,
        input.link !== undefined ? link : null,
      );
    }
    await tx
      .update(note)
      .set({
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.body !== undefined ? { body: input.body } : {}),
        visibility,
        ...(input.link !== undefined ? linkColumns(link) : {}),
        version: current.row.version + 1,
        updatedAt: now,
      })
      .where(eq(note.id, input.noteId));
    await setReaders(tx, input.noteId, visibility, memberIds, current.row.authorUserId);
    const shared = visibility === 'party' && current.access.visibility !== 'party';
    const logId = shared
      ? await logShared(ctx, tx, input.campaignId, input.title ?? current.row.title)
      : null;
    return { member, before: current.access.visibility, after: visibility, logId };
  });
  // Tell both the old and the new audience (a note that was shared and is now hidden must disappear).
  await notify(ctx, input.campaignId, before, after);
  if (logId !== null)
    await ctx.realtime
      .publish(campaignChannel(input.campaignId), {
        type: 'log.appended',
        campaignId: input.campaignId,
        id: logId,
      })
      .catch(() => {});
  const [loaded] = await loadNotes(ctx.db, input.campaignId, { noteId: input.noteId });
  return (await project(ctx.db, input.campaignId, [loaded!], member))[0]!;
}

export async function deleteNote(ctx: AuthedCtx, input: { campaignId: string; noteId: string }) {
  const visibility = await ctx.db.transaction(async (tx) => {
    const member = await requireMember(ctx, tx, input.campaignId);
    const current = (await loadNotes(tx, input.campaignId, { noteId: input.noteId }))[0] ?? fail('NOT_FOUND');
    if (!canRead(current.access, member)) fail('NOT_FOUND');
    if (!canDelete(current.access, member)) fail('FORBIDDEN');
    await tx.delete(note).where(eq(note.id, input.noteId));
    return current.access.visibility;
  });
  await notify(ctx, input.campaignId, visibility);
  return { ok: true as const };
}
