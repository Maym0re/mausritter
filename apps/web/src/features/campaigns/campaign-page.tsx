'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isDefinedError } from '@orpc/client';
import type { CampaignDto, InviteDto } from '@mausritter/contracts';
import { SEASONS } from '@mausritter/contracts';
import { APP_NAME } from '@/lib/brand';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText, Field, Input, PageTitle, Textarea } from '@/shared/ui';
import { useCampaignEvents } from './use-campaign-events';
import { PartyCard } from '@/features/characters/party-card';
import { LogFeed } from '@/features/play/log-feed';
import { LiveStatus } from './presence';

export function CampaignPage({ campaignId }: { campaignId: string }) {
  const router = useRouter();
  const ref = { input: { campaignId } };
  const campaign = useQuery(orpc.campaign.get.queryOptions(ref));
  const onDeleted = useCallback(() => router.replace('/campaigns'), [router]);
  const { live } = useCampaignEvents(campaignId, onDeleted);
  const title = campaign.data?.name;
  useEffect(() => {
    if (title) document.title = `${title} · ${APP_NAME}`;
  }, [title]);

  if (campaign.isPending) return <p className="text-ink-muted">Loading campaign…</p>;
  if (campaign.isError) {
    const notFound = isDefinedError(campaign.error) && campaign.error.code === 'NOT_FOUND';
    return (
      <Card className="text-center">
        <p className="font-display text-xl">
          {notFound ? 'Campaign not found' : 'Could not load the campaign'}
        </p>
        <p className="mt-1 text-sm text-ink-muted">
          {notFound ? 'It may have been deleted, or you are not a member.' : errorMessage(campaign.error)}
        </p>
        <Link className="mt-4 inline-block text-accent underline" href="/campaigns">
          Back to your campaigns
        </Link>
      </Card>
    );
  }

  const c = campaign.data;
  const isGm = c.role === 'gm';
  return (
    <div className="space-y-6">
      <PageTitle
        aside={
          <LiveStatus
            campaignId={campaignId}
            where="campaign"
            live={live}
            offlineText="Reconnecting… (refreshing every 15 s)"
          />
        }
      >
        {c.name} <Badge tone={isGm ? 'gm' : 'neutral'}>{isGm ? 'GM' : 'Player'}</Badge>
      </PageTitle>
      {c.description ? <p className="-mt-4 whitespace-pre-line text-ink-muted">{c.description}</p> : null}
      <div className="flex flex-wrap gap-2">
        {isGm ? (
          <Link
            href={`/c/${campaignId}/table`}
            className="inline-flex rounded-[var(--radius-card)] bg-accent px-4 py-2 font-medium text-on-accent hover:bg-accent-hover"
          >
            Open the table (clock, weather, rolls)
          </Link>
        ) : null}
        <Link
          href={`/c/${campaignId}/map`}
          className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
        >
          {isGm ? 'Hexcrawl map' : 'Open the map'}
        </Link>
        <Link
          href={`/c/${campaignId}/notes`}
          className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
        >
          Notes and handouts
        </Link>
        <Link
          href={`/c/${campaignId}/sessions`}
          className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
        >
          Sessions
        </Link>
        {isGm ? (
          <Link
            href={`/c/${campaignId}/sites`}
            className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
          >
            Adventure sites
          </Link>
        ) : null}
        {isGm ? (
          <Link
            href={`/c/${campaignId}/tables`}
            className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
          >
            Roll tables
          </Link>
        ) : null}
        {isGm ? (
          <Link
            href={`/c/${campaignId}/factions`}
            className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
          >
            Factions
          </Link>
        ) : null}
        {isGm ? (
          <Link
            href={`/c/${campaignId}/generators`}
            className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
          >
            Generators
          </Link>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Members campaignId={campaignId} isGm={isGm} />
        {isGm ? <Invites campaignId={campaignId} /> : <PartyCard campaignId={campaignId} />}
      </div>
      {isGm ? <PartyCard campaignId={campaignId} /> : null}
      {!isGm ? <LogFeed campaignId={campaignId} isGm={false} limit={20} /> : null}
      {isGm ? <Settings campaign={c} /> : <LeaveCampaign campaignId={campaignId} />}
    </div>
  );
}

function Members({ campaignId, isGm }: { campaignId: string; isGm: boolean }) {
  const queryClient = useQueryClient();
  const members = useQuery(orpc.campaign.members.queryOptions({ input: { campaignId } }));
  // Shares the cache that the header's heartbeat keeps fresh (presence.tsx).
  const online = useQuery(orpc.presence.list.queryOptions({ input: { campaignId } }));
  const onlineIds = new Set(online.data?.map((p) => p.userId));
  const remove = useMutation(
    orpc.campaign.removeMember.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: orpc.campaign.members.key({ input: { campaignId } }) }),
    }),
  );
  return (
    <Card>
      <h2 className="mb-3 font-display text-xl">Table</h2>
      {members.isPending ? <p className="text-sm text-ink-muted">Loading…</p> : null}
      <ErrorText>
        {members.isError ? errorMessage(members.error) : remove.isError ? errorMessage(remove.error) : null}
      </ErrorText>
      <ul aria-label="Members" className="divide-y divide-rule">
        {members.data?.map((m) => (
          <li key={m.userId} className="flex items-center justify-between gap-3 py-2">
            <span className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${onlineIds.has(m.userId) ? 'bg-moss' : 'bg-rule'}`}
                title={onlineIds.has(m.userId) ? 'Online' : 'Offline'}
                aria-hidden
              />
              <span className="sr-only">{onlineIds.has(m.userId) ? 'online:' : 'offline:'}</span>
              <span>{m.displayName}</span>
              {m.isYou ? <span className="text-ink-muted"> (you)</span> : null}
            </span>
            <span className="flex items-center gap-2">
              <Badge tone={m.role === 'gm' ? 'gm' : 'neutral'}>{m.role === 'gm' ? 'GM' : 'Player'}</Badge>
              {isGm && !m.isYou ? (
                <Button
                  variant="ghost"
                  className="px-2 py-1 text-xs"
                  busy={remove.isPending && remove.variables?.userId === m.userId}
                  onClick={() => {
                    if (confirm(`Remove ${m.displayName} from the campaign?`))
                      remove.mutate({ campaignId, userId: m.userId });
                  }}
                >
                  Remove
                </Button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function inviteUrl(token: string) {
  return `${window.location.origin}/join/${token}`;
}

function Invites({ campaignId }: { campaignId: string }) {
  const queryClient = useQueryClient();
  const ref = { input: { campaignId } };
  const invites = useQuery(orpc.invite.list.queryOptions(ref));
  const [fresh, setFresh] = useState<{ url: string; copied: boolean } | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.invite.list.key(ref) });
  const create = useMutation(
    orpc.invite.create.mutationOptions({
      onSuccess: async ({ token }) => {
        setFresh({ url: inviteUrl(token), copied: false });
        await refresh();
      },
    }),
  );
  const revoke = useMutation(orpc.invite.revoke.mutationOptions({ onSuccess: refresh }));

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-xl">Invites</h2>
        <Button variant="secondary" busy={create.isPending} onClick={() => create.mutate({ campaignId })}>
          New invite link
        </Button>
      </div>
      {fresh ? (
        <div className="mb-4 space-y-2 rounded-[var(--radius-card)] border border-moss p-3">
          <p className="text-sm">
            Share this link with your players. It is shown only once, expires in 7 days, and can be revoked
            below.
          </p>
          <div className="flex gap-2">
            <Input
              readOnly
              value={fresh.url}
              aria-label="Invite link"
              onFocus={(e) => e.currentTarget.select()}
            />
            <Button
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(fresh.url);
                setFresh({ ...fresh, copied: true });
              }}
            >
              {fresh.copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </div>
      ) : null}
      <ErrorText>
        {create.isError ? errorMessage(create.error) : revoke.isError ? errorMessage(revoke.error) : null}
      </ErrorText>
      {invites.data?.length === 0 ? <p className="text-sm text-ink-muted">No invites yet.</p> : null}
      <ul className="divide-y divide-rule text-sm">
        {invites.data?.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 py-2">
            <InviteSummary invite={i} />
            {i.status === 'active' ? (
              <Button
                variant="ghost"
                className="px-2 py-1 text-xs"
                busy={revoke.isPending && revoke.variables?.inviteId === i.id}
                onClick={() => revoke.mutate({ campaignId, inviteId: i.id })}
              >
                Revoke
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function InviteSummary({ invite }: { invite: InviteDto }) {
  const tone = invite.status === 'active' ? 'ok' : 'neutral';
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Badge tone={tone}>{invite.status}</Badge>
      <span className="text-ink-muted">
        {invite.role === 'gm' ? 'co-GM' : 'player'} · used {invite.uses}
        {invite.maxUses ? `/${invite.maxUses}` : ''} · expires{' '}
        {new Date(invite.expiresAt).toLocaleDateString()}
      </span>
    </span>
  );
}

function Settings({ campaign }: { campaign: CampaignDto }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const update = useMutation(
    orpc.campaign.update.mutationOptions({
      onSuccess: (updated) => {
        queryClient.setQueryData(orpc.campaign.get.queryKey({ input: { campaignId: updated.id } }), updated);
        void queryClient.invalidateQueries({ queryKey: orpc.campaign.list.key() });
        setMessage('Saved.');
      },
      onError: (error) => {
        if (isDefinedError(error) && error.code === 'VERSION_CONFLICT') {
          void queryClient.invalidateQueries({
            queryKey: orpc.campaign.get.key({ input: { campaignId: campaign.id } }),
          });
          setMessage(
            'Someone else saved changes first. The latest version is loaded; please review and save again.',
          );
        }
      },
    }),
  );
  const remove = useMutation(
    orpc.campaign.delete.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.campaign.list.key() });
        router.replace('/campaigns');
      },
    }),
  );

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const form = new FormData(e.currentTarget);
    const description = String(form.get('description') ?? '').trim();
    update.mutate({
      campaignId: campaign.id,
      expectedVersion: campaign.version,
      name: String(form.get('name') ?? ''),
      description: description || null,
      season: form.get('season') as CampaignDto['season'],
    });
  }

  return (
    <Card>
      <h2 className="mb-3 font-display text-xl">Campaign settings</h2>
      <form key={campaign.version} onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="settings-name">
          <Input id="settings-name" name="name" required maxLength={80} defaultValue={campaign.name} />
        </Field>
        <Field label="Season" htmlFor="settings-season">
          <select
            id="settings-season"
            name="season"
            defaultValue={campaign.season}
            className="w-full rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-2 text-sm"
          >
            {SEASONS.map((s) => (
              <option key={s} value={s}>
                {s[0]!.toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description" htmlFor="settings-description">
            <Textarea
              id="settings-description"
              name="description"
              maxLength={2000}
              defaultValue={campaign.description ?? ''}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" busy={update.isPending}>
            Save
          </Button>
          {message ? (
            <span className="text-sm text-ink-muted" role="status">
              {message}
            </span>
          ) : null}
          <ErrorText>
            {update.isError && !(isDefinedError(update.error) && update.error.code === 'VERSION_CONFLICT')
              ? errorMessage(update.error)
              : null}
          </ErrorText>
          <Button
            type="button"
            variant="danger"
            className="ml-auto"
            busy={remove.isPending}
            onClick={() => {
              if (confirm(`Delete “${campaign.name}” for everyone? This cannot be undone.`))
                remove.mutate({ campaignId: campaign.id });
            }}
          >
            Delete campaign
          </Button>
        </div>
      </form>
    </Card>
  );
}

function LeaveCampaign({ campaignId }: { campaignId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const leave = useMutation(
    orpc.campaign.leave.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.campaign.list.key() });
        router.replace('/campaigns');
      },
    }),
  );
  return (
    <div className="flex items-center gap-3">
      <Button
        variant="danger"
        busy={leave.isPending}
        onClick={() => confirm('Leave this campaign?') && leave.mutate({ campaignId })}
      >
        Leave campaign
      </Button>
      <ErrorText>{leave.isError ? errorMessage(leave.error) : null}</ErrorText>
    </div>
  );
}
