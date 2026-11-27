# 04 — Domain model, boundaries and data model

Everything in this document is a **proposal** [Opinion], derived from the SRD ([03](03-ruleset-coverage.md)) and the audit ([02](02-technical-audit.md)), not from the current Prisma schema.

## 1. Domains

```mermaid
flowchart TB
  subgraph Pure["packages/rules — pure TypeScript, no I/O"]
    DICE[dice & rng]
    TABLES[SRD tables + table engine]
    MOUSE[mouse: creation, damage, rest, advancement]
    INV[inventory & conditions]
    MAGIC[magic: casting, recharge]
    TIME[time, weather, encounters]
    HEX[hex coords & generation]
    SETTLE[settlement & site generators]
  end
  subgraph Server["packages/server — modules (one folder each), mounted by Next.js route handlers"]
    ID[identity<br/>Better Auth]
    CAMP[campaigns<br/>membership, invites, policy]
    CHR[characters]
    WORLD[world<br/>maps, hexes, settlements, annotations]
    PLAY[play<br/>clock, weather, log, rolls]
    NOTES[notes & handouts]
    RT[realtime<br/>SSE fan-out]
  end
  CHR --> MOUSE & INV & MAGIC
  WORLD --> HEX & SETTLE & TABLES
  PLAY --> TIME & DICE
  CHR & WORLD & PLAY & NOTES --> CAMP
  CAMP --> ID
  CHR & WORLD & PLAY & NOTES -. publish .-> RT
```

| Domain | Responsibility | Owns | Does **not** own |
|---|---|---|---|
| **Identity** | Accounts, sessions, OAuth | user, session, account | Anything game-related |
| **Campaigns** | The "table": who plays, in what role | campaign, membership, invite; **the permission policy** | World content, characters |
| **Characters** | Player mice, hirelings and NPC sheets as state machines driven by rules | character (incl. inventory document) | Rules themselves (delegates to `rules`) |
| **World** | The GM's hexcrawl: maps, hexes, settlements, sites, annotations, visibility | hex_map, hex, settlement, site, map_object, asset | Clock/time |
| **Play** | What happens at the table: clock, weather of the day, encounter checks, shared rolls, session log | campaign clock fields, campaign_log, game_session | Character state (calls the Characters module) |
| **Notes** | Prepared text and handouts with per-recipient visibility | note | — |
| **Rules** (package) | Deterministic game logic and SRD data | functions + tables | Persistence, permissions, HTTP |

**Inventory is not its own domain.** Its invariants (slot occupancy, conditions in slots, encumbrance, grit) all involve the character, and it is always read and written together with the character. It lives inside the Character aggregate.

**Procedural generation is not its own domain either.** Generators are pure functions in `rules`. The World module decides what to persist.

## 2. A framework-independent rules package — yes

Reasons:

1. **The rules are the product.** They must be right, and testable without a browser or a database.
2. **The same logic runs on both sides.** The client uses it for instant feedback (e.g. "this item doesn't fit there"), the server for authority.
3. **AI-friendliness.** Pure functions with explicit inputs and outputs are the easiest code for an assistant to change safely under tests.

Design rules for `packages/rules`:

* No imports from frameworks, the DB, `fetch`, `Date.now()` or `Math.random()`. Time and randomness are parameters.
* Functions return **new state plus events/prompts**; they never perform I/O:

```ts
// packages/rules/src/mouse/damage.ts
export type DamageOutcome = {
  mouse: MouseState;
  events: RuleEvent[];          // e.g. { type: 'hp-lost', amount: 3 }, { type: 'str-lost', amount: 2 }
  prompts: RulePrompt[];        // e.g. { type: 'save', attribute: 'STR', reason: 'str-damage' }
};
export function applyDamage(mouse: MouseState, amount: number, opts?: { ignoreArmour?: boolean }): DamageOutcome;

// Resolving the prompt is a separate call, after a human (or an authoritative roll) supplies the result:
export function resolveStrSaveAfterDamage(mouse: MouseState, roll: D20Result): DamageOutcome; // fail → Injured + incapacitated
```

* **Prompts instead of auto-rolls.** The app proposes, the table disposes. The same function serves an "app rolls for me" mode (server supplies the roll) and a "I rolled physical dice" mode (player enters the number).
* Errors are values: `Result<T, RuleError>` with a discriminated `code`, so the server and the UI can map them to typed API errors and messages.

## 3. Hard invariants vs. soft rules

This distinction is what makes GM overrides possible without over-engineering.

| Kind | Enforced where | Examples | Override |
|---|---|---|---|
| **Structural invariants** (the data would be meaningless otherwise) | Server, always; also client for UX | an entry occupies distinct, existing slots; a slot holds at most one entry; `0 ≤ usage ≤ maxUsage`; `current ≥ 0`; condition entries occupy exactly 1 slot; ids unique | Never |
| **Permission rules** | Server, always | only the owner or GM edits a mouse; only the GM sees `gmNotes` and unrevealed hexes | Never (roles change via membership) |
| **Game rules** (soft) | Computed and displayed, not blocking | encumbrance; "heavy weapon should be in both paws to be wielded"; `current ≤ max` for attributes; level matches XP | GM: always. Player: on their own sheet (like erasing pencil). Overrides are logged. |
| **Procedures** | Rules functions invoked by explicit commands | apply damage, rest, cast spell, level up, advance clock | They are opt-in. Editing a value directly is always possible. |

[Opinion] Don't build a generic "rule toggle" engine. Represent house rules as a small typed `campaign.settings` object (e.g. `{ autoTorchUsage: boolean, partyReveal: 'per-hex' | 'manual' }`) and add a flag only when a real table asks for it.

## 4. Persisted vs. derived

| Value | Persist? | Why |
|---|---|---|
| STR/DEX/WIL **max** and **current** | Persist both | Damage lowers current; full rest restores to max; level-up raises max |
| HP max and current | Persist both | |
| Pips, XP, level | Persist | Level is persisted because level-up is a procedure with random outcomes (HP roll); "level-up available" is derived from XP |
| Grit capacity | **Derive** from level (0/1/2/2/3) | The current `grit` column is redundant |
| Encumbrance, free slots, save targets | **Derive** | |
| Status (`active`, `incapacitated`, `dead`, `retired`) | Persist | Incapacitation has a timer and ends via a procedure; death is a narrative decision |
| Inventory placement and usage | Persist (one JSONB document) | |
| Campaign clock | Persist one integer `elapsedTurns` (plus `rounds` while in combat) | Watch, day and "turns until next encounter check" are derived. Season is **persisted separately** (the SRD defines no calendar length) |
| Weather of the day | Persist (rolled once per day, visible to all) | |
| Generated world content | Persist the **result** and the seed | Results must survive table/data corrections; the seed enables "reroll with the same seed" and bug reproduction |

## 5. Randomness

* `packages/rules/src/dice/rng.ts` exposes `interface Rng { nextUint32(): number }` with two implementations: a **seeded PRNG** (e.g. sfc32 or `pure-rand`, deterministic, for generation and tests) and a **crypto RNG** (`crypto.getRandomValues`, for authoritative table rolls).
* Every roll function takes an `Rng`. Tests inject a seeded or scripted RNG ("next d6 returns 4") for exact assertions.
* **Generation:** `generateHexcrawl({ seed, ... })` is reproducible. Per-hex rerolls derive a sub-seed (`hash(seed, q, r, field, rerollCount)`) so rerolling one hex doesn't reshuffle the rest.
* **Shared table rolls** (dice log, saves "rolled by the app") are rolled **on the server** with crypto RNG and broadcast. The 3D dice animate *after* the result arrives. Whether `@3d-dice/dice-box` can display a predetermined result is **unverified** (spike S-2 in the roadmap). The fallback is an animation followed by showing the server's number.
* "I rolled real dice" stays first-class: the user types the result, which is logged with `source: 'manual'`.

## 6. Concurrency

The table has one GM and 2–5 players. Writes are low-frequency and mostly to different aggregates (each player edits their own mouse). Strategy:

1. **Intent commands, applied to the latest state inside a transaction with a row lock** (`SELECT … FOR UPDATE`): `applyDamage`, `moveInventoryEntry`, `markUsage`, `revealHex`, `advanceClock`. They are validated against current state, so two concurrent commands on the same mouse serialize safely and rarely conflict.
2. **Optimistic concurrency** (`version` column, `expectedVersion` in the command) only for *set-style* edits of free text or many fields at once (edit hex notes, edit mouse details), where silently overwriting someone else's text would be wrong. On mismatch the API returns `VERSION_CONFLICT` with the current state.
3. Each successful command bumps `version` and publishes a `{type, id, version}` event (see [08-multiplayer.md](08-multiplayer.md)).

No CRDTs and no event sourcing: nothing here justifies them. A plain append-only `campaign_log` gives the audit trail and session recap.

## 7. Proposed data model (PostgreSQL)

```mermaid
erDiagram
  user ||--o{ campaign_member : "is member"
  campaign ||--o{ campaign_member : has
  campaign ||--o{ campaign_invite : has
  campaign ||--o{ character : has
  user |o--o{ character : "owns (null = GM-controlled)"
  campaign ||--o{ hex_map : has
  hex_map ||--o{ hex : has
  campaign ||--o{ settlement : has
  hex }o--o| settlement : "located at"
  campaign ||--o{ site : "adventure sites"
  hex }o--o| site : "located at"
  hex_map ||--o{ map_object : "markers, images, labels"
  campaign ||--o{ asset : "uploaded files"
  map_object }o--o| asset : uses
  campaign ||--o{ campaign_log : "rolls, events"
  campaign ||--o{ note : has
  campaign ||--o{ custom_table : "encounters, rumours"
  campaign ||--o{ game_session : "P2"
```

### 7.1 Tables (MVP columns; P2 additions marked)

```text
-- Identity: managed by Better Auth (user, session, account, verification). Don't hand-edit.

campaign(
  id uuid pk, name text not null check(length<=80), description text check(length<=2000),
  season season_enum not null default 'spring',
  elapsed_turns int not null default 0, combat_rounds int null,           -- clock
  weather_day int null, weather_key text null,                            -- weather rolled for day N
  settings jsonb not null default '{}',                                   -- typed house-rule flags
  created_by uuid fk user, created_at, updated_at, version int not null default 0)

campaign_member(campaign_id fk cascade, user_id fk cascade, role member_role ('gm'|'player'),
  display_name text null, joined_at, primary key(campaign_id, user_id))
  -- invariant: ≥1 gm per campaign (enforced in the service; partial unique index if a single GM is required)

campaign_invite(id uuid pk, campaign_id fk cascade, token_hash text unique, role member_role,
  expires_at timestamptz, max_uses int null, uses int default 0, revoked_at timestamptz null, created_by fk user)

character(
  id uuid pk, campaign_id fk cascade, owner_user_id fk user null,        -- null = GM-controlled NPC/hireling
  kind character_kind ('mouse'|'hireling'|'npc'), status ('active'|'incapacitated'|'dead'|'retired'),
  name text, background_key text null, birthsign_key text null, coat_color text null, coat_pattern text null,
  physical_detail text null, disposition text null,
  str_max smallint, str smallint, dex_max smallint, dex smallint, wil_max smallint, wil smallint,
  hp_max smallint, hp smallint, pips int, xp int, level smallint,
  incapacitated_at_turn int null,                                         -- for the 6-Turn death timer
  inventory jsonb not null,                                               -- InventoryDocument, validated by rules schema
  notes text, gm_notes text,                                              -- gm_notes never sent to players
  version int not null default 0, created_at, updated_at,
  check (str >= 0 and dex >= 0 and wil >= 0 and hp >= 0))
  index (campaign_id)

hex_map(id uuid pk, campaign_id fk cascade, name text, seed text null, layout ('flat'|'pointy') default 'flat',
  version int, created_at, updated_at)

hex(map_id fk cascade, q int, r int, primary key(map_id, q, r),
  terrain terrain_enum ('countryside'|'forest'|'river'|'human_town'|custom text?),
  name text null, landmark_key text null, landmark_text text null,      -- key = SRD row, text = override/custom
  detail_key text null, detail_text text null,
  settlement_id fk settlement null, site_id fk site null,
  revealed boolean not null default false,
  player_notes text not null default '', gm_notes text not null default '',
  version int, updated_at)

settlement(id uuid pk, campaign_id fk cascade, name text, size settlement_size,
  governance_key text, inhabitants text[], features text[], industries text[], event text,
  tavern jsonb null, notes text, gm_notes text, version int)

site(id uuid pk, campaign_id fk cascade, name text, theme jsonb, notes text, gm_notes text)   -- P2 details

map_object(id uuid pk, map_id fk cascade, type ('marker'|'image'|'label'), x real, y real, z int,
  w real null, h real null, asset_id fk asset null, icon_key text null, text text null,
  visibility ('gm'|'all') not null default 'gm')                           -- P2

asset(id uuid pk, campaign_id fk cascade, storage_key text, mime text, bytes int, width int, height int,
  created_by fk user, created_at)                                          -- bytes live in object storage

campaign_log(id bigserial pk, campaign_id fk cascade, at timestamptz, actor_user_id fk user null,
  character_id fk character null, type text, payload jsonb, visibility ('all'|'gm') default 'all')
  index (campaign_id, id)                                                  -- doubles as SSE resume cursor

note(id uuid pk, campaign_id fk cascade, author_id fk user, title text, body text,
  visibility ('gm'|'party'|'members'), member_ids uuid[] null, linked_type text null, linked_id uuid null)

custom_table(id uuid pk, campaign_id fk cascade, kind ('encounter'|'rumour'|'other'), name text,
  die text, entries jsonb)                                                  -- P2
```

### 7.2 Why these choices

| Decision | Rationale | Alternative considered |
|---|---|---|
| **Reference data (SRD tables, item catalog, conditions) lives in code**, not DB rows; rows store `*_key` plus optional text overrides | Single source of truth, versioned with the code, testable, no seeding drift, no FK cascade hazards (H7). Custom content is stored as text on the row or in `custom_table`. | DB reference tables (current approach): caused triplication and cascade bugs |
| **Inventory as one JSONB document on `character`** | Small (≤ ~12 entries), always loaded and saved whole, invariant-heavy across entries; lock one row, validate, write. Transfers between mice are a two-row transaction. | `inventory_entry` rows: more joins, invariants spread across rows, the unique-slot index can't express 2-slot items anyway |
| **Explicit columns for attributes/HP** rather than JSONB | Queryable for the GM dashboard, check constraints, trivial to index | Whole sheet as JSONB: weaker constraints |
| **`campaign_log` as the single append-only stream** | Dice log, rule events and session recap share one table; the `bigserial` id is a natural SSE `Last-Event-ID` | Separate dice tables (current), full event sourcing (overkill) |
| **Settlements, sites, notes campaign-scoped** | Data isolation between games | Global settlement table (current, buggy) |
| **Assets in object storage** | Keeps Postgres small; CDN delivery | base64 in DB (current) |
| **Drop `s` coordinate** | `s = -q - r`, derived | — |
| **Committed SQL migrations** | Reproducibility | `db push` + ignored folder (current) |

### 7.3 The inventory document

```ts
// packages/rules/src/inventory/model.ts
export const SLOT_IDS = ['mainPaw', 'offPaw', 'body1', 'body2',
  'pack1', 'pack2', 'pack3', 'pack4', 'pack5', 'pack6'] as const;
export type SlotId = (typeof SLOT_IDS)[number];
export type GritSlotId = `grit${1 | 2 | 3}`;

export type ItemEntry = {
  id: EntryId; kind: 'item';
  catalogKey?: string;                 // e.g. 'weapon.medium', 'gear.torches' — SRD catalog in code
  name: string; category: 'weapon' | 'armour' | 'ammo' | 'light' | 'ration' | 'spell' | 'gear' | 'treasure' | 'other';
  size: 1 | 2;
  usage: number; maxUsage: number;      // 3 by default, 6 for electric lantern
  damage?: 'd4' | 'd6' | 'd6/d8' | 'd8' | 'd10'; armour?: number;
  spellKey?: string;                    // for category 'spell'
  value?: number; notes?: string;
  slots: SlotId[];                      // [] = carried but unslotted → contributes to encumbrance
};
export type ConditionEntry = {
  id: EntryId; kind: 'condition'; conditionKey: ConditionKey | 'custom'; label?: string;
  slots: [SlotId] | [GritSlotId] | [];  // in a normal slot, in grit, or overflowing
};
export type InventoryEntry = ItemEntry | ConditionEntry;
export type InventoryDocument = { schemaVersion: 1; entries: InventoryEntry[] };
```

Derived helpers: `occupancy(doc)`, `isEncumbered(doc, pips)`, `freeSlots(doc)`, `wielded(doc)`, `wornArmour(doc)`, `gritCapacity(level)`. The pip-purse rule (first 250 pips free, then a slot per 250) is computed from `character.pips`, not stored as fake items. `schemaVersion` allows lazy, tested upgrades of stored documents.

### 7.4 Hirelings and NPCs

The same `character` table with `kind = 'hireling'` (6 slots: 2 paw, 2 body, 2 pack, which the rules package parameterises via a `SlotLayout`) and `owner_user_id` of the employing player, or null for the GM. This avoids a second sheet model. Warbands (P3) can reuse it with a `scale: 'warband'` flag.

## 8. Permission policy (single module, unit-tested)

```ts
// packages/server/src/modules/campaigns/policy.ts
export const can = {
  viewCampaign: (m: Member | null) => m !== null,
  editCampaign: (m) => m?.role === 'gm',
  viewCharacter: (m, c) => m !== null,                      // the party sees each other's sheets (house rule-able)
  viewCharacterGmNotes: (m) => m?.role === 'gm',
  editCharacter: (m, c) => m?.role === 'gm' || c.ownerUserId === m?.userId,
  viewHex: (m, h) => m?.role === 'gm' || h.revealed,
  editHex: (m) => m?.role === 'gm',
  editHexPlayerNotes: (m, h) => m !== null && (m.role === 'gm' || h.revealed),
} satisfies Record<string, (...args: any[]) => boolean>;
```

Every query that returns data to a client goes through a **projection** (`toPlayerHexDto`, `toGmHexDto`) chosen by role. GM-only fields are never selected into player DTOs. A test matrix (role × endpoint) enforces this ([10-quality-and-ai-workflow.md](10-quality-and-ai-workflow.md)).

## 9. Glossary seed (becomes `docs/glossary.md`)

| Term | Meaning in code |
|---|---|
| Mouse | A player character (`character.kind = 'mouse'`) |
| Pips | Currency; `character.pips` |
| Paw / body / pack slot | `SlotId` groups |
| Usage (dots) | `usage/maxUsage` on an item entry |
| Condition | A negative effect occupying a slot (`ConditionEntry`) |
| Grit | Level-derived capacity to park conditions (`GritSlotId`) |
| Turn / Watch / Round | Clock units; 1 Watch = 36 Turns; 4 Watches = 1 day |
| Save | d20 ≤ attribute; `rollSave()` |
| Luck roll | X-in-6 |
| Critical damage | STR save failed after STR damage → Injured + incapacitated |
| Hexcrawl | `hex_map` of 1-mile hexes |
| Landmark / landmark detail | SRD hex content tables |
| Adventure site | `site` |
| GM / player | `campaign_member.role` |
