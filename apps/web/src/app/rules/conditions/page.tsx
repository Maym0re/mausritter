import Link from 'next/link';
import { srd } from '@mausritter/rules';
import { Card, PageTitle } from '@/shared/ui';
import { Blocks, Inline, SrdAttribution } from '@/features/rules/srd-text';
import { getT } from '@/i18n/server';
import { rules } from '@/i18n/messages/rules';

export async function generateMetadata() {
  const t = await getT(rules);
  return { title: t('conditions') };
}

const groupOf = new Map(srd.REFERENCE_SECTIONS.map((s) => [s.id, s.group]));

export default async function ConditionsPage() {
  const t = await getT(rules);
  const general = srd.REFERENCE_SECTIONS.find((s) => s.id === 'conditions');
  return (
    <div className="max-w-3xl">
      <p className="mb-2 text-sm">
        <Link href="/rules" className="text-ink-muted hover:text-accent">
          {t('backToRules')}
        </Link>
      </p>
      <PageTitle>{t('conditions')}</PageTitle>
      {general ? <Blocks blocks={general.blocks} /> : null}
      <Card className="mt-6 text-sm">
        <p>
          <strong>{t('conditionCardsLead')}</strong> {t('conditionCardsText')}
        </p>
      </Card>
      <div className="mt-8 space-y-8">
        {(Object.keys(srd.CONDITION_SOURCES) as Array<keyof typeof srd.CONDITION_SOURCES>).map((name) => (
          <section key={name} id={name.toLowerCase()} aria-labelledby={`${name}-title`}>
            <h2 id={`${name}-title`} className="font-heading text-2xl">
              {name}
            </h2>
            <ul className="mt-2 space-y-3">
              {srd.CONDITION_SOURCES[name].map((src, i) => (
                <li key={i} className="border-l-2 border-rule pl-3">
                  <p>
                    <Inline text={src.text} />
                  </p>
                  <Link
                    href={`/rules/${groupOf.get(src.section) ?? ''}#${src.section}`}
                    className="text-xs text-accent hover:underline"
                  >
                    {t('srdRef', { ref: src.title })}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <SrdAttribution />
    </div>
  );
}
