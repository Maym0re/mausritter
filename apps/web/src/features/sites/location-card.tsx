'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { orpc } from '@/lib/orpc';
import { Badge, Card } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { places } from '@/i18n/messages/places';
import { LocationUpload } from './location-map';

/** On a site's prep page: add a location map, or open the one it has. */
export function LocationCard({ campaignId, siteId }: { campaignId: string; siteId: string }) {
  const t = useT(places);
  const list = useQuery(orpc.sites.locations.queryOptions({ input: { campaignId } }));
  const mine = list.data?.find((l) => l.siteId === siteId);
  if (list.isPending) return null;
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-heading text-xl">{t('locationMap')}</h2>
        {mine && !mine.shared ? <Badge tone="gm">{t('notShared')}</Badge> : null}
      </div>
      {mine ? (
        <Link href={`/c/${campaignId}/places/${siteId}`} className="mt-2 inline-block text-accent underline">
          {t('openMap')}
        </Link>
      ) : (
        <div className="mt-2 space-y-2">
          <p className="text-sm text-ink-muted">{t('locationHint')}</p>
          <LocationUpload campaignId={campaignId} siteId={siteId} />
        </div>
      )}
    </Card>
  );
}
