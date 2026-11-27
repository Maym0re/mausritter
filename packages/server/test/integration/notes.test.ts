import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const COGM = 'gm-2';
const PIP = 'player-pip';
const OTHER = 'player-other';
const OUTSIDER = 'outsider';
const GM_SECRET = 'GM-ONLY-SENTINEL';
const PRIVATE_SECRET = 'PRIVATE-SENTINEL';
let campaignId = '';
const ids: Record<string, string> = {};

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

const titles = async (userId: string) =>
  (await call(router.notes.list, { campaignId }, as(userId))).map((n) => n.title).sort();
const notesEvents = () =>
  env.realtime.published.filter((p) => p.event.type === 'notes.changed').map((p) => p.channel);

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [COGM, 'Corin'],
    [PIP, 'Pip'],
    [OTHER, 'Olive'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Notes' }, as(GM))).id;
  for (const [userId, role] of [
    [PIP, 'player'],
    [OTHER, 'player'],
    [COGM, 'gm'],
  ] as const) {
    const { token } = await call(router.invite.create, { campaignId, role }, as(GM));
    await call(router.invite.accept, { token }, as(userId));
  }

  const create = async (userId: string, key: string, input: Record<string, unknown>) => {
    ids[key] = (
      await call(router.notes.create, { campaignId, title: key, ...input } as never, as(userId))
    ).id;
  };
  env.realtime.published.length = 0;
  await create(GM, 'gm-secret', { visibility: 'gm', body: GM_SECRET });
  await create(GM, 'party-news', { visibility: 'party', body: 'The ferry is running.' });
  await create(GM, 'to-pip', { visibility: 'members', memberIds: [PIP], body: 'Only Pip saw the owl.' });
  await create(PIP, 'pip-private', { visibility: 'private', body: PRIVATE_SECRET });
  await create(PIP, 'pip-to-gm', { visibility: 'gm', body: 'I plan to steal the cheese.' });
  await create(PIP, 'pip-party', { visibility: 'party', body: 'Shopping list.' });
});
afterAll(async () => env.handle.close());

describe('authorization matrix', () => {
  it('anonymous users and non-members cannot list or write notes', async () => {
    await expectError(call(router.notes.list, { campaignId }, as(null)), 'UNAUTHORIZED');
    await expectError(call(router.notes.list, { campaignId }, as(OUTSIDER)), 'NOT_FOUND');
    await expectError(
      call(router.notes.create, { campaignId, title: 'x', visibility: 'party' }, as(OUTSIDER)),
      'NOT_FOUND',
    );
  });

  it('each member sees exactly the notes their visibility allows', async () => {
    expect(await titles(GM)).toEqual(['gm-secret', 'party-news', 'pip-party', 'pip-to-gm', 'to-pip']);
    expect(await titles(COGM)).toEqual(['gm-secret', 'party-news', 'pip-party', 'pip-to-gm', 'to-pip']);
    expect(await titles(PIP)).toEqual(['party-news', 'pip-party', 'pip-private', 'pip-to-gm', 'to-pip']);
    expect(await titles(OTHER)).toEqual(['party-news', 'pip-party']);
  });

  it('sentinels never reach the wrong reader: GM notes to players, private notes to GMs', async () => {
    const other = JSON.stringify(await call(router.notes.list, { campaignId }, as(OTHER)));
    expect(other).not.toContain(GM_SECRET);
    expect(other).not.toContain(PRIVATE_SECRET);
    expect(JSON.stringify(await call(router.notes.list, { campaignId }, as(GM)))).not.toContain(
      PRIVATE_SECRET,
    );
  });

  it('private notes notify no one; GM notes only the GM channel; party notes everyone', () => {
    expect(notesEvents()).toEqual([
      `campaign:${campaignId}:gm`, // gm-secret
      `campaign:${campaignId}`, // party-news
      `campaign:${campaignId}`, // to-pip
      `campaign:${campaignId}:gm`, // pip-to-gm (pip-private sent nothing)
      `campaign:${campaignId}`, // pip-party
    ]);
  });
});

describe('editing and deleting', () => {
  it('authors edit their notes; co-GMs edit GM handouts; nobody edits a player’s note but its author', async () => {
    const [news] = await call(router.notes.list, { campaignId }, as(COGM)).then((l) =>
      l.filter((n) => n.id === ids['party-news']),
    );
    expect(news).toMatchObject({ canEdit: true, canDelete: true, isYours: false });
    const edited = await call(
      router.notes.update,
      { campaignId, noteId: ids['party-news']!, expectedVersion: news!.version, body: 'The ferry sank.' },
      as(COGM),
    );
    expect(edited).toMatchObject({ body: 'The ferry sank.', version: news!.version + 1 });

    await expectError(
      call(
        router.notes.update,
        { campaignId, noteId: ids['party-news']!, expectedVersion: edited.version, body: 'x' },
        as(OTHER),
      ),
      'FORBIDDEN',
    );
    await expectError(
      call(
        router.notes.update,
        { campaignId, noteId: ids['pip-party']!, expectedVersion: 0, body: 'x' },
        as(GM),
      ),
      'FORBIDDEN',
    );
    await expectError(
      call(
        router.notes.update,
        { campaignId, noteId: ids['gm-secret']!, expectedVersion: 0, body: 'x' },
        as(PIP),
      ),
      'NOT_FOUND',
    );
    await expectError(
      call(
        router.notes.update,
        { campaignId, noteId: ids['party-news']!, expectedVersion: 0, body: 'late' },
        as(GM),
      ),
      'VERSION_CONFLICT',
    );
  });

  it('GMs may delete any note they can read (moderation), but never see private ones', async () => {
    await expectError(
      call(router.notes.delete, { campaignId, noteId: ids['pip-private']! }, as(GM)),
      'NOT_FOUND',
    );
    await expectError(
      call(router.notes.delete, { campaignId, noteId: ids['pip-party']! }, as(OTHER)),
      'FORBIDDEN',
    );
    await call(router.notes.delete, { campaignId, noteId: ids['pip-party']! }, as(GM));
    expect(await titles(PIP)).not.toContain('pip-party');
  });

  it('members notes need someone from the campaign', async () => {
    await expectError(
      call(router.notes.create, { campaignId, title: 'x', visibility: 'members', memberIds: [] }, as(GM)),
      'NOTE_RULE',
      { rule: 'MEMBERS_REQUIRED' },
    );
    await expectError(
      call(
        router.notes.create,
        { campaignId, title: 'x', visibility: 'members', memberIds: [OUTSIDER] },
        as(GM),
      ),
      'NOTE_RULE',
      { rule: 'NOT_A_MEMBER' },
    );
  });
});

describe('handouts', () => {
  it('sharing a GM note with the party shows it to everyone and logs it once', async () => {
    const before = (await call(router.notes.list, { campaignId }, as(GM))).find(
      (n) => n.id === ids['gm-secret'],
    )!;
    await call(
      router.notes.update,
      {
        campaignId,
        noteId: before.id,
        expectedVersion: before.version,
        visibility: 'party',
        body: 'The map is real.',
      },
      as(GM),
    );
    expect(await titles(OTHER)).toContain('gm-secret');
    const log = await call(router.play.log, { campaignId }, as(OTHER));
    expect(log[0]!.title).toBe('Gemma shares a note: gm-secret');
  });

  it('sharing with chosen members only: the others never see it', async () => {
    const note = await call(
      router.notes.create,
      { campaignId, title: 'olive-only', visibility: 'gm' },
      as(GM),
    );
    await call(
      router.notes.update,
      {
        campaignId,
        noteId: note.id,
        expectedVersion: note.version,
        visibility: 'members',
        memberIds: [OTHER],
      },
      as(GM),
    );
    expect(await titles(OTHER)).toContain('olive-only');
    expect(await titles(PIP)).not.toContain('olive-only');
    const shared = (await call(router.notes.list, { campaignId }, as(OTHER))).find(
      (n) => n.title === 'olive-only',
    )!;
    expect(shared.members).toEqual([{ userId: OTHER, displayName: 'Olive' }]);
  });
});

describe('links through the fog of war', () => {
  it('players only see links to revealed hexes and cannot link or probe unrevealed ones', async () => {
    const map = await call(router.map.generate, { campaignId, seed: 'notes' }, as(GM));
    const hidden = map.hexes.find((h) => !h.revealed)!;
    const note = await call(
      router.notes.create,
      { campaignId, title: 'treasure', visibility: 'party', link: { type: 'hex', q: hidden.q, r: hidden.r } },
      as(GM),
    );
    expect(note.link).toMatchObject({ type: 'hex', q: hidden.q, r: hidden.r });

    const forPip = (await call(router.notes.list, { campaignId }, as(PIP))).find((n) => n.id === note.id)!;
    expect(forPip.link).toBeNull();
    expect(await call(router.notes.list, { campaignId, hex: { q: hidden.q, r: hidden.r } }, as(PIP))).toEqual(
      [],
    );
    await expectError(
      call(
        router.notes.create,
        { campaignId, title: 'x', visibility: 'private', link: { type: 'hex', q: hidden.q, r: hidden.r } },
        as(PIP),
      ),
      'NOTE_RULE',
      { rule: 'LINK_NOT_FOUND' },
    );

    await call(
      router.map.setRevealed,
      { campaignId, hexes: [{ q: hidden.q, r: hidden.r }], revealed: true },
      as(GM),
    );
    const atHex = await call(router.notes.list, { campaignId, hex: { q: hidden.q, r: hidden.r } }, as(PIP));
    expect(atHex.map((n) => n.title)).toEqual(['treasure']);
  });

  it('settlement links follow the settlement’s hex', async () => {
    const map = await call(router.map.get, { campaignId }, as(GM));
    const centre = map.hexes.find((h) => h.q === 0 && h.r === 0)!;
    const note = await call(
      router.notes.create,
      {
        campaignId,
        title: 'inn',
        visibility: 'party',
        link: { type: 'settlement', settlementId: centre.settlementId! },
      },
      as(PIP),
    );
    expect(note.link).toMatchObject({ type: 'settlement' });
    await expectError(
      call(
        router.notes.create,
        {
          campaignId,
          title: 'x',
          visibility: 'party',
          link: { type: 'settlement', settlementId: crypto.randomUUID() },
        },
        as(GM),
      ),
      'NOTE_RULE',
      { rule: 'LINK_NOT_FOUND' },
    );
  });
});
