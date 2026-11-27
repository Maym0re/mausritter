import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Db } from './db/client';
import { authSchema } from './db/schema';

export type AuthOptions = { db: Db; secret: string; baseURL: string; production: boolean };

/**
 * Better Auth with database sessions in our own Postgres (docs/rebuild/05 §3.1).
 * Email + password for now; OAuth providers (Discord/Google) are backlog item B-058.
 */
export function createAuth({ db, secret, baseURL, production }: AuthOptions) {
  return betterAuth({
    secret,
    baseURL,
    database: drizzleAdapter(db, { provider: 'pg', schema: authSchema }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128, autoSignIn: true },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: production, window: 60, max: 30 },
    advanced: { useSecureCookies: production },
  });
}

export type Auth = ReturnType<typeof createAuth>;
