import { expect, test, type Page } from '@playwright/test';
import {
  Flow,
  attempt,
  closeCard,
  leave,
  loadState,
  record,
  register,
  roll,
  saveState,
  seat,
  shot,
} from './harness';

/**
 * Session 4 — the following Sunday, 17:00. The throne room, consequences, treasure and the walk home; then
 * permission probes, multi-tab and concurrency checks, and the campaign set up for what comes next.
 */
const S = 's4';
const addForm = (page: Page) =>
  page
    .locator('form')
    .filter({ has: page.getByRole('combobox', { name: 'Add' }) })
    .first();

async function rpc<T>(page: Page, path: string, input: unknown): Promise<{ status: number; body: T }> {
  const res = await page.request.post(`/rpc/${path}`, { data: { json: input } });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = (JSON.parse(text) as { json: unknown }).json;
  } catch {
    // not JSON
  }
  return { status: res.status(), body: body as T };
}

test('Session 4: resolution, continuation, permissions and edge cases', async ({ browser }) => {
  const state = loadState();
  const c = `/c/${state.campaignId}`;
  const [alex, emma, daniel, robin] = await Promise.all(
    (['alex', 'emma', 'daniel', 'robin'] as const).map((w) => seat(browser, w, S)),
  );

  await attempt(alex, S, 'start session 4', async () => {
    const f = new Flow(alex, S, 'GM starts session 4');
    await f.goto(`${c}/table`);
    await f.click(alex.page.getByRole('button', { name: 'Start session 4' }));
    f.done();
  });

  await attempt(alex, S, 'faction rolls in the log', async () => {
    const log = await alex.page.getByRole('list', { name: 'Campaign log' }).innerText();
    record('note', {
      session: S,
      who: 'alex',
      text: `GM log has faction lines: ${/works towards/.test(log)}`,
    });
  });

  // Emma reads what "Empty dreams" does.
  await attempt(emma, S, 'emma reads her curse', async () => {
    const f = new Flow(emma, S, 'Beginner reads her custom condition (phone)');
    const { page } = emma;
    await f.goto(`${c}/m/${state.characters.emma}`);
    await closeCard(f);
    await f.click(page.getByRole('button', { name: /^Empty dreams/ }).first());
    const text = await page.getByRole('dialog', { name: 'Empty dreams' }).innerText();
    await shot(emma, S, 'condition dialog phone');
    f.done({ dialogText: text.replace(/\s+/g, ' ').slice(0, 200) });
  });

  // Robin looks for a way to hand an item over (PT-004 check on a fresh item: the dried petal).
  await attempt(robin, S, 'robin gives an item', async () => {
    const f = new Flow(robin, S, 'Veteran tries to give an item to another mouse');
    const { page } = robin;
    await f.goto(`${c}/m/${state.characters.robin}`);
    await closeCard(f);
    await f.click(page.getByRole('button', { name: /^Dried sunflower petal/ }).first());
    const dialog = page.getByRole('dialog', { name: 'Dried sunflower petal' });
    const give = await dialog.getByRole('button', { name: /give/i }).or(dialog.getByLabel(/give/i)).count();
    await shot(robin, S, 'item dialog');
    f.done({ giveControl: give });
    if (!give) throw new Error('No way to give an item to another mouse');
  });

  // The throne room. The queen stings Pudding (d12) — Emma's mouse is already badly hurt.
  const sting = roll(12, 'Queen Ezuriit stings Pudding (d12)', S);
  await attempt(alex, S, 'queen stings pudding', async () => {
    const f = new Flow(alex, S, 'GM applies the queen’s sting to Pudding');
    const { page } = alex;
    await f.goto(`${c}/m/${state.characters.emma}`);
    await f.fill(page.getByLabel('Damage', { exact: true }), String(sting));
    await f.click(page.getByRole('button', { name: 'Take damage' }));
    const save = page.getByRole('alertdialog', { name: 'STR save' });
    if (await save.isVisible().catch(() => false))
      await f.click(save.getByRole('button', { name: 'Roll for me' }));
    const heading = await page.getByRole('main').innerText();
    state.puddingDead = /dead/i.test(heading);
    saveState(state);
    await shot(alex, S, 'pudding after sting');
    f.done({ damage: sting, dead: state.puddingDead });
  });

  // If Pudding died, Emma makes a new mouse mid-session (character replacement).
  await attempt(emma, S, 'replacement mouse', async () => {
    const f = new Flow(emma, S, 'Beginner replaces a dead mouse');
    const { page } = emma;
    await f.goto(`${c}/m/${state.characters.emma}`);
    const dead = await page
      .getByText(/dead/i)
      .first()
      .isVisible()
      .catch(() => false);
    if (!dead) {
      f.done({ needed: false });
      return;
    }
    await shot(emma, S, 'dead mouse phone');
    await f.goto(c);
    await f.click(page.getByRole('link', { name: 'Make a mouse' }).first());
    await f.fill(page.getByLabel('Name', { exact: true }), 'Clover');
    await f.click(page.getByRole('button', { name: 'Create mouse' }));
    await expect(page).toHaveURL(/\/m\/[0-9a-f-]{36}$/);
    state.characters.emma = page.url().split('/m/')[1]!;
    saveState(state);
    f.done({ needed: true });
  });

  // Daniel and Robin finish the queen: damage rolls and the GM's creature tracker.
  await attempt(daniel, S, 'daniel attacks the queen', async () => {
    const f = new Flow(daniel, S, 'D&D player rolls damage against the queen');
    const { page } = daniel;
    await f.goto(c);
    await closeCard(f);
    await f.fill(page.getByLabel('Dice', { exact: true }), 'd8');
    await f.fill(page.getByLabel('What for'), 'Thorne hits Queen Ezuriit');
    await f.click(page.getByRole('button', { name: 'Roll', exact: true }));
    await expect(
      page.getByRole('list', { name: 'Campaign log' }).getByText('Thorne hits Queen Ezuriit').first(),
    ).toBeVisible();
    f.done();
  });

  // The bees are broken; Alex records the consequences on both factions.
  await attempt(alex, S, 'faction resolution', async () => {
    const f = new Flow(alex, S, 'GM resolves the bee court and advances the cult');
    const { page } = alex;
    await f.goto(`${c}/factions`);
    const bees = page.getByRole('article', { name: 'Queen Ezuriit’s bee court' });
    await f.click(bees.getByRole('button', { name: '×' }).first()).catch(() => undefined);
    const cult = page.getByRole('article', { name: 'The Sugar Cult' });
    await f.click(cult.getByRole('button', { name: /^The mice helped:/ }).first());
    await page.waitForTimeout(400);
    await f.fill(
      cult.getByLabel(/Notes \(signs/),
      'Glace has his honey. Next: the special candy, and he wants the mice as taste-testers.',
    );
    await f.click(cult.getByRole('button', { name: 'Save notes' }));
    f.done();
    await shot(alex, S, 'factions resolved');
  });

  // Treasure: the sugar idol (600p) is sold in town; Robin shares it out with the purse.
  await attempt(robin, S, 'robin sells and shares', async () => {
    const f = new Flow(robin, S, 'Veteran records the idol sale and shares pips with the party');
    const { page } = robin;
    await f.goto(`${c}/m/${state.characters.robin}`);
    const purse = page.getByRole('region', { name: 'Pip purse' });
    await f.click(purse.getByRole('radio', { name: 'Earn' }));
    await f.fill(purse.getByLabel('Pips', { exact: true }), '600');
    await f.fill(purse.getByLabel('Note (optional)'), 'Sold the sugar idol');
    await f.click(purse.getByRole('button', { name: 'Record' }));
    for (const to of ['Thorne', state.puddingDead ? 'Clover' : 'Pudding']) {
      await f.click(purse.getByRole('radio', { name: 'Give' }));
      await f.fill(purse.getByLabel('Pips', { exact: true }), '200');
      await f.select(purse.getByLabel('To'), { label: to });
      await f.click(purse.getByRole('button', { name: 'Record' }));
    }
    await expect(purse.getByRole('list', { name: 'Ledger' }).getByRole('listitem').first()).toContainText(
      'Given to',
    );
    f.done();
  });

  // Advancement: 1 XP per pip of treasure brought home (SRD). Alex edits XP inline on each sheet.
  await attempt(alex, S, 'award xp', async () => {
    const f = new Flow(alex, S, 'GM awards treasure XP on three sheets (inline edit)');
    const { page } = alex;
    for (const who of ['daniel', 'robin', 'emma'] as const) {
      await f.goto(`${c}/m/${state.characters[who]}`);
      const xp = page.getByRole('button', { name: /^XP: \d+\. Change$/ });
      const current = Number((await xp.getAttribute('aria-label'))?.match(/XP: (\d+)/)?.[1] ?? 0);
      await f.click(xp);
      await f.fill(page.getByRole('spinbutton', { name: 'New value for XP' }), String(current + 200));
      await page.keyboard.press('Enter');
      f.interactions++;
    }
    f.done();
  });

  // Daniel spends for the community (D&D habits: he expected XP for kills, finds XP for generosity).
  await attempt(daniel, S, 'selfless spending', async () => {
    const f = new Flow(daniel, S, 'Player spends pips on the community for XP');
    const { page } = daniel;
    await f.goto(`${c}/m/${state.characters.daniel}`);
    const purse = page.getByRole('region', { name: 'Pip purse' });
    await f.click(purse.getByRole('radio', { name: 'For the community' }));
    await f.fill(purse.getByLabel('Pips', { exact: true }), '50');
    await f.click(purse.getByRole('button', { name: 'Record' }));
    await expect(purse.getByRole('list', { name: 'Ledger' }).getByRole('listitem').first()).toContainText(
      '+5 XP',
    );
    f.done();
  });

  // Home: travel back to Thistledown, bank some pips, full rest, restock torches.
  await attempt(alex, S, 'travel home', async () => {
    const f = new Flow(alex, S, 'GM walks the party home (two hexes)');
    const { page } = alex;
    for (const hex of ['1,-1', '0,0']) {
      await f.goto(`${c}/map?hex=${hex}`);
      await f.click(page.getByRole('button', { name: /^Travel here/ }));
      await expect(page.getByRole('status').filter({ hasText: 'Travelled' })).toBeVisible();
    }
    f.done();
  });

  await attempt(robin, S, 'bank', async () => {
    const f = new Flow(robin, S, 'Veteran banks pips in Thistledown');
    const { page } = robin;
    const purse = page.getByRole('region', { name: 'Pip purse' });
    await f.click(purse.getByRole('radio', { name: 'Bank' }));
    await f.fill(purse.getByLabel('Pips', { exact: true }), '150');
    await f.select(purse.getByLabel('Settlement'), { label: 'Thistledown' });
    await f.click(purse.getByRole('button', { name: 'Record' }));
    await expect(purse.getByText('Thistledown').first()).toBeVisible();
    f.done();
  });

  await attempt(robin, S, 'full rest and restock', async () => {
    const f = new Flow(robin, S, 'Veteran takes a full rest and restocks torches');
    const { page } = robin;
    await f.click(page.getByRole('button', { name: 'Full rest' }));
    const purse = page.getByRole('region', { name: 'Pip purse' });
    await f.click(purse.getByRole('radio', { name: 'Spend' }));
    await f.fill(purse.getByLabel('Pips', { exact: true }), '10');
    await f.fill(purse.getByLabel('Note (optional)'), 'Torches');
    await f.click(purse.getByRole('button', { name: 'Record' }));
    const add = addForm(page);
    await f.fill(add.getByLabel('Name'), 'Torches');
    await f.click(add.getByRole('button', { name: 'Add', exact: true }));
    f.done();
  });

  // ---- Permissions: Daniel (a player) pokes at GM data through the API with his own session.
  await attempt(daniel, S, 'permission probes', async () => {
    const { page } = daniel;
    const checks: Record<string, unknown> = {};
    const fac = await rpc(page, 'factions/list', { campaignId: state.campaignId });
    checks.factionsList = fac.status;
    const site = await rpc(page, 'sites/get', { campaignId: state.campaignId, siteId: state.siteId });
    checks.siteGet = site.status;
    const map = await rpc<{ hexes: Array<{ revealed: boolean; gmNotes: unknown }> }>(page, 'map/get', {
      campaignId: state.campaignId,
    });
    checks.mapHexesAllRevealed = map.body.hexes.every((h) => h.revealed);
    checks.mapGmNotesNull = map.body.hexes.every((h) => h.gmNotes === null);
    const notes = await rpc<Array<{ title: string }>>(page, 'notes/list', { campaignId: state.campaignId });
    checks.secretNoteHidden = !notes.body.some((n) => n.title === 'Curses (GM reference)');
    const edit = await rpc(page, 'character/setStats', {
      campaignId: state.campaignId,
      characterId: state.characters.robin,
      expectedVersion: 0,
      pips: 9999,
    });
    checks.editOthersSheet = edit.status;
    const purse = await rpc(page, 'purse/earnSpend', {
      campaignId: state.campaignId,
      characterId: state.characters.robin,
      kind: 'earn',
      amount: 1,
      note: '',
    });
    checks.othersPurse = purse.status;
    const loc = await rpc<{ rooms: Array<{ type: unknown }> }>(page, 'sites/location', {
      campaignId: state.campaignId,
      siteId: state.siteId,
    });
    checks.locationRoomTypesHidden =
      Array.isArray(loc.body.rooms) && loc.body.rooms.every((r) => r.type === null);
    await page.goto(`${c}/table`);
    checks.tableUiGated = await page.getByText(/GM/).first().isVisible();
    record('note', { session: S, who: 'daniel', text: `Permission probes: ${JSON.stringify(checks)}` });
    expect(checks.factionsList).toBe(403);
    expect(checks.siteGet).toBe(403);
    expect(checks.editOthersSheet).toBe(403);
    expect(checks.othersPurse).toBe(403);
    expect(checks.mapHexesAllRevealed && checks.mapGmNotesNull && checks.secretNoteHidden).toBe(true);
  });

  // An outsider with an account but no invite.
  const outsider = await browser.newContext();
  await attempt(
    { who: 'robin', context: outsider, page: await outsider.newPage() },
    S,
    'outsider probe',
    async () => {
      const page = outsider.pages()[0]!;
      await register({ who: 'robin', context: outsider, page }, '/register').catch(() => undefined);
      const res = await rpc(page, 'campaign/get', { campaignId: state.campaignId });
      record('note', { session: S, who: 'outsider', text: `Outsider campaign/get: ${res.status}` });
    },
  );
  await outsider.close();

  // ---- Two tabs, one mouse: Emma has her sheet open on the phone and a laptop tab.
  await attempt(emma, S, 'two tabs', async () => {
    const f = new Flow(emma, S, 'Same player, two tabs: a change in one shows in the other');
    const tab2 = await emma.context.newPage();
    await tab2.goto(`${c}/m/${state.characters.emma}`);
    const { page } = emma;
    await f.goto(`${c}/m/${state.characters.emma}`);
    const purse = page.getByRole('region', { name: 'Pip purse' });
    await f.click(purse.getByRole('radio', { name: 'Spend' }));
    await f.fill(purse.getByLabel('Pips', { exact: true }), '5');
    await f.click(purse.getByRole('button', { name: 'Record' }));
    const pips = await purse.getByText(/pips carried/).innerText();
    await expect(tab2.getByRole('region', { name: 'Pip purse' }).getByText(pips)).toBeVisible({
      timeout: 10_000,
    });
    await tab2.close();
    f.done();
  });

  // ---- Concurrent edits: GM and Emma change Emma's pips at the same moment (inline editing).
  await attempt(alex, S, 'concurrent inline edits', async () => {
    const a = alex.page;
    const e = emma.page;
    await a.goto(`${c}/m/${state.characters.emma}`);
    await e.goto(`${c}/m/${state.characters.emma}`);
    await a.getByRole('button', { name: /^Pips: \d+\. Change$/ }).click();
    await e.getByRole('button', { name: /^Pips: \d+\. Change$/ }).click();
    await a.getByRole('spinbutton', { name: 'New value for Pips' }).fill('111');
    await e.getByRole('spinbutton', { name: 'New value for Pips' }).fill('222');
    await Promise.all([a.keyboard.press('Enter'), e.keyboard.press('Enter')]);
    await a.waitForTimeout(1500);
    const shown = {
      gm: await a.getByRole('button', { name: /^Pips: \d+\. Change$/ }).getAttribute('aria-label'),
      emma: await e.getByRole('button', { name: /^Pips: \d+\. Change$/ }).getAttribute('aria-label'),
      gmMessage: (await a.getByRole('status').or(a.getByRole('alert')).allInnerTexts())
        .join(' | ')
        .slice(0, 200),
      emmaMessage: (await e.getByRole('status').or(e.getByRole('alert')).allInnerTexts())
        .join(' | ')
        .slice(0, 200),
    };
    record('note', {
      session: S,
      who: 'alex',
      text: `Concurrent inline edit result: ${JSON.stringify(shown)}`,
    });
    expect(shown.gm).toBe(shown.emma);
  });

  // ---- Theme switch mid-session (Robin, evening, dark mode).
  await attempt(robin, S, 'dark theme mid-session', async () => {
    const { page } = robin;
    await page.goto(`${c}/m/${state.characters.robin}`);
    await page.getByRole('button', { name: /^Theme: / }).click();
    await page.getByRole('button', { name: /^Theme: / }).click();
    await shot(robin, S, 'sheet dark');
  });

  // ---- Wrap up: the garden's hex notes, next adventure prepared, recap.
  await attempt(alex, S, 'update the world', async () => {
    const f = new Flow(alex, S, 'GM updates the garden hex and prepares the next site');
    const { page } = alex;
    await f.goto(`${c}/map?hex=2,-1`);
    const panel = page.getByRole('complementary', { name: 'Hex details' });
    await f.fill(
      panel.getByLabel('GM notes (never shown to players)'),
      'Hive burned. Cult still in the stove, bigger than ever. Shiga moved into the hut.',
    );
    await f.click(panel.getByRole('button', { name: 'Save hex' }));
    await f.goto(`${c}/map?hex=-1,1`);
    await f.click(
      page.getByRole('complementary', { name: 'Hex details' }).getByRole('link', { name: 'New site here' }),
    );
    const form = page.getByRole('form', { name: 'Generate a site' });
    await f.fill(form.getByLabel('Name'), 'The Candy Tower');
    await f.fill(form.getByLabel('Rooms'), '5');
    await f.click(form.getByRole('button', { name: 'Generate site' }));
    f.done();
  });

  await attempt(alex, S, 'end session 4', async () => {
    const f = new Flow(alex, S, 'GM ends session 4 and shares the recap');
    const { page } = alex;
    await f.goto(`${c}/table`);
    await f.click(page.getByRole('button', { name: 'End session 4' }));
    await f.goto(`${c}/sessions`);
    await f.click(page.getByRole('button', { name: 'Share with players' }).first());
    await shot(alex, S, 'sessions after four');
    f.done();
  });

  for (const s of [alex, emma, daniel, robin]) await leave(s);
});
