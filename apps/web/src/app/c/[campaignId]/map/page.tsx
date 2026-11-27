import { Suspense } from 'react';
import { MapPage } from '@/features/map/map-page';

export const metadata = { title: 'Map' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return (
    <Suspense>
      <MapPage campaignId={campaignId} />
    </Suspense>
  );
}
