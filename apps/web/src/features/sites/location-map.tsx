'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORPCError } from '@orpc/client';
import type { LocationDto } from '@mausritter/contracts';
import { orpc } from '@/lib/orpc';
import { errorMessage } from '@/lib/errors';
import { shrinkImage } from '@/lib/images';
import { authClient } from '@/lib/auth-client';
import { emitPing, pingColour, usePings } from '@/features/map/pings';
import { clearAround, fogRows, fullFog, isFogged, paint, renderFogged } from './fog';
import { Button, Card, ErrorText } from '@/shared/ui';
import { useT } from '@/i18n/client';
import type { Translator } from '@/i18n/core';
import { places } from '@/i18n/messages/places';
import { sites as sitesMessages } from '@/i18n/messages/sites';

type Point = { x: number; y: number };
type Token = LocationDto['tokens'][number];
type Room = LocationDto['rooms'][number];
type Drag = { kind: 'token' | 'pin'; id: string; start: Point; at: Point };
type Mode = 'move' | 'ping' | 'reveal' | 'hide';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const NUDGE = 0.02;

function locationError(t: Translator<typeof places>, error: unknown) {
  if (error instanceof ORPCError && error.code === 'SITE_RULE') {
    const rule = (error.data as { rule?: string } | undefined)?.rule;
    if (rule === 'BAD_IMAGE') return t('badImage');
  }
  return errorMessage(error);
}

/** Upload or replace a site's location map (GM). */
export function LocationUpload({
  campaignId,
  siteId,
  replace = false,
  onUploaded,
}: {
  campaignId: string;
  siteId: string;
  replace?: boolean;
  onUploaded?: (location: LocationDto) => void;
}) {
  const t = useT(places);
  const queryClient = useQueryClient();
  const upload = useMutation({
    mutationFn: async (file: File) =>
      orpc.sites.setLocationImage.call({ campaignId, siteId, file: await shrinkImage(file) }),
    onSuccess: (loc) => {
      queryClient.setQueryData(orpc.sites.location.queryKey({ input: { campaignId, siteId } }), loc);
      void queryClient.invalidateQueries({ queryKey: orpc.sites.locations.key() });
      onUploaded?.(loc);
    },
  });
  return (
    <div className="space-y-1">
      <label className="inline-flex cursor-pointer items-center rounded-[var(--radius-card)] border border-rule bg-paper-raised px-3 py-1.5 text-sm text-ink hover:bg-paper-sunken">
        {upload.isPending ? t('uploading') : replace ? t('replace') : t('upload')}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label={t('uploadAria')}
          disabled={upload.isPending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) upload.mutate(file);
          }}
        />
      </label>
      <ErrorText>{upload.error ? locationError(t, upload.error) : null}</ErrorText>
    </div>
  );
}

/**
 * A site's location map: the picture, room pins and mice. GMs pin, reveal and drag rooms; everyone drags the mice
 * they may move. `players` draws exactly what players get (for the shared screen), with nothing to drag.
 */
export function LocationMap({
  campaignId,
  siteId,
  isGm: viewerIsGm = false,
  audience = 'viewer',
  onRemoved,
}: {
  campaignId: string;
  siteId: string;
  isGm?: boolean;
  audience?: 'viewer' | 'players';
  onRemoved?: () => void;
}) {
  const t = useT(places);
  const ts = useT(sitesMessages);
  const queryClient = useQueryClient();
  const key = orpc.sites.location.queryKey({ input: { campaignId, siteId } });
  const query = useQuery(orpc.sites.location.queryOptions({ input: { campaignId, siteId } }));
  const figure = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [placing, setPlacing] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('move');
  // The fog being painted (or saved), drawn instead of the stored fog until the server answers.
  const [fogDraft, setFogDraft] = useState<string | null>(null);
  const painting = useRef<{ value: '0' | '1'; hidden: string; last: Point } | null>(null);
  const fogTried = useRef<number | null>(null);
  const pings = usePings(campaignId, siteId);
  const session = authClient.useSession();
  const me = session.data?.user;
  // Positions moved locally but not yet confirmed (dragging and arrow-key nudges).
  const [moved, setMoved] = useState<Record<string, Point | null>>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const settle = (id: string) => (loc: LocationDto) => {
    queryClient.setQueryData(key, loc);
    setMoved(({ [id]: _, ...rest }) => rest);
  };
  const fail = (id: string) => () => {
    setMoved(({ [id]: _, ...rest }) => rest);
    void queryClient.invalidateQueries({ queryKey: key });
  };
  const update = useMutation({
    mutationFn: (input: {
      shared?: boolean;
      room?: { index: number; pin?: Point | null; revealed?: boolean };
    }) => orpc.sites.updateLocation.call({ campaignId, siteId, ...input }),
    // Checkboxes flip at once; pins are handled by `moved` until the answer arrives.
    onMutate: (input) => {
      const revealed = input.room?.revealed;
      if (input.shared === undefined && revealed === undefined) return;
      queryClient.setQueryData<LocationDto>(key, (loc) =>
        loc
          ? {
              ...loc,
              shared: input.shared ?? loc.shared,
              rooms: loc.rooms.map((r) =>
                revealed !== undefined && r.index === input.room?.index ? { ...r, revealed } : r,
              ),
            }
          : loc,
      );
    },
    onSuccess: (loc, input) => settle(input.room ? `pin:${input.room.index}` : 'shared')(loc),
    onError: (_e, input) => fail(input.room ? `pin:${input.room.index}` : 'shared')(),
  });
  const move = useMutation({
    mutationFn: (input: { characterId: string; position: Point | null }) =>
      orpc.sites.moveLocationToken.call({ campaignId, siteId, ...input }),
    onSuccess: (loc, input) => settle(`token:${input.characterId}`)(loc),
    onError: (_e, input) => fail(`token:${input.characterId}`)(),
  });
  const fogMutation = useMutation({
    mutationFn: async (input: {
      fog: string | null;
      rows: number;
      imageUrl: string | null;
      room?: { index: number; revealed: boolean };
    }) =>
      orpc.sites.setFog.call({
        campaignId,
        siteId,
        fog: input.fog,
        room: input.room,
        // The fogged copy is made here, in the GM's browser, from the original picture.
        playerImage:
          input.fog !== null && input.imageUrl
            ? await renderFogged(input.imageUrl, input.fog, input.rows)
            : undefined,
      }),
    onSuccess: (loc) => {
      queryClient.setQueryData(key, loc);
      setFogDraft(null);
    },
    onError: () => {
      setFogDraft(null);
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const saveFog = useCallback(
    (loc: LocationDto, fog: string | null, room?: { index: number; revealed: boolean }) => {
      setFogDraft(fog);
      fogMutation.mutate({ fog, rows: fogRows(loc.aspect), imageUrl: loc.imageUrl, room });
    },
    [fogMutation],
  );
  // After the picture is replaced, players wait for a new fogged copy: the GM's open page makes it.
  const loaded = query.data;
  useEffect(() => {
    if (!viewerIsGm || audience === 'players' || !loaded?.fog || loaded.playersImageUrl) return;
    if (fogMutation.isPending || fogTried.current === loaded.version) return;
    fogTried.current = loaded.version;
    saveFog(loaded, loaded.fog.hidden);
  }, [viewerIsGm, audience, loaded, fogMutation.isPending, saveFog]);
  const remove = useMutation({
    mutationFn: () => orpc.sites.removeLocation.call({ campaignId, siteId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: orpc.sites.key() });
      onRemoved?.();
    },
  });

  if (query.isPending) return <p className="text-ink-muted">{t('loading')}</p>;
  if (query.isError) return <ErrorText>{t('couldNotLoad')}</ErrorText>;

  const players = audience === 'players';
  const loc = query.data;
  const isGm = !players && viewerIsGm;
  const rooms = players
    ? loc.rooms.filter((r) => r.revealed && r.pin).map((r) => ({ ...r, type: null }))
    : loc.rooms;
  const tokens = players ? loc.tokens.map((tk) => ({ ...tk, canMove: false })) : loc.tokens;
  const rows = loc.fog?.rows ?? fogRows(loc.aspect);
  const fog = fogDraft ?? loc.fog?.hidden ?? null;
  // GMs' own pings into the fog reach a GM's screen; the players' view leaves them out.
  const shownPings = players && fog ? pings.filter((p) => !isFogged(fog, rows, p)) : pings;
  const moving = mode === 'move' && !players;
  const sendPing = (at: Point) => {
    const pingId = crypto.randomUUID();
    if (me) emitPing({ pingId, campaignId, siteId, x: at.x, y: at.y, userId: me.id, name: me.name });
    orpc.map.ping.call({ campaignId, pingId, siteId, ...at }).catch(() => undefined);
  };
  const modes: Mode[] = isGm && loc.fog ? ['move', 'ping', 'reveal', 'hide'] : ['move', 'ping'];

  const commitPin = (index: number, pin: Point | null) => {
    setMoved((m) => ({ ...m, [`pin:${index}`]: pin }));
    update.mutate({ room: { index, pin } });
  };
  const commitToken = (characterId: string, position: Point | null) => {
    setMoved((m) => ({ ...m, [`token:${characterId}`]: position }));
    move.mutate({ characterId, position });
  };
  const posOf = (id: string, server: Point | null) => (id in moved ? moved[id]! : server);
  const fraction = (p: Point): Point | null => {
    const rect = figure.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = (p.x - rect.left) / rect.width;
    const y = (p.y - rect.top) / rect.height;
    return x < 0 || x > 1 || y < 0 || y > 1 ? null : { x, y };
  };

  // Pointer dragging: the element keeps the pointer (capture) and is drawn under it until it is let go.
  const dragHandlers = (kind: Drag['kind'], id: string, onDrop: (to: Point | null) => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const p = { x: e.clientX, y: e.clientY };
      setDrag({ kind, id, start: p, at: p });
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      setDrag((d) => (d && d.id === id ? { ...d, at: { x: e.clientX, y: e.clientY } } : d));
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const d = drag;
      setDrag(null);
      if (!d || d.id !== id) return;
      if (Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) < 4) return;
      onDrop(fraction({ x: e.clientX, y: e.clientY }));
    },
    onPointerCancel: () => setDrag(null),
  });
  const nudge = (id: string, from: Point | null, e: React.KeyboardEvent, commit: (p: Point) => void) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step || !from) return;
    e.preventDefault();
    const next = { x: clamp(from.x + step[0]! * NUDGE), y: clamp(from.y + step[1]! * NUDGE) };
    setMoved((m) => ({ ...m, [id]: next }));
    clearTimeout(timers.current.get(id));
    timers.current.set(
      id,
      setTimeout(() => commit(next), 450),
    );
  };
  const floating = (id: string) =>
    drag?.id === id && Math.hypot(drag.at.x - drag.start.x, drag.at.y - drag.start.y) >= 4
      ? ({ position: 'fixed', left: drag.at.x, top: drag.at.y, zIndex: 50 } as const)
      : null;

  const roomLabel = (r: Room) =>
    r.type ? t('roomTyped', { n: r.index + 1, type: ts(`room.${r.type}`) }) : t('room', { n: r.index + 1 });

  const placedTokens = tokens.filter((tk) => posOf(`token:${tk.characterId}`, tk.position));
  const trayTokens = tokens.filter((tk) => !posOf(`token:${tk.characterId}`, tk.position));

  const map = (
    <div
      ref={figure}
      role="group"
      aria-label={t('mapOf', { name: loc.name })}
      className={`relative w-full select-none overflow-hidden border border-rule-strong/70 bg-paper-sunken ${placing !== null ? 'cursor-crosshair' : ''}`}
      style={{
        aspectRatio: `${1 / loc.aspect}`,
        touchAction: drag || mode === 'reveal' || mode === 'hide' ? 'none' : undefined,
      }}
      onClick={(e) => {
        const at = fraction({ x: e.clientX, y: e.clientY });
        if (placing !== null) {
          if (at) commitPin(placing, at);
          setPlacing(null);
          return;
        }
        if (at && !players && (mode === 'ping' || e.altKey)) sendPing(at);
      }}
      onPointerDown={(e) => {
        if (!isGm || !fog || (mode !== 'reveal' && mode !== 'hide') || e.button !== 0) return;
        const at = fraction({ x: e.clientX, y: e.clientY });
        if (!at) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const value = mode === 'reveal' ? '0' : '1';
        painting.current = { value, hidden: paint(fog, rows, at, value), last: at };
        setFogDraft(painting.current.hidden);
      }}
      onPointerMove={(e) => {
        const p = painting.current;
        const at = p && fraction({ x: e.clientX, y: e.clientY });
        if (!p || !at) return;
        // Paint along the stroke, not only where pointer events land, so fast strokes leave no gaps.
        const steps = Math.max(
          1,
          Math.ceil(Math.hypot(at.x - p.last.x, (at.y - p.last.y) * (rows / 32)) * 64),
        );
        let next = p.hidden;
        for (let i = 1; i <= steps; i++)
          next = paint(
            next,
            rows,
            { x: p.last.x + ((at.x - p.last.x) * i) / steps, y: p.last.y + ((at.y - p.last.y) * i) / steps },
            p.value,
          );
        p.last = at;
        if (next === p.hidden) return;
        p.hidden = next;
        setFogDraft(next);
      }}
      onPointerUp={() => {
        const p = painting.current;
        painting.current = null;
        if (p) saveFog(loc, p.hidden);
      }}
    >
      {/* Private, auth-checked asset route: a plain img (next/image can't optimise it). */}
      {(players ? loc.playersImageUrl : loc.imageUrl) ? (
        <img
          src={(players ? loc.playersImageUrl : loc.imageUrl)!}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-contain"
        />
      ) : (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-ink-muted">
          {t('pending')}
        </p>
      )}
      {isGm && fog ? <FogOverlay hidden={fog} rows={rows} /> : null}
      {rooms.map((r) => {
        const id = `pin:${r.index}`;
        const at = posOf(id, r.pin);
        if (!at) return null;
        const fixed = floating(id);
        const style = fixed ?? { left: `${at.x * 100}%`, top: `${at.y * 100}%` };
        const label = roomLabel(r);
        return isGm ? (
          <button
            key={id}
            type="button"
            aria-label={label}
            title={label}
            className={`absolute flex h-8 min-w-8 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-full border-2 px-1.5 font-heading text-sm font-bold shadow-sm focus-visible:outline-2 focus-visible:outline-accent ${
              r.revealed
                ? 'border-[#fbfaf7] bg-[#1c1b21] text-[#fbfaf7]'
                : 'border-dashed border-[#1c1b21] bg-[#fbfaf7]/85 text-[#1c1b21]'
            }`}
            style={style}
            {...(moving ? dragHandlers('pin', id, (to) => to && commitPin(r.index, to)) : {})}
            onKeyDown={(e) => nudge(id, at, e, (p) => commitPin(r.index, p))}
          >
            {r.index + 1}
          </button>
        ) : (
          <span
            key={id}
            role="img"
            aria-label={label}
            title={label}
            className="absolute flex h-8 min-w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#fbfaf7] bg-[#1c1b21] px-1.5 font-heading text-sm font-bold text-[#fbfaf7]"
            style={style}
          >
            {r.index + 1}
          </span>
        );
      })}
      {placedTokens.map((tk) => {
        const id = `token:${tk.characterId}`;
        const at = posOf(id, tk.position)!;
        const style = floating(id) ?? { left: `${at.x * 100}%`, top: `${at.y * 100}%` };
        return (
          <TokenChip
            key={id}
            token={tk}
            style={style}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            handlers={
              tk.canMove && moving
                ? {
                    // Dropped outside the picture, a mouse leaves the map.
                    ...dragHandlers('token', id, (to) => commitToken(tk.characterId, to)),
                    onKeyDown: (e: React.KeyboardEvent) =>
                      nudge(id, at, e, (p) => commitToken(tk.characterId, p)),
                  }
                : null
            }
          />
        );
      })}
      {shownPings.map((p) => (
        <span
          key={p.pingId}
          aria-hidden
          className="pointer-events-none absolute"
          style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
        >
          <span
            className="absolute h-20 w-20 rounded-full border-4 motion-safe:animate-[ping-ring_1.2s_ease-out_2] motion-reduce:-translate-x-1/2 motion-reduce:-translate-y-1/2 motion-reduce:scale-50"
            style={{ borderColor: pingColour(p.userId) }}
          />
          <span
            className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#fbfaf7]"
            style={{ background: pingColour(p.userId) }}
          />
          <span
            className="absolute -translate-x-1/2 -translate-y-[2.4rem] whitespace-nowrap rounded-sm bg-[#fbfaf7]/90 px-1.5 text-xs font-bold"
            style={{ color: pingColour(p.userId) }}
          >
            {p.name}
          </span>
        </span>
      ))}
      <p className="sr-only" aria-live="polite">
        {shownPings.length ? t('pingFrom', { name: shownPings.at(-1)!.name }) : ''}
      </p>
    </div>
  );

  if (players) return map;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label={t('tool')}
            className="flex rounded-[var(--radius-card)] border border-rule"
          >
            {modes.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 text-sm ${mode === m ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink'}`}
              >
                {t(`mode.${m}`)}
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-muted">{t(`hint.${modes.includes(mode) ? mode : 'move'}`)}</p>
          {fogMutation.isPending ? (
            <span role="status" className="text-xs text-ink-muted">
              {t('fogSaving')}
            </span>
          ) : null}
        </div>
        {placing !== null ? (
          <p role="status" className="flex items-center gap-3 text-sm">
            {t('placing', { n: placing + 1 })}
            <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setPlacing(null)}>
              {t('cancel')}
            </Button>
          </p>
        ) : null}
        {map}
        <ErrorText>
          {update.error || move.error || remove.error || fogMutation.error
            ? locationError(t, update.error ?? move.error ?? remove.error ?? fogMutation.error)
            : null}
        </ErrorText>
      </div>
      <aside className="space-y-4">
        <Card>
          <h2 className="font-heading text-lg">{t('mice')}</h2>
          <ul className="mt-2 space-y-2">
            {tokens.map((tk) => {
              const id = `token:${tk.characterId}`;
              const on = posOf(id, tk.position);
              const tray = trayTokens.includes(tk) && tk.canMove;
              return (
                <li key={tk.characterId} className="flex flex-wrap items-center gap-2">
                  {tray ? (
                    <TokenChip
                      token={tk}
                      style={floating(id) ?? undefined}
                      className={floating(id) ? '-translate-x-1/2 -translate-y-1/2' : ''}
                      handlers={dragHandlers('token', id, (to) => to && commitToken(tk.characterId, to))}
                      small
                    />
                  ) : (
                    <TokenChip token={tk} small />
                  )}
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-medium">{tk.name}</span>
                    {!on ? <span className="text-ink-muted"> · {t('offMap')}</span> : null}
                  </span>
                  {tk.canMove ? (
                    on ? (
                      <Button
                        variant="ghost"
                        className="px-2 py-1 text-xs"
                        onClick={() => commitToken(tk.characterId, null)}
                      >
                        {t('takeOff', { name: tk.name })}
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        className="px-2 py-1 text-xs"
                        onClick={() => commitToken(tk.characterId, { x: 0.5, y: 0.92 })}
                      >
                        {t('putOn', { name: tk.name })}
                      </Button>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-ink-muted">{t('miceHint')}</p>
        </Card>
        {isGm ? (
          <Card>
            <label className="flex items-start gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className="mt-1"
                key={`shared:${loc.shared}`}
                defaultChecked={loc.shared}
                onChange={(e) => update.mutate({ shared: e.target.checked })}
              />
              <span>
                {t('shared')}
                <span className="block text-xs font-normal text-ink-muted">{t('sharedHint')}</span>
              </span>
            </label>
            <h2 className="mt-4 font-heading text-lg">{t('rooms')}</h2>
            <ul className="mt-2 divide-y divide-rule">
              {loc.rooms.map((r) => (
                <li key={r.index} className="space-y-1 py-2">
                  <div className="text-sm">
                    <span className="font-medium">{roomLabel(r)}</span>
                    {!r.pin ? <span className="text-ink-muted"> · {t('notPlaced')}</span> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      className="px-2 py-1 text-xs"
                      aria-label={t('placeAria', { n: r.index + 1 })}
                      onClick={() => setPlacing(r.index)}
                    >
                      {t('place')}
                    </Button>
                    {r.pin ? (
                      <>
                        <Button
                          variant="ghost"
                          className="px-2 py-1 text-xs"
                          aria-label={t('unpinAria', { n: r.index + 1 })}
                          onClick={() => commitPin(r.index, null)}
                        >
                          {t('unpin')}
                        </Button>
                        <label className="flex items-center gap-1 text-xs">
                          <input
                            type="checkbox"
                            aria-label={t('revealedAria', { n: r.index + 1 })}
                            key={`revealed:${r.index}:${r.revealed}`}
                            defaultChecked={r.revealed}
                            onChange={(e) => {
                              const revealed = e.target.checked;
                              // With fog, revealing a room also clears the fog around it, in one step.
                              if (revealed && fog && r.pin)
                                saveFog(loc, clearAround(fog, rows, r.pin, loc.aspect), {
                                  index: r.index,
                                  revealed,
                                });
                              else update.mutate({ room: { index: r.index, revealed } });
                            }}
                          />
                          {t('revealed')}
                        </label>
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        {isGm ? (
          <Card className="space-y-2">
            <h2 className="font-heading text-lg">{t('fog')}</h2>
            <p className="text-xs text-ink-muted">{t('fogHint')}</p>
            <div className="flex flex-wrap gap-2">
              {loc.fog ? (
                <>
                  <Button
                    variant="secondary"
                    className="px-2 py-1 text-xs"
                    disabled={fogMutation.isPending}
                    onClick={() => saveFog(loc, fullFog(rows))}
                  >
                    {t('coverAll')}
                  </Button>
                  <Button
                    variant="ghost"
                    className="px-2 py-1 text-xs"
                    disabled={fogMutation.isPending}
                    onClick={() => {
                      setMode('move');
                      saveFog(loc, null);
                    }}
                  >
                    {t('clearFog')}
                  </Button>
                </>
              ) : (
                <Button
                  variant="secondary"
                  className="px-2 py-1 text-xs"
                  disabled={fogMutation.isPending || !loc.imageUrl}
                  onClick={() => {
                    saveFog(loc, fullFog(rows));
                    setMode('reveal');
                  }}
                >
                  {t('addFog')}
                </Button>
              )}
            </div>
          </Card>
        ) : null}
        {isGm ? (
          <Card className="space-y-2">
            <LocationUpload campaignId={campaignId} siteId={siteId} replace />
            <Button
              variant="danger"
              className="px-3 py-1.5"
              busy={remove.isPending}
              onClick={() => confirm(t('removeConfirm')) && remove.mutate()}
            >
              {t('removeMap')}
            </Button>
          </Card>
        ) : null}
      </aside>
    </div>
  );
}

/** The GM's view of the fog: a translucent veil over hidden cells, one canvas pixel per cell, stretched. */
function FogOverlay({ hidden, rows }: { hidden: string; rows: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    const cols = hidden.length / rows;
    g.clearRect(0, 0, cols, rows);
    g.fillStyle = 'rgba(36, 34, 43, 0.6)';
    for (let i = 0; i < hidden.length; i++)
      if (hidden[i] === '1') g.fillRect(i % cols, Math.floor(i / cols), 1, 1);
  }, [hidden, rows]);
  return (
    <canvas
      ref={ref}
      width={hidden.length / rows}
      height={rows}
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full [image-rendering:pixelated]"
    />
  );
}

function TokenChip({
  token,
  style,
  className = '',
  handlers,
  small = false,
}: {
  token: Token;
  style?: React.CSSProperties;
  className?: string;
  handlers?: Record<string, unknown> | null;
  small?: boolean;
}) {
  const size = small ? 'h-8 w-8' : 'h-10 w-10';
  const body = token.portraitUrl ? (
    <img
      src={token.portraitUrl}
      alt=""
      draggable={false}
      className="h-[125%] w-full object-cover object-top"
    />
  ) : (
    <span className="font-heading text-base">{token.name.slice(0, 1).toUpperCase()}</span>
  );
  const look = `${size} flex shrink-0 items-start justify-center overflow-hidden rounded-full border-2 border-[#1c1b21] bg-[#f3dcbd] text-[#1c1b21] ${token.portraitUrl ? '' : 'items-center'}`;
  if (!handlers)
    return (
      <span className={`${look} ${className}`} style={style} title={token.name}>
        {body}
      </span>
    );
  return (
    <button
      type="button"
      aria-label={token.name}
      title={token.name}
      className={`${look} ${className} cursor-grab touch-none focus-visible:outline-2 focus-visible:outline-accent`}
      style={style}
      {...handlers}
    >
      {body}
    </button>
  );
}
