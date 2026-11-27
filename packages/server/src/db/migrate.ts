import { existsSync } from 'node:fs';
import path from 'node:path';
import type { DbHandle } from './client';

/**
 * Locates packages/server/drizzle at runtime. (A static `new URL(…, import.meta.url)` breaks once the
 * package is bundled by Next.js, because import.meta.url then points into .next/.)
 * Override with MIGRATIONS_DIR when running from an unusual working directory.
 */
export function findMigrationsFolder(cwd: string = process.cwd()): string {
  const candidates = [
    process.env.MIGRATIONS_DIR,
    path.join(cwd, 'drizzle'),
    path.join(cwd, 'packages', 'server', 'drizzle'),
    path.join(cwd, '..', '..', 'packages', 'server', 'drizzle'),
  ].filter((p): p is string => Boolean(p));
  const found = candidates.find((p) => existsSync(path.join(p, 'meta', '_journal.json')));
  if (!found)
    throw new Error(`Migrations folder not found (looked in: ${candidates.join(', ')}). Set MIGRATIONS_DIR.`);
  return found;
}

/** Applies committed SQL migrations from packages/server/drizzle. */
export async function migrateDb(
  handle: DbHandle,
  migrationsFolder: string = findMigrationsFolder(),
): Promise<void> {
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
