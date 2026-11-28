'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CardSourceInput } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';

/** The card on the table now (kept fresh by the `card.changed` realtime event). */
export function useShownCard(campaignId: string) {
  return useQuery(orpc.cards.shown.queryOptions({ input: { campaignId } }));
}

export function useShowCard(campaignId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { source: CardSourceInput; caption?: string }) =>
      orpc.cards.show.call({ campaignId, ...input }),
    onSuccess: (card) => {
      queryClient.setQueryData(orpc.cards.shown.queryKey({ input: { campaignId } }), card);
      void queryClient.invalidateQueries({ queryKey: orpc.play.log.key() });
    },
  });
}

export function useHideCard(campaignId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => orpc.cards.hide.call({ campaignId }),
    onSuccess: () => queryClient.setQueryData(orpc.cards.shown.queryKey({ input: { campaignId } }), null),
  });
}
