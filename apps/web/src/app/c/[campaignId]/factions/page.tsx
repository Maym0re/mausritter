import { FactionsPage } from '@/features/factions/factions-page';

export const metadata = { title: 'Factions' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return <FactionsPage campaignId={campaignId} />;
}
