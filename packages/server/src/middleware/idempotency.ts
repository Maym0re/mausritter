import { and, eq, lt } from 'drizzle-orm';
import type { Ctx } from '../context';
import { commandReceipt } from '../db/schema';

/** Procedures that only read, or are ephemeral (a map ping), are never recorded (their last path segment). */
const READS = new Set([
  'get',
  'list',
  'state',
  'log',
  'members',
  'preview',
  'exportMap',
  'heartbeat',
  'ping',
]);
export const RECEIPT_TTL_MS = 24 * 60 * 60 * 1000;

export const isReadPath = (path: readonly string[]) => READS.has(path.at(-1) ?? '');

/**
 * Replays a command's first result when the same `x-command-id` arrives again from the same user (a retry after
 * a lost response), instead of running it twice. Failed commands are not recorded, so a retry runs again.
 */
export async function withIdempotency<T>(
  context: Ctx & { userId: string },
  path: readonly string[],
  run: () => Promise<T>,
  replay: (stored: unknown) => T | PromiseLike<T>,
): Promise<T> {
  const id = context.commandId;
  // Without a path (a direct server-side call) we can't tell commands from reads, so nothing is recorded.
  if (!id || path.length === 0 || isReadPath(path)) return run();
  const name = path.join('.');
  const [hit] = await context.db
    .select()
    .from(commandReceipt)
    .where(and(eq(commandReceipt.id, id), eq(commandReceipt.userId, context.userId)))
    .limit(1);
  if (hit && hit.path === name) return replay(hit.output);
  const result = await run();
  if (!hit) {
    const now = context.now();
    await context.db
      .insert(commandReceipt)
      .values({
        id,
        userId: context.userId,
        path: name,
        output: (result as { output?: unknown }).output ?? null,
        createdAt: now,
      })
      .onConflictDoNothing();
    // Opportunistic cleanup keeps the table small without a scheduled job.
    if (Math.floor(now.getTime() / 1000) % 50 === 0) {
      await context.db
        .delete(commandReceipt)
        .where(lt(commandReceipt.createdAt, new Date(now.getTime() - RECEIPT_TTL_MS)));
    }
  }
  return result;
}
