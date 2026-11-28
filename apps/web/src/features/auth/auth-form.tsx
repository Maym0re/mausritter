'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { authClient } from '@/lib/auth-client';
import { Button, Card, ErrorText, Field, Input } from '@/shared/ui';
import { safeNext } from './safe-next';
import { useT } from '@/i18n/client';
import { auth } from '@/i18n/messages/auth';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const t = useT(auth);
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
      setError(mode === 'login' ? t('badLogin') : (result.error.message ?? t('registerFailed')));
      return;
    }
    router.push(next);
    router.refresh();
  }

  const other = mode === 'login' ? '/register' : '/login';
  return (
    <div className="mx-auto max-w-sm">
      <h1 className="mb-6 text-center font-display text-3xl">
        {mode === 'login' ? t('signInTitle') : t('registerTitle')}
      </h1>
      <Card>
        <form onSubmit={onSubmit} className="space-y-4" noValidate={false}>
          {mode === 'register' ? (
            <Field label={t('displayName')} htmlFor="name" hint={t('displayNameHint')}>
              <Input id="name" name="name" required maxLength={60} autoComplete="nickname" />
            </Field>
          ) : null}
          <Field label={t('email')} htmlFor="email">
            <Input id="email" name="email" type="email" required autoComplete="email" />
          </Field>
          <Field
            label={t('password')}
            htmlFor="password"
            hint={mode === 'register' ? t('passwordHint') : undefined}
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
            {mode === 'login' ? t('signIn') : t('createAccount')}
          </Button>
        </form>
      </Card>
      <p className="mt-4 text-center text-sm text-ink-muted">
        {mode === 'login' ? t('newHere') : t('haveAccount')}
        <Link className="text-accent underline" href={`${other}?next=${encodeURIComponent(next)}`}>
          {mode === 'login' ? t('createAnAccount') : t('signIn')}
        </Link>
      </p>
    </div>
  );
}
