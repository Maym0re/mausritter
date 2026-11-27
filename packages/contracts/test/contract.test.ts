import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { contract, CreateCampaignInput, UpdateCampaignInput, CreateInviteInput } from '../src';

type AnyProcedure = { '~orpc': { inputSchema?: z.ZodType } };

function procedures(node: unknown, path: string[] = []): Array<[string, AnyProcedure]> {
  if (node && typeof node === 'object' && '~orpc' in node) return [[path.join('.'), node as AnyProcedure]];
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => procedures(v, [...path, k]));
}

describe('contract', () => {
  it('every procedure input rejects unknown keys (no mass assignment, audit C1)', () => {
    const all = procedures(contract);
    expect(all.length).toBeGreaterThanOrEqual(14);
    expect(all.filter(([, p]) => p['~orpc'].inputSchema).length).toBeGreaterThanOrEqual(12);
    for (const [name, proc] of all) {
      const schema = proc['~orpc'].inputSchema;
      if (!schema) continue;
      const probe = schema.safeParse({ __unexpected: true });
      expect(probe.success, `${name} accepted an unknown key`).toBe(false);
      if (!probe.success) {
        expect(
          probe.error.issues.some((i) => i.code === 'unrecognized_keys' || i.code === 'invalid_type'),
          name,
        ).toBe(true);
      }
    }
  });

  it('trims and bounds campaign names', () => {
    expect(CreateCampaignInput.parse({ name: '  Stumps  ' })).toEqual({ name: 'Stumps' });
    expect(CreateCampaignInput.safeParse({ name: '   ' }).success).toBe(false);
    expect(CreateCampaignInput.safeParse({ name: 'x'.repeat(81) }).success).toBe(false);
  });

  it('rejects ORM-shaped update payloads', () => {
    const campaignId = '7f1d9a2e-3b4c-4d5e-8f60-718293a4b5c6';
    expect(UpdateCampaignInput.safeParse({ campaignId, expectedVersion: 0, gmId: 'x' }).success).toBe(false);
    expect(
      UpdateCampaignInput.safeParse({ campaignId, expectedVersion: 0, members: { create: {} } }).success,
    ).toBe(false);
  });

  it('applies invite defaults', () => {
    const parsed = CreateInviteInput.parse({ campaignId: '7f1d9a2e-3b4c-4d5e-8f60-718293a4b5c6' });
    expect(parsed).toMatchObject({ role: 'player', expiresInDays: 7, maxUses: null });
  });
});
