# Architecture Decision Records

One file per decision; supersede rather than edit accepted ADRs.

- [0001 — Clean rebuild with a salvage list](0001-clean-rebuild.md) — Accepted (2026-11-27)
- [0002 — pnpm monorepo and dependency rules](0002-monorepo-and-boundaries.md) — Accepted
- [0003 — Next.js + React, used as a host](0003-nextjs-react-host.md) — Accepted (decision Q-A1)
- [0004 — oRPC contract-first API with intent commands and typed errors](0004-orpc-contract-first.md) — Accepted
- [0005 — PostgreSQL + Drizzle with committed SQL migrations](0005-postgres-drizzle.md) — Accepted (Q-A2: Drizzle)
- [0006 — Better Auth with database sessions](0006-better-auth.md) — Accepted
- [0007 — Notification-only realtime behind a port](0007-realtime-notifications.md) — Accepted; production broker in 0015
- [0008 — Reference data in code, with SRD attribution](0008-reference-data-in-code.md) — Accepted
- [0009 — Injected randomness; server-authoritative shared rolls](0009-randomness.md) — Accepted
- [0010 — Konva (react-konva) for the hexcrawl map canvas](0010-konva-map-canvas.md) — Accepted
- [0011 — Playwright for end-to-end journeys](0011-playwright-e2e.md) — Accepted
- [0012 — Map images in Postgres for now, behind an asset-store port](0012-image-storage.md) — Accepted; object storage added in 0016
- [0013 — The demo sandbox is a throwaway server account](0013-demo-sandbox.md) — Accepted
- [0014 — In-house typed i18n; Russian terms from the official edition, no copied text](0014-i18n.md) — Accepted
- [0015 — Upstash Redis pub/sub over REST as the hosted realtime broker](0015-hosted-realtime-broker.md) — Accepted (2026-11-28)
- [0016 — S3-compatible object storage for images, with tombstones](0016-object-storage.md) — Accepted (2026-11-28)
