'use client';

import { useQuery } from '@tanstack/react-query';
import { authClient } from '@/lib/auth-client';
import { orpc } from '@/lib/orpc';

/** Shown while signed in to a throwaway demo account (ADR 0013). */
export function DemoBanner() {
  const session = authClient.useSession();
  const me = useQuery({ ...orpc.me.get.queryOptions(), enabled: Boolean(session.data) });
  const expires = me.data?.demoExpiresAt;
  if (!session.data || !expires) return null;
  const at = new Date(expires).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <div
      role="note"
      aria-label="Demo"
      className="border-b border-warn/40 bg-paper-sunken px-4 py-2 text-center text-sm"
    >
      You’re trying a demo. Everything here is deleted on {at}. To keep a campaign, sign out and create an
      account.
    </div>
  );
}
