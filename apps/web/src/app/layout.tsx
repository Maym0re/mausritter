import type { Metadata } from 'next';
import Link from 'next/link';
import { Alegreya_Sans, IM_Fell_English_SC } from 'next/font/google';
import { APP_NAME, APP_TAGLINE } from '@/lib/brand';
import { Providers } from './providers';
import { AccountMenu } from './account-menu';
import { DemoBanner } from './demo-banner';
import './globals.css';

const fell = IM_Fell_English_SC({ weight: '400', subsets: ['latin'], variable: '--font-fell' });
const alegreya = Alegreya_Sans({
  weight: ['400', '500', '700'],
  subsets: ['latin'],
  variable: '--font-alegreya',
});

export const metadata: Metadata = {
  title: { default: `${APP_NAME} — ${APP_TAGLINE}`, template: `%s · ${APP_NAME}` },
  description: 'Character sheets, inventory, hexcrawl maps and session tools for Mausritter tables.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fell.variable} ${alegreya.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <Providers>
          <header className="border-b border-rule bg-paper-raised/80 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
              <Link href="/" className="font-display text-2xl text-ink hover:text-accent">
                {APP_NAME}
              </Link>
              <AccountMenu />
            </div>
          </header>
          <DemoBanner />
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
          <footer className="border-t border-rule px-4 py-6 text-xs leading-relaxed text-ink-muted">
            <div className="mx-auto max-w-5xl space-y-1">
              <p>
                {APP_NAME} is an independent production and is not affiliated with Losing Games. It is
                published under the Mausritter Third Party Licence. Mausritter is copyright Losing Games.
              </p>
              <p>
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
