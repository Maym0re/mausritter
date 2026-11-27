# 0001 — Clean rebuild with a salvage list

**Status:** Accepted (2026-11-27)

## Context

The old app has no tests or migration history, a data model that cannot express the rules, and a Critical mass-assignment hole (now patched on main). Its rules-heavy features had already been deleted.

## Decision

Rebuild on the `rebuild` branch in this repository as a pnpm monorepo. Keep the old app live on `main` until the MVP, then switch over. Port SRD tables (re-transcribed mechanically), hex/pin art pending provenance, and map interaction ideas.

## Consequences

Weeks without visible progress on the live site. Every feature is re-implemented deliberately behind new boundaries.

See docs/rebuild/05 §1.
