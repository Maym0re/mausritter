import { CampaignNav } from '@/features/campaigns/campaign-nav';
import { ShownCardDialog } from '@/features/cards/shown-card-dialog';

/**
 * Every campaign page: the campaign navigation (PT-015), and a player sees the GM's encounter card pop up wherever
 * they are.
 */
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
      <CampaignNav campaignId={campaignId} />
      {children}
      <ShownCardDialog campaignId={campaignId} />
    </>
  );
}
