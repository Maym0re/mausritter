# 0015 — Upstash Redis pub/sub over REST as the hosted realtime broker

**Status:** Accepted (2026-11-28). Implements the production half of ADR 0007.

## Context

On Vercel, the function that commits a change and the function streaming events to a browser are usually different instances, so the in-memory bus (ADR 0007) can't reach other players. docs/rebuild/08 §2 chose Upstash, with Ably as the fallback. The Upstash Realtime library would be a new dependency and a new client paradigm; our events are already small, typed notifications.

## Decision

- `UpstashRealtime` (`packages/server/src/realtime/upstash.ts`) implements the same publisher and subscriber ports with plain `fetch` against the Upstash Redis REST API:
  - publish is one `PUBLISH` command (JSON array body, bearer token);
  - subscribe is a long-lived `POST /subscribe/<channel>` that streams `data: message,<channel>,<payload>` lines.
- Each server instance keeps one upstream subscription per channel, shared by its SSE clients, and reconnects when the stream ends. The payload is everything after the second comma; our payloads are single-line JSON, validated with the event schema before delivery.
- It is selected when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set. The `KV_REST_API_URL` and `KV_REST_API_TOKEN` names are accepted too, since the Vercel integration may use them; this is unverified. Otherwise the in-memory bus is used, and `/api/health` reports which.
- `/api/realtime` sets `maxDuration = 300`. The browser's EventSource reconnects when a function ends, and every reconnect makes the client refetch its queries, so events missed during a gap cost freshness, not correctness.
- No new dependency.

## Consequences

- Plain Redis pub/sub keeps no history, so resume relies on the catch-up refetch above rather than replaying missed events.
- Each open campaign page holds one stream to the app, and each instance holds one upstream per channel; that's fine at table scale.
- Upstash doesn't document limits for REST subscriptions. Watch for reconnect storms in the logs ("realtime upstream error").
- Switching to Ably means writing one adapter.
