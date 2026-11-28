# 0013 — The demo sandbox is a throwaway server account, not an in-browser copy of the server

**Status:** Accepted (supersedes the "local in-browser repository" wording of backlog B-064)

## Context

The old app had a no-login demo, and the rebuild keeps the idea ([05](../rebuild/05-strategy-and-architecture.md), [09 §4](../rebuild/09-ux.md)). The backlog described it as "a local in-browser repository behind the same hooks". Since then the client talks to the server only through the typed oRPC client, and every rule is enforced in server services (locks, policy, projections, logs). An in-browser repository would mean one of:

- a second implementation of every procedure for the browser, which drifts from the real one; or
- shipping `packages/server` plus PGlite (several MB of WebAssembly and all migrations) to the browser, breaking the rule that only the server host imports `@mausritter/server` and dragging in Node-only code.

Neither is "small", and both would demo something that is not quite the product.

## Decision

- **Try the demo** (a plain form POST to `/api/demo`) creates a throwaway account through Better Auth, signs the visitor in, and seeds a demo campaign with the real procedures: a generated hexcrawl with the party placed, a player's mouse (owned by a second throwaway "demo player" who cannot sign in), two SRD example factions, an encounter table and a welcome handout. The visitor is the GM.
- Demo accounts are recorded in `demo_account` with an expiry of **24 hours**. Expired demos (their users and the campaigns they created) are purged when the next demo starts, so no scheduled job is needed.
- **Abuse limits:** 5 demos per IP address per hour (the address is stored only as a salted SHA-256 hash) and 200 per hour overall. The route only accepts same-origin POSTs, and does not replace a real signed-in session (it sends a signed-in user to their campaigns; a demo user returns to their demo campaign).
- `me.get` exposes `demoExpiresAt`, and the app shows a banner while signed in to a demo.

## Consequences

The demo is the real product, including realtime and all rules, with no second code path. It costs database rows for up to a day per visitor, bounded by the limits above. A visitor cannot keep a demo campaign by registering (converting a demo account is not supported); the banner says so. Inviting real users into a demo campaign works, but the campaign disappears with the demo.
