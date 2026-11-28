import { PlacePage } from '@/features/sites/places-page';

export const metadata = { title: 'Place' };

export default async function Page({ params }: { params: Promise<{ campaignId: string; siteId: string }> }) {
  const { campaignId, siteId } = await params;
  return <PlacePage campaignId={campaignId} siteId={siteId} />;
}
