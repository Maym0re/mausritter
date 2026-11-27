import { fileURLToPath } from 'node:url';
import type { DbHandle } from './client';

export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url));

/** Applies committed SQL migrations from packages/server/drizzle. */
export async function migrateDb(handle: DbHandle, migrationsFolder = MIGRATIONS_FOLDER): Promise<void> {
  if (handle.kind === 'pglite') {
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- driver-specific type, same runtime object
    await migrate(handle.db as any, { migrationsFolder });
  } else {
    const { migrate } = await import('drizzle-orm/neon-serverless/migrator');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- driver-specific type, same runtime object
    await migrate(handle.db as any, { migrationsFolder });
  }
}
