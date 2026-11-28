import Link from 'next/link';
import { APP_NAME } from '@/lib/brand';
import { getT } from '@/i18n/server';
import { shell } from '@/i18n/messages/shell';
import { game } from '@/i18n/messages/game';
import { ParallaxHero } from '@/features/landing/parallax-hero';
import { JoinByLink } from '@/features/landing/join-by-link';
import { WelcomeBack } from '@/features/landing/welcome-back';
import { MapPreview, SheetPreview, TablePreview } from '@/features/landing/previews';

const DEMO_MESSAGES = { address: 'demoAddress', busy: 'demoBusy', error: 'demoError' } as const;

const primary =
  'inline-flex items-center justify-center rounded-[var(--radius-card)] bg-accent px-5 py-2.5 font-medium text-on-accent hover:bg-accent-hover';
const secondary =
  'inline-flex items-center justify-center rounded-[var(--radius-card)] border border-rule-strong px-5 py-2.5 font-medium text-ink hover:bg-paper-sunken';

export default async function HomePage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const [{ demo }, t, tg] = await Promise.all([searchParams, getT(shell), getT(game)]);
  const demoKey = demo && demo in DEMO_MESSAGES ? DEMO_MESSAGES[demo as keyof typeof DEMO_MESSAGES] : null;
  const previews = [
    { title: t('previewSheetTitle'), text: t('previewSheetText'), art: <SheetPreview t={t} tg={tg} /> },
    { title: t('previewMapTitle'), text: t('previewMapText'), art: <MapPreview t={t} /> },
    { title: t('previewTableTitle'), text: t('previewTableText'), art: <TablePreview t={t} /> },
  ];
  return (
    // The landing page runs edge to edge: break out of the layout's centred column.
    <div className="-mx-4 -my-8">
      <WelcomeBack />
      {/* Full-bleed: the layout's column is max-w-5xl; the body clips horizontal overflow. */}
      <div className="ml-[calc(50%-50vw)] w-screen">
        <ParallaxHero>
          <h1 className="font-display text-7xl leading-none text-white sm:text-8xl md:text-9xl">
            {APP_NAME}
          </h1>
        </ParallaxHero>
      </div>

      <div className="mx-auto max-w-5xl space-y-16 px-4 py-12">
        <section className="mx-auto max-w-2xl space-y-6 text-center">
          <p className="font-display text-3xl">{t('tagline')}</p>
          <p className="text-lg leading-relaxed">{t('intro')}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <form method="post" action="/api/demo">
              <button type="submit" className={primary}>
                {t('tryDemo')}
              </button>
            </form>
            <Link href="/campaigns" className={secondary}>
              {t('openCampaigns')}
            </Link>
            <Link href="/register" className={secondary}>
              {t('createAnAccount')}
            </Link>
          </div>
          <p className="text-sm text-ink-muted">{t('demoHint')}</p>
          {demoKey ? (
            <p role="alert" className="text-sm text-danger">
              {t(demoKey)}
            </p>
          ) : null}
        </section>

        <section className="grid gap-px overflow-hidden border border-rule bg-rule sm:grid-cols-2">
          <div className="space-y-3 bg-paper p-6">
            <h2 className="font-heading text-2xl">{t('gmTitle')}</h2>
            <p className="text-ink-muted">{t('gmText')}</p>
            <Link
              href="/campaigns"
              className="inline-block font-medium text-accent underline underline-offset-2"
            >
              {t('gmCta')} →
            </Link>
          </div>
          <div className="space-y-3 bg-paper p-6">
            <h2 className="font-heading text-2xl">{t('playerTitle')}</h2>
            <p className="text-ink-muted">{t('playerText')}</p>
            <JoinByLink />
          </div>
        </section>

        <div className="space-y-14">
          {previews.map((p, i) => (
            <section key={p.title} className="grid items-center gap-8 md:grid-cols-2">
              <div className={`space-y-3 ${i % 2 ? 'md:order-2' : ''}`}>
                <h2 className="font-display text-4xl">{p.title}</h2>
                <p className="leading-relaxed text-ink-muted">{p.text}</p>
              </div>
              <div>{p.art}</div>
            </section>
          ))}
        </div>

        <p className="text-center text-sm text-ink-muted">
          <a
            className="underline underline-offset-2 hover:text-ink"
            href="https://mausritter.com"
            rel="noreferrer"
            target="_blank"
          >
            {t('officialSite')}
          </a>
        </p>
        <p className="text-center text-xs text-ink-muted">{t('status')}</p>
      </div>
    </div>
  );
}
