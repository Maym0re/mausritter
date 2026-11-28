import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { srd } from '@mausritter/rules';
import {
  campaignChannel,
  type CardContentDto,
  type CardSourceInput,
  type CampaignEvent,
  type ShownCardDto,
} from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import type { Db, Tx } from '../../db/client';
import { adventureSite, character, shownCard } from '../../db/schema';
import { fail } from '../../errors';
import { appendLog, findMember, lockCampaign } from '../campaigns/repo';
import { can, type Member } from '../campaigns/policy';
import { canRead } from '../notes/policy';
import { loadNotes } from '../notes/service';

type Conn = Db | Tx;
type Row = typeof shownCard.$inferSelect;
/** What is stored: the DTO's content without URLs, which are derived from `assetId` when read. */
type StoredContent = Exclude<CardContentDto, { kind: 'creature' }> | { kind: 'creature'; name: string };

/**
 * Encounter cards (docs/design/tabletop.md). The GM shows one card at a time; it is a snapshot of the source,
 * so the card never exposes more than the GM chose. Showing is logged for everyone; hiding is not.
 */

async function requireMember(ctx: AuthedCtx, conn: Conn, campaignId: string): Promise<Member> {
  return (await findMember(conn, campaignId, ctx.userId)) ?? fail('NOT_FOUND');
}

async function notify(ctx: AuthedCtx, event: CampaignEvent) {
  try {
    await ctx.realtime.publish(campaignChannel(event.campaignId), event);
  } catch (e) {
    console.error('realtime publish failed', { campaignId: event.campaignId, error: String(e) });
  }
}

function toDto(row: Row): ShownCardDto {
  const stored = row.content as StoredContent;
  const content: CardContentDto =
    stored.kind === 'creature'
      ? {
          kind: 'creature',
          name: stored.name,
          portraitUrl: row.assetId ? `/api/assets/${row.campaignId}/${row.assetId}` : null,
        }
      : stored;
  return { id: row.id, shownAt: row.shownAt.toISOString(), caption: row.caption, content };
}

/** The headline of a card, for the log. */
function titleOf(content: StoredContent): string {
  switch (content.kind) {
    case 'creature':
      return content.name;
    case 'bestiary':
      return srd.CREATURES.find((c) => c.key === content.key)?.name ?? content.key;
    case 'note':
    case 'custom':
      return content.title;
    case 'room':
      return `${content.siteName} · ${content.room}`;
  }
}

/** Builds the snapshot from the source. Anything the GM can't see, or that isn't in this campaign, is not found. */
async function snapshot(
  tx: Tx,
  member: Member,
  campaignId: string,
  source: CardSourceInput,
): Promise<{ content: StoredContent; assetId: string | null }> {
  switch (source.kind) {
    case 'creature': {
      const [row] = await tx
        .select({ name: character.name, portraitAssetId: character.portraitAssetId })
        .from(character)
        .where(and(eq(character.id, source.characterId), eq(character.campaignId, campaignId)))
        .limit(1);
      if (!row) return fail('NOT_FOUND');
      return { content: { kind: 'creature', name: row.name }, assetId: row.portraitAssetId };
    }
    case 'bestiary':
      return { content: { kind: 'bestiary', key: source.key }, assetId: null };
    case 'note': {
      const [loaded] = await loadNotes(tx, campaignId, { noteId: source.noteId });
      // Private notes stay private even from GMs, so a GM can't show someone else's.
      if (!loaded || !canRead(loaded.access, member)) return fail('NOT_FOUND');
      return { content: { kind: 'note', title: loaded.row.title, body: loaded.row.body }, assetId: null };
    }
    case 'room': {
      const [site] = await tx
        .select({ name: adventureSite.name, document: adventureSite.document })
        .from(adventureSite)
        .where(and(eq(adventureSite.id, source.siteId), eq(adventureSite.campaignId, campaignId)))
        .limit(1);
      const room = site?.document.rooms[source.room];
      if (!site || !room) return fail('NOT_FOUND');
      return {
        content: {
          kind: 'room',
          siteName: site.name,
          room: source.room + 1,
          type: room.type,
          detail: room.detail,
        },
        assetId: null,
      };
    }
    case 'custom':
      return { content: { kind: 'custom', title: source.title, text: source.text }, assetId: null };
  }
}

export async function getShown(ctx: AuthedCtx, input: { campaignId: string }): Promise<ShownCardDto | null> {
  await requireMember(ctx, ctx.db, input.campaignId);
  const [row] = await ctx.db
    .select()
    .from(shownCard)
    .where(eq(shownCard.campaignId, input.campaignId))
    .limit(1);
  return row ? toDto(row) : null;
}

export async function showCard(
  ctx: AuthedCtx,
  input: { campaignId: string; source: CardSourceInput; caption?: string },
): Promise<ShownCardDto> {
  const member = await requireMember(ctx, ctx.db, input.campaignId);
  if (!can.editCampaign(member)) fail('FORBIDDEN');
  const { row, logId } = await ctx.db.transaction(async (tx) => {
    if (!(await lockCampaign(tx, input.campaignId))) fail('NOT_FOUND');
    const { content, assetId } = await snapshot(tx, member, input.campaignId, input.source);
    const values = {
      campaignId: input.campaignId,
      id: randomUUID(),
      content,
      caption: input.caption ? input.caption : null,
      assetId,
      shownAt: ctx.now(),
    };
    const [saved] = await tx
      .insert(shownCard)
      .values(values)
      .onConflictDoUpdate({ target: shownCard.campaignId, set: values })
      .returning();
    const logId = await appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'card.shown',
      payload: { title: titleOf(content) },
      visibility: 'all',
      at: ctx.now(),
    });
    return { row: saved!, logId };
  });
  await notify(ctx, { type: 'card.changed', campaignId: input.campaignId });
  await notify(ctx, { type: 'log.appended', campaignId: input.campaignId, id: logId });
  return toDto(row);
}

export async function hideCard(ctx: AuthedCtx, input: { campaignId: string }): Promise<{ hidden: boolean }> {
  const member = await requireMember(ctx, ctx.db, input.campaignId);
  if (!can.editCampaign(member)) fail('FORBIDDEN');
  const deleted = await ctx.db
    .delete(shownCard)
    .where(eq(shownCard.campaignId, input.campaignId))
    .returning({ id: shownCard.id });
  if (deleted.length) await notify(ctx, { type: 'card.changed', campaignId: input.campaignId });
  return { hidden: deleted.length > 0 };
}

/** Whether an asset is the portrait on the card the table can see now (players may then load it). */
export async function isShownAsset(conn: Conn, campaignId: string, assetId: string): Promise<boolean> {
  const [row] = await conn
    .select({ id: shownCard.id })
    .from(shownCard)
    .where(and(eq(shownCard.campaignId, campaignId), eq(shownCard.assetId, assetId)))
    .limit(1);
  return row !== undefined;
}
