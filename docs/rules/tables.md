# Custom roll tables

The GM's own tables (backlog B-055): encounters for each area, rumours in a settlement, anything else. Code: `packages/rules/src/tables/custom.ts`, `packages/server/src/modules/tables/`. Tests: `packages/rules/test/custom-tables.test.ts`, `packages/server/test/integration/tables.test.ts`, E2E journey (k).

| Id      | Rule                                                                                                                                                                               | Notes                                                                        |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| TABLE-1 | Roll the table's die and read the entry for that face                                                                                                                              | One entry per face (d4, d6, d8, d10, d12, d20); a blank face reads "(empty)" |
| TABLE-2 | SRD "Encounters": for each major area, a d6 table — 1–3 variations of a common encounter, 4–5 an uncommon one, 6 dangerous or weird; give each entry something it is already doing | Shown as hints on d6 encounter tables                                        |

## App conventions

- **GM only.** Players cannot see the tables (a rumour table would give the game away); they see what is rolled publicly.
- **Rolls** are made on the server. A public roll writes "Table name (d6)" with the result and the entry to the shared log; a hidden roll writes it to the GM's log only.
- **Changing the die** keeps the entries in order and adds or removes faces at the end.
- **Kinds** (encounters, rumours, other) only group the tables and choose the hints.
- **Limits:** 50 tables per campaign; entries up to 200 characters.
- Adventure sites have their own d6 encounter table on the site page ([adventure sites](adventure-sites.md), SITE-5).
