'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CharacterSummaryDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, ErrorText } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { game } from '@/i18n/messages/game';
import { map as mapMessages } from '@/i18n/messages/map';

/**
 * TRAVEL-4 as a checklist (PT-014): after travelling in poor weather, every living mouse (carried ones too) owes one STR save per Watch.
 * The GM rolls each from here (server roll, shared log) or records a roll made at the table. A failure offers
 * Exhausted; nothing is added on its own.
 */
export function PoorWeatherSaves({ campaignId, count }: { campaignId: string; count: number }) {
  const t = useT(mapMessages);
  const mice = useQuery(orpc.character.list.queryOptions({ input: { campaignId } }));
  const party = (mice.data ?? []).filter((m) => m.kind !== 'npc' && m.status !== 'dead');
  if (!party.length) return null;
  return (
    <section aria-label={t('weatherSaves')} className="space-y-1.5 border-t border-rule pt-2">
      <h4 className="font-medium">{t('weatherSaves')}</h4>
      <ul className="space-y-1.5">
        {party.map((m) => (
          <MouseSaves key={m.id} campaignId={campaignId} mouse={m} count={count} />
        ))}
      </ul>
    </section>
  );
}

function MouseSaves({
  campaignId,
  mouse,
  count,
}: {
  campaignId: string;
  mouse: CharacterSummaryDto;
  count: number;
}) {
  const t = useT(mapMessages);
  const tg = useT(game);
  const queryClient = useQueryClient();
  const [results, setResults] = useState<boolean[]>([]);
  const [exhausted, setExhausted] = useState(0);
  const roll = useMutation(
    orpc.play.rollSave.mutationOptions({ onSuccess: (r) => setResults((rs) => [...rs, r.success]) }),
  );
  const add = useMutation(
    orpc.character.addEntry.mutationOptions({
      onSuccess: () => {
        setExhausted((n) => n + 1);
        void queryClient.invalidateQueries({ queryKey: orpc.character.key() });
      },
    }),
  );
  const failures = results.filter((r) => !r).length;
  const done = results.length >= count;
  const record = (passed: boolean) => setResults((rs) => [...rs, passed]);
  const str = mouse.attributes.str.current;

  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span className="min-w-24 font-medium">{mouse.name}</span>
      <span className="text-ink-muted tabular-nums">
        {tg('str')} {str}
        {mouse.encumbered ? ` · ${t('weatherSaveDisadvantage')}` : ''}
      </span>
      {results.length ? (
        <span>
          {results.map((r, i) => (
            <span key={i} className={r ? 'text-ink' : 'font-medium text-danger'}>
              {i ? ', ' : ''}
              {r ? t('weatherPassed') : t('weatherFailed')}
            </span>
          ))}
        </span>
      ) : null}
      {!done ? (
        <span className="flex flex-wrap gap-1">
          <Button
            variant="secondary"
            className="px-2 py-1 text-xs"
            busy={roll.isPending}
            aria-label={t('weatherSaveFor', { name: mouse.name })}
            onClick={() =>
              roll.mutate({
                campaignId,
                characterId: mouse.id,
                attribute: 'str',
                mode: mouse.encumbered ? 'disadvantage' : 'normal',
                label: t('weatherSaveLabel'),
              })
            }
          >
            {count > 1 ? t('weatherSaveNth', { n: results.length + 1, count }) : t('weatherSave')}
          </Button>
          <Button
            variant="ghost"
            className="px-2 py-1 text-xs"
            aria-label={t('weatherTablePassedFor', { name: mouse.name })}
            onClick={() => record(true)}
          >
            {t('weatherTablePassed')}
          </Button>
          <Button
            variant="ghost"
            className="px-2 py-1 text-xs"
            aria-label={t('weatherTableFailedFor', { name: mouse.name })}
            onClick={() => record(false)}
          >
            {t('weatherTableFailed')}
          </Button>
        </span>
      ) : null}
      {failures > exhausted ? (
        <Button
          className="px-2 py-1 text-xs"
          busy={add.isPending}
          aria-label={t('weatherAddExhaustedFor', { name: mouse.name })}
          onClick={() =>
            add.mutate({
              campaignId,
              characterId: mouse.id,
              entry: { kind: 'condition', conditionKey: 'exhausted' },
              slots: [],
            })
          }
        >
          {t('weatherAddExhausted')}
        </Button>
      ) : exhausted ? (
        <span className="text-ink-muted">{t('weatherExhaustedAdded')}</span>
      ) : null}
      <ErrorText>{roll.error || add.error ? errorMessage(roll.error ?? add.error) : null}</ErrorText>
    </li>
  );
}
