import { TablePage } from '@/features/play/table-page';

export const metadata = { title: 'Table' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return <TablePage campaignId={campaignId} />;
}
