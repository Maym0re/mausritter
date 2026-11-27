import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { GENERATOR_KINDS } from '@mausritter/contracts';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OUTSIDER = 'outsider';
let campaignId = '';

const as = (userId: string | null) => ({ context: env.ctx(userId) });

async function expectError(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => {
      throw new Error(`expected ${code}`);
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ORPCError);
  expect((error as ORPCError<string, unknown>).code).toBe(code);
}

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Generators' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
});
afterAll(async () => env.handle.close());

describe('generators (GEN-1…3 and reused SRD tables)', () => {
  it('only GMs roll them', async () => {
    await expectError(
      call(router.generators.roll, { campaignId, generator: { kind: 'npc' } }, as(PIP)),
      'FORBIDDEN',
    );
    await expectError(
      call(router.generators.roll, { campaignId, generator: { kind: 'npc' } }, as(OUTSIDER)),
      'NOT_FOUND',
    );
    await expectError(
      call(router.generators.roll, { campaignId, generator: { kind: 'npc' } }, as(null)),
      'UNAUTHORIZED',
    );
  });

  it.each(GENERATOR_KINDS.map((k) => [k]))(
    '%s produces a titled result with lines and plain text',
    async (kind) => {
      const generator = (kind === 'morale' ? { kind, wil: 7 } : { kind }) as never;
      const r = await call(router.generators.roll, { campaignId, generator }, as(GM));
      expect(r.kind).toBe(kind);
      expect(r.title.length).toBeGreaterThan(2);
      expect(r.lines.length).toBeGreaterThan(0);
      expect(r.text).toBe(r.lines.map((l) => `${l.label}: ${l.value}`).join('\n'));
    },
  );

  it('an NPC has the SRD fields', async () => {
    const r = await call(router.generators.roll, { campaignId, generator: { kind: 'npc' } }, as(GM));
    expect(r.lines.map((l) => l.label)).toEqual([
      'Social position',
      'Birthsign',
      'Appearance',
      'Quirk',
      'Wants',
      'Relationship',
    ]);
  });

  it('treasure honours the bonus questions; morale reports holding or fleeing', async () => {
    const hoard = await call(
      router.generators.roll,
      { campaignId, generator: { kind: 'treasure', bonuses: 4 } },
      as(GM),
    );
    expect(hoard.lines).toHaveLength(6);
    const morale = await call(
      router.generators.roll,
      { campaignId, generator: { kind: 'morale', wil: 20 } },
      as(GM),
    );
    expect(morale.title).toBe('Morale: holds');
    const broken = await call(
      router.generators.roll,
      { campaignId, generator: { kind: 'morale', wil: 0 } },
      as(GM),
    );
    expect(broken.title).toBe('Morale: flees or surrenders');
  });

  it('results are hidden GM log entries unless shared', async () => {
    const hidden = await call(router.generators.roll, { campaignId, generator: { kind: 'tavern' } }, as(GM));
    expect(hidden.log).toMatchObject({ title: hidden.title, hidden: true });
    let playerLog = await call(router.play.log, { campaignId }, as(PIP));
    expect(playerLog.some((e) => e.id === hidden.log.id)).toBe(false);

    const shared = await call(
      router.generators.roll,
      { campaignId, generator: { kind: 'seed', mode: 'mixed' }, share: true },
      as(GM),
    );
    playerLog = await call(router.play.log, { campaignId }, as(PIP));
    expect(playerLog[0]).toMatchObject({ id: shared.log.id, title: shared.title, hidden: false });
  });
});
