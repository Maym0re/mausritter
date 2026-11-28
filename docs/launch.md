# Launch: deploying Burrow and cutting over from the old app

The rebuild lives on the `rebuild` branch. The old app on `main` keeps running until the cut-over below. Each step says who does it. Accounts and secrets are the owner's; nothing here needs a paid plan to start.

## 1. Services (owner)

| Service                      | What for                                            | Setting up                                                                                                                                                                                              |
| ---------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Neon** (Postgres)          | All data                                            | Create a project; turn on point-in-time restore (PITR) on the plan you choose. Copy the **pooled** connection string.                                                                                   |
| **Upstash Redis**            | Live updates across serverless instances (ADR 0015) | Create a Redis database, or add it from the Vercel Marketplace. Copy the **REST** URL and token.                                                                                                        |
| **Cloudflare R2** (optional) | Image bytes out of Postgres (ADR 0016)              | Create a private bucket, plus an R2 API token with "Object Read & Write" limited to that bucket. The endpoint is `https://<account-id>.r2.cloudflarestorage.com`. Skip this to keep images in Postgres. |
| **Vercel**                   | Hosting                                             | One project for the monorepo: root directory `apps/web`, framework Next.js, install command `pnpm install`. Production branch: `rebuild` for now, `main` after the cut-over.                            |

## 2. Environment variables (Vercel → Project → Settings → Environment Variables)

| Variable                                                               | Value                                                                      |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`                                                         | Neon pooled connection string (`postgresql://…`)                           |
| `BETTER_AUTH_SECRET`                                                   | `openssl rand -base64 32` (different for preview and production)           |
| `APP_URL`                                                              | The public origin, e.g. `https://burrow.example` (previews: their own URL) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                   | From Upstash. `KV_REST_API_URL` / `KV_REST_API_TOKEN` also work.           |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | From R2 (all four, or none); `S3_REGION` defaults to `auto`                |

Leave `AUTO_MIGRATE` unset in production: migrations run as a separate step.

## 3. First deployment (owner, with the commands below)

1. **Migrate a Neon branch first:** create a branch called `staging` in Neon, then run `DATABASE_URL=<staging url> pnpm db:migrate`. This applies `packages/server/drizzle/*.sql`, including the trigger in 0022. Check it finishes without errors.
2. **Deploy a preview** from `rebuild` that points at the staging branch.
3. **Smoke test:**
   - `GET /api/health` should answer `{"ok":true,"db":"up","realtime":"upstash","storage":"object"}`, or `"database"` without R2.
   - Register two accounts in two browsers.
   - Create a campaign, invite the other account and make a mouse.
   - Roll dice and check the other browser sees the roll within a second or two.
   - Upload a portrait and check it shows for both.
   - Start the demo from the landing page.
4. **Production:** run the same migration against the main Neon branch, then promote.

## 4. Playtest (owner and the table)

Run one real session before the cut-over, and note anything that slowed the table down. That list beats any backlog.

## 5. Cut-over from the old app

| Step                                                                                                                    | Who                             |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Deploy the C1 patch to the old app, or freeze it (B-001).                                                               | Owner                           |
| Dump the old production database and keep the file (B-002).                                                             | Owner                           |
| Decide whether old campaigns move over (Q-D1). If yes, B-038 imports them; it's a one-off script against the dump.      | Owner decides; script by Claude |
| Open a PR `rebuild` → `main`, wait for CI to pass, then merge.                                                          | Claude prepares; owner merges   |
| Switch the Vercel production branch to `main`, and remove the failing `mausritter-b2u9` and duplicate projects (B-011). | Owner                           |
| Point the domain at the new deployment. Keep the old deployment one click away in Vercel for a week.                    | Owner                           |

**Rollback:** promote the previous deployment in Vercel. The old app's database is untouched by the rebuild, which uses its own Neon project.

## 6. Still open, and not blocking

- Error reporting (Sentry or similar) and log drains (B-011): decide once real traffic exists.
- Condition card texts (Q-R1, B-035), hex tile provenance (Q-L1), OAuth apps (B-058).
- SRD text in Russian (B-059): needs our own CC BY translation or the publisher's permission.
