import { expect, test, type BrowserContext, type Page } from '@playwright/test';

/**
 * Critical journeys (a)–(e) from docs/rebuild/10 §8, run in order on one campaign:
 * a GM and a player in separate browser contexts, so live updates are checked between them.
 * Only two accounts are registered, which stays inside the sign-up rate limit.
 */
test.describe.configure({ mode: 'serial' });

const run = Date.now().toString(36);
const PASSWORD = 'correct horse battery';
const SENTINEL = `gm-only-${run}`;

let gmContext: BrowserContext;
let playerContext: BrowserContext;
let gm: Page;
let player: Page;
let campaignId = '';
let characterId = '';

/** Calls an RPC procedure with the page's session (same cookies as the UI). */
async function rpc<T>(page: Page, path: string, input: unknown): Promise<T> {
  const res = await page.request.post(`/rpc/${path}`, { data: { json: input } });
  expect(res.ok(), `${path} → ${res.status()}`).toBe(true);
  return ((await res.json()) as { json: T }).json;
}

async function fillRegistration(page: Page, name: string, email: string) {
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
}

test.beforeAll(async ({ browser }) => {
  gmContext = await browser.newContext();
  playerContext = await browser.newContext();
  gm = await gmContext.newPage();
  player = await playerContext.newPage();
});

test.afterAll(async () => {
  await gmContext.close();
  await playerContext.close();
});

test('health route reports the database up', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, db: 'up' });
});

test('(a) GM creates a campaign, invites a player who joins and makes a mouse', async () => {
  await gm.goto('/register');
  await fillRegistration(gm, 'Gemma', `gm-${run}@example.test`);
  await expect(gm).toHaveURL(/\/campaigns$/);

  await gm.getByRole('button', { name: 'New campaign' }).click();
  await gm.getByLabel('Name').fill(`Stumps ${run}`);
  await gm.getByRole('button', { name: 'Create campaign' }).click();
  await expect(gm).toHaveURL(/\/c\/[0-9a-f-]{36}$/);
  campaignId = gm.url().split('/c/')[1]!;

  await gm.getByRole('button', { name: 'New invite link' }).click();
  const inviteLink = await gm.getByLabel('Invite link').first().inputValue();
  expect(inviteLink).toContain('/join/');

  // A signed-out invitee is sent to sign in, creates an account, and comes back to the invite.
  await player.goto(inviteLink);
  await expect(player).toHaveURL(/\/login\?next=/);
  await player.getByRole('link', { name: 'Create an account' }).click();
  await fillRegistration(player, 'Pip', `player-${run}@example.test`);
  await player.getByRole('button', { name: 'Join campaign' }).click();
  await expect(player).toHaveURL(new RegExp(`/c/${campaignId}$`));

  // The GM's member list updates live.
  await expect(gm.getByRole('list', { name: 'Members' }).getByText('Pip', { exact: true })).toBeVisible();

  await player.getByRole('link', { name: 'Make a mouse' }).click();
  await player.getByLabel('Name', { exact: true }).fill('Bramble');
  await player.getByRole('button', { name: 'Create mouse' }).click();
  await expect(player).toHaveURL(/\/m\/[0-9a-f-]{36}$/);
  characterId = player.url().split('/m/')[1]!;
  await expect(player.getByRole('heading', { name: 'Bramble' })).toBeVisible();
});

test('(b) player moves an item and marks usage; the GM sees it live', async () => {
  await gm.goto(`/c/${campaignId}/m/${characterId}`);
  await expect(gm.getByRole('heading', { name: 'Bramble' })).toBeVisible();

  await player
    .getByRole('button', { name: /^Torches/ })
    .first()
    .click();
  // Keyboard-accessible alternative to drag-and-drop: the "Move to" menu lists only legal placements.
  // The mouse is rolled randomly, so pick whichever offered slot is in a different slot group than now.
  const current = (await player
    .locator('[aria-label$=" slot: Torches"]')
    .first()
    .getAttribute('aria-label'))!;
  const menu = player.getByRole('dialog', { name: 'Torches' }).getByLabel('Move to');
  const labels = await menu.locator('option:not([disabled])').allTextContents();
  const group = (label: string) =>
    label.startsWith('pack')
      ? 'Pack'
      : label.startsWith('body')
        ? 'Body'
        : label === 'main paw'
          ? 'Main paw'
          : label === 'off paw'
            ? 'Off paw'
            : null;
  const target = labels.find((l) => group(l) && !current.startsWith(`${group(l)} slot`));
  expect(target, `no slot in another group among: ${labels.join(', ')}`).toBeDefined();
  await menu.selectOption({ label: target! });
  const moved = `${group(target!)} slot: Torches`;
  await expect(player.locator(`[aria-label="${moved}"]`)).toBeVisible();
  await expect(gm.locator(`[aria-label="${moved}"]`)).toBeVisible();

  await player
    .getByRole('button', { name: /^Torches/ })
    .first()
    .click();
  await player.getByRole('dialog', { name: 'Torches' }).getByRole('button', { name: 'Mark usage' }).click();
  await expect(player.getByLabel('Usage 1 of 3')).toBeVisible();
  await expect(gm.getByLabel('Usage 1 of 3')).toBeVisible();
});

test('(c) GM applies damage past HP → STR save prompt → Injured', async () => {
  const party = await rpc<Array<{ id: string; hp: { current: number } }>>(gm, 'character/list', {
    campaignId,
  });
  const hp = party.find((m) => m.id === characterId)!.hp.current;
  // The Injured condition card occupies an inventory slot (labelled "<slot> slot: Injured").
  const injuredCard = (page: Page) => page.locator('[aria-label$="slot: Injured"]');
  await expect(injuredCard(gm)).toHaveCount(0);

  await gm.getByRole('checkbox', { name: /armour/ }).uncheck();
  await gm.getByLabel('Damage', { exact: true }).fill(String(hp + 1));
  await gm.getByRole('button', { name: 'Take damage' }).click();

  const save = gm.getByRole('alertdialog', { name: 'STR save' });
  await expect(save).toBeVisible();
  await save.getByRole('button', { name: 'I rolled: failed' }).click();
  await expect(save).toBeHidden();
  await expect(injuredCard(gm)).toHaveCount(1);
  // The player's open sheet shows the condition without a reload.
  await expect(injuredCard(player)).toHaveCount(1);
});

test('(d) GM reveals a hex → player sees it live; GM notes never reach the player', async () => {
  const playerBodies: string[] = [];
  player.on('response', async (res) => {
    if (!res.url().includes('/rpc/')) return;
    playerBodies.push(await res.text().catch(() => ''));
  });

  await player.goto(`/c/${campaignId}/map`);
  await expect(player.getByText('The map is still blank')).toBeVisible();

  await gm.goto(`/c/${campaignId}/map`);
  await gm.getByLabel('Seed (optional)').fill(`e2e-${run}`);
  await gm.getByRole('button', { name: 'Generate 5×5' }).click();
  await expect(gm.getByText('1/25 revealed')).toBeVisible();

  // The player now sees the starting settlement; switch to the accessible list view.
  await player.getByRole('radio', { name: 'Hex list' }).click();
  await expect(player.getByRole('row')).toHaveCount(2);

  const map = await rpc<{ hexes: Array<{ q: number; r: number; version: number; revealed: boolean }> }>(
    gm,
    'map/get',
    {
      campaignId,
    },
  );
  const hidden = map.hexes.filter((h) => !h.revealed);
  for (const h of hidden.slice(0, 2)) {
    await rpc(gm, 'map/updateHex', {
      campaignId,
      q: h.q,
      r: h.r,
      expectedVersion: h.version,
      gmNotes: SENTINEL,
    });
  }
  const centre = map.hexes.find((h) => h.q === 0 && h.r === 0)!;
  await rpc(gm, 'map/updateHex', {
    campaignId,
    q: 0,
    r: 0,
    expectedVersion: centre.version,
    gmNotes: SENTINEL,
  });

  // Reveal one of the annotated hexes from the GM's UI (hex list → inspector).
  await gm.getByRole('radio', { name: 'Hex list' }).click();
  await gm.getByRole('row').filter({ hasText: 'Hidden' }).first().getByRole('button').click();
  await gm.getByRole('button', { name: 'Reveal to players' }).click();
  await expect(gm.getByText('2/25 revealed')).toBeVisible();

  await expect(player.getByRole('row')).toHaveCount(3);
  await player.getByRole('row').nth(1).getByRole('button').click();
  await expect(player.getByText('Party notes')).toBeVisible();

  const projected = await rpc<unknown>(player, 'map/get', { campaignId });
  playerBodies.push(JSON.stringify(projected));
  expect(playerBodies.length).toBeGreaterThan(2);
  for (const body of playerBodies) expect(body).not.toContain(SENTINEL);
});

test('(e) clock: +3 Turns raises the encounter-check reminder', async () => {
  await gm.goto(`/c/${campaignId}/table`);
  await gm.getByRole('button', { name: '+3 Turns' }).click();
  await expect(gm.getByRole('button', { name: 'Roll encounter check' })).toBeVisible();
});

test('(f) magic: cast a spell from a paw; a 6 is a miscast → WIL save → Drained; the GM log shows it', async () => {
  await gm.goto(`/c/${campaignId}/table`);
  await player.goto(`/c/${campaignId}/m/${characterId}`);
  await player.getByLabel('Add a spell').selectOption('fireball');
  await player.getByRole('button', { name: 'Add spell' }).click();
  const spell = player.getByRole('listitem', { name: 'Spell: Fireball' });
  await expect(spell).toContainText('Hold it in a paw to cast it.');

  // Free the off paw if something is there (click the card inside that slot), then take the tablet in it.
  const offPaw = player.locator('[aria-label^="Off paw slot: "]');
  if (await offPaw.count()) {
    await offPaw.first().locator('[aria-roledescription="draggable"], button').first().click();
    const menu = player.getByRole('dialog').getByLabel('Move to');
    const labels = await menu.locator('option:not([disabled])').allTextContents();
    await menu.selectOption({ label: labels.find((l) => l.startsWith('pack')) ?? 'Carry without a slot' });
    await expect(offPaw).toHaveCount(0);
  }
  await player
    .getByRole('button', { name: /^Fireball/ })
    .first()
    .click();
  await player
    .getByRole('dialog', { name: 'Fireball' })
    .getByLabel('Move to')
    .selectOption({ label: 'off paw' });
  await expect(spell).toContainText('in paw');

  await spell.getByRole('button', { name: 'Cast…' }).click();
  await spell.getByLabel('I rolled physical dice').check();
  await spell.getByLabel('Die 1').fill('6');
  await spell.getByRole('button', { name: 'Cast Fireball' }).click();
  await expect(spell.getByRole('status')).toContainText('Miscast (1 × 6)');
  await expect(spell.getByRole('status')).toContainText('Deal 6 + 1 damage');

  // The miscast's d6 WIL damage is rolled by the server. If it drops WIL to 0 the save can't succeed and Drained
  // is applied directly (docs/rules/magic.md); otherwise the WIL save prompt appears.
  const save = player.getByRole('alertdialog', { name: 'WIL save' });
  const wilZero = spell.getByRole('status').getByText('WIL is 0: Drained.');
  await expect(save.or(wilZero)).toBeVisible();
  const prompted = await save.isVisible();
  if (prompted) {
    await save.getByRole('button', { name: 'I rolled: failed' }).click();
    await expect(save).toBeHidden();
  }
  await expect(player.getByRole('button', { name: /^Drained/ }).first()).toBeVisible();

  const log = gm.getByRole('list', { name: 'Campaign log' });
  await expect(log.getByText('Bramble casts Fireball at power 1')).toBeVisible();
  if (prompted) await expect(log.getByText('Bramble fails the WIL save — Drained')).toBeVisible();
});

test('(g) hirelings: recruit with a WIL save, open the 6-slot sheet, pay wages, check morale', async () => {
  await gm.goto(`/c/${campaignId}/table`);
  await player.goto(`/c/${campaignId}/m/${characterId}`);
  const recruit = player.getByRole('form', { name: 'Recruit hirelings' });
  await recruit.getByLabel('Hireling').selectOption('torchbearer');
  await recruit.getByLabel('A WIL save I rolled: passed').check();
  await recruit.getByRole('button', { name: 'Recruit torchbearer' }).click();
  await expect(player.getByRole('status').first()).toContainText('hired 1: Torchbearer');

  // The GM's party dashboard shows the new hireling live.
  await expect(gm.getByText('Torchbearer (hireling)')).toBeVisible();

  await player
    .getByRole('link', { name: /^Torchbearer/ })
    .first()
    .click();
  await expect(player).toHaveURL(/\/m\/[0-9a-f-]{36}$/);
  await expect(player.getByText('hired by Bramble').first()).toBeVisible();
  await expect(player.locator('[aria-label^="Pack slot"]')).toHaveCount(2);

  await player.getByRole('button', { name: 'Pay wages' }).click();
  await expect(player.getByRole('status').first()).toContainText('Paid 1p in wages for 1 day.');

  await player.getByRole('button', { name: 'Morale check' }).click();
  await expect(player.getByText(/^Rolled \d+ vs WIL \d+: (stays|flees or surrenders)$/)).toBeVisible();
});

test('(h) notes: a GM-only handout stays hidden until shared, then appears live; private notes stay private', async () => {
  const secret = `X marks the cheese ${run}`;
  await player.goto(`/c/${campaignId}/notes`);
  await gm.goto(`/c/${campaignId}/notes`);

  await gm.getByRole('button', { name: 'New note' }).click();
  const form = gm.getByRole('form', { name: 'New note' });
  await form.getByLabel('Title').fill('The old map');
  await form.getByLabel('Text').fill(secret);
  await expect(form.getByLabel(/^GM only/)).toBeChecked();
  await form.getByRole('button', { name: 'Add note' }).click();
  const handout = gm.getByRole('article', { name: 'The old map' });
  await expect(handout).toBeVisible();

  // Not shared yet: the player's page (and its data) never shows it.
  await player.reload();
  await expect(player.getByRole('heading', { name: /Notes/ })).toBeVisible();
  await expect(player.getByText(secret)).toHaveCount(0);

  await handout.getByRole('button', { name: 'Share with the party' }).click();
  await expect(player.getByRole('article', { name: 'The old map' })).toContainText(secret);

  await player.getByRole('button', { name: 'New note' }).click();
  const mine = player.getByRole('form', { name: 'New note' });
  await mine.getByLabel('Title').fill('My secret plan');
  await mine.getByLabel(/^Private/).check();
  await mine.getByRole('button', { name: 'Add note' }).click();
  await expect(player.getByRole('article', { name: 'My secret plan' })).toBeVisible();
  await gm.reload();
  await expect(gm.getByRole('article', { name: 'The old map' })).toBeVisible();
  await expect(gm.getByRole('article', { name: 'My secret plan' })).toHaveCount(0);
});

test('(i) annotations: a GM marker and an uploaded image stay hidden until shown on a revealed hex', async () => {
  type Obj = {
    id: string;
    kind: string;
    icon: string | null;
    visibility: string;
    image: { url: string } | null;
  };
  const playerObjects = async () =>
    (await rpc<{ objects: Obj[] }>(player, 'map/get', { campaignId })).objects;
  await gm.goto(`/c/${campaignId}/map`);

  // Marker tool: pick the Party icon and click the middle of the map (the revealed starting hex).
  await gm.getByRole('radio', { name: 'Marker' }).click();
  await gm.getByRole('radio', { name: 'Party' }).click();
  const canvas = gm.locator('canvas').first();
  const box = (await canvas.boundingBox())!;
  await gm.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const inspector = gm.getByRole('complementary', { name: 'Hex details' });
  await expect(inspector.getByRole('heading', { name: 'Party marker' })).toBeVisible();
  expect(await playerObjects()).toEqual([]);

  await inspector.getByRole('button', { name: 'Show to players' }).click();
  await expect(inspector.getByText('Shown')).toBeVisible();
  await expect.poll(async () => (await playerObjects()).map((o) => o.icon)).toEqual(['party']);

  // Upload an image: the browser re-encodes it as WebP; the server checks the bytes.
  const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  );
  await gm.getByRole('radio', { name: 'Select' }).click();
  await gm
    .getByLabel('Add image to the map')
    .setInputFiles({ name: 'sketch.png', mimeType: 'image/png', buffer: PNG });
  await expect
    .poll(async () => (await rpc<{ objects: Obj[] }>(gm, 'map/get', { campaignId })).objects.length)
    .toBe(2);
  const image = (await rpc<{ objects: Obj[] }>(gm, 'map/get', { campaignId })).objects.find(
    (o) => o.kind === 'image',
  )!;
  expect((await gm.request.get(image.image!.url)).headers()['content-type']).toBe('image/webp');

  // Hidden from players: not in their map, and the file itself answers 404.
  expect((await playerObjects()).some((o) => o.kind === 'image')).toBe(false);
  expect((await player.request.get(image.image!.url)).status()).toBe(404);

  const imageVersion = (
    await rpc<{ objects: (Obj & { version: number })[] }>(gm, 'map/get', { campaignId })
  ).objects.find((o) => o.id === image.id)!.version;
  await rpc(gm, 'map/updateObject', {
    campaignId,
    objectId: image.id,
    expectedVersion: imageVersion,
    x: 0,
    y: 0,
    visibility: 'all',
  });
  expect((await player.request.get(image.image!.url)).status()).toBe(200);
});

test('(j) adventure sites: the GM generates a site on a hex, writes and rolls its encounter table; players never see it', async () => {
  await gm.goto(`/c/${campaignId}/sites?hex=0,0`);
  const form = gm.getByRole('form', { name: 'Generate a site' });
  await form.getByLabel('Name').fill('The Old Mill');
  await form.getByLabel('Rooms').fill('3');
  await form.getByRole('button', { name: 'Generate site' }).click();
  await expect(gm).toHaveURL(/\/sites\/[0-9a-f-]{36}$/);
  await expect(gm.getByRole('heading', { name: 'The Old Mill' })).toBeVisible();
  await expect(gm.getByRole('article', { name: /^Room \d+$/ })).toHaveCount(3);

  const table = gm.getByRole('form', { name: 'Encounter table' });
  for (let i = 1; i <= 6; i++) await table.getByLabel(`Encounter ${i}`).fill(`Rat patrol ${i}`);
  await table.getByRole('button', { name: 'Save table' }).click();
  await expect(table.getByRole('button', { name: 'Save table' })).toBeDisabled();
  await table.getByRole('button', { name: 'Roll d6 (hidden)' }).click();
  await expect(table.getByRole('status')).toContainText(/^[1-6]: Rat patrol [1-6]$/);

  // Playtest PT-001: saving one room's notes keeps what is typed, unsaved, in another room.
  await gm.getByLabel('Room 2 notes').fill('Half-written: a rope bridge');
  await gm.getByLabel('Room 1 notes').fill('Collapsed entrance');
  await gm.getByRole('article', { name: 'Room 1' }).getByRole('button', { name: 'Save notes' }).click();
  await expect(
    gm.getByRole('article', { name: 'Room 1' }).getByRole('button', { name: 'Save notes' }),
  ).toHaveCount(0);
  await expect(gm.getByLabel('Room 2 notes')).toHaveValue('Half-written: a rope bridge');
  await gm.getByRole('article', { name: 'Room 2' }).getByRole('button', { name: 'Save notes' }).click();
  await gm.getByRole('button', { name: 'Add a room' }).click();
  await expect(gm.getByRole('article', { name: /^Room \d+$/ })).toHaveCount(4);

  // The map's hex panel lists the site for the GM.
  await gm.goto(`/c/${campaignId}/map?hex=0,0`);
  await expect(gm.getByRole('link', { name: 'The Old Mill' })).toBeVisible();

  // Players can't open sites, and the hidden encounter roll is not in their log.
  await player.goto(`/c/${campaignId}/sites`);
  await expect(player.getByText('Adventure sites are the GM’s prep')).toBeVisible();
  const log = await rpc<Array<{ title: string }>>(player, 'play/log', { campaignId });
  expect(log.some((e) => e.title.startsWith('Encounter table'))).toBe(false);
});

test('(k) roll tables: the GM writes a d6 encounter table and rolls it publicly or hidden', async () => {
  type Log = Array<{ title: string; detail: string | null; hidden: boolean }>;
  const playerLog = () => rpc<Log>(player, 'play/log', { campaignId });
  await gm.goto(`/c/${campaignId}/tables`);
  const form = gm.getByRole('form', { name: 'New table' });
  await form.getByLabel('New table').fill('Encounters in the Old Wood');
  await form.getByRole('button', { name: 'Create table' }).click();

  const table = gm.getByRole('article', { name: 'Encounters in the Old Wood' });
  await expect(table.getByLabel('Encounters in the Old Wood entry 1')).toHaveAttribute(
    'placeholder',
    /common/,
  );
  for (let i = 1; i <= 6; i++)
    await table.getByLabel(`Encounters in the Old Wood entry ${i}`).fill(`Beetle ${i}, foraging`);
  await table.getByRole('button', { name: 'Save' }).click();
  // Saving re-renders the card; roll once it is clean again.
  const saved = gm.getByRole('article', { name: 'Encounters in the Old Wood' });
  await expect(saved.getByRole('button', { name: 'Roll', exact: true })).toBeEnabled();

  await saved.getByRole('button', { name: 'Roll', exact: true }).click();
  await expect(saved.getByRole('status')).toContainText(/^[1-6]: Beetle [1-6], foraging$/);
  await expect
    .poll(async () => (await playerLog()).filter((e) => e.title === 'Encounters in the Old Wood (d6)').length)
    .toBe(1);

  await saved.getByRole('button', { name: 'Roll hidden' }).click();
  await expect(saved.getByRole('status')).toContainText('(hidden)');
  expect((await playerLog()).filter((e) => e.title === 'Encounters in the Old Wood (d6)')).toHaveLength(1);

  // The table screen has the same table one click away.
  await gm.goto(`/c/${campaignId}/table`);
  await gm.getByRole('button', { name: 'Roll Encounters in the Old Wood', exact: true }).click();
  await expect(gm.getByText(/^Encounters in the Old Wood: [1-6] — Beetle [1-6], foraging$/)).toBeVisible();
});

test('(l) generators: a hidden NPC saved as a GM note, a morale check, and a shared adventure seed', async () => {
  type Log = Array<{ id: number; title: string; hidden: boolean }>;
  const playerLog = () => rpc<Log>(player, 'play/log', { campaignId });
  await gm.goto(`/c/${campaignId}/generators`);

  const npc = gm.getByRole('region', { name: 'Non-player mouse' });
  await npc.getByRole('button', { name: 'Roll' }).click();
  await expect(npc.getByRole('status')).toContainText('Social position');
  await expect(npc.getByRole('status')).toContainText('hidden in the log');
  const npcTitle = (await npc.getByRole('status').locator('p').first().textContent())!;
  await npc.getByRole('button', { name: 'Save as GM note' }).click();
  await expect(npc.getByRole('button', { name: 'Saved to notes' })).toBeVisible();
  expect((await playerLog()).some((e) => e.title === npcTitle)).toBe(false);
  const playerNotes = await rpc<Array<{ title: string }>>(player, 'notes/list', { campaignId });
  expect(playerNotes.some((n) => n.title === npcTitle)).toBe(false);

  const morale = gm.getByRole('region', { name: 'Morale (WIL save)' });
  await morale.getByLabel('Creature’s WIL').fill('0');
  await morale.getByRole('button', { name: 'Roll' }).click();
  await expect(morale.getByRole('status')).toContainText('Morale: flees or surrenders');

  await gm.getByLabel('Share results with the table').check();
  const seed = gm.getByRole('region', { name: 'Adventure seed (d66)' });
  await seed.getByRole('button', { name: 'Roll' }).click();
  await expect(seed.getByRole('status')).toContainText('shared in the log');
  const seedTitle = (await seed.getByRole('status').locator('p').first().textContent())!;
  await expect
    .poll(async () => (await playerLog()).some((e) => e.title === seedTitle && !e.hidden))
    .toBe(true);
});

test('(m) travel: place the party, forage, then travel to a neighbouring hex; the player sees where the party is', async () => {
  await gm.goto(`/c/${campaignId}/map?hex=0,0`);
  const travel = gm.getByRole('complementary', { name: 'Hex details' });
  await travel.getByRole('button', { name: 'Place the party here' }).click();
  await expect(travel.getByText('The party is here.')).toBeVisible();

  await travel.getByRole('button', { name: 'Forage (1 Watch)' }).click();
  await expect(travel.getByRole('status').filter({ hasText: 'Foraged for a Watch' })).toContainText(
    /found [1-3] uses? of rations/,
  );

  await gm.goto(`/c/${campaignId}/map?hex=1,0`);
  await gm.getByRole('button', { name: /^Travel here \([12] Watch(es)?\)$/ }).click();
  await expect(gm.getByRole('status').filter({ hasText: 'Travelled' })).toContainText(
    /^Travelled [12] Watch/,
  );

  await expect
    .poll(async () => (await rpc<{ party: unknown }>(player, 'map/get', { campaignId })).party)
    .toEqual({ q: 1, r: 0 });
  const log = await rpc<Array<{ title: string }>>(player, 'play/log', { campaignId });
  expect(log.some((e) => e.title.startsWith('The party travels to'))).toBe(true);
  expect(log.some((e) => e.title.startsWith('The party forages'))).toBe(true);
});

test('(n) map files: export JSON and PNG, re-import the JSON, and players can export their own PNG', async () => {
  const { readFile } = await import('node:fs/promises');
  type MapNow = { hexes: Array<{ q: number; r: number }>; party: unknown };
  await gm.goto(`/c/${campaignId}/map`);

  const [jsonDownload] = await Promise.all([
    gm.waitForEvent('download'),
    gm.getByRole('button', { name: 'Export JSON' }).click(),
  ]);
  expect(jsonDownload.suggestedFilename()).toMatch(/\.hexmap\.json$/);
  const json = await readFile((await jsonDownload.path())!);
  const file = JSON.parse(json.toString()) as { format: string; version: number; hexes: unknown[] };
  expect(file).toMatchObject({ format: 'burrow.hexmap', version: 1 });

  const [pngDownload] = await Promise.all([
    gm.waitForEvent('download'),
    gm.getByRole('button', { name: 'Export PNG' }).click(),
  ]);
  const png = await readFile((await pngDownload.path())!);
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');

  const before = await rpc<MapNow>(gm, 'map/get', { campaignId });
  gm.once('dialog', (d) => void d.accept());
  await gm
    .getByLabel('Import a map file')
    .setInputFiles({ name: 'map.hexmap.json', mimeType: 'application/json', buffer: json });
  await expect(gm.getByText('Importing…')).toBeHidden();
  const after = await rpc<MapNow>(gm, 'map/get', { campaignId });
  expect(after.hexes).toHaveLength(file.hexes.length);
  expect(after.hexes).toHaveLength(before.hexes.length);
  expect(after.party).toEqual(before.party);

  await player.goto(`/c/${campaignId}/map`);
  const [playerPng] = await Promise.all([
    player.waitForEvent('download'),
    player.getByRole('button', { name: 'Export PNG' }).click(),
  ]);
  expect((await readFile((await playerPng.path())!)).subarray(0, 4).toString('hex')).toBe('89504e47');
  await expect(player.getByRole('button', { name: 'Export JSON' })).toHaveCount(0);
});

test('(o) bestiary: the public creature list, and GM-only creature sheets with armour, morale and critical damage', async ({
  page,
}) => {
  await page.goto('/rules/creatures');
  const cat = page.getByRole('article', { name: 'Cat' });
  await expect(cat).toContainText('warband scale');
  await expect(cat).toContainText('15 HP · STR 15 · DEX 15 · WIL 10 · Armour 1');
  await expect(cat).toContainText('Cat lords (d6)');

  await gm.goto(`/c/${campaignId}/table`);
  const add = gm.getByRole('form', { name: 'Add a creature' });
  await add.getByLabel('Add a creature').selectOption('snake');
  await add.getByRole('button', { name: 'Add' }).click();
  const snake = gm.getByRole('listitem', { name: /\(Snake\)$/ });
  await expect(snake).toContainText('HP 12/12');
  await expect(snake).toContainText('Armour 2');

  // 5 damage minus 2 armour = 3 off HP.
  await snake.getByLabel('Damage').fill('5');
  await snake.getByRole('button', { name: 'Damage', exact: true }).click();
  await expect(snake).toContainText('HP 9/12');
  await snake.getByRole('button', { name: 'Morale' }).click();
  await expect(snake.getByRole('status')).toContainText(/(holds|flees or surrenders)$/);

  const href = (await snake.getByRole('link').first().getAttribute('href'))!;
  await gm.goto(href);
  await expect(gm.getByText('Creature · Snake')).toBeVisible();
  await expect(gm.getByText(/Swallow whole/).first()).toBeVisible();

  // Players never see creature sheets.
  await player.goto(href);
  await expect(player.getByText('Mouse not found')).toBeVisible();
  await player.goto(`/c/${campaignId}`);
  await expect(player.getByText(/\(Snake\)/)).toHaveCount(0);
  const log = await rpc<Array<{ title: string }>>(player, 'play/log', { campaignId });
  expect(log.some((e) => e.title.includes('Snake'))).toBe(false);
});

test('(p) sessions: start and end a session; the recap draft is shared with players when the GM chooses', async () => {
  await gm.goto(`/c/${campaignId}/table`);
  const start = gm.getByRole('form', { name: 'Start a session' });
  await start.getByLabel('Title (optional)').fill('The long road');
  await start.getByRole('button', { name: /^Start session \d+$/ }).click();
  await expect(gm.getByText('in progress')).toBeVisible();

  await rpc(gm, 'play/travel', { campaignId, to: { q: 2, r: 0 } });
  await gm.getByRole('button', { name: /^End session \d+$/ }).click();
  await expect(gm.getByRole('button', { name: /^Start session \d+$/ })).toBeVisible();

  await gm.goto(`/c/${campaignId}/sessions`);
  const card = gm.getByRole('article', { name: /^Session \d+$/ }).first();
  await expect(card.getByRole('heading')).toContainText('The long road');
  await expect(card.getByRole('textbox', { name: /recap$/ })).toHaveValue(/Travel\n- The party travels to/);

  await player.goto(`/c/${campaignId}/sessions`);
  await expect(player.getByText('The GM hasn’t shared a recap yet.').first()).toBeVisible();

  await card.getByRole('button', { name: 'Share with players' }).click();
  await expect(player.getByText(/The party travels to/).first()).toBeVisible();
});

test('(q) presence: the GM and the player see each other online and where; a retried command runs once', async () => {
  await gm.goto(`/c/${campaignId}/table`);
  await player.goto(`/c/${campaignId}/map`);
  const gmSees = gm.getByRole('list', { name: 'Online now' });
  await expect(gmSees.getByRole('listitem').filter({ hasText: 'Pip' })).toContainText('on the map');
  const playerSees = player.getByRole('list', { name: 'Online now' });
  await expect(playerSees.getByRole('listitem').filter({ hasText: 'Gemma' })).toContainText('at the table');

  // Moving to another page is announced live.
  await player.goto(`/c/${campaignId}/m/${characterId}`);
  await expect(gmSees.getByRole('listitem').filter({ hasText: 'Pip' })).toContainText('on a sheet');

  // A command sent twice with the same x-command-id (a retry after a lost response) applies once.
  const ref = { campaignId, characterId };
  type Sheet = { state: { hp: { current: number }; attributes: { str: { current: number } } } };
  const total = (s: Sheet) => s.state.hp.current + s.state.attributes.str.current;
  const before = await rpc<Sheet>(gm, 'character/get', ref);
  const commandId = crypto.randomUUID();
  const send = () =>
    gm.request.post('/rpc/character/applyDamage', {
      data: { json: { ...ref, amount: 1, useArmour: false } },
      headers: { 'x-command-id': commandId },
    });
  expect((await send()).ok()).toBe(true);
  expect((await send()).ok()).toBe(true);
  expect(total(await rpc<Sheet>(gm, 'character/get', ref))).toBe(total(before) - 1);
});

test('(r) factions: start from an SRD example, roll progress between sessions, and the mice finish a goal', async () => {
  await gm.goto(`/c/${campaignId}`);
  await gm.getByRole('link', { name: 'Factions' }).click();
  await expect(gm).toHaveURL(new RegExp(`/c/${campaignId}/factions$`));
  const form = gm.getByRole('form', { name: 'New faction' });
  await form.getByLabel('Start from').selectOption({ label: 'SRD: Rat bandits' });
  await expect(form.getByLabel('Faction name')).toHaveValue('Rat bandits');
  await form.getByRole('button', { name: 'Add faction' }).click();

  const rats = gm.getByRole('article', { name: 'Rat bandits' });
  await expect(rats.getByRole('region', { name: 'Resources' })).toContainText('Secret hideout');
  await expect(rats.getByRole('region', { name: 'Goals' })).toContainText('Capture a fortress');
  await expect(rats.getByText('current', { exact: true })).toBeVisible();

  // FAC-3: both resources are relevant, so the d6 gets +2.
  const roll = rats.getByRole('form', { name: 'Roll goal progress' });
  await roll.getByLabel('Ruthless gang').check();
  await roll.getByLabel('Secret hideout').check();
  await roll.getByRole('button', { name: 'Roll progress' }).click();
  await expect(roll.getByRole('status')).toContainText(/d6 \d \+2 −0 = \d+ → (no|\d) progress/);

  // FAC-5 then FAC-4: the mice help with the 4-mark goal (the roll only touched the first goal) until it is
  // complete; the GM adds a resource.
  await rats.getByLabel('Players’ help or interference marks or erases').selectOption('3');
  const help = rats.getByRole('button', { name: 'The mice helped: Capture a fortress' });
  await help.click();
  await expect(rats.getByLabel('3 of 4 progress')).toBeVisible();
  await help.click();
  await expect(rats.getByRole('status').filter({ hasText: 'is complete' })).toContainText(
    '“Capture a fortress” is complete',
  );
  await rats.getByLabel('New resource').fill('Control of the trade route');
  await rats.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(rats.getByText('can field a warband')).toBeVisible();
  await expect(
    rats.getByRole('region', { name: 'Goals' }).getByText('current', { exact: true }),
  ).toBeVisible();

  // GM only: players can't open the page and don't see the rolls in the log.
  await player.goto(`/c/${campaignId}/factions`);
  await expect(player.getByText('Factions are the GM’s')).toBeVisible();
  const playerLog = await rpc<unknown[]>(player, 'play/log', { campaignId });
  expect(JSON.stringify(playerLog)).not.toContain('Rat bandits');
  const gmLog = await rpc<Array<{ title: string; hidden: boolean }>>(gm, 'play/log', { campaignId });
  expect(gmLog.find((e) => e.title.includes('Rat bandits works towards'))).toMatchObject({ hidden: true });
});

test('(s) demo: a visitor without an account starts the demo and is the GM of a ready-made campaign', async ({
  browser,
}) => {
  const context = await browser.newContext();
  const visitor = await context.newPage();
  await visitor.goto('/');
  await visitor.getByRole('button', { name: 'Try the demo' }).click();
  await expect(visitor).toHaveURL(/\/c\/[0-9a-f-]{36}\/table$/);
  const demoUrl = visitor.url();
  await expect(visitor.getByRole('note', { name: 'Demo' })).toContainText('deleted on');
  await expect(visitor.getByRole('heading', { level: 1 })).toContainText('Demo: Bramblewick');
  await expect(visitor.getByText('Bramble', { exact: true }).first()).toBeVisible();

  await visitor.getByRole('link', { name: 'Factions' }).click();
  await expect(visitor.getByRole('article', { name: 'Rat bandits' })).toBeVisible();

  // Starting again while signed in to the demo returns to the same campaign instead of making another.
  await visitor.goto('/');
  await visitor.getByRole('button', { name: 'Try the demo' }).click();
  await expect(visitor).toHaveURL(demoUrl);

  // Cross-site posts are refused.
  const forged = await visitor.request.post('/api/demo', {
    headers: { origin: 'https://evil.example' },
    maxRedirects: 0,
  });
  expect(forged.status()).toBe(403);
  await context.close();
});

test('(t) i18n: switch the interface to Russian and back; the choice is remembered', async () => {
  await gm.goto('/campaigns');
  await gm.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'Русский' }).click();
  await expect(gm.getByRole('heading', { level: 1 })).toHaveText('Мои кампании');
  await expect(gm.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(gm.getByRole('button', { name: 'Новая кампания' })).toBeVisible();
  // Licence notices stay in English.
  await expect(
    gm.getByText('is an independent production and is not affiliated with Losing Games'),
  ).toBeVisible();

  await gm.goto(`/c/${campaignId}`);
  await expect(gm.getByRole('list', { name: 'Участники' })).toBeVisible();
  await expect(
    gm.getByRole('navigation', { name: 'Кампания' }).getByRole('link', { name: 'Карта' }),
  ).toBeVisible();
  await expect(gm.getByRole('heading', { name: 'Настройки кампании' })).toBeVisible();

  await gm.goto('/');
  await expect(gm.getByRole('button', { name: 'Попробовать демо' })).toBeVisible();
  await gm.getByRole('group', { name: 'Язык' }).getByRole('button', { name: 'English' }).click();
  await expect(gm.getByRole('button', { name: 'Try the demo' })).toBeVisible();
  await expect(gm.locator('html')).toHaveAttribute('lang', 'en');
});

test('(u) look and feel: theme switch is remembered; the player adds and removes a portrait; the shared screen shows only public things', async () => {
  // Theme: System → Light → Dark, applied at once and rendered by the server on reload (no flash).
  await player.goto(`/c/${campaignId}/m/${characterId}`);
  const themeButton = player.getByRole('button', { name: /^Theme: / });
  await themeButton.click();
  await expect(player.locator('html')).toHaveAttribute('data-theme', 'light');
  await themeButton.click();
  await expect(player.locator('html')).toHaveAttribute('data-theme', 'dark');
  await player.reload();
  await expect(player.locator('html')).toHaveAttribute('data-theme', 'dark');

  // Inline editing: click a number on the sheet, type, Enter.
  await player.getByRole('button', { name: /^Pips: \d+\. Change$/ }).click();
  await player.getByRole('spinbutton', { name: 'New value for Pips' }).fill('17');
  await player.keyboard.press('Enter');
  await expect(player.getByRole('button', { name: 'Pips: 17. Change' })).toBeVisible();

  // Portrait: any picture is cropped and re-encoded in the browser, then shown on the sheet.
  await player.getByLabel('Add a portrait').setInputFiles('public/images/hexes/hex-forest.webp');
  const img = player.getByRole('img', { name: 'Portrait of Bramble' });
  await expect(img).toBeVisible();
  expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(480);
  player.once('dialog', (d) => void d.accept());
  await player.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(img).toHaveCount(0);

  // Shared screen: the players' view of the map, the party and public rolls.
  await gm.goto(`/c/${campaignId}/table`);
  await gm.getByRole('link', { name: 'Shared screen' }).click();
  await expect(gm.getByRole('region', { name: 'Party' })).toContainText('Bramble');
  await expect(gm.getByText('GM only')).toHaveCount(0);
});

test('(v) tabletop: a player splits their mouse off from the party and brings it back; a ping shows on the GM’s map', async () => {
  type Tokens = { tokens: Array<{ name: string; position: unknown; canMove: boolean }> };
  await gm.goto(`/c/${campaignId}/map`);
  const gmMice = gm.getByRole('complementary', { name: 'Hex details' });
  await expect(gmMice.getByText('Mice on the map')).toBeVisible();
  await expect(gmMice.getByRole('listitem').filter({ hasText: 'Bramble' })).toContainText('with the party');

  // The party is on 1,0 after (m); the player sends Bramble to the revealed hex 0,0 with the keyboard path.
  await player.goto(`/c/${campaignId}/map?hex=0,0`);
  const details = player.getByRole('complementary', { name: 'Hex details' });
  await details.getByRole('button', { name: 'Move Bramble here' }).click();
  await expect(details.getByText('Mice here')).toBeVisible();
  await expect(details.getByRole('button', { name: 'Send Bramble back to the party' })).toBeVisible();
  // The GM's map follows live.
  await expect(gmMice.getByRole('listitem').filter({ hasText: 'Bramble' })).toContainText(/on /);
  const seen = await rpc<Tokens>(gm, 'map/get', { campaignId });
  expect(seen.tokens.find((t) => t.name === 'Bramble')?.position).not.toBeNull();

  await details.getByRole('button', { name: 'Send Bramble back to the party' }).click();
  await expect(gmMice.getByRole('listitem').filter({ hasText: 'Bramble' })).toContainText('with the party');

  // Ping: the player picks the tool and taps the map; the GM's map announces it.
  await player.getByRole('radio', { name: 'Ping' }).click();
  const canvas = player.locator('canvas').first();
  const box = (await canvas.boundingBox())!;
  await player.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(gm.getByText('Pip pinged the map')).toBeAttached();
});

test('(w) encounter cards: the GM shows a card; it pops up for the player, sits on the shared screen, and goes when hidden', async () => {
  await player.goto(`/c/${campaignId}`);
  await gm.goto(`/c/${campaignId}/table`);
  await gm.getByLabel('Title', { exact: true }).fill('A storm rolls in');
  await gm.getByLabel('Text', { exact: true }).fill('Rain hammers the leaves.');
  await gm.getByLabel('A line for the table (optional)').fill('Find shelter before dusk.');
  await gm.getByRole('button', { name: 'Show to the table' }).click();

  // The player's screen pops it up live; after closing, it stays on the campaign page and in the log.
  const dialog = player.getByRole('dialog', { name: 'The GM shows you' });
  await expect(dialog).toContainText('A storm rolls in');
  await expect(dialog).toContainText('Find shelter before dusk.');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  // Playtest PT-002: a closed card must not pop up again on the next page load.
  await player.reload();
  await expect(player.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(player.getByRole('article', { name: 'Shown to the table' })).toContainText(
    'Rain hammers the leaves.',
  );
  await expect(player.getByText('Gemma shows the table: A storm rolls in')).toBeVisible();

  // Any note the GM can read can be shown from its own page; a new card pops up again.
  await gm.goto(`/c/${campaignId}/notes`);
  await gm
    .getByRole('article', { name: 'The old map' })
    .getByRole('button', { name: 'Show to the table' })
    .click();
  await expect(dialog).toContainText('The old map');
  await dialog.getByRole('button', { name: 'Close' }).click();

  await gm.goto(`/c/${campaignId}/present`);
  await expect(gm.getByRole('article', { name: 'Shown to the table' })).toContainText('The old map');

  await gm.goto(`/c/${campaignId}/table`);
  await gm.getByRole('button', { name: 'Take it off the table' }).click();
  await expect(player.getByRole('article', { name: 'Shown to the table' })).toHaveCount(0);
});

test('(x) location maps: the GM maps a site, reveals a room and shares it; the player sees only that and moves their mouse', async () => {
  const site = await rpc<{ id: string }>(gm, 'sites/generate', {
    campaignId,
    name: 'The Old Mill',
    rooms: 3,
  });
  await gm.goto(`/c/${campaignId}/sites/${site.id}`);
  await gm.getByLabel('Upload a location map image').setInputFiles('public/images/hexes/hex-forest.webp');
  await gm.getByRole('link', { name: 'Open the location map' }).click();

  // Pin room 1 in the middle of the picture, reveal it, and share the map.
  await gm.getByRole('button', { name: 'Place room 1 on the map' }).click();
  const picture = gm.getByRole('group', { name: 'Map of The Old Mill' });
  const box = (await picture.boundingBox())!;
  await gm.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await gm.getByRole('checkbox', { name: 'Room 1 revealed to players' }).check();
  await gm.getByRole('checkbox', { name: 'Players can open this map' }).check();
  await expect(gm.getByRole('checkbox', { name: 'Players can open this map' })).toBeChecked();

  // The player finds it under Places: room 1 by number only, no other rooms, no room types.
  await player.goto(`/c/${campaignId}`);
  await player.getByRole('link', { name: 'Places' }).click();
  await player.getByRole('link', { name: 'The Old Mill' }).click();
  const seen = player.getByRole('group', { name: 'Map of The Old Mill' });
  await expect(seen.getByRole('img', { name: 'Room 1', exact: true })).toBeVisible();
  await expect(seen.getByRole('img', { name: /^Room [23]/ })).toHaveCount(0);
  await expect(player.getByRole('checkbox', { name: 'Players can open this map' })).toHaveCount(0);

  await player.getByRole('button', { name: 'Put Bramble on the map' }).click();
  await expect(player.getByRole('button', { name: 'Take Bramble off the map' })).toBeVisible();
  // The GM's map follows live.
  await expect(gm.getByRole('button', { name: 'Take Bramble off the map' })).toBeVisible();

  // The shared screen can show the place instead of the hex map.
  await gm.goto(`/c/${campaignId}/present`);
  await gm.getByRole('combobox', { name: 'Show' }).selectOption({ label: 'The Old Mill' });
  await expect(
    gm.getByRole('group', { name: 'Map of The Old Mill' }).getByRole('img', { name: 'Room 1', exact: true }),
  ).toBeVisible();
});

test('(y) fog and pings on a place: players get only the fogged picture; a player’s ping reaches the GM', async () => {
  type Loc = { imageUrl: string | null; playersImageUrl: string | null; fog: { hidden: string } | null };
  const [mill] = await rpc<Array<{ siteId: string; name: string }>>(gm, 'sites/locations', { campaignId });
  const place = `/c/${campaignId}/places/${mill!.siteId}`;
  const ref = { campaignId, siteId: mill!.siteId };

  await gm.goto(place);
  await gm.getByRole('button', { name: 'Cover the map with fog' }).click();
  // The GM's browser renders the fogged copy and sends it with the fog.
  await expect.poll(async () => (await rpc<Loc>(gm, 'sites/location', ref)).playersImageUrl).not.toBeNull();
  const gmView = await rpc<Loc>(gm, 'sites/location', ref);
  const playerView = await rpc<Loc>(player, 'sites/location', ref);
  expect(gmView.fog?.hidden).toMatch(/^1+$/);
  expect(playerView.imageUrl).toBe(gmView.playersImageUrl);
  expect(playerView.imageUrl).not.toBe(gmView.imageUrl);
  const original = await player.request.get(gmView.imageUrl!);
  expect(original.status()).toBe(404);

  // A player pings the place; the GM's map announces it.
  await player.goto(place);
  await player.getByRole('radio', { name: 'Ping' }).click();
  const box = (await player.getByRole('group', { name: 'Map of The Old Mill' }).boundingBox())!;
  await player.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.4);
  await expect(gm.getByText('Pip pinged the map')).toBeAttached();
});

test('(z) pip purse: the player records earnings and community spending; the ledger and the log follow', async () => {
  await player.goto(`/c/${campaignId}/m/${characterId}`);
  const purse = player.getByRole('region', { name: 'Pip purse' });
  const ledger = purse.getByRole('list', { name: 'Ledger' });

  await purse.getByRole('radio', { name: 'Earn' }).click();
  await purse.getByLabel('Pips', { exact: true }).fill('40');
  await purse.getByLabel('Note (optional)').fill('Cheese bounty');
  await purse.getByRole('button', { name: 'Record' }).click();
  await expect(ledger.getByRole('listitem').first()).toContainText('Earned');
  await expect(ledger.getByRole('listitem').first()).toContainText('Cheese bounty');

  // ADV-4: 1 XP per 10 pips spent on the community.
  await purse.getByRole('radio', { name: 'For the community' }).click();
  await purse.getByLabel('Pips', { exact: true }).fill('20');
  await expect(purse.getByText('Earns 2 XP')).toBeVisible();
  await purse.getByRole('button', { name: 'Record' }).click();
  await expect(ledger.getByRole('listitem').first()).toContainText('For the community · +2 XP');

  const log = await rpc<Array<{ title: string }>>(gm, 'play/log', { campaignId });
  expect(log.some((e) => e.title === 'Bramble gains 40p')).toBe(true);
  expect(log.some((e) => e.title === 'Bramble spends 20p on the community')).toBe(true);
});

test('(aa) playtest fixes: roll a weapon’s damage from the item, and hand an item to another character', async () => {
  await player.goto(`/c/${campaignId}/m/${characterId}`);
  const add = player
    .locator('form')
    .filter({ has: player.getByRole('combobox', { name: 'Add' }) })
    .first();
  await add.getByLabel('Type').selectOption({ label: 'Light weapon' });
  await add.getByLabel('Name').fill('Bee-sting dagger');
  await add.getByRole('button', { name: 'Add', exact: true }).click();

  // PT-008: attacks always hit; the weapon's die is rolled from the item and the result shown right there.
  await player
    .getByRole('button', { name: /^Bee-sting dagger/ })
    .first()
    .click();
  const panel = player.getByRole('dialog', { name: 'Bee-sting dagger' });
  await expect(panel.getByText('Attacks always hit in Mausritter')).toBeVisible();
  await panel.getByRole('button', { name: 'Roll d6' }).click();
  await expect(panel.getByRole('status')).toHaveText(/^[1-6]$/);
  const log = await rpc<Array<{ title: string }>>(gm, 'play/log', { campaignId });
  expect(log.some((e) => e.title.includes('Bramble: Bee-sting dagger'))).toBe(true);

  // PT-004: hand it to the torchbearer hired in (g); it leaves Bramble's sheet.
  await panel.getByLabel('Give to').selectOption({ label: 'Torchbearer' });
  await panel.getByRole('button', { name: 'Give', exact: true }).click();
  await expect(player.getByRole('button', { name: /^Bee-sting dagger/ })).toHaveCount(0);
  const party = await rpc<Array<{ id: string; name: string }>>(player, 'character/list', { campaignId });
  const torchbearer = party.find((c) => c.name === 'Torchbearer')!;
  const sheet = await rpc<{ state: { inventory: { entries: Array<{ name?: string }> } } }>(
    player,
    'character/get',
    {
      campaignId,
      characterId: torchbearer.id,
    },
  );
  expect(sheet.state.inventory.entries.some((e) => e.name === 'Bee-sting dagger')).toBe(true);
});

test('(ab) campaign navigation on every page, and poor-weather saves after travel', async () => {
  // PT-015: one bar of links on every campaign page; players see only their tools.
  await gm.goto(`/c/${campaignId}`);
  const nav = gm.getByRole('navigation', { name: 'Campaign' });
  await expect(nav.getByRole('link', { name: 'Campaign' })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: 'Table', exact: true }).click();
  await expect(gm).toHaveURL(new RegExp(`/c/${campaignId}/table$`));
  await nav.getByRole('link', { name: 'Factions' }).click();
  await expect(gm).toHaveURL(new RegExp(`/c/${campaignId}/factions$`));
  await expect(nav.getByRole('link', { name: 'Factions' })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: 'Shared screen' }).click();
  await expect(gm.getByRole('navigation', { name: 'Campaign' })).toHaveCount(0);

  await player.goto(`/c/${campaignId}/m/${characterId}`);
  const playerNav = player.getByRole('navigation', { name: 'Campaign' });
  await expect(playerNav.getByRole('link', { name: 'Places' })).toBeVisible();
  for (const gmOnly of ['Table', 'Sites', 'Factions', 'Generators', 'Shared screen'])
    await expect(playerNav.getByRole('link', { name: gmOnly, exact: true })).toHaveCount(0);

  // PT-014: winter weather is poor on 2–8 of 2d6; the GM re-rolls today's weather until it is (test setup).
  const before = await rpc<{ version: number }>(gm, 'campaign/get', { campaignId });
  await rpc(gm, 'campaign/update', { campaignId, expectedVersion: before.version, season: 'winter' });
  let poor = false;
  for (let i = 0; i < 25 && !poor; i++) {
    const rolled = await rpc<{ state: { weather: { poor: boolean } | null } }>(gm, 'play/rollWeather', {
      campaignId,
    });
    poor = rolled.state.weather?.poor ?? false;
  }
  expect(poor).toBe(true);

  // Travel one hex: the travel result lists every living mouse with its STR saves.
  const now = await rpc<{ party: { q: number; r: number }; hexes: Array<{ q: number; r: number }> }>(
    gm,
    'map/get',
    { campaignId },
  );
  const next = now.hexes.find(
    (h) =>
      (h.q !== now.party.q || h.r !== now.party.r) &&
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, -1],
        [-1, 1],
      ].some(([dq, dr]) => h.q === now.party.q + dq! && h.r === now.party.r + dr!),
  )!;
  await gm.goto(`/c/${campaignId}/map?hex=${next.q},${next.r}`);
  await gm.getByRole('button', { name: /^Travel here/ }).click();
  const saves = gm.getByRole('region', { name: 'Poor-weather saves' });
  await expect(saves).toBeVisible();

  // Bramble's save is rolled by the server and lands in the shared log.
  await saves.getByRole('button', { name: 'Bramble: STR save' }).click();
  await expect(saves.getByText(/passed|failed/).first()).toBeVisible();
  await expect
    .poll(async () =>
      (await rpc<Array<{ title: string; detail: string | null }>>(player, 'play/log', { campaignId })).some(
        (e) => e.title.includes('Bramble') && `${e.title} ${e.detail ?? ''}`.includes('poor weather'),
      ),
    )
    .toBe(true);

  // The torchbearer failed with real dice: the GM adds Exhausted in one click.
  await saves.getByRole('button', { name: 'Torchbearer: failed at the table' }).click();
  await saves.getByRole('button', { name: 'Torchbearer: add Exhausted' }).click();
  await expect(saves.getByText('Exhausted added')).toBeVisible();
  const party = await rpc<Array<{ name: string; conditions: Array<{ key: string }> }>>(gm, 'character/list', {
    campaignId,
  });
  expect(party.find((c) => c.name === 'Torchbearer')!.conditions.some((c) => c.key === 'exhausted')).toBe(
    true,
  );
});
