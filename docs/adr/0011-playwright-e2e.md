# 0011 — Playwright for end-to-end journeys

**Status:** Accepted

## Context

The plan ([10 §8](../rebuild/10-quality-and-ai-workflow.md)) calls for five to eight end-to-end tests that prove the slices work together: two browsers (GM and player), live updates between them, and a check that GM-only data never reaches a player's network responses.

## Decision

`@playwright/test` is a dev dependency of `apps/web`. Tests live in `apps/web/e2e/` and run against a production build (`next start` on port 3200) with a throwaway PGlite database (`.data/e2e`, wiped at start) and a random auth secret. They use the installed Google Chrome (`channel: 'chrome'`), which GitHub's Ubuntu runners already have, so no Playwright browser download is needed. `pnpm test:e2e` builds and runs; CI runs the suite after its build step and uploads traces on failure.

The journeys run serially on one campaign and register only two accounts, so they pass with the production auth rate limits switched on.

## Consequences

The suite takes seconds, not minutes, and needs no extra services. It does not cover Firefox or Safari; add projects for them if a browser-specific bug ever appears.
