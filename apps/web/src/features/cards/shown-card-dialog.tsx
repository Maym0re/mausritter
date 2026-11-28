'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { orpc } from '@/lib/orpc';
import { Button, Dialog } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { cards } from '@/i18n/messages/cards';
import { CardView } from './card-view';
import { useShownCard } from './use-cards';

/**
 * Pops up on a player's screen, on any campaign page, when the GM shows a new card. The table page and the
 * shared screen show the card themselves, and the GM who showed it needs no pop-up.
 */
export function ShownCardDialog({ campaignId }: { campaignId: string }) {
  const t = useT(cards);
  const pathname = usePathname();
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const shown = useShownCard(campaignId);
  // Remembered across page loads, so a card pops up once, not on every navigation while it is on the table.
  const storageKey = `burrow-card-closed:${campaignId}`;
  const [closed, setClosedState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(storageKey);
    } catch {
      return null;
    }
  });
  const setClosed = (id: string) => {
    setClosedState(id);
    try {
      window.localStorage.setItem(storageKey, id);
    } catch {
      // Private mode: it still stays closed until the next page load.
    }
  };
  const card = shown.data;
  const elsewhere = pathname.endsWith('/table') || pathname.endsWith('/present');
  const open = Boolean(card && campaign.data?.role === 'player' && !elsewhere && closed !== card.id);
  return (
    <Dialog open={open} onClose={() => card && setClosed(card.id)} label={t('dialogFrom')}>
      {card ? (
        <div className="p-5">
          <div className="mb-3 font-heading text-sm font-bold tracking-wide text-ink-muted">
            {t('dialogFrom')}
          </div>
          <CardView card={card} />
          <div className="mt-5 flex justify-end">
            <Button onClick={() => setClosed(card.id)}>{t('close')}</Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
