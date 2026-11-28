# Pip purse and banks

Source: Mausritter SRD 2.3, "Pip purse", "Banking" and "Advancement" (spending pips selflessly). Code: `packages/rules/src/purse/purse.ts`; the ledger lives in `packages/server/src/modules/purse`. Tests: `packages/rules/test/purse.test.ts`, `packages/server/test/integration/purse.test.ts` (rule ids in test names).

| Id        | Rule                                                                                         | Source                                          | Notes                                                                                                                                                                                     |
| --------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PURSE-1   | A mouse can't spend, give or deposit more pips than it carries                               | Implied by the SRD ("pips … basic currency")    | Whole pips only                                                                                                                                                                           |
| PURSE-2   | Pips can be given to another character in the campaign (a mouse, hireling or creature sheet) | App convention                                  | Recorded on both sheets' ledgers                                                                                                                                                          |
| ADV-4     | Spending pips selflessly on improvements for the whole community: 1 XP per 10 pips           | SRD "Advancement"                               | **Unverified:** whether leftover pips (under 10) count towards a later spend. The app gives XP per spend, rounded down                                                                    |
| BANK-1    | Pips can be stored in a bank or safebox in a mouse settlement                                | SRD "Banking", "Pip purse"                      | One account per mouse per settlement; the settlement's name is kept if the map is replaced                                                                                                |
| BANK-2    | Retrieving stored pips costs a fee of 1% of their value                                      | SRD "Banking"                                   | **Table ruling** (the SRD is silent on rounding; decided by the owner, 2026-11-28): round to the nearest pip, halves up (49 → 0, 50 → 1, 250 → 3). The fee comes out of what is retrieved |
| INV-PIP-1 | Carried pips need one slot per 250 beyond the first 250                                      | SRD "Pip purse" (see [inventory](inventory.md)) | Unchanged; banked pips need no slots                                                                                                                                                      |

## The ledger

Every change to a character's pips is recorded with its kind, amount, the purse balance after it and an optional note:

- earned and spent;
- given and received;
- spent for the community, with the XP gained;
- deposited, and withdrawn with its fee;
- hireling wages and treasure shares;
- direct edits of the number on the sheet ("adjusted").

Everyone who can see a sheet can read its ledger (paper sheets are visible at the table). Earning, spending, gifts, community spending and bank visits also appear in the campaign log; direct edits don't.

## Unverified / open

- Storing **items** in a bank (the SRD allows it, with the same 1% fee of the item's value) is not modelled yet.
- Leftover pips for ADV-4, as above. Ask the table, or check the publisher's errata, before relying on it.
