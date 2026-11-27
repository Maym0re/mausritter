# 03 — Mausritter ruleset analysis and coverage matrix

## 1. Sources and their authority

| Source | Status | Used for |
|---|---|---|
| **Mausritter SRD 2.3** (2025‑06‑19), local copy `../mausritter-srd-2.3.md` (git-ignored in this repo) and `https://mausritter.com/srd` | **Authoritative**, CC BY 4.0 | All rule statements below cite SRD sections |
| Mausritter Third Party Licence, `https://mausritter.com/third-party-licence` (read 2026‑11‑27) | Authoritative for licensing | §4 |
| Printed rulebook / condition cards | **Not available to this audit** | Condition effects and clear requirements. The SRD does *not* define per-condition effects. |
| The current application | **Not authoritative** | Only as a description of what exists |

Rules I could not verify are marked **Unverified**. I have not filled gaps from memory.

Classification used in the matrix:
**SRD-core** (player rules) · **SRD-GM** (GM rules and toolboxes) · **Optional** (SRD rules framed as optional, e.g. factions) · **App** (features the app adds that are not rules) · **House** (the app's own rule interpretations).

Automation recommendation:
**Automate** (app computes and applies) · **Assist** (app computes or proposes, a human confirms) · **Track** (app stores state, humans decide) · **Manual** (leave to the table; at most a reference page).

## 2. Coverage matrix

Status: ✅ Implemented correctly · 🟡 Partial · ❌ Missing · ⚠️ Implemented incorrectly · 🗑️ Existed but deleted (`679d3ec`) · ❓ Unclear/unverified

### 2.1 Making a mouse (SRD "Make a mouse")

| Mechanic | Class | Status | Notes | Recommend |
|---|---|---|---|---|
| Attributes: 3d6 keep two highest, in order | SRD-core | 🗑️ | `roll3d6KeepBest2` existed in deleted `characterUtils.ts`; correct | Automate |
| Swap any two attributes | SRD-core | ❌ | Never implemented | Assist (UI choice) |
| HP d6, pips d6, background by HP×pips | SRD-core | 🗑️ | Table `BACKGROUND_TABLE` in `src/types/character.ts` matches the SRD (36 rows) ✅; generator deleted | Automate |
| Starting gear: torches, rations, 2 background items, weapon **of choice** | SRD-core | 🗑️⚠️ | Deleted code picked a *random* weapon from 3 | Assist |
| Weak mouse: highest ≤ 9 → roll background **again**, take A or B; ≤ 7 → take both | SRD-core | 🗑️⚠️ | Deleted code took items from the *same* background row instead of re-rolling | Automate + choice |
| Birthsign d6, coat colour d6 + pattern d6, physical detail d66 | SRD-core | 🟡 | Tables present and correct; no generator reachable | Automate |
| Name | SRD-core ("choose") | 🗑️ | Deleted code had an app-specific name list | Assist (suggestions) |
| Instant generation like the official mouse generator | App | ❌ | — | P1 feature |

### 2.2 Inventory (SRD "Inventory")

| Mechanic | Class | Status | Notes | Recommend |
|---|---|---|---|---|
| 2 paw, 2 body, 6 pack slots | SRD-core | 🟡 | `SlotType` enum + `slotIndex`; no UI; logic deleted | Automate (layout) |
| Items of size 1 or 2 | SRD-core | 🟡⚠️ | `size` stored; overlap not prevented by the model | Automate (validation) |
| Body ↔ paw swap is a free action; pack retrieval costs an action in combat | SRD-core | ❌ | — | Manual (reference) |
| Light armour worn in off paw **and** one body slot; heavy armour in two body slots | SRD-core | ❌ | Unrepresentable (one `slotType` per item) | Automate (placement rules) |
| Ammunition carried in a body slot | SRD-core | ❌ | — | Assist (placement hint) |
| Conditions occupy inventory slots; duplicates allowed | SRD-core | ⚠️ | M:N relation, no slots, no duplicates | Automate |
| Encumbrance: more items/conditions than slots → can't run, Disadvantage on all saves | SRD-core | 🗑️ | Deleted `isEncumbered` | Automate (derived flag) |
| Usage dots (3 by default; electric lantern 6) | SRD-core | 🟡 | `usage/maxUsage` fields exist, no UI | Track |
| When to mark usage: weapons/armour/ammo after a fight on 4–6; light every 6 Turns; rations after a meal | SRD-core | ❌ | — | Assist ("roll usage for items used in this fight", torch timer) |
| Repair: 10% of cost per dot | SRD-core | ❌ | — | Assist (cost calc) |
| Pip purse: first 250 pips free, then 1 slot per 250 | SRD-core | ❌ | — | Automate (derived slot use) |
| Banking: 1% fee on withdrawal | SRD-core | ❌ | — | Assist (P2) |
| Weapons: improvised d6, light d6, medium d6/d8, heavy d10, light ranged d6, heavy ranged d8 | SRD-core | 🟡 | 3 sample weapons in `WEAPONS`; ranged missing | Automate (catalog) |
| Gear and prices list | SRD-core | 🟡 | Deleted `itemCatalog.ts` mixed SRD items with **invented** ones ("Healing Potion: d6+2 HP", "Rope") | Track (catalog from SRD only; homebrew flagged) |

### 2.3 How to play (SRD "How to play")

| Mechanic | Class | Status | Notes | Recommend |
|---|---|---|---|---|
| Save: d20 ≤ attribute | SRD-core | ❌ | Only a generic dice roller | Assist (one-tap save button using current attribute and encumbrance) |
| Advantage/Disadvantage: 2d20 lowest/highest | SRD-core | ❌ | — | Assist |
| Opposed saves: lowest successful roll wins | SRD-core | ❌ | — | Assist (P2) |
| Combat order: unsuspecting foes → attackers first, else DEX save | SRD-core | ❌ | — | Manual/Assist |
| Attacks always hit; impaired d4, enhanced d12; armour reduces damage | SRD-core | ❌ | — | Assist (damage roll helper) |
| Damage to HP then STR; STR save after STR damage; fail → critical damage → Injured + incapacitated | SRD-core | ❌ | — | **Assist** ("apply 5 damage" → app updates HP/STR, prompts the STR save, adds Injured on failure) |
| Untended incapacitated creature dies after 6 Turns | SRD-core | ❌ | — | Track (timer on GM clock) |
| STR 0 dead, DEX 0 can't move, WIL 0 insensible | SRD-core | ❌ | — | Automate (status) |
| Short rest (1 Turn, d6+1 HP), long rest (1 Watch, all HP; if full, d6 to an attribute), full rest (a week, restore attributes, remove most long-term conditions, ~20p) | SRD-core | 🗑️ | Deleted `performRest` picked the attribute **randomly** (SRD doesn't say random) and cleared conditions by substring matching | Assist |
| Time scales: Round, Turn (~10 min), Watch (36 Turns), 4 Watches/day | SRD-core | 🗑️⚠️ | Deleted `GameTimeManager` also assumed **10 Rounds = 1 Turn** and a **365-day year mapped to seasons**; neither is in the SRD | Track (clock) |
| Overland travel: 1 hex/Watch, difficult terrain 2 Watches | SRD-core | ❌ | — | Assist (P2) |
| Foraging: a Watch → d3 rations | SRD-core | ❌ | — | Assist |
| No Watch of rest in a day → Exhausted | SRD-GM | ❌ | — | Assist (reminder) |
| XP: 1 per pip of treasure brought to safety (split), 1 per 10 pips spent selflessly | SRD-core | ❌ | `xp` field only | Assist (treasure split calculator) |
| Levels: XP 1000/3000/6000/+5000; hit dice; grit 0/1/2/2/3 | SRD-core | ❌ | — | Automate (thresholds) |
| Level-up: d20 per attribute, raise by 1 if higher; roll HD, replace HP if higher else +1 | SRD-core | ❌ | — | Assist (guided level-up) |
| Grit: place conditions into grit space, ignored until cleared | SRD-core | ❌ | `grit` int only | Automate (grit slots) |

### 2.4 Conditions

The SRD names Exhausted, Frightened, Hungry, Injured and Drained, and says when they are gained:

* Hungry: no food for a day.
* Injured: on critical damage.
* Drained: on a failed WIL save after a miscast.
* Exhausted: from poor-weather travel or from going a day without a Watch of rest.
* Frightened: from spells, creatures and traps.

It also says conditions are usually cleared by a short, long or full rest. It does **not** give each condition's effect or exact clear requirement.

| Condition | App definition (`src/types/character.ts:191-227`) | Assessment |
|---|---|---|
| Injured | "Incapacitated until tended…"; clear "tended + short rest" | ⚠️ Conflates the SRD's *incapacitated* state (ends when tended + short rest) with the Injured condition. Card effect **Unverified**. |
| Exhausted | "Cannot run, Disadvantage on all saves"; clear long rest | ❓ The effect text copies the SRD's *Encumbrance* rule. **Unverified**. |
| Frightened | "WIL save to approach source"; clear short rest | ❓ **Unverified** |
| Hungry | "Disadvantage on STR saves"; clear "eat a meal" | ❓ **Unverified** |
| Drained | "Cannot cast spells"; clear long rest | ❓ **Unverified** |

**Action:** transcribe the effects and clear requirements from the printed condition cards (decision Q-R1 in [12-open-questions.md](12-open-questions.md)), paraphrasing the mechanics rather than copying book text (§4). Until then, the rebuild should model conditions as data with an editable effect text, so a correction is a data change.

### 2.5 Magic (SRD "Magic")

| Mechanic | Class | Status | Recommend |
|---|---|---|---|
| Spells are inventory items with usage dots | SRD-core | 🟡 (only as "Spell: X" strings in backgrounds) | Track |
| Casting: choose power ≤ remaining dots, roll power d6, each 4–6 marks usage, effect uses [DICE]/[SUM] | SRD-core | ❌ | **Automate** (deterministic, high value at the table) |
| Miscast: each 6 → d6 WIL damage, then WIL save or Drained | SRD-core | ❌ | Assist (prompt save) |
| Recharge requirement clears all dots | SRD-core | ❌ | Track (button + recharge text) |
| Spell list (2d8, 15 spells) | SRD-core | ❌ | Automate (loot roll), reference |
| Selling: d6×100p, depleted half | SRD-core | ❌ | Assist |

### 2.6 Recruiting help

| Mechanic | Class | Status | Recommend |
|---|---|---|---|
| Hirelings: WIL save or 20p to find; type table with number and wages; d6 HP, 2d6 attributes; **6 slots (2/2/2)** | SRD-core | ❌ (backgrounds' "Hireling: X" were turned into inventory items in deleted code ⚠️) | P2: hireling as a lightweight creature sheet owned by a mouse or the GM |
| Hireling morale (WIL save or flee), advancement | SRD-core | ❌ | Assist |
| Warbands (formation, upkeep 1000p/week, battles, casualties, ×20 equipment) | SRD-core | ❌ | P3 / Track |
| Constructions (dig rates, room costs, upkeep 1%/month) | SRD-core | ❌ | Manual / P3 calculator |

### 2.7 Running the game (SRD "Running Mausritter")

| Mechanic | Class | Status | Notes | Recommend |
|---|---|---|---|---|
| Luck roll X-in-6 | SRD-GM | ❌ | — | Assist (one button) |
| Turn tracker: one major action per Turn; encounter check every 3 Turns | SRD-GM | ❌ | `ENCOUNTER_FREQUENCIES` constant unused | **Automate** (turn counter → check prompts, torch usage) |
| Wilderness encounters: check at start of Morning and Evening Watch; d6: 1 encounter, 2 omen; d12 for hour | SRD-GM | ❌ | Constant says "every 2 watches", which roughly matches | Automate (prompt) |
| Area encounter tables (d6: 1–3 common, 4–5 uncommon, 6 dangerous) | SRD-GM | ❌ | — | Track (GM-authored custom tables) |
| Reaction 2d6 | SRD-GM | ❌ | — | Automate (button) |
| Morale for antagonists | SRD-GM | ❌ | — | Assist |
| Weather 2d6 per day by season; poor weather → STR save per travelling Watch or Exhausted | SRD-GM | 🟡 | `WEATHER_TABLES` matches the SRD exactly, including poor-weather flags ✅; seeded into the DB; no UI | Automate (daily roll) + Assist (save prompt) |
| Seasonal events d6 | SRD-GM | 🟡 | Text matches the SRD ✅; the app adds its own "effect" strings (House), e.g. "All travel requires STR save for a week" | Automate (roll); drop or flag house effects |
| Creatures (cat, centipede, crow, faerie, frog, ghost, mouse, owl, rat, snake, spider) with stat blocks and variant tables | SRD-GM | ❌ | — | Track (bestiary + quick NPC sheet), P2 |

### 2.8 Hexcrawl toolbox (SRD-GM)

| Step / table | Status | Notes | Recommend |
|---|---|---|---|
| 5×5 map of 1-mile hexes, friendly settlement in the centre | 🟡 | New campaigns get one centre hex with a placeholder settlement; the map grows hex by hex. No "generate whole hexcrawl". | Automate (generator) + manual edit |
| Hex type d6 (1–2 countryside, 3–4 forest, 5 river, 6 human town) | ✅ | `getRandomHexType` correct | Automate |
| Landmarks d20 per type | 🟡⚠️ | Data correct for all 4 types; the **generator only uses countryside and forest** (`mapUtils.ts:26-34`), so river/human-town hexes get none | Automate |
| Landmark detail: d6 group then d8 within group (1 = mouse settlement) | ⚠️ | Groups ignored; 2 → d6 index into the wrong slice; 3–6 → uniform over all 41 entries (`mapUtils.ts:36-45`) | Automate |
| "Mouse settlement…" detail → generate a settlement | ❌ | The app instead gives every new hex a 20 % settlement chance (House) | Automate per SRD |
| One-line hex description | ✅ | `customName`, `notes` | Track |
| Factions (pick 3–4; resources, goals with progress) | Optional | ❌ | P2/P3 Track |
| Adventure sites (2–4 landmarks), theme, rooms | SRD-GM | ❌ | P2 generator |
| Rumours d6 (1–3 true, 4–5 partial, 6 false) | SRD-GM | ❌ | P2 custom table |
| Starting adventure hook d6 | SRD-GM | ❌ | P2 |
| Blank player map; reveal as explored | SRD-GM | ⚠️ | `isRevealed` stored, not enforced (see audit H1) | **Automate** (server projection) |

### 2.9 Mouse settlements (SRD-GM)

| Table | Status | Notes |
|---|---|---|
| Size: 2d6 keep lowest | ✅ | `mapUtils.ts:48` |
| Governance: d6 + size, bands 2–3 / 4–5 / 6–7 / 8–9 / 10–11 / 12 | ⚠️ | Indexes one row per value, so 3 → "knight" instead of "elders" (`mapUtils.ts:51-65`) |
| Inhabitants, feature, industry, event: d20 each | 🟡⚠️ | Only entries 1–6 of each d20 table, uniformly |
| Cities have two features; towns and cities have two industries | ❌ | — |
| Name seeds: d12 ×2 from Start A/B, End A/B | 🟡 | Only columns A |
| Population | House | App invents numbers inside the SRD's size ranges (farm/crossroads are *families* in the SRD) |
| Taverns and inns (d12 name A/B, specialty) | ❌ | — |

### 2.10 Adventure site toolbox, treasure, useful tables (SRD-GM)

All ❌: site theme (history, ruination, denizens, secret), room stocking (type, creature, treasure), traps/obstacles/puzzles, treasure tables, magic swords and cursed swords, NPC mice tables (social position, birthsign, details), adventure seeds. All of them are pure data plus a roll procedure, which makes them cheap to implement well once a table engine exists (P2).

### 2.11 App-specific features (not rules)

| Feature | Status | Keep? |
|---|---|---|
| 3D dice with colours and notation | ✅ | Keep (portable library); make results server-authoritative for shared rolls |
| Dice log | 🟡 | Keep; make live; attach roll *purpose* (save vs STR, damage…) |
| Map markers and pasted images | ✅ | Keep as P2 "map annotations" with visibility |
| Demo campaign | ✅ | Keep as an in-browser sandbox that reuses the real store with a local repository |
| Landing parallax | ✅ | Keep only if the artwork's licence is confirmed (§4) |

## 3. What not to automate [Opinion]

Mausritter is rules-light by design. The SRD's GM advice includes "Rulings", "Create situations, not plots" and "Dice are dangerous. Clever plans don't need to roll". The app should remove **bookkeeping**, not **judgement**:

* **Do not** auto-resolve combat rounds, decide when a save is needed, or block actions because of encumbrance. Encumbrance is a *state* with consequences, not a prohibition.
* **Do** make the bookkeeping instant and visible: slots, usage dots, HP/attribute damage cascade, conditions, the clock and its triggers (torches, encounter checks, Exhausted reminders), weather, XP thresholds, spell casting.
* **Always** let the GM override any value, and let players edit their own sheet the way they would erase pencil. Record overrides in the log rather than preventing them.

## 4. Licensing

Facts (read 2026‑11‑27):

1. **SRD text is CC BY 4.0.** It may be copied, modified and used commercially **with attribution in a prominent location**: "This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams, and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence." (SRD "Terms of use").
2. **Book and illustrations outside the SRD are not covered.** They may not be copied or translated without permission.
3. **The Third Party Licence** allows free or commercial material based on Mausritter. It allows using and modifying the game rules and mechanics, referencing locations, creatures, characters and factions from the book, and using and modifying **the item card templates and item card art**. It forbids copying book art or text (except SRD uses), using Losing Games / Games Omnivorous / Mausritter logos, and implying the product is official. It requires two notices, on the product *and* on the site that promotes it: "[Product] is an independent production by [Author] and is not affiliated with Losing Games. It is published under the Mausritter Third Party Licence." and "Mausritter is copyright Losing Games." A "Compatible with Mausritter" logo is allowed.

Implications for the app:

| Item | Assessment |
|---|---|
| SRD tables reproduced in code (backgrounds, landmarks, settlements, weather, spells…) | Allowed. **Attribution missing today**; add it to the footer, About page and repository README. |
| Condition card effects | They are not in the SRD. Mechanics may be used and modified under the Third Party Licence, but the card text itself should be paraphrased, not copied. |
| Using the word "Mausritter" in the product name/title ("Mausritter App", "Mausritter Campaign Toolkit") | **Unclear.** The licence forbids the *logos* and implying official status; it doesn't explicitly address the name in a product title. A safer pattern is "<Own name> — a companion for Mausritter" plus the required notices (decision Q-L2). |
| Parallax mice artwork, hex tiles, map pins, demo images | **Provenance unknown.** If any of it is traced, copied or derived from the rulebook's illustrations, it must be removed. If it was commissioned or self-made, document that in `docs/assets-provenance.md` (decision Q-L1). |
| Item card art and templates | **Explicitly allowed**, so a strong option for an authentic-looking inventory. Verify which files the "Download" on the licence page contains (decision Q-L3). |
| Demo map content (mentions "Balthazar", a cat lord from the SRD, and "Honey in the Rafters", a separate published adventure) | Referencing book creatures is allowed. Content summarised from separately published adventures is not covered by the SRD; replace it with original demo content. |
| Fonts (Pirata One, Geist) | OFL, fine. |
| Dice assets from `@3d-dice/dice-box` | Library MIT; confirm the theme asset licence before redistributing a modified theme. |

[Opinion] Keep a single `LICENSES/NOTICE.md` and a `source` field on every data table (`{ doc: 'SRD 2.3', section: 'Hex contents' }`). It makes attribution auditable and lets you separate SRD data from house rules in the UI.
