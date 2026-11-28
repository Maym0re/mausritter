'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useT } from '@/i18n/client';
import { shell } from '@/i18n/messages/shell';

/** Route-level boundary: a rendering bug shows a recoverable page instead of a blank screen. */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useT(shell);
  useEffect(() => {
    console.error('route error', { message: error.message, digest: error.digest });
  }, [error]);
  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="font-display text-3xl">{t('errorTitle')}</h1>
      <p className="mt-2 text-ink-muted">{t('errorText')}</p>
      {error.digest ? (
        <p className="mt-1 text-xs text-ink-muted">{t('errorReference', { digest: error.digest })}</p>
      ) : null}
      <div className="mt-5 flex justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-[var(--radius-card)] bg-accent px-4 py-2 text-sm font-medium text-on-accent hover:bg-accent-hover"
        >
          {t('tryAgain')}
        </button>
        <Link
          href="/campaigns"
          className="rounded-[var(--radius-card)] border border-rule px-4 py-2 text-sm text-ink hover:bg-paper-sunken"
        >
          {t('yourCampaigns')}
        </Link>
      </div>
    </div>
  );
}
