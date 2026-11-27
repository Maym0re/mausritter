# 02 — Technical audit

Severity: **Critical** (security or data-loss issue reachable today) · **High** (breaks core functionality or blocks evolution) · **Medium** (real cost, workable) · **Low** (hygiene).
Evidence tags as in [01-current-state.md](01-current-state.md). Nothing here was exploited against the live site; security findings are from code reading.

## 1. Diagnostics that were run

| Check | Result |
|---|---|
| `tsc --noEmit` | ✅ passes, 0 errors [V-exec] |
| `pnpm lint` (`next lint`) | ❌ broken — Next 16 removed `next lint`; the command treats `lint` as a project dir [V-exec] |
| `eslint` with the repo's `eslint.config.mjs` | ❌ crashes (`FlatCompat` + `eslint-config-next@16` → "Converting circular structure to JSON") [V-exec] |
| `eslint` with a temporary flat config (`next/core-web-vitals` + `next/typescript`, kept outside the repo) | 14 errors, 14 warnings: `react-hooks/set-state-in-effect` ×5, `react-hooks/refs` ×5, `react-hooks/immutability` ×3, `preserve-manual-memoization` ×1, unused vars ×12, `exhaustive-deps` ×1, `no-img-element` ×1 [V-exec] |
| `prisma validate` | ✅ schema valid [V-exec] |
| Tests | none exist |
| `next build` | not run: needs a real `DATABASE_URL`, and would write a `.next` build into the worktree |

## 2. Findings summary

| ID | Severity | Area | Finding | Evidence |
|---|---|---|---|---|
| C1 | **Critical** | Security | Mass assignment in `PATCH /api/campaigns/[id]` allows arbitrary Prisma nested writes | V-code |
| H1 | High | Security / game secrecy | GM-only data (all hexes, `masterNotes`) sent to players; "revealed" not enforced | V-code |
| H2 | High | Privacy | Emails of GM and players exposed to any signed-in user holding an invite link | V-code |
| H3 | High | Data | Migrations are git-ignored; production schema history is unrecoverable | V-exec |
| H4 | High | Correctness | Core flows broken: player notes always 403, generated settlements fail saves, fields can't be cleared, characters unreachable | V-code |
| H5 | High | Validation | No runtime validation of any request; responses are raw ORM objects | V-code |
| H6 | High | Data model | Schema cannot represent core Mausritter rules (see §5) | V-code |
| H7 | High | Data integrity | Deleting a reference row (Background/Birthsign/Coat) cascades into deleting characters | V-code |
| H8 | High | Engineering | No tests, broken lint, no CI | V-exec |
| M1 | Medium | Security | Invite = campaign id; no revocation, expiry, approval, or member removal | V-code |
| M2 | Medium | Security | Registration without validation; user enumeration; no rate limiting on login | V-code |
| M3 | Medium | Performance | Map images stored as base64 in Postgres and returned inline with the map | V-code |
| M4 | Medium | Rules | Random generators deviate from SRD tables | V-code + SRD |
| M5 | Medium | Type safety | 2,256 generated Zod files committed to back 3 type imports | V-exec |
| M6 | Medium | Architecture | Reference data duplicated in TS constants, DB rows and a divergent seed | V-code |
| M7 | Medium | Frontend | God components, demo/real code paths interleaved by flags | V-code |
| M8 | Medium | UX/Reliability | Failures swallowed (`console.error`), optimistic updates never rolled back | V-code |
| M9 | Medium | Legal | Required SRD (CC BY 4.0) and Third Party Licence notices missing | V-code + licence pages |
| M10 | Medium | Multiplayer | No real-time propagation of any change | V-code |
| M11 | Medium | Hygiene | Unused/undeclared deps, two lockfiles, duplicated 600 KB asset dir, stale README | V-exec |
| L1–L8 | Low | Various | See §4 | |

## 3. Critical and High findings

### C1 — Mass assignment in campaign update (Critical)

```ts
// src/app/api/campaigns/[id]/route.ts:118-122
const updateData = await request.json()
const campaign = await prisma.campaign.update({
  where: { id },
  data: updateData,          // untrusted JSON passed straight to Prisma
```

The only check is "caller is the GM of this campaign". Prisma accepts **nested relation writes** in `data`, so a GM can send things like `gmId`, `players: { create: { user: { connect: { id } } } }` (add any user to their campaign) or `players: { update: { where: { id }, data: { user: { update: { email, password } } } } }` (overwrite a member's credentials with a known bcrypt hash → account takeover). The UI only sends `{name, description}`, but the API does not enforce that.

* **Why it matters:** any registered user can create a campaign and become a GM, so this is reachable by anyone who can register on the public deployment.
* **Fix (current app, if it stays online):** whitelist fields (`{ name, description }` with length limits) before calling Prisma. The same pattern existed in the deleted character API (`git show 679d3ec^:src/app/api/characters/[id]/route.ts`).
* **Status (2026‑11‑27):** patched in the working tree. `src/lib/campaignSchemas.ts` adds a strict Zod schema (`name` 1–200 chars after trim, `description` ≤ 5000 or null, any other key → 400), and the handler builds the Prisma `data` object from the two parsed fields only. Not yet committed or deployed.
* **Rebuild rule:** no generic PATCH endpoints taking ORM-shaped input; intent-based commands with strict input schemas (see [06-type-safety.md](06-type-safety.md)).

### H1 — GM secrets reach players; fog of war is cosmetic

* `GET /api/maps?campaignId=` returns every `HexCell` with `masterNotes`, `landmark`, `landmarkDetail` and `settlement` to any participant (`src/app/api/maps/route.ts:34-48`).
* The client sets `isRevealed` per role (`HexGridCanvas.tsx:152`) but the render loop draws **every** hex regardless (`HexGridCanvas.tsx:741`). Players can click any hex and read its landmark, detail and settlement in the read-only `HexWindow`. GM notes are hidden in the form but present in memory and in the network response.
* Map images and markers are also sent to everyone; there is no visibility concept.

Server-side projection by role is mandatory in the rebuild. Players must never receive data they are not allowed to see.

### H2 — Personal data exposure

* `GET /api/campaigns/[id]` returns `gm` and `players[].user` with **email** to any authenticated non-participant (`route.ts:63-76`), i.e. to anyone who has the invite link.
* Campaign list, join response and dice log responses include every participant's email (`select: { id, name, email }` throughout).

### H3 — Migrations not version-controlled

`.gitignore` contains `/prisma/migrations`, and no migrations exist in either checkout. The live Neon schema can only have been created by `prisma db push` or by local, lost migration files. Consequences: no reproducible environments, no review of schema changes, and no safe way to evolve production data. If the current database holds anything valuable, take a `pg_dump` before any further change.

### H4 — Core flows are broken (verified by reading the code paths end to end)

| Flow | Defect | Location |
|---|---|---|
| Player saves a hex note | Client always sends `hexTypeId`/`isRevealed`/… → server returns 403 for non-GMs → silently ignored | `HexGridCanvas.tsx:265-281`, `api/maps/cells/route.ts:44-50` |
| GM saves a hex with a newly generated settlement | Settlement id `settlement_<Date.now()>` is never inserted → FK violation → 500 → **whole hex update lost** | `HexWindow.tsx:88-92`, `HexGridCanvas.tsx:276` |
| GM edits an existing settlement's name or size | Never sent to any API; lost on reload | `HexWindow.tsx:88-92` |
| GM clears landmark/detail/settlement/name | `updates.x?.id \|\| hex.x?.id` falls back to the old value; clearing is impossible | `HexGridCanvas.tsx:273-279` |
| GM adds a hex | Only `hexTypeId` is POSTed; generated landmark/detail/settlement vanish on reload | `HexGridCanvas.tsx:338-366` |
| Settlement size display | DB enum `HAMLET` vs UI option `hamlet` → select shows the wrong value | `schema.prisma:27-34`, `types/map.ts:25`, `HexWindow.tsx:157-164` |
| Characters | Button disabled; window never opened; it calls `/api/characters` which was deleted | `campaign/page.tsx:23,133,166-173` |

### H5 — No runtime validation, raw ORM responses

* Every handler destructures `await request.json()` and type-checks a few fields by hand (e.g. `typeof x === 'number'`). Strings have no length limits (`notes`, `masterNotes`, `customName`, campaign `name`/`description`, image `data` up to 2 MB per row).
* Zod is installed and 2,256 schema files are generated, yet **no `.parse()`/`.safeParse()` call exists in the codebase** [V-exec].
* Responses return Prisma objects including relations, so database shape is the de-facto API contract and the frontend re-declares it by hand (`MapData`, `ApiCell`, `CampaignListItem`, `CampaignPreview`, `FullCampaign`, `DiceRollLogItem`…).

### H6 — The data model cannot represent Mausritter

| Rule (SRD 2.3) | Model today | Problem |
|---|---|---|
| Attribute damage and recovery (full rest restores attributes) | `str`, `dex`, `wil` single ints | No maximum values, so nothing can be restored |
| Conditions occupy inventory slots; duplicates allowed; Grit holds conditions | Implicit M:N `Character`↔`Condition` | No slot, no duplicates, no grit placement |
| Items of size 2; light armour = off paw + body slot; heavy weapon = both paws | `InventoryItem(slotType, slotIndex, size)` unique on `(characterId, slotType, slotIndex)` | One anchor slot only; overlapping 2-slot items not prevented; cross-group placement impossible |
| Encumbrance = more items/conditions than slots | — | No overflow concept |
| Settlements belong to a campaign's world | `Settlement` global, no `campaignId` | Rows leak across campaigns and are orphaned when a campaign is deleted |
| Game clock: rounds/turns/watches/days | `GameTime` row with four counters | Redundant representation, unused |

The rebuild needs a new domain model ([04-domain-model.md](04-domain-model.md)); a schema migration of the existing one would cost more than designing it again.

### H7 — Reference-table deletes cascade into user data

`Character.background/birthsign/coat` relations use `onDelete: Cascade` (`schema.prisma:154-156`). Deleting or re-seeding one `Background` row deletes every character that references it. Reference data should not own user data. In the rebuild, reference data lives in code and characters store keys/snapshots.

### H8 — No safety net

No tests, a non-functional lint script, no CI, no type-checked build in a pipeline. Combined with heavy AI-assisted generation, this is the root cause of the regressions above: nothing catches them.

## 4. Medium and Low findings

**M1 Invites.** The invite URL is `/campaign/join/{campaignId}` and the campaign id is also used in every API URL. There is no expiry, revocation, approval or max-uses, and no endpoint to remove a member or leave a campaign. The GM is also inserted as a `CampaignPlayer` (`api/campaigns/route.ts:85`), which blurs roles.

**M2 Auth hardening.** Registration accepts any `name/email/password` (no format or length rules, `register/route.ts:9-14`), returns "Email is not unique" (account enumeration) and has no rate limit. Credentials login has no throttling. `NEXTAUTH_SECRET` falls back to `'dev-secret'` outside production (`lib/auth.ts:7`), which is acceptable for local dev only. NextAuth v4 is now in maintenance under the Better Auth team.

**M3 Images in the database.** `MapImage.data` is a base64 data URL; images up to ~700 KB are stored uncompressed, larger ones re-encoded as JPEG at quality 1.0 (`CanvasImagesLayer.tsx:45-47,204-219`). `GET /api/maps` returns all images inline with all cells. The 10 MB per-map cap is enforced only in the browser.

**M4 Generators vs SRD** (details in [03-ruleset-coverage.md](03-ruleset-coverage.md)):
governance uses one row per value instead of 2-value bands (`mapUtils.ts:51-65`), landmark details are drawn almost uniformly instead of d6→d8 (`mapUtils.ts:36-45`), river/human-town landmarks are never generated (`mapUtils.ts:26-34`), and only 6 of 20 entries of the settlement d20 tables are used.

**M5 Type generation cost** — see §6.

**M6 Triplicated reference data.** `src/types/map.ts`, the DB tables `HexType/Landmark/LandmarkDetail`, and `prisma/seedMapData.ts` (which adds `mountains`/`swamp` and `detail_*` ids the UI does not know). The UI renders from TS constants and writes ids that must exist in the DB. `HexGridCanvas.loadHexTypes` fetches `/api/maps/types` and discards the result (`HexGridCanvas.tsx:168-178`).

**M7 Component design.** `HexGridCanvas.tsx` (957 lines) owns fetching, persistence, optimistic state, rendering, hover animation, label layout, marker drag-and-drop, context menu and demo mode. `CanvasImagesLayer` duplicates delete logic three times. `isDemo` branches appear in a dozen callbacks rather than behind a repository interface.

**M8 Error handling.** Most mutations do `fetch(...).catch(() => {})` or log to the console. The UI never tells the user a change failed and never reconciles. Combined with H4, users lose data without noticing.

**M9 Licensing gaps.** SRD content is reproduced (backgrounds, landmarks, weather, settlement tables) without the CC BY 4.0 attribution required by the SRD, and the Third Party Licence notice ("…is an independent production by … and is not affiliated with Losing Games…" plus "Mausritter is copyright Losing Games.") is absent. The provenance of the parallax and hex-tile artwork is undocumented. See [03-ruleset-coverage.md §4](03-ruleset-coverage.md#4-licensing).

**M10 No real-time.** Players do not see GM changes (hex edits, reveals) or other players' rolls until they reload.

**M11 Hygiene.** Unused dependencies `canvas` (native, slows installs), `uuid`, `react-hook-form`, `react-icons`; `dotenv` used but undeclared; both `package-lock.json` and `pnpm-lock.yaml`; `public/assets` is a byte-identical copy of `public/dice-assets` (only the latter is used); README advertises removed features (OAuth, character manager, time tracker, notes); `src/types/prisma.ts` is empty.

| ID | Low finding | Location |
|---|---|---|
| L1 | Dice totals are client-reported; the log can be forged | `api/campaigns/[id]/dice-rolls/route.ts:49-69` |
| L2 | `settlement_${Date.now()}` ids can collide | `api/campaigns/route.ts:113`, `mapUtils.ts:62` |
| L3 | Marker limit check is read-then-write (race); pointer list read from the filesystem at runtime | `api/maps/markers/route.ts:16-21`, `markers/pointers/route.ts:7` |
| L4 | CSS bugs: `--font-weight-bold: var(--font-pirata-one)`; literal class `opacity-{!isGM?50:100}` | `styles/globals.css:13`, `HexWindow.tsx:145` |
| L5 | `ResponsiveGate` blocks < 900 px even for screens that would work | `ResponsiveGate.tsx` |
| L6 | Dead schema: `GameTime`, `WeatherEntry`, `SeasonalEvent`, `todaysEvent`, `Account`, `Session`, `VerificationToken`, `isActive`, `HexMap.size/centerX/centerY`, redundant `HexCell.s` | `schema.prisma` |
| L7 | Missing FK indexes (`Character.campaignId`, `Campaign.gmId`, `CampaignPlayer.userId`) | `schema.prisma` |
| L8 | React Compiler lint errors; e.g. `useImperativeHandle` deps omit functions it calls → stale closures | `CanvasImagesLayer.tsx:60-102` |

## 5. Architecture assessment [Opinion, grounded in the findings]

| Dimension | Assessment |
|---|---|
| Separation of concerns | Weak. Rules (random tables), persistence calls, view state and rendering live in the same components. The only "domain" module is `lib/mapUtils.ts`, which uses `Math.random` directly and cannot be tested deterministically. |
| Module boundaries | None. `types/` mixes DB-derived types, UI types, unused Zod schemas and game data. |
| Coupling | The frontend is coupled to Prisma's `include` shapes through hand-copied interfaces. Changing a relation silently breaks the UI at runtime, not at compile time. |
| Consistency | Each route handler re-implements auth and error handling differently. |
| Unnecessary complexity | The Zod generator, Prisma adapter tables for unused NextAuth features, three copies of reference data. |
| Missing essential complexity | Authorization policy, input validation, visibility projection, concurrency control, an actual rules layer. |
| Next.js fit | The app uses none of the App Router's distinctive features (server components, server actions, streaming, caching). It is a client-side SPA hosted inside Next, paying the framework's churn cost (e.g. `next lint` removal, `middleware` → `proxy`) without its benefits. |
| AI-assisted development fit | Poor. No conventions, no tests, large files, and dead code that misleads (translations and types for deleted features). An assistant reading this repo would learn the wrong patterns. |

## 6. Type-safety deep dive

### 6.1 What exists

```mermaid
flowchart TB
  PS[prisma/schema.prisma] -->|prisma generate| PC[Prisma Client types<br/>server only]
  PS -->|prisma-zod-generator| GZ[2,256 Zod files<br/>src/generated/zod]
  GZ -->|3 imports, z.infer only| TC[src/types/character.ts<br/>CharacterBase, BackgroundBase, BirthsignBase]
  HW[Hand-written 'Lite' interfaces<br/>FullCharacter, CampaignLite, InventoryItemLite...] --> TC
  TM["src/types/map.ts<br/>HexData, Settlement size as lowercase union"] --> UI
  TT[src/types/time.ts<br/>Zod schemas never used to parse] -.-> X((unused))
  UI[Components: MapData, ApiCell,<br/>CampaignListItem, CampaignPreview...] -->|fetch + 'as'/annotation| API[Route handlers<br/>return raw Prisma JSON]
  PC --> API
```

### 6.2 Problems

1. **No single source of truth per category.** Character is described by the Prisma model, the generated `CharacterModelSchema` (with `z.unknown()` relations), `CharacterBase`, and `FullCharacter`, whose `background` field is a union `BackgroundBase | BackgroundLite & {...}` that exists only to paper over mismatches.
2. **Generated types are database types.** They include `createdAt/updatedAt`, FK ids and relation placeholders, so they are wrong for API input (too permissive), wrong for API output (dates become strings over JSON while the type says `Date`), and wrong for UI view models.
3. **Unchecked trust boundaries.** `const data: MapData = await r.json()` is an assertion, not a check. Server input is never validated, so the types on both sides are claims, not guarantees.
4. **Conflicting definitions.** Settlement size is `'farm'…` in TS and `FARM…` in Prisma. Hex types: 4 in TS, 6 in one seed, 4 in the other. Conditions: `clearRequirement: string` in TS, `string | null` in DB.
5. **Cost without benefit.** 40k generated lines are committed and regenerated on every install (`postinstall: prisma generate`), slowing tooling and polluting search and AI context. The IDE module file even excludes the folder to stay usable (`mausritter.iml`). Three files are imported, and only for `z.infer`.
6. **Dead Zod.** `src/types/time.ts` defines strict schemas (`TravelStateSchema`, `RestResultSchema`, …) that nothing parses with.

**Conclusion:** the current approach adds complexity and provides almost no safety. Neither the generated layer nor the hand-written interfaces protect a single boundary at runtime. The rebuild should **drop schema-derived codegen entirely** and give each data category its own small, explicit source of truth, with validation at the actual trust boundaries ([06-type-safety.md](06-type-safety.md)).

## 7. Frontend specifics

* **Server/client boundary:** `layout.tsx` is a server component; everything below it is client. Auth state arrives through `SessionProvider` polling. No `loading.tsx`/`error.tsx`/`not-found.tsx` route files exist.
* **Routing:** the campaign is selected via `?campaign=` query param plus a fallback to "first campaign" (`campaign/page.tsx:37-40`). Deep links depend on a `useEffect` running after the list loads, so there is a visible flash and a race between two effects.
* **State:** local `useState` per component; no cache; the same campaign list is fetched by the home page and again by the campaign page.
* **Forms:** uncontrolled ad-hoc state; `react-hook-form` installed but unused; no client validation beyond `required`.
* **Rendering performance [Risk]:** each hex creates a Konva `Group` with a `clipFunc` and a new honeycomb `Tile` on every render; hover changes trigger React re-renders of the whole layer. That is fine for ~50 hexes and likely sluggish for several hundred. Not measured.
* **Accessibility:** the map is canvas-only, with no keyboard or screen-reader path; floating windows are mouse-draggable only, with no focus management or `role="dialog"`; the destructive "delete marker" action is a double-click with no confirmation; status relies on colour.
* **Responsive:** desktop-only by design; players at a physical table usually have phones.

## 8. Backend specifics

* **API style:** REST-ish route handlers; `PUT /api/maps/cells` is a body-addressed upsert rather than a resource URL; `DELETE` with a JSON body.
* **Business logic:** none server-side beyond permission checks; generation happens in the browser and the server stores what it is told.
* **Transactions:** campaign creation and dice-log insert use transactions; hex/marker/image updates do not need them today. No optimistic concurrency, so last write wins (two GMs or two tabs overwrite each other).
* **Error handling:** `try/catch → 500 {error}`; one handler leaks `String(error)` in non-production (`api/campaigns/route.ts:147`).
* **Logging/observability:** `console.error` only; no request ids, no error tracking.
* **Serverless fit [Risk]:** long-lived real-time connections (SSE/WebSocket) don't fit Vercel functions well; a managed real-time service or a long-running server would be needed for multiplayer.

## 9. Database specifics

* **Normalization:** reference tables are over-normalised (landmark names as FK rows) while world content is under-modelled (settlement global, notes single-field).
* **Constraints:** `HexCell @@unique([hexMapId,q,r,s])` is good. There are no check constraints (e.g. `hp <= maxHp`, `usage <= maxUsage`) and no length limits.
* **JSON usage:** none. For the inventory (small, always read and written as a whole, invariant-heavy), a validated JSONB document is a better fit than rows (see [04-domain-model.md](04-domain-model.md)).
* **Query efficiency:** the campaign GET loads every character with inventory and conditions plus the map in one call, for any participant. That's fine at the current scale, but it is the wrong shape for per-role projections.
* **Migration strategy:** none (H3).
