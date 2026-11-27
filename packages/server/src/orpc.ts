import { implement, ORPCError } from '@orpc/server';
import { contract } from '@mausritter/contracts';
import type { AuthedCtx, Ctx } from './context';
import { AppError } from './errors';

/** Implementer bound to the shared contract: handlers can't drift from it without a type error. */
export const pub = implement(contract).$context<Ctx>();

export const authed = pub.use(({ context, next }) => {
  if (!context.userId) throw new ORPCError('UNAUTHORIZED', { status: 401, message: 'Sign in required' });
  return next({ context: { userId: context.userId } satisfies Pick<AuthedCtx, 'userId'> });
});

/** Narrows the merged middleware context back to AuthedCtx for services. */
export const asAuthed = (context: Ctx & { userId: string }): AuthedCtx => context;

type ErrorFactory = (options?: { data?: unknown }) => Error;

/**
 * Runs a service call and converts AppError into the procedure's declared, typed error
 * (clients see `isDefinedError(e) && e.code === '…'`). Unknown errors propagate as 500s.
 */
export async function run<T>(errors: object, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AppError) {
      const factory = (errors as Record<string, ErrorFactory | undefined>)[e.code];
      if (factory) throw factory(e.data ? { data: e.data } : undefined);
      throw new ORPCError(e.code, { data: e.data });
    }
    throw e;
  }
}
