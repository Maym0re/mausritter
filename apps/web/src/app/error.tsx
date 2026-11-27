'use client';

import Link from 'next/link';
import { useEffect } from 'react';

/** Route-level boundary: a rendering bug shows a recoverable page instead of a blank screen. */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('route error', { message: error.message, digest: error.digest });
  }, [error]);
  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="font-display text-3xl">A mouse tripped over the dice</h1>
      <p className="mt-2 text-ink-muted">Something broke while showing this page. Your saved data is safe.</p>
      {error.digest ? <p className="mt-1 text-xs text-ink-muted">Reference: {error.digest}</p> : null}
      <div className="mt-5 flex justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-[var(--radius-card)] bg-accent px-4 py-2 text-sm font-medium text-on-accent hover:bg-accent-hover"
        >
          Try again
        </button>
        <Link
          href="/campaigns"
          className="rounded-[var(--radius-card)] border border-rule px-4 py-2 text-sm text-ink hover:bg-paper-sunken"
        >
          Your campaigns
        </Link>
      </div>
    </div>
  );
}
