'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isDefinedError } from '@orpc/client';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { campaigns } from '@/i18n/messages/campaigns';
import { common } from '@/i18n/messages/common';

export function JoinInvite({ token }: { token: string }) {
  const t = useT(campaigns);
  const tc = useT(common);
  const router = useRouter();
  const queryClient = useQueryClient();
  const preview = useQuery({ ...orpc.invite.preview.queryOptions({ input: { token } }), retry: false });
  const accept = useMutation(
    orpc.invite.accept.mutationOptions({
      onSuccess: async (campaign) => {
        await queryClient.invalidateQueries({ queryKey: orpc.campaign.list.key() });
        router.push(`/c/${campaign.id}`);
      },
    }),
  );

  if (preview.isPending) return <p className="text-center text-ink-muted">{t('checkingInvite')}</p>;
  if (preview.isError) {
    const reason =
      isDefinedError(preview.error) && preview.error.code === 'INVITE_INVALID'
        ? t(`reason.${preview.error.data.reason}`)
        : null;
    return (
      <Card className="mx-auto max-w-md text-center">
        <p className="font-display text-xl">{t('inviteInvalid')}</p>
        <p className="mt-1 text-sm text-ink-muted">{reason ?? errorMessage(preview.error)}</p>
      </Card>
    );
  }

  const p = preview.data;
  return (
    <Card className="mx-auto max-w-md">
      <p className="text-sm text-ink-muted">{t('invitedTo')}</p>
      <h1 className="font-display text-3xl">{p.campaignName}</h1>
      <p className="mt-2 text-sm text-ink-muted">
        {t('inviteSummary', {
          gms: p.gmNames.join(', ') || '—',
          members: tc('members', { count: p.memberCount }),
          role: p.role === 'gm' ? tc('coGm') : tc('playerLower'),
        })}
      </p>
      <div className="mt-5 flex gap-2">
        {p.alreadyMember && p.campaignId ? (
          <Link
            href={`/c/${p.campaignId}`}
            className="rounded-[var(--radius-card)] bg-accent px-4 py-2 text-on-accent"
          >
            {t('alreadyMember')}
          </Link>
        ) : (
          <Button busy={accept.isPending} onClick={() => accept.mutate({ token })}>
            {t('joinCampaign')}
          </Button>
        )}
        <Link href="/campaigns" className="px-3 py-2 text-sm text-ink-muted hover:text-ink">
          {t('notNow')}
        </Link>
      </div>
      <ErrorText>{accept.isError ? errorMessage(accept.error) : null}</ErrorText>
    </Card>
  );
}
