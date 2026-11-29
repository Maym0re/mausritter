# 11 — Development roadmap and prioritized backlog

Effort scale (focused solo work with AI assistance; calendar time depends on your availability):
**XS** ≤ 1 day · **S** 2–3 days · **M** 1–2 weeks · **L** 2–4 weeks · **XL** > 1 month.

Priorities: **P0** essential foundation · **P1** core playable experience (MVP) · **P2** important improvements · **P3** optional future.

## 1. Minimum viable product: "we can run one real session with it"

A GM and 2–5 players can:

1. Register, create a campaign, invite players with a revocable link, and join.
2. Create mice by the SRD procedure (roll or choose every step), or enter existing paper mice manually.
3. Use a **character sheet** at the table: attributes (current/max), HP, pips, XP/level, a 10-slot inventory with drag-and-drop, usage dots, conditions in slots (and grit from level 2), an encumbrance indicator, damage/rest/save helpers. Usable on a phone.
4. Use a shared **dice log** with server-authoritative rolls (saves with advantage/disadvantage, luck, free notation) or manual entries.
5. (GM) Track the session on a **Table dashboard**: party at a glance, apply damage and conditions, **clock** (Turns/Watches/days) with encounter-check and torch prompts, **daily weather** by season.
6. (GM) **Generate and edit a hexcrawl** with correct SRD tables, settlement generator, reroll per field, GM notes; **reveal hexes** to players. Players see only revealed content, live.
7. All of the above **updates live** for everyone.

Not in the MVP: images/markers on the map, spells automation, hirelings, adventure-site generator, notes/handouts, OAuth, i18n, offline.

[Opinion] Order: characters before map. The character sheet removes the most bookkeeping, exercises the rules package hardest, and is usable at a table even before the map exists. The map already exists in the old app as a reference, so it is lower-risk to rebuild second. If GM preparation is your personal pain point, swap phases 3 and 5 (Q-P2).

## 2. Phases

```mermaid
flowchart LR
  P0[Phase 0<br/>Decisions & safety<br/>XS–S] --> P1[Phase 1<br/>Walking skeleton<br/>M]
  P1 --> P2[Phase 2<br/>Rules core<br/>M]
  P2 --> P3[Phase 3<br/>Mice slice<br/>L]
  P1 --> P4[Phase 4<br/>Table & session<br/>M]
  P3 --> P4
  P2 --> P5[Phase 5<br/>Hexcrawl slice<br/>L]
  P4 --> P6[Phase 6<br/>MVP hardening<br/>+ playtest · S]
  P5 --> P6
  P6 --> P7[Phase 7<br/>P2 features<br/>XL, incremental]
  P7 --> P8[Phase 8<br/>P3 options]
```

---

### Phase 0 — Decisions and safety (P0, XS–S)

* **Objective:** remove live risk; lock the few decisions that are expensive to change.
* **Scope:** current production app; ADRs.
* **Prerequisites:** none.
* **Tasks:**
  1. Patch C1 (whitelist `name`/`description` in `PATCH /api/campaigns/[id]`) or take the API offline / switch the site to demo-only. *Requires your approval: it is a code change to the old app.*
  2. `pg_dump` the production DB; decide whether any data must migrate (Q-D1).
  3. Answer [12-open-questions.md](12-open-questions.md) Q-A1…Q-A4 and the licensing questions; write ADR 0001–0008.
  4. Name the product (licence-safe, Q-L2).
* **Deliverables:** patched or frozen old app; DB dump stored safely; ADRs merged.
* **Acceptance:** no unauthenticated or GM-escalation path to modify other users' accounts; decisions recorded.
* **Risks:** none technical; scope creep in decisions (timebox to 2 days).

### Phase 1 — Walking skeleton (P0, M)

* **Objective:** an end-to-end, deployed, tested thin slice proving every architectural seam.
* **Scope:** restructure the repo into a pnpm monorepo on a `rebuild` branch (Next.js app in `apps/web`), CI/CD with Vercel previews, DB + migrations, auth, contracts/RPC, realtime, design tokens/shell, campaigns + invites + join.
* **Prerequisites:** Phase 0 decisions (framework, ORM, hosting).
* **Tasks:** B-004 … B-013 (below), spikes **S-1** (oRPC route handler in Next.js + `@orpc/tanstack-query`; typed errors), **S-4** (Better Auth + Next.js + Drizzle on Neon) and **S-5** (Upstash Realtime on Vercel: auth per channel, reconnect/history, cost).
* **Deliverables:** a Vercel preview URL for the `rebuild` branch; a GM creates a campaign and an invite, a second user joins, both see the member list update live via SSE.
* **Acceptance:**
  * CI runs lint, typecheck, unit, integration and build on every push; Vercel builds a preview for every push to `rebuild`.
  * Migrations committed and applied by the pipeline.
  * Authorization matrix test exists and covers all campaign procedures.
  * Invite links expire, can be revoked, and do not expose member emails.
  * `CLAUDE.md`, glossary and NOTICE exist.
* **Risks:** integration friction (oRPC ↔ Next route handlers, Better Auth ↔ Next, realtime on serverless) → the spikes come first; fallbacks: tRPC; Ably/Pusher or polling for realtime.

### Phase 2 — Rules core (P0→P1, M)

* **Objective:** a correct, tested rules package for mice and inventory, plus the table engine.
* **Scope:** `packages/rules`: rng, dice notation, table engine, SRD data port, mouse creation, inventory model, damage/saves/rests/usage, advancement, clock arithmetic, weather. No UI.
* **Prerequisites:** Phase 1 repo; Q-R1 (condition card definitions) for the condition data. Can proceed with placeholders flagged "Unverified".
* **Tasks:** B-020 … B-025, B-035.
* **Deliverables:** `docs/rules/*.md` with rule ids; ≥ 90 % coverage; property tests for inventory and clock; golden tests for generators.
* **Acceptance:** every SRD table used has a coverage test; every rule in [03](03-ruleset-coverage.md) marked P1 has a rule id, a function and a test; no `Math.random`/`Date.now` in the package (lint).
* **Risks:** ambiguous rules (light armour placement, attribute choice on long rest) → document the interpretation in `docs/rules`, expose it as a choice in the UI, ask (Q-R2).

### Phase 3 — Mice slice (P1, L)

* **Objective:** players manage their mice entirely in the app at the table.
* **Scope:** creation wizard, character sheet, inventory DnD + "Move to…", conditions/grit, damage/rest/save/usage commands, GM edit of any mouse, live updates; phone-first layout.
* **Prerequisites:** Phases 1–2.
* **Tasks:** B-026, B-027, B-036 (sheet part), B-037 journeys (a)–(c).
* **Deliverables:** usable sheet on phone and desktop.
* **Acceptance:** create a mouse by full SRD procedure in < 2 min; all inventory placements from the SRD representable (incl. light armour, size-2 items, overflow → encumbered); GM damage on a player's mouse appears on the player's phone in < 2 s; no player can edit another player's mouse (authz test).
* **Risks:** DnD on touch devices (dnd-kit touch/pointer sensors), so the tap-to-move fallback ships first.

### Phase 4 — Table and session tools (P1, M)

* **Objective:** the GM runs the session's bookkeeping from one screen.
* **Scope:** party dashboard; server-authoritative rolls and roll purposes; dice animation; clock with prompts (encounter every 3 Turns, torch every 6 Turns, Morning/Evening wilderness checks, new day → weather, incapacitation 6-Turn timer); seasons; luck/reaction quick rolls; log with GM-only entries.
* **Prerequisites:** Phase 3 (party cards need sheets); spike **S-2** (dice-box predetermined results).
* **Tasks:** B-028, B-029, B-030.
* **Acceptance:** a scripted 1-hour mock session (advance 20 Turns, two fights, one rest, travel 2 Watches) generates the right prompts with no manual counting; every roll shows who, what for, and the result for all participants live.
* **Risks:** prompt fatigue → every prompt can be snoozed or disabled per campaign setting.

### Phase 5 — Hexcrawl slice (P1, L)

* **Objective:** GM prepares and reveals a hexcrawl; players explore it.
* **Scope:** hex coords, hexcrawl and settlement generators (full SRD tables), map renderer (Konva), GM tools (add hex, paint terrain, reveal brush), inspector with rerolls, settlement view, fog of war projections, player map (phone-friendly), hex list view.
* **Prerequisites:** Phase 2 (table engine); spike **S-3** (Konva performance with 500+ hexes on a mid-range phone).
* **Tasks:** B-031, B-032, B-033, B-037 journey (d).
* **Acceptance:** "Generate 5×5" produces SRD-conformant content (golden tests); clearing any field works; a GM-only sentinel never reaches a player response; reveal propagates live; the map stays responsive at 500 hexes.
* **Risks:** recreating the old map's polish takes longer than expected → port interactions in order of use (select/inspect → reveal → add hex → paint), animations last.
* **Status (2026-11-27):** done except a dedicated paint-terrain brush (terrain is set per hex in the inspector). E2E journey (d) is in the Playwright suite.
* **Spike S-3 result (2026-11-27, desktop Chrome on an Apple-silicon Mac, production build):** a radius-12 map (469 hexes, 79 settlements, all revealed) loads with a 134 KB player payload served in 13 ms. A full canvas redraw takes 3.5 ms median (6.5 ms worst); zooming and panning ran at a median 8 ms per frame (vsync-bound) with no long tasks. Assuming a mid-range phone is 4–6× slower, a redraw costs ~15–20 ms: fine for typical hexcrawls (tens to ~200 hexes), near the 60 fps budget at 500. Not yet measured on a real phone. Mitigation if needed: cache the terrain layer as a bitmap (07 §2.5) and redraw it only when terrain changes.

### Phase 6 — MVP hardening and playtest (P1, S)

* **Objective:** confidence for a real session.
* **Scope:** E2E suite complete, error states and empty states, rate limits on auth, backups verified, NOTICE/attribution visible, performance pass, one real playtest session with notes.
* **Acceptance:** one complete real session played with the app; issues triaged into the backlog; no P0/P1 bugs open.
* **Status (2026-11-27):**
  * Done:
    * Playwright E2E for journeys (a)–(e) plus a health check, run in CI.
    * Auth rate limits stored in Postgres (sign-in 10/min, sign-up 12 per 10 min per IP).
    * `/api/health` with a database ping.
    * Route and root error boundaries.
    * Friendlier network/401/429/5xx messages; an expired session redirects to sign-in and back.
    * Phone-width pass on player screens: no horizontal overflow; touch swipes on inventory items scroll instead of dragging; bigger tap targets for usage dots and rerolls.
    * NOTICE and in-app attribution were already in place.
  * Needs the user:
    * The real playtest session.
    * Backups (needs the Neon database, Q-A3).
    * A check on a real phone.
### Phase 7 — Important improvements (P2, XL, incremental)

Ship each item as an independent slice in roughly this order: magic → notes/handouts → map annotations (images via R2, markers) → custom tables + encounter/rumour tables → adventure sites → hirelings → travel helper → creatures + NPC generator → OAuth → export/import → i18n → session records → demo sandbox → factions.

### Phase 8 — Optional (P3)

Warbands, constructions, banking ledger, offline read-only PWA, per-player visibility, Discord integration, public read-only campaign pages, dungeon room editor.

## 3. Prioritized backlog

| ID | Pri | Item | Effort | Depends on |
|---|---|---|---|---|
| B-001 | P0 | Patch C1 in the old app or freeze it. **Patched in working tree 2026‑11‑27; deploy pending** | XS | — |
| B-002 | P0 | Production DB dump; data-migration decision | XS | — |
| B-003 | P0 ✅ | ADRs 0001–0008 (see [12](12-open-questions.md)); now 0001–0016 in `docs/adr` | S | — |
| B-004 | P0 ✅ | Monorepo scaffold on `rebuild` branch (pnpm; `apps/web` Next.js; `packages/rules`, `contracts`, `server`; TS strict; ESLint flat + boundaries; Prettier; Vitest; lefthook) + GitHub Actions | S | B-003 |
| B-005 | P0 ✅ | Postgres + Drizzle + committed migrations + env schema. Built with PGlite locally and in tests instead of Docker; Neon in production (not yet exercised, see [launch](../launch.md)) | S | B-004 |
| B-006 | P0 ✅ | Better Auth (email/password), session middleware, rate limits, auth pages | S | B-005 |
| B-007 | P0 ✅ | `contracts` package + oRPC router in `packages/server` mounted at `app/rpc` + TanStack Query client + global error handling. The app-version check was not built (deploys so far haven't needed it) | S | B-004 |
| B-008 | P0 ✅ | Campaigns: create/list/rename/delete, members, invites (hash, expiry, revoke, uses), join, leave, remove member | M | B-006, B-007, B-009 |
| B-009 | P0 ✅ | Policy module + projection helpers + authz matrix harness + GM-sentinel test | S | B-005 |
| B-010 | P0 ✅ | Realtime: `RealtimePublisher` interface + Upstash adapter, `app/api/realtime` SSE route with per-channel auth, `useCampaignEvents` hook → query invalidation, polling fallback (spike S-5). Upstash adapter over REST, no SDK ([ADR 0015](../adr/0015-hosted-realtime-broker.md)); live-tested against Upstash only once an account exists | S | B-007 |
| B-011 | P0 🟡 | Vercel project for the monorepo (previews from `rebuild`), migrations in CI before promote, structured logs, Sentry, health route, backup policy (Neon PITR); remove the failing `mausritter-b2u9` and duplicate Vercel projects. **Done:** CI (lint, types, tests, migrations check, build, E2E), `/api/health` (database, realtime mode, storage), the deploy guide [docs/launch.md](../launch.md). **Owner:** the Vercel project, Neon PITR, Sentry | S | B-005 |
| B-012 | P0 ✅ | Design tokens (light/dark), app shell, base components (button, card, badge, field, dialog; see [docs/design](../design/README.md)). Drawer, toast and menu are not built: no screen has needed them yet | S | B-004 |
| B-013 | P0 ✅ | NOTICE.md + in-app attribution/footer (SRD CC BY + Third Party Licence) | XS | Q-L2 |
| B-020 | P1 ✅ | rules: rng (seeded + crypto), dice notation parser/roller, table engine + coverage tests | S | B-004 |
| B-021 | P1 ✅ | rules/srd: port and verify tables (backgrounds, birthsigns, coats, details, weapons/armour/gear, weather, seasonal events, spells list, hexcrawl, settlements) with `source` metadata | S | B-020 |
| B-022 | P1 ✅ | rules: mouse creation (attributes, swap, HP/pips, background, weak-mouse bonus, gear, details) | M | B-021 |
| B-023 | P1 ✅ | rules: inventory document, layouts (mouse 10 slots, hireling 6), add/move/remove, overflow, encumbrance, pip purse, grit, property tests | M | B-020 |
| B-024 | P1 ✅ | rules: saves (adv/dis), luck, damage cascade (HP→STR→save→Injured/incapacitated), death/zero-attribute states, rests, usage marking helpers | S | B-023 |
| B-025 | P1 ✅ | rules: XP thresholds, level-up procedure, grit capacity (`packages/rules/src/mouse/progression.ts`) | S | B-024 |
| B-026 | P1 ✅ | Create-a-mouse wizard (roll/choose per step, instant mouse) + manual entry | M | B-022, B-008 |
| B-027 | P1 ✅ | Character sheet + inventory (dnd-kit, Move-to, usage dots, conditions, grit) + commands + live updates | L | B-023, B-024, B-010 |
| B-028 | P1 ✅ | GM Table dashboard (party cards, apply damage/condition, tend incapacitated) | M | B-027 |
| B-029 | P1 ✅ | Server rolls + roll purposes + log UI + dice animation (spike S-2) | M | B-010, B-020 |
| B-030 | P1 ✅ | Clock (Turns/Watches/days, combat rounds), prompts (encounters, torches, Morning/Evening checks, Exhausted, 6-Turn death timer), season + daily weather | M | B-020, B-028 |
| B-031 | P1 ✅ | rules: hex coords + hexcrawl generator + settlement generator (+ golden tests) | M | B-020, B-021 |
| B-032 | P1 ✅ | Map renderer + GM tools + inspector + reroll per field (spike S-3) | L | B-031, B-012 |
| B-033 | P1 ✅ | Fog-of-war projections + player map view + hex list view + live reveal | S | B-032, B-009, B-010 |
| B-034 | P1 ✅ | Rules reference pages (SRD quick tables, conditions, gear) | S | B-021 |
| B-035 | P1 | Verify condition effects/clear rules from cards (Q-R1) and encode as data | XS | Q-R1 |
| B-036 | P1 ✅ | Responsive layouts for player surfaces; remove desktop gate | S | B-027 |
| B-037 | P1 ✅ | Playwright E2E for journeys (a)–(e) | S | B-033, B-030 |
| B-038 | P1 | One-off import of old campaigns/hexes (only if Q-D1 = yes) | S | B-032 |
| B-050 | P2 ✅ | Magic: cast with power, usage marking, miscast WIL damage + Drained prompt, recharge, spell loot roll | S | B-024 |
| B-051 | P2 ✅ | Hirelings: recruit (save or 20p, availability by type), sheet (6 slots), wages, morale prompt, XP | M | B-027 |
| B-052 | P2 ✅ | Notes & handouts with visibility (GM, party, specific members), linked to hexes/settlements | M | B-009 |
| B-053 | P2 ✅ | Map annotations: markers (icons), images via R2 presigned upload, per-object visibility, quotas | M | B-032 |
| B-054 | P2 ✅ | Adventure sites: theme generator (history, ruination, denizens, secret), room stocking, treasure | M | B-031 |
| B-055 | P2 ✅ | Custom d6 tables (encounters, rumours) + roll from table into the log | S | B-029 |
| B-056 | P2 ✅ | Quick generators: reaction, morale, NPC mouse, adventure seeds, treasure, magic swords, taverns | M | B-020 |
| B-057 | P2 ✅ | Travel helper: path distance, difficult terrain, foraging, poor-weather STR saves | S | B-030, B-032 |
| B-058 | P2 | OAuth sign-in (Discord, Google) | S | B-006 |
| B-059 | P2 🟡 | i18n (e.g. Russian) with typed keys; SRD translations only where licence allows. **Stages 1–2 done** ([ADR 0014](../adr/0014-i18n.md)): infrastructure, language switch, the whole interface in Russian. Log entries and recaps are localized on the server from the reader's locale; condition keys are in DTOs. Next: SRD data (own CC BY translation or publisher permission) | M | — |
| B-060 | P2 ✅ | Map export/import (JSON v1) + PNG export | S | B-032 |
| B-061 | P2 ✅ | Presence + idempotent commands (`commandId`) | S | B-010 |
| B-062 | P2 ✅ | Bestiary (SRD creatures) + quick NPC/creature sheets | M | B-027 |
| B-063 | P2 ✅ | Game sessions (numbered) + recap generated from the log | S | B-029 |
| B-064 | P2 ✅ | No-login demo sandbox (built as a throwaway server account instead of an in-browser repository, [ADR 0013](../adr/0013-demo-sandbox.md)) | S | Phase 5 |
| B-065 | P2 ✅ | Factions with goal progress tracks | S | B-052 |
| B-066 | P2 ✅ | Tabletop: map pings and mouse tokens (split the party on the hex map) — [docs/design/tabletop.md](../design/tabletop.md) | S | B-032, B-061 |
| B-067 | P2 ✅ | Encounter cards: the GM shows a creature, bestiary entry, note, site room or custom card to the table (shared screen, players' pop-up) — [docs/design/tabletop.md](../design/tabletop.md) | S | B-052, B-054, B-062 |
| B-068 | P2 ✅ | Location maps for adventure sites: an uploaded map, room pins revealed one by one, mice moved by their players, a view on the shared screen — [docs/design/tabletop.md](../design/tabletop.md) | M | B-054, B-066 |
| B-069 | P2 ✅ | Fog of war and pings on location maps (players get only a fogged copy of the picture, rendered by the GM's browser) — [docs/design/tabletop.md](../design/tabletop.md) | S | B-068 |
| B-070 | P2 ✅ | Travel animation: the party token walks between hexes and revealed hexes fade in (reduced motion respected) — [docs/design/tabletop.md](../design/tabletop.md) | S | B-057 |
| B-071 | P2 ✅ | Optional S3-compatible object storage for images (R2), with tombstones for safe deletes ([ADR 0016](../adr/0016-object-storage.md)) | S | B-053 |
| B-072 | P2 ✅ | Multi-session campaign playtest: 4 personas, real UI, findings fixed (PT-001…PT-013, then PT-014 poor-weather saves and PT-015 campaign navigation); remaining items in [docs/playtest/assessment.md](../playtest/assessment.md#prioritized-backlog-after-the-playtest) | M | — |
| B-080 | P3 | Warbands (scale flag, battle rules, upkeep) | M | B-051 |
| B-081 | P3 | Constructions calculator | S | — |
| B-082 | P3 | Offline read-only PWA for sheets | M | B-027 |
| B-083 | P3 | Per-player hex visibility | M | B-033 |
| B-084 | P3 ✅ | Banking ledger and pip purse management: a ledger of every pip change, gifts, community spending (ADV-4) and settlement banks with the 1% fee (BANK-1/2), see [rules](../rules/purse.md). Items in banks not modelled yet | S | B-027 |
| B-085 | P3 | Discord webhook/bot for the roll log | M | B-029 |
| B-086 | P3 | Dungeon/adventure-site room map editor | XL | B-054 |
| B-087 | P3 | Public read-only campaign/map share links | S | B-033 |

**Rough total to MVP (Phases 1–6):** about 10–14 focused weeks. Treat this as an order-of-magnitude estimate. The largest uncertainties are spikes S-1 to S-5 and how much map polish you want before playtesting.

## 4. Proposed first implementation milestone — "M1: Walking skeleton + rules seed"

**Contents:** Phase 0 tasks you approve, plus B-004 … B-012, plus B-020 and the inventory core of B-023 (model, move, encumbrance, property tests). No UI beyond auth, campaigns, invites and the shell.

**Why this first:** it proves every risky seam (typed RPC inside Next.js, auth, DB migrations, realtime on Vercel, deploy) and the hardest rules invariant (inventory) before any feature work. Every later slice copies its patterns.

**Acceptance criteria:**

1. `pnpm i && pnpm dev` brings up web, server and Postgres locally; `pnpm test` and `pnpm test:integration` pass; CI is green.
2. On the `rebuild` preview deployment: user A registers, creates a campaign, creates an invite (expiring, revocable); user B registers, opens the invite, joins; A sees B appear without reloading (realtime).
3. Revoked or expired invites fail. Member emails never appear in non-member responses (test).
4. Authorization matrix covers every campaign procedure. A GM cannot change anything outside their campaign (test that replays the C1 attack shape).
5. `packages/rules` ships `moveEntry`/`addEntry`/`removeEntry`/`isEncumbered` with property tests and rule ids in `docs/rules/inventory.md`.
6. `CLAUDE.md`, `docs/glossary.md`, ADRs 0001–0008 and `NOTICE.md` are in the repo.

**Effort:** M (≈ 2 focused weeks).

Nothing will be implemented until you approve the direction and this milestone.
