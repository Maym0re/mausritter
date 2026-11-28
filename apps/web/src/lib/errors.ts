import { ORPCError } from '@orpc/client';
import { activeLocale } from '@/i18n/client';
import { translator } from '@/i18n/core';
import { errors } from '@/i18n/messages/errors';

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
  const locale = activeLocale();
  const t = translator(errors, locale);
  if (error instanceof ORPCError) {
    // Contract messages are English; other languages translate the common codes and fall back to them.
    if (locale !== 'en' && error.code in errors.en) return t(error.code as keyof typeof errors.en);
    if (error.defined && error.message) return error.message;
    if (error.status === 401) return t('sessionEnded');
    if (error.status === 429) return t('tooMany');
    if (error.status >= 500) return t('server');
    if (error.message) return error.message;
  }
  if (error instanceof Error) {
    if (NETWORK.test(error.message)) return t('network');
    if (error.message) return error.message;
  }
  return t('generic');
}
