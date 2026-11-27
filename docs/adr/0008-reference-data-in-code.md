# 0008 — Reference data in code, with SRD attribution

**Status:** Accepted

## Context

Reference tables existed three times (TS constants, DB rows, divergent seed) and deleting a row cascaded into characters.

## Decision

SRD tables live in `packages/rules/src/srd` as typed data with `source` metadata, transcribed mechanically from the SRD and covered by completeness tests. Rows store keys plus optional text overrides. House rules become typed `campaign.settings` flags only when needed.

## Consequences

CC BY 4.0 attribution and Third Party Licence notices are shown in the app footer and NOTICE.md.

See docs/rebuild/03 §4.
