import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createAuth, type Auth } from '../../src';
import { account, rateLimit, user } from '../../src/db/schema';
import { setupTestDb, type TestEnv } from './helpers';

let env: TestEnv;
let auth: Auth;

beforeAll(async () => {
  env = await setupTestDb();
  auth = createAuth({
    db: env.handle.db,
    secret: 'test-secret-test-secret-test-secret-123',
    baseURL: 'http://localhost:3000',
    production: false,
  });
});
afterAll(async () => env.handle.close());

describe('Better Auth on our schema', () => {
  it('signs up with email and password; the password is stored hashed', async () => {
    const res = await auth.api.signUpEmail({
      body: { email: 'bramble@example.test', password: 'correct horse', name: 'Bramble' },
    });
    expect(res.user).toMatchObject({ email: 'bramble@example.test', name: 'Bramble' });
    const [acc] = await env.handle.db.select().from(account).where(eq(account.userId, res.user.id));
    expect(acc?.providerId).toBe('credential');
    expect(acc?.password).toBeTruthy();
    expect(acc?.password).not.toContain('correct horse');
  });

  it('signs in with the right password and returns a session that resolves to the user', async () => {
    const { headers } = await auth.api.signInEmail({
      body: { email: 'bramble@example.test', password: 'correct horse' },
      returnHeaders: true,
    });
    const cookie = headers.get('set-cookie') ?? '';
    expect(cookie).toContain('session_token');
    const session = await auth.api.getSession({ headers: new Headers({ cookie: cookie.split(';')[0]! }) });
    const [row] = await env.handle.db.select().from(user).where(eq(user.email, 'bramble@example.test'));
    expect(session?.user.id).toBe(row?.id);
  });

  it('rejects a wrong password and too-short passwords', async () => {
    await expect(
      auth.api.signInEmail({ body: { email: 'bramble@example.test', password: 'wrong password' } }),
    ).rejects.toThrow();
    await expect(
      auth.api.signUpEmail({ body: { email: 'short@example.test', password: 'short', name: 'S' } }),
    ).rejects.toThrow();
  });
});

describe('rate limits (audit M2)', () => {
  it('blocks repeated sign-in attempts from one IP with 429, counted in Postgres', async () => {
    const limited = createAuth({
      db: env.handle.db,
      secret: 'test-secret-test-secret-test-secret-123',
      baseURL: 'http://localhost:3000',
      production: false,
      rateLimit: true,
    });
    const attempt = (ip: string) =>
      limited.handler(
        new Request('http://localhost:3000/api/auth/sign-in/email', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-forwarded-for': ip,
            origin: 'http://localhost:3000',
          },
          body: JSON.stringify({ email: 'bramble@example.test', password: 'wrong password' }),
        }),
      );
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await attempt('203.0.113.7')).status);
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
    // Another address is unaffected.
    expect((await attempt('203.0.113.8')).status).toBe(401);
    const rows = await env.handle.db.select().from(rateLimit);
    expect(rows.length).toBeGreaterThan(0);
  });
});
