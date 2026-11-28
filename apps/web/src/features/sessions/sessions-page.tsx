'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import type { SessionDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText, Input, PageTitle, Textarea } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';
import { LiveStatus } from '@/features/campaigns/presence';

function sessionError(error: unknown) {
  if (error instanceof ORPCError && error.code === 'SESSION_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'SESSION_OPEN') return 'A session is already in progress. End it first.';
    if (rule === 'NO_OPEN_SESSION') return 'No session is in progress.';
    if (rule === 'NOT_ENDED') return 'End the session before rewriting its recap.';
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT')
    return 'Changed elsewhere first. The latest version is loaded; try again.';
  return errorMessage(error);
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Start or end the current session (GM). Used on the sessions page and the table screen. */
export function SessionControl({ campaignId, compact = false }: { campaignId: string; compact?: boolean }) {
  const queryClient = useQueryClient();
  const sessions = useQuery(orpc.sessions.list.queryOptions({ input: { campaignId } }));
  const [title, setTitle] = useState('');
  const refresh = () => void queryClient.invalidateQueries({ queryKey: orpc.sessions.list.key() });
  const start = useMutation(
    orpc.sessions.start.mutationOptions({
      onSuccess: () => {
        setTitle('');
        refresh();
      },
    }),
  );
  const end = useMutation(orpc.sessions.end.mutationOptions({ onSuccess: refresh }));
  const open = sessions.data?.find((s) => s.endedAt === null);
  const next = (sessions.data?.[0]?.number ?? 0) + 1;
  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      {open ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm">
            <Badge tone="ok">in progress</Badge> <strong>Session {open.number}</strong>
            {open.title ? `: ${open.title}` : ''}{' '}
            <span className="text-ink-muted">· since {when(open.startedAt)}</span>
          </p>
          <Button variant="secondary" busy={end.isPending} onClick={() => end.mutate({ campaignId })}>
            End session {open.number}
          </Button>
        </div>
      ) : sessions.isSuccess ? (
        <form
          className="flex flex-wrap items-end gap-2"
          aria-label="Start a session"
          onSubmit={(e) => {
            e.preventDefault();
            start.mutate({ campaignId, title: title.trim() });
          }}
        >
          <label className="min-w-48 flex-1 text-xs text-ink-muted">
            Title (optional)
            <Input
              value={title}
              maxLength={120}
              placeholder={`Session ${next}`}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1"
            />
          </label>
          <Button type="submit" busy={start.isPending}>
            Start session {next}
          </Button>
        </form>
      ) : null}
      {!compact ? (
        <p className="text-xs text-ink-muted">
          Ending a session writes a recap draft from what everyone saw in the log.
        </p>
      ) : null}
      <ErrorText>
        {start.error ? sessionError(start.error) : end.error ? sessionError(end.error) : null}
      </ErrorText>
    </div>
  );
}

export function SessionsPage({ campaignId }: { campaignId: string }) {
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const sessions = useQuery(orpc.sessions.list.queryOptions({ input: { campaignId } }));
  const { live } = useCampaignEvents(campaignId);
  if (campaign.isPending || sessions.isPending) return <p className="text-ink-muted">Loading sessions…</p>;
  if (campaign.isError || sessions.isError) {
    return (
      <Card className="text-center">
        <p className="font-display text-xl">Could not load the sessions</p>
        <p className="mt-1 text-sm text-ink-muted">{errorMessage(campaign.error ?? sessions.error)}</p>
      </Card>
    );
  }
  const isGm = campaign.data.role === 'gm';
  return (
    <div className="space-y-5">
      <PageTitle aside={<LiveStatus campaignId={campaignId} where="sessions" live={live} />}>
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data.name}
        </Link>{' '}
        · Sessions
      </PageTitle>
      {isGm ? (
        <Card>
          <SessionControl campaignId={campaignId} />
        </Card>
      ) : null}
      {sessions.data.length ? (
        <ul className="space-y-3" aria-label="Sessions">
          {sessions.data.map((s) => (
            <li key={`${s.id}:${s.version}`}>
              <SessionCard campaignId={campaignId} session={s} isGm={isGm} />
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <p className="text-sm text-ink-muted">
            {isGm ? 'No sessions yet. Start one when you sit down to play.' : 'No sessions yet.'}
          </p>
        </Card>
      )}
    </div>
  );
}

function SessionCard({
  campaignId,
  session: s,
  isGm,
}: {
  campaignId: string;
  session: SessionDto;
  isGm: boolean;
}) {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: orpc.sessions.list.key() });
  const [recap, setRecap] = useState(s.recap ?? '');
  const [title, setTitle] = useState(s.title);
  const save = useMutation(orpc.sessions.update.mutationOptions({ onSuccess: refresh, onError: refresh }));
  const regenerate = useMutation(orpc.sessions.regenerateRecap.mutationOptions({ onSuccess: refresh }));
  const dirty = recap !== (s.recap ?? '') || title !== s.title;
  return (
    <Card>
      <article aria-label={`Session ${s.number}`} className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl">
            Session {s.number}
            {s.title ? `: ${s.title}` : ''}
          </h2>
          <span className="flex items-center gap-2 text-xs text-ink-muted">
            {s.endedAt === null ? <Badge tone="ok">in progress</Badge> : null}
            {isGm && s.endedAt ? (
              s.shared ? (
                <Badge tone="ok">shared</Badge>
              ) : (
                <Badge>not shared</Badge>
              )
            ) : null}
            {when(s.startedAt)}
          </span>
        </div>
        {s.gameTime ? <p className="text-sm text-ink-muted">{s.gameTime}</p> : null}
        {isGm && s.endedAt ? (
          <div className="space-y-2">
            <label className="block text-xs text-ink-muted">
              Title
              <Input
                value={title}
                maxLength={120}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1"
              />
            </label>
            <label className="block text-xs text-ink-muted">
              Recap
              <Textarea
                aria-label={`Session ${s.number} recap`}
                className="mt-1 min-h-48 font-mono text-xs"
                value={recap}
                maxLength={20000}
                onChange={(e) => setRecap(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                busy={save.isPending}
                disabled={!dirty}
                onClick={() =>
                  save.mutate({
                    campaignId,
                    sessionId: s.id,
                    expectedVersion: s.version,
                    recap,
                    title: title.trim(),
                  })
                }
              >
                Save
              </Button>
              <Button
                variant="secondary"
                busy={save.isPending}
                disabled={dirty}
                onClick={() =>
                  save.mutate({ campaignId, sessionId: s.id, expectedVersion: s.version, shared: !s.shared })
                }
              >
                {s.shared ? 'Stop sharing' : 'Share with players'}
              </Button>
              <Button
                variant="ghost"
                busy={regenerate.isPending}
                onClick={() =>
                  confirm('Replace the recap with a fresh draft from the log?') &&
                  regenerate.mutate({ campaignId, sessionId: s.id })
                }
              >
                Rewrite draft from the log
              </Button>
            </div>
            {dirty ? <p className="text-xs text-ink-muted">Save your changes before sharing.</p> : null}
          </div>
        ) : s.recap ? (
          <p className="whitespace-pre-line text-sm">{s.recap}</p>
        ) : s.endedAt ? (
          <p className="text-sm text-ink-muted">The GM hasn’t shared a recap yet.</p>
        ) : null}
        <ErrorText>
          {save.error ? sessionError(save.error) : regenerate.error ? sessionError(regenerate.error) : null}
        </ErrorText>
      </article>
    </Card>
  );
}
