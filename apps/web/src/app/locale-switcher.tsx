'use client';

import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { saveLocale, useLocale, useT } from '@/i18n/client';
import { LOCALES, LOCALE_NAMES } from '@/i18n/core';
import { shell } from '@/i18n/messages/shell';

/** Language choice, kept in a cookie (ADR 0014). */
export function LocaleSwitcher() {
  const locale = useLocale();
  const t = useT(shell);
  const router = useRouter();
  const queryClient = useQueryClient();
  return (
    <div className="flex flex-wrap items-center gap-2 pb-2" role="group" aria-label={t('language')}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={l === locale}
          className={l === locale ? 'font-medium text-ink' : 'underline hover:text-ink'}
          onClick={() => {
            if (l === locale) return;
            saveLocale(l);
            queryClient.clear();
            router.refresh();
          }}
        >
          {LOCALE_NAMES[l]}
        </button>
      ))}
      {locale !== 'en' ? <span className="basis-full">{t('englishOnly')}</span> : null}
    </div>
  );
}
