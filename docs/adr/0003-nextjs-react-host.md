# 0003 — Next.js + React, used as a host

**Status:** Accepted (decision Q-A1)

## Context

The owner chose to keep Next.js and React. App Router churn and RSC complexity must not leak into game logic.

## Decision

Next.js renders pages and mounts three route handlers (`/rpc`, `/api/auth`, `/api/realtime`). No business logic in server components and no server actions for domain mutations. Client state via TanStack Query.

## Consequences

Server logic lives in `packages/server` and is testable without Next.

See docs/rebuild/05 §3.4.
