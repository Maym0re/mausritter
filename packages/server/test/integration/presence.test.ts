import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { finalizeMouse, rollMouseDraft, seededRng } from '@mausritter/rules';
import { router } from '../../src';
import { commandReceipt } from '../../src/db/schema';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OUTSIDER = 'outsider';
let campaignId = '';
let n = 0;

const as = (userId: string | null) => ({ context: env.ctx(userId) });
/** As the RPC handler calls it: with the procedure path and the client's x-command-id. */
const cmd = (userId: string, commandId: string, path: string) => ({
  context: { ...env.ctx(userId), commandId },
  path: path.split('.'),
});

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

function newMouse(seed: string) {
  const mouse = finalizeMouse(
    rollMouseDraft(seededRng(seed)),
    { name: `Mouse ${seed}`, weapon: 'weapon.medium', weaponName: 'Sword' },
    () => `pid-${++n}`,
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

const presenceEvents = () => env.realtime.published.filter((p) => p.event.type === 'presence.changed').length;

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Presence' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
});
afterAll(async () => env.handle.close());

describe('presence', () => {
  it('members heartbeat and see who is online and where', async () => {
    expect(await call(router.presence.list, { campaignId }, as(PIP))).toEqual([]);
    const afterGm = await call(router.presence.heartbeat, { campaignId, where: 'table' }, as(GM));
    expect(afterGm).toMatchObject([{ userId: GM, displayName: 'Gemma', role: 'gm', where: 'table' }]);
    const both = await call(router.presence.heartbeat, { campaignId, where: 'sheet' }, as(PIP));
    expect(both.map((p) => [p.displayName, p.where])).toEqual([
      ['Gemma', 'table'],
      ['Pip', 'sheet'],
    ]);
    expect(JSON.stringify(both)).not.toContain('@example.test');
  });

  it('notifies on arrival and on a page change, not on every heartbeat', async () => {
    const before = presenceEvents();
    await call(router.presence.heartbeat, { campaignId, where: 'sheet' }, as(PIP));
    expect(presenceEvents()).toBe(before);
    await call(router.presence.heartbeat, { campaignId, where: 'map' }, as(PIP));
    expect(presenceEvents()).toBe(before + 1);
    expect(env.realtime.published.at(-1)?.channel).toBe(`campaign:${campaignId}`);
  });

  it('drops members who stopped sending heartbeats; they are announced again on return', async () => {
    const start = env.clock.now;
    env.clock.now = new Date(start.getTime() + 2 * 60_000);
    expect(await call(router.presence.list, { campaignId }, as(GM))).toEqual([]);
    const before = presenceEvents();
    const back = await call(router.presence.heartbeat, { campaignId, where: 'map' }, as(PIP));
    expect(back.map((p) => p.displayName)).toEqual(['Pip']);
    expect(presenceEvents()).toBe(before + 1);
  });

  it('authorization: anonymous and non-members cannot see or join', async () => {
    await expectError(call(router.presence.list, { campaignId }, as(null)), 'UNAUTHORIZED');
    await expectError(
      call(router.presence.heartbeat, { campaignId, where: 'table' }, as(null)),
      'UNAUTHORIZED',
    );
    await expectError(call(router.presence.list, { campaignId }, as(OUTSIDER)), 'NOT_FOUND');
    await expectError(
      call(router.presence.heartbeat, { campaignId, where: 'table' }, as(OUTSIDER)),
      'NOT_FOUND',
    );
  });
});

describe('idempotent commands (x-command-id)', () => {
  it('a retried command replays its first result instead of running twice', async () => {
    const sheet = await call(router.character.create, newMouse('idem'), as(PIP));
    const ref = { campaignId, characterId: sheet.id };
    const commandId = crypto.randomUUID();
    const first = await call(
      router.character.applyDamage,
      { ...ref, amount: 1, useArmour: false },
      cmd(GM, commandId, 'character.applyDamage'),
    );
    const retry = await call(
      router.character.applyDamage,
      { ...ref, amount: 1, useArmour: false },
      cmd(GM, commandId, 'character.applyDamage'),
    );
    expect(retry).toEqual(first);
    const now = await call(router.character.get, ref, as(GM));
    expect(now.state.hp.current).toBe(sheet.state.hp.current - 1);

    // A new id is a new command.
    await call(
      router.character.applyDamage,
      { ...ref, amount: 1, useArmour: false },
      cmd(GM, crypto.randomUUID(), 'character.applyDamage'),
    );
    expect((await call(router.character.get, ref, as(GM))).state.hp.current).toBe(sheet.state.hp.current - 2);
  });

  it('the same id from another user or another procedure is not replayed', async () => {
    const sheet = await call(router.character.create, newMouse('idem2'), as(PIP));
    const ref = { campaignId, characterId: sheet.id };
    const commandId = crypto.randomUUID();
    await call(
      router.character.applyDamage,
      { ...ref, amount: 1, useArmour: false },
      cmd(GM, commandId, 'character.applyDamage'),
    );
    // The player's own command with the same id still runs (receipts are per user).
    await call(
      router.character.applyDamage,
      { ...ref, amount: 1, useArmour: false },
      cmd(PIP, commandId, 'character.applyDamage'),
    );
    const total = (c: typeof sheet) => c.state.hp.current + c.state.attributes.str.current;
    expect(total(await call(router.character.get, ref, as(GM)))).toBe(total(sheet) - 2);
    // …and so does a different procedure (it is not stored over the first receipt).
    const healed = await call(
      router.character.rest,
      { ...ref, kind: 'short' },
      cmd(GM, commandId, 'character.rest'),
    );
    expect(healed).toHaveProperty('roll');
  });

  it('failed commands and reads are not recorded', async () => {
    const before = (await env.handle.db.select().from(commandReceipt)).length;
    const failedId = crypto.randomUUID();
    await expectError(
      call(
        router.character.applyDamage,
        { campaignId, characterId: crypto.randomUUID(), amount: 1 },
        cmd(GM, failedId, 'character.applyDamage'),
      ),
      'NOT_FOUND',
    );
    await call(router.campaign.get, { campaignId }, cmd(GM, crypto.randomUUID(), 'campaign.get'));
    await call(
      router.presence.heartbeat,
      { campaignId, where: 'table' },
      cmd(GM, crypto.randomUUID(), 'presence.heartbeat'),
    );
    expect((await env.handle.db.select().from(commandReceipt)).length).toBe(before);
    // …and a failed command runs again on retry.
    await expectError(
      call(
        router.character.applyDamage,
        { campaignId, characterId: crypto.randomUUID(), amount: 1 },
        cmd(GM, failedId, 'character.applyDamage'),
      ),
      'NOT_FOUND',
    );
  });
});
