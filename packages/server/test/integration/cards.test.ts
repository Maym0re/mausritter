import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { router, readMapAsset } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OUTSIDER = 'outsider';
const GM_NOTE = 'GM-ONLY-ROOM-NOTE';
let campaignId = '';

const as = (userId: string | null) => ({ context: env.ctx(userId) });
const authed = (userId: string) => ({ ...env.ctx(userId), userId });

async function expectError(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => {
      throw new Error(`expected ${code}`);
    },
    (e: unknown) => e,
  );
  if (code === 'NOT_FOUND' && !(error instanceof ORPCError)) {
    expect((error as { code?: string }).code).toBe('NOT_FOUND');
    return;
  }
  expect(error).toBeInstanceOf(ORPCError);
  expect((error as ORPCError<string, unknown>).code).toBe(code);
}

function png(width: number, height: number): File {
  const b = new Uint8Array(64);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return new File([b], 'portrait.png', { type: 'image/png' });
}

const show = (userId: string | null, source: unknown, caption?: string) =>
  call(router.cards.show, { campaignId, source, caption } as never, as(userId));
const shown = (userId: string | null) => call(router.cards.shown, { campaignId }, as(userId));

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Cards' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));
});
afterAll(async () => env.handle.close());

describe('encounter cards', () => {
  it('nothing is shown at first; members only', async () => {
    expect(await shown(PIP)).toBeNull();
    await expectError(shown(OUTSIDER), 'NOT_FOUND');
    await expectError(shown(null), 'UNAUTHORIZED');
  });

  it('authorisation matrix for showing and hiding: only GMs', async () => {
    const custom = { kind: 'custom', title: 'A storm', text: 'Rain hammers the leaves.' };
    await expectError(show(null, custom), 'UNAUTHORIZED');
    await expectError(show(OUTSIDER, custom), 'NOT_FOUND');
    await expectError(show(PIP, custom), 'FORBIDDEN');
    await expectError(call(router.cards.hide, { campaignId }, as(PIP)), 'FORBIDDEN');
  });

  it('a custom card reaches everyone live and is logged for the table', async () => {
    env.realtime.published.length = 0;
    const card = await show(
      GM,
      { kind: 'custom', title: 'A storm', text: 'Rain hammers the leaves.' },
      'Find shelter',
    );
    expect(card.content).toEqual({ kind: 'custom', title: 'A storm', text: 'Rain hammers the leaves.' });
    expect(card.caption).toBe('Find shelter');
    expect(await shown(PIP)).toEqual(card);
    expect(env.realtime.published.map((p) => [p.channel, p.event.type])).toEqual([
      [`campaign:${campaignId}`, 'card.changed'],
      [`campaign:${campaignId}`, 'log.appended'],
    ]);
    const log = await call(router.play.log, { campaignId }, as(PIP));
    expect(log.map((e) => e.title)).toContain('Gemma shows the table: A storm');
  });

  it('a creature sheet shows its name and portrait, and players may load that portrait only while shown', async () => {
    const rat = await call(router.character.createCreature, { campaignId, creatureKey: 'rat' }, as(GM));
    const withPortrait = await call(
      router.character.setPortrait,
      { campaignId, characterId: rat.id, file: png(480, 600) },
      as(GM),
    );
    const assetId = withPortrait.portraitUrl!.split('/').at(-1)!;
    await expectError(readMapAsset(authed(PIP), campaignId, assetId), 'NOT_FOUND');

    const card = await show(GM, { kind: 'creature', characterId: rat.id });
    expect(card.content).toEqual({ kind: 'creature', name: rat.name, portraitUrl: withPortrait.portraitUrl });
    expect((await readMapAsset(authed(PIP), campaignId, assetId)).contentType).toBe('image/png');

    await show(GM, { kind: 'bestiary', key: 'cat' });
    await expectError(readMapAsset(authed(PIP), campaignId, assetId), 'NOT_FOUND');
  });

  it('a bestiary card carries only the SRD key', async () => {
    expect((await shown(PIP))?.content).toEqual({ kind: 'bestiary', key: 'cat' });
    await expectError(show(GM, { kind: 'bestiary', key: 'dragon' }), 'BAD_REQUEST');
  });

  it('a site room shows its type and detail, never the GM’s room notes', async () => {
    const site = await call(router.sites.generate, { campaignId, name: 'Old Mill', rooms: 2 }, as(GM));
    await call(
      router.sites.update,
      {
        campaignId,
        siteId: site.id,
        expectedVersion: site.version,
        room: { index: 0, notes: GM_NOTE },
      } as never,
      as(GM),
    );
    const card = await show(GM, { kind: 'room', siteId: site.id, room: 0 });
    expect(card.content).toMatchObject({
      kind: 'room',
      siteName: 'Old Mill',
      room: 1,
      type: site.document.rooms[0]!.type,
    });
    expect(JSON.stringify(await shown(PIP))).not.toContain(GM_NOTE);
    await expectError(show(GM, { kind: 'room', siteId: site.id, room: 9 }), 'NOT_FOUND');
  });

  it('a note is shown as it reads now; later edits do not change the card; private notes of others cannot be shown', async () => {
    const handout = await call(
      router.notes.create,
      { campaignId, title: 'Letter', body: 'Meet at dusk.', visibility: 'gm' },
      as(GM),
    );
    const card = await show(GM, { kind: 'note', noteId: handout.id });
    expect(card.content).toEqual({ kind: 'note', title: 'Letter', body: 'Meet at dusk.' });
    await call(
      router.notes.update,
      { campaignId, noteId: handout.id, expectedVersion: handout.version, body: 'Changed.' } as never,
      as(GM),
    );
    expect((await shown(PIP))?.content).toEqual(card.content);

    const diary = await call(
      router.notes.create,
      { campaignId, title: 'Diary', body: 'secret', visibility: 'private' },
      as(PIP),
    );
    await expectError(show(GM, { kind: 'note', noteId: diary.id }), 'NOT_FOUND');
  });

  it('things from another campaign are not found', async () => {
    const other = (await call(router.campaign.create, { name: 'Elsewhere' }, as(GM))).id;
    const rat = await call(
      router.character.createCreature,
      { campaignId: other, creatureKey: 'rat' },
      as(GM),
    );
    await expectError(show(GM, { kind: 'creature', characterId: rat.id }), 'NOT_FOUND');
  });

  it('hiding takes the card off the table for everyone', async () => {
    env.realtime.published.length = 0;
    expect(await call(router.cards.hide, { campaignId }, as(GM))).toEqual({ hidden: true });
    expect(await shown(PIP)).toBeNull();
    expect(env.realtime.published.map((p) => p.event.type)).toEqual(['card.changed']);
    expect(await call(router.cards.hide, { campaignId }, as(GM))).toEqual({ hidden: false });
  });
});
