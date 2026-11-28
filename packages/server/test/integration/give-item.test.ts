import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { finalizeMouse, rollMouseDraft, seededRng } from '@mausritter/rules';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

/** Playtest PT-004: handing an item to another mouse (INV-GIVE-1). */
let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OLIVE = 'player-olive';
const OUTSIDER = 'outsider';
let campaignId = '';
let pip = '';
let olive = '';
let rat = '';
let n = 0;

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
function newMouse(seed: string) {
  const mouse = finalizeMouse(
    rollMouseDraft(seededRng(seed)),
    { name: `Mouse ${seed}`, weapon: 'weapon.medium', weaponName: 'Sword' },
    () => `give-${++n}`,
  );
  return {
    campaignId,
    name: mouse.name,
    background: mouse.background,
    birthsign: mouse.birthsign,
    disposition: mouse.disposition,
    coat: mouse.coat,
    physicalDetail: mouse.physicalDetail,
    state: mouse.state,
    hirelings: [...mouse.hirelings],
  };
}
const sheet = (userId: string, characterId: string) =>
  call(router.character.get, { campaignId, characterId }, as(userId));
const give = (userId: string | null, characterId: string, entryId: string, toCharacterId: string) =>
  call(router.character.giveEntry, { campaignId, characterId, entryId, toCharacterId }, as(userId));

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OLIVE, 'Olive'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Gifts' }, as(GM))).id;
  for (const player of [PIP, OLIVE]) {
    const { token } = await call(router.invite.create, { campaignId }, as(GM));
    await call(router.invite.accept, { token }, as(player));
  }
  pip = (await call(router.character.create, newMouse('pip'), as(PIP))).id;
  olive = (await call(router.character.create, newMouse('olive'), as(OLIVE))).id;
  rat = (await call(router.character.createCreature, { campaignId, creatureKey: 'rat' }, as(GM))).id;
});
afterAll(async () => env.handle.close());

describe('giving an item (INV-GIVE-1)', () => {
  it('the giver’s player hands an item over; it keeps its usage and leaves the giver', async () => {
    const before = await sheet(PIP, pip);
    const torches = before.state.inventory.entries.find((e) => e.kind === 'item' && e.name === 'Torches')!;
    await call(
      router.character.markUsage,
      { campaignId, characterId: pip, entryId: torches.id, delta: 1 },
      as(PIP),
    );
    const after = await give(PIP, pip, torches.id, olive);
    expect(after.state.inventory.entries.some((e) => e.id === torches.id)).toBe(false);
    const received = (await sheet(OLIVE, olive)).state.inventory.entries.filter(
      (e) => e.kind === 'item' && e.name === 'Torches',
    );
    expect(received.some((e) => e.kind === 'item' && e.usage === 1)).toBe(true);
    const log = await call(router.play.log, { campaignId }, as(OLIVE));
    expect(log.map((e) => e.title)).toContain('Mouse pip gives Mouse olive the Torches');
  });

  it('authorisation matrix: anonymous, outsider, another player, GM', async () => {
    const item = (await sheet(PIP, pip)).state.inventory.entries.find((e) => e.kind === 'item')!;
    await expectError(give(null, pip, item.id, olive), 'UNAUTHORIZED');
    await expectError(give(OUTSIDER, pip, item.id, olive), 'NOT_FOUND');
    await expectError(give(OLIVE, pip, item.id, olive), 'FORBIDDEN');
    await give(GM, pip, item.id, olive);
  });

  it('players can’t reach creature sheets; GMs can arm them', async () => {
    const item = (await sheet(PIP, pip)).state.inventory.entries.find((e) => e.kind === 'item')!;
    await expectError(give(PIP, pip, item.id, rat), 'NOT_FOUND');
    await give(GM, pip, item.id, rat);
    // The hand-over to a creature is GM prep: players don't see it in the log.
    const log = await call(router.play.log, { campaignId }, as(PIP));
    expect(log.some((e) => e.title.includes('Rat'))).toBe(false);
  });

  it('conditions can’t be handed over, nor can an item go to its own owner', async () => {
    const s = await sheet(PIP, pip);
    const withCondition = await call(
      router.character.addEntry,
      {
        campaignId,
        characterId: pip,
        entry: { kind: 'condition', conditionKey: 'frightened' },
        slots: [],
      } as never,
      as(PIP),
    );
    const cond = withCondition.state.inventory.entries.find((e) => e.kind === 'condition')!;
    await expectError(give(PIP, pip, cond.id, olive), 'RULE_VIOLATION', { rule: 'CONDITION_NOT_GIVEABLE' });
    const item = s.state.inventory.entries.find((e) => e.kind === 'item');
    if (item) await expectError(give(PIP, pip, item.id, pip), 'RULE_VIOLATION', { rule: 'SAME_CHARACTER' });
  });

  it('a custom condition can carry what it does and how to clear it (PT-012)', async () => {
    const s = await call(
      router.character.addEntry,
      {
        campaignId,
        characterId: olive,
        entry: {
          kind: 'condition',
          conditionKey: 'custom',
          label: 'Empty dreams',
          notes: 'No dreams; 10% less XP. Clear: recover from Drained.',
        },
        slots: [],
      },
      as(OLIVE),
    );
    expect(
      s.state.inventory.entries.find((e) => e.kind === 'condition' && e.label === 'Empty dreams'),
    ).toMatchObject({
      notes: 'No dreams; 10% less XP. Clear: recover from Drained.',
    });
  });
});
