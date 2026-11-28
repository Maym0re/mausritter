# Glossary

Mausritter terms and the names used for them in code. Use these names; don't invent synonyms.

| Term                       | Meaning                                                             | In code                                       |
| -------------------------- | ------------------------------------------------------------------- | --------------------------------------------- |
| Mouse                      | A player character                                                  | `character.kind = 'mouse'`                    |
| Hireling                   | A recruited helper with 6 inventory slots                           | `HIRELING_LAYOUT`, `kind = 'hireling'`        |
| Employer                   | The mouse that hired a hireling and pays its wages                  | `character.employerId`                        |
| Wage                       | A hireling's pay per day in pips, by type                           | `character.wage`, `HIRELING_TYPES`            |
| Note / handout             | Shared text with a visibility (party, chosen members, GM, private)  | `note`, `NoteDto`, `canRead()`                |
| Faction                    | A major power of the hexcrawl with resources and goals (GM only)    | `faction`, `FactionDto`, FAC-1…6              |
| Progress marks             | The ○ a faction goal needs; filled by rolls or the mice's help      | `goal.marks`, `goal.progress`                 |
| Morale                     | A hireling's WIL save to stay in a bad spot; failure = flee         | HIRE-5 (morale check on the hireling sheet)   |
| GM / player                | Campaign roles                                                      | `MemberRole` = `'gm' \| 'player'`             |
| Campaign                   | One table's game                                                    | `campaign` table, `CampaignDto`               |
| Invite                     | Revocable, expiring join link; only its sha256 hash is stored       | `campaign_invite`, `InviteDto`                |
| STR / DEX / WIL            | Attributes; current and maximum are both tracked                    | `str`, `strMax`, …; `MouseState.attributes`   |
| HP                         | Hit Protection                                                      | `hp`, `hpMax`; `MouseState.hp`                |
| Pips                       | Currency; first 250 carried free, then 1 slot per 250               | `pipSlots(pips)`                              |
| Paw / body / pack slot     | Inventory slot groups (2 / 2 / 6)                                   | `SlotId`, `slotGroup()`                       |
| Usage (dots)               | Wear on an item; depleted when full                                 | `usage`, `maxUsage`, `markUsage()`            |
| Condition                  | Negative effect that occupies a slot; may repeat                    | `ConditionEntry`                              |
| Grit                       | Level-based capacity to park conditions                             | `GritSlotId`, `gritCapacity(level)`           |
| Encumbered                 | Carrying more entries (+ pip slots) than slots                      | `encumbrance().encumbered`                    |
| Save                       | d20 ≤ attribute; advantage = lowest of 2d20, disadvantage = highest | `rollSave()`                                  |
| Luck roll                  | X-in-6 chance                                                       | `rollLuck()`                                  |
| Turn / Watch / Round       | ~10 minutes / 36 Turns (6 hours) / combat time; 4 Watches per day   | (planned) campaign clock                      |
| Hexcrawl                   | Map of 1-mile hexes                                                 | (planned) `hex_map`, `hex`                    |
| Landmark / landmark detail | SRD hex content tables                                              | `srd.LANDMARKS`, `srd.LANDMARK_DETAIL_GROUPS` |
| Roll table                 | A die plus ranged entries with SRD source metadata                  | `RollTable<T>`, `rollOnTable()`               |
| Campaign log               | Append-only record of rolls and events                              | `campaign_log`                                |
