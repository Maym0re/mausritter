# SRD generators

These scripts transcribe the Mausritter SRD 2.3 (CC BY 4.0) into the TypeScript data in `packages/rules/src/srd/`. They copy tables and text mechanically; they never paraphrase. See `NOTICE.md` and [ADR 0008](../../docs/adr/0008-reference-data-in-code.md).

| Script         | Writes                                                                                                                                               |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `extract.py`   | every SRD table with its heading path and line number (intermediate JSON, not committed)                                                             |
| `emit.py`      | `character.ts`, `magic.ts`, `seasons.ts`, `encounters.ts`, `hexcrawl.ts`, `settlements.ts`, `hirelings.ts`, `adventure-sites.ts`, `useful-tables.ts` |
| `reference.py` | `reference.ts`: the sections shown at `/rules`, and the SRD passages about each Condition                                                            |
| `creatures.py` | `creatures.ts`: the SRD creatures (stat blocks, wants and d6 variant lists)                                                                          |
| `factions.py`  | `factions.ts`: the SRD example factions (resources, and goals with their progress marks)                                                             |
| `generate.sh`  | runs them all, then Prettier                                                                                                                         |

## Regenerating

You need a local copy of the SRD 2.3 Markdown. It is not committed; by default the script looks for `mausritter-srd-2.3.md` in the root of the main checkout.

```bash
scripts/srd/generate.sh
```

On an unchanged SRD this reproduces the committed files exactly (no diff). Hand edits to the generated files would be overwritten, so fix the generator instead.

## A new SRD version

`emit.py` finds tables by their line number in SRD 2.3, so `generate.sh` refuses to run on any other file (it checks a SHA-256). For a new version:

1. Run `extract.py` on it and find each table's new line number in its output.
2. Update the numbers in `emit.py`, the section list in `reference.py`, and the checksum in `generate.sh`.
3. Regenerate, review the diff, and run `pnpm test` (the SRD completeness and reference tests catch most drift).
