'use client';

import { places } from '@/i18n/messages/places';
import { CardPanel } from '@/features/cards/card-controls';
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
import { useLocale, useT } from '@/i18n/client';
import { campaigns } from '@/i18n/messages/campaigns';
import { common } from '@/i18n/messages/common';

export function CampaignPage({ campaignId }: { campaignId: string }) {
  const t = useT(campaigns);
  const tc = useT(common);
  const tp = useT(places);
  const router = useRouter();
  const ref = { input: { campaignId } };
  const campaign = useQuery(orpc.campaign.get.queryOptions(ref));
  const onDeleted = useCallback(() => router.replace('/campaigns'), [router]);
  const { live } = useCampaignEvents(campaignId, onDeleted);
  const title = campaign.data?.name;
  useEffect(() => {
    if (title) document.title = `${title} · ${APP_NAME}`;
  }, [title]);

  if (campaign.isPending) return <p className="text-ink-muted">{t('loadingCampaign')}</p>;
  if (campaign.isError) {
    const notFound = isDefinedError(campaign.error) && campaign.error.code === 'NOT_FOUND';
    return (
      <Card className="text-center">
        <p className="font-heading text-xl">{notFound ? t('campaignNotFound') : t('couldNotLoad')}</p>
        <p className="mt-1 text-sm text-ink-muted">
          {notFound ? t('notFoundHint') : errorMessage(campaign.error)}
        </p>
        <Link className="mt-4 inline-block text-accent underline" href="/campaigns">
          {tc('backToCampaigns')}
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
            offlineText={tc('reconnectingPolling')}
          />
        }
      >
        {c.name} <Badge tone={isGm ? 'gm' : 'neutral'}>{isGm ? tc('gm') : tc('player')}</Badge>
      </PageTitle>
      {c.description ? <p className="-mt-4 whitespace-pre-line text-ink-muted">{c.description}</p> : null}
      <div className="flex flex-wrap gap-2">
        {isGm ? (
          <Link
            href={`/c/${campaignId}/table`}
            className="inline-flex rounded-[var(--radius-card)] bg-accent px-4 py-2 font-medium text-on-accent hover:bg-accent-hover"
          >
            {t('openTable')}
          </Link>
        ) : null}
        <Link
          href={`/c/${campaignId}/map`}
          className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
        >
          {isGm ? t('hexcrawlMap') : t('openMap')}
        </Link>
        <Link
          href={`/c/${campaignId}/places`}
          className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
        >
          {tp('places')}
        </Link>
        <Link
          href={`/c/${campaignId}/notes`}
          className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
        >
          {t('notes')}
        </Link>
        <Link
          href={`/c/${campaignId}/sessions`}
          className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
        >
          {t('sessions')}
        </Link>
        {isGm ? (
          <Link
            href={`/c/${campaignId}/sites`}
            className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
          >
            {t('sites')}
          </Link>
        ) : null}
        {isGm ? (
          <Link
            href={`/c/${campaignId}/tables`}
            className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
          >
            {t('tables')}
          </Link>
        ) : null}
        {isGm ? (
          <Link
            href={`/c/${campaignId}/factions`}
            className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
          >
            {t('factions')}
          </Link>
        ) : null}
        {isGm ? (
          <Link
            href={`/c/${campaignId}/generators`}
            className="inline-flex rounded-[var(--radius-card)] border border-rule bg-paper-raised px-4 py-2 font-medium text-ink hover:bg-paper-sunken"
          >
            {t('generators')}
          </Link>
        ) : null}
      </div>

      {!isGm ? <CardPanel campaignId={campaignId} isGm={false} /> : null}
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
  const t = useT(campaigns);
  const tc = useT(common);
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
      <h2 className="mb-3 font-heading text-xl">{t('table')}</h2>
      {members.isPending ? <p className="text-sm text-ink-muted">{tc('loading')}</p> : null}
      <ErrorText>
        {members.isError ? errorMessage(members.error) : remove.isError ? errorMessage(remove.error) : null}
      </ErrorText>
      <ul aria-label={t('membersLabel')} className="divide-y divide-rule">
        {members.data?.map((m) => (
          <li key={m.userId} className="flex items-center justify-between gap-3 py-2">
            <span className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${onlineIds.has(m.userId) ? 'bg-moss' : 'bg-rule'}`}
                title={onlineIds.has(m.userId) ? tc('online') : tc('offline')}
                aria-hidden
              />
              <span className="sr-only">{onlineIds.has(m.userId) ? t('onlineSr') : t('offlineSr')}</span>
              <span>{m.displayName}</span>
              {m.isYou ? <span className="text-ink-muted"> {tc('you')}</span> : null}
            </span>
            <span className="flex items-center gap-2">
              <Badge tone={m.role === 'gm' ? 'gm' : 'neutral'}>
                {m.role === 'gm' ? tc('gm') : tc('player')}
              </Badge>
              {isGm && !m.isYou ? (
                <Button
                  variant="ghost"
                  className="px-2 py-1 text-xs"
                  busy={remove.isPending && remove.variables?.userId === m.userId}
                  onClick={() => {
                    if (confirm(t('removeConfirm', { name: m.displayName })))
                      remove.mutate({ campaignId, userId: m.userId });
                  }}
                >
                  {tc('remove')}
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
  const t = useT(campaigns);
  const tc = useT(common);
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
        <h2 className="font-heading text-xl">{t('invites')}</h2>
        <Button variant="secondary" busy={create.isPending} onClick={() => create.mutate({ campaignId })}>
          {t('newInvite')}
        </Button>
      </div>
      {fresh ? (
        <div className="mb-4 space-y-2 rounded-[var(--radius-card)] border border-moss p-3">
          <p className="text-sm">{t('inviteShare')}</p>
          <div className="flex gap-2">
            <Input
              readOnly
              value={fresh.url}
              aria-label={t('inviteLink')}
              onFocus={(e) => e.currentTarget.select()}
            />
            <Button
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(fresh.url);
                setFresh({ ...fresh, copied: true });
              }}
            >
              {fresh.copied ? tc('copied') : tc('copy')}
            </Button>
          </div>
        </div>
      ) : null}
      <ErrorText>
        {create.isError ? errorMessage(create.error) : revoke.isError ? errorMessage(revoke.error) : null}
      </ErrorText>
      {invites.data?.length === 0 ? <p className="text-sm text-ink-muted">{t('noInvites')}</p> : null}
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
                {t('revoke')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function InviteSummary({ invite }: { invite: InviteDto }) {
  const t = useT(campaigns);
  const tc = useT(common);
  const locale = useLocale();
  const tone = invite.status === 'active' ? 'ok' : 'neutral';
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Badge tone={tone}>{t(`status.${invite.status}`)}</Badge>
      <span className="text-ink-muted">
        {t('inviteLine', {
          role: invite.role === 'gm' ? tc('coGm') : tc('playerLower'),
          uses: invite.maxUses ? `${invite.uses}/${invite.maxUses}` : invite.uses,
          date: new Date(invite.expiresAt).toLocaleDateString(locale),
        })}
      </span>
    </span>
  );
}

function Settings({ campaign }: { campaign: CampaignDto }) {
  const t = useT(campaigns);
  const tc = useT(common);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const update = useMutation(
    orpc.campaign.update.mutationOptions({
      onSuccess: (updated) => {
        queryClient.setQueryData(orpc.campaign.get.queryKey({ input: { campaignId: updated.id } }), updated);
        void queryClient.invalidateQueries({ queryKey: orpc.campaign.list.key() });
        setMessage(tc('saved'));
      },
      onError: (error) => {
        if (isDefinedError(error) && error.code === 'VERSION_CONFLICT') {
          void queryClient.invalidateQueries({
            queryKey: orpc.campaign.get.key({ input: { campaignId: campaign.id } }),
          });
          setMessage(tc('versionConflict'));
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
      <h2 className="mb-3 font-heading text-xl">{t('settings')}</h2>
      <form key={campaign.version} onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field label={t('name')} htmlFor="settings-name">
          <Input id="settings-name" name="name" required maxLength={80} defaultValue={campaign.name} />
        </Field>
        <Field label={t('season')} htmlFor="settings-season">
          <select
            id="settings-season"
            name="season"
            defaultValue={campaign.season}
            className="w-full rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-2 text-sm"
          >
            {SEASONS.map((s) => (
              <option key={s} value={s}>
                {tc(s)}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label={t('description')} htmlFor="settings-description">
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
            {tc('save')}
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
              if (confirm(t('deleteConfirm', { name: campaign.name })))
                remove.mutate({ campaignId: campaign.id });
            }}
          >
            {t('deleteCampaign')}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function LeaveCampaign({ campaignId }: { campaignId: string }) {
  const t = useT(campaigns);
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
        onClick={() => confirm(t('leaveConfirm')) && leave.mutate({ campaignId })}
      >
        {t('leaveCampaign')}
      </Button>
      <ErrorText>{leave.isError ? errorMessage(leave.error) : null}</ErrorText>
    </div>
  );
}
