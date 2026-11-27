import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OUTSIDER = 'outsider';
let campaignId = '';
let snakeId = '';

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
  campaignId = (await call(router.campaign.create, { name: 'Beasts' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
});
afterAll(async () => env.handle.close());

describe('creature sheets (BEAST-1…3)', () => {
  it('only GMs add creatures', async () => {
    await expectError(
      call(router.character.createCreature, { campaignId, creatureKey: 'rat' }, as(PIP)),
      'FORBIDDEN',
    );
    await expectError(
      call(router.character.createCreature, { campaignId, creatureKey: 'rat' }, as(OUTSIDER)),
      'NOT_FOUND',
    );
    await expectError(
      call(router.character.createCreature, { campaignId, creatureKey: 'dragon' }, as(GM)),
      'RULE_VIOLATION',
      {
        rule: 'UNKNOWN_CREATURE',
      },
    );
  });

  it('a creature from the bestiary starts at its stat block, with a rolled variant', async () => {
    env.realtime.published.length = 0;
    const snake = await call(
      router.character.createCreature,
      { campaignId, creatureKey: 'snake', rollVariant: true },
      as(GM),
    );
    snakeId = snake.id;
    expect(snake).toMatchObject({
      kind: 'npc',
      state: { hp: { current: 12, max: 12 }, attributes: { str: { current: 12 } } },
      creature: {
        key: 'snake',
        kind: 'Snake',
        armour: 2,
        attacks: 'd8 bite',
        critical: expect.stringMatching(/^Swallow whole/),
      },
    });
    expect(snake.creature!.variant).toMatchObject({ title: 'Strange snakes' });
    expect(snake.name).toMatch(/\(Snake\)$/);
    expect(env.realtime.published.every((p) => p.channel === `campaign:${campaignId}:gm`)).toBe(true);
  });

  it('players never see creature sheets: not listed, NOT_FOUND to open or act on, not in their log', async () => {
    const list = await call(router.character.list, { campaignId }, as(PIP));
    expect(list.some((c) => c.kind === 'npc')).toBe(false);
    expect((await call(router.character.list, { campaignId }, as(GM))).some((c) => c.id === snakeId)).toBe(
      true,
    );
    await expectError(call(router.character.get, { campaignId, characterId: snakeId }, as(PIP)), 'NOT_FOUND');
    await expectError(
      call(router.character.applyDamage, { campaignId, characterId: snakeId, amount: 1 }, as(PIP)),
      'NOT_FOUND',
    );
    await expectError(
      call(
        router.play.rollSave,
        { campaignId, characterId: snakeId, attribute: 'wil', mode: 'normal' },
        as(PIP),
      ),
      'NOT_FOUND',
    );
    const log = await call(router.play.log, { campaignId }, as(PIP));
    expect(log.some((e) => e.title.includes('Snake'))).toBe(false);
  });

  it('natural armour reduces damage; its own critical damage replaces Injured (BEAST-2)', async () => {
    const hit = await call(
      router.character.applyDamage,
      { campaignId, characterId: snakeId, amount: 15 },
      as(GM),
    );
    expect(hit.outcome).toMatchObject({ prevented: 2, hpLost: 12, strLost: 1, needsStrSave: true });
    const after = await call(
      router.character.resolveStrSave,
      { campaignId, characterId: snakeId, passed: false },
      as(GM),
    );
    expect(after.state.status).toBe('active');
    expect(after.state.inventory.entries).toEqual([]);
    const gmLog = await call(router.play.log, { campaignId }, as(GM));
    expect(gmLog[0]).toMatchObject({
      hidden: true,
      title: expect.stringMatching(/fails the STR save — Swallow whole/),
    });
  });

  it('a creature without its own critical damage follows the standard rule', async () => {
    const mouse = await call(
      router.character.createCreature,
      { campaignId, creatureKey: 'mouse', name: 'Thistle' },
      as(GM),
    );
    expect(mouse.name).toBe('Thistle');
    await call(router.character.applyDamage, { campaignId, characterId: mouse.id, amount: 4 }, as(GM));
    const after = await call(
      router.character.resolveStrSave,
      { campaignId, characterId: mouse.id, passed: false },
      as(GM),
    );
    expect(after.state.status).toBe('incapacitated');
  });

  it('custom creatures need a stat block; morale saves on creatures are hidden GM rolls', async () => {
    await expectError(
      call(router.character.createCreature, { campaignId, creatureKey: null }, as(GM)),
      'RULE_VIOLATION',
      {
        rule: 'CUSTOM_STATS_REQUIRED',
      },
    );
    const beetle = await call(
      router.character.createCreature,
      {
        campaignId,
        creatureKey: null,
        custom: { kind: 'Giant beetle', hp: 8, str: 14, dex: 6, wil: 6, armour: 2, attacks: 'd8 mandibles' },
      },
      as(GM),
    );
    expect(beetle).toMatchObject({
      name: 'Giant beetle',
      creature: { key: null, armour: 2, attacks: 'd8 mandibles' },
    });
    const save = await call(
      router.play.rollSave,
      { campaignId, characterId: beetle.id, attribute: 'wil', mode: 'normal', label: 'morale' },
      as(GM),
    );
    expect(save.hidden).toBe(true);
  });
});
