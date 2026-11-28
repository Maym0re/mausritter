# 0007 — Notification-only realtime behind a port

**Status:** Accepted; the production broker adapter is ADR 0015

## Context

Players and GM need live updates. Vercel functions are short-lived and don't share memory.

## Decision

Services publish `{type, campaignId, …}` notifications after commit through `RealtimePublisher`. `/api/realtime/[id]` streams them as SSE after a membership check; GM-only events use a separate channel. Clients invalidate TanStack queries and fall back to 15 s polling when the stream is down. Implemented: in-memory adapter (local dev, single instance). Planned: hosted broker adapter (Upstash Realtime or Ably) for Vercel.

## Consequences

On Vercel without the broker, updates arrive via polling (≤ 15 s) rather than instantly.

See docs/rebuild/08.
