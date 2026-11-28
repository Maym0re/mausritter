import type { Db } from './db/client';
import type { RealtimePublisher } from './realtime';
import type { BlobStore } from './assets/blobs';

/** Everything a procedure may use. Built per request by the Next.js route handler (or by tests). */
export type Ctx = {
  readonly db: Db;
  /** Null when the request has no valid session. */
  readonly userId: string | null;
  readonly realtime: RealtimePublisher;
  /** Injected clock: services never call Date.now() directly, so tests control time. */
  readonly now: () => Date;
  /** From the `x-command-id` header: lets a retried command replay its first result (see middleware/idempotency). */
  readonly commandId?: string | null;
  /** The reader's language for text the server writes (campaign log, recaps). English when undefined. */
  readonly locale?: 'en' | 'ru';
  /** Object storage for asset bytes (ADR 0016); bytes stay in Postgres when undefined. */
  readonly blobs?: BlobStore;
};

export type AuthedCtx = Ctx & { readonly userId: string };
