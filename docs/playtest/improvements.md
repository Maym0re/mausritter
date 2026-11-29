# Improvement report

The changes below came straight from playtest findings ([issues.md](issues.md)). Each was reproduced first, fixed, covered by a test, and checked again through the UI in a fresh campaign.

## Changes

### 1. Unsaved text survives live updates (PT-001, PT-003)

- **Problem:** several forms were keyed by the record's version. Any save nearby, or any live update from someone else, remounted them and threw away what the GM was typing: other site rooms, the site encounter table, faction notes, and the hex inspector (GM notes and the party's notes).
- **Change:** a small `useDraft` hook (`apps/web/src/shared/use-draft.ts`). Fields you've touched keep your text; untouched fields follow the server.
  - Applied in `features/sites/site-page.tsx` (rooms and encounter table), `features/factions/factions-page.tsx` (notes) and `features/map/map-page.tsx` (hex inspector).
  - The version keys are gone. The hex inspector now merges field by field instead of resetting.
- **Tests:** E2E journey (j) types into Room 2, saves Room 1, and checks Room 2 kept its text. The replay also covers faction notes across two changes.

### 2. The GM's card pops up once (PT-002)

- **Problem:** the pop-up's "closed" state lived in memory, so every page load reopened the modal while the card was on the table, blocking players.
- **Change:** `features/cards/shown-card-dialog.tsx` remembers the closed card per campaign in `localStorage`, guarded with try/catch.
- **Tests:** E2E (w) reloads after closing; the replay visits three pages after closing.

### 3. Handing items to other characters (PT-004)

- **Problem:** passing a torch or a dagger meant the GM deleting it and re-adding it elsewhere: 6 interactions and 4 page loads, losing usage dots and notes.
- **Change:**
  - Rule **INV-GIVE-1** (app convention, documented in the rules): `giveEntry` in `packages/rules/src/inventory/operations.ts`. The item keeps its usage and notes and goes to the first free slot, or is carried without a slot (encumbered). Conditions can't be given.
  - Contract `character.giveEntry` (`packages/contracts/src/character.ts`).
  - Server `giveInventoryEntry` (`packages/server/src/modules/characters/service.ts`): locks both sheets in a fixed order, checks policy (giver's player or a GM; the receiver must be visible to the member, so players never reach creature sheets), validates both inventories, and writes a log line. The line is GM-only when a creature sheet is involved.
  - UI: "Give to" in the item panel (`features/characters/inventory-grid.tsx`, wired in `character-sheet.tsx`).
- **Tests:**
  - rules unit tests (3);
  - integration `give-item.test.ts`: authorisation matrix, creature sheets, conditions, self-gift, log line;
  - E2E (aa);
  - the replay.
- **Before → after:** 6 interactions and 4 transitions → 3 interactions and 0 transitions.

### 4. Weapon damage from the item, and "attacks always hit" (PT-008)

- **Problem:** Daniel, coming from D&D, looked for an attack button, then had to find the campaign page's dice roller and type the die.
- **Change:** a weapon's item panel explains that attacks always hit and offers its die as buttons ("Roll d6 (one paw)" and "Roll d8 (both paws)" for medium weapons). The result shows in the panel and is logged as "Thorne: Sword". It uses the existing `play.roll`.
- **Tests:** E2E (aa); the replay.
- **Before → after:** 4 interactions with a page change → 2 interactions on the sheet.

### 5. A failed save offers its condition (PT-007), and named save buttons (PT-006)

- **Change:**
  - After a failed save, the sheet shows "Failed: add a condition?" with a picker and one button. Nothing is automatic: the GM rules.
  - The save buttons are named "STR save", "DEX save" and "WIL save" for screen readers.
- **Files:** `features/characters/character-sheet.tsx`; i18n in `i18n/messages/sheet.ts` (English and Russian).
- **Tests:** the replay rolls WIL saves until one fails, then adds Frightened.

### 6. Custom conditions can carry their meaning (PT-012)

- **Change:** an optional `notes` field (300 characters) on condition entries, in `packages/rules` and the contract.
  - The add form asks "What it does" for custom conditions.
  - The item panel shows the notes for conditions as well as items.
  - Old inventories are unaffected: the field is optional.
- **Tests:** integration (`give-item.test.ts`); the replay has the GM add "Clouded gaze" with notes and the player read them on the phone.

### 7. Smaller polish

- **PT-009:** the log says "Cursed bee enters the fray" when a creature's name equals its kind (`modules/play/log.ts`, `log-messages.ts`). Unit test `test/unit/log-describe.test.ts`.
- **PT-010:** the empty portrait is 96 px wide on phones, 160 px on larger screens (`features/characters/portrait.tsx`).
- **PT-013:** an app icon (`apps/web/src/app/icon.svg`), so browsers stop requesting a missing favicon.

### 8. The playtest harness

- `apps/web/playtest.config.ts` and `apps/web/playtest/`:
  - persona seats, with a phone for Emma and saved sign-ins;
  - measured flows;
  - soft steps that record findings with screenshots;
  - recorded rolls;
  - the five phases plus the replay.
- It isn't part of `pnpm test:e2e`. It runs against its own persistent database on port 3300, and each phase starts a fresh server.

### 9. After the playtest: navigation and poor-weather saves (PT-015, PT-014)

The first two items of the backlog, done in a follow-up.

- **Campaign navigation (PT-015):** a bar of links on every campaign page (`features/campaigns/campaign-nav.tsx`, mounted in `app/c/[campaignId]/layout.tsx`).
  - It replaces the campaign page's button row and the table page's link row.
  - It marks the current page, shows players only their pages, and is hidden on the shared screen.
  - Before → after: 2 interactions and 2 transitions between two GM tools → 1 and 1.
- **Poor-weather saves (PT-014):** after travel in poor weather, the travel result lists each mouse that isn't dead with its STR saves (`features/map/poor-weather-saves.tsx`).
  - Each save is rolled by the server into the shared log, or recorded from the table.
  - A failure offers "Add Exhausted". It reuses `play.rollSave` and `character.addEntry`, so the server is unchanged.
- **Tests:** E2E (ab).

## Tests added

| Level       | Where                                                | What                                                                                                                                    |
| ----------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Rules unit  | `packages/rules/test/inventory.test.ts`              | INV-GIVE-1: usage kept, full receiver, renamed id, conditions refused                                                                   |
| Server unit | `packages/server/test/unit/log-describe.test.ts`     | Creature name not repeated; hand-over wording                                                                                           |
| Integration | `packages/server/test/integration/give-item.test.ts` | Hand-over plus authorisation matrix; creature sheets; conditions; condition notes                                                       |
| E2E         | `apps/web/e2e/journeys.spec.ts`                      | (j) room drafts survive; (w) card stays closed after reload; (aa) weapon roll and hand-over; (ab) navigation bar and poor-weather saves |

## Verification

- **Gate after the changes:**
  - lint, typecheck, Prettier;
  - 258 unit tests, 208 integration tests;
  - 29 E2E journeys on a production build;
  - migrations unchanged (no schema change).
- **Replay in a fresh campaign:** see below. It is filled in from the last replay run.

Replay (`apps/web/playtest/05-replay.spec.ts`): a new GM, two new players (one on a phone) and a fresh campaign, all through the UI.

| Check                                                                           | Result                                                                                                     |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| PT-001: type into room 2, save room 1 at once                                   | Room 2 kept its text. 3 rooms written straight through: 6 interactions, 0 waits                            |
| PT-003: interfere with a faction around typing its notes                        | Notes kept; saved                                                                                          |
| PT-002: the GM shows a card; the player closes it, then visits 3 pages          | Never reopened                                                                                             |
| PT-006 / PT-007: "WIL save" until one fails, then add Frightened                | Named button; condition added from the failure line (4 interactions, 2 transitions)                        |
| PT-008 / PT-004: roll a light weapon, hand it to the other player               | Result shown in the panel; item left the giver and appeared on the receiver's sheet (give: 3 interactions) |
| PT-012: the GM adds "Clouded gaze" with notes; the player opens it on the phone | Notes shown (2 interactions)                                                                               |
| Outsider account, no invite                                                     | 404 on the campaign and the map                                                                            |
| Console errors during the replay                                                | None (the favicon 404 is gone: PT-013 verified)                                                            |

Before the replay passed, it needed three harness fixes (reading the URL too early, a one-time card closed too soon, a check on the wrong page) and a wait for the sign-up rate limit; none were app issues.
