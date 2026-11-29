# Playtest issue tracker

Findings from the multi-session playtest (see [README](README.md)). Every confirmed finding was observed through the real UI in the playtest harness. The evidence files (metrics, rolls, failures and console errors) live in `apps/web/.data/playtest/` and are not committed.

**Severity:**

- **P0:** data loss, security, blocked campaign.
- **P1:** important gameplay broken, missing or very inconvenient.
- **P2:** noticeable friction.
- **P3:** polish.

**Kind:** bug · usability · rules · missing feature · proposal · hypothesis.

## Summary

| ID     | Sev | Kind            | Title                                                                                | Status                                        |
| ------ | --- | --------------- | ------------------------------------------------------------------------------------ | --------------------------------------------- |
| PT-001 | P1  | bug             | Saving one site room wipes unsaved notes typed in the other rooms                    | Fixed, verified (E2E j, replay)               |
| PT-002 | P1  | bug             | The GM's card pops up again on every page load, blocking players                     | Fixed, verified (E2E w, replay)               |
| PT-003 | P2  | bug             | Faction notes (and hex inspector, site encounter table) lose typing on any change    | Fixed, verified (replay)                      |
| PT-004 | P1  | missing feature | No way to hand an item to another mouse                                              | Fixed, verified (integration, E2E aa)         |
| PT-005 | P2  | missing feature | Spells that aren't in the SRD (adventure spells) can't be added as spell tablets     | Open: proposal                                |
| PT-006 | P2  | usability/a11y  | The three save buttons are all named "Save"                                          | Fixed, verified (replay)                      |
| PT-007 | P2  | usability       | A failed save gives no quick way to add the condition it brings                      | Fixed, verified (replay)                      |
| PT-008 | P2  | usability/rules | No damage roll on weapons; nothing tells a D&D player that attacks always hit        | Fixed, verified (E2E aa, replay)              |
| PT-009 | P3  | usability       | Log repeats a made-up creature's name: "Cursed bee enters the fray (Cursed bee)"     | Fixed, verified (unit)                        |
| PT-010 | P3  | visual          | On a phone the empty portrait fills the top of the sheet                             | Fixed (smaller on phones), not re-shot        |
| PT-011 | —   | hypothesis      | Faction rolls missing from the GM's log                                              | Not a bug (they are there; probe mistake)     |
| PT-012 | P2  | missing feature | A custom condition (a curse) can't say what it does or how to clear it               | Fixed, verified (integration, replay)         |
| PT-013 | P3  | bug             | Every page load logs a 404 for the missing favicon                                   | Fixed, verified (no console errors in replay) |
| PT-014 | P2  | usability       | Poor-weather STR saves are announced in the log, but nobody is prompted to roll them | Fixed, verified (E2E ab)                      |
| PT-015 | P2  | usability       | GM tools are a row of buttons on the campaign page only; switching costs a page each | Fixed, verified (E2E ab)                      |
| PT-016 | P3  | usability       | Creatures made during prep show as "in play" on the table at once                    | Open: proposal                                |
| PT-017 | P3  | usability       | A recap repeats its own header, and names unnamed hexes "hex 1,-1"                   | Open                                          |
| PT-018 | P2  | missing feature | Factions have no relationships, territory or links to places and NPCs                | Open: proposal                                |
| PT-019 | P3  | usability       | The custom creature form has no "wants" or abilities fields                          | Open                                          |
| PT-020 | P2  | missing feature | No item storage in banks (SRD allows it)                                             | Open (noted in docs/rules/purse.md)           |

## Details

### PT-001: saving one site room wipes the other rooms' unsaved notes (P1, bug)

- **Context:** prep, Alex rewriting the 9 generated rooms of "The Cursed Sunflower" into the adventure's areas.
- **Steps:**
  1. Open a site with several rooms.
  2. Type notes into Room 2 without saving.
  3. Type notes into Room 1 and click Save notes.
- **Expected:** Room 2 keeps its text.
- **Actual:** every room card remounts, because the cards were keyed by the site's version, and Room 2's text is gone. The same happens when any other change to the site arrives live.
- **Impact:** silent loss of GM prep. Alex had to save each room and wait before touching the next: 9 save-and-wait cycles.
- **Cause:** `apps/web/src/features/sites/site-page.tsx` had `key={`${index}:${s.version}`}` on the room cards and `key={`enc:${s.version}`}` on the encounter table.
- **Fix:** a shared `useDraft` hook (`apps/web/src/shared/use-draft.ts`). Unsaved fields keep the user's text; untouched fields follow the server. The version keys are gone.
- **Tests:** E2E journey (j) types into Room 2, saves Room 1, and checks Room 2 kept its text. The replay wrote 3 rooms back to back without waiting.

### PT-002: the GM's card pops up again on every page load (P1, bug)

- **Context:** session 2. Alex showed the sugar cultist; afterwards every player navigation or reload reopened the modal.
- **Actual:** every click Daniel, Emma and Robin made after a navigation landed on the modal backdrop. Five of their steps in session 2 failed for this reason, and the card returned for everyone in session 3.
- **Evidence:** `apps/web/.data/playtest/screens/evidence-PT-card-dialog-reopens.png` (private evidence folder) and `docs/playtest/screenshots/s3-emma-recaps-phone.png`.
- **Cause:** "closed" was remembered in memory only (`shown-card-dialog.tsx`).
- **Fix:** the closed card id is remembered in `localStorage` per campaign, so a card pops up once per player and per device.
- **Tests:** E2E (w) reloads after closing and expects no dialog. The replay checks three page loads.

### PT-003: faction notes, the hex inspector and the encounter table lose typing (P2, bug)

- **Context:** session 3. Alex clicked "The mice interfered" on the bee court, then typed its notes. The version bump remounted the form and the typing was lost, so Save notes stayed disabled.
- **Cause:** the same pattern as PT-001:
  - `factions-page.tsx` keyed the notes form by version;
  - `map-page.tsx` keyed the hex inspector by `hex:version`. A player saving party notes, or a reveal, would wipe the GM's half-typed GM notes.
- **Fix:** `useDraft` in all three. The hex inspector now merges field by field: the GM's unsaved fields stay, others refresh.
- **Tests:** the replay interferes twice around typing and checks the notes remain.

### PT-004: no way to hand an item to another mouse (P1, missing feature)

- **Context:** session 2 onward. Robin wanted to pass the bee-sting dagger to Daniel.
- **Actual:** no control for it. The workaround (the GM deletes the item and re-adds it on the other sheet) took 6 interactions and 4 page transitions, and loses usage dots and notes.
- **Fix:** rule INV-GIVE-1 (app convention), `giveEntry` in `packages/rules`, `character.giveEntry` command, and "Give to" in the item panel.
  - The item keeps its usage and notes, and lands in the receiver's first free slot, or is carried without a slot.
  - Conditions can't be handed over.
  - A player can't reach creature sheets; a GM can arm them, and the log line for that is GM-only.
- **Tests:** rules unit tests; integration `give-item.test.ts` (authorisation matrix); E2E (aa); replay.
- **After:** 3 interactions, 0 transitions.

### PT-005: adventure spells can't be added (P2, missing feature, open)

The spell picker lists only SRD spells, so the module's Toffee, Pollen cloud and similar can't be spell tablets with power and recharge. The workaround is an item named after the spell, without charges.

**Proposal:** a "custom spell" option with name, effect, recharge text and dice, stored on the item like `spellKey`. Medium effort, worth it only if tables use homebrew spells often.

### PT-006: unlabeled save buttons (P2, accessibility)

Three buttons were all named "Save", so a screen reader couldn't tell STR, DEX and WIL apart. They now read "STR save", "DEX save" and "WIL save" (`character-sheet.tsx`).

### PT-007: a failed save doesn't offer its condition (P2, usability)

- **Context:** session 2. Both mice failed the poor-weather STR save; the log says to gain Exhausted, and nobody added it.
- **Fix:** after a failed save, the sheet offers "Failed: add a condition?" with a picker (Exhausted, Frightened, Hungry, Injured, Drained) and one button. Nothing is added automatically: the GM decides.

### PT-008: no damage roll on weapons (P2, usability/rules)

- **Context:** session 1. Daniel looked for an attack button (0 found) and had to find the campaign page's dice roller and type `d8`.
- **Fix:** a weapon's item panel says "Attacks always hit in Mausritter: roll the weapon's die for damage" and offers "Roll d6", or "Roll d6 (one paw)" and "Roll d8 (both paws)" for medium weapons. The result shows in the panel and goes to the shared log as "Thorne: Sword".

### PT-009: doubled creature name in the log (P3)

When a creature's name equals its kind, the log now says "Cursed bee enters the fray". Covered by a unit test.

### PT-010: phone portrait placeholder (P3)

The empty portrait (144 px wide) pushed the name and scores below the first screen on a 390 px phone. It is now 96 px on phones and unchanged on larger screens. Not re-screenshotted.

### PT-011: faction rolls in the GM's log (not a bug)

The session-3 probe searched the wrong text. Session 4 confirmed the lines "… works towards …" are in the GM's log.

### PT-012: custom conditions can't explain themselves (P2, missing feature)

- **Context:** sessions 3–4. Emma got the curse "Empty dreams" and opened it: the panel showed only the name and slot controls.
- **Fix:** optional notes ("What it does": effect and how to clear it) on custom conditions, shown in the panel.
- **Not fixed:** SRD conditions still show no card text, because the card texts aren't in the SRD (open question Q-R1).

### PT-013: favicon 404 (P3)

Chrome requests `/favicon.ico` on every load and the app had none. Added `apps/web/src/app/icon.svg`; Next.js links it.

A console 404 appeared once per session in the runs made before the icon. The final replay, on a freshly built server, logged no console errors at all.

### PT-014: poor-weather saves aren't prompted (P2, fixed after the playtest)

Travel in poor weather logged "1 STR save each or Exhausted", but nothing asked anyone to roll, and in session 2 nobody added Exhausted.

- **Fix:** the travel result now holds a "Poor-weather saves" checklist (`apps/web/src/features/map/poor-weather-saves.tsx`).
  - It lists every mouse and hireling that isn't dead, including carried ones, with its STR and one row of saves per Watch travelled.
  - Each save is rolled by the server into the shared log ("poor weather"), with disadvantage when the mouse is encumbered, as on the sheet. A roll made at the table can be recorded instead.
  - A failure offers "Add Exhausted"; nothing is added on its own.
- **Tests:** E2E (ab) makes the weather poor, travels, rolls one save on the server, records a table failure and adds Exhausted.

### PT-015: GM navigation (P2, fixed after the playtest)

The GM tools (table, map, places, notes, sessions, sites, tables, factions, generators) were buttons on the campaign page, plus a partial link row on the table page. During sessions Alex averaged about 2 page transitions per flow, and most of those were going back to reach the next tool.

- **Fix:** one navigation bar on every campaign page (`apps/web/src/features/campaigns/campaign-nav.tsx`, mounted in the campaign layout).
  - It replaces the campaign page's button row and the table page's link row.
  - The current page is marked (`aria-current`); players see only Campaign, Map, Places, Notes and Sessions.
  - It is hidden on the shared screen, which faces the table, and scrolls sideways on phones.
- **Tests:** E2E (ab) walks Campaign → Table → Factions → Shared screen from the bar and checks a player's bar has no GM links. The other journeys now reach tools through it.
- **After:** any tool to any other is 1 interaction and 1 transition, instead of 2 of each.

### PT-016: prep creatures appear "in play" (P3, open)

Creatures made during prep show on the table's Creatures card straight away, so a GM preparing a dozen fills the live table.

**Proposal:** a "Prepared / In play" toggle per creature.

### PT-017: recap duplicates (P3, open)

The recap body repeats the card's title and time span, and unnamed hexes appear as coordinates ("hex 1,-1"). It's cosmetic; the GM can edit the draft.

### PT-018: factions are numbers and notes only (P2, open, proposal)

Resources, goals, progress and notes work, and the faction turn took 6 interactions for 3 factions. But nothing links a faction to its places, NPCs or rivals beyond the "rival targeted" picker. In session 3 Alex kept consequences in faction notes and a shared note.

**Proposal (smallest useful):**

- link a faction to hexes (shown on the map inspector);
- a "last changed" line per faction, so "what changed since last session" is answered without reading the log.

### PT-019: custom creature fields (P3, open)

No "wants" or abilities fields; the sheet's notes are the workaround.

### PT-020: items in banks (P2, open)

The SRD lets mice bank items as well as pips. Only pips are modelled; this is noted in `docs/rules/purse.md`.

## Not issues (verified behaviour)

- **Permissions, through the API with a player's own session:**
  - 403 on factions, site prep, another player's sheet edits and another player's purse;
  - only revealed hexes in the map, all with null GM notes;
  - the GM's secret note doesn't appear in the player's notes list;
  - location maps hide room types;
  - an outsider account gets 404 on the campaign and the map.
- **Concurrency:** the GM and Emma edited the same pips at the same moment. The GM's write won; Emma saw "Someone else changed this mouse first. The latest version is loaded." No silent overwrite.
- **Two tabs of the same sheet stay in sync.**
- **Persistence:** every session started on a freshly started server with saved sign-ins, and all campaign state was there.
