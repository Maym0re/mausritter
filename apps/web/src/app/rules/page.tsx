import Link from 'next/link';
import { srd } from '@mausritter/rules';
import { PageTitle } from '@/shared/ui';
import { RulesSearch, type SearchEntry } from '@/features/rules/rules-search';
import { SrdAttribution } from '@/features/rules/srd-text';
import { sectionText } from '@/features/rules/plain';
import { translator } from '@/i18n/core';
import { getLocale, getT } from '@/i18n/server';
import { rules } from '@/i18n/messages/rules';

export async function generateMetadata() {
  const t = await getT(rules);
  return { title: t('title') };
}

export default async function RulesIndex() {
  const locale = await getLocale();
  const t = translator(rules, locale);
  const groupTitle = new Map(srd.REFERENCE_GROUPS.map((g) => [g.id, g.title]));
  const entries: SearchEntry[] = srd.REFERENCE_SECTIONS.map((s) => ({
    id: s.id,
    group: s.group,
    groupTitle: groupTitle.get(s.group) ?? s.group,
    title: s.title,
    text: sectionText(s),
  }));
  for (const c of srd.CREATURES) {
    entries.push({
      id: c.key,
      group: 'creatures',
      groupTitle: t('creatures'),
      title: c.name,
      text: [
        c.attacks,
        c.critical,
        ...c.abilities,
        c.wants,
        c.variantTitle,
        ...c.variants.map((v) => `${v.name ?? ''} ${v.text}`),
      ].join(' '),
    });
  }
  return (
    <div className="space-y-6">
      <PageTitle>{t('title')}</PageTitle>
      <p className="-mt-4 max-w-2xl text-ink-muted">{t('intro')}</p>
      {locale !== 'en' ? (
        <p className="-mt-3 max-w-2xl text-sm text-ink-muted">{t('untranslatedNote')}</p>
      ) : null}
      <RulesSearch entries={entries} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link
          href="/rules/creatures"
          className="rounded-[var(--radius-card)] border border-rule bg-paper-raised p-4 shadow-[var(--shadow-card)] hover:border-accent"
        >
          <h2 className="font-heading text-xl">{t('creatures')}</h2>
          <p className="mt-1 text-sm text-ink-muted">{t('creaturesBlurb')}</p>
        </Link>
        <Link
          href="/rules/conditions"
          className="rounded-[var(--radius-card)] border border-rule bg-paper-raised p-4 shadow-[var(--shadow-card)] hover:border-accent"
        >
          <h2 className="font-heading text-xl">{t('conditions')}</h2>
          <p className="mt-1 text-sm text-ink-muted">{t('conditionsBlurb')}</p>
        </Link>
        {srd.REFERENCE_GROUPS.map((g) => (
          <div
            key={g.id}
            className="rounded-[var(--radius-card)] border border-rule bg-paper-raised p-4 shadow-[var(--shadow-card)]"
          >
            <h2 className="font-heading text-xl">
              <Link href={`/rules/${g.id}`} className="hover:text-accent">
                {g.title}
              </Link>
            </h2>
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm">
              {srd.REFERENCE_SECTIONS.filter((s) => s.group === g.id).map((s) => (
                <li key={s.id}>
                  <Link href={`/rules/${g.id}#${s.id}`} className="text-accent hover:underline">
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <SrdAttribution />
    </div>
  );
}
