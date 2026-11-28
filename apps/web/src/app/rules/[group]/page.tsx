import Link from 'next/link';
import { notFound } from 'next/navigation';
import { srd } from '@mausritter/rules';
import { PageTitle } from '@/shared/ui';
import { Blocks, Inline, SrdAttribution } from '@/features/rules/srd-text';
import { getT } from '@/i18n/server';
import { rules } from '@/i18n/messages/rules';

export const dynamicParams = false;

export function generateStaticParams() {
  return srd.REFERENCE_GROUPS.map((g) => ({ group: g.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ group: string }> }) {
  const { group } = await params;
  return { title: srd.REFERENCE_GROUPS.find((g) => g.id === group)?.title ?? 'Rules' };
}

// Poor travel weather is highlighted in the printed table; the transcription has no highlight, so mark it here,
// per season column (Spring, Summer, Autumn, Winter after the 2d6 column).
const POOR_BY_COLUMN = srd.SEASONS.map(
  (season) => new Set(srd.WEATHER[season].entries.filter((e) => e.value.poor).map((e) => e.value.text)),
);

function weatherCell(text: string, col: number, poorLabel: string) {
  if (!POOR_BY_COLUMN[col - 1]?.has(text)) return null;
  return (
    <span className="font-medium text-warn">
      {text} <span aria-label={poorLabel}>⚠</span>
    </span>
  );
}

export default async function RulesGroup({ params }: { params: Promise<{ group: string }> }) {
  const { group } = await params;
  const meta = srd.REFERENCE_GROUPS.find((g) => g.id === group);
  if (!meta) notFound();
  const sections = srd.REFERENCE_SECTIONS.filter((s) => s.group === group);
  const t = await getT(rules);
  const poorLabel = t('poorWeather');
  return (
    <div>
      <p className="mb-2 text-sm">
        <Link href="/rules" className="text-ink-muted hover:text-accent">
          {t('backToRules')}
        </Link>
      </p>
      <PageTitle>{meta.title}</PageTitle>
      <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label={t('sections')} className="lg:sticky lg:top-4 lg:self-start">
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm lg:flex-col">
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-accent hover:underline">
                  {s.title}
                </a>
              </li>
            ))}
            {group === 'inventory' ? (
              <li>
                <Link href="/rules/conditions" className="text-accent hover:underline">
                  {t('conditionsInDetail')}
                </Link>
              </li>
            ) : null}
          </ul>
        </nav>
        <div className="max-w-3xl space-y-10">
          {sections.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-4">
              <h2 id={`${s.id}-title`} className="font-display text-2xl">
                <Inline text={s.title} />
              </h2>
              <p className="mb-3 text-xs text-ink-muted">{t('srdRef', { ref: s.source })}</p>
              <Blocks
                blocks={s.blocks}
                cell={
                  s.id === 'gm-overland-travel' ? (text, col) => weatherCell(text, col, poorLabel) : undefined
                }
              />
              {s.id === 'gm-overland-travel' ? (
                <p className="mt-2 text-xs text-ink-muted">{t('poorWeatherNote')}</p>
              ) : null}
            </section>
          ))}
          <SrdAttribution />
        </div>
      </div>
    </div>
  );
}
