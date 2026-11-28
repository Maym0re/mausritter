# Multi-session campaign playtest

A short Mausritter campaign was played through the real application by one GM and three players: preparation and four sessions on simulated dates, plus a replay of the fixed workflows in a fresh campaign. Findings were logged, the important ones fixed and covered by tests, and the fixes checked again through the UI.

| Document                           | Contents                                                                           |
| ---------------------------------- | ---------------------------------------------------------------------------------- |
| [campaign.md](campaign.md)         | Setting, participants, characters, places, factions, timeline, decisions           |
| [sessions.md](sessions.md)         | Per-session reports with measured interactions                                     |
| [issues.md](issues.md)             | Issue tracker: every confirmed finding, with severity, cause, fix and verification |
| [improvements.md](improvements.md) | What changed, why, which files, which tests, before and after                      |
| [assessment.md](assessment.md)     | Answers to the product questions, persona scores and the remaining backlog         |
| `screenshots/`                     | Screenshots from the run (none show the adventure's art)                           |

## Method

- **Real UI only.** Each person had an isolated Chrome context driven by Playwright (`apps/web/playtest/*.spec.ts`), with Emma on a 390×844 phone viewport. Their actions were clicks and typing in the app.
- **API calls only for checks.** They were used for diagnostics and for the permission probes, which use a player's own session cookie, never for gameplay.
- **One phase per run.** Each phase is a separate run that starts a fresh production server on the same persistent database (`apps/web/.data/playtest/db`), and each person's sign-in is saved between phases. Every session is therefore also a restart-and-resume test.
- **Measured.** Every flow records interactions (clicks, typing, picks, navigations) and page transitions. Times aren't reported, because automation is far faster than people.
- **Failures become findings.** A failing step records a screenshot and an error instead of ending the session (`attempt()` in `harness.ts`).
- **Rolls are real.** Story dice used real random rolls, recorded in the evidence log and not re-rolled. The app's own rolls were made by the app.
- **Evidence is kept locally.** The evidence (`apps/web/.data/playtest/evidence.jsonl`, private screenshots) is not committed. It may show the adventure's art.

Rerun a phase (build first):

```bash
cd apps/web && pnpm exec next build
```

```bash
pnpm exec playwright test -c playtest.config.ts 01-session
```

```bash
rm -rf .data/playtest
```

The last command starts the campaign over. The phases are `00-prep`, `01-session` to `04-session`, and `05-replay`.

## The adventure

**Honey in the Rafters** by Isaac Williams (Losing Games, 2020) was used in the official Russian edition, supplied by the owner. It was used privately, in a local test database only:

- The GM typed short paraphrases of areas, creatures and tables into the app, as a real GM would.
- The illustrated site map was uploaded as the location map in the local database.

Nothing from the adventure (text, tables or art) is reproduced in this repository; the documents name places and creatures only.

The harness reads the adventure-specific content from two private, git-ignored files: `apps/web/.data/playtest-fixtures/adventure.json` (paraphrased area notes, tables, stat lines) and `honey-map.jpg`. Without them it falls back to neutral sample content (`adventure()` in `harness.ts`), and the location-map step needs any image placed at that path.

## Limits

- **Simulated people.** The personas are consistent, but they are scripts. Scores in the assessment are simulated judgements.
- **Emulated phone.** Emma's phone is an emulated viewport with touch enabled. Clicks arrive as mouse clicks, so real touch-dragging of inventory items and tokens is untested.
- **Single server.** Realtime ran on the in-process bus. The Upstash adapter has only unit tests until an account exists.
- **Not exercised.** Death and character replacement didn't come up: Pudding survived both big hits, and that path is covered by older tests. Keyboard-only navigation wasn't exercised beyond the named buttons. No slow-network simulation was done.
- **Harness mistakes are separated out.** A few failures were automation mistakes (wrong locators, a closed form re-clicked, the sign-up rate limit during replays). They are not counted as findings.
