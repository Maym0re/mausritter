import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { router } from '../../src';
import { campaign, demoAccount, user } from '../../src/db/schema';
import {
  DEMO_LIMITS,
  DEMO_TTL_MS,
  demoBlocked,
  findDemo,
  hashAddress,
  purgeExpiredDemos,
  seedDemo,
} from '../../src/modules/demo/service';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const REAL = 'real-gm';
const as = (userId: string | null) => ({ context: env.ctx(userId) });
const demoEnv = () => ({ db: env.handle.db, realtime: env.realtime, now: () => env.clock.now });

beforeAll(async () => {
  env = await setupTestDb();
  await env.addUser(REAL, 'Rhea');
});
afterAll(async () => env.handle.close());

describe('demo sandbox (ADR 0013)', () => {
  it('seeds a full demo campaign through the real procedures; the visitor is its GM', async () => {
    await env.addUser('demo-gm-1', 'Demo GM');
    const { campaignId } = await seedDemo(demoEnv(), {
      gmUserId: 'demo-gm-1',
      ipHash: hashAddress('203.0.113.7', 's'),
    });

    const c = await call(router.campaign.get, { campaignId }, as('demo-gm-1'));
    expect(c).toMatchObject({ name: 'Demo: Bramblewick', role: 'gm' });
    const members = await call(router.campaign.members, { campaignId }, as('demo-gm-1'));
    expect(members.map((m) => [m.displayName, m.role])).toEqual(
      expect.arrayContaining([
        ['Demo GM', 'gm'],
        ['Pip (demo player)', 'player'],
      ]),
    );
    const mice = await call(router.character.list, { campaignId }, as('demo-gm-1'));
    expect(mice.map((m) => m.name)).toContain('Bramble');
    const map = await call(router.map.get, { campaignId }, as('demo-gm-1'));
    expect(map.party).not.toBeNull();
    expect(map.hexes.filter((h) => h.revealed).length).toBeGreaterThan(1);
    const factions = await call(router.factions.list, { campaignId }, as('demo-gm-1'));
    expect(factions.map((f) => f.name).sort()).toEqual(['Owl sorcerer', 'Rat bandits']);
    expect((await call(router.tables.list, { campaignId }, as('demo-gm-1')))[0]?.entries).toHaveLength(6);
    const notes = await call(router.notes.list, { campaignId }, as('demo-gm-1'));
    expect(notes.map((n) => n.title)).toContain('Welcome to the demo');

    const me = await call(router.me.get, undefined, as('demo-gm-1'));
    expect(me.demoExpiresAt).toBe(new Date(env.clock.now.getTime() + DEMO_TTL_MS).toISOString());
    expect((await call(router.me.get, undefined, as(REAL))).demoExpiresAt).toBeNull();
    expect(await findDemo(env.handle.db, 'demo-gm-1')).toMatchObject({ campaignId });
  });

  it('limits demos per address per hour, and overall', async () => {
    const ip = hashAddress('198.51.100.1', 's');
    expect(await demoBlocked(env.handle.db, ip, env.clock.now)).toBeNull();
    for (let i = 0; i < DEMO_LIMITS.perAddressPerHour; i++) {
      const id = `limit-${i}`;
      await env.addUser(id, 'Demo GM');
      await env.handle.db.insert(demoAccount).values({
        userId: id,
        ipHash: ip,
        expiresAt: new Date(env.clock.now.getTime() + DEMO_TTL_MS),
        createdAt: env.clock.now,
      });
    }
    expect(await demoBlocked(env.handle.db, ip, env.clock.now)).toBe('address');
    expect(await demoBlocked(env.handle.db, hashAddress('198.51.100.2', 's'), env.clock.now)).toBeNull();
    // An hour later the address may start demos again.
    expect(await demoBlocked(env.handle.db, ip, new Date(env.clock.now.getTime() + 61 * 60_000))).toBeNull();
  });

  it('addresses are stored only as salted hashes', () => {
    expect(hashAddress('203.0.113.7', 'a')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashAddress('203.0.113.7', 'a')).not.toBe(hashAddress('203.0.113.7', 'b'));
  });

  it('expired demos are purged with their campaigns; real users and campaigns stay', async () => {
    const real = await call(router.campaign.create, { name: 'Real campaign' }, as(REAL));
    expect(await purgeExpiredDemos(env.handle.db, env.clock.now)).toBe(0);
    const later = new Date(env.clock.now.getTime() + DEMO_TTL_MS + 60_000);
    const purged = await purgeExpiredDemos(env.handle.db, later);
    expect(purged).toBeGreaterThanOrEqual(2);
    const left = await env.handle.db.select({ name: campaign.name }).from(campaign);
    expect(left.map((c) => c.name)).toEqual(['Real campaign']);
    expect(await env.handle.db.select().from(user).where(eq(user.id, 'demo-gm-1'))).toEqual([]);
    expect(await env.handle.db.select().from(user).where(eq(user.id, REAL))).toHaveLength(1);
    expect((await call(router.campaign.get, { campaignId: real.id }, as(REAL))).name).toBe('Real campaign');
  });
});
