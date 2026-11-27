'use client';

import type { ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { Attribute } from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { Button } from '@/shared/ui';

const ATTR: Record<Attribute, string> = { str: 'STR', dex: 'DEX', wil: 'WIL' };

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
  const roll = useMutation(orpc.play.rollSave.mutationOptions());
  const result = roll.data
    ? { rolls: roll.data.detail?.split(' vs ')[0] ?? '', success: roll.data.success }
    : null;
  return (
    <div
      className="mt-3 rounded-[var(--radius-card)] border border-danger p-3 text-sm"
      role="alertdialog"
      aria-label={`${ATTR[attribute]} save`}
    >
      <p className="font-medium">
        {children} Make a {ATTR[attribute]} save (d20 ≤ {score}
        {disadvantage ? ', with Disadvantage' : ''}).
      </p>
      {result ? (
        <p className="mt-2">
          Rolled {result.rolls} → <strong>{result.success ? 'passed' : 'failed'}</strong>
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        {result ? (
          <Button busy={busy} onClick={() => onResolve(result.success)}>
            Apply result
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
            Roll for me
          </Button>
        )}
        <Button variant="ghost" busy={busy} onClick={() => onResolve(true)}>
          I rolled: passed
        </Button>
        <Button variant="ghost" busy={busy} onClick={() => onResolve(false)}>
          I rolled: failed
        </Button>
      </div>
    </div>
  );
}
