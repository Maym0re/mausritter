'use client';

import type { CardSourceInput } from '@mausritter/contracts';
import { Button } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { cards } from '@/i18n/messages/cards';
import { errorMessage } from '@/lib/errors';
import { useShowCard } from './use-cards';

/** GM: put this creature, note or room on the table as an encounter card. */
export function ShowCardButton({
  campaignId,
  source,
  label,
  className,
}: {
  campaignId: string;
  source: CardSourceInput;
  /** Accessible name when several buttons share a page, e.g. "Show room 3 to the table". */
  label?: string;
  className?: string;
}) {
  const t = useT(cards);
  const show = useShowCard(campaignId);
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ''}`}>
      <Button
        variant="secondary"
        className="px-3 py-1.5"
        busy={show.isPending}
        aria-label={label}
        onClick={() => show.mutate({ source })}
      >
        {t('showThis')}
      </Button>
      {show.isSuccess ? (
        <span role="status" className="text-xs text-moss">
          {t('shownThis')}
        </span>
      ) : null}
      {show.isError ? (
        <span role="alert" className="text-xs text-danger">
          {errorMessage(show.error)}
        </span>
      ) : null}
    </span>
  );
}
