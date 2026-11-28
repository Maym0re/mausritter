import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';

/**
 * Playtest harness (docs/playtest/README.md): four people in separate browser contexts, measured flows,
 * evidence capture, and soft steps that turn failures into findings instead of stopping the session.
 */

export type Who = 'alex' | 'emma' | 'daniel' | 'robin';
export const PEOPLE: Record<Who, { name: string; email: string; mobile: boolean }> = {
  alex: { name: 'Alex', email: 'alex.gm@example.test', mobile: false },
  emma: { name: 'Emma', email: 'emma.new@example.test', mobile: true },
  daniel: { name: 'Daniel', email: 'daniel.dnd@example.test', mobile: false },
  robin: { name: 'Robin', email: 'robin.osr@example.test', mobile: false },
};
export const PASSWORD = 'honey in the rafters 2026';

const DIR = '.data/playtest';
const STATE = `${DIR}/state.json`;
const SHOTS = '../../docs/playtest/screenshots';
const PRIVATE_SHOTS = `${DIR}/screens`;

export type State = {
  campaignId?: string;
  invite?: string;
  characters: Partial<Record<Who, string>>;
  siteId?: string;
  [key: string]: unknown;
};

export function loadState(): State {
  return existsSync(STATE) ? (JSON.parse(readFileSync(STATE, 'utf8')) as State) : { characters: {} };
}
export function saveState(state: State) {
  writeFileSync(STATE, JSON.stringify(state, null, 2));
}

/** One line per notable event: findings, errors, metrics. Turned into docs/playtest by hand. */
export function record(
  kind: 'metric' | 'finding' | 'error' | 'note' | 'roll',
  data: Record<string, unknown>,
) {
  mkdirSync(DIR, { recursive: true });
  appendFileSync(
    `${DIR}/evidence.jsonl`,
    JSON.stringify({ kind, at: new Date().toISOString(), ...data }) + '\n',
  );
}

export type Seat = { who: Who; context: BrowserContext; page: Page };

/** Opens a person's browser (phone-sized for Emma), restoring their sign-in from an earlier session. */
export async function seat(browser: Browser, who: Who, session: string): Promise<Seat> {
  const auth = `${DIR}/auth-${who}.json`;
  const context = await browser.newContext({
    storageState: existsSync(auth) ? auth : undefined,
    ...(PEOPLE[who].mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { viewport: { width: 1366, height: 860 } }),
  });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error')
      record('error', { session, who, source: 'console', text: m.text().slice(0, 300) });
  });
  page.on('pageerror', (e) =>
    record('error', { session, who, source: 'pageerror', text: String(e).slice(0, 300) }),
  );
  page.on('response', (r) => {
    if (r.status() >= 500)
      record('error', { session, who, source: 'http', status: r.status(), url: r.url() });
    else if (r.status() === 404) record('note', { session, who, source: 'http-404', url: r.url() });
  });
  return { who, context, page };
}

export async function leave(s: Seat) {
  await s.context.storageState({ path: `${DIR}/auth-${s.who}.json` });
  await s.context.close();
}

/** A measured user flow: counts interactions and page transitions, and times it. */
export class Flow {
  interactions = 0;
  transitions = 0;
  private readonly started = Date.now();
  private readonly onNav: () => void;
  constructor(
    readonly s: Seat,
    readonly session: string,
    readonly name: string,
  ) {
    this.onNav = () => void this.transitions++;
    s.page.on('framenavigated', (f) => f === s.page.mainFrame() && this.onNav());
  }
  async click(l: Locator) {
    this.interactions++;
    await l.click();
  }
  async fill(l: Locator, v: string) {
    this.interactions++;
    await l.fill(v);
  }
  async select(l: Locator, v: string | { label: string }) {
    this.interactions++;
    await l.selectOption(v);
  }
  async check(l: Locator) {
    this.interactions++;
    await l.check();
  }
  async goto(path: string) {
    this.interactions++;
    await this.s.page.goto(path);
  }
  done(extra: Record<string, unknown> = {}) {
    record('metric', {
      session: this.session,
      who: this.s.who,
      flow: this.name,
      interactions: this.interactions,
      transitions: this.transitions,
      seconds: Math.round((Date.now() - this.started) / 100) / 10,
      ...extra,
    });
  }
}

/**
 * A soft step: on failure, records a finding with a screenshot and carries on, so one broken workflow doesn't end
 * the whole session. Returns whether the step succeeded.
 */
export async function attempt(
  s: Seat,
  session: string,
  title: string,
  fn: () => Promise<void>,
): Promise<boolean> {
  try {
    await fn();
    return true;
  } catch (e) {
    const file = `${PRIVATE_SHOTS}/${session}-${slug(title)}-fail.png`;
    mkdirSync(PRIVATE_SHOTS, { recursive: true });
    await s.page.screenshot({ path: file }).catch(() => undefined);
    record('finding', {
      session,
      who: s.who,
      title,
      error: String(e).split('\n').slice(0, 4).join(' | '),
      screenshot: file,
    });
    return false;
  }
}

/** A screenshot for the report (`share`) or for private evidence that may show the adventure's art (`private`). */
export async function shot(s: Seat, session: string, name: string, where: 'share' | 'private' = 'share') {
  const dir = where === 'share' ? SHOTS : PRIVATE_SHOTS;
  mkdirSync(dir, { recursive: true });
  await s.page.screenshot({ path: `${dir}/${session}-${s.who}-${slug(name)}.png` });
}

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

/** A real d6 (or dN) roll for narrative decisions, recorded so outcomes can't be quietly chosen. */
export function roll(sides: number, why: string, session: string): number {
  const value = 1 + Math.floor(Math.random() * sides);
  record('roll', { session, sides, value, why });
  return value;
}

export async function register(s: Seat, inviteOrPath = '/register') {
  const { page } = s;
  await page.goto(inviteOrPath);
  if (page.url().includes('/login')) await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Display name').fill(PEOPLE[s.who].name);
  await page.getByLabel('Email').fill(PEOPLE[s.who].email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).not.toHaveURL(/\/register/);
}

/** A player closes the GM's card pop-up if it is showing (PT-002: it now pops up once per card). */
export async function closeCard(f: Flow) {
  const dialog = f.s.page.getByRole('dialog', { name: 'The GM shows you' });
  if (await dialog.isVisible().catch(() => false))
    await f.click(dialog.getByRole('button', { name: 'Close' }));
}

export type Adventure = {
  areas: string[];
  encounters: string[];
  creatures: Array<{
    kind: string;
    hp: number;
    str: number;
    dex: number;
    wil: number;
    armour: number;
    attacks: string;
  }>;
  curses: string[];
  treasure: string[];
};

/**
 * The adventure's content (area notes, tables, stat lines). The playtest used a published module the owner
 * supplied; its paraphrased content lives in a private, git-ignored fixture (`.data/playtest-fixtures/adventure.json`)
 * and is never committed. Without it, this neutral sample is used, so the harness still runs end to end. The sample
 * keeps the few names later phases select by.
 */
export function adventure(): Adventure {
  const file = '.data/playtest-fixtures/adventure.json';
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as Adventure;
  return {
    areas: [
      'Garden gate — start here.',
      'Tall-stalk patch.',
      'The great stalk — a hard climb.',
      'The flower head — something glitters.',
      'A hollow log — something sleeps here.',
      'The hut — dark and humming.',
      'The cold stove — voices inside.',
      'The rafters — buckets and rope.',
      'The nest — the heart of the place.',
    ],
    encounters: ['A scout', 'A patrol', 'A messenger', 'Porters', 'A captive', 'The big beast'],
    creatures: [
      { kind: 'Cursed bee', hp: 3, str: 8, dex: 12, wil: 6, armour: 0, attacks: 'Sting d6' },
      { kind: 'Queen Ezuriit', hp: 10, str: 12, dex: 12, wil: 12, armour: 1, attacks: 'Sting d8' },
      { kind: 'Sugar cultist', hp: 4, str: 10, dex: 10, wil: 10, armour: 0, attacks: 'Staff d6' },
      { kind: 'Brother Glace', hp: 6, str: 10, dex: 10, wil: 12, armour: 0, attacks: 'Ladle d6' },
      { kind: 'Shiga the skunk', hp: 8, str: 12, dex: 8, wil: 8, armour: 1, attacks: 'Bite d8' },
    ],
    curses: ['Empty dreams', 'Dim eyes', 'Hollow belly', 'Brittle bones', 'Thin skin', 'Haunted pack'],
    treasure: [
      'A spell',
      'A bag of seeds',
      'Dried sunflower petal',
      'A sugar idol',
      'Bee-sting dagger',
      'A wrapped candy',
    ],
  };
}
