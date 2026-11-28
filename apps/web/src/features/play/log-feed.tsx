'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LogEntryDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText, Input } from '@/shared/ui';
import { useLocale, useT } from '@/i18n/client';
import { play } from '@/i18n/messages/play';

const KIND_ICON: Record<LogEntryDto['kind'], string> = {
  roll: '🎲',
  save: '🛡',
  luck: '🍀',
  reaction: '💬',
  encounter: '👁',
  weather: '☁',
  clock: '⏳',
  character: '🐭',
  table: '🪑',
};

const toneClass = { good: 'text-moss', bad: 'text-danger', neutral: 'text-ink' } as const;

/** The shared campaign log: every server roll and table event, newest first, live. */
export function LogFeed({
  campaignId,
  isGm,
  limit = 40,
}: {
  campaignId: string;
  isGm: boolean;
  limit?: number;
}) {
  const log = useQuery(orpc.play.log.queryOptions({ input: { campaignId, limit } }));
  const t = useT(play);
  const locale = useLocale();
  return (
    <Card>
      <h2 className="mb-3 font-display text-xl">{t('diceAndLog')}</h2>
      <RollBar campaignId={campaignId} isGm={isGm} />
      <ErrorText>{log.isError ? errorMessage(log.error) : null}</ErrorText>
      {log.data?.length === 0 ? <p className="mt-3 text-sm text-ink-muted">{t('nothingRolled')}</p> : null}
      <ol
        className="mt-3 max-h-[28rem] space-y-1 overflow-y-auto pr-1"
        aria-live="polite"
        aria-label={t('campaignLog')}
      >
        {log.data?.map((e) => (
          <li key={e.id} className="flex items-start gap-2 rounded px-1 py-1 text-sm odd:bg-paper-sunken/50">
            <span aria-hidden className="w-5 shrink-0 text-center">
              {KIND_ICON[e.kind]}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`font-medium ${toneClass[e.tone]}`}>{e.title}</span>
              {e.hidden ? (
                <>
                  {' '}
                  <Badge tone="gm">{t('gmOnly')}</Badge>
                </>
              ) : null}
              {e.detail ? <span className="block text-xs text-ink-muted">{e.detail}</span> : null}
              <span className="block text-[10px] text-ink-muted">
                {e.actorName ?? '—'} ·{' '}
                {new Date(e.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
              </span>
            </span>
            {e.result !== null ? (
              <span className="font-display text-2xl tabular-nums">{e.result}</span>
            ) : null}
          </li>
        ))}
      </ol>
    </Card>
  );
}

const PRESETS = ['d6', 'd8', 'd10', 'd12', 'd20', '2d6', 'd66'];

function RollBar({ campaignId, isGm }: { campaignId: string; isGm: boolean }) {
  const queryClient = useQueryClient();
  const [notation, setNotation] = useState('d20');
  const [label, setLabel] = useState('');
  const [hidden, setHidden] = useState(false);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: orpc.play.log.key({ input: { campaignId } }) });
  const roll = useMutation(orpc.play.roll.mutationOptions({ onSuccess: refresh }));
  const t = useT(play);

  function submit(e: FormEvent) {
    e.preventDefault();
    roll.mutate({ campaignId, notation, label: label.trim() || undefined, hidden: isGm && hidden });
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setNotation(p)}
            aria-pressed={notation === p}
            className={`rounded-full border px-2.5 py-0.5 text-xs ${notation === p ? 'border-accent text-accent' : 'border-rule text-ink-muted hover:text-ink'}`}
          >
            {p}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label={t('dice')}
          value={notation}
          onChange={(e) => setNotation(e.target.value)}
          className="w-24"
          maxLength={20}
        />
        <Input
          aria-label={t('whatFor')}
          placeholder={t('whatForPlaceholder')}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="w-40 flex-1"
          maxLength={60}
        />
        {isGm ? (
          <label className="flex items-center gap-1 text-xs text-ink-muted">
            <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />{' '}
            {t('hidden')}
          </label>
        ) : null}
        <Button type="submit" busy={roll.isPending}>
          {t('roll')}
        </Button>
      </div>
      <ErrorText>{roll.isError ? errorMessage(roll.error) : null}</ErrorText>
    </form>
  );
}
