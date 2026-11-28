# 08 — Multiplayer and shared game state

## 1. What actually needs to be live?

A Mausritter table is 1 GM + 2–5 players, usually in the same room or on a voice call. The app supplements the conversation; it does not replace it. Latency targets are therefore "feels immediate" (< 1–2 s), not game-loop real time.

| Interaction | Who writes → who reads | Frequency during play | Needs push? | Mechanism |
|---|---|---|---|---|
| Shared dice roll / save result in the log | anyone → everyone | High (dozens per session) | **Yes**, the point is everyone seeing it | Realtime event + log append |
| GM applies damage or a condition to a mouse | GM → owner + party | Medium | **Yes** | `character.updated` → refetch sheet |
| Player changes own inventory / HP | player → GM dashboard | Medium | **Yes** (GM dashboard) | Realtime event |
| GM reveals hexes / edits a revealed hex | GM → players | Medium | **Yes** | `map.updated` → refetch changed hexes |
| Clock advanced, weather rolled, encounter check | GM → everyone | Medium | Yes | `campaign.updated` |
| GM prepares hidden content (unrevealed hexes, GM notes) | GM → nobody | Low | No | — |
| Campaign settings, membership changes | GM → members | Rare | Nice to have | Realtime event or refetch on focus |
| Character creation, notes editing | single user | Rare | No | Plain request/response |
| Cursor sharing, collaborative text editing | — | — | **Not needed** | — |

Conclusion: a **server → client notification channel** plus ordinary HTTP commands is sufficient. Nothing requires client-to-client streaming, CRDTs or a game server.

## 2. Options on the chosen stack (Next.js on Vercel)

Vercel functions can stream responses, but only for a bounded time (300 s on Hobby, up to 800 s on Pro by default, per Vercel's limits page). Each function instance also has its own memory. An in-process event bus therefore cannot fan out between instances: the publisher and the subscriber's stream usually run in different instances. A shared broker is required.

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Polling (TanStack Query `refetchInterval` 3–5 s while a campaign is open) | Zero infrastructure | Laggy dice, wasted requests, phone battery | Fallback and early stopgap |
| **Upstash Realtime** (Redis streams + SSE from a Next route handler; Zod-typed events; message history) | Built for Next.js on Vercel; works with Fluid compute; history enables resume; one more free-tier service, no new SDK paradigm | Newer library (validate in spike S-5); vendor | ✅ **Chosen** |
| Ably / Pusher Channels | Mature, generous free tiers, presence built in | Channel auth to configure; another vendor's SDK on the client | Fallback if S-5 fails |
| Self-hosted SSE (Next.js `output: 'standalone'` in a container on Fly.io/Railway, in-process bus) | No broker; simplest code | Leaves Vercel; you run the server | Keep possible via the `RealtimePublisher` interface |
| WebSockets | Bidirectional | Commands already go over HTTP; unsupported on Vercel functions | Not needed |

## 3. Design

```mermaid
sequenceDiagram
  participant GM as GM browser
  participant P as Player browser
  participant RT as /api/realtime (route handler)
  participant RPC as /rpc (oRPC)
  participant DB as Postgres
  participant R as Upstash Redis stream
  P->>RT: subscribe campaign:{id} (cookie auth)
  RT->>RT: verify membership → allowed channels: campaign:{id}, campaign:{id}:gm if GM
  RT-->>P: SSE stream (reconnects with last event id)
  GM->>RPC: character.applyDamage
  RPC->>DB: tx: update character, insert campaign_log (id=812)
  RPC->>R: publish campaign:{id} {logId:812, type:'character.updated', characterId, version:17}
  R-->>RT: new message
  RT-->>P: event character.updated
  P->>RPC: character.getSheet (TanStack Query invalidation, if version > cached)
  RPC-->>P: CharacterSheetDto (role projection)
```

Rules:

1. **Events are notifications, not data.** They carry `{type, campaignId, entityId, version, logId}`, plus full payloads only for log entries visible to everyone. The client refetches through the normal, projected, authorised query, so the realtime channel cannot leak GM-only fields. The one exception is `map.ping` (docs/design/tabletop.md): an ephemeral pointer that is never stored, carrying a position, a ping id and the pinging member's display name. A GM's ping off the revealed map goes to `campaign:{id}:gm` only, and pings are rate-limited per member (excess pings are dropped). A ping with a `siteId` is on that site's location map: it reaches players only while the map is shared and, for a GM's ping, only outside the fog.
2. **Channels per audience:** `campaign:{id}` for everyone, `campaign:{id}:gm` for GM-only events (e.g. "GM edited an unrevealed hex"). The subscribe handler authorises channels by role.
3. **Client handling:** one `useCampaignEvents(campaignId)` hook maps event types to TanStack Query keys and calls `invalidateQueries`; the dice log appends directly.
4. **Ordering and resume:** stream history covers short disconnects. After a longer gap, or on `visibilitychange` back to visible, the client invalidates every campaign query (`resync`). `campaign_log.id` stays the canonical order for the log UI.
5. **Publish after commit**, outside the DB transaction. If publishing fails, log it and continue: the data is safe, and clients converge on the next focus refetch.
6. **Abstraction:** `packages/server` depends on `interface RealtimePublisher { publish(channel, event): Promise<void> }`. Swapping Upstash for Ably, Pusher or an in-process bus (if you self-host) touches one adapter and the client hook.
7. **Presence (P2, done in B-061):** every open campaign page sends `presence.heartbeat { campaignId, where }` every 30 s while visible (and right away when it becomes visible again). The `presence` table keeps one row per member; "online" means a heartbeat within the last 75 s, so it works across serverless instances without a broker. `presence.changed` goes out on the campaign channel only when someone arrives or moves to another page, not on every beat. Members only; the DTO carries display names and roles, never emails.

## 4. Consistency model

* **Server-authoritative state.** Clients never send "the new state of X"; they send commands. The server applies them to the latest row inside a transaction (see [04 §6](04-domain-model.md#6-concurrency)).
* **Optimistic UI** for the acting user's own commands (TanStack Query `onMutate`), computed with the same `rules` functions, then reconciled with the server response. Rollback plus message on error.
* **Version check** only where blind overwrite would lose someone's text (notes, multi-field forms): `VERSION_CONFLICT` → refetch and highlight.
* **Idempotency** for retries over flaky mobile connections (done in B-061): every RPC call carries a fresh `x-command-id` (uuid). If the connection drops before the response arrives, the client sends the call once more with the same id. An oRPC middleware on every signed-in procedure stores the result of a successful command in `command_receipt` (id, user, procedure path, output) and replays it for the same id, user and procedure instead of running the command again. Reads are never stored, failed commands are not stored (a retry runs again), and receipts older than a day are purged opportunistically.
* **Dice:** authoritative shared rolls happen on the server with crypto RNG. "Rolled physical dice" entries are logged as manual. The log is append-only; the GM can hide (not delete) entries.

## 5. Failure and recovery behaviour

| Situation | Behaviour |
|---|---|
| Player's phone sleeps, wakes 10 min later | SSE reconnects; on `visibilitychange` the client invalidates campaign queries → fresh state |
| Streaming function hits its max duration | The connection closes and `EventSource` reconnects transparently; history fills the gap |
| Redis/realtime provider outage | No live updates; the UI shows "live updates paused" and falls back to polling every 10 s; writes still succeed |
| New deployment | Clients reconnect to the new deployment; an `X-App-Version` mismatch shows "new version — reload" |
| Two users edit the same mouse | Intent commands serialise on the row lock; both apply. Text edits → version conflict for the second |
| GM offline | Players keep working on their own sheets; nothing depends on GM presence |
| Network down at the table | P3: read-only cached sheet (service worker). Queued writes only after idempotent commands exist |

## 6. Testing multiplayer behaviour

* Unit: event → query-key mapping; channel authorisation by role.
* Integration: a GM-only edit publishes only to the `:gm` channel (fake publisher records calls); publish happens after commit only.
* E2E (Playwright, two browser contexts, against a preview deployment with a real Upstash dev database): GM reveals a hex → the player sees it within 2 s; the player moves an item → the GM dashboard updates; the player's network payloads never contain a GM-notes sentinel string.
