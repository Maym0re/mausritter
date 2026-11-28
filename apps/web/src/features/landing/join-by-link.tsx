'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useT } from '@/i18n/client';
import { shell } from '@/i18n/messages/shell';
import { Button, Input } from '@/shared/ui';

/** Accepts a pasted invite URL (…/join/<token>) or a bare token. */
export function inviteToken(value: string): string | null {
  const v = value.trim();
  const fromUrl = /\/join\/([A-Za-z0-9_-]{16,128})\/?(?:[?#].*)?$/.exec(v)?.[1];
  if (fromUrl) return fromUrl;
  return /^[A-Za-z0-9_-]{16,128}$/.test(v) ? v : null;
}

export function JoinByLink() {
  const t = useT(shell);
  const router = useRouter();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      className="flex flex-wrap gap-2"
      aria-label={t('joinLabel')}
      onSubmit={(e) => {
        e.preventDefault();
        const token = inviteToken(value);
        setInvalid(!token);
        if (token) router.push(`/join/${token}`);
      }}
    >
      <Input
        aria-label={t('joinLabel')}
        className="min-w-0 flex-1"
        value={value}
        placeholder={t('joinPlaceholder')}
        onChange={(e) => setValue(e.target.value)}
      />
      <Button type="submit" variant="secondary">
        {t('joinCta')}
      </Button>
      {invalid ? (
        <p role="alert" className="basis-full text-sm text-danger">
          {t('joinInvalid')}
        </p>
      ) : null}
    </form>
  );
}
