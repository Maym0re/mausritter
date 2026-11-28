'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Input } from '@/shared/ui';
import { useT } from '@/i18n/client';
import { rules } from '@/i18n/messages/rules';

export type SearchEntry = { id: string; group: string; groupTitle: string; title: string; text: string };

/** Client-side filter over the transcribed SRD sections (titles first, then body text). */
export function RulesSearch({ entries }: { entries: SearchEntry[] }) {
  const [query, setQuery] = useState('');
  const t = useT(rules);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const words = q.split(/\s+/);
    return entries
      .map((e) => {
        const title = e.title.toLowerCase();
        const text = e.text.toLowerCase();
        if (!words.every((w) => title.includes(w) || text.includes(w))) return null;
        const at = text.indexOf(words[0]!);
        const snippet = at >= 0 ? e.text.slice(Math.max(0, at - 60), at + 120) : e.text.slice(0, 160);
        return { ...e, score: words.filter((w) => title.includes(w)).length, snippet };
      })
      .filter((e): e is NonNullable<typeof e> => e !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
  }, [entries, query]);

  return (
    <div className="space-y-3">
      <label htmlFor="rules-search" className="sr-only">
        {t('searchLabel')}
      </label>
      <Input
        id="rules-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('searchPlaceholder')}
        autoComplete="off"
      />
      {query.trim().length >= 2 ? (
        results.length ? (
          <ul className="divide-y divide-rule rounded-[var(--radius-card)] border border-rule bg-paper-raised">
            {results.map((r) => (
              <li key={r.id}>
                <Link href={`/rules/${r.group}#${r.id}`} className="block px-4 py-2 hover:bg-paper-sunken">
                  <span className="font-medium text-ink">{r.title}</span>{' '}
                  <span className="text-xs text-ink-muted">· {r.groupTitle}</span>
                  <span className="mt-0.5 block truncate text-xs text-ink-muted">…{r.snippet}…</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">{t('nothingMatches', { query: query.trim() })}</p>
        )
      ) : null}
    </div>
  );
}
