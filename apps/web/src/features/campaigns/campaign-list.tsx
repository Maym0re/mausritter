'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText, Field, Input, PageTitle, Textarea } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { campaigns } from '@/i18n/messages/campaigns';
import { common } from '@/i18n/messages/common';

export function CampaignList() {
  const t = useT(campaigns);
  const tc = useT(common);
  const list = useQuery(orpc.campaign.list.queryOptions());
  const [creating, setCreating] = useState(false);

  return (
    <div>
      <PageTitle
        aside={!creating ? <Button onClick={() => setCreating(true)}>{t('newCampaign')}</Button> : null}
      >
        {t('yourCampaigns')}
      </PageTitle>
      {creating ? <CreateCampaignForm onDone={() => setCreating(false)} /> : null}
      {list.isPending ? <p className="text-ink-muted">{t('loadingCampaigns')}</p> : null}
      <ErrorText>{list.isError ? errorMessage(list.error) : null}</ErrorText>
      {list.data && list.data.length === 0 && !creating ? (
        <Card className="text-center">
          <p className="font-display text-xl">{t('noCampaigns')}</p>
          <p className="mt-1 text-sm text-ink-muted">{t('noCampaignsHint')}</p>
        </Card>
      ) : null}
      <ul className="grid gap-4 sm:grid-cols-2">
        {list.data?.map((c) => (
          <li key={c.id}>
            <Link
              href={`/c/${c.id}`}
              className="block h-full rounded-[var(--radius-card)] border border-rule bg-paper-raised p-5 hover:border-accent"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-2xl">{c.name}</h2>
                <Badge tone={c.role === 'gm' ? 'gm' : 'neutral'}>
                  {c.role === 'gm' ? tc('gm') : tc('player')}
                </Badge>
              </div>
              {c.description ? (
                <p className="mt-2 line-clamp-2 text-sm text-ink-muted">{c.description}</p>
              ) : null}
              <p className="mt-3 text-xs text-ink-muted">{tc('members', { count: c.memberCount })}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CreateCampaignForm({ onDone }: { onDone: () => void }) {
  const t = useT(campaigns);
  const tc = useT(common);
  const router = useRouter();
  const queryClient = useQueryClient();
  const create = useMutation(
    orpc.campaign.create.mutationOptions({
      onSuccess: async (campaign) => {
        await queryClient.invalidateQueries({ queryKey: orpc.campaign.list.key() });
        router.push(`/c/${campaign.id}`);
      },
    }),
  );

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const description = String(form.get('description') ?? '').trim();
    create.mutate({ name: String(form.get('name') ?? ''), description: description || null });
  }

  return (
    <Card className="mb-6">
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t('name')} htmlFor="campaign-name">
          <Input
            id="campaign-name"
            name="name"
            required
            maxLength={80}
            autoFocus
            placeholder={t('namePlaceholder')}
          />
        </Field>
        <Field label={t('description')} htmlFor="campaign-description" hint={t('descriptionHint')}>
          <Textarea id="campaign-description" name="description" maxLength={2000} />
        </Field>
        <ErrorText>{create.isError ? errorMessage(create.error) : null}</ErrorText>
        <div className="flex gap-2">
          <Button type="submit" busy={create.isPending}>
            {t('createCampaign')}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            {tc('cancel')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
