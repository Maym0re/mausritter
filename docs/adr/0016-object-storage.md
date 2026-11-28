# 0016 — S3-compatible object storage for images, with tombstones

**Status:** Accepted (2026-11-28). Extends ADR 0012: Postgres stays the default and keeps working.

## Context

Images (map images, portraits, location maps and their fogged copies) are stored as `bytea` (ADR 0012). That is fine for a table or two, but it grows the database and its backups. ADR 0012 planned an R2 adapter once an account exists.

## Decision

- **A small port:** `BlobStore` (`packages/server/src/assets/blobs.ts`: put, get, delete).
  - `S3BlobStore` talks to any S3-compatible service (Cloudflare R2, AWS S3, MinIO) with path-style URLs. It signs requests with AWS Signature Version 4 implemented on `node:crypto`; a unit test checks it against the AWS documentation's example signature. No SDK.
  - `MemoryBlobStore` is for tests.
- **Selection:** it is used when `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` are set (`S3_REGION` defaults to `auto` for R2). A partial configuration fails at boot.
- **Mixed storage:** the `asset` row always holds the metadata. `data` holds the bytes for Postgres storage; `storage_key` points at the object otherwise. Existing images keep loading from Postgres after storage is switched on, so no data copy is needed.
- **Uploads:** the object is put before the row is inserted. A failed transaction can leave an unreferenced object behind (rare, harmless), but never a row without bytes.
- **Deletes:** a trigger (migration 0022) writes a `blob_tombstone` row whenever an asset that has a `storage_key` is deleted, in the same transaction. This includes deletes by cascade, when a campaign or a demo account goes.
  - `sweepTombstones` deletes the objects later, outside the deciding transaction: on every upload, only tombstones older than a minute.
  - A rolled-back delete therefore never loses an object.
- **Serving:** objects stay private. The app serves them through its authorised `/api/assets` route, same-origin, so canvases that draw them (PNG export, fog rendering) are not tainted. A CDN or presigned URLs would need CORS and would bypass the visibility checks.

## Consequences

- Image bytes leave the database when storage is configured.
- Serving still goes through a function, which is fine at table scale.
- Tombstones only drain when someone uploads; a quiet campaign keeps a few until then.
- Objects left by failed uploads are not swept. Listing the bucket against `asset.storage_key` would find them, if that ever matters.
