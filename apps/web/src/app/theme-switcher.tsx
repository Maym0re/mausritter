'use client';

import { useState } from 'react';
import { useT } from '@/i18n/client';
import { shell } from '@/i18n/messages/shell';
import { THEME_COOKIE, THEMES, type Theme } from '@/lib/theme';

const ICON: Record<Theme, string> = { system: '◐', light: '☀', dark: '☾' };

/**
 * Cycles System → Light → Dark. The choice is applied to <html data-theme> at once and kept in a cookie, so the
 * server renders the same theme on the next load (no flash).
 */
export function ThemeSwitcher({ initial }: { initial: Theme }) {
  const t = useT(shell);
  const [theme, setTheme] = useState<Theme>(initial);
  const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]!;
  const label = t(`theme.${theme}`);
  return (
    <button
      type="button"
      className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-card)] text-base text-ink-muted hover:bg-paper-sunken hover:text-ink"
      aria-label={t('themeSwitch', { theme: label })}
      title={t('themeSwitch', { theme: label })}
      onClick={() => {
        setTheme(next);
        if (next === 'system') delete document.documentElement.dataset.theme;
        else document.documentElement.dataset.theme = next;
        document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      }}
    >
      <span aria-hidden>{ICON[theme]}</span>
    </button>
  );
}
