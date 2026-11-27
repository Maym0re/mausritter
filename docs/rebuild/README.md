# Mausritter companion: audit, redesign and rebuild plan

Planning documents for rebuilding the Mausritter companion app. This is an **investigation and planning** deliverable: no application code, schema, dependencies or data were changed. Code references point to commit `714a33f`.

## Executive summary

**What exists.** A Next.js 16 / React 19 / Prisma 7 app (~7k hand-written lines, plus ~40k lines of generated Zod committed to git). In practice it offers credentials login, campaigns with invite links, a hand-drawn hex map with markers and pasted images, a 3D dice roller with a campaign log, and a no-login demo. The character, inventory and time-tracking features were **deleted in September 2025**; their UI entry points are disabled and the remaining character window calls an API that no longer exists. There are no tests, the lint script is broken under Next 16, there is no CI, and database migrations are git-ignored.

**What's wrong**, in order of importance:

1. **Security and secrecy.** A mass-assignment hole lets any user who creates a campaign perform arbitrary nested Prisma writes, including overwriting members' credentials (**Critical**). GM-only notes and unrevealed hexes are sent to players. Member emails are exposed to anyone with an invite link.
2. **The data model can't express Mausritter.** There are no attribute maxima, conditions don't occupy slots, 2-slot and light-armour placement are impossible, and settlements are global. Reference data exists in three diverging copies, and deleting a reference row cascades into deleting characters.
3. **Broken flows.** Player hex notes always fail (silently). Generating a settlement breaks the whole hex save. Fields can't be cleared. Random generators deviate from the SRD tables.
4. **Type safety is an illusion.** 2,256 generated schema files back 3 type imports; no request is validated at runtime; the frontend hand-copies ORM response shapes.

**Recommendation.** **Rebuild cleanly**, using the current app as a product reference and an explicit salvage list (verified SRD tables, hex art if licence-clean, map interaction patterns, dice integration). Target architecture: a **TypeScript monorepo** with a pure, fully tested **`rules` package**; a **`contracts` package** (Zod + oRPC, contract-first, typed errors, no codegen); a framework-free **`server` package** (procedures → services → repositories → role-based projections) with Drizzle on **PostgreSQL** and **Better Auth**; and **Next.js + React** (decided 2026‑11‑27) as the host and UI, with TanStack Query and notification-only live updates via a managed SSE channel (Upstash Realtime) on **Vercel**. The MVP is "run one real session": mice and inventory first, then the GM table and clock, then the hexcrawl with real fog of war.

**Done 2026‑11‑27:** the live app's campaign update endpoint (C1) is patched and deployed (`6c25c22`). **Still to do before the rebuild:** dump the production database.

## Documents

| # | Deliverable (from the brief) | Where |
|---|---|---|
| 1 | Executive summary | this file |
| 2 | Current project overview | [01-current-state.md](01-current-state.md) |
| 3 | Existing architecture and data-flow diagrams | [01 §4–6](01-current-state.md#4-runtime-architecture) |
| 4 | Technical audit with prioritized findings | [02-technical-audit.md](02-technical-audit.md) |
| 5 | Existing feature inventory | [01 §7](01-current-state.md#7-feature-inventory) |
| 6 | Mausritter ruleset coverage matrix (+ licensing) | [03-ruleset-coverage.md](03-ruleset-coverage.md) |
| 7 | Domain model and proposed boundaries | [04-domain-model.md](04-domain-model.md) |
| 8 | Rewrite strategy comparison and recommendation | [05 §1](05-strategy-and-architecture.md#1-rewrite-strategy) |
| 9 | Technology stack comparison | [05 §2](05-strategy-and-architecture.md#2-technology-options-for-the-record) |
| 10 | Recommended target architecture | [05 §3](05-strategy-and-architecture.md#3-target-architecture) |
| 11 | Proposed database and entity model | [04 §7](04-domain-model.md#7-proposed-data-model-postgresql) |
| 12 | End-to-end type-safety strategy | [06-type-safety.md](06-type-safety.md) |
| 13 | Map and procedural generation strategy | [07-maps-and-generation.md](07-maps-and-generation.md) |
| 14 | Multiplayer and synchronization strategy | [08-multiplayer.md](08-multiplayer.md) |
| 15 | UI/UX recommendations | [09-ux.md](09-ux.md) |
| 16 | Testing and quality strategy | [10 Part A](10-quality-and-ai-workflow.md#part-a--testing-and-quality-strategy) |
| 17 | AI-assisted development guidelines | [10 Part B](10-quality-and-ai-workflow.md#part-b--ai-assisted-development-guidelines) |
| 18 | Phased development roadmap | [11 §1–2](11-roadmap-and-backlog.md) |
| 19 | Prioritized implementation backlog | [11 §3](11-roadmap-and-backlog.md#3-prioritized-backlog) |
| 20 | Open questions and decisions | [12-open-questions.md](12-open-questions.md) |

**Evidence conventions:** **[V-exec]** verified by running a command, **[V-code]** verified by reading the code, **[Risk]** plausible but not demonstrated, **[Opinion]** architectural judgement. Rules statements cite the Mausritter SRD 2.3; anything the SRD does not cover is marked **Unverified** rather than filled in from memory.

## How the investigation was done

* Read every hand-written source file, the Prisma schema, seeds, configs, and the code deleted in `679d3ec` (via git history).
* Ran `tsc --noEmit` (passes), the repo's lint script (broken), ESLint with a temporary flat config kept outside the repo (14 errors, 14 warnings), and `prisma validate` (valid). Checked installed versions and unused dependencies. `next build` was not run because it needs a live database and writes build output.
* Traced journeys end to end: register → campaign → invite → join; GM hex edit; player hex note; dice roll.
* Compared all game tables and procedures against the local SRD 2.3 copy (`mausritter-srd-2.3.md` in the main checkout, git-ignored) and the online SRD; read the Third Party Licence page.
* Viewed the live landing and demo pages for the UX review (no sign-in, no data entered).
* Checked current framework facts: Next 16 removed `next lint`; Prisma 7 defaults to the TS-only client; Drizzle 1.0 was still RC in Oct 2026; Auth.js is maintained by the Better Auth team, which recommends Better Auth for new projects; oRPC supports contract-first definitions with typed errors, a Next.js route-handler setup and a TanStack Query integration; Vercel functions stream for at most 300 s (Hobby) / 800 s (Pro), so live updates need a broker; Upstash Realtime provides Zod-typed SSE over Redis streams for Next.js on Vercel; dnd-kit supports React 19 with keyboard DnD.

## Recommended direction and the decisions to make together

1. **Rebuild strategy** — clean rebuild with salvage (ADR 0001). *Your call:* confirm, or argue for a partial rewrite.
2. **Frontend framework** — **decided: Next.js + React** (Q-A1). Next is used as a host only: no domain logic in server components or server actions (ADR 0003).
3. **Persistence** — PostgreSQL + Drizzle, committed migrations, inventory as a validated JSONB document, reference data in code (Q-A2, ADRs 0005/0008).
4. **API contract** — oRPC contract-first with intent commands; no generic PATCH; no codegen (Q-A4).
5. **Hosting and realtime** — Vercel + Neon + Upstash Redis + Blob/R2; plan tier and budget (Q-A3); realtime provider validated in spike S-5 (ADR 0007).
6. **Scope and order of the MVP** — characters → table/clock → hexcrawl (Q-P2), and which house rules to support (Q-R4).
7. **Licensing** — product name, artwork provenance, attribution, and the official item card art (Q-L1…Q-L3).
8. **Rules gaps** — condition card definitions (Q-R1) and four interpretations (Q-R2).

## Proposed first milestone

**M1 — Walking skeleton + rules seed** (≈ 2 focused weeks): monorepo on a `rebuild` branch with CI/CD and Vercel previews; Postgres, Drizzle and migrations; Better Auth; oRPC contracts mounted in Next with a TanStack Query client; realtime notifications; design tokens and app shell; campaigns with expiring, revocable invites and live membership; the authorization matrix harness; and the inventory core of the rules package with property tests. Full acceptance criteria are in [11 §4](11-roadmap-and-backlog.md#4-proposed-first-implementation-milestone--m1-walking-skeleton--rules-seed).

**No implementation will start until you explicitly approve the direction and M1.**
