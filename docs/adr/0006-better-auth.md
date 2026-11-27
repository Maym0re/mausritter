# 0006 — Better Auth with database sessions

**Status:** Accepted

## Context

NextAuth v4 is in maintenance; Auth.js is now stewarded by the Better Auth team, which recommends Better Auth for new projects.

## Decision

Better Auth with email and password, sessions stored in our Postgres via the Drizzle adapter. OAuth (Discord, Google) is backlog B-058.

## Consequences

Auth tables follow Better Auth's schema; covered by an integration test.

See docs/rebuild/05 §3.1.
