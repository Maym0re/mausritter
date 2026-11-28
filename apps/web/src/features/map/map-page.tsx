'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import type { HexDto, MapDto, MapObjectDto, MapTokenDto, SettlementDto } from '@mausritter/contracts';
import { MAP_QUOTAS, MARKER_ICONS, TERRAIN_LIST } from '@mausritter/contracts';
import { axialToPixel, hexKey, pixelToAxial, planRoute, type Axial } from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { authClient } from '@/lib/auth-client';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText, Field, Input, PageTitle, Textarea } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';
import type { MapTool } from './hex-canvas';
import { TERRAIN_STYLE, hexLabel } from './terrain';
import { MARKER_STYLE } from './markers';
import { TravelCard } from './travel-card';
import { emitPing, usePings } from './pings';
import { download, exportMapFile, fileSafe, importMapFile } from './map-file';
import { LiveStatus } from '@/features/campaigns/presence';
import { activeLocale, useT } from '@/i18n/client';
import { translator, type Translator } from '@/i18n/core';
import { common } from '@/i18n/messages/common';
import { game } from '@/i18n/messages/game';
import { map as mapMessages } from '@/i18n/messages/map';

type MarkerIcon = (typeof MARKER_ICONS)[number];
type T = Translator<typeof mapMessages>;

// Konva needs the DOM; render it on the client only.
const HexCanvas = dynamic(() => import('./hex-canvas').then((m) => m.HexCanvas), {
  ssr: false,
  loading: () => <div className="h-[60vh] animate-pulse rounded-[var(--radius-card)] bg-paper-sunken" />,
});

/** Every map command returns the caller's projected map; write it straight into the cache. */
function useMapCommand<I>(campaignId: string, fn: (input: I) => Promise<MapDto>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (map) => queryClient.setQueryData(orpc.map.get.queryKey({ input: { campaignId } }), map),
  });
}

export function MapPage({ campaignId }: { campaignId: string }) {
  const t = useT(mapMessages);
  const tc = useT(common);
  const tg = useT(game);
  const campaign = useQuery(orpc.campaign.get.queryOptions({ input: { campaignId } }));
  const map = useQuery(orpc.map.get.queryOptions({ input: { campaignId } }));
  const { live } = useCampaignEvents(campaignId);
  const [tool, setTool] = useState<MapTool>('select');
  const params = useSearchParams();
  // A note's "linked place" opens the map with that hex selected (?hex=q,r).
  const [selected, setSelected] = useState<Axial | null>(() => {
    const [q, r] = (params.get('hex') ?? '').split(',').map(Number);
    return Number.isInteger(q) && Number.isInteger(r) ? { q: q!, r: r! } : null;
  });
  const [view, setView] = useState<'map' | 'list'>('map');

  const add = useMapCommand(campaignId, (input: Axial) => orpc.map.addHex.call({ campaignId, ...input }));
  const [exportPng, setExportPngState] = useState<(() => string | null) | null>(null);
  const setExportPng = useCallback((fn: () => string | null) => setExportPngState(() => fn), []);
  const [fileError, setFileError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const queryClient = useQueryClient();
  const [markerIcon, setMarkerIcon] = useState<MarkerIcon>('pin');
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const marker = useMapCommand(campaignId, (input: { x: number; y: number; icon: MarkerIcon }) =>
    orpc.map.addMarker.call({ campaignId, ...input }),
  );
  const image = useMapCommand(campaignId, async (input: { file: File; x: number; y: number }) =>
    orpc.map.addImage.call({ campaignId, file: await shrinkImage(input.file), x: input.x, y: input.y }),
  );
  const move = useMapCommand(
    campaignId,
    (input: { objectId: string; expectedVersion: number; x: number; y: number }) =>
      orpc.map.updateObject.call({ campaignId, ...input }),
  );
  const reveal = useMapCommand(campaignId, (input: { hexes: Axial[]; revealed: boolean }) =>
    orpc.map.setRevealed.call({ campaignId, ...input }),
  );
  const moveToken = useMoveToken(campaignId);
  const pings = usePings(campaignId);
  const session = authClient.useSession();
  const me = session.data?.user;
  const sendPing = useCallback(
    (x: number, y: number) => {
      const pingId = crypto.randomUUID();
      // Show it at once; the realtime echo carries the same id and is ignored.
      if (me) emitPing({ pingId, campaignId, x, y, userId: me.id, name: me.name });
      orpc.map.ping.call({ campaignId, pingId, x, y }).catch(() => undefined);
    },
    [campaignId, me],
  );

  const settlementNames = useMemo(
    () => new Map((map.data?.settlements ?? []).map((s) => [s.id, s.name])),
    [map.data?.settlements],
  );

  if (map.isPending || campaign.isPending) return <p className="text-ink-muted">{t('loadingMap')}</p>;
  if (map.isError || campaign.isError) {
    return (
      <Card className="text-center">
        <p className="font-heading text-xl">{t('couldNotLoad')}</p>
        <p className="mt-1 text-sm text-ink-muted">{errorMessage(map.error ?? campaign.error)}</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          {tc('backToCampaign')}
        </Link>
      </Card>
    );
  }

  const data = map.data;
  const selectedObject = data.objects.find((o) => o.id === selectedObjectId) ?? null;
  const isGm = data.role === 'gm';
  // GM route preview from the party to the selected hex (TRAVEL-2).
  const planned = isGm && data.party && selected ? planRoute(data.hexes, data.party, selected) : null;
  const plannedRoute = planned && data.party ? [data.party, ...planned.path] : [];
  const hex = selected ? (data.hexes.find((h) => h.q === selected.q && h.r === selected.r) ?? null) : null;
  const commandError =
    add.error ?? reveal.error ?? marker.error ?? image.error ?? move.error ?? moveToken.error;
  const tools = (
    isGm
      ? [
          ['select', 'toolSelect'],
          ['add', 'toolAdd'],
          ['reveal', 'toolReveal'],
          ['marker', 'toolMarker'],
          ['ping', 'toolPing'],
        ]
      : [
          ['select', 'toolSelect'],
          ['ping', 'toolPing'],
        ]
  ) as ReadonlyArray<readonly [MapTool, 'toolSelect' | 'toolAdd' | 'toolReveal' | 'toolMarker' | 'toolPing']>;

  return (
    <div className="space-y-4">
      <PageTitle aside={<LiveStatus campaignId={campaignId} where="map" live={live} />}>
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data.name}
        </Link>{' '}
        · {t('map')}
      </PageTitle>

      {!data.exists || data.hexes.length === 0 ? (
        <EmptyMap campaignId={campaignId} isGm={isGm} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="radiogroup"
              aria-label={t('view')}
              className="flex rounded-[var(--radius-card)] border border-rule"
            >
              {(['map', 'list'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  onClick={() => setView(v)}
                  className={`px-3 py-1.5 text-sm ${view === v ? 'bg-paper-sunken font-semibold text-ink' : 'text-ink-muted'}`}
                >
                  {v === 'map' ? t('map') : t('hexList')}
                </button>
              ))}
            </div>
            {view === 'map' ? (
              <div
                role="radiogroup"
                aria-label={t('tool')}
                className="flex rounded-[var(--radius-card)] border border-rule"
              >
                {tools.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={tool === id}
                    onClick={() => setTool(id)}
                    className={`px-3 py-1.5 text-sm ${tool === id ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink'}`}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
            ) : null}
            <p className={`text-xs text-ink-muted ${view === 'list' ? 'hidden' : ''}`}>
              {tool === 'add' && isGm
                ? t('hintAdd')
                : tool === 'reveal' && isGm
                  ? t('hintReveal')
                  : tool === 'marker' && isGm
                    ? t('hintMarker')
                    : tool === 'ping'
                      ? t('hintPing')
                      : t('hintSelect')}
            </p>
            {isGm && view === 'map' && tool === 'marker' ? (
              <div role="radiogroup" aria-label={t('markerIcon')} className="flex gap-1">
                {MARKER_ICONS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    role="radio"
                    aria-checked={markerIcon === icon}
                    aria-label={tg(`marker.${icon}`)}
                    title={tg(`marker.${icon}`)}
                    onClick={() => setMarkerIcon(icon)}
                    className={`h-8 w-8 rounded-full text-sm text-white ${markerIcon === icon ? 'ring-2 ring-accent ring-offset-2 ring-offset-paper' : ''}`}
                    style={{ background: MARKER_STYLE[icon].colour }}
                  >
                    {MARKER_STYLE[icon].symbol}
                  </button>
                ))}
              </div>
            ) : null}
            {isGm && view === 'map' ? (
              <label className="cursor-pointer rounded-[var(--radius-card)] border border-rule px-3 py-1.5 text-sm text-ink-muted hover:text-ink">
                {image.isPending ? t('uploading') : t('addImage')}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  aria-label={t('addImageAria')}
                  disabled={image.isPending}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    const at = selected ? axialToPixel(selected, 1) : { x: 0, y: 0 };
                    image.mutate({ file, ...at });
                  }}
                />
              </label>
            ) : null}
            {view === 'map' ? (
              <Button
                variant="secondary"
                className="px-3 py-1.5"
                disabled={!exportPng}
                onClick={() => {
                  const url = exportPng?.();
                  if (url) download(`${fileSafe(campaign.data.name)}-map.png`, url);
                }}
              >
                {t('exportPng')}
              </Button>
            ) : null}
            {isGm ? (
              <>
                <Button
                  variant="secondary"
                  className="px-3 py-1.5"
                  onClick={() => {
                    setFileError(null);
                    exportMapFile(campaignId, campaign.data.name).catch((e: unknown) =>
                      setFileError(errorMessage(e)),
                    );
                  }}
                >
                  {t('exportJson')}
                </Button>
                <label className="cursor-pointer rounded-[var(--radius-card)] border border-rule px-3 py-1.5 text-sm text-ink-muted hover:text-ink">
                  {importing ? t('importing') : t('importJson')}
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="sr-only"
                    aria-label={t('importAria')}
                    disabled={importing}
                    onChange={(e) => {
                      const picked = e.target.files?.[0];
                      e.target.value = '';
                      if (!picked) return;
                      if (!confirm(t('replaceConfirm'))) return;
                      setFileError(null);
                      setImporting(true);
                      importMapFile(campaignId, picked, true)
                        .then((m) =>
                          queryClient.setQueryData(orpc.map.get.queryKey({ input: { campaignId } }), m),
                        )
                        .catch((err: unknown) => setFileError(errorMessage(err)))
                        .finally(() => setImporting(false));
                    }}
                  />
                </label>
              </>
            ) : null}
            {isGm ? (
              <span className="ml-auto text-xs text-ink-muted">
                {t('revealedCount', {
                  revealed: data.hexes.filter((h) => h.revealed).length,
                  total: data.hexes.length,
                })}
                {data.seed ? ` · ${t('seed', { seed: data.seed })}` : ''}
              </span>
            ) : null}
          </div>
          <ErrorText>{commandError ? mapError(t, commandError) : null}</ErrorText>
          <ErrorText>{fileError}</ErrorText>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            {view === 'map' ? (
              <HexCanvas
                hexes={data.hexes}
                settlementNames={settlementNames}
                isGm={isGm}
                tool={tool}
                selected={selected}
                onSelect={setSelected}
                onAdd={(h) =>
                  add.mutate(h, {
                    onSuccess: () => setSelected(h),
                  })
                }
                onReveal={(hexes, revealed) => reveal.mutate({ hexes, revealed })}
                party={data.party}
                route={plannedRoute}
                onExportReady={setExportPng}
                objects={data.objects}
                selectedObjectId={selectedObject?.id ?? null}
                onSelectObject={setSelectedObjectId}
                onPlaceMarker={(x, y) =>
                  marker.mutate(
                    { x, y, icon: markerIcon },
                    { onSuccess: (m) => setSelectedObjectId(m.objects.at(-1)?.id ?? null) },
                  )
                }
                onMoveObject={(id, x, y) => {
                  const o = data.objects.find((obj) => obj.id === id);
                  if (o) move.mutate({ objectId: id, expectedVersion: o.version, x, y });
                }}
                tokens={data.tokens}
                tokensDraggable
                onMoveToken={(characterId, position) => moveToken.mutate({ characterId, position })}
                pings={pings}
                onPing={sendPing}
              />
            ) : (
              <HexList
                hexes={data.hexes}
                settlementNames={settlementNames}
                isGm={isGm}
                selected={selected}
                onSelect={setSelected}
              />
            )}
            <aside aria-label={t('hexDetails')}>
              {selectedObject ? (
                <ObjectInspector
                  key={`${selectedObject.id}:${selectedObject.version}`}
                  campaignId={campaignId}
                  obj={selectedObject}
                  isGm={isGm}
                  onClose={() => setSelectedObjectId(null)}
                />
              ) : hex ? (
                <Inspector
                  key={`${hexKey(hex)}:${hex.version}`}
                  campaignId={campaignId}
                  hex={hex}
                  settlement={data.settlements.find((s) => s.id === hex.settlementId) ?? null}
                  isGm={isGm}
                  onDeleted={() => setSelected(null)}
                />
              ) : (
                <Card>
                  <p className="text-sm text-ink-muted">{isGm ? t('selectHintGm') : t('selectHintPlayer')}</p>
                  <Legend />
                </Card>
              )}
              {data.tokens.length && !selectedObject ? (
                <div className="mt-4">
                  <MiceCard
                    map={data}
                    hex={hex}
                    settlementNames={settlementNames}
                    pending={moveToken.isPending}
                    onMove={(characterId, position) => moveToken.mutate({ characterId, position })}
                  />
                </div>
              ) : null}
              {/* Outside the inspector, which remounts when the hex's version changes (travel reveals hexes). */}
              {isGm && hex && !selectedObject ? (
                <div className="mt-4">
                  <TravelCard key={hexKey(hex)} campaignId={campaignId} map={data} hex={hex} />
                </div>
              ) : null}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

/** Moves a mouse token; the map redraws it at once and settles on the server's answer. */
function useMoveToken(campaignId: string) {
  const queryClient = useQueryClient();
  const key = orpc.map.get.queryKey({ input: { campaignId } });
  return useMutation({
    mutationFn: (input: { characterId: string; position: { x: number; y: number } | null }) =>
      orpc.map.moveToken.call({ campaignId, ...input }),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<MapDto>(key, (m) =>
        m
          ? {
              ...m,
              tokens: m.tokens.map((tk) =>
                tk.characterId === input.characterId ? { ...tk, position: input.position } : tk,
              ),
            }
          : m,
      );
    },
    onSuccess: (m) => queryClient.setQueryData(key, m),
    onError: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

/**
 * Where each mouse is, and buttons to move them: the keyboard (and screen reader) way to do what dragging a
 * token does on the canvas.
 */
function MiceCard({
  map,
  hex,
  settlementNames,
  pending,
  onMove,
}: {
  map: MapDto;
  hex: HexDto | null;
  settlementNames: Map<string, string>;
  pending: boolean;
  onMove: (characterId: string, position: { x: number; y: number } | null) => void;
}) {
  const t = useT(mapMessages);
  const hexOf = (tk: MapTokenDto): Axial | null =>
    tk.position ? pixelToAxial(tk.position.x, tk.position.y, 1) : map.party;
  const placeName = (tk: MapTokenDto) => {
    if (!tk.position) return t('withParty');
    const at = hexOf(tk)!;
    const h = map.hexes.find((x) => x.q === at.q && x.r === at.r);
    const name = h
      ? hexLabel(h, h.settlementId ? (settlementNames.get(h.settlementId) ?? null) : null)
      : null;
    return t('onHex', { hex: name ?? `${at.q}, ${at.r}` });
  };

  if (!hex) {
    return (
      <Card>
        <h2 className="font-heading text-lg">{t('mice')}</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {map.tokens.map((tk) => (
            <li key={tk.characterId}>
              <span className="font-medium">{tk.name}</span>{' '}
              <span className="text-ink-muted">{placeName(tk)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink-muted">{t('miceHint')}</p>
      </Card>
    );
  }

  const here = (tk: MapTokenDto) => {
    const at = hexOf(tk);
    return at !== null && at.q === hex.q && at.r === hex.r;
  };
  const centre = axialToPixel(hex, 1);
  const spot = (i: number) => {
    const angle = (i * Math.PI) / 3;
    return { x: centre.x + Math.cos(angle) * 0.3, y: centre.y + Math.sin(angle) * 0.3 };
  };
  const present = map.tokens.filter(here);
  const movable = map.tokens.filter((tk) => tk.canMove);
  if (!present.length && !movable.length) return null;
  return (
    <Card>
      <h2 className="font-heading text-lg">{t('miceHere')}</h2>
      {present.length ? (
        <p className="mt-1 text-sm">{present.map((tk) => tk.name).join(', ')}</p>
      ) : (
        <p className="mt-1 text-sm text-ink-muted">—</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {movable.map((tk) =>
          here(tk) ? (
            tk.position ? (
              <Button
                key={tk.characterId}
                variant="secondary"
                className="px-3 py-1.5"
                disabled={pending}
                aria-label={t('rejoinNamed', { name: tk.name })}
                onClick={() => onMove(tk.characterId, null)}
              >
                {movable.length > 1 ? t('rejoinNamed', { name: tk.name }) : t('rejoin')}
              </Button>
            ) : null
          ) : (
            <Button
              key={tk.characterId}
              variant="secondary"
              className="px-3 py-1.5"
              disabled={pending}
              onClick={() =>
                map.party && map.party.q === hex.q && map.party.r === hex.r
                  ? onMove(tk.characterId, null)
                  : onMove(tk.characterId, spot(map.tokens.indexOf(tk)))
              }
            >
              {t('moveHere', { name: tk.name })}
            </Button>
          ),
        )}
      </div>
    </Card>
  );
}

function Legend() {
  const tg = useT(game);
  return (
    <ul className="mt-4 grid grid-cols-2 gap-2 text-xs">
      {TERRAIN_LIST.map((id) => (
        <li key={id} className="flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-sm border border-rule"
            style={{ background: TERRAIN_STYLE[id].colour }}
            aria-hidden
          />
          {tg(`terrain.${id}`)}
        </li>
      ))}
    </ul>
  );
}

function EmptyMap({ campaignId, isGm }: { campaignId: string; isGm: boolean }) {
  const t = useT(mapMessages);
  const [seed, setSeed] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const generate = useMapCommand(campaignId, (s: string) =>
    orpc.map.generate.call({ campaignId, ...(s.trim() ? { seed: s.trim() } : {}) }),
  );
  const start = useMapCommand(campaignId, () =>
    orpc.map.addHex.call({ campaignId, q: 0, r: 0, generate: false }),
  );
  if (!isGm) {
    return (
      <Card className="text-center">
        <p className="font-heading text-xl">{t('blankTitle')}</p>
        <p className="mt-1 text-sm text-ink-muted">{t('blankHint')}</p>
      </Card>
    );
  }
  return (
    <Card className="max-w-xl space-y-4">
      <div>
        <h2 className="font-heading text-2xl">{t('drawTitle')}</h2>
        <p className="mt-1 text-sm text-ink-muted">{t('drawIntro')}</p>
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          generate.mutate(seed);
        }}
      >
        <div className="min-w-40 flex-1">
          <Field label={t('seedLabel')} htmlFor="map-seed">
            <Input
              id="map-seed"
              value={seed}
              maxLength={40}
              onChange={(e) => setSeed(e.target.value)}
              placeholder={t('seedPlaceholder')}
            />
          </Field>
        </div>
        <Button type="submit" busy={generate.isPending}>
          {t('generate')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          busy={start.isPending}
          onClick={() => start.mutate(undefined)}
        >
          {t('startBlank')}
        </Button>
      </form>
      <label className="inline-block cursor-pointer text-sm text-accent underline">
        {t('importFile')}
        <input
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label={t('importAria')}
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = '';
            if (!picked) return;
            setImportError(null);
            importMapFile(campaignId, picked, false)
              .then((m) => queryClient.setQueryData(orpc.map.get.queryKey({ input: { campaignId } }), m))
              .catch((err: unknown) => setImportError(errorMessage(err)));
          }}
        />
      </label>
      <ErrorText>{importError}</ErrorText>
      <ErrorText>
        {generate.error ? errorMessage(generate.error) : start.error ? errorMessage(start.error) : null}
      </ErrorText>
    </Card>
  );
}

function HexList({
  hexes,
  settlementNames,
  isGm,
  selected,
  onSelect,
}: {
  hexes: HexDto[];
  settlementNames: Map<string, string>;
  isGm: boolean;
  selected: Axial | null;
  onSelect: (h: Axial) => void;
}) {
  const t = useT(mapMessages);
  const tg = useT(game);
  const sorted = [...hexes].sort((a, b) => a.q - b.q || a.r - b.r);
  return (
    <Card className="self-start overflow-x-auto p-0">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-rule text-xs uppercase tracking-wide text-ink-muted">
          <tr>
            <th className="px-3 py-2">{t('colHex')}</th>
            <th className="px-3 py-2">{t('terrain')}</th>
            <th className="px-3 py-2">{tg('landmark')}</th>
            {isGm ? <th className="px-3 py-2">{t('playersSee')}</th> : null}
          </tr>
        </thead>
        <tbody>
          {sorted.map((h) => {
            const label = hexLabel(h, h.settlementId ? (settlementNames.get(h.settlementId) ?? null) : null);
            const active = selected?.q === h.q && selected.r === h.r;
            return (
              <tr
                key={hexKey(h)}
                className={`border-b border-rule last:border-0 ${active ? 'bg-paper-sunken' : ''}`}
              >
                <td className="px-3 py-2">
                  <button
                    type="button"
                    className="text-left text-accent underline"
                    onClick={() => onSelect(h)}
                  >
                    {label ?? t('hexAt', { q: h.q, r: h.r })}
                  </button>
                </td>
                <td className="px-3 py-2">{tg(`terrain.${h.terrain}`)}</td>
                <td className="px-3 py-2 text-ink-muted">{h.landmark ?? '—'}</td>
                {isGm ? (
                  <td className="px-3 py-2">
                    {h.revealed ? <Badge tone="ok">{t('revealed')}</Badge> : <Badge>{t('hidden')}</Badge>}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

type HexForm = {
  terrain: HexDto['terrain'];
  name: string;
  landmark: string;
  detail: string;
  gmNotes: string;
  difficult: boolean;
};

function Inspector({
  campaignId,
  hex,
  settlement,
  isGm,
  onDeleted,
}: {
  campaignId: string;
  hex: HexDto;
  settlement: SettlementDto | null;
  isGm: boolean;
  onDeleted: () => void;
}) {
  const t = useT(mapMessages);
  const tg = useT(game);
  const queryClient = useQueryClient();
  const ref = { campaignId, q: hex.q, r: hex.r };
  const initial: HexForm = {
    terrain: hex.terrain,
    name: hex.name ?? '',
    landmark: hex.landmark ?? '',
    detail: hex.detail ?? '',
    gmNotes: hex.gmNotes ?? '',
    difficult: hex.difficult,
  };
  const [form, setForm] = useState(initial);
  const [notes, setNotes] = useState(hex.playerNotes);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = useMapCommand(campaignId, () => {
    const patch: Partial<HexForm> = {};
    for (const k of Object.keys(form) as Array<keyof HexForm>)
      if (form[k] !== initial[k]) Object.assign(patch, { [k]: form[k] });
    return orpc.map.updateHex.call({ ...ref, expectedVersion: hex.version, ...patch });
  });
  const reroll = useMapCommand(campaignId, (field: 'terrain' | 'landmark' | 'detail' | 'all') =>
    orpc.map.rerollHex.call({ ...ref, field }),
  );
  const toggle = useMapCommand(campaignId, () =>
    orpc.map.setRevealed.call({ campaignId, hexes: [{ q: hex.q, r: hex.r }], revealed: !hex.revealed }),
  );
  const remove = useMapCommand(campaignId, () => orpc.map.deleteHex.call(ref));
  const playerNotes = useMapCommand(campaignId, () => orpc.map.playerNotes.call({ ...ref, notes }));

  const dirty = (Object.keys(form) as Array<keyof HexForm>).some((k) => form[k] !== initial[k]);
  const error = save.error ?? reroll.error ?? toggle.error ?? remove.error ?? playerNotes.error;
  const conflict =
    save.error instanceof Error && 'code' in save.error && save.error.code === 'VERSION_CONFLICT';
  const terrainName = tg(`terrain.${hex.terrain}`);
  const title = hexLabel(hex, settlement?.name ?? null) ?? t('terrainHex', { terrain: terrainName });

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-heading text-2xl leading-tight">{title}</h2>
            <p className="text-xs text-ink-muted">
              {t('hexSubtitle', { terrain: terrainName, q: hex.q, r: hex.r })}
            </p>
          </div>
          {isGm ? (
            hex.revealed ? (
              <Badge tone="ok">{t('revealed')}</Badge>
            ) : (
              <Badge>{t('hidden')}</Badge>
            )
          ) : null}
        </div>

        {isGm ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(undefined);
            }}
          >
            <Field label={t('name')} htmlFor="hex-name">
              <Input
                id="hex-name"
                value={form.name}
                maxLength={60}
                placeholder={t('none')}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label={t('terrain')} htmlFor="hex-terrain">
              <select
                id="hex-terrain"
                value={form.terrain}
                onChange={(e) => setForm({ ...form, terrain: e.target.value as HexDto['terrain'] })}
                className="w-full rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-2 text-sm text-ink"
              >
                {TERRAIN_LIST.map((id) => (
                  <option key={id} value={id}>
                    {tg(`terrain.${id}`)}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.difficult}
                onChange={(e) => setForm({ ...form, difficult: e.target.checked })}
              />
              {t('difficult')}
            </label>
            <Field label={tg('landmark')} htmlFor="hex-landmark">
              <Input
                id="hex-landmark"
                value={form.landmark}
                maxLength={120}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
              />
            </Field>
            <Field label={t('detail')} htmlFor="hex-detail">
              <Textarea
                id="hex-detail"
                value={form.detail}
                maxLength={200}
                onChange={(e) => setForm({ ...form, detail: e.target.value })}
              />
            </Field>
            <Field label={t('gmNotesPrivate')} htmlFor="hex-gm-notes">
              <Textarea
                id="hex-gm-notes"
                value={form.gmNotes}
                maxLength={5000}
                onChange={(e) => setForm({ ...form, gmNotes: e.target.value })}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={!dirty} busy={save.isPending}>
                {t('saveHex')}
              </Button>
              {dirty ? (
                <Button type="button" variant="ghost" onClick={() => setForm(initial)}>
                  {t('discard')}
                </Button>
              ) : null}
            </div>
          </form>
        ) : (
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {tg('landmark')}
              </dt>
              <dd>{hex.landmark ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t('detail')}</dt>
              <dd>{hex.detail ?? '—'}</dd>
            </div>
          </dl>
        )}

        {conflict ? (
          <p role="alert" className="text-sm text-warn">
            {t('hexConflict')}{' '}
            <button
              type="button"
              className="underline"
              onClick={() =>
                void queryClient.invalidateQueries({ queryKey: orpc.map.get.key({ input: { campaignId } }) })
              }
            >
              {t('loadTheirVersion')}
            </button>
          </p>
        ) : (
          <ErrorText>{error ? errorMessage(error) : null}</ErrorText>
        )}

        {isGm ? (
          <div className="space-y-2 border-t border-rule pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t('rerollTitle')}</p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['terrain', t('rerollTerrain')],
                  ['landmark', tg('landmark')],
                  ['detail', t('detail')],
                  ['all', t('rerollAll')],
                ] as const
              ).map(([field, label]) => (
                <Button
                  key={field}
                  variant="secondary"
                  className="px-3 py-1 text-xs"
                  disabled={reroll.isPending}
                  onClick={() => reroll.mutate(field)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="secondary" busy={toggle.isPending} onClick={() => toggle.mutate(undefined)}>
                {hex.revealed ? t('hideFromPlayers') : t('revealToPlayers')}
              </Button>
              <Button
                variant="danger"
                busy={remove.isPending}
                onClick={() => {
                  if (!confirmDelete) return setConfirmDelete(true);
                  remove.mutate(undefined, { onSuccess: onDeleted });
                }}
              >
                {confirmDelete ? t('clickAgainToDelete') : t('deleteHex')}
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <SettlementCard
        key={
          settlement
            ? `${settlement.id}:${settlement.name}:${settlement.notes}:${settlement.gmNotes ?? ''}`
            : 'none'
        }
        campaignId={campaignId}
        hex={hex}
        settlement={settlement}
        isGm={isGm}
      />

      <HexNotes campaignId={campaignId} hex={hex} />
      {isGm ? <HexSites campaignId={campaignId} hex={hex} /> : null}

      <Card className="space-y-2">
        <Field
          label={t('partyNotes')}
          htmlFor="hex-player-notes"
          hint={isGm ? t('partyNotesHintGm') : t('partyNotesHintPlayer')}
        >
          <Textarea
            id="hex-player-notes"
            value={notes}
            maxLength={2000}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
        <Button
          variant="secondary"
          disabled={notes === hex.playerNotes}
          busy={playerNotes.isPending}
          onClick={() => playerNotes.mutate(undefined)}
        >
          {t('saveNotes')}
        </Button>
      </Card>
    </div>
  );
}

function SettlementCard({
  campaignId,
  hex,
  settlement,
  isGm,
}: {
  campaignId: string;
  hex: HexDto;
  settlement: SettlementDto | null;
  isGm: boolean;
}) {
  const t = useT(mapMessages);
  const tc = useT(common);
  const ref = { campaignId, q: hex.q, r: hex.r };
  const generate = useMapCommand(campaignId, () => orpc.map.generateSettlement.call(ref));
  const remove = useMapCommand(campaignId, () => orpc.map.removeSettlement.call(ref));
  const [name, setName] = useState(settlement?.name ?? '');
  const [notes, setNotes] = useState(settlement?.notes ?? '');
  const [gmNotes, setGmNotes] = useState(settlement?.gmNotes ?? '');
  const update = useMapCommand(campaignId, () =>
    orpc.map.updateSettlement.call({
      campaignId,
      settlementId: settlement!.id,
      name: name.trim() || settlement!.name,
      notes,
      gmNotes,
    }),
  );
  const error = generate.error ?? remove.error ?? update.error;

  if (!settlement) {
    if (!isGm) return null;
    return (
      <Card className="space-y-2">
        <p className="text-sm text-ink-muted">{t('noSettlement')}</p>
        <Button variant="secondary" busy={generate.isPending} onClick={() => generate.mutate(undefined)}>
          {t('rollSettlement')}
        </Button>
        <ErrorText>{error ? errorMessage(error) : null}</ErrorText>
      </Card>
    );
  }

  const dirty =
    name !== settlement.name ||
    notes !== settlement.notes ||
    (isGm && gmNotes !== (settlement.gmNotes ?? ''));
  return (
    <Card className="space-y-3">
      <div>
        <h3 className="font-heading text-xl leading-tight">{settlement.name}</h3>
        <p className="text-xs text-ink-muted">
          {settlement.sizeLabel} · {settlement.governance}
        </p>
      </div>
      <dl className="grid gap-2 text-sm">
        <Row label={t('inhabitants')} value={settlement.inhabitants} />
        <Row
          label={settlement.features.length > 1 ? t('notableFeatures') : t('notableFeature')}
          value={settlement.features.join('; ')}
        />
        <Row
          label={settlement.industries.length > 1 ? t('industries') : t('industry')}
          value={settlement.industries.join('; ')}
        />
        <Row label={t('event')} value={settlement.event} />
        {settlement.tavern ? (
          <Row
            label={t('tavern')}
            value={t('tavernValue', {
              name: settlement.tavern.name,
              specialty: settlement.tavern.specialty.toLowerCase(),
            })}
          />
        ) : null}
      </dl>
      {isGm ? (
        <form
          className="space-y-3 border-t border-rule pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            update.mutate(undefined);
          }}
        >
          <Field label={t('settlementName')} htmlFor="settlement-name">
            <Input
              id="settlement-name"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label={t('settlementNotes')} htmlFor="settlement-notes">
            <Textarea
              id="settlement-notes"
              value={notes}
              maxLength={2000}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
          <Field label={t('gmNotes')} htmlFor="settlement-gm-notes">
            <Textarea
              id="settlement-gm-notes"
              value={gmNotes}
              maxLength={5000}
              onChange={(e) => setGmNotes(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!dirty} busy={update.isPending}>
              {t('saveSettlement')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              busy={generate.isPending}
              onClick={() => generate.mutate(undefined)}
            >
              {t('reroll')}
            </Button>
            <Button
              type="button"
              variant="danger"
              busy={remove.isPending}
              onClick={() => remove.mutate(undefined)}
            >
              {tc('remove')}
            </Button>
          </div>
        </form>
      ) : settlement.notes ? (
        <p className="whitespace-pre-line border-t border-rule pt-3 text-sm">{settlement.notes}</p>
      ) : null}
      <ErrorText>{error ? errorMessage(error) : null}</ErrorText>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function HexNotes({ campaignId, hex }: { campaignId: string; hex: HexDto }) {
  const t = useT(mapMessages);
  const notes = useQuery(
    orpc.notes.list.queryOptions({ input: { campaignId, hex: { q: hex.q, r: hex.r } } }),
  );
  return (
    <Card className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-heading text-lg">{t('notesHere')}</h3>
        <Link
          href={`/c/${campaignId}/notes?new=1&hex=${hex.q},${hex.r}`}
          className="text-xs text-accent underline"
        >
          {t('addNoteHere')}
        </Link>
      </div>
      {notes.data?.length ? (
        <ul className="space-y-1 text-sm">
          {notes.data.map((n) => (
            <li key={n.id}>
              <Link href={`/c/${campaignId}/notes`} className="font-medium hover:text-accent">
                {n.title}
              </Link>
              {n.body ? (
                <span className="text-ink-muted">
                  {' '}
                  — {n.body.slice(0, 80)}
                  {n.body.length > 80 ? '…' : ''}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-ink-muted">{t('noNotes')}</p>
      )}
    </Card>
  );
}

/**
 * Downscale to at most 2048 px on the long side and re-encode as WebP before upload (ADR 0012). The server
 * still checks the bytes and the size.
 */
async function shrinkImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    if (blob && blob.size <= MAP_QUOTAS.imageBytes)
      return new File([blob], 'map-image.webp', { type: 'image/webp' });
  }
  throw new Error(translator(mapMessages, activeLocale())('imageTooLarge'));
}

function ObjectInspector({
  campaignId,
  obj,
  isGm,
  onClose,
}: {
  campaignId: string;
  obj: MapObjectDto;
  isGm: boolean;
  onClose: () => void;
}) {
  const t = useT(mapMessages);
  const tc = useT(common);
  const tg = useT(game);
  const [label, setLabel] = useState(obj.label ?? '');
  const [icon, setIcon] = useState<MarkerIcon>(obj.icon ?? 'pin');
  const [width, setWidth] = useState(obj.image?.width ?? 3);
  const save = useMapCommand(
    campaignId,
    (patch: Partial<{ label: string | null; icon: MarkerIcon; visibility: 'all' | 'gm'; width: number }>) =>
      orpc.map.updateObject.call({ campaignId, objectId: obj.id, expectedVersion: obj.version, ...patch }),
  );
  const remove = useMapCommand(campaignId, () =>
    orpc.map.deleteObject.call({ campaignId, objectId: obj.id }),
  );
  const title =
    obj.kind === 'image' ? t('image') : t('markerTitle', { icon: tg(`marker.${obj.icon ?? 'pin'}`) });

  if (!isGm) {
    return (
      <Card>
        <h2 className="font-heading text-xl">{obj.label ?? title}</h2>
        {obj.label ? <p className="text-xs text-ink-muted">{title}</p> : null}
        <Button variant="ghost" className="mt-2 px-2 py-1 text-xs" onClick={onClose}>
          {t('close')}
        </Button>
      </Card>
    );
  }
  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-heading text-xl">{title}</h2>
        {obj.visibility === 'all' ? <Badge tone="ok">{t('shown')}</Badge> : <Badge>{t('gmOnly')}</Badge>}
      </div>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ label: label.trim() || null, ...(obj.kind === 'marker' ? { icon } : { width }) });
        }}
      >
        <Field label={t('label')} htmlFor="object-label">
          <Input
            id="object-label"
            value={label}
            maxLength={40}
            placeholder={t('none')}
            onChange={(e) => setLabel(e.target.value)}
          />
        </Field>
        {obj.kind === 'marker' ? (
          <Field label={t('icon')} htmlFor="object-icon">
            <select
              id="object-icon"
              value={icon}
              onChange={(e) => setIcon(e.target.value as MarkerIcon)}
              className="w-full rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-2 text-sm text-ink"
            >
              {MARKER_ICONS.map((i) => (
                <option key={i} value={i}>
                  {MARKER_STYLE[i].symbol} {tg(`marker.${i}`)}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label={t('width', { width })} htmlFor="object-width">
            <input
              id="object-width"
              type="range"
              min={0.5}
              max={20}
              step={0.5}
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
              className="w-full"
            />
          </Field>
        )}
        <Button type="submit" busy={save.isPending}>
          {tc('save')}
        </Button>
      </form>
      <div className="flex flex-wrap gap-2 border-t border-rule pt-3">
        <Button
          variant="secondary"
          busy={save.isPending}
          onClick={() => save.mutate({ visibility: obj.visibility === 'all' ? 'gm' : 'all' })}
        >
          {obj.visibility === 'all' ? t('hideFromPlayers') : t('showToPlayers')}
        </Button>
        <Button
          variant="danger"
          busy={remove.isPending}
          onClick={() => remove.mutate(undefined, { onSuccess: onClose })}
        >
          {tc('delete')}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {t('close')}
        </Button>
      </div>
      <p className="text-xs text-ink-muted">
        {obj.kind === 'image' ? t('objectHintImage') : t('objectHintMarker')}
      </p>
      <ErrorText>
        {save.error ? errorMessage(save.error) : remove.error ? errorMessage(remove.error) : null}
      </ErrorText>
    </Card>
  );
}

/** Friendlier text for map rule errors (quotas and images, ADR 0012). */
function mapError(t: T, error: unknown): string {
  if (error instanceof ORPCError && error.code === 'MAP_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'QUOTA_EXCEEDED')
      return t('quotaExceeded', {
        markers: MAP_QUOTAS.markersPerMap,
        images: MAP_QUOTAS.imagesPerCampaign,
        mb: MAP_QUOTAS.campaignImageBytes / 1024 / 1024,
      });
    if (rule === 'BAD_IMAGE') return t('badImage');
    if (rule === 'OFF_MAP') return t('offMap');
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT') return t('versionConflict');
  return errorMessage(error);
}

function HexSites({ campaignId, hex }: { campaignId: string; hex: HexDto }) {
  const t = useT(mapMessages);
  const sites = useQuery(
    orpc.sites.list.queryOptions({ input: { campaignId, hex: { q: hex.q, r: hex.r } } }),
  );
  return (
    <Card className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-heading text-lg">{t('sitesHere')}</h3>
        <Link href={`/c/${campaignId}/sites?hex=${hex.q},${hex.r}`} className="text-xs text-accent underline">
          {t('newSiteHere')}
        </Link>
      </div>
      {sites.data?.length ? (
        <ul className="space-y-1 text-sm">
          {sites.data.map((s) => (
            <li key={s.id}>
              <Link href={`/c/${campaignId}/sites/${s.id}`} className="font-medium hover:text-accent">
                {s.name}
              </Link>
              <span className="text-ink-muted"> — {s.construction}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-ink-muted">{t('noSites')}</p>
      )}
    </Card>
  );
}
