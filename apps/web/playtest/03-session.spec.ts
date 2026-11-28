import { expect, test, type Page } from '@playwright/test';
import { Flow, attempt, leave, loadState, record, roll, saveState, seat, shot } from './harness';

/**
 * Between sessions and Session 3 — the following Thursday, 20:00. Factions move while the players are away; the
 * mice bargain with the sugar cult in the stove, cross the bee court, and climb to the rafters.
 */
const S = 's3';
const TREASURE_1 = 'Bee-sting dagger';

/** The inventory "add" form, found by its Add dropdown (the "Type" label disappears for conditions). */
const addForm = (page: Page) =>
  page
    .locator('form')
    .filter({ has: page.getByRole('combobox', { name: 'Add' }) })
    .first();

test('Between sessions and Session 3: factions and consequences', async ({ browser }) => {
  const state = loadState();
  const c = `/c/${state.campaignId}`;

  // ---- Between sessions (Tuesday): Emma checks her mouse on the bus; Alex rolls the factions.
  const emma = await seat(browser, 'emma', S);
  await attempt(emma, S, 'emma between sessions', async () => {
    const f = new Flow(emma, S, 'Beginner reviews her mouse and what happened, between sessions (phone)');
    await f.goto(c);
    await shot(emma, S, 'campaign page between sessions');
    await f.goto(`${c}/sessions`);
    await shot(emma, S, 'recaps phone');
    await f.goto(`${c}/m/${state.characters.emma}`);
    f.done();
  });
  await leave(emma);

  const alex = await seat(browser, 'alex', S);
  const factionRolls: string[] = [];
  await attempt(alex, S, 'faction turn', async () => {
    const f = new Flow(alex, S, 'GM rolls progress for every faction between sessions');
    const { page } = alex;
    await f.goto(`${c}/factions`);
    for (const name of ['Queen Ezuriit’s bee court', 'The Sugar Cult', 'Shiga the skunk']) {
      const card = page.getByRole('article', { name });
      const form = card.getByRole('form', { name: 'Roll goal progress' });
      const boxes = form.getByRole('checkbox');
      // Every faction's first resource is relevant to its current goal.
      if (await boxes.count()) await f.check(boxes.first());
      await f.click(form.getByRole('button', { name: 'Roll progress' }));
      const status = (await form.getByRole('status').innerText()).replace(/\s+/g, ' ');
      factionRolls.push(`${name}: ${status}`);
    }
    record('note', { session: S, who: 'alex', text: `Faction turn: ${factionRolls.join(' || ')}` });
    f.done();
    await shot(alex, S, 'factions after the turn');
  });

  await attempt(alex, S, 'what changed', async () => {
    const f = new Flow(alex, S, 'GM answers "what changed since last session?"');
    const { page } = alex;
    await f.goto(`${c}/table`);
    const log = await page.getByRole('list', { name: 'Campaign log' }).innerText();
    f.done({ factionLinesInLog: (log.match(/progress|goal/gi) ?? []).length });
  });

  // ---- Session 3.
  const [daniel, robin, emma2] = await Promise.all(
    (['daniel', 'robin', 'emma'] as const).map((w) => seat(browser, w, S)),
  );
  await attempt(alex, S, 'start session 3', async () => {
    const f = new Flow(alex, S, 'GM starts session 3');
    await f.goto(`${c}/table`);
    await f.click(alex.page.getByRole('button', { name: 'Start session 3' }));
    f.done();
  });

  // Picking up in the hut: Daniel finishes the fight with the two cultists.
  await attempt(daniel, S, 'daniel rolls damage', async () => {
    const f = new Flow(daniel, S, 'D&D player rolls weapon damage from the campaign page');
    const { page } = daniel;
    await f.goto(c);
    await f.fill(page.getByLabel('Dice', { exact: true }), 'd8');
    await f.fill(page.getByLabel('What for'), 'Thorne strikes a cultist');
    await f.click(page.getByRole('button', { name: 'Roll', exact: true }));
    await expect(
      page.getByRole('list', { name: 'Campaign log' }).getByText('Thorne strikes a cultist').first(),
    ).toBeVisible();
    f.done();
  });

  await attempt(alex, S, 'damage the cultist', async () => {
    const f = new Flow(alex, S, 'GM applies damage to a creature from the table');
    const { page } = alex;
    await f.goto(`${c}/table`);
    const card = page
      .locator('li, article, div')
      .filter({ hasText: /^Sugar cultist/ })
      .first();
    await f.fill(page.getByLabel('Damage', { exact: true }).nth(2), '7');
    await f.click(page.getByRole('button', { name: 'Damage', exact: true }).nth(2));
    f.done({ found: await card.count() });
  });

  // Emma's mouse lingered near the pollen last time: the curse lands now.
  await attempt(alex, S, 'curse emma', async () => {
    const f = new Flow(alex, S, 'GM gives Emma a custom condition (the curse)');
    const { page } = alex;
    await f.goto(`${c}/m/${state.characters.emma}`);
    const add = addForm(page);
    await f.select(add.getByRole('combobox', { name: 'Add' }), 'condition');
    await f.select(add.getByRole('combobox', { name: 'Condition' }), 'custom');
    await f.fill(add.getByLabel('Name'), 'Empty dreams');
    await f.click(add.getByRole('button', { name: 'Add', exact: true }));
    await expect(page.getByText('Empty dreams').first()).toBeVisible();
    f.done();
  });

  await attempt(emma2, S, 'emma reads her curse', async () => {
    const f = new Flow(emma2, S, 'Beginner tries to find out what her new condition does (phone)');
    const { page } = emma2;
    await f.goto(`${c}/m/${state.characters.emma}`);
    await f.click(page.getByRole('button', { name: /^Empty dreams/ }).first());
    await shot(emma2, S, 'condition dialog phone');
    const text = await page.getByRole('dialog', { name: 'Empty dreams' }).innerText();
    f.done({ dialogText: text.replace(/\s+/g, ' ').slice(0, 160) });
  });

  // Robin tries to hand the dagger to Daniel.
  await attempt(robin, S, 'robin gives an item', async () => {
    const f = new Flow(robin, S, 'Veteran tries to give an item to another mouse');
    const { page } = robin;
    await f.goto(`${c}/m/${state.characters.robin}`);
    await f.click(page.getByRole('button', { name: new RegExp(`^${TREASURE_1}`) }).first());
    const dialog = page.getByRole('dialog', { name: TREASURE_1 });
    await shot(robin, S, 'item dialog');
    const give = await dialog.getByRole('button', { name: /give/i }).or(dialog.getByLabel(/give/i)).count();
    f.done({ giveControl: give });
    if (!give) throw new Error('No way to give an item to another mouse');
  });

  // Workaround the GM uses at the table: remove from Robin, add to Thorne.
  await attempt(alex, S, 'workaround transfer', async () => {
    const f = new Flow(alex, S, 'GM moves an item between mice by hand (remove + add)');
    const { page } = alex;
    await f.goto(`${c}/m/${state.characters.robin}`);
    await f.click(page.getByRole('button', { name: new RegExp(`^${TREASURE_1}`) }).first());
    page.once('dialog', (d) => void d.accept());
    await f.click(page.getByRole('dialog', { name: TREASURE_1 }).getByRole('button', { name: /Remove/ }));
    await f.goto(`${c}/m/${state.characters.daniel}`);
    const add = addForm(page);
    await f.fill(add.getByLabel('Name'), TREASURE_1);
    await f.click(add.getByRole('button', { name: 'Add', exact: true }));
    f.done();
  });

  // Brother Glace's candy kitchen: Robin parleys. Alex shows Glace and rolls reaction.
  await attempt(alex, S, 'show brother glace', async () => {
    const f = new Flow(alex, S, 'GM shows Brother Glace and rolls a reaction');
    const { page } = alex;
    await f.goto(`${c}/table`);
    await f.click(page.getByRole('link', { name: /Brother Glace/ }).first());
    await f.click(page.getByRole('button', { name: 'Show to the table' }));
    await f.goto(`${c}/table`);
    await f.click(page.getByRole('button', { name: 'Reaction (2d6)' }));
    const log = await page.getByRole('list', { name: 'Campaign log' }).innerText();
    record('note', { session: S, who: 'alex', text: `Reaction: ${log.split('\n').slice(0, 3).join(' / ')}` });
    f.done();
  });

  for (const s of [daniel, robin, emma2]) {
    await attempt(s, S, 'close the card once', async () => {
      const dialog = s.page.getByRole('dialog', { name: 'The GM shows you' });
      if (await dialog.isVisible().catch(() => false))
        await dialog.getByRole('button', { name: 'Close' }).click();
      await s.page.reload();
      await expect(s.page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(dialog).toBeHidden();
    });
  }

  // The bargain: the cult wants cursed honey from the rafters. Alex writes it up and shares it.
  await attempt(alex, S, 'the bargain note', async () => {
    const f = new Flow(alex, S, 'GM records the cult’s request as a shared note');
    const { page } = alex;
    await f.goto(`${c}/notes`);
    await f.click(page.getByRole('button', { name: 'New note' }));
    const form = page.getByRole('form', { name: 'New note' });
    await f.fill(form.getByLabel('Title'), 'Brother Glace’s bargain');
    await f.fill(
      form.getByLabel('Text'),
      'Bring a bucket of cursed honey from the rafters; the cult will tell where the missing seed-gatherer is.',
    );
    await f.check(form.getByLabel(/^Party/));
    await f.click(form.getByRole('button', { name: 'Add note' }));
    f.done();
  });

  // Helping the cult, crossing the bees: faction consequences.
  await attempt(alex, S, 'faction consequences', async () => {
    const f = new Flow(alex, S, 'GM marks the mice helping the cult and interfering with the bees');
    const { page } = alex;
    await f.goto(`${c}/factions`);
    const cult = page.getByRole('article', { name: 'The Sugar Cult' });
    await f.click(cult.getByRole('button', { name: /^The mice helped:/ }).first());
    const bees = page.getByRole('article', { name: 'Queen Ezuriit’s bee court' });
    await f.click(bees.getByRole('button', { name: /^The mice interfered:/ }).first());
    await f.fill(
      bees.getByLabel(/Notes \(signs/),
      'The mice raided the honey staging post. The queen sends a swarm to Thistledown next.',
    );
    await f.click(bees.getByRole('button', { name: 'Save notes' }));
    f.done();
    await shot(alex, S, 'factions after consequences');
  });

  // The rafters: a swarm of cursed bees (d10 smother) on the weakest mouse.
  const smother = roll(10, 'cursed bee swarm smothers Pudding (d10)', S);
  await attempt(alex, S, 'bees hit emma', async () => {
    const f = new Flow(alex, S, 'GM applies swarm damage to Emma’s mouse');
    const { page } = alex;
    await f.goto(`${c}/m/${state.characters.emma}`);
    await f.fill(page.getByLabel('Damage', { exact: true }), String(smother));
    await f.click(page.getByRole('button', { name: 'Take damage' }));
    const save = page.getByRole('alertdialog', { name: 'STR save' });
    if (await save.isVisible().catch(() => false))
      await f.click(save.getByRole('button', { name: 'Roll for me' }));
    await shot(alex, S, 'pudding after swarm');
    f.done({ damage: smother });
  });

  await attempt(emma2, S, 'emma sees the damage', async () => {
    const f = new Flow(emma2, S, 'Beginner sees what happened to her mouse');
    await f.goto(`${c}/m/${state.characters.emma}`);
    await shot(emma2, S, 'pudding after swarm phone');
    const save = emma2.page.getByRole('alertdialog', { name: 'STR save' });
    f.done({ promptShownToPlayer: await save.isVisible().catch(() => false) });
  });

  // Time passes: they rest a Watch in the pantry, then the day turns.
  await attempt(alex, S, 'advance time', async () => {
    const f = new Flow(alex, S, 'GM advances a Watch and checks prompts');
    const { page } = alex;
    await f.goto(`${c}/table`);
    await f.click(page.getByRole('button', { name: '+1 Watch' }));
    await f.click(page.getByRole('button', { name: '+1 Watch' }));
    f.done();
    await shot(alex, S, 'table after time');
  });

  await attempt(alex, S, 'end session 3', async () => {
    const f = new Flow(alex, S, 'GM ends session 3 and shares the recap');
    const { page } = alex;
    await f.goto(`${c}/table`);
    await f.click(page.getByRole('button', { name: 'End session 3' }));
    await f.goto(`${c}/sessions`);
    await f.click(page.getByRole('button', { name: 'Share with players' }).first());
    f.done();
  });

  saveState(state);
  for (const s of [alex, daniel, robin, emma2]) await leave(s);
});
