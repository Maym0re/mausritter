'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import type { CharacterSummaryDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Card, ErrorText } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { common } from '@/i18n/messages/common';
import { game } from '@/i18n/messages/game';
import { sheet } from '@/i18n/messages/sheet';

const statusTone = { active: 'ok', incapacitated: 'warn', dead: 'neutral' } as const;

/** Mice first, each followed by its hirelings; hirelings without an employer at the end. */
function ordered(list: CharacterSummaryDto[]): Array<{ c: CharacterSummaryDto; nested: boolean }> {
  const ids = new Set(list.map((c) => c.id));
  const top = list.filter((c) => !c.employerId || !ids.has(c.employerId));
  return top.flatMap((c) => [
    { c, nested: false },
    ...list.filter((h) => h.employerId === c.id).map((h) => ({ c: h, nested: true })),
  ]);
}

export function PartyCard({ campaignId }: { campaignId: string }) {
  const t = useT(sheet);
  const tc = useT(common);
  const tg = useT(game);
  const party = useQuery(orpc.character.list.queryOptions({ input: { campaignId } }));
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-heading text-xl">{t('mice')}</h2>
        <Link
          href={`/c/${campaignId}/new-mouse`}
          className="rounded-[var(--radius-card)] bg-accent px-3 py-1.5 text-sm text-on-accent hover:bg-accent-hover"
        >
          {t('makeMouse')}
        </Link>
      </div>
      {party.isPending ? <p className="text-sm text-ink-muted">{tc('loading')}</p> : null}
      <ErrorText>{party.isError ? errorMessage(party.error) : null}</ErrorText>
      {party.data && party.data.every((c) => c.kind === 'npc') ? (
        <p className="text-sm text-ink-muted">{t('noMice')}</p>
      ) : null}
      <ul className="divide-y divide-rule">
        {ordered((party.data ?? []).filter((c) => c.kind !== 'npc')).map(({ c: m, nested }) => (
          <li key={m.id} className={nested ? 'pl-5' : undefined}>
            <Link
              href={`/c/${campaignId}/m/${m.id}`}
              className="flex flex-wrap items-center justify-between gap-2 py-2 hover:text-accent"
            >
              <span>
                {nested ? (
                  <span className="text-ink-muted" aria-hidden>
                    ↳{' '}
                  </span>
                ) : null}
                <span className="font-medium">{m.name}</span>
                <span className="text-sm text-ink-muted">
                  {' '}
                  · {tg('levelShort', { level: m.level })} ·{' '}
                  {m.hireling ? t('hirelingTag', { type: m.hireling.typeName }) : (m.ownerName ?? tc('gm'))}
                  {m.isYours && !m.hireling ? ` ${tc('you')}` : ''}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="tabular-nums text-ink-muted">
                  {tg('hp')} {m.hp.current}/{m.hp.max} · {tg('str')} {m.attributes.str.current}/
                  {m.attributes.str.max}
                </span>
                {m.status !== 'active' ? (
                  <Badge tone={statusTone[m.status]}>{tg(`status.${m.status}`)}</Badge>
                ) : null}
                {m.encumbered ? <Badge tone="warn">{tg('encumbered')}</Badge> : null}
                {m.conditions.map((c, i) => (
                  <Badge key={`${c.key}-${i}`} tone="warn">
                    {c.key === 'custom' ? (c.label ?? tg('condition.custom')) : tg(`condition.${c.key}`)}
                  </Badge>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
