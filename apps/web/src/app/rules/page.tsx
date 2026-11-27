import Link from 'next/link';
import { srd } from '@mausritter/rules';
import { PageTitle } from '@/shared/ui';
import { RulesSearch, type SearchEntry } from '@/features/rules/rules-search';
import { SrdAttribution } from '@/features/rules/srd-text';
import { sectionText } from '@/features/rules/plain';

export const metadata = { title: 'Rules reference' };

export default function RulesIndex() {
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
      groupTitle: 'Creatures',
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
      <PageTitle>Rules reference</PageTitle>
      <p className="-mt-4 max-w-2xl text-ink-muted">
        The Mausritter SRD, arranged for quick lookups at the table: how to play, inventory, magic, gear and
        the GM’s procedures.
      </p>
      <RulesSearch entries={entries} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link
          href="/rules/creatures"
          className="rounded-[var(--radius-card)] border border-rule bg-paper-raised p-4 shadow-[var(--shadow-card)] hover:border-accent"
        >
          <h2 className="font-display text-xl">Creatures</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Stat blocks, wants and d6 variants for the SRD’s creatures.
          </p>
        </Link>
        <Link
          href="/rules/conditions"
          className="rounded-[var(--radius-card)] border border-rule bg-paper-raised p-4 shadow-[var(--shadow-card)] hover:border-accent"
        >
          <h2 className="font-display text-xl">Conditions</h2>
          <p className="mt-1 text-sm text-ink-muted">
            How each Condition is gained or removed, as the SRD describes it.
          </p>
        </Link>
        {srd.REFERENCE_GROUPS.map((g) => (
          <div
            key={g.id}
            className="rounded-[var(--radius-card)] border border-rule bg-paper-raised p-4 shadow-[var(--shadow-card)]"
          >
            <h2 className="font-display text-xl">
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
