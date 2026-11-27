# Hexcrawl and settlements

Source: Mausritter SRD 2.3 "Hexcrawl toolbox" ("Making a hexcrawl", "Hex contents", "Mouse settlements"). Code: `packages/rules/src/hex/` (`coords.ts`, `generate.ts`), tables in `packages/rules/src/srd/hexcrawl.ts` and `srd/settlements.ts`. Tests: `packages/rules/test/hex.test.ts`, `packages/server/test/integration/map.test.ts`.

| Id    | Rule                                                                                                               | Notes                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| HEX-1 | Hex type d6: 1–2 countryside, 3–4 forest, 5 river, 6 human town                                                    |                                                                   |
| HEX-2 | Landmark: d20 on the hex type's column                                                                             | All four columns; rerolling the terrain also rerolls the landmark |
| HEX-3 | Landmark detail: d6 for the group; 1 = mouse settlement, otherwise d8 within the group                             | A "mouse settlement" detail creates a settlement on that hex      |
| HEX-4 | Start with a 5×5 map of one-mile hexes with a friendly settlement in the centre                                    | Generated from a seed; the same seed always gives the same map    |
| SET-1 | Settlement size: roll 2d6 and keep the lowest                                                                      | farm, crossroads, hamlet, village, town, city                     |
| SET-2 | Governance: d6 + size value, banded table                                                                          |                                                                   |
| SET-3 | Inhabitants, notable feature, industry, event: d20 each; cities have two features; towns and cities two industries | Duplicates are rerolled                                           |
| SET-4 | Name: d12 for the start and d12 for the end                                                                        |                                                                   |
| SET-5 | Hamlets and larger have a tavern or inn                                                                            | Name from two d12 parts, specialty from a third d12               |

## App conventions (not in the SRD)

- **Coordinates:** flat-top hexes in axial coordinates (q, r); the generated 5×5 map uses odd-q offset columns centred on (0, 0).
- **Centre settlement:** at least a hamlet, so the starting settlement always has an inn.
- **Column choice:** where the SRD offers two name or tavern columns (A/B), a coin flip picks one.
- **Seeds:** each hex uses a seed derived from the map seed and its coordinates, so rerolling one hex never changes the others.
- **Growing the map:** the GM can add a hex only next to an existing one (`NOT_ADJACENT`), never on top of one (`HEX_EXISTS`); new hexes are rolled with HEX-1…3 and start hidden. "Generate 5×5" is only allowed on an empty map (`MAP_NOT_EMPTY`).
- **Rerolls** use the server's crypto RNG and are not reproducible from the seed.

## Fog of war (authorization, not a rule)

- Players receive only revealed hexes, only settlements on revealed hexes, no seed and no GM notes. This is enforced in the server projection, not hidden in the UI.
- Changes to hidden hexes are announced only on the GM's realtime channel, so players can't infer that something changed.
- Players can write party notes on revealed hexes; GMs can write them anywhere.

## Annotations (markers and images)

Not SRD rules; the app's map tools (backlog B-053, [ADR 0012](../adr/0012-image-storage.md)).

- **Who:** only GMs place, move, edit and delete annotations. Players see them read-only.
- **Visibility:** each annotation is _GM only_ (the default) or _shown_. Players receive a shown annotation only when it sits on a hex revealed to them, so annotations never leak the fog of war. Moving a shown marker onto a hidden hex removes it for players at once.
- **Markers:** seven icons drawn by the app (pin, party, danger, treasure, camp, mystery, flag) with an optional label of up to 40 characters.
- **Images:** PNG, JPEG or WebP. The browser shrinks them to at most 2048 px and re-encodes them as WebP; the server checks the actual bytes, not the declared type. Images are served only to campaign members, and to players only when visible to them (a hidden image answers 404, like a missing one).
- **Quotas:** 200 markers per map; 20 images and 20 MB of images per campaign; 2 MB and 4096 px per image.
- **Storage:** images live in Postgres for now behind an asset-store port; an object-storage (R2) adapter can replace it when an account exists (Q-A3).

## Export and import (backlog B-060)

- **JSON (GM only):** "Export JSON" downloads a `.hexmap.json` file, format `burrow.hexmap` version 1: every hex (terrain, name, landmark, detail, revealed, difficult terrain, party and GM notes), settlements with local ids (`s1`, `s2`…) instead of database ids, markers, the party's hex and the seed. Uploaded images are not included (they can be large); re-add them after an import.
- **Import:** "Import JSON" (or "Or import a map file" on an empty map). The file is checked strictly: format and version, at most 2000 hexes and 500 settlements, no duplicate hexes, every settlement reference resolves, the party stands on a hex. Importing into a map that already has hexes replaces the whole map (hexes, settlements, markers and images) after a confirmation. An export imported into another campaign reproduces the map exactly.
- **PNG (everyone):** "Export PNG" draws the whole map at twice the screen resolution on a paper background. It shows what you see: players get only revealed hexes; GMs also get hidden hexes (dimmed) and GM-only annotations.
