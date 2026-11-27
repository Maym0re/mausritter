# Burrow (Mausritter companion) — working agreement

Read `docs/rebuild/README.md` for the why. This file is the how.

## Commands

```
pnpm install                 # once
pnpm dev                     # web app on :3000 (needs apps/web/.env.local, see .env.example)
pnpm test                    # unit tests: rules, contracts, server-unit
pnpm test:integration        # server against in-memory Postgres (PGlite)
pnpm test:e2e                # production build + Playwright journeys (installed Chrome, port 3200)
pnpm lint && pnpm typecheck  # must pass before every commit
pnpm db:generate             # after editing packages/server/src/db/schema.ts → new SQL migration
scripts/srd/generate.sh      # regenerate packages/rules/src/srd from the local SRD 2.3 copy (see scripts/srd/README.md)
```

## Architecture

- `packages/rules` — pure game logic and SRD data. No I/O, no `Date.now`, no `Math.random` (inject `Rng`). Return `Result<T, E>`; never throw for rule violations. Every rule has an id (e.g. `INV-ENC-1`) used in tests and `docs/rules/*.md`.
- `packages/contracts` — Zod schemas + oRPC contract. Inputs are `z.strictObject`, intent-shaped (`moveInventoryEntry`, not "update character"). Outputs are DTOs, never DB rows. No emails of other users in any DTO.
- `packages/server` — modules: `procedures.ts` (thin) → `service.ts` (transaction: lock → `policy` → `rules` → save → log; publish realtime after commit) → `repo.ts` (Drizzle) → `projections.ts` (row → DTO by role). Services throw `AppError`; procedures map it with `run(errors, …)`.
- `apps/web` — Next.js is a host. Only `app/rpc`, `app/api/auth`, `app/api/realtime` and `src/server/*` may import `@mausritter/server`. No business logic in server components; no server actions for domain mutations. Client code talks to the server only through `orpc` (TanStack Query) from `src/lib/orpc.ts`.

## Slice recipe (in order)

1. Spec: `docs/features/NNN-name.md` (acceptance criteria) and rule ids in `docs/rules/`.
2. Rules function + tests (unit; property tests for invariants).
3. Contract (inputs, DTO, declared errors).
4. Service/repo/projection + integration test, including authorization-matrix rows (anonymous, non-member, player, GM).
5. Hooks (`useQuery`/`useMutation` via `orpc`) + components; realtime event → query invalidation.
6. E2E test if it is a critical journey.

## Definition of done

lint, typecheck, unit + integration tests green; new rules have ids and tests; GM-only data covered by a projection test; migration generated and committed when the schema changed; no new dependency without an ADR in `docs/adr/`.

## Never

- pass request bodies to the ORM, or return ORM rows from procedures
- add generated code to git (except SQL migrations); edit an applied migration
- invent game rules: if the SRD is silent, write "Unverified" in `docs/rules/` and ask
- copy rulebook text or art outside the SRD (see `NOTICE.md`)
- add floating draggable windows; use dialogs/drawers from `apps/web/src/shared/ui`

## Glossary

`docs/glossary.md` — use these names in code (mouse, pips, usage, grit, Turn/Watch, save…).
