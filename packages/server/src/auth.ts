import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Db } from './db/client';
import { authSchema } from './db/schema';

export type AuthOptions = {
  db: Db;
  secret: string;
  baseURL: string;
  production: boolean;
  /** Defaults to `production`; tests switch it on explicitly. */
  rateLimit?: boolean;
};

/**
 * Per-IP limits (audit M2). A whole table often shares one home network, so sign-up allows a
 * group to register together; sign-in is tighter to slow password guessing.
 */
export const AUTH_RATE_LIMITS = {
  window: 60,
  max: 60,
  customRules: {
    '/sign-in/email': { window: 60, max: 10 },
    '/sign-up/email': { window: 600, max: 12 },
    // Reading the session is cheap and happens on every page load for everyone on a shared home network.
    '/get-session': { window: 60, max: 600 },
  },
} as const;

/**
 * Better Auth with database sessions in our own Postgres (docs/rebuild/05 §3.1).
 * Email + password for now; OAuth providers (Discord/Google) are backlog item B-058.
 */
export function createAuth({ db, secret, baseURL, production, rateLimit = production }: AuthOptions) {
  return betterAuth({
    secret,
    baseURL,
    database: drizzleAdapter(db, { provider: 'pg', schema: authSchema }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128, autoSignIn: true },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    // Counters live in Postgres: in-memory counters reset per serverless instance.
    rateLimit: { enabled: rateLimit, storage: 'database', ...AUTH_RATE_LIMITS },
    advanced: { useSecureCookies: production },
  });
}

export type Auth = ReturnType<typeof createAuth>;
