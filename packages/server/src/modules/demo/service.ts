import { createHash, randomUUID } from 'node:crypto';
import { and, count, eq, gte, inArray, isNotNull, lt, or } from 'drizzle-orm';
import { call } from '@orpc/server';
import { finalizeMouse, hexDistance, rollMouseDraft, seededRng } from '@mausritter/rules';
import type { Ctx } from '../../context';
import type { Db } from '../../db/client';
import { campaign, demoAccount, user } from '../../db/schema';
import { router } from '../../router';

/** ADR 0013: throwaway demo accounts with a seeded campaign. */
export const DEMO_TTL_MS = 24 * 60 * 60 * 1000;
export const DEMO_LIMITS = { perAddressPerHour: 5, totalPerHour: 200 } as const;
const HOUR_MS = 60 * 60 * 1000;

type Env = Pick<Ctx, 'db' | 'realtime' | 'now'>;

/** The address is never stored in the clear. */
export const hashAddress = (address: string, secret: string) =>
  createHash('sha256').update(`${secret}:${address}`).digest('hex');

/** null when a new demo may start, otherwise why not. */
export async function demoBlocked(db: Db, ipHash: string, now: Date): Promise<null | 'address' | 'busy'> {
  const since = new Date(now.getTime() - HOUR_MS);
  const [{ mine } = { mine: 0 }] = await db
    .select({ mine: count() })
    .from(demoAccount)
    .where(and(eq(demoAccount.ipHash, ipHash), gte(demoAccount.createdAt, since)));
  if (mine >= DEMO_LIMITS.perAddressPerHour) return 'address';
  const [{ all } = { all: 0 }] = await db
    .select({ all: count() })
    .from(demoAccount)
    .where(and(isNotNull(demoAccount.ipHash), gte(demoAccount.createdAt, since)));
  return all >= DEMO_LIMITS.totalPerHour ? 'busy' : null;
}

export async function findDemo(db: Db, userId: string) {
  const [row] = await db.select().from(demoAccount).where(eq(demoAccount.userId, userId)).limit(1);
  return row ?? null;
}

/** Deletes expired demo users and every campaign they created. Returns how many users went. */
export async function purgeExpiredDemos(db: Db, now: Date, batch = 100): Promise<number> {
  const expired = await db
    .select({ userId: demoAccount.userId, campaignId: demoAccount.campaignId })
    .from(demoAccount)
    .where(lt(demoAccount.expiresAt, now))
    .limit(batch);
  if (expired.length === 0) return 0;
  const userIds = expired.map((e) => e.userId);
  const campaignIds = expired.flatMap((e) => (e.campaignId ? [e.campaignId] : []));
  await db.transaction(async (tx) => {
    await tx
      .delete(campaign)
      .where(
        campaignIds.length
          ? or(inArray(campaign.createdBy, userIds), inArray(campaign.id, campaignIds))
          : inArray(campaign.createdBy, userIds),
      );
    await tx.delete(user).where(inArray(user.id, userIds));
  });
  return userIds.length;
}

const ENCOUNTERS = [
  'Two beetle foragers arguing over a fallen seed',
  'A lost mouse child looking for the way to the mill',
  'Rat scouts counting travellers from a hollow log',
  'A toad tollkeeper asleep on a mossy bridge',
  'The shadow of an owl gliding over the treetops',
  'A grass snake coiled across the path, digesting',
];

const WELCOME = `This campaign is a demo: try anything, nothing here is kept. It is deleted 24 hours after you started it.

Things to try as the GM:
- The table: roll dice, advance the clock, roll the weather and encounter checks.
- The map: reveal hexes, travel with the party, add markers.
- Bramble's sheet: move items between slots, mark usage, apply damage.
- Factions, roll tables, generators and the bestiary in the rules reference.

Bramble belongs to a demo player who exists only for this demo.`;

/**
 * Seeds the demo campaign through the real procedures, so it is exactly what a GM would build. `gmUserId` is the
 * account Better Auth just created for the visitor.
 */
export async function seedDemo(
  env: Env,
  input: { gmUserId: string; ipHash: string },
): Promise<{ campaignId: string }> {
  const now = env.now();
  const expiresAt = new Date(now.getTime() + DEMO_TTL_MS);
  // Recorded first, so a failed seed is still purged later.
  await env.db
    .insert(demoAccount)
    .values({ userId: input.gmUserId, ipHash: input.ipHash, expiresAt, createdAt: now });

  const playerId = randomUUID();
  await env.db.insert(user).values({
    id: playerId,
    name: 'Pip (demo player)',
    email: `demo-player-${playerId}@demo.invalid`,
    emailVerified: false,
  });
  await env.db.insert(demoAccount).values({ userId: playerId, expiresAt, createdAt: now });

  const gm = { context: { ...env, userId: input.gmUserId } };
  const player = { context: { ...env, userId: playerId } };

  const created = await call(
    router.campaign.create,
    { name: 'Demo: Bramblewick', description: 'A demo campaign, deleted 24 hours after it was started.' },
    gm,
  );
  const campaignId = created.id;
  await env.db.update(demoAccount).set({ campaignId }).where(eq(demoAccount.userId, input.gmUserId));

  const { token } = await call(router.invite.create, { campaignId }, gm);
  await call(router.invite.accept, { token }, player);

  const map = await call(router.map.generate, { campaignId, seed: 'bramblewick' }, gm);
  const start = map.hexes.find((h) => h.q === 0 && h.r === 0) ?? map.hexes[0];
  if (start) {
    await call(router.play.placeParty, { campaignId, hex: { q: start.q, r: start.r } }, gm);
    const near = map.hexes.filter((h) => hexDistance(h, start) === 1);
    if (near.length) {
      await call(
        router.map.setRevealed,
        { campaignId, hexes: near.map((h) => ({ q: h.q, r: h.r })), revealed: true },
        gm,
      );
    }
  }

  const mouse = finalizeMouse(
    rollMouseDraft(seededRng('bramblewick')),
    { name: 'Bramble', weapon: 'weapon.medium', weaponName: 'Needle' },
    () => randomUUID(),
  );
  await call(
    router.character.create,
    {
      campaignId,
      name: mouse.name,
      background: mouse.background,
      birthsign: mouse.birthsign,
      disposition: mouse.disposition,
      coat: mouse.coat,
      physicalDetail: mouse.physicalDetail,
      state: mouse.state,
      hirelings: [...mouse.hirelings],
    },
    player,
  );

  for (const [name, example] of [
    ['Rat bandits', 'rat-bandits'],
    ['Owl sorcerer', 'owl-sorcerer'],
  ] as const)
    await call(router.factions.create, { campaignId, name, example }, gm);
  await call(
    router.tables.create,
    { campaignId, name: 'Encounters on the Bramble Path', kind: 'encounter', die: 'd6', entries: ENCOUNTERS },
    gm,
  );
  await call(
    router.notes.create,
    { campaignId, title: 'Welcome to the demo', body: WELCOME, visibility: 'party' },
    gm,
  );
  return { campaignId };
}
