import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OUTSIDER = 'outsider';
let campaignId = '';

const as = (userId: string | null) => ({ context: env.ctx(userId) });

async function expectError(promise: Promise<unknown>, code: string, data?: Record<string, unknown>) {
  const error = await promise.then(
    () => {
      throw new Error(`expected ${code}`);
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ORPCError);
  expect((error as ORPCError<string, unknown>).code).toBe(code);
  if (data) expect((error as ORPCError<string, unknown>).data).toMatchObject(data);
}

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Factions' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
});
afterAll(async () => env.handle.close());

describe('factions', () => {
  it('the GM creates a faction from an SRD example, with its resources and goals', async () => {
    const rats = await call(
      router.factions.create,
      { campaignId, name: 'Rat bandits', example: 'rat-bandits' },
      as(GM),
    );
    expect(rats.resources.map((r) => r.name)).toEqual(['Ruthless gang', 'Secret hideout']);
    expect(rats.goals.map((g) => [g.name, g.marks, g.progress])).toEqual([
      ['Dominate a trade route', 2, 0],
      ['Establish protection racket', 3, 0],
      ['Capture a fortress', 4, 0],
    ]);
    expect(rats.currentGoalId).toBe(rats.goals[0]!.id);
    expect(rats.canFieldWarband).toBe(false);
    expect(env.realtime.published.at(-1)).toMatchObject({
      channel: `campaign:${campaignId}:gm`,
      event: { type: 'factions.changed' },
    });
    await expectError(
      call(router.factions.create, { campaignId, name: 'Nope', example: 'no-such' }, as(GM)),
      'FACTION_RULE',
      { rule: 'UNKNOWN_EXAMPLE' },
    );
  });

  it('players, non-members and anonymous users cannot see or change factions', async () => {
    await expectError(call(router.factions.list, { campaignId }, as(PIP)), 'FORBIDDEN');
    await expectError(call(router.factions.create, { campaignId, name: 'Mine' }, as(PIP)), 'FORBIDDEN');
    await expectError(call(router.factions.list, { campaignId }, as(OUTSIDER)), 'NOT_FOUND');
    await expectError(call(router.factions.list, { campaignId }, as(null)), 'UNAUTHORIZED');
    const rats = (await call(router.factions.list, { campaignId }, as(GM))).find(
      (f) => f.name === 'Rat bandits',
    );
    const ref = { campaignId, factionId: rats!.id };
    await expectError(call(router.factions.advance, ref, as(PIP)), 'FORBIDDEN');
    await expectError(
      call(router.factions.interfere, { ...ref, goalId: rats!.goals[0]!.id, amount: -1 }, as(PIP)),
      'FORBIDDEN',
    );
    await expectError(call(router.factions.delete, ref, as(PIP)), 'FORBIDDEN');
  });

  it('editing replaces resources and goals; a third resource fields a warband; progress cannot exceed marks', async () => {
    const rats = (await call(router.factions.list, { campaignId }, as(GM))).find(
      (f) => f.name === 'Rat bandits',
    );
    const ref = { campaignId, factionId: rats!.id };
    const updated = await call(
      router.factions.update,
      {
        ...ref,
        expectedVersion: rats!.version,
        notes: 'Based in the old drain',
        resources: [...rats!.resources, { name: 'Stolen crossbows' }],
      },
      as(GM),
    );
    expect(updated.canFieldWarband).toBe(true);
    expect(updated.resources[0]!.id).toBe(rats!.resources[0]!.id);
    expect(updated.resources[2]!.id).toEqual(expect.any(String));
    await expectError(
      call(router.factions.update, { ...ref, expectedVersion: rats!.version, notes: 'stale' }, as(GM)),
      'VERSION_CONFLICT',
    );
    await expectError(
      call(
        router.factions.update,
        { ...ref, expectedVersion: updated.version, goals: [{ name: 'Too far', marks: 2, progress: 3 }] },
        as(GM),
      ),
      'FACTION_RULE',
      { rule: 'PROGRESS_OVER_MARKS' },
    );
  });

  it('advance rolls d6 + relevant resources − rival resources for the current goal, into the GM log only', async () => {
    const owl = await call(
      router.factions.create,
      { campaignId, name: 'Owl sorcerer', example: 'owl-sorcerer' },
      as(GM),
    );
    const rats = (await call(router.factions.list, { campaignId }, as(GM))).find(
      (f) => f.name === 'Rat bandits',
    );
    const ref = { campaignId, factionId: rats!.id };
    const goalId = rats!.currentGoalId!;
    // Three relevant resources make 4+ certain; the rival's resources are named but none picked.
    const result = await call(
      router.factions.advance,
      {
        ...ref,
        relevantResourceIds: rats!.resources.map((r) => r.id),
        rival: { factionId: owl.id, resourceIds: [] },
      },
      as(GM),
    );
    expect(result.goalId).toBe(goalId);
    expect(result.roll.bonus).toBe(3);
    expect(result.roll.total).toBe(result.roll.roll + 3);
    expect(result.roll.marks).toBeGreaterThanOrEqual(1);
    const goal = result.faction.goals.find((g) => g.id === goalId)!;
    expect(goal.progress).toBe(Math.min(2, result.roll.marks));
    expect(result.log).toMatchObject({ hidden: true, kind: 'roll' });
    expect(result.log.title).toContain('Rat bandits works towards “Dominate a trade route”');

    const publicLog = await call(router.play.log, { campaignId }, as(PIP));
    expect(JSON.stringify(publicLog)).not.toContain('Rat bandits');

    await expectError(
      call(router.factions.advance, { ...ref, relevantResourceIds: ['nope'] }, as(GM)),
      'FACTION_RULE',
      {
        rule: 'UNKNOWN_RESOURCE',
      },
    );
    await expectError(
      call(router.factions.advance, { ...ref, rival: { factionId: rats!.id, resourceIds: [] } }, as(GM)),
      'FACTION_RULE',
      { rule: 'RIVAL_IS_SELF' },
    );
    await expectError(
      call(
        router.factions.advance,
        { ...ref, rival: { factionId: owl.id, resourceIds: [rats!.resources[0]!.id] } },
        as(GM),
      ),
      'FACTION_RULE',
      { rule: 'UNKNOWN_RESOURCE' },
    );
  });

  it('interference marks or erases progress; finishing a goal asks for a resource; no goal left → no roll', async () => {
    const blank = await call(router.factions.create, { campaignId, name: 'Hedge witches' }, as(GM));
    const ref = { campaignId, factionId: blank.id };
    const withGoal = await call(
      router.factions.update,
      { ...ref, expectedVersion: blank.version, goals: [{ name: 'Brew a storm', marks: 2 }] },
      as(GM),
    );
    const goalId = withGoal.goals[0]!.id;
    const helped = await call(
      router.factions.interfere,
      { ...ref, goalId, amount: 3, note: 'Found the herbs' },
      as(GM),
    );
    expect(helped.completed).toBe(true);
    expect(helped.faction.goals[0]).toMatchObject({ progress: 2, complete: true });
    expect(helped.faction.currentGoalId).toBeNull();
    expect(helped.log.detail).toContain('goal complete');
    await expectError(call(router.factions.advance, ref, as(GM)), 'FACTION_RULE', {
      rule: 'NO_CURRENT_GOAL',
    });

    const setBack = await call(router.factions.interfere, { ...ref, goalId, amount: -1 }, as(GM));
    expect(setBack.completed).toBe(false);
    expect(setBack.faction.goals[0]!.progress).toBe(1);
    await expectError(
      call(router.factions.interfere, { ...ref, goalId: 'nope', amount: 1 }, as(GM)),
      'FACTION_RULE',
      {
        rule: 'UNKNOWN_GOAL',
      },
    );
    await expectError(call(router.factions.interfere, { ...ref, goalId, amount: 4 }, as(GM)), 'BAD_REQUEST');
  });

  it('delete removes the faction', async () => {
    const temp = await call(router.factions.create, { campaignId, name: 'Temporary' }, as(GM));
    await call(router.factions.delete, { campaignId, factionId: temp.id }, as(GM));
    const names = (await call(router.factions.list, { campaignId }, as(GM))).map((f) => f.name);
    expect(names).not.toContain('Temporary');
  });
});
