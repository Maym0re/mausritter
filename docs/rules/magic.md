# Magic

Source: Mausritter SRD 2.3 "Magic" ("Spells", "Casting a spell", "Recharging a spell", "Miscasts", "List of spells"). Code: `packages/rules/src/magic/spells.ts`, spell data in `packages/rules/src/srd/magic.ts`. Tests: `packages/rules/test/magic.test.ts`, `packages/server/test/integration/magic.test.ts`, E2E journey (f).

| Id      | Rule                                                                                   | Notes                                                                  |
| ------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| MAGIC-1 | To cast, the mouse holds the spell tablet in a paw and reads it aloud                  | Casting from the pack or body is refused (`NOT_IN_PAW`)                |
| MAGIC-2 | Power is chosen from 1 up to the usage dots remaining; a depleted spell cannot be cast | `POWER_OUT_OF_RANGE`, `SPELL_DEPLETED`                                 |
| MAGIC-3 | Roll [power]d6; each 4, 5 or 6 marks one usage                                         |                                                                        |
| MAGIC-4 | The effect uses [DICE] = power and [SUM] = total of the dice                           | The app fills both numbers into the SRD effect text                    |
| MAGIC-5 | Miscast: for each 6 rolled, take d6 WIL damage; then a WIL save, failure gives Drained | The save is prompted like the STR save after damage                    |
| MAGIC-6 | Meeting the recharge requirement clears all usage dots                                 | The table decides when the requirement is met; the app clears the dots |
| MAGIC-7 | Spells found as loot: roll 2d8 on the list of spells                                   | A tablet takes one slot and has three usage dots                       |

## App conventions (not in the SRD)

- **Dice:** the server rolls the power dice by default (shared in the campaign log). A player can enter physical dice instead; the miscast WIL damage dice are always rolled by the server.
- **WIL 0:** a WIL save needs d20 ≤ WIL, which cannot succeed at 0, so a miscast that drops WIL to 0 adds Drained without a prompt.
- **Who can cast:** the mouse's owner and GMs, like every other change to a mouse.

## Unverified (not enforced)

- **What Drained does** while carried, and what clears it. That text is on the condition card, which is not in the SRD (open question Q-R1). The app does not block casting while Drained.
- **Casting while incapacitated** is not addressed by the SRD; the app allows it and leaves it to the table.
