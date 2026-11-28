import { and, asc, eq } from 'drizzle-orm';
import { recordPips } from '../purse/ledger';
import { InventoryDocumentSchema, type MouseState, type MouseStatus } from '@mausritter/rules';
import type { Db, Tx } from '../../db/client';
import { character, user } from '../../db/schema';

type Conn = Db | Tx;

export type CharacterRow = typeof character.$inferSelect;
export type CharacterWithOwner = { row: CharacterRow; ownerName: string | null };

/** JSONB is parsed on read: a corrupted or outdated document fails loudly instead of leaking into rules. */
export function rowToState(row: CharacterRow): MouseState {
  return {
    attributes: {
      str: { current: row.str, max: row.strMax },
      dex: { current: row.dex, max: row.dexMax },
      wil: { current: row.wil, max: row.wilMax },
    },
    hp: { current: row.hp, max: row.hpMax },
    pips: row.pips,
    xp: row.xp,
    level: row.level,
    status: row.status as MouseStatus,
    inventory: InventoryDocumentSchema.parse(row.inventory),
  };
}

export function stateToColumns(state: MouseState) {
  return {
    str: state.attributes.str.current,
    strMax: state.attributes.str.max,
    dex: state.attributes.dex.current,
    dexMax: state.attributes.dex.max,
    wil: state.attributes.wil.current,
    wilMax: state.attributes.wil.max,
    hp: state.hp.current,
    hpMax: state.hp.max,
    pips: state.pips,
    xp: state.xp,
    level: state.level,
    status: state.status,
    inventory: state.inventory,
  };
}

const withOwner = { row: character, ownerName: user.name };

export async function getCharacter(
  db: Conn,
  campaignId: string,
  id: string,
): Promise<CharacterWithOwner | null> {
  const rows = await db
    .select(withOwner)
    .from(character)
    .leftJoin(user, eq(user.id, character.ownerUserId))
    .where(and(eq(character.id, id), eq(character.campaignId, campaignId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function lockCharacter(tx: Tx, campaignId: string, id: string): Promise<CharacterRow | null> {
  const rows = await tx
    .select()
    .from(character)
    .where(and(eq(character.id, id), eq(character.campaignId, campaignId)))
    .limit(1)
    .for('update');
  return rows[0] ?? null;
}

export async function listCharacters(db: Conn, campaignId: string): Promise<CharacterWithOwner[]> {
  return db
    .select(withOwner)
    .from(character)
    .leftJoin(user, eq(user.id, character.ownerUserId))
    .where(eq(character.campaignId, campaignId))
    .orderBy(asc(character.createdAt));
}

export async function insertCharacter(tx: Tx, values: typeof character.$inferInsert): Promise<CharacterRow> {
  const rows = await tx.insert(character).values(values).returning();
  const row = rows[0]!;
  // The ledger starts with the pips the character was made with (docs/rules/purse.md).
  if (row.pips > 0)
    await recordPips(tx, {
      campaignId: row.campaignId,
      characterId: row.id,
      kind: 'start',
      delta: row.pips,
      purseAfter: row.pips,
      actorUserId: null,
      at: row.createdAt,
    });
  return row;
}

export async function updateCharacter(
  tx: Tx,
  id: string,
  patch: Partial<typeof character.$inferInsert>,
): Promise<CharacterRow> {
  const rows = await tx.update(character).set(patch).where(eq(character.id, id)).returning();
  return rows[0]!;
}

export async function deleteCharacter(tx: Tx, id: string): Promise<void> {
  await tx.delete(character).where(eq(character.id, id));
}

export async function ownerName(db: Conn, userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const rows = await db.select({ name: user.name }).from(user).where(eq(user.id, userId)).limit(1);
  return rows[0]?.name ?? null;
}

/** The employing mouse of a hireling, for display. */
export async function employerOf(db: Conn, row: CharacterRow): Promise<{ id: string; name: string } | null> {
  if (!row.employerId) return null;
  const rows = await db
    .select({ id: character.id, name: character.name })
    .from(character)
    .where(eq(character.id, row.employerId))
    .limit(1);
  return rows[0] ?? null;
}
