# 10 — Testing, quality and AI-assisted development

## Part A — Testing and quality strategy

### A.1 The test portfolio, in order of value

| # | Layer | Tool | What | Why first |
|---|---|---|---|---|
| 1 | **Rules unit tests** | Vitest | Every rules function: creation, damage cascade, rests, usage, encumbrance, grit, advancement, casting, clock, weather, encounter checks, generators | The rules are the product; pure functions are cheap to test; AI changes here are the riskiest |
| 2 | **Table coverage tests** | Vitest | Each `RollTable` covers its die range exactly once; spot-check entries against the SRD (row counts, first/last rows) | Catches the class of bugs found in the current generators |
| 3 | **Property-based tests** | fast-check | Inventory: random sequences of add/move/remove keep invariants (no double occupancy, entry count conserved, encumbrance consistent). Damage: HP never below 0; STR decreases only after HP is 0. Clock: `advance(a)+advance(b) == advance(a+b)`; derived watch/day consistent. Hex coords: `pixelToAxial(axialToPixel(h)) == h`; `distance` symmetric; `neighbours` are distance 1 | Finds edge cases nobody writes by hand |
| 4 | **Generator golden tests** | Vitest snapshots | `generateHexcrawl({seed:'test-1'})` and `generateSettlement` with fixed seeds | Locks determinism; a table change produces a reviewable diff |
| 5 | **Authorization matrix** | Vitest + real Postgres | For each procedure × role (GM, owner player, other player, non-member, anonymous): allowed/forbidden, and **projection contents** (no `gmNotes`, no unrevealed hexes for players) | Audit findings C1, H1 and H2 are this class |
| 6 | **Service integration tests** | Vitest + Postgres (Testcontainers locally, a service container in CI; PGlite as a fast option for repo tests if compatible) | Commands end to end through repo and DB: transactions, row locks, version conflicts, JSONB round-trip, log append, event publish | Catches mapping and SQL issues the unit tests can't |
| 7 | **Contract conformance** | Type system + a few runtime tests | oRPC `implement(contract)` makes drift a compile error; tests that inputs with unknown keys are rejected (`strictObject`) | Mostly free |
| 8 | **E2E critical journeys** | Playwright | (a) GM creates a campaign → invite → player joins → creates a mouse. (b) Player moves an item and marks usage → GM dashboard updates live. (c) GM applies damage → STR save prompt → Injured. (d) GM reveals a hex → player sees it; player network responses never contain a GM-notes sentinel. (e) Clock: +3 Turns → encounter prompt | Proves the slices work together; keep it to ~5–8 tests |
| 9 | **Component tests** | Vitest + React Testing Library | Only for complex UI logic: slot grid DnD mapping, damage numpad, wizard step logic | UI churns; test behaviour, not markup |
| 10 | **Multiplayer consistency** | Integration + Playwright two contexts | Event visibility filtering, ordering, resume after reconnect | See [08 §6](08-multiplayer.md#6-testing-multiplayer-behaviour) |

**Coverage targets:** `packages/rules` ≥ 90 % lines/branches (enforced in CI); server modules ≥ 70 % via integration tests; no target for UI. Coverage is a floor for the rules package, not a goal elsewhere.

### A.2 Making tests cheap to keep

* Test data builders in `packages/rules/test/builders.ts` (`aMouse().withInventory(...).encumbered()`), shared by server tests.
* A scripted RNG (`rng.scripted([4, 2, 6])`) makes dice-dependent tests exact without mocking.
* Rules specs in `docs/rules/*.md` carry rule ids (`INV-ENC-1: carrying more entries than slots → encumbered`). Test names reference them (`it('INV-ENC-1 …')`). An assistant can then trace spec → test → code.

### A.3 Quality gates (CI on every push)

1. `pnpm install --frozen-lockfile` (one lockfile, pnpm)
2. `pnpm lint` (ESLint flat config incl. boundaries rules) and `pnpm format:check`
3. `pnpm typecheck` (all packages, `strict`, `noUncheckedIndexedAccess`)
4. `pnpm test` (rules + server unit), with the coverage threshold on rules
5. `pnpm test:integration` (Postgres service)
6. `pnpm build` (web + server + Docker image)
7. Main branch: deploy to staging, then E2E against staging
8. Dependency audit weekly (Renovate or Dependabot with grouped updates; auto-merge patch updates only when CI is green)

### A.4 Observability and operations

* Structured JSON logs (pino) with request id, user id, campaign id. Never log request bodies by default.
* Sentry for web and server errors (free tier), release-tagged.
* `/healthz` (process) and `/readyz` (DB reachable) endpoints.
* Nightly `pg_dump` to object storage (or rely on Neon point-in-time restore, and document which).

---

## Part B — AI-assisted development guidelines

Goal: make the *repository itself* teach the assistant the right patterns, and make wrong patterns fail fast in tooling rather than in review.

### B.1 Repository conventions that help AI

* **Predictable slice shape.** Every feature follows the same files: `contracts/<module>.ts` → `rules/<area>/*.ts` (+ tests) → `server/modules/<module>/{procedures,service,repo,projections}.ts` → `web/features/<feature>/{*.store.ts, *.component.ts}`. One worked example (the inventory move in [06](06-type-safety.md)) becomes the template.
* **Small files.** Soft limit of 300 lines per file; components above that get split. The 957-line canvas component is the anti-example.
* **No dead code.** Delete unused features completely (types, translations, routes). Dead code is misinformation for an assistant.
* **No generated sources in git** except SQL migrations.
* **Domain names in code match the glossary** (`Mouse`, `pips`, `usage`, `Watch`), never synonyms (`gold`, `durability`, `shift`).

### B.2 Documentation set (minimal and maintained)

| File | Purpose | Size guideline |
|---|---|---|
| `CLAUDE.md` (root) | How to work in this repo: commands, architecture in 15 lines, the slice recipe, the dependency rules, definition of done, "never do" list | ≤ 150 lines |
| `apps/web/CLAUDE.md`, `packages/server/CLAUDE.md`, `packages/rules/CLAUDE.md` | Local conventions only (e.g. "rules: no I/O, inject Rng, return Result") | ≤ 50 lines each |
| `docs/glossary.md` | Mausritter terms → code names ([04 §9](04-domain-model.md#9-glossary-seed-becomes-docsglossarymd)) | 1 page |
| `docs/rules/*.md` | One file per mechanic area with rule ids, SRD references, our interpretation, and the open/unverified flags | Grows with features |
| `docs/adr/NNNN-title.md` | Architecture Decision Records (context, decision, consequences). Seed list in [12](12-open-questions.md) | ½ page each |
| `docs/features/NNN-name.md` | Short spec per slice: user story, acceptance criteria, contract sketch, out of scope | 1 page |
| `NOTICE.md` | SRD attribution, Third Party Licence text, asset provenance | — |

Skip a wiki, generated API docs and long architecture narratives. The contract package *is* the API documentation.

### B.3 Root `CLAUDE.md` skeleton

```markdown
# Mausritter Companion — working agreement

## Commands
pnpm dev · pnpm test · pnpm test:integration · pnpm lint · pnpm typecheck · pnpm db:migrate:new <name>

## Architecture (read docs/rebuild/05 for the why)
- packages/rules: pure game logic. No I/O, no Date.now, no Math.random (inject Rng). Return Result<T, RuleError>.
- packages/contracts: Zod + oRPC contract. Inputs are z.strictObject, intent-shaped. No DB types.
- packages/server/modules/<m>: procedures (thin) → service (tx: lock → policy → rules → save → log; publish after commit) → repo (Drizzle) → projections (role-based DTOs).
- apps/web: Next.js is a host. Route handlers only mount packages/server (rpc, auth, realtime). No business logic in server components; no server actions for domain mutations.
- apps/web/src/features/<f>: client components + query/mutation hooks (TanStack Query via the oRPC client). Never fetch() directly.

## Slice recipe (follow in order)
1. Spec in docs/features/ (acceptance criteria) 2. Rules function + tests (rule ids) 3. Contract
4. Service/repo/projection + integration test incl. authz matrix rows 5. Query/mutation hooks + components 6. E2E if critical journey

## Definition of done
lint, typecheck, unit + integration tests green; new rules have rule ids and tests; no new dependency without an ADR;
GM-only data covered by a projection test; docs/rules updated if behaviour changed.

## Never
- pass request bodies to the ORM; return ORM rows from procedures
- add generated code to git (except migrations); edit applied migrations
- invent game rules: if the SRD is silent, add an "Unverified" note in docs/rules and ask
- add floating draggable windows (use drawers/dialogs from shared/ui)
```

### B.4 Automated architectural checks

* **Import boundaries** with `eslint-plugin-boundaries` or `dependency-cruiser`: `rules` imports nothing from apps or frameworks; `contracts` only `zod`, `@orpc/contract` and `rules`; client code in `web` never imports `packages/server` (only the three route-handler files may); `server/modules/a` never imports `server/modules/b/repo` (go through `b/service`).
* **Banned APIs** via `no-restricted-syntax`/`no-restricted-imports`: `Math.random`, `Date.now` in `packages/rules`; `fetch` in `apps/web/src/features/**` (use the oRPC client); server actions (`"use server"`) outside auth pages; `as any`; `any` in exported signatures.
* **Schema guard:** a test asserting every procedure input in the contract is a `strictObject` (walk the contract).
* **Projection guard:** an integration test seeds a sentinel string (`__GM_SECRET__`) into every GM-only field and asserts no player-facing procedure response contains it.
* **Migration guard:** CI fails if `drizzle-kit generate` would produce a diff (schema changed without a migration).
* Next.js-specific: give the assistant current Next.js idioms through the official Next.js documentation for the pinned major version (and Next.js' own development MCP tooling, if available for that version; check current docs), and lint `"use client"`/`"use server"` placement: `packages/server` may only be imported from `app/rpc`, `app/api/auth` and `app/api/realtime` route files.

### B.5 Working with the assistant

* **Task size:** one slice step per session (e.g. "implement `rules.applyDamage` with tests per docs/rules/damage.md"), with acceptance criteria in the prompt. Independently verifiable via tests.
* **Rules changes start from the spec:** update `docs/rules/x.md` (with SRD reference) → tests → code. The assistant must flag any rule it cannot find in the SRD instead of inventing one.
* **Review checklist** for AI-written PRs: boundaries respected? projection tests for new fields? input schema strict and bounded? errors typed? no new dependency? file size?
* **Periodic architecture review** (monthly, or every ~10 slices): run the boundary checks, look for duplicated helpers, prune dead code, refresh `CLAUDE.md` with any new convention. That way drift is caught as a small diff instead of a rewrite.
