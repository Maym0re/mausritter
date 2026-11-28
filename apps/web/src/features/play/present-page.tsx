'use client';

import { CardView } from '@/features/cards/card-view';
import { useShownCard } from '@/features/cards/use-cards';
import { LocationMap } from '@/features/sites/location-map';
import { places } from '@/i18n/messages/places';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { hexKey, pixelToAxial } from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { useT } from '@/i18n/client';
import { play } from '@/i18n/messages/play';
import { game } from '@/i18n/messages/game';
import { HexCanvas } from '@/features/map/hex-canvas';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';
import { usePings } from '@/features/map/pings';

const noop = () => undefined;

/**
 * Shared-screen mode (docs/design/tabletop.md): what the players may see, large, for a TV or projector at the
 * table. The map is drawn exactly as a player sees it (revealed hexes, objects shown to all on revealed hexes,
 * the party only on a revealed hex), even when a GM opens the page; GM-only log entries are left out.
 */
export function PresentPage({ campaignId }: { campaignId: string }) {
  const t = useT(play);
  const tg = useT(game);
  const ref = { input: { campaignId } };
  const campaign = useQuery(orpc.campaign.get.queryOptions(ref));
  const mapQ = useQuery(orpc.map.get.queryOptions(ref));
  const state = useQuery(orpc.play.state.queryOptions(ref));
  const party = useQuery(orpc.character.list.queryOptions({ input: { campaignId } }));
  const log = useQuery(orpc.play.log.queryOptions({ input: { campaignId, limit: 20 } }));
  useCampaignEvents(campaignId);
  const [fullscreen, setFullscreen] = useState(false);
  const allPings = usePings(campaignId);
  const shown = useShownCard(campaignId);
  const tp = useT(places);
  const locations = useQuery(orpc.sites.locations.queryOptions(ref));
  // Only maps players may open; a GM's unshared maps never reach the shared screen.
  const sharedPlaces = (locations.data ?? []).filter((l) => l.shared);
  const [placeId, setPlaceId] = useState<string | null>(null);
  const place = sharedPlaces.find((l) => l.siteId === placeId) ?? null;

  const view = useMemo(() => {
    const m = mapQ.data;
    if (!m) return null;
    const hexes = m.hexes.filter((h) => h.revealed);
    const revealed = new Set(hexes.map(hexKey));
    const objects = m.objects.filter(
      (o) => o.visibility === 'all' && revealed.has(hexKey(pixelToAxial(o.x, o.y, 1))),
    );
    const partyHex = m.party && revealed.has(hexKey(m.party)) ? m.party : null;
    const names = new Map(m.settlements.map((s) => [s.id, s.name] as const));
    // Mice as players see them: with a visible party, or on a revealed hex. Nobody drags them here.
    const tokens = m.tokens
      .filter((tk) =>
        tk.position ? revealed.has(hexKey(pixelToAxial(tk.position.x, tk.position.y, 1))) : partyHex !== null,
      )
      .map((tk) => ({ ...tk, canMove: false }));
    return { hexes, objects, partyHex, names, revealed, tokens };
  }, [mapQ.data]);
  // A GM's own pings off the revealed map reach a GM's screen; the shared screen leaves them out.
  const pings = view ? allPings.filter((p) => view.revealed.has(hexKey(pixelToAxial(p.x, p.y, 1)))) : [];

  const mice = (party.data ?? []).filter((c) => c.kind === 'mouse');
  const entries = (log.data ?? []).filter((e) => !e.hidden).slice(0, 6);
  const clock = state.data?.clock;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl leading-tight">
          {campaign.data?.name ?? '…'} <span className="text-ink-muted">· {t('presentTitle')}</span>
        </h1>
        <div className="flex items-center gap-3 text-sm">
          <button
            type="button"
            className="underline underline-offset-2 hover:text-accent"
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen().then(() => setFullscreen(false));
              else void document.documentElement.requestFullscreen().then(() => setFullscreen(true));
            }}
          >
            {fullscreen ? t('exitFullscreen') : t('fullscreen')}
          </button>
          <Link href={`/c/${campaignId}/table`} className="text-ink-muted hover:text-ink">
            {t('backToTable')}
          </Link>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">{t('presentHint')}</p>
        {sharedPlaces.length ? (
          <label className="flex items-center gap-2 text-sm">
            {tp('view')}
            <select
              className="rounded-[var(--radius-card)] border border-rule bg-paper-raised px-2 py-1"
              value={place?.siteId ?? ''}
              onChange={(e) => setPlaceId(e.target.value || null)}
            >
              <option value="">{tp('hexMap')}</option>
              {sharedPlaces.map((l) => (
                <option key={l.siteId} value={l.siteId}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="relative h-[70svh] min-h-80 overflow-hidden border border-rule-strong/70">
          {shown.data ? (
            <div
              key={shown.data.id}
              className="absolute left-3 top-3 z-10 max-h-[calc(100%-1.5rem)] w-[min(34rem,calc(100%-1.5rem))] overflow-y-auto border border-rule-strong/80 bg-paper-raised p-6 motion-safe:animate-[card-in_300ms_ease-out]"
            >
              <CardView card={shown.data} large />
            </div>
          ) : null}
          {place ? (
            <div className="flex h-full items-center justify-center overflow-auto bg-paper-sunken">
              <div className="w-full max-w-[calc(70svh*1.4)]">
                <LocationMap campaignId={campaignId} siteId={place.siteId} audience="players" />
              </div>
            </div>
          ) : view ? (
            <HexCanvas
              hexes={view.hexes}
              settlementNames={view.names}
              isGm={false}
              tool="select"
              selected={null}
              onSelect={noop}
              onAdd={noop}
              onReveal={noop}
              objects={view.objects}
              selectedObjectId={null}
              onSelectObject={noop}
              onPlaceMarker={noop}
              onMoveObject={noop}
              party={view.partyHex}
              route={[]}
              tokens={view.tokens}
              pings={pings}
            />
          ) : null}
        </div>
        <aside className="space-y-5">
          {clock ? (
            <section>
              <div className="font-heading text-sm font-bold tracking-wide text-ink-muted">
                {tg('day', { day: clock.day })}
              </div>
              <div className="font-display text-3xl">
                {tg('watchName', { name: tg(`watch.${clock.watchName}`) })}
              </div>
              {state.data?.weather ? <p className="mt-1 text-lg">{state.data.weather.text}</p> : null}
            </section>
          ) : null}
          <section aria-label={tg('party')}>
            <div className="mb-1 font-heading text-sm font-bold tracking-wide text-ink-muted">
              {tg('party')}
            </div>
            <ul className="divide-y divide-rule border-y border-rule">
              {mice.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-2">
                  {m.portraitUrl ? (
                    // Private, auth-checked asset route: a plain img (next/image can't optimise it).
                    <img
                      src={m.portraitUrl}
                      alt=""
                      className="h-12 w-10 shrink-0 border border-rule object-cover"
                    />
                  ) : (
                    <span aria-hidden className="h-12 w-10 shrink-0 border border-rule bg-paper-sunken" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-medium">{m.name}</span>
                    <span className="text-sm text-ink-muted">
                      {tg('hp')} {m.hp.current}/{m.hp.max} · {tg('str')} {m.attributes.str.current}
                      {m.conditions.length
                        ? ` · ${m.conditions.map((c) => (c.key === 'custom' ? (c.label ?? tg('condition.custom')) : tg(`condition.${c.key}`))).join(', ')}`
                        : ''}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section aria-label={t('recent')}>
            <div className="mb-1 font-heading text-sm font-bold tracking-wide text-ink-muted">
              {t('recent')}
            </div>
            <ol className="space-y-2">
              {entries.map((e) => (
                <li key={e.id}>
                  <span className="block text-base font-medium">
                    {e.title}
                    {e.result !== null ? <span className="ml-2 tabular-nums">{e.result}</span> : null}
                  </span>
                  {e.detail ? <span className="block text-sm text-ink-muted">{e.detail}</span> : null}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
