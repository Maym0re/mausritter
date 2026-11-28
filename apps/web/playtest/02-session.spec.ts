import { expect, test } from '@playwright/test';
import { Flow, adventure, attempt, leave, loadState, record, roll, saveState, seat, shot } from './harness';

/**
 * Session 2 — Saturday 15:00. The party reaches the overgrown garden. Alex shares the site's location map under
 * fog; the mice slip into the hut, fight sugar cultists, Emma's mouse gets too close to the pollen, and they loot
 * the pantry. Ends mid-site.
 */
const S = 's2';

test('Session 2: the garden and the hut', async ({ browser }) => {
  const state = loadState();
  const c = `/c/${state.campaignId}`;
  const [alex, emma, daniel, robin] = await Promise.all(
    (['alex', 'emma', 'daniel', 'robin'] as const).map((w) => seat(browser, w, S)),
  );

  // Everyone comes back: is it obvious what happened last time and where we are?
  await attempt(daniel, S, 'resume: last time', async () => {
    const f = new Flow(daniel, S, 'Player resumes: reads last session and finds the party');
    await f.goto(`${c}/sessions`);
    const recap = await daniel.page.getByRole('main').innerText();
    await f.goto(`${c}/map`);
    f.done({ recapMentionsTravel: /travels/i.test(recap) });
  });

  await attempt(alex, S, 'start session 2', async () => {
    const f = new Flow(alex, S, 'GM starts session 2');
    await f.goto(`${c}/table`);
    await f.click(alex.page.getByRole('button', { name: 'Start session 2' }));
    f.done();
  });

  // Poor weather from last time: each mouse makes a STR save (the log said so); Emma's phone, Daniel's desktop.
  for (const s of [emma, daniel]) {
    await attempt(s, S, 'poor weather str save', async () => {
      const f = new Flow(s, S, 'Player makes the poor-weather STR save');
      await f.goto(`${c}/m/${state.characters[s.who]}`);
      await f.click(s.page.getByRole('button', { name: 'Save' }).first());
      await expect(s.page.getByText(/STR save/).first()).toBeVisible();
      f.done();
    });
  }

  await attempt(alex, S, 'travel to the garden', async () => {
    const f = new Flow(alex, S, 'GM moves the party onto the garden hex');
    await f.goto(`${c}/map?hex=2,-1`);
    await f.click(alex.page.getByRole('button', { name: /^Travel here/ }));
    await expect(alex.page.getByRole('status').filter({ hasText: 'Travelled' })).toBeVisible();
    f.done();
  });

  // Regional map → hex → site → location map: how many steps for the GM?
  await attempt(alex, S, 'open the place', async () => {
    const f = new Flow(alex, S, 'GM goes from the hex to the site location map');
    const panel = alex.page.getByRole('complementary', { name: 'Hex details' });
    await f.click(panel.getByRole('link', { name: 'The Cursed Sunflower' }));
    await f.click(alex.page.getByRole('link', { name: 'Open the location map' }));
    await expect(alex.page.getByRole('group', { name: /^Map of/ })).toBeVisible();
    f.done();
  });

  await attempt(alex, S, 'reveal the garden and share', async () => {
    const f = new Flow(alex, S, 'GM reveals the starting area and shares the map');
    const { page } = alex;
    await f.check(page.getByRole('checkbox', { name: 'Room 1 revealed to players' }));
    await expect(page.getByRole('status').filter({ hasText: 'Saving the fog' })).toHaveCount(0, {
      timeout: 20_000,
    });
    await f.check(page.getByRole('checkbox', { name: 'Players can open this map' }));
    f.done();
    await shot(alex, S, 'gm location map', 'private');
  });

  await attempt(emma, S, 'emma finds the place', async () => {
    const f = new Flow(emma, S, 'Beginner finds the location map (phone)');
    await f.goto(c);
    await f.click(emma.page.getByRole('link', { name: 'Places' }));
    await f.click(emma.page.getByRole('link', { name: 'The Cursed Sunflower' }));
    await expect(emma.page.getByRole('img', { name: 'Room 1', exact: true })).toBeVisible();
    f.done();
    await shot(emma, S, 'player location map', 'private');
  });

  // Players put their mice on the map; Robin pings the hut door.
  for (const s of [emma, daniel, robin]) {
    await attempt(s, S, 'token on the place', async () => {
      const f = new Flow(s, S, 'Player puts their mouse on the location map');
      if (s.who !== 'emma') {
        await f.goto(`${c}/places`);
        await f.click(s.page.getByRole('link', { name: 'The Cursed Sunflower' }));
      }
      await f.click(s.page.getByRole('button', { name: /^Put .* on the map$/ }));
      await expect(s.page.getByRole('button', { name: /^Take .* off the map$/ })).toBeVisible();
      f.done();
    });
  }

  await attempt(robin, S, 'robin pings the hut', async () => {
    const f = new Flow(robin, S, 'Veteran pings the hut door');
    const { page } = robin;
    await f.click(page.getByRole('radio', { name: 'Ping' }));
    const box = (await page.getByRole('group', { name: /^Map of/ }).boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.72, box.y + box.height * 0.82);
    f.interactions++;
    await expect(alex.page.getByText('Robin pinged the map')).toBeAttached();
    f.done();
  });

  // Into the hut: Alex pins and reveals it (revealing clears the fog around it).
  await attempt(alex, S, 'reveal the hut', async () => {
    const f = new Flow(alex, S, 'GM pins and reveals the hut');
    const { page } = alex;
    await f.click(page.getByRole('button', { name: 'Place room 6 on the map' }));
    const box = (await page.getByRole('group', { name: /^Map of/ }).boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.82, box.y + box.height * 0.85);
    f.interactions++;
    await f.check(page.getByRole('checkbox', { name: 'Room 6 revealed to players' }));
    await expect(page.getByRole('status').filter({ hasText: 'Saving the fog' })).toHaveCount(0, {
      timeout: 20_000,
    });
    f.done();
  });

  // Robin lights a torch (marks usage) as they enter the dark hut.
  await attempt(robin, S, 'torch usage', async () => {
    const f = new Flow(robin, S, 'Veteran marks torch usage');
    const { page } = robin;
    await f.goto(`${c}/m/${state.characters.robin}`);
    await f.click(page.getByRole('button', { name: /^Torches/ }).first());
    await f.click(page.getByRole('dialog', { name: 'Torches' }).getByRole('button', { name: 'Mark usage' }));
    await expect(page.getByLabel(/Usage 1 of/).first()).toBeVisible();
    f.done();
  });

  // d6 cultists patrol the hut. Roll how many; Alex shows the creature to the table.
  const cultists = roll(6, 'number of cultists patrolling the hut (d6)', S);
  await attempt(alex, S, 'show cultist card', async () => {
    const f = new Flow(alex, S, 'GM shows the sugar cultist to the table');
    const { page } = alex;
    await f.goto(`${c}/table`);
    await f.click(page.getByRole('link', { name: /Sugar cultist/ }).first());
    await f.click(page.getByRole('button', { name: 'Show to the table' }));
    f.done({ cultists });
  });

  await attempt(daniel, S, 'daniel sees the card', async () => {
    await expect(daniel.page.getByRole('dialog', { name: 'The GM shows you' })).toBeVisible();
    await shot(daniel, S, 'card dialog');
    await daniel.page.getByRole('button', { name: 'Close' }).click();
  });

  // Combat: Daniel attacks with his weapon. Mausritter: attacks hit; roll damage. Does the app tell him?
  await attempt(daniel, S, 'daniel rolls damage', async () => {
    const f = new Flow(daniel, S, 'D&D player rolls weapon damage from the campaign page');
    const { page } = daniel;
    await f.goto(c);
    await f.fill(page.getByLabel('Dice', { exact: true }), 'd8');
    await f.fill(page.getByLabel('What for'), 'Thorne strikes a cultist');
    await f.click(page.getByRole('button', { name: 'Roll', exact: true }));
    const line = page
      .getByRole('list', { name: 'Campaign log' })
      .getByText('Thorne strikes a cultist')
      .first();
    await expect(line).toBeVisible();
    f.done();
  });

  // A cultist hits Thorne with a caramel staff (d8). Alex applies the damage on Thorne's sheet.
  const hit = roll(8, 'cultist caramel staff damage to Thorne (d8)', S);
  await attempt(alex, S, 'damage thorne', async () => {
    const f = new Flow(alex, S, 'GM applies damage to a player mouse');
    const { page } = alex;
    await f.goto(`${c}/m/${state.characters.daniel}`);
    await f.fill(page.getByLabel('Damage', { exact: true }), String(hit));
    await f.click(page.getByRole('button', { name: 'Take damage' }));
    const save = page.getByRole('alertdialog', { name: 'STR save' });
    if (await save.isVisible().catch(() => false)) {
      await f.click(save.getByRole('button', { name: 'Roll for me' }));
    }
    f.done({ damage: hit });
    await shot(alex, S, 'thorne after hit');
  });

  // Emma wanders to the sunflower patch and spends a Turn near the pollen: a curse.
  await attempt(alex, S, 'curse emma', async () => {
    const f = new Flow(alex, S, 'GM rolls a curse and gives Emma a custom condition');
    const { page } = alex;
    await f.goto(`${c}/tables`);
    const table = page.getByRole('article', { name: 'Curses of the black sunflower' });
    await f.click(table.getByRole('button', { name: 'Roll hidden' }));
    const result = (await table.getByRole('status').innerText()).replace(/\s+/g, ' ');
    record('note', { session: S, who: 'alex', text: `Curse rolled: ${result}` });
    const curse = result.match(/\d: ([^(]+)/)?.[1]?.trim() ?? 'Clouded gaze';
    await f.goto(`${c}/m/${state.characters.emma}`);
    const add = page.locator('form').filter({ hasText: 'Type' }).first();
    await f.select(add.getByLabel('Add'), 'condition');
    await f.select(add.getByLabel('Condition'), 'custom');
    await f.fill(add.getByLabel('Name'), curse);
    await f.click(add.getByRole('button', { name: 'Add' }));
    await expect(page.getByText(curse).first()).toBeVisible();
    state.emmaCurse = curse;
    saveState(state);
    f.done();
  });

  await attempt(emma, S, 'emma reads her curse', async () => {
    const f = new Flow(emma, S, 'Beginner tries to find out what her new condition does');
    const { page } = emma;
    await f.goto(`${c}/m/${state.characters.emma}`);
    await f.click(page.getByRole('button', { name: new RegExp(`^${state.emmaCurse as string}`) }).first());
    await shot(emma, S, 'condition dialog phone');
    f.done();
  });

  // The pantry: two treasures (d6 on the module table each).
  const t1 = roll(6, 'pantry treasure 1 (module table)', S);
  const t2 = roll(6, 'pantry treasure 2 (module table)', S);
  const TREASURE = adventure().treasure;
  await attempt(alex, S, 'give treasure', async () => {
    const f = new Flow(alex, S, 'GM adds two treasures to Robin’s sheet');
    const { page } = alex;
    await f.goto(`${c}/m/${state.characters.robin}`);
    for (const t of [t1, t2]) {
      const add = page.locator('form').filter({ hasText: 'Type' }).first();
      await f.fill(add.getByLabel('Name'), TREASURE[t - 1]!);
      await f.click(add.getByRole('button', { name: 'Add' }));
      await expect(page.getByText(TREASURE[t - 1]!).first()).toBeVisible();
    }
    f.done({ treasures: [TREASURE[t1 - 1], TREASURE[t2 - 1]] });
  });

  // Robin wants to hand the first treasure to Daniel. Is there a way to give an item?
  await attempt(robin, S, 'robin gives an item', async () => {
    const f = new Flow(robin, S, 'Veteran tries to give an item to another mouse');
    const { page } = robin;
    await f.goto(`${c}/m/${state.characters.robin}`);
    await f.click(page.getByRole('button', { name: new RegExp(`^${TREASURE[t1 - 1]!}`) }).first());
    const dialog = page.getByRole('dialog', { name: TREASURE[t1 - 1]! });
    const give = dialog.getByRole('button', { name: /give/i }).or(dialog.getByLabel(/give/i));
    const can = await give.count();
    record('note', { session: S, who: 'robin', text: `Give-item control in the item dialog: ${can}` });
    await shot(robin, S, 'item dialog');
    f.done({ giveControl: can });
    if (!can) throw new Error('No way to give an item to another mouse');
  });

  // Thorne is hurt: a short rest in the pantry.
  await attempt(daniel, S, 'short rest', async () => {
    const f = new Flow(daniel, S, 'Player takes a short rest');
    const { page } = daniel;
    await f.goto(`${c}/m/${state.characters.daniel}`);
    await f.click(page.getByRole('button', { name: 'Short rest' }));
    f.done();
  });

  await attempt(alex, S, 'end session 2', async () => {
    const f = new Flow(alex, S, 'GM ends session 2 and shares the recap');
    const { page } = alex;
    await f.goto(`${c}/table`);
    await f.click(page.getByRole('button', { name: 'End session 2' }));
    await f.goto(`${c}/sessions`);
    await f.click(page.getByRole('button', { name: 'Share with players' }).first());
    f.done();
  });

  for (const s of [alex, emma, daniel, robin]) await leave(s);
});
