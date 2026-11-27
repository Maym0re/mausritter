'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { authClient } from '@/lib/auth-client';
import { Button } from '@/shared/ui';

export function AccountMenu() {
  const { data, isPending } = authClient.useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  if (isPending) return <span className="h-8 w-24" aria-hidden />;
  if (!data) {
    return (
      <nav className="flex items-center gap-2 text-sm">
        <Link className="px-2 py-1 text-ink-muted hover:text-ink" href="/rules">
          Rules
        </Link>
        <Link className="px-2 py-1 text-ink-muted hover:text-ink" href="/login">
          Sign in
        </Link>
        <Link
          className="rounded-[var(--radius-card)] bg-accent px-3 py-1.5 text-on-accent hover:bg-accent-hover"
          href="/register"
        >
          Create account
        </Link>
      </nav>
    );
  }
  return (
    <nav className="flex items-center gap-3 text-sm">
      <Link className="text-ink-muted hover:text-ink" href="/campaigns">
        Campaigns
      </Link>
      <Link className="text-ink-muted hover:text-ink" href="/rules">
        Rules
      </Link>
      <span className="hidden max-w-40 truncate text-ink-muted sm:inline" title={data.user.name}>
        {data.user.name}
      </span>
      <Button
        variant="ghost"
        className="px-2 py-1"
        onClick={async () => {
          await authClient.signOut();
          queryClient.clear();
          router.push('/');
          router.refresh();
        }}
      >
        Sign out
      </Button>
    </nav>
  );
}
