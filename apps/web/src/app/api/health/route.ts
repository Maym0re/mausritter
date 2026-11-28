import { pingDb } from '@mausritter/server';
import { getRuntime } from '@/server/runtime';

export const dynamic = 'force-dynamic';

/**
 * Liveness + database check for uptime monitors and post-deploy smoke tests (B-011).
 * Reveals nothing beyond up/down; errors are logged on the server, not returned.
 */
export async function GET() {
  const started = Date.now();
  try {
    const runtime = await getRuntime();
    await pingDb(runtime.db);
    return Response.json(
      {
        ok: true,
        db: 'up',
        realtime: runtime.realtimeKind,
        storage: runtime.blobs ? 'object' : 'database',
        ms: Date.now() - started,
      },
      { headers: { 'cache-control': 'no-store' } },
    );
  } catch (error) {
    console.error('health check failed', { error: String(error) });
    return Response.json(
      { ok: false, db: 'down' },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    );
  }
}
