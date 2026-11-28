import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { finalizeMouse, rollMouseDraft, seededRng } from '@mausritter/rules';
import { router } from '../../src';
import { readMapAsset } from '../../src/modules/map/service';
import { asset } from '../../src/db/schema';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OTHER = 'player-other';
const OUTSIDER = 'outsider';
let campaignId = '';
let n = 0;

const as = (userId: string | null) => ({ context: env.ctx(userId) });
const authed = (userId: string) => ({ ...env.ctx(userId), userId });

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

/** A PNG header is enough: the server sniffs the signature and dimensions without decoding. */
function png(width: number, height: number, padTo = 64): File {
  const b = new Uint8Array(padTo);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return new File([b], 'portrait.png', { type: 'image/png' });
}

function newMouse(seed: string) {
  const mouse = finalizeMouse(
    rollMouseDraft(seededRng(seed)),
    { name: `Mouse ${seed}`, weapon: 'weapon.medium', weaponName: 'Sword' },
    () => `pt-${++n}`,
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

const assetCount = async () => (await env.handle.db.select({ id: asset.id }).from(asset)).length;

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OTHER, 'Olive'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Portraits' }, as(GM))).id;
  for (const user of [PIP, OTHER]) {
    const { token } = await call(router.invite.create, { campaignId }, as(GM));
    await call(router.invite.accept, { token }, as(user));
  }
});
afterAll(async () => env.handle.close());

describe('character portraits', () => {
  it('the owner sets, replaces and removes a portrait; only one asset is kept', async () => {
    const sheet = await call(router.character.create, newMouse('a'), as(PIP));
    const ref = { campaignId, characterId: sheet.id };
    expect(sheet.portraitUrl).toBeNull();
    const before = await assetCount();

    const first = await call(router.character.setPortrait, { ...ref, file: png(480, 600) }, as(PIP));
    expect(first.portraitUrl).toMatch(new RegExp(`^/api/assets/${campaignId}/[0-9a-f-]{36}$`));
    const second = await call(router.character.setPortrait, { ...ref, file: png(400, 500) }, as(PIP));
    expect(second.portraitUrl).not.toBe(first.portraitUrl);
    expect(await assetCount()).toBe(before + 1);

    const list = await call(router.character.list, { campaignId }, as(OTHER));
    expect(list.find((c) => c.id === sheet.id)?.portraitUrl).toBe(second.portraitUrl);

    const removed = await call(router.character.removePortrait, ref, as(PIP));
    expect(removed.portraitUrl).toBeNull();
    expect(await assetCount()).toBe(before);
  });

  it('authorization: GM may edit any portrait; other players are forbidden; outsiders see nothing', async () => {
    const sheet = await call(router.character.create, newMouse('b'), as(PIP));
    const ref = { campaignId, characterId: sheet.id };
    await expectError(
      call(router.character.setPortrait, { ...ref, file: png(10, 10) }, as(OTHER)),
      'FORBIDDEN',
    );
    await expectError(
      call(router.character.setPortrait, { ...ref, file: png(10, 10) }, as(OUTSIDER)),
      'NOT_FOUND',
    );
    await expectError(
      call(router.character.setPortrait, { ...ref, file: png(10, 10) }, as(null)),
      'UNAUTHORIZED',
    );
    const byGm = await call(router.character.setPortrait, { ...ref, file: png(10, 10) }, as(GM));
    expect(byGm.portraitUrl).not.toBeNull();
  });

  it('rejects files that are not images, or too large in pixels', async () => {
    const sheet = await call(router.character.create, newMouse('c'), as(PIP));
    const ref = { campaignId, characterId: sheet.id };
    const fake = new File([new TextEncoder().encode('<svg onload=alert(1)>')], 'x.png', {
      type: 'image/png',
    });
    await expectError(call(router.character.setPortrait, { ...ref, file: fake }, as(PIP)), 'PORTRAIT_RULE');
    await expectError(
      call(router.character.setPortrait, { ...ref, file: png(4000, 4000) }, as(PIP)),
      'PORTRAIT_RULE',
    );
  });

  it('members who can see the character can load its portrait; creature portraits stay with the GM', async () => {
    const sheet = await call(router.character.create, newMouse('d'), as(PIP));
    const withPortrait = await call(
      router.character.setPortrait,
      { campaignId, characterId: sheet.id, file: png(64, 80) },
      as(PIP),
    );
    const assetId = withPortrait.portraitUrl!.split('/').at(-1)!;
    expect((await readMapAsset(authed(OTHER), campaignId, assetId)).contentType).toBe('image/png');
    await expect(readMapAsset(authed(OUTSIDER), campaignId, assetId)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    const owl = await call(
      router.character.createCreature,
      { campaignId, creatureKey: 'owl', rollVariant: false },
      as(GM),
    );
    const owlPortrait = await call(
      router.character.setPortrait,
      { campaignId, characterId: owl.id, file: png(64, 64) },
      as(GM),
    );
    const owlAsset = owlPortrait.portraitUrl!.split('/').at(-1)!;
    expect((await readMapAsset(authed(GM), campaignId, owlAsset)).contentType).toBe('image/png');
    await expect(readMapAsset(authed(PIP), campaignId, owlAsset)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('deleting a character deletes its portrait', async () => {
    const sheet = await call(router.character.create, newMouse('e'), as(PIP));
    const ref = { campaignId, characterId: sheet.id };
    await call(router.character.setPortrait, { ...ref, file: png(64, 80) }, as(PIP));
    const before = await assetCount();
    await call(router.character.delete, ref, as(PIP));
    expect(await assetCount()).toBe(before - 1);
  });

  it('party summaries carry condition keys, so clients can name conditions in their language', async () => {
    const sheet = await call(router.character.create, newMouse('f'), as(PIP));
    const ref = { campaignId, characterId: sheet.id };
    const hp = sheet.state.hp.current;
    await call(router.character.applyDamage, { ...ref, amount: hp + 1, useArmour: false }, as(GM));
    await call(router.character.resolveStrSave, { ...ref, passed: false }, as(PIP));
    const summary = (await call(router.character.list, { campaignId }, as(GM))).find(
      (c) => c.id === sheet.id,
    )!;
    expect(summary.conditions).toContainEqual({ key: 'injured', label: null });
  });
});
