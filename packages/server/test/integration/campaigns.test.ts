import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'user-gm';
const PLAYER = 'user-player';
const OUTSIDER = 'user-outsider';

beforeAll(async () => {
  env = await setupTestDb();
  await env.addUser(GM, 'Gemma the GM');
  await env.addUser(PLAYER, 'Pip the Player');
  await env.addUser(OUTSIDER, 'Otto Outsider');
});
afterAll(async () => env.handle.close());
beforeEach(() => {
  env.realtime.published.length = 0;
});

const as = (userId: string | null) => ({ context: env.ctx(userId) });

async function expectError(promise: Promise<unknown>, code: string, data?: Record<string, unknown>) {
  const error = await promise.then(
    () => {
      throw new Error(`expected ${code}, got success`);
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ORPCError);
  expect((error as ORPCError<string, unknown>).code).toBe(code);
  if (data) expect((error as ORPCError<string, unknown>).data).toMatchObject(data);
}

async function newCampaign(name = 'Stumps') {
  return call(router.campaign.create, { name }, as(GM));
}

async function joinAsPlayer(campaignId: string, userId = PLAYER) {
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  return call(router.invite.accept, { token }, as(userId));
}

describe('campaign lifecycle', () => {
  it('creator becomes GM; list shows the campaign with its member count', async () => {
    const c = await newCampaign('  Stumps  ');
    expect(c).toMatchObject({ name: 'Stumps', role: 'gm', version: 0, season: 'spring' });
    const list = await call(router.campaign.list, undefined, as(GM));
    expect(list.find((x) => x.id === c.id)).toMatchObject({ memberCount: 1, role: 'gm' });
  });

  it('GM updates with optimistic concurrency', async () => {
    const c = await newCampaign();
    const updated = await call(
      router.campaign.update,
      { campaignId: c.id, expectedVersion: 0, name: 'Oak Grove', season: 'winter' },
      as(GM),
    );
    expect(updated).toMatchObject({ name: 'Oak Grove', season: 'winter', version: 1 });
    await expectError(
      call(router.campaign.update, { campaignId: c.id, expectedVersion: 0, name: 'Stale' }, as(GM)),
      'VERSION_CONFLICT',
      {
        currentVersion: 1,
      },
    );
    expect(env.realtime.published.map((p) => p.event.type)).toContain('campaign.updated');
  });

  it('replaying the old C1 attack shape is rejected by input validation', async () => {
    const c = await newCampaign();
    const attack = {
      campaignId: c.id,
      expectedVersion: 0,
      name: 'x',
      members: { create: { userId: OUTSIDER } },
      createdBy: OUTSIDER,
    };
    await expectError(call(router.campaign.update, attack as never, as(GM)), 'BAD_REQUEST');
    const members = await call(router.campaign.members, { campaignId: c.id }, as(GM));
    expect(members.map((m) => m.userId)).toEqual([GM]);
  });

  it('deleting requires the GM; afterwards the campaign is gone', async () => {
    const c = await newCampaign();
    await joinAsPlayer(c.id);
    await expectError(call(router.campaign.delete, { campaignId: c.id }, as(PLAYER)), 'FORBIDDEN');
    await call(router.campaign.delete, { campaignId: c.id }, as(GM));
    await expectError(call(router.campaign.get, { campaignId: c.id }, as(GM)), 'NOT_FOUND');
  });
});

describe('authorization matrix', () => {
  it('anonymous callers are rejected everywhere', async () => {
    const c = await newCampaign();
    await expectError(call(router.campaign.list, undefined, as(null)), 'UNAUTHORIZED');
    await expectError(call(router.campaign.get, { campaignId: c.id }, as(null)), 'UNAUTHORIZED');
    await expectError(call(router.invite.create, { campaignId: c.id }, as(null)), 'UNAUTHORIZED');
    await expectError(call(router.me.get, undefined, as(null)), 'UNAUTHORIZED');
  });

  it('non-members get NOT_FOUND (campaign ids cannot be probed)', async () => {
    const c = await newCampaign();
    for (const p of [
      call(router.campaign.get, { campaignId: c.id }, as(OUTSIDER)),
      call(router.campaign.members, { campaignId: c.id }, as(OUTSIDER)),
      call(router.campaign.update, { campaignId: c.id, expectedVersion: 0, name: 'x' }, as(OUTSIDER)),
      call(router.campaign.delete, { campaignId: c.id }, as(OUTSIDER)),
      call(router.invite.create, { campaignId: c.id }, as(OUTSIDER)),
      call(router.invite.list, { campaignId: c.id }, as(OUTSIDER)),
    ]) {
      await expectError(p, 'NOT_FOUND');
    }
  });

  it('players can read but not manage', async () => {
    const c = await newCampaign();
    await joinAsPlayer(c.id);
    expect(await call(router.campaign.get, { campaignId: c.id }, as(PLAYER))).toMatchObject({
      role: 'player',
    });
    await expectError(
      call(router.campaign.update, { campaignId: c.id, expectedVersion: 0, name: 'x' }, as(PLAYER)),
      'FORBIDDEN',
    );
    await expectError(call(router.invite.create, { campaignId: c.id }, as(PLAYER)), 'FORBIDDEN');
    await expectError(call(router.invite.list, { campaignId: c.id }, as(PLAYER)), 'FORBIDDEN');
    await expectError(
      call(router.campaign.removeMember, { campaignId: c.id, userId: GM }, as(PLAYER)),
      'FORBIDDEN',
    );
  });

  it('member lists never contain email addresses (audit H2)', async () => {
    const c = await newCampaign();
    await joinAsPlayer(c.id);
    const members = await call(router.campaign.members, { campaignId: c.id }, as(PLAYER));
    expect(JSON.stringify(members)).not.toContain('@example.test');
    expect(members.find((m) => m.userId === PLAYER)).toMatchObject({
      isYou: true,
      displayName: 'Pip the Player',
    });
  });
});

describe('invites', () => {
  it('outsider previews, accepts, and joins as player; accepting twice is harmless', async () => {
    const c = await newCampaign('Poppy Hollow');
    const { token, invite } = await call(router.invite.create, { campaignId: c.id, maxUses: 2 }, as(GM));
    expect(invite).toMatchObject({ status: 'active', uses: 0, maxUses: 2, role: 'player' });

    const preview = await call(router.invite.preview, { token }, as(OUTSIDER));
    expect(preview).toEqual({
      campaignName: 'Poppy Hollow',
      gmNames: ['Gemma the GM'],
      memberCount: 1,
      role: 'player',
      alreadyMember: false,
      campaignId: null,
    });
    expect(JSON.stringify(preview)).not.toContain('@');

    const joined = await call(router.invite.accept, { token }, as(OUTSIDER));
    expect(joined).toMatchObject({ id: c.id, role: 'player' });
    await call(router.invite.accept, { token }, as(OUTSIDER));
    const [listed] = await call(router.invite.list, { campaignId: c.id }, as(GM));
    expect(listed).toMatchObject({ uses: 1 });
    expect(env.realtime.published).toContainEqual({
      channel: `campaign:${c.id}`,
      event: { type: 'members.changed', campaignId: c.id },
    });
    // the GM's invite list (use counts) refreshes too
    expect(env.realtime.published).toContainEqual({
      channel: `campaign:${c.id}:gm`,
      event: { type: 'invites.changed', campaignId: c.id },
    });
  });

  it('invite changes are announced on the GM-only channel', async () => {
    const c = await newCampaign();
    await call(router.invite.create, { campaignId: c.id }, as(GM));
    expect(env.realtime.published).toContainEqual({
      channel: `campaign:${c.id}:gm`,
      event: { type: 'invites.changed', campaignId: c.id },
    });
  });

  it('revoked, expired, used-up and unknown tokens are refused', async () => {
    const c = await newCampaign();
    const revoked = await call(router.invite.create, { campaignId: c.id }, as(GM));
    await call(router.invite.revoke, { campaignId: c.id, inviteId: revoked.invite.id }, as(GM));
    await expectError(call(router.invite.accept, { token: revoked.token }, as(OUTSIDER)), 'INVITE_INVALID', {
      reason: 'revoked',
    });

    const single = await call(router.invite.create, { campaignId: c.id, maxUses: 1 }, as(GM));
    await call(router.invite.accept, { token: single.token }, as(PLAYER));
    await expectError(call(router.invite.accept, { token: single.token }, as(OUTSIDER)), 'INVITE_INVALID', {
      reason: 'used-up',
    });

    const short = await call(router.invite.create, { campaignId: c.id, expiresInDays: 1 }, as(GM));
    const before = env.clock.now;
    env.clock.now = new Date(before.getTime() + 2 * 24 * 60 * 60 * 1000);
    try {
      await expectError(call(router.invite.accept, { token: short.token }, as(OUTSIDER)), 'INVITE_INVALID', {
        reason: 'expired',
      });
    } finally {
      env.clock.now = before;
    }

    await expectError(
      call(router.invite.preview, { token: 'x'.repeat(32) }, as(OUTSIDER)),
      'INVITE_INVALID',
      { reason: 'not-found' },
    );
  });

  it('raw tokens are not stored', async () => {
    const c = await newCampaign();
    const { token } = await call(router.invite.create, { campaignId: c.id }, as(GM));
    const rows = await env.handle.db.query.campaignInvite.findMany();
    expect(JSON.stringify(rows)).not.toContain(token);
  });
});

describe('membership', () => {
  it('GM removes a player; the removed player loses access', async () => {
    const c = await newCampaign();
    await joinAsPlayer(c.id);
    await call(router.campaign.removeMember, { campaignId: c.id, userId: PLAYER }, as(GM));
    await expectError(call(router.campaign.get, { campaignId: c.id }, as(PLAYER)), 'NOT_FOUND');
  });

  it('the last GM cannot leave; players can', async () => {
    const c = await newCampaign();
    await joinAsPlayer(c.id);
    await expectError(call(router.campaign.leave, { campaignId: c.id }, as(GM)), 'LAST_GM');
    await call(router.campaign.leave, { campaignId: c.id }, as(PLAYER));
    const members = await call(router.campaign.members, { campaignId: c.id }, as(GM));
    expect(members.map((m) => m.userId)).toEqual([GM]);
  });

  it('a GM invite grants co-GM rights', async () => {
    const c = await newCampaign();
    const { token } = await call(router.invite.create, { campaignId: c.id, role: 'gm' }, as(GM));
    await call(router.invite.accept, { token }, as(OUTSIDER));
    await call(router.campaign.leave, { campaignId: c.id }, as(GM));
    expect(await call(router.campaign.get, { campaignId: c.id }, as(OUTSIDER))).toMatchObject({ role: 'gm' });
  });
});
