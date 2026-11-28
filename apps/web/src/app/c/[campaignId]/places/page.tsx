import { PlacesPage } from '@/features/sites/places-page';

export const metadata = { title: 'Places' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return <PlacesPage campaignId={campaignId} />;
}
