import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { finalizeMouse, rollMouseDraft, seededRng } from '@mausritter/rules';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
const OTHER = 'player-other';
const OUTSIDER = 'outsider';
let campaignId = '';

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OTHER, 'Olive'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Mice' }, as(GM))).id;
  for (const userId of [PIP, OTHER]) {
    const { token } = await call(router.invite.create, { campaignId }, as(GM));
    await call(router.invite.accept, { token }, as(userId));
  }
});
afterAll(async () => env.handle.close());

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

let n = 0;
function newMouse(seed: string) {
  const mouse = finalizeMouse(
    rollMouseDraft(seededRng(seed)),
    { name: `Mouse ${seed}`, weapon: 'weapon.medium', weaponName: 'Sword' },
    () => `id-${++n}`,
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

describe('characters', () => {
  it('a player creates a mouse; everyone at the table can see it; outsiders cannot', async () => {
    const sheet = await call(router.character.create, newMouse('a'), as(PIP));
    expect(sheet).toMatchObject({
      isYours: true,
      canEdit: true,
      owner: { displayName: 'Pip' },
      gmNotes: null,
      version: 0,
    });
    expect(sheet.derived.capacity).toBe(10);

    const asOther = await call(router.character.get, { campaignId, characterId: sheet.id }, as(OTHER));
    expect(asOther).toMatchObject({ isYours: false, canEdit: false });
    const asGm = await call(router.character.get, { campaignId, characterId: sheet.id }, as(GM));
    expect(asGm).toMatchObject({ canEdit: true, gmNotes: '' });
    await expectError(
      call(router.character.get, { campaignId, characterId: sheet.id }, as(OUTSIDER)),
      'NOT_FOUND',
    );

    const list = await call(router.character.list, { campaignId }, as(OTHER));
    expect(list.find((c) => c.id === sheet.id)).toMatchObject({ ownerName: 'Pip', status: 'active' });
    expect(env.realtime.published.some((p) => p.event.type === 'characters.changed')).toBe(true);
  });

  it('only the owner and GMs can change a mouse; GM notes are GM-only', async () => {
    const sheet = await call(router.character.create, newMouse('b'), as(PIP));
    const ref = { campaignId, characterId: sheet.id };
    await expectError(call(router.character.applyDamage, { ...ref, amount: 1 }, as(OTHER)), 'FORBIDDEN');
    await expectError(
      call(router.character.updateDetails, { ...ref, expectedVersion: 0, gmNotes: 'secret' }, as(PIP)),
      'FORBIDDEN',
    );
    const gm = await call(
      router.character.updateDetails,
      { ...ref, expectedVersion: 0, gmNotes: '__GM_SECRET__' },
      as(GM),
    );
    expect(gm.gmNotes).toBe('__GM_SECRET__');
    const own = await call(router.character.get, ref, as(PIP));
    expect(JSON.stringify(own)).not.toContain('__GM_SECRET__');
    const list = await call(router.character.list, { campaignId }, as(PIP));
    expect(JSON.stringify(list)).not.toContain('__GM_SECRET__');
  });

  it('damage → STR save → Injured and incapacitated; rests heal', async () => {
    const created = await call(router.character.create, newMouse('c'), as(PIP));
    const ref = { campaignId, characterId: created.id };
    const hp = created.state.hp.current;
    const dmg = await call(
      router.character.applyDamage,
      { ...ref, amount: hp + 2, useArmour: false },
      as(GM),
    );
    expect(dmg.outcome).toMatchObject({ hpLost: hp, strLost: 2, needsStrSave: true });
    expect(dmg.sheet.state.attributes.str.current).toBe(created.state.attributes.str.current - 2);

    const failed = await call(router.character.resolveStrSave, { ...ref, passed: false }, as(PIP));
    expect(failed.state.status).toBe('incapacitated');
    expect(
      failed.state.inventory.entries.some((e) => e.kind === 'condition' && e.conditionKey === 'injured'),
    ).toBe(true);

    const short = await call(router.character.rest, { ...ref, kind: 'short' }, as(PIP));
    expect(short.roll).toBeGreaterThanOrEqual(1);
    expect(short.sheet.state.status).toBe('active');
    await expectError(
      call(router.character.rest, { ...ref, kind: 'long' }, as(PIP)).then(() =>
        call(router.character.rest, { ...ref, kind: 'long' }, as(PIP)),
      ),
      'RULE_VIOLATION',
      {
        rule: 'ATTRIBUTE_REQUIRED',
      },
    );
    const full = await call(router.character.rest, { ...ref, kind: 'full' }, as(PIP));
    expect(full.sheet.state.attributes.str.current).toBe(full.sheet.state.attributes.str.max);
  });

  it('inventory commands enforce the rules and keep the document valid', async () => {
    const created = await call(router.character.create, newMouse('d'), as(PIP));
    const ref = { campaignId, characterId: created.id };
    const torches = created.state.inventory.entries.find((e) => e.kind === 'item' && e.name === 'Torches')!;
    const sword = created.state.inventory.entries.find((e) => e.kind === 'item' && e.name === 'Sword')!;

    await expectError(
      call(router.character.moveEntry, { ...ref, entryId: torches.id, to: [...sword.slots] }, as(PIP)),
      'RULE_VIOLATION',
      {
        rule: 'SLOT_OCCUPIED',
      },
    );
    const moved = await call(
      router.character.moveEntry,
      { ...ref, entryId: torches.id, to: ['pack6'] },
      as(PIP),
    );
    expect(moved.state.inventory.entries.find((e) => e.id === torches.id)?.slots).toEqual(['pack6']);

    const used = await call(router.character.markUsage, { ...ref, entryId: torches.id, delta: 1 }, as(PIP));
    expect(used.state.inventory.entries.find((e) => e.id === torches.id)).toMatchObject({ usage: 1 });

    const withCondition = await call(
      router.character.addEntry,
      { ...ref, entry: { kind: 'condition', conditionKey: 'hungry' } },
      as(GM),
    );
    expect(
      withCondition.state.inventory.entries.some(
        (e) => e.kind === 'condition' && e.conditionKey === 'hungry',
      ),
    ).toBe(true);

    const withItem = await call(
      router.character.addEntry,
      { ...ref, entry: { kind: 'item', name: 'Rope', category: 'gear', size: 1, maxUsage: 3 } },
      as(PIP),
    );
    const rope = withItem.state.inventory.entries.find((e) => e.kind === 'item' && e.name === 'Rope')!;
    const removed = await call(router.character.removeEntry, { ...ref, entryId: rope.id }, as(PIP));
    expect(removed.state.inventory.entries.some((e) => e.id === rope.id)).toBe(false);
  });

  it('rejects structurally invalid inventories on create', async () => {
    const bad = newMouse('e');
    const first = bad.state.inventory.entries[0]!;
    const second = bad.state.inventory.entries[1]!;
    const broken = {
      ...bad,
      state: {
        ...bad.state,
        inventory: { schemaVersion: 1 as const, entries: [first, { ...second, slots: [...first.slots] }] },
      },
    };
    await expectError(call(router.character.create, broken as never, as(PIP)), 'RULE_VIOLATION');
  });

  it('set-style edits use optimistic concurrency', async () => {
    const created = await call(router.character.create, newMouse('f'), as(PIP));
    const ref = { campaignId, characterId: created.id };
    const s1 = await call(
      router.character.setStats,
      { ...ref, expectedVersion: 0, pips: 120, xp: 1200 },
      as(PIP),
    );
    expect(s1).toMatchObject({
      version: 1,
      state: { pips: 120, xp: 1200 },
      derived: { levelUpAvailable: true, nextLevelXp: 1000 },
    });
    await expectError(
      call(router.character.setStats, { ...ref, expectedVersion: 0, pips: 1 }, as(GM)),
      'VERSION_CONFLICT',
      { currentVersion: 1 },
    );
    expect(env.realtime.published).toContainEqual({
      channel: `campaign:${campaignId}`,
      event: { type: 'character.updated', campaignId, characterId: created.id, version: 1 },
    });
  });

  it('owners and GMs can delete; others cannot', async () => {
    const created = await call(router.character.create, newMouse('g'), as(PIP));
    const ref = { campaignId, characterId: created.id };
    await expectError(call(router.character.delete, ref, as(OTHER)), 'FORBIDDEN');
    await call(router.character.delete, ref, as(GM));
    await expectError(call(router.character.get, ref, as(PIP)), 'NOT_FOUND');
  });
});
