import { CharacterSheet } from '@/features/characters/character-sheet';

export default async function Page({
  params,
}: {
  params: Promise<{ campaignId: string; characterId: string }>;
}) {
  const { campaignId, characterId } = await params;
  return <CharacterSheet campaignId={campaignId} characterId={characterId} />;
}
