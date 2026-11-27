# 05 — Rewrite strategy, technology options and target architecture

## 1. Rewrite strategy

### 1.1 The three options

| Criterion | 1. Incremental refactor | 2. Partial rewrite (keep modules) | 3. Clean rebuild, current app as reference |
|---|---|---|---|
| Effort to reach the MVP in [11](11-roadmap-and-backlog.md) | **High.** Every core flow needs fixing (H4), the schema must be replaced (H6) and migrations reconstructed (H3) while the app stays live | Medium–high. Little to keep: the only sizeable reusable module is the map canvas, which is entangled with the bugs | **Medium.** About 7k lines to replace; most effort goes into new functionality (characters, inventory, clock) that has to be written anyway |
| Technical complexity | High: you migrate a schema without migration history, and keep two models alive | Medium: glue between old and new structures | Low–medium: greenfield with clear boundaries |
| Risk | Regressions in flows that have no tests; carrying the wrong model forward | Mismatched conventions at the seams | Second-system effect (scope creep), mitigated by a strict MVP |
| Data migration | Required in place | Required | Optional one-off export/import (campaigns + hexes map cleanly; characters are probably empty since Sept 2025, see Q-D1) |
| Preserves functionality | Yes, including the bugs | Partly | Re-implements the valuable features, deliberately |
| Long-term maintainability | Poor: the architecture stays | Mixed | **Good** |
| Developer experience | Poor (no tests, broken lint) | Mixed | Good from day one (CI, tests, conventions) |
| Fit for solo + AI | Poor: AI learns from inconsistent code | Mixed | **Best**: conventions and tests exist before most code is written |

### 1.2 Recommendation: Option 3, a clean rebuild with an explicit salvage list

**What:** start a new monorepo (new folder or a new branch with an orphan history). Port specific assets, data and algorithms on purpose. Treat the old app as a product reference and a source of tested-by-use interaction ideas.

**Why (evidence):**

* The valuable domain (mice, inventory, time) has already been deleted from the running app ([01 §8](01-current-state.md#8-what-the-history-tells-us)), so there is little to preserve.
* The data model is the central defect (H6, H7) and has no migration history (H3). Fixing it incrementally means building a migration framework for a schema you plan to discard.
* Zero tests and no validation means there is no safety net that would make incremental refactoring cheaper than rebuilding.
* The codebase is small. Rebuild cost is dominated by new functionality, not by re-creating the old one.

**Trade-offs accepted:** some weeks without visible progress on the live site, and re-implementing working map interactions (pan, zoom, hover, add-hex mode). Mitigation: keep the current deployment online in read-only/demo form after patching C1 (Q-D2), and build the map in the new stack from the old component's logic.

### 1.3 Salvage list (regardless of strategy)

| Asset | Where | How to reuse |
|---|---|---|
| SRD tables already transcribed and checked: backgrounds, birthsigns, coats, physical details, landmarks (4×20), landmark details (41), weather (4 seasons with correct poor-weather flags), seasonal events | `src/types/character.ts`, `src/types/map.ts`, `src/types/time.ts` | Move to `packages/rules/src/srd/*` as `as const` data with `source` metadata; add coverage tests. **Drop** the app's invented condition effects and seasonal "effect" strings until verified. |
| Hex art (tiles, title banner pieces), map pins | `public/images/hexes`, `public/images/pointers` | Reuse if provenance is confirmed (Q-L1) |
| Map interaction knowledge: flat-top axial layout, "add hex at frontier" mode, hover lift, label banner layout, ctrl-wheel zoom around the pointer, paste/drag-drop images, marker drag from a palette | `HexGridCanvas.tsx`, `CanvasImagesLayer.tsx` | Re-implement as a renderer component plus tool controllers; keep the UX, drop the structure |
| 3D dice integration and notation normalisation | `FullscreenDiceLayer.tsx` | Wrap `@3d-dice/dice-box` in a framework-agnostic service |
| Demo map content | `src/app/(pages)/demo/page.tsx` | Replace with original content (licensing, see [03 §4](03-ruleset-coverage.md#4-licensing)) but keep the idea of a no-login sandbox |
| Deleted but useful code: inventory slot placement, starting gear, rest, clock normalisation | `git show 679d3ec^:src/lib/{characterUtils,timeUtils}.ts` | Use as a checklist of required behaviour, not as code (several rules were wrong, see [03](03-ruleset-coverage.md)) |
| Product decisions: invite links, GM/player roles, demo without registration, dice log, GM notes vs player notes, markers limit, desktop-first GM | Throughout | Keep and refine |

## 2. Technology options

Constraints that drive the choice:

* A **highly interactive, client-heavy** app (canvas map, drag-and-drop inventory, live session) behind a login. SEO matters only for the landing page.
* **Light real-time** needs (GM → players propagation, shared dice log).
* **One developer** with deep Angular/TypeScript experience, using AI assistants heavily.
* Low hosting cost, low ops.

### Option A — Next.js full-stack (stay on the current framework, fix the architecture)

* Next 16 App Router; client components for the table UI; oRPC or tRPC route handler for typed RPC (or server actions with Zod); Drizzle + Postgres (Neon); Better Auth; `packages/rules` shared.
* Real-time: Vercel functions are a poor fit for long-lived connections, so you'd add a managed service (Ably, Pusher, Liveblocks) or polling.
* **Pros:** familiar repo; one deploy on Vercel; good React ecosystem for DnD/canvas; landing page SSR for free.
* **Cons:** the app is a SPA in practice, so you pay App Router complexity (server/client boundaries, caching model changes, frequent breaking changes such as `next lint` removal and the `middleware` → `proxy` rename) without using its strengths. Real-time needs a third service. React is not your strongest stack.

### Option B — Angular SPA + Node API in one TypeScript monorepo (**recommended**)

* `apps/web`: Angular (current major, zoneless, signals, standalone components; Angular CDK for drag-and-drop, overlays and a11y; Tailwind v4 for tokens and utilities).
* `apps/server`: Hono on Node (long-running process), oRPC contract-first procedures, Drizzle ORM, Better Auth, SSE endpoint for real-time.
* `packages/rules` (pure TS), `packages/contracts` (Zod schemas + oRPC contract), shared by both apps.
* Deploy as **one container**: the server serves the API, the SSE stream and the built SPA. Managed Postgres (Neon) plus S3-compatible object storage (Cloudflare R2).
* **Pros:** plays to your strongest framework; Angular's opinionated structure and the official Angular MCP server and AI best-practices file help keep AI output consistent; a long-running server makes SSE trivial; clean frontend/backend boundary with a contract package and no codegen; one deployable.
* **Cons:** two apps to wire in one repo (minor with pnpm workspaces); the typed-RPC ecosystem is React-first, so the Angular integration is a thin custom service (≈100 lines, see [06](06-type-safety.md)); a landing page needs prerendering or a static page; you leave Vercel's zero-config hosting.

### Option C — SPA + Supabase (backend-as-a-service)

* Angular or React SPA; Supabase Auth, Postgres with Row-Level Security, Realtime (Postgres changes / broadcast), Storage; game commands as Postgres functions or Edge Functions (Deno) importing `packages/rules`.
* **Pros:** auth, real-time, storage and DB out of the box; very little server code; generous free tier.
* **Cons:** authorization moves into RLS SQL policies and business logic splits between SQL functions, edge functions and the client, which is harder to test and harder for AI to keep consistent. Typed contracts come from DB-generated types (the same "DB shape is the API" problem the current app has). Vendor lock-in. Server-authoritative rules need edge functions anyway.

### 2.1 Comparison matrix

Scores 1–5 (5 = best for this project) [Opinion].

| Criterion | A. Next.js full-stack | **B. Angular + Node API** | C. SPA + Supabase |
|---|---|---|---|
| Fit for an interactive SPA-style tool | 3 | **5** | 4 |
| Real-time simplicity | 2 (extra service) | **5** (SSE in-process) | 4 (built in, but RLS-filtered streams need care) |
| End-to-end type safety without codegen | 4 | **5** | 2 (DB-generated types) |
| Server-authoritative rules and secrecy | 4 | **5** | 3 |
| Your productivity (Angular expert) | 3 | **5** | 4 (with Angular) |
| AI-assistant consistency | 3 | **4** (Angular MCP + conventions) | 3 |
| Ops and hosting effort | **5** (Vercel) | 4 (one container) | **5** |
| Monthly cost at hobby scale (estimates, verify) | $0–20 (+ real-time service) | $5–15 (container + Neon free/low tier + R2 free tier) | $0–25 |
| Lock-in | Medium (Vercel-specific features) | **Low** | High |
| Long-term maintenance (framework churn) | 2 | **4** (Angular's predictable 6-month cadence + migrations via `ng update`) | 3 |
| **Total** | 33 | **47** | 35 |

### 2.2 Choices within Option B, with alternatives

| Concern | Choice | Alternatives considered | Why |
|---|---|---|---|
| Frontend | **Angular** (current major; zoneless, signals; Signal Forms where stable) | React + Vite + TanStack Router/Query (equal architecture, see note); Next.js (Option A) | Your expertise; CDK drag-drop and a11y primitives fit inventory and windows |
| Styling | **Tailwind v4 + CSS variables as design tokens**, components built on **Angular CDK** | Angular Material (look too "admin" for this product), Spartan UI | Full visual control for a themed product; CDK for behaviour |
| API framework | **Hono** on Node | Fastify; NestJS | Small, Web-standard Request/Response, first-class oRPC/Better Auth adapters. NestJS was rejected: decorator DTO classes would reintroduce a second type system next to Zod. |
| API contract | **oRPC, contract-first** (`@orpc/contract` in `packages/contracts`) | tRPC v11 (router-first; the client depends on the server's router type); Hono RPC (`hc`, same coupling, slower type inference at scale); REST + OpenAPI codegen | Contract-first decouples web from server code, supports typed errors, and can emit OpenAPI later if needed. If oRPC disappoints in the spike, tRPC is a drop-in conceptual fallback. |
| Validation | **Zod 4** | Valibot, ArkType | Ecosystem default; oRPC and Drizzle integrations |
| ORM | **Drizzle** (schema in TS, SQL migrations committed) | Prisma 7 (now TS-only "rust-free" client; requires `prisma generate`) | No codegen step, SQL-transparent, typed JSONB columns. **Caveat:** Drizzle 1.0 was still in RC as of Oct 2026, so start on the stable 0.x line and plan one upgrade. Prisma 7 is a perfectly acceptable alternative if you prefer its migration tooling; the important part is "no Zod generator, committed migrations". |
| Database | **PostgreSQL** (Neon managed; local via Docker) | SQLite/libSQL (Turso) | Relational data plus JSONB; LISTEN/NOTIFY for scale-out of SSE later |
| Auth | **Better Auth** (email+password, plus Discord/Google OAuth in P2) | Auth.js/NextAuth (now maintained by the Better Auth team; it recommends Better Auth for new projects); Clerk (paid, lock-in); Lucia (deprecated as a library) | DB-backed sessions in your Postgres, framework-agnostic, Hono integration |
| Real-time | **SSE** from the API process; in-memory fan-out; Postgres LISTEN/NOTIFY if you ever run >1 instance | WebSockets (bidirectional, not needed: commands go over HTTP); managed (Ably) | Simplest thing that works (see [08](08-multiplayer.md)) |
| Canvas | **Konva** (imperative, wrapped in an Angular component) | PixiJS (WebGL, for thousands of animated sprites; not needed), SVG (simpler, fine up to a few hundred hexes; strong a11y story) | Proven in the current app; the editor needs transformers and drag. Keep SVG as an option for the player read-only view. |
| Hex math | **Own `rules/hex` module** (axial coordinates, ~150 lines, fully tested) | `honeycomb-grid` | Pure, tiny, no dependency churn; honeycomb can still be used in rendering if wanted |
| Dice | **@3d-dice/dice-box** behind a `DiceAnimator` interface | — | Already integrated, framework-agnostic |
| Storage | **Cloudflare R2** (S3 API) with presigned uploads | Supabase Storage, S3 | Cheap egress, free tier |
| Tooling | pnpm workspaces, TypeScript strict, ESLint flat config + `eslint-plugin-boundaries`, Prettier, Vitest (rules/server; Angular's default test runner now), Playwright (E2E), lefthook (pre-commit), GitHub Actions | Nx (powerful, heavier); Turborepo | pnpm workspaces suffice for 4 packages; add Nx only if build times hurt |
| Hosting | **Single Docker image** on Fly.io / Railway / Render (pick one in ADR); Neon Postgres; R2 | Vercel (Option A); a VPS (cheapest, more ops) | Long-running process for SSE; push-to-deploy |
| Observability | Pino structured logs + request id; Sentry (free tier) for web and server | — | Cheap insurance |

> **Note on React.** If you want to stay in React, use the **same architecture** with `apps/web` built as React + Vite + TanStack Router/Query. Every other document still applies. The decisive improvement is the boundaries (rules package, contracts, server projections, committed migrations, tests), not the UI framework. Angular is recommended because it is where you are fastest and most confident reviewing AI output.

## 3. Recommended target architecture

```mermaid
flowchart LR
  subgraph Client["apps/web (Angular SPA)"]
    UI[Feature components<br/>sheet · party · map · log]
    ST[Signal stores per feature]
    API[api client<br/>oRPC + contracts]
    SSE[EventSource<br/>campaign stream]
    R1[packages/rules<br/>client-side previews]
  end
  subgraph Server["apps/server (Hono on Node, one container)"]
    MW[auth middleware<br/>Better Auth session → Member]
    PROC[oRPC procedures<br/>per module]
    POL[policy + projections]
    R2[packages/rules<br/>authoritative]
    REPO[repositories<br/>Drizzle]
    BUS[event bus<br/>in-memory → SSE]
    STATIC[static SPA + assets]
  end
  PG[(PostgreSQL<br/>Neon)]
  OBJ[(R2 object storage)]
  UI --> ST --> API -->|HTTP JSON| MW --> PROC
  PROC --> POL & R2 & REPO
  REPO --> PG
  PROC -->|after commit| BUS -->|text/event-stream| SSE --> ST
  ST --> R1
  UI -. presigned upload .-> OBJ
  STATIC -. serves .-> Client
```

### 3.1 Repository layout

```text
mausritter-companion/
  apps/
    web/                       # Angular
      src/app/
        core/                  # api client, auth, realtime, error handling, layout shell
        shared/ui/             # design-system components (button, card, slot, dialog, drawer…)
        features/
          campaigns/           # list, create, invite, join, members
          character/           # creation wizard, sheet, inventory
          party/               # GM dashboard
          map/                 # renderer, editor tools, inspector
          play/                # clock, weather, dice, log, generators drawer
          notes/
    server/
      src/
        app.ts                 # Hono app: auth, rpc, sse, static
        modules/
          campaigns/  characters/  world/  play/  notes/  assets/
            procedures.ts      # oRPC handlers (thin)
            service.ts         # orchestration: load → rules → save → publish
            repo.ts            # Drizzle queries
            projections.ts     # row → DTO by role
        db/schema/*.ts         # Drizzle tables
        db/migrations/*.sql    # committed
        realtime/              # bus + SSE handler
  packages/
    rules/                     # pure domain (see 04), 100% unit-tested
    contracts/                 # Zod DTOs + oRPC contract, no runtime deps beyond zod/@orpc/contract
    config/                    # shared tsconfig, eslint config
  docs/                        # glossary, rules specs, ADRs, feature specs
  e2e/                         # Playwright
```

Dependency rules (enforced by lint, see [10](10-quality-and-ai-workflow.md)):

```mermaid
flowchart LR
  web --> contracts & rules
  server --> contracts & rules
  contracts --> rules
  rules --> nothing((no deps except tiny utils))
```

`contracts` may import *types and Zod schemas* from `rules` (e.g. the inventory document schema), because the inventory document *is* part of the API. Nothing imports from `apps/*`.

### 3.2 Request lifecycle (server)

1. Hono middleware resolves the Better Auth session → `userId`.
2. oRPC middleware loads `Member` for `input.campaignId` (403 if none) and attaches it to the context.
3. Procedure → `service.command(ctx, input)`:
   transaction { lock aggregate → `policy.can…` → call `rules` → validate result (structural invariants) → save (version+1) → append `campaign_log` } → after commit publish `{type, id, version}` to the bus.
4. Return the role-appropriate projection DTO.

### 3.3 Deployment

* GitHub Actions: install → lint → typecheck → unit tests → integration tests (Postgres service container) → build web+server → Docker image → deploy to staging on `main`, to production on tag. E2E against staging.
* Migrations run as a release step (`drizzle-kit migrate`) before the new container receives traffic.
* Environments: local (docker compose: Postgres + MinIO), staging, production. Env vars validated with Zod at boot.
* Landing page: a prerendered route in the Angular app, or a static HTML page served by the server.

### 3.4 Expected development complexity [Opinion]

* The foundation (monorepo, auth, contracts, SSE, CI, deploy) is about two focused weeks, front-loaded.
* After that, each feature is a vertical slice with the same shape: contract → rules function + tests → service/repo → projection → store → component. That repetition is what makes AI assistance reliable.
