import { MapPage } from '@/features/map/map-page';

export const metadata = { title: 'Map' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return <MapPage campaignId={campaignId} />;
}
