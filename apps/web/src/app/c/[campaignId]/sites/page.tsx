import { Suspense } from 'react';
import { SitesPage } from '@/features/sites/sites-page';

export const metadata = { title: 'Adventure sites' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return (
    <Suspense>
      <SitesPage campaignId={campaignId} />
    </Suspense>
  );
}
