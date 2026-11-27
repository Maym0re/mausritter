# Mouse rules: creation, damage, rest

Source: Mausritter SRD 2.3 "Make a mouse", "Hit Protection and damage", "Attribute score loss and death", "Rest and healing", "Weapons", "Armour", "Essential items". Code: `packages/rules/src/mouse/*`, `packages/rules/src/inventory/catalog.ts`. Tests: `packages/rules/test/mouse.test.ts`.

| Id      | Rule                                                                                     | Notes                                                                                                    |
| ------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| MOUSE-1 | Attributes: 3d6 keep the two highest, in order STR, DEX, WIL                             |                                                                                                          |
| MOUSE-2 | Optionally swap any two attributes                                                       | One swap, chosen in the wizard                                                                           |
| MOUSE-3 | HP d6, pips d6; background = cross-reference HP × pips                                   |                                                                                                          |
| MOUSE-4 | Starting gear: torches, rations, both background items, a weapon of choice               | Weapon placed in paw(s), armour worn, rest packed; falls back to the pack if paws/body are taken         |
| MOUSE-5 | Highest attribute ≤ 9: roll the background table again, take item A or B; ≤ 7: take both | The second roll is a fresh HP × pips cross-reference                                                     |
| MOUSE-6 | Birthsign d6, coat colour d6 + pattern d6, physical detail d66                           | Each can be rerolled individually                                                                        |
| HP-1    | Damage goes to HP first, then STR; armour prevents damage first                          | Armour = sum of worn armour (off paw or body slots)                                                      |
| HP-2    | After STR damage, make a STR save                                                        | The app prompts; the player rolls (app or physical dice)                                                 |
| HP-3    | Failed save = critical damage: gain Injured, become incapacitated                        |                                                                                                          |
| HP-4    | STR 0 dead; DEX 0 unable to move; WIL 0 insensible                                       | DEX/WIL effects shown, not enforced                                                                      |
| REST-1  | Short rest: d6+1 HP; also ends incapacitation                                            | SRD: incapacitated "until tended to by an ally and take a short rest". The app assumes tending happened. |
| REST-2  | Long rest: all HP; if HP was full, d6 to an attribute                                    | Player chooses the attribute (SRD doesn't say random)                                                    |
| REST-3  | Full rest: attributes and HP to max                                                      | "Removes most long-term Conditions": not automated, because the SRD doesn't define which are long-term   |

## Interpretations and unverified points

- **Background items** are parsed from the SRD text: "(Light, d6)"-style weapons, "(Light/Heavy armour)", "Spell: …", "(as rations)", lanterns. "Hireling: …" results become hirelings on the sheet, not inventory items (decision for Q-R2 d).
- **Heavy armour**: the SRD's "Armour" section says "Prevents 1 damage, 150p"; the price list says 500p. The app uses armour 1 and value 500. Verify against the printed book.
- **Condition effects** remain unverified (Q-R1).
