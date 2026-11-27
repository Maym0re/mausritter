'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Card, ErrorText } from '@/shared/ui';

const statusTone = { active: 'ok', incapacitated: 'warn', dead: 'neutral' } as const;

export function PartyCard({ campaignId }: { campaignId: string }) {
  const party = useQuery(orpc.character.list.queryOptions({ input: { campaignId } }));
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-xl">Mice</h2>
        <Link
          href={`/c/${campaignId}/new-mouse`}
          className="rounded-[var(--radius-card)] bg-accent px-3 py-1.5 text-sm text-on-accent hover:bg-accent-hover"
        >
          Make a mouse
        </Link>
      </div>
      {party.isPending ? <p className="text-sm text-ink-muted">Loading…</p> : null}
      <ErrorText>{party.isError ? errorMessage(party.error) : null}</ErrorText>
      {party.data?.length === 0 ? (
        <p className="text-sm text-ink-muted">No mice yet. Roll one up — it takes about a minute.</p>
      ) : null}
      <ul className="divide-y divide-rule">
        {party.data?.map((m) => (
          <li key={m.id}>
            <Link
              href={`/c/${campaignId}/m/${m.id}`}
              className="flex flex-wrap items-center justify-between gap-2 py-2 hover:text-accent"
            >
              <span>
                <span className="font-medium">{m.name}</span>
                <span className="text-sm text-ink-muted">
                  {' '}
                  · L{m.level} · {m.ownerName ?? 'GM'}
                  {m.isYours ? ' (you)' : ''}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="tabular-nums text-ink-muted">
                  HP {m.hp.current}/{m.hp.max} · STR {m.attributes.str.current}/{m.attributes.str.max}
                </span>
                {m.status !== 'active' ? <Badge tone={statusTone[m.status]}>{m.status}</Badge> : null}
                {m.encumbered ? <Badge tone="warn">encumbered</Badge> : null}
                {m.conditions.map((c, i) => (
                  <Badge key={`${c}-${i}`} tone="warn">
                    {c}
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
