import 'server-only';
import { randomBytes, randomUUID } from 'node:crypto';
import { demoBlocked, findDemo, hashAddress, purgeExpiredDemos, readEnv, seedDemo } from '@mausritter/server';
import { getRuntime, getSessionUserId } from './runtime';

const redirect = (location: string, cookies: string[] = []) => {
  const headers = new Headers({ location, 'cache-control': 'no-store' });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(null, { status: 303, headers });
};

/** The first address in x-forwarded-for is the client on Vercel and behind most proxies. */
function clientAddress(headers: Headers): string {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip') || 'unknown';
}

/**
 * "Try the demo" (ADR 0013): a throwaway account signed in through Better Auth, plus a seeded demo campaign.
 * Same-origin POSTs only; never replaces a real signed-in session.
 */
export async function startDemo(request: Request): Promise<Response> {
  const env = readEnv();
  if (request.headers.get('origin') !== new URL(env.APP_URL).origin)
    return new Response('Forbidden', { status: 403 });

  const { db, auth, realtime } = await getRuntime();
  const signedIn = await getSessionUserId(request.headers);
  if (signedIn) {
    const demo = await findDemo(db.db, signedIn);
    return redirect(demo?.campaignId ? `/c/${demo.campaignId}/table` : '/campaigns');
  }

  const now = new Date();
  try {
    await purgeExpiredDemos(db.db, now);
  } catch (error) {
    console.error('demo purge failed', { error: String(error) });
  }
  const ipHash = hashAddress(clientAddress(request.headers), env.BETTER_AUTH_SECRET);
  const blocked = await demoBlocked(db.db, ipHash, now);
  if (blocked) return redirect(`/?demo=${blocked}`);

  try {
    const id = randomUUID();
    const { headers, response } = await auth.api.signUpEmail({
      body: { name: 'Demo GM', email: `demo-${id}@demo.invalid`, password: randomBytes(24).toString('hex') },
      returnHeaders: true,
    });
    const { campaignId } = await seedDemo(
      { db: db.db, realtime, now: () => new Date() },
      {
        gmUserId: response.user.id,
        ipHash,
      },
    );
    return redirect(`/c/${campaignId}/table`, headers.getSetCookie());
  } catch (error) {
    console.error('demo start failed', { error: String(error) });
    return redirect('/?demo=error');
  }
}
