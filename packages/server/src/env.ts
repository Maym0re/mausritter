import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** pglite://./.data/dev (local), pglite://memory (tests), postgres://… (Neon). */
  DATABASE_URL: z.string().min(1).default('pglite://./.data/dev'),
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  /** Public origin of the app, e.g. http://localhost:3000 or https://<project>.vercel.app */
  APP_URL: z.url().default('http://localhost:3000'),
  /** Apply migrations on first connection (local dev only; production runs them in CI). */
  AUTO_MIGRATE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof EnvSchema>;

export function readEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${details}`);
  }
  return parsed.data;
}
