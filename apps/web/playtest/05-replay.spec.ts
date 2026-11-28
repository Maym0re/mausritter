import { expect, test, type Browser, type Page } from '@playwright/test';
import { Flow, PASSWORD, attempt, record, saveState, loadState, type Seat } from './harness';

/**
 * After the fixes: the most problematic workflows replayed in a fresh campaign with fresh accounts (not the
 * playtest data), measured the same way as before.
 */
const S = 'replay';
const RUN = Date.now().toString(36);

async function fresh(browser: Browser, name: string, mobile = false): Promise<Seat> {
  const context = await browser.newContext(
    mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1366, height: 860 } },
  );
  context.on('response', (r) => {
    if (r.status() === 404) record('note', { session: S, who: name, source: 'http-404', url: r.url() });
  });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error')
      record('error', { session: S, who: name, source: 'console', text: m.text().slice(0, 200) });
  });
  return { who: name as Seat['who'], context, page };
}
async function signUp(page: Page, name: string, next = '/register') {
  await page.goto(next);
  if (page.url().includes('/login')) await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Email').fill(`${name.toLowerCase()}.${RUN}@example.test`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForTimeout(800);
  if (page.url().includes('/register')) {
    // The account exists from an earlier replay (or sign-up is rate-limited): sign in instead.
    await page.goto(
      `/login?next=${encodeURIComponent(next === '/register' ? '/campaigns' : new URL(next, page.url()).pathname)}`,
    );
    await page.getByLabel('Email').fill(`${name.toLowerCase()}.${RUN}@example.test`);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
  }
  await expect(page).not.toHaveURL(/\/(register|login)/);
}
const addForm = (page: Page) =>
  page
    .locator('form')
    .filter({ has: page.getByRole('combobox', { name: 'Add' }) })
    .first();

test('Replay of the problem workflows in a fresh campaign', async ({ browser }) => {
  const gm = await fresh(browser, 'Quinn');
  const pl = await fresh(browser, 'Sky', true);
  const pl2 = await fresh(browser, 'Ash');
  await signUp(gm.page, 'Quinn');
  await gm.page.getByRole('button', { name: 'New campaign' }).click();
  await gm.page.getByLabel('Name').fill('Replay');
  await gm.page.getByRole('button', { name: 'Create campaign' }).click();
  await expect(gm.page).toHaveURL(/\/c\/[0-9a-f-]{36}$/);
  const c = new URL(gm.page.url()).pathname;
  const campaignId = c.split('/c/')[1]!;
  await gm.page.getByRole('button', { name: 'New invite link' }).click();
  const invite = await gm.page.getByLabel('Invite link').first().inputValue();
  for (const [s, name] of [
    [pl, 'Sky'],
    [pl2, 'Ash'],
  ] as const) {
    await signUp(s.page, name, invite);
    await s.page.getByRole('button', { name: 'Join campaign' }).click();
    await s.page.getByRole('link', { name: 'Make a mouse' }).first().click();
    await s.page.getByLabel('Name', { exact: true }).fill(`${name}'s mouse`);
    await s.page.getByRole('button', { name: 'Create mouse' }).click();
    await expect(s.page).toHaveURL(/\/m\/[0-9a-f-]{36}$/);
  }
  const skyMouse = pl.page.url().split('/m/')[1]!;
  const ashMouse = pl2.page.url().split('/m/')[1]!;
  const state = loadState();
  state.replay = { campaignId, skyMouse, ashMouse };
  saveState(state);

  // PT-001: type into room 2, save room 1 straight away — room 2 must keep its text.
  await attempt(gm, S, 'PT-001 rooms keep unsaved text', async () => {
    await gm.page.goto(`${c}/sites`);
    const form = gm.page.getByRole('form', { name: 'Generate a site' });
    await form.getByLabel('Name').fill('Replay site');
    await form.getByLabel('Rooms').fill('3');
    await form.getByRole('button', { name: 'Generate site' }).click();
    await gm.page.getByLabel('Room 2 notes').fill('typed, not saved');
    await gm.page.getByLabel('Room 1 notes').fill('saved first');
    await gm.page
      .getByRole('article', { name: 'Room 1' })
      .getByRole('button', { name: 'Save notes' })
      .click();
    await expect(
      gm.page.getByRole('article', { name: 'Room 1' }).getByRole('button', { name: 'Save notes' }),
    ).toHaveCount(0);
    await expect(gm.page.getByLabel('Room 2 notes')).toHaveValue('typed, not saved');
    const f = new Flow(gm, S, 'GM writes 3 rooms without waiting between them (after PT-001)');
    for (let i = 1; i <= 3; i++) {
      await f.fill(gm.page.getByLabel(`Room ${i} notes`), `Room ${i}, written in one go`);
      await f.click(
        gm.page.getByRole('article', { name: `Room ${i}` }).getByRole('button', { name: 'Save notes' }),
      );
    }
    await expect(gm.page.getByRole('button', { name: 'Save notes' })).toHaveCount(0);
    f.done();
  });

  // PT-003: interfere with a faction, then type its notes immediately.
  await attempt(gm, S, 'PT-003 faction notes survive a change', async () => {
    await gm.page.goto(`${c}/factions`);
    const form = gm.page.getByRole('form', { name: 'New faction' });
    await form.getByLabel('Start from').selectOption({ label: 'SRD: Rat bandits' });
    await form.getByRole('button', { name: 'Add faction' }).click();
    const rats = gm.page.getByRole('article', { name: 'Rat bandits' });
    await rats
      .getByRole('button', { name: /^The mice helped:/ })
      .first()
      .click();
    await rats.getByLabel(/Notes \(signs/).fill('Seen near the mill');
    await rats
      .getByRole('button', { name: /^The mice interfered:/ })
      .first()
      .click();
    await gm.page.waitForTimeout(800);
    await expect(rats.getByLabel(/Notes \(signs/)).toHaveValue('Seen near the mill');
    await rats.getByRole('button', { name: 'Save notes' }).click();
  });

  // PT-002: the GM shows a card; the player closes it once and it stays closed across pages.
  await attempt(pl, S, 'PT-002 card pops up once', async () => {
    await gm.page.goto(`${c}/table`);
    await gm.page.getByLabel('Title', { exact: true }).fill('A storm');
    await gm.page.getByRole('button', { name: 'Show to the table' }).click();
    await pl.page.goto(c);
    const dialog = pl.page.getByRole('dialog', { name: 'The GM shows you' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    for (const path of [`${c}/m/${skyMouse}`, `${c}/map`, c]) {
      await pl.page.goto(path);
      await pl.page.waitForTimeout(400);
      await expect(dialog).toBeHidden();
    }
  });

  // PT-006/PT-007: a named save button; a failed save offers its condition.
  await attempt(pl2, S, 'PT-006/PT-007 save and condition', async () => {
    const f = new Flow(pl2, S, 'Player makes saves until one fails, then adds the condition (after PT-007)');
    const { page } = pl2;
    await page.goto(`${c}/m/${ashMouse}`);
    // The storm card from the PT-002 step pops up once for Ash too; he closes it.
    const card = page.getByRole('dialog', { name: 'The GM shows you' });
    if (
      await card.waitFor({ state: 'visible', timeout: 4000 }).then(
        () => true,
        () => false,
      )
    )
      await f.click(card.getByRole('button', { name: 'Close' }));
    let failed = false;
    for (let i = 0; i < 12 && !failed; i++) {
      await f.click(page.getByRole('button', { name: 'WIL save' }));
      await expect(page.getByRole('status').filter({ hasText: /WIL save/ })).toBeVisible();
      failed = await page.getByText('Failed: add a condition?').isVisible();
    }
    if (failed) {
      await f.select(page.getByLabel('Failed: add a condition?'), 'frightened');
      await f.click(page.getByRole('button', { name: 'Add condition' }));
      await expect(page.getByRole('button', { name: /^Frightened/ }).first()).toBeVisible();
    }
    f.done({ failed });
  });

  // PT-008 and PT-004: roll a weapon from the item, then hand it over.
  await attempt(pl2, S, 'PT-008/PT-004 weapon roll and hand-over', async () => {
    const f = new Flow(
      pl2,
      S,
      'Player rolls a weapon’s damage and hands it to another mouse (after PT-004/008)',
    );
    const { page } = pl2;
    const add = addForm(page);
    await f.select(add.getByLabel('Type'), { label: 'Light weapon' });
    await f.fill(add.getByLabel('Name'), 'Thorn knife');
    await f.click(add.getByRole('button', { name: 'Add', exact: true }));
    await f.click(page.getByRole('button', { name: /^Thorn knife/ }).first());
    const panel = page.getByRole('dialog', { name: 'Thorn knife' });
    await f.click(panel.getByRole('button', { name: 'Roll d6' }));
    await expect(panel.getByRole('status')).toHaveText(/^[1-6]$/);
    await f.select(panel.getByLabel('Give to'), { label: "Sky's mouse" });
    await f.click(panel.getByRole('button', { name: 'Give', exact: true }));
    await expect(page.getByRole('button', { name: /^Thorn knife/ })).toHaveCount(0);
    await pl.page.goto(`${c}/m/${skyMouse}`);
    await expect(pl.page.getByRole('button', { name: /^Thorn knife/ }).first()).toBeVisible({
      timeout: 10_000,
    });
    f.done();
  });

  // PT-012: the GM gives a custom condition with notes; the player reads them on the phone.
  await attempt(pl, S, 'PT-012 condition notes', async () => {
    const { page: g } = gm;
    await g.goto(`${c}/m/${skyMouse}`);
    const add = addForm(g);
    await add.getByRole('combobox', { name: 'Add' }).selectOption('condition');
    await add.getByRole('combobox', { name: 'Condition' }).selectOption('custom');
    await add.getByLabel('Name').fill('Clouded gaze');
    await add.getByLabel('What it does').fill('Ranged attacks impaired. Clear: an hour staring at the sun.');
    await add.getByRole('button', { name: 'Add', exact: true }).click();
    const f = new Flow(pl, S, 'Beginner reads what her condition does (after PT-012)');
    await f.goto(`${c}/m/${skyMouse}`);
    await f.click(pl.page.getByRole('button', { name: /^Clouded gaze/ }).first());
    await expect(pl.page.getByRole('dialog', { name: 'Clouded gaze' })).toContainText('staring at the sun');
    f.done();
  });

  // Outsider: a fresh account with no invite can't read the campaign.
  await attempt(gm, S, 'outsider probe', async () => {
    const out = await fresh(browser, 'Mallory');
    await signUp(out.page, 'Mallory');
    const res = await out.page.request.post('/rpc/campaign/get', { data: { json: { campaignId } } });
    const map = await out.page.request.post('/rpc/map/get', { data: { json: { campaignId } } });
    record('note', {
      session: S,
      who: 'outsider',
      text: `Outsider campaign/get ${res.status()}, map/get ${map.status()}`,
    });
    expect(res.status()).toBe(404);
    expect(map.status()).toBe(404);
    await out.context.close();
  });

  for (const s of [gm, pl, pl2]) await s.context.close();
});
