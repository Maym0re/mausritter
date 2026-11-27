'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import type { HexDto, MapDto, MapObjectDto, SettlementDto } from '@mausritter/contracts';
import { MAP_QUOTAS, MARKER_ICONS, TERRAIN_LIST } from '@mausritter/contracts';
import { axialToPixel, hexKey, planRoute, type Axial } from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText, Field, Input, PageTitle, Textarea } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';
import type { MapTool } from './hex-canvas';
import { TERRAIN_STYLE, hexLabel } from './terrain';
import { MARKER_STYLE } from './markers';
import { TravelCard } from './travel-card';
import { download, exportMapFile, fileSafe, importMapFile } from './map-file';

type MarkerIcon = (typeof MARKER_ICONS)[number];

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

  const settlementNames = useMemo(
    () => new Map((map.data?.settlements ?? []).map((s) => [s.id, s.name])),
    [map.data?.settlements],
  );

  if (map.isPending || campaign.isPending) return <p className="text-ink-muted">Unrolling the map…</p>;
  if (map.isError || campaign.isError) {
    return (
      <Card className="text-center">
        <p className="font-display text-xl">Could not load the map</p>
        <p className="mt-1 text-sm text-ink-muted">{errorMessage(map.error ?? campaign.error)}</p>
        <Link className="mt-3 inline-block text-accent underline" href={`/c/${campaignId}`}>
          Back to the campaign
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
  const commandError = add.error ?? reveal.error ?? marker.error ?? image.error ?? move.error;

  return (
    <div className="space-y-4">
      <PageTitle
        aside={
          <span className="flex items-center gap-2 text-xs text-ink-muted">
            <span className={`h-2 w-2 rounded-full ${live ? 'bg-moss' : 'bg-warn'}`} aria-hidden />
            {live ? 'Live' : 'Reconnecting…'}
          </span>
        }
      >
        <Link href={`/c/${campaignId}`} className="hover:text-accent">
          {campaign.data.name}
        </Link>{' '}
        · Map
      </PageTitle>

      {!data.exists || data.hexes.length === 0 ? (
        <EmptyMap campaignId={campaignId} isGm={isGm} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="radiogroup"
              aria-label="View"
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
                  {v === 'map' ? 'Map' : 'Hex list'}
                </button>
              ))}
            </div>
            {isGm && view === 'map' ? (
              <div
                role="radiogroup"
                aria-label="Tool"
                className="flex rounded-[var(--radius-card)] border border-rule"
              >
                {(
                  [
                    ['select', 'Select'],
                    ['add', 'Add hex'],
                    ['reveal', 'Reveal brush'],
                    ['marker', 'Marker'],
                  ] as const
                ).map(([t, label]) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={tool === t}
                    onClick={() => setTool(t)}
                    className={`px-3 py-1.5 text-sm ${tool === t ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
            <p className={`text-xs text-ink-muted ${view === 'list' ? 'hidden' : ''}`}>
              {tool === 'add' && isGm
                ? 'Click a dashed hex to add it (content is rolled).'
                : tool === 'reveal' && isGm
                  ? 'Click or drag across hexes to reveal or hide them for players.'
                  : tool === 'marker' && isGm
                    ? 'Click the map to drop a marker (hidden from players until you show it).'
                    : 'Drag to pan, scroll or use + and − to zoom, tap a hex for details.'}
            </p>
            {isGm && view === 'map' && tool === 'marker' ? (
              <div role="radiogroup" aria-label="Marker icon" className="flex gap-1">
                {MARKER_ICONS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    role="radio"
                    aria-checked={markerIcon === icon}
                    aria-label={MARKER_STYLE[icon].label}
                    title={MARKER_STYLE[icon].label}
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
                {image.isPending ? 'Uploading…' : 'Add image'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  aria-label="Add image to the map"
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
                Export PNG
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
                  Export JSON
                </Button>
                <label className="cursor-pointer rounded-[var(--radius-card)] border border-rule px-3 py-1.5 text-sm text-ink-muted hover:text-ink">
                  {importing ? 'Importing…' : 'Import JSON'}
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="sr-only"
                    aria-label="Import a map file"
                    disabled={importing}
                    onChange={(e) => {
                      const picked = e.target.files?.[0];
                      e.target.value = '';
                      if (!picked) return;
                      if (
                        !confirm(
                          'Replace the whole map (hexes, settlements, markers and images) with this file?',
                        )
                      )
                        return;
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
                {data.hexes.filter((h) => h.revealed).length}/{data.hexes.length} revealed
                {data.seed ? ` · seed ${data.seed}` : ''}
              </span>
            ) : null}
          </div>
          <ErrorText>{commandError ? mapError(commandError) : null}</ErrorText>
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
            <aside aria-label="Hex details">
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
                  <p className="text-sm text-ink-muted">
                    {isGm
                      ? 'Select a hex to edit it, reroll its contents or write notes. Dimmed hexes are hidden from players.'
                      : 'Select a hex to read what the party knows about it and add your own notes.'}
                  </p>
                  <Legend />
                </Card>
              )}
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

function Legend() {
  return (
    <ul className="mt-4 grid grid-cols-2 gap-2 text-xs">
      {Object.values(TERRAIN_STYLE).map((t) => (
        <li key={t.label} className="flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-sm border border-rule"
            style={{ background: t.colour }}
            aria-hidden
          />
          {t.label}
        </li>
      ))}
    </ul>
  );
}

function EmptyMap({ campaignId, isGm }: { campaignId: string; isGm: boolean }) {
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
        <p className="font-display text-xl">The map is still blank</p>
        <p className="mt-1 text-sm text-ink-muted">Hexes appear here as your GM reveals them.</p>
      </Card>
    );
  }
  return (
    <Card className="max-w-xl space-y-4">
      <div>
        <h2 className="font-display text-2xl">Draw a hexcrawl</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Roll a 5×5 map of one-mile hexes with the SRD tables: hex type, landmark and detail for each, with a
          friendly settlement in the centre. Only the centre starts revealed. The same seed always draws the
          same map.
        </p>
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          generate.mutate(seed);
        }}
      >
        <div className="min-w-40 flex-1">
          <Field label="Seed (optional)" htmlFor="map-seed">
            <Input
              id="map-seed"
              value={seed}
              maxLength={40}
              onChange={(e) => setSeed(e.target.value)}
              placeholder="random"
            />
          </Field>
        </div>
        <Button type="submit" busy={generate.isPending}>
          Generate 5×5
        </Button>
        <Button
          type="button"
          variant="secondary"
          busy={start.isPending}
          onClick={() => start.mutate(undefined)}
        >
          Start from one blank hex
        </Button>
      </form>
      <label className="inline-block cursor-pointer text-sm text-accent underline">
        Or import a map file
        <input
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label="Import a map file"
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
  const sorted = [...hexes].sort((a, b) => a.q - b.q || a.r - b.r);
  return (
    <Card className="self-start overflow-x-auto p-0">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-rule text-xs uppercase tracking-wide text-ink-muted">
          <tr>
            <th className="px-3 py-2">Hex</th>
            <th className="px-3 py-2">Terrain</th>
            <th className="px-3 py-2">Landmark</th>
            {isGm ? <th className="px-3 py-2">Players see</th> : null}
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
                    {label ?? `Hex ${h.q},${h.r}`}
                  </button>
                </td>
                <td className="px-3 py-2">{TERRAIN_STYLE[h.terrain].label}</td>
                <td className="px-3 py-2 text-ink-muted">{h.landmark ?? '—'}</td>
                {isGm ? (
                  <td className="px-3 py-2">
                    {h.revealed ? <Badge tone="ok">Revealed</Badge> : <Badge>Hidden</Badge>}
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
  const title = hexLabel(hex, settlement?.name ?? null) ?? `${TERRAIN_STYLE[hex.terrain].label} hex`;

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl leading-tight">{title}</h2>
            <p className="text-xs text-ink-muted">
              {TERRAIN_STYLE[hex.terrain].label} · hex {hex.q},{hex.r}
            </p>
          </div>
          {isGm ? hex.revealed ? <Badge tone="ok">Revealed</Badge> : <Badge>Hidden</Badge> : null}
        </div>

        {isGm ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(undefined);
            }}
          >
            <Field label="Name" htmlFor="hex-name">
              <Input
                id="hex-name"
                value={form.name}
                maxLength={60}
                placeholder="(none)"
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Terrain" htmlFor="hex-terrain">
              <select
                id="hex-terrain"
                value={form.terrain}
                onChange={(e) => setForm({ ...form, terrain: e.target.value as HexDto['terrain'] })}
                className="w-full rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-2 text-sm text-ink"
              >
                {TERRAIN_LIST.map((t) => (
                  <option key={t} value={t}>
                    {TERRAIN_STYLE[t].label}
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
              Difficult terrain (two Watches to cross)
            </label>
            <Field label="Landmark" htmlFor="hex-landmark">
              <Input
                id="hex-landmark"
                value={form.landmark}
                maxLength={120}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
              />
            </Field>
            <Field label="Detail" htmlFor="hex-detail">
              <Textarea
                id="hex-detail"
                value={form.detail}
                maxLength={200}
                onChange={(e) => setForm({ ...form, detail: e.target.value })}
              />
            </Field>
            <Field label="GM notes (never shown to players)" htmlFor="hex-gm-notes">
              <Textarea
                id="hex-gm-notes"
                value={form.gmNotes}
                maxLength={5000}
                onChange={(e) => setForm({ ...form, gmNotes: e.target.value })}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={!dirty} busy={save.isPending}>
                Save hex
              </Button>
              {dirty ? (
                <Button type="button" variant="ghost" onClick={() => setForm(initial)}>
                  Discard
                </Button>
              ) : null}
            </div>
          </form>
        ) : (
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Landmark</dt>
              <dd>{hex.landmark ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Detail</dt>
              <dd>{hex.detail ?? '—'}</dd>
            </div>
          </dl>
        )}

        {conflict ? (
          <p role="alert" className="text-sm text-warn">
            Someone else changed this hex.{' '}
            <button
              type="button"
              className="underline"
              onClick={() =>
                void queryClient.invalidateQueries({ queryKey: orpc.map.get.key({ input: { campaignId } }) })
              }
            >
              Load their version
            </button>
          </p>
        ) : (
          <ErrorText>{error ? errorMessage(error) : null}</ErrorText>
        )}

        {isGm ? (
          <div className="space-y-2 border-t border-rule pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Reroll (SRD tables)
            </p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['terrain', 'Terrain + landmark'],
                  ['landmark', 'Landmark'],
                  ['detail', 'Detail'],
                  ['all', 'Everything'],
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
                {hex.revealed ? 'Hide from players' : 'Reveal to players'}
              </Button>
              <Button
                variant="danger"
                busy={remove.isPending}
                onClick={() => {
                  if (!confirmDelete) return setConfirmDelete(true);
                  remove.mutate(undefined, { onSuccess: onDeleted });
                }}
              >
                {confirmDelete ? 'Click again to delete' : 'Delete hex'}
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
          label="Party notes"
          htmlFor="hex-player-notes"
          hint={
            isGm
              ? 'Shared with players once the hex is revealed.'
              : 'Everyone at the table can read and edit these.'
          }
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
          Save notes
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
        <p className="text-sm text-ink-muted">No settlement on this hex.</p>
        <Button variant="secondary" busy={generate.isPending} onClick={() => generate.mutate(undefined)}>
          Roll a mouse settlement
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
        <h3 className="font-display text-xl leading-tight">{settlement.name}</h3>
        <p className="text-xs text-ink-muted">
          {settlement.sizeLabel} · {settlement.governance}
        </p>
      </div>
      <dl className="grid gap-2 text-sm">
        <Row label="Inhabitants" value={settlement.inhabitants} />
        <Row
          label={settlement.features.length > 1 ? 'Notable features' : 'Notable feature'}
          value={settlement.features.join('; ')}
        />
        <Row
          label={settlement.industries.length > 1 ? 'Industries' : 'Industry'}
          value={settlement.industries.join('; ')}
        />
        <Row label="Event" value={settlement.event} />
        {settlement.tavern ? (
          <Row
            label="Tavern"
            value={`${settlement.tavern.name}, known for ${settlement.tavern.specialty.toLowerCase()}`}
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
          <Field label="Settlement name" htmlFor="settlement-name">
            <Input
              id="settlement-name"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Notes (players see these when the hex is revealed)" htmlFor="settlement-notes">
            <Textarea
              id="settlement-notes"
              value={notes}
              maxLength={2000}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
          <Field label="GM notes" htmlFor="settlement-gm-notes">
            <Textarea
              id="settlement-gm-notes"
              value={gmNotes}
              maxLength={5000}
              onChange={(e) => setGmNotes(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!dirty} busy={update.isPending}>
              Save settlement
            </Button>
            <Button
              type="button"
              variant="secondary"
              busy={generate.isPending}
              onClick={() => generate.mutate(undefined)}
            >
              Reroll
            </Button>
            <Button
              type="button"
              variant="danger"
              busy={remove.isPending}
              onClick={() => remove.mutate(undefined)}
            >
              Remove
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
  const notes = useQuery(
    orpc.notes.list.queryOptions({ input: { campaignId, hex: { q: hex.q, r: hex.r } } }),
  );
  return (
    <Card className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display text-lg">Notes here</h3>
        <Link
          href={`/c/${campaignId}/notes?new=1&hex=${hex.q},${hex.r}`}
          className="text-xs text-accent underline"
        >
          Add a note here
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
        <p className="text-xs text-ink-muted">No notes linked to this hex.</p>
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
  throw new Error('That image is too large even after shrinking it. Try a smaller one.');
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
  const title = obj.kind === 'image' ? 'Image' : `${MARKER_STYLE[obj.icon ?? 'pin'].label} marker`;

  if (!isGm) {
    return (
      <Card>
        <h2 className="font-display text-xl">{obj.label ?? title}</h2>
        {obj.label ? <p className="text-xs text-ink-muted">{title}</p> : null}
        <Button variant="ghost" className="mt-2 px-2 py-1 text-xs" onClick={onClose}>
          Close
        </Button>
      </Card>
    );
  }
  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-display text-xl">{title}</h2>
        {obj.visibility === 'all' ? <Badge tone="ok">Shown</Badge> : <Badge>GM only</Badge>}
      </div>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ label: label.trim() || null, ...(obj.kind === 'marker' ? { icon } : { width }) });
        }}
      >
        <Field label="Label" htmlFor="object-label">
          <Input
            id="object-label"
            value={label}
            maxLength={40}
            placeholder="(none)"
            onChange={(e) => setLabel(e.target.value)}
          />
        </Field>
        {obj.kind === 'marker' ? (
          <Field label="Icon" htmlFor="object-icon">
            <select
              id="object-icon"
              value={icon}
              onChange={(e) => setIcon(e.target.value as MarkerIcon)}
              className="w-full rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-2 text-sm text-ink"
            >
              {MARKER_ICONS.map((i) => (
                <option key={i} value={i}>
                  {MARKER_STYLE[i].symbol} {MARKER_STYLE[i].label}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label={`Width: ${width} hexes`} htmlFor="object-width">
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
          Save
        </Button>
      </form>
      <div className="flex flex-wrap gap-2 border-t border-rule pt-3">
        <Button
          variant="secondary"
          busy={save.isPending}
          onClick={() => save.mutate({ visibility: obj.visibility === 'all' ? 'gm' : 'all' })}
        >
          {obj.visibility === 'all' ? 'Hide from players' : 'Show to players'}
        </Button>
        <Button
          variant="danger"
          busy={remove.isPending}
          onClick={() => remove.mutate(undefined, { onSuccess: onClose })}
        >
          Delete
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <p className="text-xs text-ink-muted">
        Players see shown {obj.kind === 'image' ? 'images' : 'markers'} only on hexes revealed to them. Drag
        on the map to move it.
      </p>
      <ErrorText>
        {save.error ? errorMessage(save.error) : remove.error ? errorMessage(remove.error) : null}
      </ErrorText>
    </Card>
  );
}

/** Friendlier text for map rule errors (quotas and images, ADR 0012). */
function mapError(error: unknown): string {
  if (error instanceof ORPCError && error.code === 'MAP_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'QUOTA_EXCEEDED')
      return `This map is full: up to ${MAP_QUOTAS.markersPerMap} markers, and ${MAP_QUOTAS.imagesPerCampaign} images or ${MAP_QUOTAS.campaignImageBytes / 1024 / 1024} MB of images per campaign. Delete some to add more.`;
    if (rule === 'BAD_IMAGE') return 'That file is not a PNG, JPEG or WebP image (or it is too large).';
  }
  if (error instanceof ORPCError && error.code === 'VERSION_CONFLICT')
    return 'Someone else changed this first. The map is up to date now; try again.';
  return errorMessage(error);
}

function HexSites({ campaignId, hex }: { campaignId: string; hex: HexDto }) {
  const sites = useQuery(
    orpc.sites.list.queryOptions({ input: { campaignId, hex: { q: hex.q, r: hex.r } } }),
  );
  return (
    <Card className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display text-lg">Adventure sites here</h3>
        <Link href={`/c/${campaignId}/sites?hex=${hex.q},${hex.r}`} className="text-xs text-accent underline">
          New site here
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
        <p className="text-xs text-ink-muted">No sites on this hex.</p>
      )}
    </Card>
  );
}
