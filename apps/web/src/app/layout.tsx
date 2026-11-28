import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { Alegreya_SC, Alegreya_Sans, Pirata_One } from 'next/font/google';
import { APP_NAME, APP_TAGLINE } from '@/lib/brand';
import { Providers } from './providers';
import { AccountMenu } from './account-menu';
import { DemoBanner } from './demo-banner';
import { LocaleSwitcher } from './locale-switcher';
import { getLocale } from '@/i18n/server';
import { ThemeSwitcher } from './theme-switcher';
import { THEME_COOKIE, parseTheme } from '@/lib/theme';
import './globals.css';

/** Pirata One (SIL OFL), carried over from the legacy app: a free blackletter in the spirit of the Mausritter wordmark. */
const pirata = Pirata_One({ weight: '400', subsets: ['latin'], variable: '--font-pirata' });
const alegreya = Alegreya_Sans({
  weight: ['400', '500', '700'],
  subsets: ['latin', 'cyrillic'],
  variable: '--font-alegreya',
});
/** Section headings, and the Cyrillic fallback for Pirata One, which has no Cyrillic (ADR 0014). */
const alegreyaSc = Alegreya_SC({
  weight: ['500', '700'],
  subsets: ['latin', 'cyrillic'],
  variable: '--font-display-cyr',
});

export const metadata: Metadata = {
  title: { default: `${APP_NAME} — ${APP_TAGLINE}`, template: `%s · ${APP_NAME}` },
  description: 'Character sheets, inventory, hexcrawl maps and session tools for Mausritter tables.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [locale, jar] = await Promise.all([getLocale(), cookies()]);
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  return (
    <html
      lang={locale}
      data-theme={theme === 'system' ? undefined : theme}
      className={`${pirata.variable} ${alegreya.variable} ${alegreyaSc.variable}`}
    >
      <body className="flex min-h-dvh flex-col overflow-x-clip">
        <Providers locale={locale}>
          <header className="border-b border-rule bg-paper-raised/80 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
              <Link href="/" className="font-display text-2xl text-ink hover:text-accent">
                {APP_NAME}
              </Link>
              <div className="flex items-center gap-2">
                <AccountMenu />
                <ThemeSwitcher initial={theme} />
              </div>
            </div>
          </header>
          <DemoBanner />
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
          <footer className="border-t border-rule px-4 py-6 text-xs leading-relaxed text-ink-muted">
            <div className="mx-auto max-w-5xl space-y-1">
              <LocaleSwitcher />
              {/* The Third Party Licence and CC BY notices stay in English, word for word, in every language. */}
              <p lang="en">
                {APP_NAME} is an independent production and is not affiliated with Losing Games. It is
                published under the Mausritter Third Party Licence. Mausritter is copyright Losing Games.
              </p>
              <p lang="en">
                This work is based on{' '}
                <a className="underline" href="https://mausritter.com" rel="noreferrer" target="_blank">
                  Mausritter
                </a>
                , a product of Losing Games and Isaac Williams, and is licensed for use under the{' '}
                <a
                  className="underline"
                  href="https://creativecommons.org/licenses/by/4.0/"
                  rel="noreferrer"
                  target="_blank"
                >
                  Creative Commons Attribution 4.0 International (CC BY 4.0)
                </a>{' '}
                licence.
              </p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
