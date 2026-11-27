import { ORPCError } from '@orpc/client';

const NETWORK = /failed to fetch|load failed|networkerror|network request failed/i;

/** True when the server says the session is missing or expired. */
export function isUnauthorized(error: unknown): boolean {
  return error instanceof ORPCError && (error.code === 'UNAUTHORIZED' || error.status === 401);
}

/**
 * Human-readable message for any RPC error. Declared contract errors carry their own message;
 * transport failures and undeclared server errors get a plain explanation instead of a stack-ish string.
 */
export function errorMessage(error: unknown): string {
  if (error instanceof ORPCError) {
    if (error.defined && error.message) return error.message;
    if (error.status === 401) return 'Your session has ended. Please sign in again.';
    if (error.status === 429) return 'Too many requests. Wait a moment and try again.';
    if (error.status >= 500) return 'The server had a problem. Please try again in a moment.';
    if (error.message) return error.message;
  }
  if (error instanceof Error) {
    if (NETWORK.test(error.message)) return 'Can’t reach the server. Check your connection and try again.';
    if (error.message) return error.message;
  }
  return 'Something went wrong. Please try again.';
}
