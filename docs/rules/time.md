# Time, weather and encounters

Source: Mausritter SRD 2.3 "Time", "Exploration and time", "Overland travel", "Encounters", "Reactions", "Seasons". Code: `packages/rules/src/time/clock.ts`. Tests: `packages/rules/test/clock.test.ts`, `packages/server/test/integration/play.test.ts`.

| Id      | Rule                                                                                                              | Notes                                                                                         |
| ------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| CLOCK-1 | Turn ≈ 10 minutes; Watch = 36 Turns; 4 Watches per day                                                            | Clock stores one number: Turns elapsed                                                        |
| CLOCK-2 | In an adventure site, check for encounters every 3 Turns                                                          | Also on noise or mayhem: that's the GM's call (Encounter check button)                        |
| CLOCK-3 | Light sources mark usage every 6 Turns                                                                            | Reminder offers one tap per light held in a paw or body slot (lit); packed lights are ignored |
| CLOCK-4 | In the wilderness, check at the start of the Morning and the Evening Watch; on an encounter roll d12 for the hour |                                                                                               |
| CLOCK-5 | Encounter check d6: 1 encounter, 2 omen                                                                           | Rolled hidden (GM only) by default                                                            |
| CLOCK-6 | Weather 2d6 per day by season; poor weather → STR save per Watch of travel or Exhausted                           | Stored for the current day; reroll allowed                                                    |
| CLOCK-7 | A day without a Watch of rest → Exhausted                                                                         | Shown as a reminder at the start of each day, not applied automatically                       |

## App conventions (not in the SRD)

- The four Watches are named **Morning, Afternoon, Evening, Night**. The SRD names only Morning and Evening.
- The clock starts at Turn 1 of the Morning Watch on day 1. The GM chooses "Adventure site" or "Wilderness" mode, which decides which reminders apply.
- Shared rolls (dice, saves, luck, reaction, encounter, weather) are made on the server with a crypto RNG and written to the campaign log. Players can also report physical rolls where the app asks (STR save prompt).
