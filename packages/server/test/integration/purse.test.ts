import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import { finalizeMouse, rollMouseDraft, seededRng } from '@mausritter/rules';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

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
let knownTown = { id: '', name: '' };
let hiddenTown = { id: '', name: '' };

const as = (userId: string | null) => ({ context: env.ctx(userId) });
const ref = (characterId: string) => ({ campaignId, characterId });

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
    () => `purse-${++n}`,
  );
  return {
    campaignId,
    name: mouse.name,
    background: mouse.background,
    birthsign: mouse.birthsign,
    disposition: mouse.disposition,
    coat: mouse.coat,
    physicalDetail: mouse.physicalDetail,
    state: { ...mouse.state, pips: 100 },
    hirelings: [...mouse.hirelings],
  };
}

const purse = (userId: string, characterId: string) => call(router.purse.get, ref(characterId), as(userId));

beforeAll(async () => {
  env = await setupTestDb();
  for (const [id, name] of [
    [GM, 'Gemma'],
    [PIP, 'Pip'],
    [OLIVE, 'Olive'],
    [OUTSIDER, 'Otto'],
  ] as const)
    await env.addUser(id, name);
  campaignId = (await call(router.campaign.create, { name: 'Purse' }, as(GM))).id;
  for (const player of [PIP, OLIVE]) {
    const { token } = await call(router.invite.create, { campaignId }, as(GM));
    await call(router.invite.accept, { token }, as(player));
  }
  pip = (await call(router.character.create, newMouse('pip'), as(PIP))).id;
  olive = (await call(router.character.create, newMouse('olive'), as(OLIVE))).id;
  rat = (await call(router.character.createCreature, { campaignId, creatureKey: 'rat' }, as(GM))).id;
  const map = await call(router.map.generate, { campaignId, seed: 'purse' }, as(GM));
  const centre = map.hexes.find((h) => h.q === 0 && h.r === 0)!;
  knownTown = {
    id: centre.settlementId!,
    name: map.settlements.find((s) => s.id === centre.settlementId)!.name,
  };
  const elsewhere = map.hexes.find((h) => !h.revealed && h.settlementId);
  const hiddenId =
    elsewhere?.settlementId ??
    (await call(router.map.generateSettlement, { campaignId, q: 1, r: 0 }, as(GM))).hexes.find(
      (h) => h.q === 1 && h.r === 0,
    )!.settlementId!;
  hiddenTown = { id: hiddenId, name: '' };
});
afterAll(async () => env.handle.close());

describe('pip purse', () => {
  it('the ledger starts with the pips a mouse was made with', async () => {
    const p = await purse(PIP, pip);
    expect(p).toMatchObject({ pips: 100, canEdit: true, accounts: [], hasMore: false });
    expect(p.entries.map((e) => [e.kind, e.delta, e.purseAfter])).toEqual([['start', 100, 100]]);
  });

  it('authorisation matrix: everyone at the table reads a sheet’s purse; only its player and GMs use it', async () => {
    expect((await purse(OLIVE, pip)).canEdit).toBe(false);
    expect((await purse(GM, pip)).canEdit).toBe(true);
    await expectError(purse(OUTSIDER, pip), 'NOT_FOUND');
    await expectError(call(router.purse.get, ref(pip), as(null)), 'UNAUTHORIZED');
    const spend = { ...ref(pip), kind: 'spend' as const, amount: 1 };
    await expectError(call(router.purse.earnSpend, spend, as(OLIVE)), 'FORBIDDEN');
    await expectError(call(router.purse.earnSpend, spend, as(OUTSIDER)), 'NOT_FOUND');
    // Creature sheets are GM prep: players don't learn they exist.
    await expectError(purse(PIP, rat), 'NOT_FOUND');
  });

  it('PURSE-1: earning and spending, never below zero; each change is in the ledger and the log', async () => {
    await call(
      router.purse.earnSpend,
      { ...ref(pip), kind: 'earn', amount: 50, note: 'Cheese bounty' },
      as(PIP),
    );
    const p = await call(
      router.purse.earnSpend,
      { ...ref(pip), kind: 'spend', amount: 30, note: 'Rope' },
      as(PIP),
    );
    expect(p.pips).toBe(120);
    expect(p.entries.slice(0, 2).map((e) => [e.kind, e.delta, e.purseAfter, e.note, e.actorName])).toEqual([
      ['spend', -30, 120, 'Rope', 'Pip'],
      ['earn', 50, 150, 'Cheese bounty', 'Pip'],
    ]);
    await expectError(
      call(router.purse.earnSpend, { ...ref(pip), kind: 'spend', amount: 121 }, as(PIP)),
      'PURSE_RULE',
      { rule: 'NOT_ENOUGH_PIPS', needed: 121, have: 120 },
    );
    const log = await call(router.play.log, { campaignId }, as(OLIVE));
    expect(log.map((e) => e.title)).toEqual(
      expect.arrayContaining(['Mouse pip gains 50p', 'Mouse pip spends 30p']),
    );
  });

  it('PURSE-2: giving moves pips between sheets and shows on both ledgers', async () => {
    const p = await call(
      router.purse.give,
      { ...ref(pip), toCharacterId: olive, amount: 20, note: 'Loan' },
      as(PIP),
    );
    expect(p.pips).toBe(100);
    expect(p.entries[0]).toMatchObject({ kind: 'give', delta: -20, otherName: 'Mouse olive', note: 'Loan' });
    const o = await purse(OLIVE, olive);
    expect(o.pips).toBe(120);
    expect(o.entries[0]).toMatchObject({ kind: 'receive', delta: 20, otherName: 'Mouse pip' });
    await expectError(
      call(router.purse.give, { ...ref(pip), toCharacterId: pip, amount: 1 }, as(PIP)),
      'PURSE_RULE',
      { rule: 'SAME_CHARACTER' },
    );
    // A player can't reach a creature sheet, even to give it pips.
    await expectError(
      call(router.purse.give, { ...ref(pip), toCharacterId: rat, amount: 1 }, as(PIP)),
      'NOT_FOUND',
    );
  });

  it('ADV-4: spending for the community gives 1 XP per 10 pips', async () => {
    const before = await call(router.character.get, ref(pip), as(PIP));
    const p = await call(
      router.purse.selfless,
      { ...ref(pip), amount: 35, note: 'Mended the bridge' },
      as(PIP),
    );
    expect(p.pips).toBe(65);
    expect(p.entries[0]).toMatchObject({ kind: 'selfless', delta: -35, xp: 3 });
    const after = await call(router.character.get, ref(pip), as(PIP));
    expect(after.state.xp).toBe(before.state.xp + 3);
  });

  it('BANK-1/2: deposit in a known settlement; withdrawing costs 1% (rounded); players can’t use unknown settlements', async () => {
    const d = await call(
      router.purse.deposit,
      { ...ref(pip), settlementId: knownTown.id, amount: 60 },
      as(PIP),
    );
    expect(d.pips).toBe(5);
    expect(d.accounts).toEqual([
      { id: expect.any(String), label: knownTown.name, settlementId: knownTown.id, pips: 60 },
    ]);
    const again = await call(
      router.purse.deposit,
      { ...ref(pip), settlementId: knownTown.id, amount: 5 },
      as(PIP),
    );
    expect(again.accounts).toHaveLength(1);
    expect(again.accounts[0]!.pips).toBe(65);

    const accountId = again.accounts[0]!.id;
    const w = await call(router.purse.withdraw, { ...ref(pip), accountId, amount: 50 }, as(PIP));
    expect(w.pips).toBe(49); // 50 − fee 1
    expect(w.accounts[0]!.pips).toBe(15);
    expect(w.entries[0]).toMatchObject({
      kind: 'withdraw',
      delta: 49,
      bankDelta: -50,
      fee: 1,
      bankLabel: knownTown.name,
    });
    await expectError(
      call(router.purse.withdraw, { ...ref(pip), accountId, amount: 16 }, as(PIP)),
      'PURSE_RULE',
      { rule: 'NOT_ENOUGH_IN_BANK', needed: 16, have: 15 },
    );
    await expectError(
      call(router.purse.withdraw, { ...ref(olive), accountId, amount: 1 }, as(OLIVE)),
      'NOT_FOUND',
    );
    await expectError(
      call(router.purse.deposit, { ...ref(pip), settlementId: hiddenTown.id, amount: 1 }, as(PIP)),
      'NOT_FOUND',
    );
    // GMs know every settlement.
    await call(router.purse.deposit, { ...ref(pip), settlementId: hiddenTown.id, amount: 1 }, as(GM));
  });

  it('every other change to pips is in the ledger too, so it always adds up to the purse', async () => {
    const sheet = await call(router.character.get, ref(pip), as(PIP));
    await call(
      router.character.setStats,
      { ...ref(pip), expectedVersion: sheet.version, pips: 200 },
      as(PIP),
    );
    // Availability is rolled; recruit until one torchbearer signs on (each try pays 20p, each is in the ledger).
    let hireling = '';
    for (let tries = 0; !hireling && tries < 5; tries++) {
      const r = await call(
        router.character.recruitHirelings,
        { ...ref(pip), type: 'torchbearer', method: 'pay', want: 1 },
        as(PIP),
      );
      hireling = r.outcome.hired[0]?.id ?? '';
    }
    expect(hireling).not.toBe('');
    await call(router.character.payWages, { campaignId, characterId: hireling, days: 1 }, as(PIP));
    await call(router.character.giveShare, { campaignId, characterId: hireling, pips: 10 }, as(PIP));

    const p = await call(router.purse.get, { ...ref(pip), limit: 100 }, as(PIP));
    expect(p.entries.slice(0, 3).map((e) => e.kind)).toEqual(['share', 'wages', 'recruit']);
    expect(p.entries.map((e) => e.kind)).toContain('adjust');
    const sum = p.entries.reduce((total, e) => total + e.delta, 0);
    expect(sum).toBe(p.pips);
    for (const [i, e] of p.entries.entries()) {
      const older = p.entries[i + 1];
      if (older) expect(e.purseAfter).toBe(older.purseAfter + e.delta);
    }
    const h = await purse(PIP, hireling);
    expect(h.entries[0]).toMatchObject({ kind: 'share-received', delta: 10, otherName: expect.any(String) });
  });

  it('pages back through a long ledger', async () => {
    const first = await call(router.purse.get, { ...ref(pip), limit: 3 }, as(PIP));
    expect(first.entries).toHaveLength(3);
    expect(first.hasMore).toBe(true);
    const next = await call(
      router.purse.get,
      { ...ref(pip), limit: 3, before: first.entries.at(-1)!.id },
      as(PIP),
    );
    expect(next.entries[0]!.id).toBeLessThan(first.entries.at(-1)!.id);
  });
});
