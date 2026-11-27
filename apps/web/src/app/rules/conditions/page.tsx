import Link from 'next/link';
import { srd } from '@mausritter/rules';
import { Card, PageTitle } from '@/shared/ui';
import { Blocks, Inline, SrdAttribution } from '@/features/rules/srd-text';

export const metadata = { title: 'Conditions' };

const groupOf = new Map(srd.REFERENCE_SECTIONS.map((s) => [s.id, s.group]));

export default function ConditionsPage() {
  const general = srd.REFERENCE_SECTIONS.find((s) => s.id === 'conditions');
  return (
    <div className="max-w-3xl">
      <p className="mb-2 text-sm">
        <Link href="/rules" className="text-ink-muted hover:text-accent">
          ← Rules reference
        </Link>
      </p>
      <PageTitle>Conditions</PageTitle>
      {general ? <Blocks blocks={general.blocks} /> : null}
      <Card className="mt-6 text-sm">
        <p>
          <strong>What each Condition does, and what clears it, is printed on the condition cards.</strong>{' '}
          That text is not part of the free SRD, so it is not shown here; use your cards. Below is everything
          the SRD itself says about how each Condition is gained or removed.
        </p>
      </Card>
      <div className="mt-8 space-y-8">
        {(Object.keys(srd.CONDITION_SOURCES) as Array<keyof typeof srd.CONDITION_SOURCES>).map((name) => (
          <section key={name} id={name.toLowerCase()} aria-labelledby={`${name}-title`}>
            <h2 id={`${name}-title`} className="font-display text-2xl">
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
                    SRD · {src.title}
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
