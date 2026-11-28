'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { orpc } from '@/lib/orpc';
import { Badge, Card, PageTitle } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';
import { LiveStatus } from '@/features/campaigns/presence';
import { useT } from '@/i18n/client';
import { places } from '@/i18n/messages/places';
import { LocationMap } from './location-map';

/** The location maps a member may open: every map for GMs, the shared ones for players. */
export function PlacesPage({ campaignId }: { campaignId: string }) {
  const t = useT(places);
  const ref = { input: { campaignId } };
  const campaign = useQuery(orpc.campaign.get.queryOptions(ref));
  const list = useQuery(orpc.sites.locations.queryOptions(ref));
  const { live } = useCampaignEvents(campaignId);
  const isGm = campaign.data?.role === 'gm';
  return (
    <div className="space-y-4">
      <PageTitle aside={<LiveStatus campaignId={campaignId} where="other" live={live} />}>
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data?.name ?? '…'}
        </Link>{' '}
        · {t('places')}
      </PageTitle>
      <p className="text-sm text-ink-muted">{t('intro')}</p>
      {list.data && list.data.length === 0 ? (
        <Card>
          <p className="text-sm text-ink-muted">{isGm ? t('noneGm') : t('nonePlayer')}</p>
        </Card>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {(list.data ?? []).map((l) => (
            <li key={l.siteId} className="flex items-center gap-3 py-3">
              <Link
                href={`/c/${campaignId}/places/${l.siteId}`}
                className="font-heading text-xl hover:text-accent"
              >
                {l.name}
              </Link>
              {isGm && !l.shared ? <Badge tone="gm">{t('notShared')}</Badge> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PlacePage({ campaignId, siteId }: { campaignId: string; siteId: string }) {
  const t = useT(places);
  const router = useRouter();
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const location = useQuery(orpc.sites.location.queryOptions({ input: { campaignId, siteId } }));
  const { live } = useCampaignEvents(campaignId);
  const isGm = campaign.data?.role === 'gm';
  return (
    <div className="space-y-4">
      <PageTitle aside={<LiveStatus campaignId={campaignId} where="other" live={live} />}>
        <Link href={`/c/${campaignId}/places`} className="hover:text-accent">
          {t('places')}
        </Link>{' '}
        · {location.data?.name ?? '…'}
      </PageTitle>
      <div className="flex gap-4 text-sm">
        <Link href={`/c/${campaignId}/places`} className="text-accent underline">
          {t('backToPlaces')}
        </Link>
        {isGm ? (
          <Link href={`/c/${campaignId}/sites/${siteId}`} className="text-accent underline">
            {t('backToSite')}
          </Link>
        ) : null}
      </div>
      {campaign.data ? (
        <LocationMap
          campaignId={campaignId}
          siteId={siteId}
          isGm={isGm}
          onRemoved={() => router.push(`/c/${campaignId}/sites/${siteId}`)}
        />
      ) : null}
    </div>
  );
}
