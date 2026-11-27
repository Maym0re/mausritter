# 0002 — pnpm monorepo and dependency rules

**Status:** Accepted

## Context

AI-assisted changes erode structure unless boundaries are explicit and enforced.

## Decision

Packages `rules` (pure), `contracts` (Zod + oRPC contract), `server` (framework-free modules) and app `web` (Next.js host). Boundaries enforced by ESLint `no-restricted-imports`/`no-restricted-properties` in `eslint.config.mjs`.

## Consequences

Workspace packages ship TS sources (`transpilePackages` in Next).

See docs/rebuild/05 §3.3.
