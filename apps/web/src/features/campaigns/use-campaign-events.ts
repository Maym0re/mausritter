'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CampaignEventSchema } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { emitPing } from '@/features/map/pings';

/**
 * Subscribes to a campaign's notification stream and invalidates the affected queries
 * (docs/rebuild/08 §3). Falls back to periodic refetching while the stream is down.
 */
export function useCampaignEvents(campaignId: string, onDeleted?: () => void): { live: boolean } {
  const queryClient = useQueryClient();
  const [live, setLive] = useState(false);

  useEffect(() => {
    const source = new EventSource(`/api/realtime/${campaignId}`);
    const invalidateAll = () => queryClient.invalidateQueries({ queryKey: orpc.key() });

    let connected = false;
    source.addEventListener('ready', () => {
      setLive(true);
      // Events may have been missed while the stream was down (a function timeout, a network blip): catch up.
      if (connected) void invalidateAll();
      connected = true;
    });
    source.onerror = () => setLive(false);
    source.onmessage = (message) => {
      const parsed = CampaignEventSchema.safeParse(JSON.parse(message.data));
      if (!parsed.success) return;
      const event = parsed.data;
      const ref = { input: { campaignId } };
      switch (event.type) {
        case 'campaign.updated':
          void queryClient.invalidateQueries({ queryKey: orpc.campaign.get.key(ref) });
          void queryClient.invalidateQueries({ queryKey: orpc.campaign.list.key() });
          break;
        case 'members.changed':
          void queryClient.invalidateQueries({ queryKey: orpc.campaign.members.key(ref) });
          void queryClient.invalidateQueries({ queryKey: orpc.campaign.list.key() });
          break;
        case 'invites.changed':
          void queryClient.invalidateQueries({ queryKey: orpc.invite.list.key(ref) });
          break;
        case 'characters.changed':
          void queryClient.invalidateQueries({ queryKey: orpc.character.list.key() });
          break;
        case 'character.updated':
          void queryClient.invalidateQueries({
            queryKey: orpc.character.get.key({ input: { campaignId, characterId: event.characterId } }),
          });
          void queryClient.invalidateQueries({ queryKey: orpc.purse.key() });
          void queryClient.invalidateQueries({ queryKey: orpc.character.list.key() });
          break;
        case 'play.updated':
          void queryClient.invalidateQueries({ queryKey: orpc.play.state.key(ref) });
          break;
        case 'presence.changed':
          void queryClient.invalidateQueries({ queryKey: orpc.presence.list.key(ref) });
          break;
        case 'sessions.changed':
          void queryClient.invalidateQueries({ queryKey: orpc.sessions.key() });
          break;
        case 'factions.changed':
          void queryClient.invalidateQueries({ queryKey: orpc.factions.key() });
          break;
        case 'tables.changed':
          void queryClient.invalidateQueries({ queryKey: orpc.tables.key() });
          break;
        case 'sites.changed':
          void queryClient.invalidateQueries({ queryKey: orpc.sites.key() });
          break;
        case 'notes.changed':
          void queryClient.invalidateQueries({ queryKey: orpc.notes.list.key() });
          break;
        case 'map.updated':
          void queryClient.invalidateQueries({ queryKey: orpc.map.get.key(ref) });
          break;
        case 'card.changed':
          void queryClient.invalidateQueries({ queryKey: orpc.cards.shown.key(ref) });
          break;
        case 'location.changed':
          void queryClient.invalidateQueries({
            queryKey: orpc.sites.location.key({ input: { campaignId, siteId: event.siteId } }),
          });
          void queryClient.invalidateQueries({ queryKey: orpc.sites.locations.key(ref) });
          break;
        case 'map.ping':
          emitPing({ ...event, siteId: event.siteId ?? null });
          break;
        case 'log.appended':
          void queryClient.invalidateQueries({ queryKey: orpc.play.log.key(ref) });
          break;
        case 'campaign.deleted':
          onDeleted?.();
          break;
      }
    };

    // Catch up after the tab was hidden or the stream reconnected.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void invalidateAll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      source.close();
    };
  }, [campaignId, queryClient, onDeleted]);

  // Polling fallback while not connected (e.g. serverless instances without a shared broker).
  useEffect(() => {
    if (live) return;
    const timer = setInterval(() => void queryClient.invalidateQueries({ queryKey: orpc.key() }), 15_000);
    return () => clearInterval(timer);
  }, [live, queryClient]);

  return { live };
}
