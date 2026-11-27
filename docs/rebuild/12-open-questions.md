# 12 — Open questions and decisions requiring your input

Each question lists my recommendation and the provisional assumption the other documents use. Answers become ADRs in `docs/adr/`.

## Architecture

| ID | Question | Recommendation | Provisional assumption | Why it matters |
|---|---|---|---|---|
| Q-A1 | Frontend: **Angular** or stay with **React**? | Angular ([05 §2](05-strategy-and-architecture.md#2-technology-options)) | Angular | Determines `apps/web`; everything else is framework-neutral |
| Q-A2 | ORM: **Drizzle** or **Prisma 7**? | Drizzle (0.x stable now, upgrade to 1.0 when GA) | Drizzle | Migration tooling, codegen step |
| Q-A3 | Hosting and monthly budget ceiling: managed container (Fly.io / Railway / Render) + Neon + R2, or a VPS? | Managed container + Neon + R2 | ≤ $15/month | SSE needs a long-running process |
| Q-A4 | RPC: **oRPC** contract-first or **tRPC**? | oRPC (validate in spike S-1) | oRPC | Contract package shape |
| Q-A5 | New repository, or a fresh folder/branch in this one? Keep old history? | New repository; archive this one read-only with a pointer | New repo | CI, issue tracking, AI context cleanliness |

## Product

| ID | Question | Recommendation | Provisional assumption |
|---|---|---|---|
| Q-P1 | Audience: your own group(s), or a public product for any Mausritter table? | Build for your table first, keep public-ready basics (privacy, rate limits, deletion) | Small public audience |
| Q-P2 | Build order: **characters first** or **map first**? | Characters first ([11 §1](11-roadmap-and-backlog.md#1-minimum-viable-product-we-can-run-one-real-session-with-it)) | Characters first |
| Q-P3 | Mostly in-person or remote play? | Design for both; in-person means phone-first sheets and optional physical dice entry | Both |
| Q-P4 | Languages: English only, or Russian (or others) too? | English at MVP, typed i18n keys from day one | EN only, i18n-ready |
| Q-P5 | Can players see each other's full sheets? | Yes (paper sheets are visible at the table), GM notes excluded | Yes |
| Q-P6 | Will the app ever be monetised (donations, paid tier)? | Decide before launch; the Third Party Licence allows commercial use with notices | Free |
| Q-P7 | Do you want the no-login demo in the MVP? | P2; it was effective as a showcase, but costs a second data path | P2 |

## Rules

| ID | Question | Notes |
|---|---|---|
| Q-R1 | **Condition definitions**: please provide the effect and clear requirement for each condition card (Exhausted, Frightened, Hungry, Injured, Drained, and any others such as Phobia) from your printed rulebook or cards. | The SRD 2.3 does not contain them; the current app's texts are unverified and partly contradictory ([03 §2.4](03-ruleset-coverage.md#24-conditions)) |
| Q-R2 | Interpretations to confirm: (a) long rest at full HP: player chooses which attribute gets d6? (b) Light armour as one card spanning off paw + one body slot? (c) Shield & jerkin from backgrounds = light armour (one item)? (d) Treat "Hireling: X" background results as hirelings, not items? | My proposed answers: (a) player chooses, (b) yes, (c) yes, (d) yes |
| Q-R3 | Canonical ruleset version: SRD 2.3 (2025‑06‑19). How should future SRD updates be handled? | Proposal: tables carry `source.version`; updates are reviewed diffs |
| Q-R4 | House rules your table uses today that the app should support from day one? | Becomes `campaign.settings` flags; keep the list short |

## Data and operations

| ID | Question | Recommendation |
|---|---|---|
| Q-D1 | Does the production database contain campaigns worth migrating? Roughly how many users? | If yes, add B-038 (one-off import of campaigns and hexes) |
| Q-D2 | During the rebuild, keep the old app online (patched C1, maybe demo-only) or take it down? | Patch C1 now and keep the demo online. **Approval needed before touching the old code.** |

## Licensing

| ID | Question | Notes |
|---|---|---|
| Q-L1 | Where do the parallax mice, hex tiles, map pins and demo images come from (self-made, commissioned, AI-generated, adapted from the rulebook)? | Anything derived from the book's illustrations must go; document provenance in `NOTICE.md` |
| Q-L2 | Product name. "Mausritter App" / "Mausritter Campaign Toolkit" may read as official. | Suggest an own name with "a companion for Mausritter" + required notices |
| Q-L3 | Use the official item card templates and art (explicitly allowed by the Third Party Licence) for the inventory? | Strong visual win; check the download's contents and terms |
| Q-L4 | Open-source the code? Under which licence? | Independent of SRD CC BY; keep SRD data attribution regardless |

## ADR seed list

| ADR | Title | Status |
|---|---|---|
| 0001 | Clean rebuild with salvage list | Proposed ([05 §1](05-strategy-and-architecture.md#1-rewrite-strategy)) |
| 0002 | pnpm monorepo, packages and dependency rules | Proposed |
| 0003 | Angular SPA for the web app | Depends on Q-A1 |
| 0004 | oRPC contract-first API with intent commands and typed errors | Depends on Q-A4 |
| 0005 | PostgreSQL + Drizzle, committed SQL migrations, inventory as JSONB document | Depends on Q-A2 |
| 0006 | Better Auth with DB-backed sessions | Proposed |
| 0007 | SSE notifications with in-memory bus; LISTEN/NOTIFY when scaling out | Proposed |
| 0008 | Reference data in code with source metadata; house rules as typed settings; SRD attribution | Proposed |
| 0009 | Randomness: seeded generation, server-authoritative shared rolls, manual entry first-class | Proposed |
