import { describe, expect, it, vi } from 'vitest';
import { can } from '../../src/modules/campaigns/policy';
import { inviteStatus } from '../../src/modules/campaigns/projections';
import { hashInviteToken } from '../../src/modules/campaigns/service';
import { InMemoryRealtime } from '../../src/realtime';
import { readEnv } from '../../src/env';

const gm = { campaignId: 'c', userId: 'g', role: 'gm' as const };
const player = { campaignId: 'c', userId: 'p', role: 'player' as const };

describe('policy', () => {
  it('only GMs edit, delete and manage invites', () => {
    for (const rule of [can.editCampaign, can.deleteCampaign, can.manageInvites]) {
      expect(rule(gm)).toBe(true);
      expect(rule(player)).toBe(false);
      expect(rule(null)).toBe(false);
    }
  });

  it('GMs remove others, never themselves via removeMember', () => {
    expect(can.removeMember(gm, player)).toBe(true);
    expect(can.removeMember(gm, gm)).toBe(false);
    expect(can.removeMember(player, gm)).toBe(false);
  });
});

describe('invite status', () => {
  const base = {
    id: 'i',
    campaignId: 'c',
    tokenHash: 'h',
    role: 'player',
    expiresAt: new Date('2026-12-01T00:00:00Z'),
    maxUses: 2,
    uses: 0,
    revokedAt: null,
    createdBy: 'g',
    createdAt: new Date('2026-11-27T00:00:00Z'),
  };
  const now = new Date('2026-11-28T00:00:00Z');
  it('derives status with revoked > expired > used-up > active precedence', () => {
    expect(inviteStatus(base, now)).toBe('active');
    expect(inviteStatus({ ...base, uses: 2 }, now)).toBe('used-up');
    expect(inviteStatus({ ...base, expiresAt: now }, now)).toBe('expired');
    expect(inviteStatus({ ...base, revokedAt: now, expiresAt: now }, now)).toBe('revoked');
  });

  it('hashes tokens deterministically (sha256 hex)', () => {
    expect(hashInviteToken('abc')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInviteToken('abc')).toBe(hashInviteToken('abc'));
  });
});

describe('InMemoryRealtime', () => {
  it('delivers to channel subscribers only and isolates failing listeners', async () => {
    const rt = new InMemoryRealtime();
    const a = vi.fn();
    const off = rt.subscribe('campaign:1', () => {
      throw new Error('broken listener');
    });
    rt.subscribe('campaign:1', a);
    rt.subscribe('campaign:2', () => a('wrong'));
    await rt.publish('campaign:1', {
      type: 'members.changed',
      campaignId: '7f1d9a2e-3b4c-4d5e-8f60-718293a4b5c6',
    });
    expect(a).toHaveBeenCalledTimes(1);
    off();
    expect(rt.subscriberCount('campaign:1')).toBe(1);
  });
});

describe('env', () => {
  it('requires a long secret and applies defaults', () => {
    expect(() => readEnv({ BETTER_AUTH_SECRET: 'short' })).toThrow(/BETTER_AUTH_SECRET/);
    const env = readEnv({ BETTER_AUTH_SECRET: 'x'.repeat(32) });
    expect(env).toMatchObject({
      DATABASE_URL: 'pglite://./.data/dev',
      APP_URL: 'http://localhost:3000',
      AUTO_MIGRATE: false,
    });
  });
});
