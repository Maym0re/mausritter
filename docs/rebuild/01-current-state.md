# 01 — Current project overview

> Scope: what the application *is* today, verified against the code at commit `714a33f` (branch `main`, last commit 2025‑12‑28).
> Evidence legend used throughout `docs/rebuild/`:
> **[V-exec]** verified by running a command · **[V-code]** verified by reading the code · **[Risk]** plausible but not demonstrated · **[Opinion]** architectural judgement.

## 1. Snapshot

| Aspect | Fact |
|---|---|
| Repository age | 177 commits, 2025‑07‑17 → 2025‑12‑28 [V-exec] |
| Hand-written source | ~7,000 lines of TS/TSX (incl. ~1,100 lines of SRD data tables and seeds); API layer ~1,100 lines; React components ~4,200 lines [V-exec] |
| Generated source | 2,256 files / ~40,500 lines / 9.2 MB of Zod schemas in `src/generated/zod`, **committed to git** [V-exec] |
| Tests | None. No test runner, no test files [V-exec] |
| CI | None in the repo (no `.github`, no `.gitlab-ci.yml`). Deployed to Vercel from the developer machine or Vercel's Git integration [V-exec] |
| Live deployment | `https://mausritter.vercel.app` (landing page + demo reachable without login) [V-exec] |
| Database | PostgreSQL on Neon through `@prisma/adapter-neon` [V-code] |
| Migrations | **Not in version control**: `/prisma/migrations` is in `.gitignore` (`.gitignore:45-46`). Neither the worktree nor the main checkout has a migrations folder [V-exec] |

## 2. Technology stack (installed versions) [V-exec]

| Layer | Package | Version | Notes |
|---|---|---|---|
| Framework | `next` | 16.1.1 | App Router, Turbopack dev server |
| UI | `react` / `react-dom` | 19.2.3 | Every page is a client component (`'use client'`) |
| Styling | `tailwindcss` | 4.1.18 | Utility classes inline, no design tokens beyond 2 CSS variables |
| Canvas | `konva` / `react-konva` | 10.0.12 / 19.2.1 | Hex map, markers, pasted images |
| Hex math | `honeycomb-grid` | 4.1.5 | Only used for axial→pixel conversion |
| 3D dice | `@3d-dice/dice-box` | 1.1.4 | WebGL/physics dice (BabylonJS + Ammo WASM) |
| Auth | `next-auth` | 4.24.13 | Credentials provider only, JWT sessions; Prisma adapter still wired |
| ORM | `prisma` / `@prisma/client` | 7.2.0 | Uses the legacy `prisma-client-js` generator + Neon driver adapter |
| Type generation | `prisma-zod-generator` | 2.1.2 | Runs on every `prisma generate` (also `postinstall`) |
| Validation | `zod` | 4.2.1 | Imported, but **never used to validate anything at runtime** [V-code] |
| Tooltips | `@radix-ui/react-tooltip` | 1.2.8 | Only Radix primitive in use |
| Unused | `canvas` (native node-canvas), `uuid`, `react-hook-form`, `react-icons` | — | Declared, never imported [V-exec] |
| Undeclared | `dotenv` | — | Imported by `prisma.config.ts:1`, not in `package.json` (resolved transitively) [V-exec] |

Two lockfiles coexist (`package-lock.json` and `pnpm-lock.yaml`); the README says pnpm.

## 3. Structure

```
prisma/
  schema.prisma          # 23 models/enums, PostgreSQL
  seed.ts                # seeds reference tables from src/types/* constants
  seedMapData.ts         # second, divergent seed (6 hex types incl. mountains/swamp)
src/
  app/
    layout.tsx           # providers: Toast → ContextMenu → Auth(SessionProvider) → AppHeader + ResponsiveGate
    page.tsx             # landing (anonymous) or campaign list (signed in)
    (pages)/login        # credentials sign-in / register
    (pages)/campaign     # campaign "table": hex map + dice + log + bottom menu
    (pages)/campaign/join/[id]  # invite acceptance
    (pages)/demo         # no-auth demo with hard-coded map
    api/                 # 13 route handlers (auth, campaigns, maps, cells, images, markers, dice rolls)
  components/            # dice layer, dice log, campaign modal, landing, ui/* (window, toast, tooltip, context menu, header)
  lib/                   # auth options, prisma client, mapUtils (random tables + hex helpers)
  types/                 # hand-written interfaces + SRD tables as TS constants + unused Zod schemas
  i18n/                  # en.ts dictionary + t()
  generated/zod/         # 2,256 generated files (3 imported)
public/                  # hex tiles, map pins, parallax art, demo images, dice assets (duplicated twice)
```

## 4. Runtime architecture

```mermaid
flowchart LR
  subgraph Browser
    P[Client pages<br/>'use client' everywhere]
    K[Konva stage<br/>HexGridCanvas 957 LOC]
    D[dice-box WebGL]
    LS[(localStorage<br/>dice prefs, allowMobile)]
  end
  subgraph Vercel["Vercel (serverless functions)"]
    NA[NextAuth v4<br/>JWT, credentials]
    RH[Route handlers /api/*<br/>manual checks, no validation]
    PC[PrismaClient<br/>+ Neon adapter]
  end
  DB[(Neon PostgreSQL)]
  P -- fetch JSON --> RH
  K -- fetch JSON --> RH
  P -- signIn / session --> NA
  RH -- getServerSession --> NA
  RH --> PC --> DB
  NA --> PC
  D -. "roll result (client-computed)" .-> RH
```

* There are **no server components that fetch data**, no server actions, no data-fetching library: every screen is `useEffect` + `fetch` + `useState` [V-code].
* The API is ad-hoc REST; request bodies are destructured from `await request.json()` with no schema, responses are raw Prisma objects (including `include`d relations) [V-code].
* Authorization is re-implemented inline in every handler (GM check via `campaign.gmId`, participant check via `players.some(...)`) [V-code].
* There is no real-time channel. "Live" dice-log updates are a browser-local `CustomEvent` (`src/components/DiceLogModal.tsx:38-48`), so other participants only see new rolls after pressing ↻ [V-code].

## 5. Data model as implemented

```mermaid
erDiagram
  User ||--o{ Campaign : "gm (CampaignOwner)"
  User ||--o{ CampaignPlayer : playerIn
  Campaign ||--o{ CampaignPlayer : players
  Campaign ||--o{ Character : characters
  User ||--o{ Character : owns
  Character }o--|| Background : "onDelete Cascade"
  Character }o--|| Birthsign : "onDelete Cascade"
  Character }o--|| Coat : "onDelete Cascade"
  Character }o--o{ Condition : "implicit M:N"
  Character ||--o{ InventoryItem : inventory
  Campaign ||--o| HexMap : hexMap
  Campaign ||--o| GameTime : gameTime
  Campaign }o--o| WeatherEntry : weatherEntry
  HexMap ||--o{ HexCell : cells
  HexMap ||--o{ MapImage : "images (base64 in DB)"
  HexMap ||--o{ MapMarker : markers
  HexCell }o--|| HexType : "global ref"
  HexCell }o--o| Landmark : "global ref"
  HexCell }o--o| LandmarkDetail : "global ref"
  HexCell }o--o| Settlement : "GLOBAL table, no campaignId"
  Campaign ||--o{ DiceRollLog : diceRolls
  DiceRollLog ||--o{ DiceRollEntry : entries
  User ||--o{ Account : "unused (no OAuth)"
  User ||--o{ Session : "unused (JWT)"
```

Reference data (hex types, landmarks, landmark details, backgrounds, birthsigns, coats, conditions, weather, seasonal events) exists **three times**: as TypeScript constants in `src/types/*.ts` (used by the UI), as database rows (needed only to satisfy foreign keys), and in `prisma/seedMapData.ts` with *different* content (adds `mountains`/`swamp`, uses different landmark-detail ids) [V-code].

## 6. Key user journeys traced end-to-end

### 6.1 Register → create campaign → invite → join [V-code]

```mermaid
sequenceDiagram
  actor GM
  actor Player
  participant UI as Next client pages
  participant API as /api/*
  participant DB
  GM->>UI: /login (register tab)
  UI->>API: POST /api/auth/register {name,email,password}
  API->>DB: findUnique(email) → create(user, bcrypt hash)
  UI->>API: signIn('credentials') → JWT cookie
  GM->>UI: Home → "Create campaign"
  UI->>API: POST /api/campaigns {name, description}
  API->>DB: tx: campaign + CampaignPlayer(GM) + HexMap + Settlement(global) + centre HexCell
  GM->>UI: ⋯ → "Invite" (copies /campaign/join/{campaignId})
  Player->>UI: open link (must be signed in)
  UI->>API: GET /api/campaigns/{id}  (non-participant gets name, GM, players incl. emails)
  Player->>UI: "Join"
  UI->>API: POST /api/campaigns/{id}/join
  API->>DB: create CampaignPlayer
```

The invite token *is* the campaign primary key: it cannot be revoked or expire, and anyone who has it can join.

### 6.2 GM edits a hex [V-code]

```mermaid
sequenceDiagram
  actor GM
  participant HW as HexWindow (form)
  participant HG as HexGridCanvas (state)
  participant API as PUT /api/maps/cells
  participant DB
  GM->>HW: change type/landmark/settlement, Save
  HW->>HG: onSave(Partial<HexData>) with full objects
  HG->>HG: optimistic merge into Map<key,HexData>
  HG->>API: {hexMapId,q,r,s, hexTypeId, landmarkId ?? old, settlementId ?? old, ...}
  API->>DB: upsert HexCell
  alt settlement was generated client-side (id "settlement_<Date.now()>")
    DB-->>API: FK violation (no such Settlement row)
    API-->>HG: 500
    HG->>HG: console.error only — UI keeps the unsaved state
  end
```

### 6.3 Player adds a note to a hex [V-code]

`HexGridCanvas.updateHexCell` always sends `hexTypeId`, `isRevealed`, `landmarkId`, … (`HexGridCanvas.tsx:265-281`). The server rejects any non-GM request where one of those is non-null (`src/app/api/maps/cells/route.ts:44-50`). **Every player note save fails with 403**, silently (`console.error('Failed update hex')`), while the optimistic UI shows it as saved.

### 6.4 Dice roll [V-code]

`FullscreenDiceLayer` rolls physics dice in the browser, normalises the library result, then `POST /api/campaigns/{id}/dice-rolls` with `{notation, total, rolls}`. The server stores whatever the client reports (it does not roll or recompute). Other participants see the roll only after refreshing the log window.

## 7. Feature inventory

| Feature | State | Evidence |
|---|---|---|
| Landing page with parallax art | ✅ Works | `src/components/LandingInfo.tsx` |
| Credentials registration / login | ✅ Works, minimal validation | `src/app/api/auth/register/route.ts`, `src/lib/auth.ts` |
| OAuth (GitHub/Google) | ❌ Removed in `679d3ec`; README still advertises it | `README.md` |
| Campaign list / create / rename / delete | ✅ Works | `src/app/page.tsx`, `src/app/api/campaigns/*` |
| Invite link + join | ⚠️ Works; no revocation/expiry; leaks emails | `src/app/(pages)/campaign/join/[id]/page.tsx` |
| Remove player / leave campaign / transfer GM | ❌ Missing | — |
| Hex map: pan/zoom, hover labels, hand-drawn tiles | ✅ Works | `HexGridCanvas.tsx` |
| Add hex next to existing (random SRD-ish content) | ⚠️ Only hex type persisted; landmark/detail/settlement are client-only until a later save | `HexGridCanvas.tsx:330-368` |
| Hex editor (type, landmark, detail, settlement, notes, GM notes, revealed) | ⚠️ Buggy: can't clear fields, generated settlement breaks save, settlement name/size edits not persisted | `HexWindow.tsx`, `HexGridCanvas.tsx:259-287` |
| Player hex notes | ❌ Always rejected (403) | §6.3 |
| "Revealed" / fog of war | ❌ Flag stored but not enforced: players receive and render every hex and every `masterNotes` | `src/app/api/maps/route.ts:34-48`, `HexGridCanvas.tsx:152,741` |
| Map markers (pins), max 20 | ✅ GM-only, works | `api/maps/markers/*` |
| Paste / drag-drop images on the map | ✅ GM-only; stored as base64 in Postgres | `CanvasImagesLayer.tsx`, `api/maps/images/*` |
| 3D dice roller with notation and colours | ✅ Works (client-side randomness) | `FullscreenDiceLayer.tsx` |
| Campaign dice log (last 50) | ⚠️ Works; not live for other users | `DiceLogModal.tsx` |
| Demo campaign (no login, nothing saved) | ✅ Works; separate code path via `demo` flags | `src/app/(pages)/demo/page.tsx` |
| Character manager window | ❌ Unreachable (button disabled, `showCharacters` never set) and calls deleted `/api/characters` | `campaign/page.tsx:23,133,166-173`, `CharacterManagerWindow.tsx:28,67` |
| Character generator, editor, inventory manager, time tracker | ❌ Deleted in `679d3ec` (≈2,700 lines incl. API) — still in git history | `git show 679d3ec^:src/lib/characterUtils.ts` |
| Time tracker window | ❌ Placeholder text "Work in progress..." and disabled button | `campaign/page.tsx:140-152` |
| Weather / season / seasonal events | ❌ Tables seeded, no API or UI (season shown on campaign card only) | `prisma/seed.ts`, `src/app/page.tsx:221` |
| i18n | ⚠️ English only; untyped string keys | `src/i18n` |
| Mobile | ❌ Blocked below 900 px by `ResponsiveGate` (user can bypass) | `src/components/ResponsiveGate.tsx` |

## 8. What the history tells us

* July–August 2025: campaign/character/inventory CRUD, "Inventory fix"/"Create character fix" commits.
* Late August–September 2025: map canvas, images, markers, dice, demo, landing page polish (≈40 commits on parallax alone).
* 2025‑09‑29 `679d3ec`: character API, editor, generator, inventory manager, time tracker and their utilities were deleted ("remove unused authentication providers and clean up code"). The schema and translations were left in place, so the character domain is now dead weight.
* 2025‑12‑28: dependency update only.

[Opinion] The project drifted towards visual polish of the map and landing page while the rules-heavy core (mice, inventory, time) was removed rather than fixed. That is a useful signal for the rebuild: the rules domain needs a structure that makes it cheap to get right and keep right.
