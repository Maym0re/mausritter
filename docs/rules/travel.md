# Overland travel

Source: Mausritter SRD 2.3 "How to play › Overland travel" (with "Foraging"), "Running Mausritter › Overland travel" (rest, weather) and "Encounters". Code: `packages/rules/src/travel/travel.ts`, `packages/server/src/modules/play/service.ts` (`placeParty`, `travel`, `forage`). Tests: `packages/rules/test/travel.test.ts`, `packages/server/test/integration/travel.test.ts`, E2E journeys (m) and (ab).

| Id       | Rule                                                                                                       | Notes                                                                                                                                                                                                                      |
| -------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TRAVEL-1 | One hex (one mile) per Watch; difficult terrain (streams, human roads, large rocks, hills, etc.) takes two | The GM marks hexes as difficult; they show ▲▲ on the map                                                                                                                                                                   |
| TRAVEL-2 | (app) Plan the cheapest route over known hexes, counting Watches with TRAVEL-1                             | Shown to the GM as a dashed line from the party to the selected hex                                                                                                                                                        |
| TRAVEL-3 | Foraging: spend a Watch to find d3 uses of rations                                                         | Rolled on the server and logged; add the rations on a mouse's sheet                                                                                                                                                        |
| TRAVEL-4 | Poor weather: for each Watch spent travelling in it, each mouse makes a STR save or gains Exhausted        | Travel reports how many saves and lists every mouse that isn't dead (carried ones too), each with a STR save button or a roll made at the table; a failure offers Exhausted. Weather is rolled per day on the table screen |

Travel advances the clock, so the existing wilderness reminders apply ([time](time.md)): encounter checks at the start of the Morning and Evening Watches, and the new-day reminder (Exhausted without a Watch of rest; roll the day's weather).

## App conventions

- **One hex at a time.** The GM moves the party to a neighbouring hex ("Travel here", or "Travel one step" along the planned route), so encounters and weather are handled hex by hex as at the table.
- **Travel and foraging switch the clock to wilderness mode** (they happen outdoors).
- **Moving the party reveals the hex** it arrives in. "Move the party here (no time)" places it without spending Watches, e.g. after a boat ride.
- **Weather for a stretch of travel** is the day's weather at departure; if it has not been rolled yet, the result says so instead of guessing.
- **Who:** only GMs move the party; players see where it is on the map.
