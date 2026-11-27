import { JoinInvite } from '@/features/campaigns/join-invite';

export const metadata = { title: 'Join a campaign' };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <JoinInvite token={token} />;
}
