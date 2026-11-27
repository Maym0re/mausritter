# Inventory rules

Source: Mausritter SRD 2.3, "Inventory" and "Advancement". Code: `packages/rules/src/inventory/*`, `packages/rules/src/mouse/progression.ts`. Tests: `packages/rules/test/inventory.test.ts` (rule ids in test names).

| Id | Rule | Source | Notes |
|---|---|---|---|
| INV-SLOT-1 | An entry occupies 0 slots (carried but unslotted) or exactly `size` slots | SRD "Inventory slots" | 0 slots is how "carrying more than you have room for" is represented |
| INV-SLOT-2 | A slot holds at most one entry | SRD | |
| INV-SLOT-3 | A size-2 entry spans an allowed pair: both paws, both body slots, off paw + a body slot (light armour), or adjacent pack slots on a 3×2 grid | SRD "Light armour: worn in off paw and one body slot"; "Heavy armour: two body slots"; "Heavy: both paws" | **App convention:** the SRD doesn't restrict which two pack slots a 2-slot item uses. Adjacency matches the card layout. |
| INV-GRIT-1 | Only conditions may be placed in grit slots, up to the level's grit capacity | SRD "Grit" | |
| INV-USE-1 | `0 ≤ usage ≤ maxUsage`; depleted when `usage = maxUsage` | SRD "Usage" | Electric lanterns have 6 dots |
| INV-ENC-1 | Encumbered when entries not in grit (+ pip slots) need more slots than the layout has | SRD "Encumbrance" | A state, not a prohibition: adding never fails for lack of space |
| INV-PIP-1 | Pips need one slot per 250 beyond the first 250 | SRD "Pip purse" | |
| ADV-1 | XP thresholds 0 / 1000 / 3000 / 6000, then +5000 per level | SRD "Level" | |
| ADV-2 | Grit capacity 0 / 1 / 2 / 2 / 3 (level 5+) | SRD "Level" | |
| ADV-3 | Hit dice 1d6 … 4d6 (level 4+) | SRD "Level" | |

## Unverified / open

- Condition effects and clear requirements are not in the SRD (printed condition cards). Open question Q-R1; condition keys exist, effect text does not yet.
- Whether wielding/wearing requires specific slots (e.g. heavy weapon *must* be in both paws to attack) is presented as information in the UI, not enforced.
