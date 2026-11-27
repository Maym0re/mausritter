# 08 — Multiplayer and shared game state

## 1. What actually needs to be live?

A Mausritter table is 1 GM + 2–5 players, usually in the same room or on a voice call. The app supplements the conversation; it does not replace it. Latency targets are therefore "feels immediate" (< 1 s), not game-loop real time.

| Interaction | Who writes → who reads | Frequency during play | Needs push? | Mechanism |
|---|---|---|---|---|
| Shared dice roll / save result in the log | anyone → everyone | High (dozens per session) | **Yes**, the point is everyone seeing it | SSE event + log append |
| GM applies damage or a condition to a mouse | GM → owner + party | Medium | **Yes** | SSE `character.updated` → refetch sheet |
| Player changes own inventory / HP | player → GM dashboard | Medium | **Yes** (GM dashboard) | SSE |
| GM reveals hexes / edits a revealed hex | GM → players | Medium | **Yes** | SSE `map.updated` → refetch changed hexes |
| Clock advanced, weather rolled, encounter check | GM → everyone | Medium | Yes | SSE `campaign.updated` |
| GM prepares hidden content (unrevealed hexes, GM notes) | GM → nobody | Low | No | — |
| Campaign settings, membership changes | GM → members | Rare | Nice to have | SSE or refetch on focus |
| Character creation, notes editing | single user | Rare | No | Plain request/response |
| Cursor sharing, collaborative text editing | — | — | **Not needed** | — |

Conclusion: a **server → client notification channel** plus ordinary HTTP commands is sufficient. Nothing requires client-to-client streaming, CRDTs or a game server.

## 2. Options

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Polling (e.g. every 3–5 s for an active campaign) | Trivial, works on serverless | Wasteful, laggy for dice, battery on phones | Fallback only (e.g. if SSE is blocked by a proxy) |
| **Server-Sent Events** from the API process | One-way push is exactly the need; HTTP/1.1 and HTTP/2 friendly; native `EventSource` auto-reconnect and `Last-Event-ID`; trivial in Hono | Needs a long-running server (not Vercel functions); one connection per tab | ✅ **Chosen** |
| WebSockets | Bidirectional | Commands already go over HTTP; more moving parts (heartbeats, auth upgrade, reconnection) | Not needed |
| Managed real-time (Ably, Pusher, Supabase Realtime, Liveblocks) | Works with serverless hosting | Third service, cost, data leaves your stack; authz on channels to configure | Only if you choose Option A hosting |

## 3. Design

```mermaid
sequenceDiagram
  participant GM as GM browser
  participant P as Player browser
  participant S as API (Hono)
  participant DB as Postgres
  P->>S: GET /campaigns/:id/events (EventSource, cookie auth)
  S->>S: verify membership, register subscriber {campaignId, member, role}
  S-->>P: event: hello {serverVersion, lastLogId}
  GM->>S: POST rpc character.applyDamage
  S->>DB: tx: update character, insert campaign_log (id=812)
  S->>S: bus.publish({id:812, type:'character.updated', characterId, version:17, visibility:'all'})
  S-->>P: id: 812 / event: character.updated / data: {characterId, version:17}
  P->>S: rpc character.getSheet (if version > local)
  S-->>P: CharacterSheetDto (role projection)
```

Rules:

1. **Events are notifications, not data.** They carry `{type, campaignId, entityId, version}` and never payloads, except log entries that are visible to everyone. The client refetches through the normal, projected, authorised query, so the SSE channel cannot leak GM-only fields.
2. **Visibility filter at fan-out.** Events marked `visibility: 'gm'` (e.g. GM edited an unrevealed hex) are delivered only to GM subscribers.
3. **Ordering and resume.** Event ids are `campaign_log.id` (bigserial). On reconnect, the browser sends `Last-Event-ID`. The server replays later log rows for that campaign if there are few (≤ 200), otherwise sends `resync`, which makes the client refetch its active views. Events not backed by log rows (rare) use `resync` semantics too.
4. **Heartbeat** comment every 20–25 s to keep proxies from closing the stream. The client shows a subtle "reconnecting…" pill.
5. **Single instance first.** An in-memory `Map<campaignId, Set<Subscriber>>`. If you ever run more than one instance, publish via Postgres `NOTIFY campaign_events, '<json>'` and have every instance `LISTEN`. That needs one direct (non-pooled) Postgres connection per instance, which Neon supports.
6. **Presence (P2).** The subscriber registry yields "who is online"; broadcast `presence.changed`.

## 4. Consistency model

* **Server-authoritative state.** Clients never send "the new state of X"; they send commands. The server applies them to the latest row inside a transaction (see [04 §6](04-domain-model.md#6-concurrency)).
* **Optimistic UI** for the acting user's own commands, computed with the same `rules` functions, then reconciled with the server response. Rollback plus message on error.
* **Version check** only where blind overwrite would lose someone's text (notes, multi-field forms): `VERSION_CONFLICT` → the UI reloads and highlights the field.
* **Idempotency** for retries over flaky mobile connections: commands carry a client-generated `commandId` (UUID). The server keeps recent ids in `campaign_log.payload` and returns the original result for a duplicate within ~10 minutes. This is P2: the MVP can tolerate rare duplicates.
* **Dice:** authoritative shared rolls happen on the server with crypto RNG. "Rolled physical dice" entries are logged as manual. The log is append-only; the GM can hide (not delete) entries.

## 5. Failure and recovery behaviour

| Situation | Behaviour |
|---|---|
| Player's phone sleeps, wakes 10 min later | `EventSource` reconnects with `Last-Event-ID` → replay or `resync` → views refetch. Also refetch on `visibilitychange`. |
| Server restarts (deploy) | All streams drop; clients reconnect with backoff; `hello.serverVersion` differs → "new version — reload" banner if the build changed. |
| Two users edit the same mouse | Intent commands serialise on the row lock; both apply. Text edits → version conflict for the second. |
| GM offline | Players keep working on their own sheets; nothing depends on GM presence. |
| Network down at the table | P3: read-only cached sheet (service worker). Writes queue only if you implement idempotent commands first. |

## 6. Testing multiplayer behaviour

* Unit: the bus filters by visibility and campaign.
* Integration: two subscribers with different roles; a GM-only edit must not produce an event for the player; event ids are monotonic per campaign.
* E2E (Playwright, two browser contexts): GM reveals a hex → the player sees it within 2 s; the player moves an item → the GM dashboard updates; the player's network payloads never contain a GM-notes sentinel string.
