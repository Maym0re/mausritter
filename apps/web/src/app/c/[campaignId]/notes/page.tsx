import { Suspense } from 'react';
import { NotesPage } from '@/features/notes/notes-page';

export const metadata = { title: 'Notes' };

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  return (
    <Suspense>
      <NotesPage campaignId={campaignId} />
    </Suspense>
  );
}
