import { createDb, migrateDb, type DbHandle } from '../../src';
import { user } from '../../src/db/schema';
import { RecordingRealtime } from '../../src/realtime';
import type { Ctx } from '../../src/context';

export type TestEnv = {
  handle: DbHandle;
  realtime: RecordingRealtime;
  clock: { now: Date };
  ctx: (userId: string | null) => Ctx;
  addUser: (id: string, name: string) => Promise<void>;
};

export async function setupTestDb(): Promise<TestEnv> {
  const handle = await createDb('pglite://memory');
  await migrateDb(handle);
  const realtime = new RecordingRealtime();
  const clock = { now: new Date('2026-11-27T12:00:00Z') };
  return {
    handle,
    realtime,
    clock,
    ctx: (userId) => ({ db: handle.db, userId, realtime, now: () => clock.now }),
    addUser: async (id, name) => {
      await handle.db.insert(user).values({ id, name, email: `${id}@example.test`, emailVerified: true });
    },
  };
}
