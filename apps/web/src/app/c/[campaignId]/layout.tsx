import { ShownCardDialog } from '@/features/cards/shown-card-dialog';

/** Every campaign page: a player sees the GM's encounter card pop up wherever they are. */
export default async function CampaignLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  return (
    <>
      {children}
      <ShownCardDialog campaignId={campaignId} />
    </>
  );
}
