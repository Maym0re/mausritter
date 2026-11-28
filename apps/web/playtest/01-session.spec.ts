import { expect, test, type Page } from '@playwright/test';
import {
  Flow,
  attempt,
  leave,
  loadState,
  record,
  register,
  roll,
  saveState,
  seat,
  shot,
  type Seat,
} from './harness';

/**
 * Session 1 — Wednesday 19:00. Emma (new to RPGs, on her phone), Daniel (D&D veteran) and Robin (Mausritter
 * veteran, joins late) join Alex's campaign, make mice, shop in Thistledown and set out toward the garden.
 */
const S = 's1';

async function makeMouse(s: Seat, name: string, f: Flow, opts: { weapon?: string } = {}) {
  const { page } = s;
  await f.click(page.getByRole('link', { name: 'Make a mouse' }).first());
  if (opts.weapon) {
    const weapon = page.getByLabel(/Weapon/).first();
    if (await weapon.count()) await f.select(weapon, opts.weapon);
  }
  await f.fill(page.getByLabel('Name', { exact: true }), name);
  await f.click(page.getByRole('button', { name: 'Create mouse' }));
  await expect(page).toHaveURL(/\/m\/[0-9a-f-]{36}$/);
  return page.url().split('/m/')[1]!;
}

async function logTitles(page: Page) {
  return page.getByRole('list', { name: 'Campaign log' }).allTextContents();
}

test('Session 1: onboarding and the first expedition', async ({ browser }) => {
  const state = loadState();
  const c = `/c/${state.campaignId}`;
  const alex = await seat(browser, 'alex', S);
  const emma = await seat(browser, 'emma', S);
  const daniel = await seat(browser, 'daniel', S);

  // Alex opens the table and starts the session before anyone arrives.
  await attempt(alex, S, 'start session', async () => {
    const f = new Flow(alex, S, 'GM starts session 1');
    await f.goto(`${c}/table`);
    await f.click(alex.page.getByRole('button', { name: 'Start session 1' }));
    await expect(alex.page.getByRole('button', { name: 'End session 1' })).toBeVisible();
    f.done();
  });

  // Emma: invite link on her phone, account, join.
  await attempt(emma, S, 'emma joins', async () => {
    const f = new Flow(emma, S, 'Beginner joins from the invite link on a phone');
    await register(emma, state.invite!);
    f.interactions += 4;
    await f.click(emma.page.getByRole('button', { name: 'Join campaign' }));
    await expect(emma.page).toHaveURL(new RegExp(`${c}$`));
    f.done();
    await shot(emma, S, 'campaign page phone');
  });

  await attempt(emma, S, 'emma makes a mouse', async () => {
    const f = new Flow(emma, S, 'Beginner makes a mouse (phone)');
    await shot(emma, S, 'wizard top');
    state.characters.emma = await makeMouse(emma, 'Pudding', f);
    saveState(state);
    f.done();
    await shot(emma, S, 'sheet phone');
  });

  // Emma doesn't know what STR is. Is the meaning on the sheet, or does she have to find the rules?
  await attempt(emma, S, 'emma looks up STR', async () => {
    const f = new Flow(emma, S, 'Beginner finds out what STR means');
    const { page } = emma;
    const help = page.getByText(/Strength/i).first();
    const onSheet = await help.isVisible().catch(() => false);
    await f.goto('/rules');
    const search = page
      .getByRole('searchbox')
      .or(page.getByLabel(/Search/))
      .first();
    await f.fill(search, 'strength');
    await page.waitForTimeout(500);
    await shot(emma, S, 'rules search strength');
    f.done({ explainedOnSheet: onSheet });
    await f.goto(`${c}/m/${state.characters.emma}`);
  });

  // Daniel joins on desktop and goes for a heavy weapon.
  await attempt(daniel, S, 'daniel joins and makes a mouse', async () => {
    const f = new Flow(daniel, S, 'D&D player joins and makes a mouse');
    await register(daniel, state.invite!);
    f.interactions += 4;
    await f.click(daniel.page.getByRole('button', { name: 'Join campaign' }));
    state.characters.daniel = await makeMouse(daniel, 'Thorne', f);
    saveState(state);
    f.done();
    await shot(daniel, S, 'sheet');
  });

  // Daniel looks for an attack button on the sheet, like in a D&D app.
  await attempt(daniel, S, 'daniel looks for attack', async () => {
    const f = new Flow(daniel, S, 'D&D player looks for an attack roll');
    const { page } = daniel;
    const attack = page.getByRole('button', { name: /attack/i });
    const found = await attack.count();
    f.done({ attackButtons: found });
    record('note', { session: S, who: 'daniel', text: `Attack buttons on the sheet: ${found}` });
  });

  // Daniel adds a shield (not a Mausritter item) to see what the sheet allows.
  await attempt(daniel, S, 'daniel adds a shield', async () => {
    const f = new Flow(daniel, S, 'D&D player adds a home-made shield');
    const { page } = daniel;
    const add = page
      .getByRole('form', { name: /add/i })
      .or(page.locator('form').filter({ hasText: 'Type' }))
      .first();
    await f.select(add.getByLabel('Type'), { label: 'Armour' }).catch(async () => {
      await f.select(add.getByLabel('Type').first(), { index: 1 } as never);
    });
    await f.fill(add.getByLabel('Name'), 'Acorn-cap shield');
    await f.click(add.getByRole('button', { name: 'Add' }));
    await expect(page.getByText('Acorn-cap shield').first()).toBeVisible();
    f.done();
  });

  // Alex shares the rumours at the bakery (session start).
  await attempt(alex, S, 'share rumours', async () => {
    const f = new Flow(alex, S, 'GM shares the rumour handout with the party');
    await f.goto(`${c}/notes`);
    await f.click(
      alex.page
        .getByRole('article', { name: 'Rumours at the bakery' })
        .getByRole('button', { name: 'Share with the party' }),
    );
    f.done();
  });

  await attempt(emma, S, 'emma reads rumours', async () => {
    const f = new Flow(emma, S, 'Beginner finds the shared rumours');
    await f.goto(c);
    const link = emma.page.getByRole('link', { name: /Notes/ }).first();
    await f.click(link);
    await expect(emma.page.getByRole('article', { name: 'Rumours at the bakery' })).toBeVisible();
    f.done();
  });

  // Shopping. Emma has few pips; she buys bread with the purse and adds it to her pack.
  await attempt(emma, S, 'emma buys bread', async () => {
    const f = new Flow(emma, S, 'Beginner buys bread (purse spend + add item)');
    const { page } = emma;
    await f.goto(`${c}/m/${state.characters.emma}`);
    const purse = page.getByRole('region', { name: 'Pip purse' });
    await f.click(purse.getByRole('radio', { name: 'Spend' }));
    await f.fill(purse.getByLabel('Pips', { exact: true }), '1');
    await f.fill(purse.getByLabel('Note (optional)'), 'Bread from Sister Bramblewick');
    await f.click(purse.getByRole('button', { name: 'Record' }));
    const add = page.locator('form').filter({ hasText: 'Type' }).first();
    await f.fill(add.getByLabel('Name'), 'Fresh bread');
    await f.click(add.getByRole('button', { name: 'Add' }));
    await expect(page.getByText('Fresh bread').first()).toBeVisible();
    f.done();
    await shot(emma, S, 'after shopping');
  });

  // Alex puts the party on the map in Thistledown and plans the route east.
  await attempt(alex, S, 'place party', async () => {
    const f = new Flow(alex, S, 'GM places the party in Thistledown');
    await f.goto(`${c}/map?hex=0,0`);
    await f.click(alex.page.getByRole('button', { name: 'Place the party here' }));
    await expect(alex.page.getByText('The party is here.')).toBeVisible();
    f.done();
  });

  // Robin joins late, while the party is already at the gate.
  const robin = await seat(browser, 'robin', S);
  await attempt(robin, S, 'robin joins late', async () => {
    const f = new Flow(robin, S, 'Veteran joins late and makes a mouse');
    await register(robin, state.invite!);
    f.interactions += 4;
    await f.click(robin.page.getByRole('button', { name: 'Join campaign' }));
    state.characters.robin = await makeMouse(robin, 'Sorrel', f);
    saveState(state);
    f.done();
  });

  await attempt(robin, S, 'robin catches up', async () => {
    const f = new Flow(robin, S, 'Late joiner catches up: what happened, where are we');
    const { page } = robin;
    await f.goto(c);
    const log = await logTitles(page);
    await f.goto(`${c}/map`);
    await shot(robin, S, 'map on join');
    f.done({ logLines: log.length });
  });

  // Travel east: weather first, then one hex, then the encounter checks the clock prompts.
  await attempt(alex, S, 'weather', async () => {
    const f = new Flow(alex, S, 'GM rolls the weather');
    await f.goto(`${c}/table`);
    await f.click(alex.page.getByRole('button', { name: 'Roll weather' }));
    f.done();
  });

  await attempt(alex, S, 'travel', async () => {
    const f = new Flow(alex, S, 'GM moves the party one hex toward the garden');
    await f.goto(`${c}/map?hex=1,-1`);
    await f.click(alex.page.getByRole('button', { name: /^Travel here/ }));
    await expect(alex.page.getByRole('status').filter({ hasText: 'Travelled' })).toBeVisible();
    f.done();
    await shot(alex, S, 'after travel');
  });

  await attempt(emma, S, 'emma sees the party move', async () => {
    const f = new Flow(emma, S, 'Beginner checks where the party is');
    await f.goto(`${c}/map`);
    await shot(emma, S, 'map phone');
    f.done();
  });

  // Encounter check (hidden). If it fires, the GM rolls reaction and shows the creature.
  await attempt(alex, S, 'encounter check', async () => {
    const f = new Flow(alex, S, 'GM rolls an encounter check and reaction');
    await f.goto(`${c}/table`);
    await f.click(alex.page.getByRole('button', { name: 'Encounter check' }));
    await f.click(alex.page.getByRole('button', { name: 'Reaction (2d6)' }));
    const log = await logTitles(alex.page);
    record('note', {
      session: S,
      who: 'alex',
      text: `Log after encounter/reaction: ${log.slice(0, 3).join(' | ')}`,
    });
    f.done();
  });

  // The party meets two cultists on the path (d6 on the site table gave cultists). Robin talks, Daniel wants to fight.
  const parley = roll(6, 'Robin tries to bluff the cultists (WIL save on the sheet instead if Alex asks)', S);
  await attempt(robin, S, 'robin wil save', async () => {
    const f = new Flow(robin, S, 'Veteran makes a WIL save from the sheet');
    const { page } = robin;
    await f.goto(`${c}/m/${state.characters.robin}`);
    await f.click(page.getByRole('button', { name: 'Save' }).nth(2));
    await expect(page.getByText(/WIL save/).first()).toBeVisible();
    f.done({ narrativeRoll: parley });
  });

  // Emma refreshes in the middle of things (a phone locking and waking).
  await attempt(emma, S, 'emma refreshes', async () => {
    await emma.page.reload();
    await expect(emma.page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  // End of session: party camps a hex from home. Alex ends the session and shares the recap.
  await attempt(alex, S, 'end session', async () => {
    const f = new Flow(alex, S, 'GM ends the session and shares the recap');
    const { page } = alex;
    await f.goto(`${c}/table`);
    await f.click(page.getByRole('button', { name: 'End session 1' }));
    await f.goto(`${c}/sessions`);
    await f.click(page.getByRole('button', { name: 'Share with players' }).first());
    f.done();
    await shot(alex, S, 'sessions');
  });

  await attempt(daniel, S, 'daniel reads recap', async () => {
    const f = new Flow(daniel, S, 'Player reads the session recap');
    await f.goto(`${c}/sessions`);
    await shot(daniel, S, 'recap');
    f.done();
  });

  for (const s of [alex, emma, daniel, robin]) await leave(s);
});
