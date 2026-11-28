import { SessionsPage } from '@/features/sessions/sessions-page';

export const metadata = { title: 'Sessions' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return <SessionsPage campaignId={campaignId} />;
}
