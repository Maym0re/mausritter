import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** pglite://./.data/dev (local), pglite://memory (tests), postgres://… (Neon). */
  DATABASE_URL: z.string().min(1).default('pglite://./.data/dev'),
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  /** Public origin of the app, e.g. http://localhost:3000 or https://<project>.vercel.app */
  APP_URL: z.url().default('http://localhost:3000'),
  /** Apply migrations on first connection (local dev only; production runs them in CI). */
  /**
   * Hosted realtime broker (Upstash Redis REST). Without it, realtime fans out in one process only and clients
   * fall back to polling on serverless hosting. The KV_* names are accepted as aliases.
   */
  UPSTASH_REDIS_REST_URL: z.url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  /**
   * S3-compatible object storage for images (ADR 0016), e.g. Cloudflare R2. All four (plus an optional region) or
   * none; without them, image bytes stay in Postgres (ADR 0012).
   */
  S3_ENDPOINT: z.url().optional(),
  S3_BUCKET: z.string().min(1).optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  S3_REGION: z.string().min(1).default('auto'),
  AUTO_MIGRATE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof EnvSchema>;

/** Object storage settings, or null to keep images in Postgres. Half a configuration is an error, not a fallback. */
export function objectStorage(env: Env) {
  const parts = [env.S3_ENDPOINT, env.S3_BUCKET, env.S3_ACCESS_KEY_ID, env.S3_SECRET_ACCESS_KEY];
  if (parts.every((p) => !p)) return null;
  if (parts.some((p) => !p))
    throw new Error(
      'Invalid environment: set all of S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY',
    );
  return {
    endpoint: env.S3_ENDPOINT!,
    bucket: env.S3_BUCKET!,
    accessKeyId: env.S3_ACCESS_KEY_ID!,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
    region: env.S3_REGION,
  };
}

export const realtimeBroker = (env: Env) =>
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? { url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN }
    : null;

export function readEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = EnvSchema.safeParse({
    ...source,
    UPSTASH_REDIS_REST_URL: source.UPSTASH_REDIS_REST_URL || source.KV_REST_API_URL || undefined,
    UPSTASH_REDIS_REST_TOKEN: source.UPSTASH_REDIS_REST_TOKEN || source.KV_REST_API_TOKEN || undefined,
  });
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${details}`);
  }
  return parsed.data;
}
