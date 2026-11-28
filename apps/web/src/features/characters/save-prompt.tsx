'use client';

import type { ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { Attribute } from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { Button } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { game } from '@/i18n/messages/game';
import { sheet } from '@/i18n/messages/sheet';

/**
 * A save the rules require right now (STR after STR damage, WIL after a miscast). The player can let the server
 * roll it (written to the shared log) or report a physical roll.
 */
export function SavePrompt({
  campaignId,
  characterId,
  attribute,
  score,
  disadvantage,
  label,
  children,
  busy,
  onResolve,
}: {
  campaignId: string;
  characterId: string;
  attribute: Attribute;
  score: number;
  disadvantage: boolean;
  /** Shown in the campaign log next to the roll, e.g. "after STR damage". */
  label: string;
  /** What happened and what failure means. */
  children: ReactNode;
  busy: boolean;
  onResolve: (passed: boolean) => void;
}) {
  const t = useT(sheet);
  const tg = useT(game);
  const roll = useMutation(orpc.play.rollSave.mutationOptions());
  const result = roll.data
    ? { rolls: roll.data.detail?.split(' vs ')[0] ?? '', success: roll.data.success }
    : null;
  return (
    <div
      className="mt-3 rounded-[var(--radius-card)] border border-danger p-3 text-sm"
      role="alertdialog"
      aria-label={t('saveAria', { attr: tg(attribute) })}
    >
      <p className="font-medium">
        {children}{' '}
        {t('makeSave', {
          attr: tg(attribute),
          score,
          disadvantage: disadvantage ? t('withDisadvantage') : '',
        })}
      </p>
      {result ? (
        <p className="mt-2">
          {t('rolled', { rolls: result.rolls })} <strong>{result.success ? t('passed') : t('failed')}</strong>
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        {result ? (
          <Button busy={busy} onClick={() => onResolve(result.success)}>
            {t('applyResult')}
          </Button>
        ) : (
          <Button
            variant="secondary"
            busy={roll.isPending}
            onClick={() =>
              roll.mutate({
                campaignId,
                characterId,
                attribute,
                mode: disadvantage ? 'disadvantage' : 'normal',
                label,
              })
            }
          >
            {t('rollForMe')}
          </Button>
        )}
        <Button variant="ghost" busy={busy} onClick={() => onResolve(true)}>
          {t('rolledPassed')}
        </Button>
        <Button variant="ghost" busy={busy} onClick={() => onResolve(false)}>
          {t('rolledFailed')}
        </Button>
      </div>
    </div>
  );
}
