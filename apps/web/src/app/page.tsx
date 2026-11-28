import Link from 'next/link';
import { APP_NAME, APP_TAGLINE } from '@/lib/brand';

const features = [
  {
    title: 'Mice, not spreadsheets',
    text: 'Character sheets with slot inventory, conditions, usage dots and encumbrance — on your phone at the table.',
  },
  {
    title: 'The GM’s table',
    text: 'Party at a glance, a clock that reminds you about torches and encounter checks, and shared dice.',
  },
  {
    title: 'Hexcrawls',
    text: 'Generate a hexcrawl from the SRD tables, edit it, and reveal it to players as they explore.',
  },
];

export default function HomePage() {
  return (
    <div className="space-y-12">
      <section className="space-y-4 pt-6 text-center">
        <h1 className="font-display text-5xl">{APP_NAME}</h1>
        <p className="text-lg text-ink-muted">{APP_TAGLINE}</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/campaigns"
            className="rounded-[var(--radius-card)] bg-accent px-5 py-2.5 font-medium text-on-accent hover:bg-accent-hover"
          >
            Open your campaigns
          </Link>
          <Link
            href="/register"
            className="rounded-[var(--radius-card)] border border-rule bg-paper-raised px-5 py-2.5 font-medium hover:bg-paper-sunken"
          >
            Create an account
          </Link>
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-3">
        {features.map((f) => (
          <article
            key={f.title}
            className="rounded-[var(--radius-card)] border border-rule bg-paper-raised p-5"
          >
            <h2 className="font-display text-xl">{f.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{f.text}</p>
          </article>
        ))}
      </section>
      <p className="text-center text-xs text-ink-muted">
        Early rebuild, ready for a first playtest: mouse sheets, the GM table, hexcrawls and travel, notes,
        sessions and the SRD rules reference all work today.
      </p>
    </div>
  );
}
