import Link from 'next/link';
import { APP_NAME } from '@/lib/brand';
import { getT } from '@/i18n/server';
import { shell } from '@/i18n/messages/shell';

const DEMO_MESSAGES = { address: 'demoAddress', busy: 'demoBusy', error: 'demoError' } as const;

export default async function HomePage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const [{ demo }, t] = await Promise.all([searchParams, getT(shell)]);
  const demoKey = demo && demo in DEMO_MESSAGES ? DEMO_MESSAGES[demo as keyof typeof DEMO_MESSAGES] : null;
  const features = [
    { title: t('featureSheetsTitle'), text: t('featureSheetsText') },
    { title: t('featureTableTitle'), text: t('featureTableText') },
    { title: t('featureMapTitle'), text: t('featureMapText') },
  ];
  return (
    <div className="space-y-12">
      <section className="space-y-4 pt-6 text-center">
        <h1 className="font-display text-5xl">{APP_NAME}</h1>
        <p className="text-lg text-ink-muted">{t('tagline')}</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/campaigns"
            className="rounded-[var(--radius-card)] bg-accent px-5 py-2.5 font-medium text-on-accent hover:bg-accent-hover"
          >
            {t('openCampaigns')}
          </Link>
          <Link
            href="/register"
            className="rounded-[var(--radius-card)] border border-rule bg-paper-raised px-5 py-2.5 font-medium hover:bg-paper-sunken"
          >
            {t('createAnAccount')}
          </Link>
          <form method="post" action="/api/demo">
            <button
              type="submit"
              className="rounded-[var(--radius-card)] border border-rule bg-paper-raised px-5 py-2.5 font-medium hover:bg-paper-sunken"
            >
              {t('tryDemo')}
            </button>
          </form>
        </div>
        <p className="text-sm text-ink-muted">{t('demoHint')}</p>
        {demoKey ? (
          <p role="alert" className="text-sm text-warn">
            {t(demoKey)}
          </p>
        ) : null}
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
      <p className="text-center text-xs text-ink-muted">{t('status')}</p>
    </div>
  );
}
