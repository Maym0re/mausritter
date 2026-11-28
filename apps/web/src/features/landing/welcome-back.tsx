'use client';

import Link from 'next/link';
import { authClient } from '@/lib/auth-client';
import { useT } from '@/i18n/client';
import { shell } from '@/i18n/messages/shell';

/** Returning, signed-in users get a direct way back to their campaigns at the top of the page. */
export function WelcomeBack() {
  const t = useT(shell);
  const session = authClient.useSession();
  if (!session.data) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 border-b border-rule py-3 text-sm">
      <span>{t('welcomeBack', { name: session.data.user.name })}</span>
      <Link className="font-medium text-accent underline underline-offset-2" href="/campaigns">
        {t('continueCta')} →
      </Link>
    </div>
  );
}
