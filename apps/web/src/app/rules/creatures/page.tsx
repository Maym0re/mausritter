import Link from 'next/link';
import { srd } from '@mausritter/rules';
import { PageTitle } from '@/shared/ui';
import { Blocks, SrdAttribution } from '@/features/rules/srd-text';
import { CreatureCard } from '@/features/rules/creature-card';

export const metadata = { title: 'Creatures' };

export default function CreaturesPage() {
  return (
    <div>
      <p className="mb-2 text-sm">
        <Link href="/rules" className="text-ink-muted hover:text-accent">
          ← Rules reference
        </Link>
      </p>
      <PageTitle>Creatures</PageTitle>
      <nav aria-label="Creatures" className="-mt-3 mb-4 flex flex-wrap gap-x-3 gap-y-1 text-sm">
        {srd.CREATURES.map((c) => (
          <a key={c.key} href={`#${c.key}`} className="text-accent hover:underline">
            {c.name}
          </a>
        ))}
      </nav>
      <div className="mb-6 max-w-3xl text-sm">
        <Blocks
          blocks={[
            {
              type: 'p',
              text: 'When a creature lists **critical damage** in its stat block, this occurs instead of the standard critical damage effect.',
            },
          ]}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {srd.CREATURES.map((c) => (
          <CreatureCard key={c.key} creature={c} />
        ))}
      </div>
      <SrdAttribution />
    </div>
  );
}
