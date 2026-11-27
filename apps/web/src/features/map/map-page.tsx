'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { HexDto, MapDto, SettlementDto } from '@mausritter/contracts';
import { TERRAIN_LIST } from '@mausritter/contracts';
import { hexKey, type Axial } from '@mausritter/rules';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { Badge, Button, Card, ErrorText, Field, Input, PageTitle, Textarea } from '@/shared/ui';
import { useCampaignEvents } from '@/features/campaigns/use-campaign-events';
import type { MapTool } from './hex-canvas';
import { TERRAIN_STYLE, hexLabel } from './terrain';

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
  const isGm = data.role === 'gm';
  const hex = selected ? (data.hexes.find((h) => h.q === selected.q && h.r === selected.r) ?? null) : null;
  const commandError = add.error ?? reveal.error;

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
                  : 'Drag to pan, scroll or use + and − to zoom, tap a hex for details.'}
            </p>
            {isGm ? (
              <span className="ml-auto text-xs text-ink-muted">
                {data.hexes.filter((h) => h.revealed).length}/{data.hexes.length} revealed
                {data.seed ? ` · seed ${data.seed}` : ''}
              </span>
            ) : null}
          </div>
          <ErrorText>{commandError ? errorMessage(commandError) : null}</ErrorText>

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
              {hex ? (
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
