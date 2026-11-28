'use client';

import { useQuery } from '@tanstack/react-query';
import { authClient } from '@/lib/auth-client';
import { orpc } from '@/lib/orpc';
import { useLocale, useT } from '@/i18n/client';
import { shell } from '@/i18n/messages/shell';

/** Shown while signed in to a throwaway demo account (ADR 0013). */
export function DemoBanner() {
  const session = authClient.useSession();
  const locale = useLocale();
  const t = useT(shell);
  const me = useQuery({ ...orpc.me.get.queryOptions(), enabled: Boolean(session.data) });
  const expires = me.data?.demoExpiresAt;
  if (!session.data || !expires) return null;
  const at = new Date(expires).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <div
      role="note"
      aria-label={t('demoLabel')}
      className="border-b border-warn/40 bg-paper-sunken px-4 py-2 text-center text-sm"
    >
      {t('demoBanner', { at })}
    </div>
  );
}
