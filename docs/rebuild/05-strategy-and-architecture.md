# 05 — Rewrite strategy, technology options and target architecture

> **Decision recorded 2026‑11‑27:** keep **Next.js and React** (Q-A1). Section 2 keeps the options comparison for the record. Section 3 describes the target architecture built on that decision.

## 1. Rewrite strategy

### 1.1 The three options

| Criterion | 1. Incremental refactor | 2. Partial rewrite (keep modules) | 3. Clean rebuild, current app as reference |
|---|---|---|---|
| Effort to reach the MVP in [11](11-roadmap-and-backlog.md) | **High.** Every core flow needs fixing (H4), the schema must be replaced (H6) and migrations reconstructed (H3) while the app stays live | Medium–high. The reusable parts are React components (map canvas, dice layer), entangled with the bugs | **Medium.** About 7k lines to replace; most effort goes into new functionality (characters, inventory, clock) that has to be written anyway |
| Technical complexity | High: you migrate a schema without migration history, and keep two models alive | Medium: glue between old and new structures | Low–medium: clear boundaries from the start |
| Risk | Regressions in flows that have no tests; carrying the wrong model forward | Mismatched conventions at the seams | Second-system effect (scope creep), mitigated by a strict MVP |
| Data migration | Required in place | Required | Optional one-off export/import (campaigns + hexes map cleanly; characters are probably empty since Sept 2025, see Q-D1) |
| Preserves functionality | Yes, including the bugs | Partly | Re-implements the valuable features, deliberately |
| Long-term maintainability | Poor: the architecture stays | Mixed | **Good** |
| Developer experience | Poor (no tests, broken lint) | Mixed | Good from day one (CI, tests, conventions) |
| Fit for solo + AI | Poor: AI learns from inconsistent code | Mixed | **Best**: conventions and tests exist before most code is written |

### 1.2 Recommendation: Option 3, a clean rebuild with an explicit salvage list

**What:** restructure *this* repository into a pnpm monorepo on a long-lived `rebuild` branch. The old app stays on `main` (and live) until the new one reaches the MVP, then `main` switches over. Since the stack stays Next.js + React, specific React components can be ported, but only behind the new boundaries.

**Why (evidence):**

* The valuable domain (mice, inventory, time) has already been deleted from the running app ([01 §8](01-current-state.md#8-what-the-history-tells-us)), so there is little to preserve.
* The data model is the central defect (H6, H7) and has no migration history (H3). Fixing it incrementally means building a migration framework for a schema you plan to discard.
* Zero tests and no validation means there is no safety net that would make incremental refactoring cheaper than rebuilding.
* The codebase is small. Rebuild cost is dominated by new functionality, not by re-creating the old one.

**Trade-offs accepted:** some weeks without visible progress on the live site. Mitigation: the old app stays online with the C1 fix (deployed 2026‑11‑27), and map interactions are ported from the existing react-konva code instead of being rewritten from scratch.

### 1.3 Salvage list

| Asset | Where | How to reuse |
|---|---|---|
| SRD tables already transcribed and checked: backgrounds, birthsigns, coats, physical details, landmarks (4×20), landmark details (41), weather (4 seasons with correct poor-weather flags), seasonal events | `src/types/character.ts`, `src/types/map.ts`, `src/types/time.ts` | Move to `packages/rules/src/srd/*` as `as const` data with `source` metadata; add coverage tests. **Drop** the app's invented condition effects and seasonal "effect" strings until verified. |
| Hex art (tiles, title banner pieces), map pins | `public/images/hexes`, `public/images/pointers` | Reuse if provenance is confirmed (Q-L1) |
| react-konva map rendering: flat-top layout, tile clipping, label banner layout, hover lift, ctrl-wheel zoom around the pointer, add-hex frontier ghosts, marker drag from a palette, paste/drag-drop images | `HexGridCanvas.tsx`, `CanvasImagesLayer.tsx` | **Port** the rendering pieces into `features/map/renderer/*` as small components fed by a store; move data fetching, persistence and rules out (see [07](07-maps-and-generation.md)) |
| 3D dice layer and notation normalisation | `FullscreenDiceLayer.tsx` | Port as a `DiceAnimator` component; results come from the server |
| Toast, context menu, tooltip | `src/components/ui/*` | Replace with the design-system equivalents (shadcn/ui-style components on Radix) |
| Demo map content | `src/app/(pages)/demo/page.tsx` | Replace with original content (licensing, see [03 §4](03-ruleset-coverage.md#4-licensing)) but keep the idea of a no-login sandbox |
| Deleted but useful code: inventory slot placement, starting gear, rest, clock normalisation | `git show 679d3ec^:src/lib/{characterUtils,timeUtils}.ts` | Use as a checklist of required behaviour, not as code (several rules were wrong, see [03](03-ruleset-coverage.md)) |
| Product decisions: invite links, GM/player roles, demo without registration, dice log, GM notes vs player notes, desktop-first GM | Throughout | Keep and refine |

## 2. Technology options (for the record)

Constraints: a highly interactive, client-heavy app (canvas map, drag-and-drop inventory, live session) behind a login; light real-time needs; one developer working with AI assistants; low hosting cost and low ops.

| Option | Summary | Main trade-off |
|---|---|---|
| **A. Next.js full-stack** (**chosen**) | Next.js App Router + React; typed RPC mounted in a route handler; framework-free `rules`, `contracts` and `server` packages; Drizzle + Postgres; Better Auth; Vercel hosting with a managed real-time channel | Real-time needs a hosted pub/sub on Vercel; App Router churn must be contained |
| B. Angular SPA + Node API | Angular + Hono on a long-running Node container; in-process SSE | Two apps; leaves Vercel; you'd switch UI frameworks |
| C. SPA + Supabase | BaaS with RLS, Realtime, Storage | Business rules split across SQL policies, edge functions and the client; DB-shaped types; lock-in |

**Why A is a sound choice** [Opinion]: the decisive improvements in this plan are the boundaries (pure rules package, contract package, server-side projections, committed migrations, tests), and they are framework-independent. Next.js + React keeps your existing deployment, lets you port the working react-konva and dice code, and gives AI assistants the largest pool of idioms to draw on.

**The costs of A and how the architecture contains them:**

| Cost | Mitigation |
|---|---|
| App Router complexity (server/client boundaries, caching semantics, frequent breaking changes such as `next lint` removal and `middleware` → `proxy`) | Use Next as a **host**: routing, layouts, auth gating, landing page. No business logic in server components or server actions. All reads and writes go through one typed RPC layer. Pin the major version; upgrade deliberately with the official codemods. |
| Long-lived connections don't fit serverless functions (Vercel functions stream for at most 300 s on Hobby and 800 s on Pro, per Vercel's docs) | Notifications go through a managed SSE/pub-sub (Upstash Realtime: Redis streams + SSE, Zod-typed), behind an interface. A self-hosted Next.js container with in-process SSE remains a drop-in alternative ([08](08-multiplayer.md)). |
| Server code inside a Next app is hard to test without Next | Server modules live in `packages/server` as plain TypeScript that takes a context object. Next only mounts the router, so integration tests run without Next. |

## 3. Target architecture

### 3.1 Choices and alternatives

| Concern | Choice | Alternatives considered | Why |
|---|---|---|---|
| Framework | **Next.js** (current major, App Router), **React 19** | Vite + React SPA + separate API | Decision Q-A1; keeps Vercel hosting and existing React code |
| Server state | **TanStack Query** with `@orpc/tanstack-query` | SWR; RSC data fetching | Caching, invalidation by key (drives real-time refetch), optimistic updates with rollback |
| UI state | Component state; **Zustand** only for the map editor (tool, selection, viewport) | Redux, Jotai | Minimal; one small store where many components share transient state |
| Components | **shadcn/ui-style components on Radix primitives**, re-themed with tokens | React Aria Components (stronger built-in a11y, including DnD); MUI/Mantine (look too generic) | Owned source you can restyle, a11y primitives, very familiar to AI assistants |
| Drag and drop | **dnd-kit** (`@dnd-kit/react`: React 19, keyboard and screen-reader support) | React Aria DnD; pragmatic-drag-and-drop | Grid-slot inventory with collision rules; accessible |
| Forms | **react-hook-form** + Zod resolver (contract schemas) | TanStack Form | Already familiar; schemas shared with the API |
| Styling | **Tailwind v4 + CSS variables as design tokens** | CSS modules | Already in use; tokens fix the identity problems ([09](09-ux.md)) |
| API contract | **oRPC, contract-first** (`packages/contracts`), served from `app/rpc/[[...rest]]/route.ts` | tRPC v11; Next server actions | Contract-first decouples UI from server code; typed errors; OpenAPI later if needed. Server actions were rejected as the main mutation path: their typing and error handling are weaker and they create a second mutation path. |
| Validation | **Zod 4** | Valibot | Ecosystem default; oRPC, react-hook-form and Upstash Realtime all accept it |
| ORM | **Drizzle** (schema in TS, committed SQL migrations) | Prisma 7 | No codegen step. **Caveat:** Drizzle 1.0 was still RC in Oct 2026, so start on stable 0.x. Prisma 7 is acceptable if you prefer it; the important parts are "no Zod generator, committed migrations". (Q-A2) |
| Database | **PostgreSQL on Neon** (already used), pooled HTTP/WebSocket driver for serverless | — | Keeps current provider |
| Auth | **Better Auth** (email+password; Discord/Google later) with DB sessions; Next.js handler at `app/api/auth/[...all]` | Auth.js/NextAuth v4 (current; now maintained by the Better Auth team, which recommends Better Auth for new projects); Clerk | Owned data, framework-agnostic, typed |
| Real-time | **Upstash Realtime** (Redis streams + SSE, typed events, history for resume) behind a `RealtimePublisher` interface | Ably / Pusher Channels; polling; self-hosted SSE on a container | Works on Vercel functions; notification-only events (see [08](08-multiplayer.md)); validated in spike S-5 |
| Canvas | **react-konva** (port existing code) | PixiJS; SVG for the player view | Proven in the current app |
| Hex math | **Own `rules/hex` module** (~150 lines, tested) | `honeycomb-grid` | Pure, tiny, no dependency churn |
| Dice | **@3d-dice/dice-box** behind a `DiceAnimator` component | — | Already integrated |
| File storage | **Vercel Blob** or **Cloudflare R2** for map images (presigned/client uploads) | base64 in Postgres (current) | Keep Postgres small; CDN delivery (pick in Q-A3) |
| Tooling | pnpm workspaces, TS strict, ESLint flat config (`eslint-config-next` flat exports) + `eslint-plugin-boundaries`, Prettier, Vitest + React Testing Library, Playwright, lefthook, GitHub Actions | Nx, Turborepo | Enough for 4 packages |
| Hosting | **Vercel** (keep) + Neon + Upstash Redis + Blob/R2 | Container on Fly.io/Railway with `output: 'standalone'` | No new ops; preview deployments per branch |
| Observability | Vercel logs + pino-style structured logging in `packages/server`; Sentry (free tier) | — | Cheap insurance |

### 3.2 Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (React client components)"]
    UI[Features<br/>sheet · party · map · log]
    TQ[TanStack Query cache<br/>+ oRPC client]
    RTC[Realtime subscription<br/>SSE]
    R1[packages/rules<br/>client-side previews]
  end
  subgraph Vercel["Next.js on Vercel"]
    PAGES[App Router pages & layouts<br/>RSC: shell, auth gate, landing]
    PROXY[proxy.ts<br/>optimistic auth redirect]
    RPC[app/rpc route handler<br/>mounts oRPC router]
    AUTH[app/api/auth<br/>Better Auth]
    RTR[realtime route handler<br/>SSE via Upstash]
  end
  subgraph Server["packages/server (plain TS)"]
    MOD[modules: procedures → service<br/>→ repo → projections]
    POL[policy]
    R2[packages/rules<br/>authoritative]
  end
  PG[(Neon PostgreSQL)]
  REDIS[(Upstash Redis<br/>realtime streams)]
  BLOB[(Blob / R2)]
  UI --> TQ -->|HTTP| RPC --> MOD
  MOD --> POL & R2
  MOD --> PG
  MOD -->|after commit: notify| REDIS
  REDIS --> RTR -->|text/event-stream| RTC -->|invalidate keys| TQ
  AUTH --> PG
  UI -. client upload .-> BLOB
  TQ --> R1
```

### 3.3 Repository layout

```text
mausritter/                       # same repo, rebuild branch → main at cutover
  apps/
    web/                          # Next.js
      src/app/
        (marketing)/page.tsx      # landing (RSC, static)
        (auth)/login, register
        (app)/campaigns/...       # campaign list, join
        (app)/c/[campaignId]/     # layout: membership check, nav; pages: mouse, table, map, log, notes, prep, settings
        rpc/[[...rest]]/route.ts  # oRPC handler → packages/server router
        api/auth/[...all]/route.ts
        api/realtime/route.ts     # SSE endpoint (Upstash Realtime handler)
      src/features/<feature>/     # client components, hooks (queries/mutations), view models
      src/shared/ui/              # design-system components (shadcn-style), tokens
      src/lib/                    # orpc client, query client, realtime client
      proxy.ts
  packages/
    rules/                        # pure domain (see 04), ≥ 90 % tested
    contracts/                    # Zod DTOs + oRPC contract + realtime event schema
    server/                       # modules, policy, Drizzle schema + migrations, realtime publisher
    config/                       # tsconfig, eslint presets
  docs/  e2e/
```

Dependency rules (lint-enforced, see [10](10-quality-and-ai-workflow.md)):

```mermaid
flowchart LR
  web --> contracts & rules
  web -->|"route handlers only (rpc, auth, realtime)"| server
  server --> contracts & rules
  contracts --> rules
```

Client components never import `packages/server`; only the three route-handler files do. `rules` imports nothing.

### 3.4 Rules for using Next.js

1. **Server components** render the shell, run the membership check in the campaign layout (redirect if not a member), and render static pages. They don't contain game logic or call repositories directly. If prefetching is needed, they call the same oRPC router server-side and hydrate TanStack Query.
2. **No server actions for domain mutations.** One mutation path: oRPC procedures. Server actions are allowed only for trivial auth-page conveniences if ever needed.
3. **`proxy.ts`** does optimistic redirects based on the presence of a session cookie. Authorization always happens in procedures.
4. **Caching:** campaign data is per-user and live, so routes under `(app)` are dynamic. Use Cache Components only for the landing page and static rules reference pages.
5. **Route handlers stay thin:** each mounts something from `packages/server`; no logic of their own.

### 3.5 Request lifecycle (server)

1. The route handler builds a context: Better Auth session → `userId`, DB handle, realtime publisher.
2. oRPC middleware loads `Member` for `input.campaignId` (403 if none).
3. Procedure → `service.command(ctx, input)`:
   transaction { lock aggregate → `policy.can…` → call `rules` → validate structural invariants → save (version+1) → append `campaign_log` } → after commit publish `{type, id, version}` to the campaign's realtime channel.
4. Return the role-appropriate projection DTO.

### 3.6 Deployment

* GitHub Actions: install → lint → typecheck → unit tests → integration tests (Postgres service container) → `next build`. Vercel's Git integration builds previews per branch and production from `main`.
* Migrations run in CI before the production deploy is promoted (`drizzle-kit migrate` against Neon; use a Neon branch per preview deployment if you want isolated previews).
* At cutover, change the Vercel project's root directory to `apps/web`. Also clean up the extra Vercel projects connected to this repo (`mausritter-b2u9` fails on every push; `mausritter-campaign` duplicates `mausritter`).
* Env vars validated with Zod at startup (`packages/server/env.ts`).

### 3.7 Expected development complexity [Opinion]

* Foundation (monorepo, auth, contracts, realtime, CI, deploy) ≈ two focused weeks, front-loaded.
* After that, each feature is a vertical slice with the same shape: contract → rules function + tests → service/repo/projection → query/mutation hooks → components. That repetition is what makes AI assistance reliable.
