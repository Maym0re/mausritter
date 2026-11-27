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
let mouseId = '';
let hirelingId = '';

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

async function createMouse(userId: string, seed: string, pips: number) {
  let n = 0;
  const m = finalizeMouse(
    rollMouseDraft(seededRng(seed)),
    { name: `Mouse ${seed}`, weapon: 'weapon.light' },
    () => `${seed}-${++n}`,
  );
  const sheet = await call(
    router.character.create,
    { campaignId, name: m.name, state: m.state, hirelings: [] },
    as(userId),
  );
  await call(
    router.character.setStats,
    { campaignId, characterId: sheet.id, expectedVersion: sheet.version, pips },
    as(userId),
  );
  return sheet.id;
}

const pips = async (characterId: string) =>
  (await call(router.character.get, { campaignId, characterId }, as(GM))).state.pips;

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OTHER, 'Olive'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Hired help' }, as(GM))).id;
  for (const userId of [PIP, OTHER]) {
    const { token } = await call(router.invite.create, { campaignId }, as(GM));
    await call(router.invite.accept, { token }, as(userId));
  }
  mouseId = await createMouse(PIP, 'boss', 100);
});
afterAll(async () => env.handle.close());

describe('recruiting (HIRE-1, HIRE-2)', () => {
  it('paying 20p finds some; up to the wanted number are hired with SRD stats and the employer link', async () => {
    const r = await call(
      router.character.recruitHirelings,
      { campaignId, characterId: mouseId, type: 'torchbearer', method: 'pay', want: 2 },
      as(PIP),
    );
    expect(r.outcome).toMatchObject({
      typeName: 'Torchbearer',
      method: 'pay',
      paid: 20,
      success: true,
      saveRoll: null,
    });
    expect(r.outcome.available).toBeGreaterThanOrEqual(1);
    expect(r.outcome.hired.length).toBe(Math.min(2, r.outcome.available!));
    expect(r.employer.state.pips).toBe(80);
    hirelingId = r.outcome.hired[0]!.id;

    const sheet = await call(router.character.get, { campaignId, characterId: hirelingId }, as(PIP));
    expect(sheet).toMatchObject({
      kind: 'hireling',
      isYours: true,
      canEdit: true,
      employer: { id: mouseId, name: 'Mouse boss' },
      hireling: { type: 'torchbearer', typeName: 'Torchbearer', wage: 1 },
      derived: { capacity: 6 },
    });
    expect(sheet.state.hp.max).toBeGreaterThanOrEqual(1);
    expect(sheet.state.hp.max).toBeLessThanOrEqual(6);
    for (const a of ['str', 'dex', 'wil'] as const) {
      expect(sheet.state.attributes[a].max).toBeGreaterThanOrEqual(2);
      expect(sheet.state.attributes[a].max).toBeLessThanOrEqual(12);
    }

    const list = await call(router.character.list, { campaignId }, as(OTHER));
    expect(list.filter((c) => c.kind === 'hireling' && c.employerId === mouseId)).toHaveLength(
      r.outcome.hired.length,
    );
    const log = await call(router.play.log, { campaignId }, as(OTHER));
    expect(log[0]!.title).toMatch(/^Mouse boss finds \d+ × Torchbearer looking for work and hires \d+$/);
  });

  it('a failed WIL save (rolled at the table) finds no one and costs nothing', async () => {
    const r = await call(
      router.character.recruitHirelings,
      { campaignId, characterId: mouseId, type: 'knight', method: 'save', physicalSave: false, want: 1 },
      as(PIP),
    );
    expect(r.outcome).toMatchObject({ success: false, available: null, hired: [], paid: 0 });
    expect(r.employer.state.pips).toBe(80);
  });

  it('refuses unknown types, hirelings as employers, and other players', async () => {
    const ref = { campaignId, characterId: mouseId, method: 'pay' as const, want: 1 };
    await expectError(
      call(router.character.recruitHirelings, { ...ref, type: 'wizard' }, as(PIP)),
      'RULE_VIOLATION',
      {
        rule: 'UNKNOWN_HIRELING_TYPE',
      },
    );
    await expectError(
      call(router.character.recruitHirelings, { ...ref, characterId: hirelingId, type: 'labourer' }, as(PIP)),
      'RULE_VIOLATION',
      { rule: 'NOT_AN_EMPLOYER' },
    );
    await expectError(
      call(router.character.recruitHirelings, { ...ref, type: 'labourer' }, as(OTHER)),
      'FORBIDDEN',
    );
    await expectError(
      call(router.character.recruitHirelings, { ...ref, type: 'labourer' }, as(OUTSIDER)),
      'NOT_FOUND',
    );
    await expectError(
      call(router.character.recruitHirelings, { ...ref, type: 'labourer' }, as(null)),
      'UNAUTHORIZED',
    );
  });
});

describe('the hireling sheet (HIRE-3)', () => {
  it('has only 6 slots: a mouse-only pack slot is refused; conditions stay inside the layout', async () => {
    const ref = { campaignId, characterId: hirelingId };
    await expectError(
      call(
        router.character.addEntry,
        {
          ...ref,
          entry: { kind: 'item', name: 'Rope', category: 'gear', size: 1, maxUsage: 3 },
          slots: ['pack3'],
        },
        as(PIP),
      ),
      'RULE_VIOLATION',
    );
    const hp = (await call(router.character.get, ref, as(PIP))).state.hp.current;
    await call(router.character.applyDamage, { ...ref, amount: hp + 1, useArmour: false }, as(GM));
    const injured = await call(router.character.resolveStrSave, { ...ref, passed: false }, as(GM));
    const card = injured.state.inventory.entries.find(
      (e) => e.kind === 'condition' && e.conditionKey === 'injured',
    )!;
    expect(['mainPaw', 'offPaw', 'body1', 'body2', 'pack1', 'pack2']).toEqual(
      expect.arrayContaining(card.slots),
    );
  });
});

describe('wages and shares (HIRE-4, HIRE-6)', () => {
  it('wages come out of the employer’s pips; not enough pips is refused', async () => {
    const r = await call(
      router.character.payWages,
      { campaignId, characterId: hirelingId, days: 3 },
      as(PIP),
    );
    expect(r).toMatchObject({ paid: 3, xp: 0 });
    expect(await pips(mouseId)).toBe(77);
    await expectError(
      call(router.character.payWages, { campaignId, characterId: hirelingId, days: 365 }, as(PIP)),
      'RULE_VIOLATION',
      {
        rule: 'NOT_ENOUGH_PIPS',
      },
    );
  });

  it('a share above the daily wage gives XP; the GM may pay too; other players may not', async () => {
    const r = await call(
      router.character.giveShare,
      { campaignId, characterId: hirelingId, pips: 11 },
      as(GM),
    );
    expect(r.xp).toBe(10);
    expect(r.hireling.state).toMatchObject({ pips: 11, xp: 10 });
    expect(await pips(mouseId)).toBe(66);
    await expectError(
      call(router.character.giveShare, { campaignId, characterId: hirelingId, pips: 1 }, as(OTHER)),
      'FORBIDDEN',
    );
    const log = await call(router.play.log, { campaignId }, as(OTHER));
    expect(log[0]!.title).toMatch(/gives Torchbearer( 1)? a 11p share/);
  });

  it('wages need an employer: paying for a mouse, or after the employer is gone, is refused', async () => {
    await expectError(
      call(router.character.payWages, { campaignId, characterId: mouseId, days: 1 }, as(PIP)),
      'RULE_VIOLATION',
      {
        rule: 'NO_EMPLOYER',
      },
    );
    await call(router.character.delete, { campaignId, characterId: mouseId }, as(PIP));
    const orphan = await call(router.character.get, { campaignId, characterId: hirelingId }, as(PIP));
    expect(orphan.employer).toBeNull();
    await expectError(
      call(router.character.payWages, { campaignId, characterId: hirelingId, days: 1 }, as(PIP)),
      'RULE_VIOLATION',
      {
        rule: 'NO_EMPLOYER',
      },
    );
  });
});
