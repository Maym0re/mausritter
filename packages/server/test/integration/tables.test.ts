import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OUTSIDER = 'outsider';
const RUMOUR = 'The miller hides a RUMOUR-SENTINEL';
let campaignId = '';
let tableId = '';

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
  campaignId = (await call(router.campaign.create, { name: 'Tables' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
});
afterAll(async () => env.handle.close());

describe('authorization: tables belong to the GM', () => {
  it('players get FORBIDDEN, non-members NOT_FOUND, anonymous UNAUTHORIZED', async () => {
    await expectError(call(router.tables.list, { campaignId }, as(PIP)), 'FORBIDDEN');
    await expectError(call(router.tables.create, { campaignId, name: 'x' }, as(PIP)), 'FORBIDDEN');
    await expectError(call(router.tables.list, { campaignId }, as(OUTSIDER)), 'NOT_FOUND');
    await expectError(call(router.tables.list, { campaignId }, as(null)), 'UNAUTHORIZED');
  });
});

describe('editing', () => {
  it('creates a table padded to its die', async () => {
    const t = await call(
      router.tables.create,
      { campaignId, name: 'Rumours in Foxmill', kind: 'rumour', entries: [RUMOUR] },
      as(GM),
    );
    tableId = t.id;
    expect(t).toMatchObject({ die: 'd6', kind: 'rumour', entries: [RUMOUR, '', '', '', '', ''] });
  });

  it('needs one entry per face; changing the die resizes; stale versions are refused', async () => {
    const [t] = await call(router.tables.list, { campaignId }, as(GM));
    await expectError(
      call(
        router.tables.update,
        { campaignId, tableId, expectedVersion: t!.version, entries: ['a', 'b', 'c', 'd'] },
        as(GM),
      ),
      'TABLE_RULE',
      { rule: 'ENTRIES_DO_NOT_MATCH_DIE' },
    );
    const d8 = await call(
      router.tables.update,
      { campaignId, tableId, expectedVersion: t!.version, die: 'd8' },
      as(GM),
    );
    expect(d8.entries).toHaveLength(8);
    expect(d8.entries[0]).toBe(RUMOUR);
    const full = await call(
      router.tables.update,
      {
        campaignId,
        tableId,
        expectedVersion: d8.version,
        die: 'd4',
        entries: [RUMOUR, RUMOUR, RUMOUR, RUMOUR],
      },
      as(GM),
    );
    expect(full).toMatchObject({ die: 'd4', version: d8.version + 1 });
    await expectError(
      call(router.tables.update, { campaignId, tableId, expectedVersion: d8.version, name: 'late' }, as(GM)),
      'VERSION_CONFLICT',
    );
  });
});

describe('rolling (TABLE-1)', () => {
  it('a hidden roll is logged for GMs only; the entry never reaches players', async () => {
    const r = await call(router.tables.roll, { campaignId, tableId, hidden: true }, as(GM));
    expect(r).toMatchObject({ entry: RUMOUR });
    expect(r.log).toMatchObject({
      title: 'Rumours in Foxmill (d4)',
      result: r.roll,
      detail: RUMOUR,
      hidden: true,
    });
    expect(JSON.stringify(await call(router.play.log, { campaignId }, as(PIP)))).not.toContain(
      'RUMOUR-SENTINEL',
    );
    expect(env.realtime.published.at(-1)).toMatchObject({
      channel: `campaign:${campaignId}:gm`,
      event: { type: 'log.appended' },
    });
  });

  it('a public roll is shared with the table', async () => {
    const r = await call(router.tables.roll, { campaignId, tableId, hidden: false }, as(GM));
    const log = await call(router.play.log, { campaignId }, as(PIP));
    expect(log[0]).toMatchObject({
      title: 'Rumours in Foxmill (d4)',
      result: r.roll,
      detail: RUMOUR,
      hidden: false,
    });
    await expectError(call(router.tables.roll, { campaignId, tableId, hidden: false }, as(PIP)), 'FORBIDDEN');
  });

  it('deletes a table', async () => {
    await call(router.tables.delete, { campaignId, tableId }, as(GM));
    expect(await call(router.tables.list, { campaignId }, as(GM))).toEqual([]);
    await expectError(call(router.tables.roll, { campaignId, tableId, hidden: false }, as(GM)), 'NOT_FOUND');
  });
});
