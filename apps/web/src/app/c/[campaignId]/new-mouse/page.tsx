import { CreateMouse } from '@/features/characters/create-mouse';

export const metadata = { title: 'Make a mouse' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return <CreateMouse campaignId={campaignId} />;
}
