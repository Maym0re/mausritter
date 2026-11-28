import { PresentPage } from '@/features/play/present-page';

export const metadata = { title: 'Shared screen' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return <PresentPage campaignId={campaignId} />;
}
