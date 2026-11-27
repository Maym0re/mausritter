import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ORPCError } from '@orpc/server';
import type { MapFile } from '@mausritter/contracts';
import { router } from '../../src';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
const GM = 'gm-1';
const PIP = 'player-pip';
let source = '';
let target = '';
let file: MapFile;

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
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

const withoutTime = (f: MapFile) => ({ ...f, exportedAt: '' });

beforeAll(async () => {
  env = await setupTestDb();
  await env.addUser(GM, 'Gemma');
  await env.addUser(PIP, 'Pip');
  source = (await call(router.campaign.create, { name: 'Source' }, as(GM))).id;
  target = (await call(router.campaign.create, { name: 'Target' }, as(GM))).id;
  const { token } = await call(router.invite.create, { campaignId: source }, as(GM));
  await call(router.invite.accept, { token }, as(PIP));

  const map = await call(router.map.generate, { campaignId: source, seed: 'export' }, as(GM));
  const centre = map.hexes.find((h) => h.q === 0 && h.r === 0)!;
  await call(
    router.map.updateHex,
    {
      campaignId: source,
      q: 0,
      r: 0,
      expectedVersion: centre.version,
      gmNotes: 'Secret door',
      difficult: true,
    },
    as(GM),
  );
  await call(
    router.map.updateSettlement,
    {
      campaignId: source,
      settlementId: centre.settlementId!,
      notes: 'Cheese market',
      gmNotes: 'Mayor is a rat',
    },
    as(GM),
  );
  await call(
    router.map.addMarker,
    { campaignId: source, x: 0.2, y: 0.1, icon: 'camp', label: 'Camp', visibility: 'all' },
    as(GM),
  );
  await call(
    router.map.addImage,
    { campaignId: source, file: new File([PNG], 'a.png', { type: 'image/png' }), x: 0, y: 0 },
    as(GM),
  );
  await call(router.play.placeParty, { campaignId: source, hex: { q: 0, r: 0 } }, as(GM));
});
afterAll(async () => env.handle.close());

describe('export (B-060)', () => {
  it('is GM-only and needs a map', async () => {
    await expectError(call(router.map.exportMap, { campaignId: source }, as(PIP)), 'FORBIDDEN');
    await expectError(call(router.map.exportMap, { campaignId: target }, as(GM)), 'MAP_RULE', {
      rule: 'NO_MAP',
    });
  });

  it('contains hexes, settlements with local ids, markers and the party, but no images', async () => {
    file = await call(router.map.exportMap, { campaignId: source }, as(GM));
    expect(file).toMatchObject({
      format: 'burrow.hexmap',
      version: 1,
      seed: 'export',
      party: { q: 0, r: 0 },
    });
    expect(file.hexes).toHaveLength(25);
    const centre = file.hexes.find((h) => h.q === 0 && h.r === 0)!;
    expect(centre).toMatchObject({
      gmNotes: 'Secret door',
      difficult: true,
      revealed: true,
      settlement: expect.stringMatching(/^s\d+$/),
    });
    expect(file.settlements.find((s) => s.id === centre.settlement)).toMatchObject({
      notes: 'Cheese market',
      gmNotes: 'Mayor is a rat',
    });
    expect(file.markers).toEqual([{ x: 0.2, y: 0.1, icon: 'camp', label: 'Camp', visibility: 'all' }]);
    expect(JSON.stringify(file)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/); // no database ids
  });
});

describe('import (B-060)', () => {
  it('reproduces the map in another campaign exactly', async () => {
    await call(router.map.importMap, { campaignId: target, file }, as(GM));
    const again = await call(router.map.exportMap, { campaignId: target }, as(GM));
    expect(withoutTime(again)).toEqual(withoutTime(file));
  });

  it('refuses to overwrite a map unless asked to replace it', async () => {
    await expectError(call(router.map.importMap, { campaignId: target, file }, as(GM)), 'MAP_RULE', {
      rule: 'MAP_NOT_EMPTY',
    });
    const smaller: MapFile = {
      ...file,
      hexes: file.hexes.slice(0, 3).map((h) => ({ ...h, settlement: null })),
      settlements: [],
      party: null,
    };
    const replaced = await call(
      router.map.importMap,
      { campaignId: source, file: smaller, replace: true },
      as(GM),
    );
    expect(replaced.hexes).toHaveLength(3);
    expect(replaced.settlements).toEqual([]);
    expect(replaced.objects.map((o) => o.kind)).toEqual(['marker']); // the image was removed with the old map
    expect(replaced.party).toBeNull();
  });

  it('rejects invalid files', async () => {
    const dup = { ...file, hexes: [file.hexes[0]!, file.hexes[0]!] };
    await expectError(
      call(router.map.importMap, { campaignId: target, file: dup, replace: true }, as(GM)),
      'BAD_REQUEST',
    );
    const badRef = { ...file, settlements: [] };
    await expectError(
      call(router.map.importMap, { campaignId: target, file: badRef, replace: true }, as(GM)),
      'BAD_REQUEST',
    );
    const future = { ...file, version: 2 } as unknown as MapFile;
    await expectError(
      call(router.map.importMap, { campaignId: target, file: future, replace: true }, as(GM)),
      'BAD_REQUEST',
    );
    await expectError(
      call(router.map.importMap, { campaignId: source, file, replace: true }, as(PIP)),
      'FORBIDDEN',
    );
  });
});
