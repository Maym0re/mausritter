# Burrow — a table companion for Mausritter

Character sheets with slot inventory, a GM table, shared dice and hexcrawl maps for the Mausritter tabletop RPG.

> **Status:** rebuild in progress on the `rebuild` branch. The previous app stays on `main` until this one reaches the MVP.
> Plan, audit and decisions: [`docs/rebuild/`](docs/rebuild/README.md) · ADRs: [`docs/adr/`](docs/adr/README.md) · Working agreement: [`CLAUDE.md`](CLAUDE.md)

## What works today (M1, mouse slice, GM table, hexcrawl)

- Accounts (email + password, Better Auth, database sessions)
- Campaigns: create, rename, season, delete; GM/player roles
- Invites: hashed, expiring, revocable links with optional use limits; join flow; remove member / leave; last-GM protection
- Live updates (server-sent events) with polling fallback
- Magic: spell tablets on the sheet with their SRD effect and recharge text; cast from a paw at a chosen power (server dice or your physical dice), charges marked on 4–6, miscast WIL damage with a WIL save prompt and Drained, recharge, and spells added by choice or rolled as loot (2d8)
- Hirelings: recruit by paying 20p or a WIL save, with SRD availability dice and stats; each hireling gets its own 6-slot sheet linked to its employer, with wages, a share of treasure (XP above the daily wage) and a morale check; party lists group hirelings under their mouse
- Look and feel: light and dark themes (system default, remembered), the original illustrated landing scene with parallax, a character sheet laid out like the printed one, portraits, ribbon labels on the map, and a shared screen for a TV at the table ([docs/design](docs/design/README.md))
- Languages: English and Russian (the whole interface, the campaign log and session recaps; SRD game text is still English); Russian game terms match the official Russian edition
- Demo: “Try the demo” on the home page signs a visitor in to a throwaway account as the GM of a ready-made campaign (map, a mouse, factions, a table, a handout), deleted after 24 hours
- Pip purse: a ledger of every pip a mouse earns, spends, gives or banks; spending for the community earns XP (1 per 10 pips); settlement banks charge the 1% retrieval fee
- Encounter cards: the GM shows the table a creature, a bestiary entry, a handout, a site room or their own card, with a line of their own. It pops up on players' screens and appears large on the shared screen
- Places: a location map for any adventure site (an uploaded picture). The GM pins its rooms and reveals them as the mice find them, and can cover the picture with fog and clear it as they explore (players only ever get the fogged copy). Everyone can ping a place; players move their own mice on it, and the shared screen can show it instead of the hex map
- Tabletop: ping the map to show everyone a place, and mouse tokens that ride with the party token until a player or the GM drags them off to split the party. The party walks from hex to hex when it travels, and newly revealed hexes fade in
- Presence: the page header shows who else is online in the campaign and where (table, map, a sheet…); commands retried after a dropped connection run only once
- Factions (GM): the hexcrawl's major powers with resources and goals, started from the SRD examples or written from scratch; the between-session progress roll, the mice's help or interference, and a prompt for a new resource when a goal completes
- Sessions: numbered sessions started and ended by the GM, with a recap draft written from the public log, edited and shared with players
- Bestiary and creature sheets: the SRD creatures in the rules reference; GM-only creature sheets with natural armour, their own critical damage, rolled variants, quick damage and hidden morale on the table screen
- Map files: export and import the whole hexcrawl as a versioned JSON file (GM), and a PNG of the map for anyone
- Overland travel: the party on the map, one hex per Watch (two through difficult terrain), route planning, foraging, poor-weather STR saves; travel advances the clock and reveals hexes
- Generators (GM): non-player mice, adventure seeds, reactions, morale, treasure hoards, magic swords, spells, taverns and settlements from the SRD; logged hidden unless shared; save any result as a GM note
- Roll tables: the GM's own d4–d20 tables (encounters, rumours, anything), with the SRD's encounter-table hints, rolled on the server into the log publicly or hidden, one click away on the table screen
- Adventure sites (GM prep): seeded generation from the SRD toolbox (theme, stocked rooms with details, treasure hoards with magic swords and curses), per-part rerolls, room notes, a d6 encounter table rolled as a hidden GM roll, linked to hexes on the map
- Map annotations: GM markers (seven icons, labels) and uploaded images, each GM-only or shown; players only get shown annotations on revealed hexes; images checked by their bytes, stored in Postgres behind a storage port (ADR 0012), with quotas
- Notes and handouts: party, chosen members, GM-only or private notes, enforced on the server; GMs draft handouts and share them with one click; notes can link to revealed hexes and settlements, and the map shows the notes for each hex
- Rules reference at `/rules` (public): the SRD's play, inventory, magic, character, hireling, price and GM sections transcribed mechanically, with search, a poor-weather marker on the weather table, and a conditions page that cites every SRD passage about each Condition
- Hardening: per-IP auth rate limits stored in Postgres, `/api/health`, error boundaries, sign-in redirect on an expired session, Playwright journeys in CI
- Mice: SRD character creation wizard (3d6 keep two, swap, HP × pips background, weak-mouse bonus, weapon of choice, details with rerolls)
- Character sheet: scores (current/max), damage with armour and the STR-save prompt (app roll or physical dice), short/long/full rests, XP and level-up hint
- Inventory: drag-and-drop slots (paws, body, pack, grit), two-slot items, conditions as cards, usage dots, a "Move to…" menu limited to legal placements, encumbrance and pip-purse slots
- Party list on the campaign page; everyone sees every sheet, only owners and GMs edit; GM notes are GM-only
- GM table: Turn/Watch/day clock with SRD reminders (encounter checks, torch usage with one-tap marking, Morning/Evening wilderness checks, new day), daily weather by season, quick rolls (reaction, luck X-in-6, encounter check), party dashboard with quick damage
- Shared dice & log: every roll (free dice, saves, luck, reaction, encounter, weather) is rolled on the server and appears live in the campaign log; GMs can roll hidden
- Hexcrawl map: seeded "Generate 5×5" from the SRD hex and settlement tables, pan/zoom canvas with terrain tiles, add hexes on the frontier, reveal brush, inspector with per-field rerolls, settlements (roll, reroll, rename, notes), party notes and GM notes
- Fog of war on the server: players only ever receive revealed hexes and their settlements, never GM notes; reveals appear live; a hex list view is the accessible alternative to the canvas
- `packages/rules`: dice and saves with injected RNG, SRD 2.3 tables with completeness tests, inventory model (slots, size-2 items, conditions, grit, encumbrance, pip purse), level progression

## Structure

```
apps/web            Next.js app (host only: pages + /rpc, /api/auth, /api/realtime)
packages/rules      pure game rules and SRD data (no I/O)
packages/contracts  Zod schemas and the oRPC API contract
packages/server     Drizzle schema + migrations, auth, policy, services, projections
docs/               rebuild plan, ADRs, glossary, rules specs
```

## Local development

Requirements: Node 22+ and pnpm 10. No database install needed: local dev uses PGlite (Postgres compiled to WebAssembly) stored in `apps/web/.data/`.

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
pnpm dev                                      # http://localhost:3000
pnpm test && pnpm test:integration
pnpm test:e2e   # builds, then runs the Playwright journeys in your installed Google Chrome
```

## Deployment (Vercel + Neon)

The step-by-step guide, including the cut-over from the old app, is [docs/launch.md](docs/launch.md). In short:

1. Vercel project: root directory `apps/web` (framework Next.js, install command `pnpm install`).
2. Environment: `DATABASE_URL` (Neon), `BETTER_AUTH_SECRET`, `APP_URL`; `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for live updates across instances (ADR 0015); optionally `S3_*` for images in R2 (ADR 0016).
3. Apply migrations before promoting: `DATABASE_URL=<neon url> pnpm db:migrate` (try a Neon branch first; drizzle-kit has not been run against Neon yet).
4. Check `/api/health`: it reports the database, the realtime mode and the image storage.

## Licence notices

See [`NOTICE.md`](NOTICE.md). Burrow is an independent production and is not affiliated with Losing Games. Mausritter is copyright Losing Games; SRD content is used under CC BY 4.0.
