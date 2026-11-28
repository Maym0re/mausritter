import { expect, test } from '@playwright/test';
import {
  Flow,
  adventure,
  attempt,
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
 * Phase 0 — Monday 20:00. Alex (experienced GM) prepares "Honey in the Rafters" (Losing Games; the Russian
 * edition supplied by the owner) as a site inside a small sandbox, using only the app's UI. Adventure details are
 * typed in as a GM would, from the PDF, into this local test campaign only.
 */
const S = 'prep';

test('Alex prepares the campaign', async ({ browser }) => {
  const state = loadState();
  const alex = await seat(browser, 'alex', S);
  const { page } = alex;

  await attempt(alex, S, 'sign up', async () => {
    const f = new Flow(alex, S, 'GM signs up');
    await register(alex);
    await expect(page).toHaveURL(/\/campaigns$/);
    f.done();
  });

  await attempt(alex, S, 'create campaign', async () => {
    const f = new Flow(alex, S, 'GM creates a campaign');
    await f.click(page.getByRole('button', { name: 'New campaign' }));
    await f.fill(page.getByLabel('Name'), 'The Blackened Bloom');
    await f.click(page.getByRole('button', { name: 'Create campaign' }));
    await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/);
    state.campaignId = page.url().split('/c/')[1]!;
    saveState(state);
    f.done();
    await shot(alex, S, 'new campaign');
  });
  const c = `/c/${state.campaignId}`;

  await attempt(alex, S, 'campaign settings', async () => {
    const f = new Flow(alex, S, 'GM writes the campaign description and season');
    const desc = page.getByLabel(/Description/);
    await f.fill(
      desc,
      'Summer in the hedgerow country. A cursed black sunflower blooms in the garden of an abandoned human hut.',
    );
    const season = page.getByLabel(/Season/);
    if (await season.count()) await f.select(season, { label: 'Summer' });
    await f.click(page.getByRole('button', { name: /^Save/ }).first());
    f.done();
  });

  await attempt(alex, S, 'generate map', async () => {
    const f = new Flow(alex, S, 'GM generates the regional map');
    await f.goto(`${c}/map`);
    await f.fill(page.getByLabel('Seed (optional)'), 'blackened-bloom');
    await f.click(page.getByRole('button', { name: 'Generate 5×5' }));
    await expect(page.getByText('1/25 revealed')).toBeVisible();
    f.done();
    await shot(alex, S, 'generated map');
  });

  // The starting settlement is the friendly one in the centre (HEX-4). Alex renames it and writes notes.
  await attempt(alex, S, 'name the home settlement', async () => {
    const f = new Flow(alex, S, 'GM renames the starting settlement and adds notes');
    await f.goto(`${c}/map?hex=0,0`);
    const panel = page.getByRole('complementary', { name: 'Hex details' });
    await f.fill(panel.getByLabel('Settlement name'), 'Thistledown');
    await f.fill(
      panel.getByLabel(/Notes \(players see/),
      'A cluster of burrows under an old hawthorn. Sister Bramblewick keeps the bakery; the reeve worries about missing seed-gatherers.',
    );
    await f.fill(
      panel.getByLabel('GM notes').last(),
      'The missing farmer (hook 1) went to the garden two weeks ago.',
    );
    await f.click(panel.getByRole('button', { name: 'Save settlement' }));
    f.done();
    await shot(alex, S, 'settlement');
  });

  // Find a hex two steps away for the garden; name it and write GM notes there.
  await attempt(alex, S, 'name the garden hex', async () => {
    const f = new Flow(alex, S, 'GM names the hex of the adventure site');
    await f.goto(`${c}/map?hex=2,-1`);
    const panel = page.getByRole('complementary', { name: 'Hex details' });
    await f.fill(panel.getByLabel('Name', { exact: true }), 'The Overgrown Garden');
    await f.fill(
      panel.getByLabel('GM notes (never shown to players)'),
      'Abandoned human hut and the cursed black sunflower (Honey in the Rafters). Bees patrol the air above.',
    );
    await f.click(panel.getByRole('button', { name: 'Save hex' }));
    f.done();
  });

  await attempt(alex, S, 'create the adventure site', async () => {
    const f = new Flow(alex, S, 'GM creates the adventure site on the garden hex');
    const panel = page.getByRole('complementary', { name: 'Hex details' });
    await f.click(panel.getByRole('link', { name: 'New site here' }));
    const form = page.getByRole('form', { name: 'Generate a site' });
    await f.fill(form.getByLabel('Name'), 'The Cursed Sunflower');
    await f.fill(form.getByLabel('Rooms'), '9');
    await f.click(form.getByRole('button', { name: 'Generate site' }));
    await expect(page.getByRole('heading', { name: 'The Cursed Sunflower' })).toBeVisible();
    state.siteId = page.url().split('/sites/')[1]!;
    saveState(state);
    f.done();
    await shot(alex, S, 'generated site');
  });

  // The adventure is written; Alex rewrites the generated rooms into the module's areas via room notes.
  const areas = adventure().areas;
  await attempt(alex, S, 'write the rooms', async () => {
    const f = new Flow(alex, S, 'GM rewrites 9 generated rooms into the adventure areas');
    for (let i = 0; i < areas.length; i++) {
      const room = page.getByRole('article', { name: `Room ${i + 1}` });
      const notes = room.getByRole('textbox').first();
      await f.fill(notes, areas[i]!);
      await f.click(room.getByRole('button', { name: 'Save notes' }));
      // PT-001: saving remounts every room, so typing ahead into the next room would be lost. Wait it out.
      await expect(room.getByRole('button', { name: 'Save notes' })).toHaveCount(0);
    }
    f.done({ rooms: areas.length });
    await shot(alex, S, 'site rooms');
  });

  await attempt(alex, S, 'site encounter table', async () => {
    const f = new Flow(alex, S, 'GM writes the site encounter table');
    const table = page.getByRole('form', { name: 'Encounter table' });
    const entries = adventure().encounters;
    for (let i = 0; i < 6; i++) await f.fill(table.getByLabel(`Encounter ${i + 1}`), entries[i]!);
    await f.click(table.getByRole('button', { name: 'Save table' }));
    f.done();
  });

  await attempt(alex, S, 'location map with fog', async () => {
    const f = new Flow(alex, S, 'GM uploads the site map, covers it with fog and pins the start');
    f.interactions++;
    await page
      .getByLabel('Upload a location map image')
      .setInputFiles('.data/playtest-fixtures/honey-map.jpg');
    await f.click(page.getByRole('link', { name: 'Open the location map' }));
    await f.click(page.getByRole('button', { name: 'Cover the map with fog' }));
    await expect(page.getByRole('radio', { name: 'Clear fog' })).toBeVisible();
    await f.click(page.getByRole('button', { name: 'Place room 1 on the map' }));
    const map = page.getByRole('group', { name: /^Map of/ });
    const box = (await map.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.47, box.y + box.height * 0.9);
    f.interactions++;
    f.done();
    await shot(alex, S, 'location map fogged', 'private');
  });

  // Creatures from the adventure, as quick creature sheets on the table screen.
  const creatures = adventure().creatures;
  await attempt(alex, S, 'custom creatures', async () => {
    const f = new Flow(alex, S, 'GM makes up 5 creature sheets');
    await f.goto(`${c}/table`);
    for (const cr of creatures) {
      const form = page.getByRole('form', { name: 'Custom creature' });
      if (!(await form.isVisible())) await f.click(page.getByText('Make up a creature'));
      await f.fill(form.getByLabel('Kind'), cr.kind);
      for (const [label, value] of [
        ['HP', cr.hp],
        ['STR', cr.str],
        ['DEX', cr.dex],
        ['WIL', cr.wil],
        ['Armour', cr.armour],
      ] as const)
        await f.fill(form.getByLabel(label, { exact: true }), String(value));
      await f.fill(form.getByLabel('Attacks'), cr.attacks);
      await f.click(form.getByRole('button', { name: 'Add' }));
      await expect(page.getByText(cr.kind).first()).toBeVisible();
    }
    f.done({ creatures: creatures.length });
    await shot(alex, S, 'creatures');
  });

  // Factions: the three powers of the module, plus the home settlement's rival from the SRD examples.
  const factions = [
    {
      name: 'Queen Ezuriit’s bee court',
      resources: ['Cursed hive in the rafters', 'Swarm of cursed bees'],
      goals: [
        ['Spread the black pollen to the sunflower patch', 3],
        ['Claim the whole hut', 4],
      ],
    },
    {
      name: 'The Sugar Cult',
      resources: ['Sugar temple in the stove', 'Brother Glace’s candy'],
      goals: [
        ['Gather a cauldron of cursed honey', 3],
        ['Perfect the special candy before Sweet-Tooth comes', 4],
      ],
    },
    {
      name: 'Shiga the skunk',
      resources: ['Warband-scale skunk'],
      goals: [['Eat the sunflower seeds in peace', 2]],
    },
  ] as const;
  await attempt(alex, S, 'factions', async () => {
    const f = new Flow(alex, S, 'GM creates 3 factions with resources and goals');
    await f.goto(`${c}/factions`);
    for (const fac of factions) {
      const form = page.getByRole('form', { name: 'New faction' });
      await f.select(form.getByLabel('Start from'), { label: 'Blank faction' });
      await f.fill(form.getByLabel('Faction name'), fac.name);
      await f.click(form.getByRole('button', { name: 'Add faction' }));
      const card = page.getByRole('article', { name: fac.name });
      await expect(card).toBeVisible();
      for (const r of fac.resources) {
        await f.fill(card.getByLabel('New resource'), r);
        await f.click(card.getByRole('button', { name: 'Add', exact: true }));
      }
      for (const [goal, marks] of fac.goals) {
        const add = card.getByRole('form', { name: 'Add a goal' });
        await f.fill(add.getByLabel('New goal'), goal);
        await f.select(add.getByLabel('Progress marks'), String(marks));
        await f.click(add.getByRole('button', { name: 'Add goal' }));
        await expect(card.getByText(goal).first()).toBeVisible();
      }
    }
    f.done({ factions: factions.length });
    await shot(alex, S, 'factions');
  });

  await attempt(alex, S, 'curse table', async () => {
    const f = new Flow(alex, S, 'GM writes the curse table');
    await f.goto(`${c}/tables`);
    const form = page.getByRole('form', { name: 'New table' });
    await f.fill(form.getByLabel('New table'), 'Curses of the black sunflower');
    await f.click(form.getByRole('button', { name: 'Create table' }));
    const table = page.getByRole('article', { name: 'Curses of the black sunflower' });
    const curses = adventure().curses;
    for (let i = 0; i < 6; i++)
      await f.fill(table.getByLabel(`Curses of the black sunflower entry ${i + 1}`), curses[i]!);
    await f.click(table.getByRole('button', { name: 'Save' }));
    f.done();
  });

  await attempt(alex, S, 'rumours and secret notes', async () => {
    const f = new Flow(alex, S, 'GM writes a rumour handout (hidden) and a secret note');
    await f.goto(`${c}/notes`);
    for (const [title, text] of [
      [
        'Rumours at the bakery',
        'A seed-gatherer never came back from the old human garden. Cultists in sugar-crusted robes were seen on the east path. Someone swears the bees there have gone black.',
      ],
      [
        'Curses (GM reference)',
        'Roll on the curse table when a mouse spends a Turn near the pollen, eats the seeds or takes a critical hit from a cursed bee.',
      ],
    ] as const) {
      await f.click(page.getByRole('button', { name: 'New note' }));
      const form = page.getByRole('form', { name: 'New note' });
      await f.fill(form.getByLabel('Title'), title);
      await f.fill(form.getByLabel('Text'), text);
      await f.click(form.getByRole('button', { name: 'Add note' }));
      await expect(page.getByRole('article', { name: title })).toBeVisible();
    }
    f.done();
  });

  const hook = roll(6, 'adventure hook (d6 on the module table)', S);
  record('note', { session: S, text: `Hook rolled: ${hook}` });

  await attempt(alex, S, 'invite link', async () => {
    const f = new Flow(alex, S, 'GM makes an invite link');
    await f.goto(c);
    await f.click(page.getByRole('button', { name: 'New invite link' }));
    state.invite = await page.getByLabel('Invite link').first().inputValue();
    saveState(state);
    f.done();
  });

  await shot(alex, S, 'campaign page');
  await leave(alex);
});
