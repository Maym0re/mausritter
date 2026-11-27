import { sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { schema, type Schema } from './schema';

/** Driver-independent database handle used by repositories (PGlite locally/tests, Neon in production). */
export type Db = PgDatabase<PgQueryResultHKT, Schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export type DbHandle = { db: Db; kind: 'pglite' | 'neon'; close: () => Promise<void> };

/**
 * DATABASE_URL forms:
 *   pglite://memory          in-memory Postgres (tests)
 *   pglite://./.data/dev     file-backed Postgres for local development
 *   postgres://… / postgresql://…   Neon (pooled, WebSocket driver: supports interactive transactions)
 */
export async function createDb(url: string): Promise<DbHandle> {
  if (url.startsWith('pglite://')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const location = url.slice('pglite://'.length);
    if (location !== 'memory') {
      const { mkdirSync } = await import('node:fs');
      mkdirSync(location, { recursive: true });
    }
    const client = location === 'memory' ? new PGlite() : new PGlite(location);
    const db = drizzle(client, { schema }) as unknown as Db;
    return { db, kind: 'pglite', close: () => client.close() };
  }
  if (url.startsWith('postgres://') || url.startsWith('postgresql://')) {
    const { Pool } = await import('@neondatabase/serverless');
    const { drizzle } = await import('drizzle-orm/neon-serverless');
    const pool = new Pool({ connectionString: url });
    const db = drizzle(pool, { schema }) as unknown as Db;
    return { db, kind: 'neon', close: () => pool.end() };
  }
  throw new Error('DATABASE_URL must start with pglite:// or postgres(ql)://');
}

/** Cheap liveness check for the health route: one round trip, no table access. */
export async function pingDb(handle: DbHandle): Promise<void> {
  await handle.db.execute(sql`select 1`);
}
