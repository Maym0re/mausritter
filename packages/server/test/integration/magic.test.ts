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
let characterId = '';
let spellId = '';

const as = (userId: string | null) => ({ context: env.ctx(userId) });
const ref = () => ({ campaignId, characterId });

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

const sheet = () => call(router.character.get, ref(), as(PIP));
const spell = async () => (await sheet()).state.inventory.entries.find((e) => e.id === spellId)!;

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OTHER, 'Olive'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Wizards' }, as(GM))).id;
  for (const userId of [PIP, OTHER]) {
    const { token } = await call(router.invite.create, { campaignId }, as(GM));
    await call(router.invite.accept, { token }, as(userId));
  }
  let n = 0;
  const mouse = finalizeMouse(
    rollMouseDraft(seededRng('magic')),
    { name: 'Merlin', weapon: 'weapon.light' },
    () => `id-${++n}`,
  );
  const created = await call(
    router.character.create,
    { campaignId, name: mouse.name, state: mouse.state, hirelings: [...mouse.hirelings] },
    as(PIP),
  );
  characterId = created.id;
  // High WIL so a single miscast can't reach 0 (that path is covered by the rules tests).
  await call(
    router.character.setStats,
    {
      ...ref(),
      expectedVersion: created.version,
      attributes: { ...created.state.attributes, wil: { current: 12, max: 12 } },
    },
    as(PIP),
  );
});
afterAll(async () => env.handle.close());

describe('spells (MAGIC-7) and authorization', () => {
  it('the owner adds a chosen spell; an unknown key is a rule violation', async () => {
    const r = await call(router.character.addSpell, { ...ref(), spellKey: 'heal' }, as(PIP));
    expect(r.spell).toEqual({ key: 'heal', name: 'Heal' });
    expect(r.roll).toBeNull();
    const entry = r.sheet.state.inventory.entries.find((e) => e.kind === 'item' && e.spellKey === 'heal')!;
    expect(entry).toMatchObject({ category: 'spell', usage: 0, maxUsage: 3 });
    spellId = entry.id;
    await expectError(
      call(router.character.addSpell, { ...ref(), spellKey: 'teleport' }, as(PIP)),
      'RULE_VIOLATION',
      {
        rule: 'UNKNOWN_SPELL',
      },
    );
  });

  it('the GM can roll loot (2d8) onto a mouse', async () => {
    const r = await call(router.character.addSpell, { ...ref(), spellKey: null }, as(GM));
    expect(r.roll).toBeGreaterThanOrEqual(2);
    expect(r.roll).toBeLessThanOrEqual(16);
    // Drop it again to keep slots free for the rest of the test.
    const found = r.sheet.state.inventory.entries.find(
      (e) => e.kind === 'item' && e.spellKey === r.spell.key && e.id !== spellId,
    )!;
    await call(router.character.removeEntry, { ...ref(), entryId: found.id }, as(GM));
  });

  it('other players, outsiders and anonymous users cannot cast or add spells', async () => {
    await expectError(
      call(router.character.castSpell, { ...ref(), entryId: spellId, power: 1 }, as(OTHER)),
      'FORBIDDEN',
    );
    await expectError(
      call(router.character.addSpell, { ...ref(), spellKey: 'heal' }, as(OTHER)),
      'FORBIDDEN',
    );
    await expectError(
      call(router.character.castSpell, { ...ref(), entryId: spellId, power: 1 }, as(OUTSIDER)),
      'NOT_FOUND',
    );
    await expectError(
      call(router.character.castSpell, { ...ref(), entryId: spellId, power: 1 }, as(null)),
      'UNAUTHORIZED',
    );
  });
});

describe('casting (MAGIC-1…5)', () => {
  it('MAGIC-1: casting from the pack is refused', async () => {
    await expectError(
      call(router.character.castSpell, { ...ref(), entryId: spellId, power: 1 }, as(PIP)),
      'RULE_VIOLATION',
      {
        rule: 'NOT_IN_PAW',
      },
    );
  });

  it('casts from a paw with physical dice; 4–6 mark usage; the effect is filled in and logged', async () => {
    const before = await sheet();
    const offPaw = before.state.inventory.entries.find((e) => e.slots.includes('offPaw'));
    if (offPaw) await call(router.character.moveEntry, { ...ref(), entryId: offPaw.id, to: [] }, as(PIP));
    await call(router.character.moveEntry, { ...ref(), entryId: spellId, to: ['offPaw'] }, as(PIP));

    const r = await call(
      router.character.castSpell,
      { ...ref(), entryId: spellId, power: 2, dice: [5, 2] },
      as(PIP),
    );
    expect(r.outcome).toMatchObject({
      power: 2,
      dice: [5, 2],
      sum: 7,
      marked: 1,
      sixes: 0,
      needsWilSave: false,
    });
    expect(r.outcome.effect).toBe('Heal 7 STR damage and remove the Injured Condition from a creature.');
    expect(await spell()).toMatchObject({ usage: 1 });

    const log = await call(router.play.log, { campaignId }, as(OTHER));
    expect(log[0]).toMatchObject({ title: 'Merlin casts Heal at power 2', result: 7 });
    expect(env.realtime.published.some((p) => p.event.type === 'log.appended')).toBe(true);
  });

  it('MAGIC-2: power above the remaining dots is refused; wrong dice count too', async () => {
    await expectError(
      call(router.character.castSpell, { ...ref(), entryId: spellId, power: 3 }, as(PIP)),
      'RULE_VIOLATION',
      {
        rule: 'POWER_OUT_OF_RANGE',
        details: { max: 2 },
      },
    );
    await expectError(
      call(router.character.castSpell, { ...ref(), entryId: spellId, power: 2, dice: [3] }, as(PIP)),
      'RULE_VIOLATION',
      { rule: 'BAD_DICE' },
    );
  });

  it('MAGIC-5: a 6 is a miscast: WIL damage, then a failed WIL save adds Drained', async () => {
    const r = await call(
      router.character.castSpell,
      { ...ref(), entryId: spellId, power: 1, dice: [6] },
      as(PIP),
    );
    expect(r.outcome).toMatchObject({ sixes: 1, needsWilSave: true, drained: false, marked: 1 });
    expect(r.outcome.wilLost).toBe(r.outcome.wilDamageDice[0]);
    expect(r.sheet.state.attributes.wil.current).toBe(12 - r.outcome.wilLost);

    const after = await call(router.character.resolveMiscast, { ...ref(), passed: false }, as(PIP));
    expect(
      after.state.inventory.entries.filter((e) => e.kind === 'condition' && e.conditionKey === 'drained'),
    ).toHaveLength(1);
    const log = await call(router.play.log, { campaignId }, as(GM));
    expect(log[0]!.title).toBe('Merlin fails the WIL save — Drained');
  });
});

describe('depletion and recharge (MAGIC-2, MAGIC-6)', () => {
  it('a depleted spell cannot be cast until its recharge requirement is met', async () => {
    await call(router.character.castSpell, { ...ref(), entryId: spellId, power: 1, dice: [4] }, as(PIP));
    expect(await spell()).toMatchObject({ usage: 3 });
    await expectError(
      call(router.character.castSpell, { ...ref(), entryId: spellId, power: 1 }, as(PIP)),
      'RULE_VIOLATION',
      {
        rule: 'SPELL_DEPLETED',
      },
    );
    await call(router.character.rechargeSpell, { ...ref(), entryId: spellId }, as(GM));
    expect(await spell()).toMatchObject({ usage: 0 });
    const r = await call(
      router.character.castSpell,
      { ...ref(), entryId: spellId, power: 3, dice: [1, 2, 3] },
      as(PIP),
    );
    expect(r.outcome).toMatchObject({ marked: 0, depleted: false });
  });
});
