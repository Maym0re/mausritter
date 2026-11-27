# 0009 — Injected randomness; server-authoritative shared rolls

**Status:** Accepted

## Context

Generators used Math.random, so they could be neither tested nor reproduced, and shared dice totals were client-reported.

## Decision

Rules take an `Rng` (`seededRng`, `cryptoRng`, `scriptedRng`). Generation is seeded and results are persisted. Shared rolls will be made on the server with `cryptoRng`; manual physical-dice entry stays first-class.

## Consequences

ESLint forbids Math.random and Date.now in packages/rules.

See docs/rebuild/04 §5.
