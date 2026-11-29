'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { orpc } from '@/lib/orpc';
import { useT } from '@/i18n/client';
import { play } from '@/i18n/messages/play';

type Key =
  | 'navOverview'
  | 'table'
  | 'navMap'
  | 'navPlaces'
  | 'navNotes'
  | 'navSessions'
  | 'navSites'
  | 'navTables'
  | 'navFactions'
  | 'navGenerators'
  | 'presentLink';

/** Every tool page, in the order a session uses them. `gm` links are hidden from players (the pages refuse them anyway). */
const LINKS: { path: string; label: Key; gm?: true }[] = [
  { path: '', label: 'navOverview' },
  { path: '/table', label: 'table', gm: true },
  { path: '/map', label: 'navMap' },
  { path: '/places', label: 'navPlaces' },
  { path: '/notes', label: 'navNotes' },
  { path: '/sessions', label: 'navSessions' },
  { path: '/sites', label: 'navSites', gm: true },
  { path: '/tables', label: 'navTables', gm: true },
  { path: '/factions', label: 'navFactions', gm: true },
  { path: '/generators', label: 'navGenerators', gm: true },
  { path: '/present', label: 'presentLink', gm: true },
];

/**
 * The campaign's navigation, on every campaign page (PT-015): one click from any tool to any other, instead of going
 * back to the campaign page each time. Hidden on the shared screen, which is shown to the table, and for non-members.
 */
export function CampaignNav({ campaignId }: { campaignId: string }) {
  const t = useT(play);
  const pathname = usePathname();
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const base = `/c/${campaignId}`;
  if (!campaign.data || pathname.startsWith(`${base}/present`)) return null;
  const isGm = campaign.data.role === 'gm';
  // A site's prep page counts as Sites and a place's map as Places.
  const active = (path: string) =>
    path === '' ? pathname === base : pathname === base + path || pathname.startsWith(`${base + path}/`);

  return (
    <nav
      aria-label={t('navLabel')}
      className="-mt-4 mb-6 overflow-x-auto border-b border-rule [scrollbar-width:none]"
    >
      <ul className="flex min-w-max gap-1 text-sm">
        {LINKS.filter((l) => isGm || !l.gm).map((l) => {
          const current = active(l.path);
          return (
            <li key={l.path}>
              <Link
                href={base + l.path}
                aria-current={current ? 'page' : undefined}
                className={`inline-block border-b-2 px-2.5 py-2 whitespace-nowrap ${
                  current
                    ? 'border-accent font-medium text-ink'
                    : 'border-transparent text-ink-muted hover:text-accent'
                }`}
              >
                {t(l.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
