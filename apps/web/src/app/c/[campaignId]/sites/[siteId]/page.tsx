import { SitePage } from '@/features/sites/site-page';

export const metadata = { title: 'Adventure site' };

export default async function Page({ params }: { params: Promise<{ campaignId: string; siteId: string }> }) {
  const { campaignId, siteId } = await params;
  return <SitePage campaignId={campaignId} siteId={siteId} />;
}
