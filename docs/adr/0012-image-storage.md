# 0012 — Map images in Postgres for now, behind an asset-store port

**Status:** Accepted; ADR 0016 adds optional object storage behind the same store (Postgres stays the default)

## Context

Map annotations include images (sketches, handout pictures pinned to the map). The plan ([07 §2.6](../rebuild/07-maps-and-generation.md)) was Cloudflare R2 with presigned uploads, which needs an account the project does not have yet (Q-A3). Vercel's filesystem is ephemeral, so local disk is not an option in production.

## Decision

- Images are stored as `bytea` in an `asset` table, behind a small port (`packages/server/src/assets/store.ts`: put, get, delete). An R2 adapter can replace it without touching the map module.
- Uploading and placing an image is one command (`map.addImage`), so there are no orphaned uploads; deleting the image removes its asset.
- The browser downscales to at most 2048 px and re-encodes as WebP before upload. The server trusts nothing from the client: it checks the file signature (PNG, JPEG or WebP), reads the real dimensions, and enforces quotas (2 MB per image, 20 images and 20 MB per campaign, 200 markers per map).
- Images are served by `GET /api/assets/{campaignId}/{assetId}` to campaign members only; players only get images that are visible to them on the map (shown to all and on a revealed hex).

## Consequences

Database size grows with images (bounded by the per-campaign quota). Serving goes through the app rather than a CDN, which is fine at table scale. Moving to R2 later means a data copy and a new adapter, not a schema change in the map.
