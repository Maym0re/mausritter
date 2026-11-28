'use client';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { ORPCError } from '@orpc/client';
import { isUnauthorized } from '@/lib/errors';
import { I18nProvider } from '@/i18n/client';
import type { Locale } from '@/i18n/core';

const isTransient = (error: unknown) => (error instanceof ORPCError ? error.status >= 500 : true);

/** An expired session sends the user to sign in and back here afterwards, instead of failing every query. */
function onAuthError(error: unknown) {
  if (!isUnauthorized(error) || typeof window === 'undefined') return;
  const { pathname, search } = window.location;
  if (pathname.startsWith('/login') || pathname.startsWith('/register')) return;
  window.location.assign(`/login?next=${encodeURIComponent(pathname + search)}`);
}

export function Providers({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError: onAuthError }),
        mutationCache: new MutationCache({ onError: onAuthError }),
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: true,
            // Retry once, and only for transient failures (network, 5xx); never for declared errors or 401.
            retry: (count, error) => count < 1 && isTransient(error),
          },
        },
      }),
  );
  return (
    <I18nProvider locale={locale}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </I18nProvider>
  );
}
