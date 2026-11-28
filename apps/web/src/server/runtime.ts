import 'server-only';
import {
  createAuth,
  createDb,
  InMemoryRealtime,
  migrateDb,
  readEnv,
  realtimeBroker,
  objectStorage,
  S3BlobStore,
  UpstashRealtime,
  type BlobStore,
  type RealtimePublisher,
  type RealtimeSubscriber,
  type Auth,
  type Ctx,
  type DbHandle,
} from '@mausritter/server';
import { LOCALE_COOKIE, pickLocale, type Locale } from '@/i18n/core';

/**
 * Process-wide singletons for the Next.js server. The only file (besides route handlers)
 * that may import @mausritter/server.
 *
 * Realtime: with UPSTASH_REDIS_REST_URL/TOKEN set, events go through the hosted broker, so every serverless
 * instance hears them (ADR 0015). Without it, InMemoryRealtime fans out within one server process (local dev,
 * self-hosting), and on serverless clients fall back to polling (docs/rebuild/08 §2).
 */
type Runtime = {
  db: DbHandle;
  auth: Auth;
  realtime: RealtimePublisher & RealtimeSubscriber;
  realtimeKind: 'upstash' | 'in-memory';
  /** Object storage for images (ADR 0016); undefined keeps the bytes in Postgres. */
  blobs: BlobStore | undefined;
};

const globalForRuntime = globalThis as unknown as { __mausritterRuntime?: Promise<Runtime> };

async function boot(): Promise<Runtime> {
  const env = readEnv();
  const db = await createDb(env.DATABASE_URL);
  if (env.AUTO_MIGRATE || db.kind === 'pglite') await migrateDb(db);
  const auth = createAuth({
    db: db.db,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.APP_URL,
    production: env.NODE_ENV === 'production',
  });
  const broker = realtimeBroker(env);
  const storage = objectStorage(env);
  const blobs = storage ? new S3BlobStore(storage) : undefined;
  return broker
    ? { db, auth, blobs, realtime: new UpstashRealtime(broker), realtimeKind: 'upstash' }
    : { db, auth, blobs, realtime: new InMemoryRealtime(), realtimeKind: 'in-memory' };
}

export function getRuntime(): Promise<Runtime> {
  globalForRuntime.__mausritterRuntime ??= boot().catch((e) => {
    globalForRuntime.__mausritterRuntime = undefined;
    throw e;
  });
  return globalForRuntime.__mausritterRuntime;
}

export async function getSessionUserId(headers: Headers): Promise<string | null> {
  const { auth } = await getRuntime();
  const session = await auth.api.getSession({ headers });
  return session?.user.id ?? null;
}

export async function createContext(request: Request): Promise<Ctx> {
  const runtime = await getRuntime();
  return {
    db: runtime.db.db,
    userId: await getSessionUserId(request.headers),
    realtime: runtime.realtime,
    blobs: runtime.blobs,
    now: () => new Date(),
    commandId: commandIdFrom(request.headers),
    locale: localeFrom(request.headers),
  };
}

/** The reader's language for server-written text (log, recaps): same choice as the pages (src/i18n/server.ts). */
function localeFrom(headers: Headers): Locale {
  return pickLocale(cookieValue(headers.get('cookie'), LOCALE_COOKIE), headers.get('accept-language'));
}

function cookieValue(header: string | null, name: string): string | null {
  for (const part of (header ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The client sends a fresh id per call and reuses it on a retry (src/lib/orpc.ts). Anything else is ignored. */
function commandIdFrom(headers: Headers): string | null {
  const value = headers.get('x-command-id');
  return value && UUID.test(value) ? value.toLowerCase() : null;
}
