import { GeneratorsPage } from '@/features/generators/generators-page';

export const metadata = { title: 'Generators' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return <GeneratorsPage campaignId={campaignId} />;
}
