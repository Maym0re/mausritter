import { TablesPage } from '@/features/tables/tables-page';

export const metadata = { title: 'Roll tables' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return <TablesPage campaignId={campaignId} />;
}
