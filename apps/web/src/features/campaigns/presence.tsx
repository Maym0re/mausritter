'use client';

import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PRESENCE_HEARTBEAT_SECONDS, type PresenceDto } from '@mausritter/contracts';
import { client, orpc } from '@/lib/orpc';
import { useT } from '@/i18n/client';
import { common } from '@/i18n/messages/common';

type Place = PresenceDto['where'];

const PLACE_KEY = {
  campaign: 'placeCampaign',
  table: 'placeTable',
  map: 'placeMap',
  sheet: 'placeSheet',
  notes: 'placeNotes',
  sessions: 'placeSessions',
  other: 'placeOther',
} as const satisfies Record<Place, keyof typeof common.en>;

/**
 * Says "I am here" every 30 seconds while the page is visible (and right away when it becomes visible again),
 * and returns who else is online in the campaign (B-061).
 */
export function usePresence(campaignId: string, where: Place) {
  const queryClient = useQueryClient();
  const online = useQuery(
    orpc.presence.list.queryOptions({
      input: { campaignId },
      refetchInterval: PRESENCE_HEARTBEAT_SECONDS * 1000,
    }),
  );

  useEffect(() => {
    let stopped = false;
    const key = orpc.presence.list.queryKey({ input: { campaignId } });
    const beat = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const list = await client.presence.heartbeat({ campaignId, where });
        if (!stopped) queryClient.setQueryData(key, list);
      } catch {
        // Presence is best effort; the next beat tries again.
      }
    };
    void beat();
    const timer = setInterval(() => void beat(), PRESENCE_HEARTBEAT_SECONDS * 1000);
    document.addEventListener('visibilitychange', beat);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', beat);
    };
  }, [campaignId, where, queryClient]);

  return online.data ?? [];
}

/** The page header's status: who is here (and where), plus whether live updates are connected. */
export function LiveStatus({
  campaignId,
  where,
  live,
  offlineText,
}: {
  campaignId: string;
  where: Place;
  live: boolean;
  offlineText?: string;
}) {
  const t = useT(common);
  const online = usePresence(campaignId, where);
  const me = useQuery(orpc.me.get.queryOptions());
  const others = online.filter((p) => p.userId !== me.data?.userId);
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
      {others.length > 0 ? (
        <ul aria-label={t('onlineNow')} className="flex flex-wrap items-center gap-x-2">
          {others.map((p) => (
            <li
              key={p.userId}
              title={t('isAt', { name: p.displayName, place: t(PLACE_KEY[p.where]) })}
              className="flex items-center gap-1"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-moss" aria-hidden />
              <span className="text-ink">{p.displayName}</span>
              {p.role === 'gm' ? <span className="text-dusk">{t('gm')}</span> : null}
              <span>· {t(PLACE_KEY[p.where])}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <span className="flex items-center gap-2" aria-live="polite">
        <span className={`h-2 w-2 rounded-full ${live ? 'bg-moss' : 'bg-warn'}`} aria-hidden />
        {live ? t('live') : (offlineText ?? t('reconnecting'))}
      </span>
    </span>
  );
}
