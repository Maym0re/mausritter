# 0004 — oRPC contract-first API with intent commands and typed errors

**Status:** Accepted

## Context

The old API passed request bodies to Prisma (audit C1) and leaked ORM shapes to the UI.

## Decision

`packages/contracts` defines every procedure with strict Zod inputs, DTO outputs and declared error codes. The server `implement`s the contract; the client uses `ContractRouterClient<Contract>`. A test asserts every input rejects unknown keys.

## Consequences

No codegen. OpenAPI can be generated from the contract later if a third-party client appears.

See docs/rebuild/06.
