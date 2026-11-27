'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isDefinedError } from '@orpc/client';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Button, Card, ErrorText } from '@/shared/ui';

const reasons: Record<string, string> = {
  'not-found': 'This invite link does not exist.',
  expired: 'This invite link has expired. Ask your GM for a new one.',
  revoked: 'This invite link was revoked by the GM.',
  'used-up': 'This invite link has already been used the maximum number of times.',
};

export function JoinInvite({ token }: { token: string }) {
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

  if (preview.isPending) return <p className="text-center text-ink-muted">Checking invite…</p>;
  if (preview.isError) {
    const reason =
      isDefinedError(preview.error) && preview.error.code === 'INVITE_INVALID'
        ? reasons[preview.error.data.reason]
        : null;
    return (
      <Card className="mx-auto max-w-md text-center">
        <p className="font-display text-xl">Invite not valid</p>
        <p className="mt-1 text-sm text-ink-muted">{reason ?? errorMessage(preview.error)}</p>
      </Card>
    );
  }

  const p = preview.data;
  return (
    <Card className="mx-auto max-w-md">
      <p className="text-sm text-ink-muted">You are invited to join</p>
      <h1 className="font-display text-3xl">{p.campaignName}</h1>
      <p className="mt-2 text-sm text-ink-muted">
        GM: {p.gmNames.join(', ') || '—'} · {p.memberCount} {p.memberCount === 1 ? 'member' : 'members'} · you
        join as {p.role === 'gm' ? 'co-GM' : 'player'}
      </p>
      <div className="mt-5 flex gap-2">
        {p.alreadyMember && p.campaignId ? (
          <Link
            href={`/c/${p.campaignId}`}
            className="rounded-[var(--radius-card)] bg-accent px-4 py-2 text-on-accent"
          >
            You’re already a member — open campaign
          </Link>
        ) : (
          <Button busy={accept.isPending} onClick={() => accept.mutate({ token })}>
            Join campaign
          </Button>
        )}
        <Link href="/campaigns" className="px-3 py-2 text-sm text-ink-muted hover:text-ink">
          Not now
        </Link>
      </div>
      <ErrorText>{accept.isError ? errorMessage(accept.error) : null}</ErrorText>
    </Card>
  );
}
