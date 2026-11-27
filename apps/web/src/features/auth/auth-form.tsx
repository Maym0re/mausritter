'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { authClient } from '@/lib/auth-client';
import { Button, Card, ErrorText, Field, Input } from '@/shared/ui';
import { safeNext } from './safe-next';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const name = String(form.get('name') ?? '').trim();
    setBusy(true);
    setError(null);
    const result =
      mode === 'register'
        ? await authClient.signUp.email({ email, password, name })
        : await authClient.signIn.email({ email, password });
    setBusy(false);
    if (result.error) {
      setError(
        mode === 'login'
          ? 'That email and password don’t match.'
          : (result.error.message ?? 'Could not create the account.'),
      );
      return;
    }
    router.push(next);
    router.refresh();
  }

  const other = mode === 'login' ? '/register' : '/login';
  return (
    <div className="mx-auto max-w-sm">
      <h1 className="mb-6 text-center font-display text-3xl">
        {mode === 'login' ? 'Sign in' : 'Create an account'}
      </h1>
      <Card>
        <form onSubmit={onSubmit} className="space-y-4" noValidate={false}>
          {mode === 'register' ? (
            <Field label="Display name" htmlFor="name" hint="Shown to your table.">
              <Input id="name" name="name" required maxLength={60} autoComplete="nickname" />
            </Field>
          ) : null}
          <Field label="Email" htmlFor="email">
            <Input id="email" name="email" type="email" required autoComplete="email" />
          </Field>
          <Field
            label="Password"
            htmlFor="password"
            hint={mode === 'register' ? 'At least 8 characters.' : undefined}
          >
            <Input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </Field>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" busy={busy} className="w-full">
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </Button>
        </form>
      </Card>
      <p className="mt-4 text-center text-sm text-ink-muted">
        {mode === 'login' ? 'New here? ' : 'Already have an account? '}
        <Link className="text-accent underline" href={`${other}?next=${encodeURIComponent(next)}`}>
          {mode === 'login' ? 'Create an account' : 'Sign in'}
        </Link>
      </p>
    </div>
  );
}
