'use client';

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Circle, Group, Image as KonvaImage, Layer, Line, Rect, Stage, Text } from 'react-konva';
import Konva from 'konva';
import type { HexDto, MapObjectDto, MapTokenDto } from '@mausritter/contracts';
import { axialToPixel, frontier, hexCorners, hexKey, pixelToAxial, type Axial } from '@mausritter/rules';
import { TERRAIN_STYLE, hexLabel } from './terrain';
import { MARKER_STYLE } from './markers';
import { PING_MS, pingColour, type ActivePing } from './pings';
import { useT } from '@/i18n/client';
import { map } from '@/i18n/messages/map';

export type MapTool = 'select' | 'add' | 'reveal' | 'marker' | 'ping';

const SIZE = 48;
const CORNERS = hexCorners(SIZE);
const HEX_HEIGHT = Math.sqrt(3) * SIZE;
const MIN_SCALE = 0.3;
const MAX_SCALE = 3;

/** The view (offset + scale) that fits all hexes in a width × height viewport. */
function fitView(hexes: readonly Axial[], width: number, height: number) {
  if (!hexes.length) return { x: width / 2, y: height / 2, scale: 1 };
  const pts = hexes.map((h) => axialToPixel(h, SIZE));
  const minX = Math.min(...pts.map((p) => p.x)) - SIZE;
  const maxX = Math.max(...pts.map((p) => p.x)) + SIZE;
  const minY = Math.min(...pts.map((p) => p.y)) - HEX_HEIGHT / 2;
  const maxY = Math.max(...pts.map((p) => p.y)) + HEX_HEIGHT / 2;
  const fitScale = Math.min(width / (maxX - minX), height / (maxY - minY)) * 0.85;
  const scale = Math.min(1.5, Math.max(MIN_SCALE, fitScale));
  return { scale, x: width / 2 - ((minX + maxX) / 2) * scale, y: height / 2 - ((minY + maxY) / 2) * scale };
}

function useTileImages() {
  const [images, setImages] = useState<Partial<Record<HexDto['terrain'], HTMLImageElement>>>({});
  useEffect(() => {
    let alive = true;
    for (const [terrain, style] of Object.entries(TERRAIN_STYLE) as Array<
      [HexDto['terrain'], (typeof TERRAIN_STYLE)[HexDto['terrain']]]
    >) {
      const img = new window.Image();
      img.onload = () => alive && setImages((prev) => ({ ...prev, [terrain]: img }));
      img.src = style.tile;
    }
    return () => {
      alive = false;
    };
  }, []);
  return images;
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Hexes that mount this long after the canvas are new to the viewer (just revealed) and fade in. */
const SETTLE_MS = 1500;

/**
 * One hex: a closed polygon filled with the terrain tile (or colour), memoised per version so pans don't redraw it.
 * A hex revealed while the map is open fades in: for players it appears, for GMs its dark veil lifts.
 */
const HexShape = memo(function HexShape({
  hex,
  image,
  dim,
  bornAt,
}: {
  hex: HexDto;
  image: HTMLImageElement | undefined;
  dim: boolean;
  /** When the map was first drawn (performance.now()). */
  bornAt: number;
}) {
  const { x, y } = axialToPixel(hex, SIZE);
  const style = TERRAIN_STYLE[hex.terrain];
  const group = useRef<Konva.Group>(null);
  const veil = useRef<Konva.Line>(null);
  const wasDim = useRef(dim);
  useEffect(() => {
    const node = group.current;
    if (!node || reducedMotion() || performance.now() - bornAt < SETTLE_MS) return;
    node.opacity(0);
    const tween = new Konva.Tween({ node, duration: 0.7, opacity: 1, easing: Konva.Easings.EaseOut });
    tween.play();
    return () => tween.destroy();
  }, [bornAt]);
  useEffect(() => {
    const node = veil.current;
    const lifted = wasDim.current && !dim;
    wasDim.current = dim;
    if (!node || !lifted || reducedMotion()) return;
    node.opacity(1);
    const tween = new Konva.Tween({ node, duration: 0.7, opacity: 0, easing: Konva.Easings.EaseOut });
    tween.play();
    return () => tween.destroy();
  }, [dim]);
  return (
    <Group ref={group} x={x} y={y} listening={false}>
      <Line
        points={CORNERS}
        closed
        fill={image ? undefined : style.colour}
        fillPatternImage={image}
        fillPatternRepeat="no-repeat"
        fillPatternOffset={image ? { x: image.width / 2, y: image.height / 2 } : undefined}
        fillPatternScale={image ? { x: (2 * SIZE) / image.width, y: HEX_HEIGHT / image.height } : undefined}
        stroke="#1c1b21"
        strokeWidth={1.5}
      />
      <Line ref={veil} points={CORNERS} closed fill="rgba(28,27,33,0.55)" opacity={dim ? 1 : 0} />
    </Group>
  );
});

/** The legacy ribbon art (hex-title-left/middle/right.webp, 233 px tall), loaded once for every label. */
const RIBBON = {
  left: '/images/hexes/hex-title-left.webp',
  middle: '/images/hexes/hex-title-middle.webp',
  right: '/images/hexes/hex-title-right.webp',
};
type RibbonImages = { left: HTMLImageElement; middle: HTMLImageElement; right: HTMLImageElement };
let ribbonPromise: Promise<RibbonImages> | null = null;
function loadRibbon(): Promise<RibbonImages> {
  const one = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  ribbonPromise ??= Promise.all([one(RIBBON.left), one(RIBBON.middle), one(RIBBON.right)]).then(
    ([left, middle, right]) => ({ left, middle, right }),
  );
  return ribbonPromise;
}

/** The label font is the app's heading font (next/font gives it a generated family name, read from CSS). */
function labelFont(): string {
  if (typeof document === 'undefined') return 'serif';
  return getComputedStyle(document.documentElement).getPropertyValue('--font-display-cyr').trim() || 'serif';
}

let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(text: string, font: string): number {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return text.length * 6.5;
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

const LABEL_SIZE = 11;
const RIBBON_H = HEX_HEIGHT * 0.42;
/** Below this zoom level names would only add clutter, so they are hidden. */
const LABEL_MIN_SCALE = 0.55;

/**
 * A named hex gets an illustrated ribbon: the caps keep their proportions, only the middle stretches to the text.
 * Labels never listen for pointer events, so they don't get in the way of selecting or panning.
 */
function Label({
  hex,
  settlementName,
  ribbon,
  font,
}: {
  hex: HexDto;
  settlementName: string | null;
  ribbon: RibbonImages | null;
  font: string;
}) {
  const text = hexLabel(hex, settlementName);
  if (!text) return null;
  const { x, y } = axialToPixel(hex, SIZE);
  const shown = text.length > 22 ? `${text.slice(0, 21)}…` : text;
  const tw = Math.ceil(textWidth(shown, `700 ${LABEL_SIZE}px ${font}`));
  const scale = RIBBON_H / 233;
  const capL = ribbon ? ribbon.left.width * scale : 18;
  const capR = ribbon ? ribbon.right.width * scale : 18;
  // The caps' inner edges carry part of the drawing, so the text may overlap them a little.
  const middle = Math.max(tw - (capL + capR) * 0.35, 6);
  const total = capL + middle + capR;
  const left = -total / 2;
  return (
    <Group x={x} y={y + SIZE * 0.62} listening={false}>
      {ribbon ? (
        <>
          <KonvaImage image={ribbon.left} x={left} y={-RIBBON_H / 2} width={capL + 0.5} height={RIBBON_H} />
          <KonvaImage
            image={ribbon.middle}
            x={left + capL}
            y={-RIBBON_H / 2}
            width={middle}
            height={RIBBON_H}
          />
          <KonvaImage
            image={ribbon.right}
            x={left + capL + middle - 0.5}
            y={-RIBBON_H / 2}
            width={capR}
            height={RIBBON_H}
          />
        </>
      ) : (
        <Rect
          x={-tw / 2 - 6}
          y={-9}
          width={tw + 12}
          height={18}
          fill="#fbfaf7"
          stroke="#1c1b21"
          strokeWidth={1}
        />
      )}
      <Text
        text={shown}
        x={-tw / 2 - 2}
        y={-LABEL_SIZE / 2 - 1}
        width={tw + 4}
        align="center"
        fontSize={LABEL_SIZE}
        fontFamily={font}
        fontStyle="bold"
        fill="#2a2620"
        wrap="none"
      />
    </Group>
  );
}

/** Loads map images by URL (same origin, so the session cookie authorises them). */
function useLoadedImages(urls: string[]) {
  const [loaded, setLoaded] = useState<Record<string, HTMLImageElement>>({});
  const key = urls.join('|');
  useEffect(() => {
    let alive = true;
    for (const url of key ? key.split('|') : []) {
      const img = new window.Image();
      img.onload = () => alive && setLoaded((prev) => (prev[url] ? prev : { ...prev, [url]: img }));
      img.src = url;
    }
    return () => {
      alive = false;
    };
  }, [key]);
  return loaded;
}

function MapObjectShape({
  obj,
  image,
  selected,
  draggable,
  onSelect,
  onMove,
}: {
  obj: MapObjectDto;
  image: HTMLImageElement | undefined;
  selected: boolean;
  draggable: boolean;
  onSelect: () => void;
  onMove: (x: number, y: number) => void;
}) {
  const hiddenFromPlayers = obj.visibility === 'gm';
  const common = {
    x: obj.x * SIZE,
    y: obj.y * SIZE,
    draggable,
    opacity: hiddenFromPlayers ? 0.65 : 1,
    onClick: (e: Konva.KonvaEventObject<MouseEvent>) => {
      e.cancelBubble = true;
      onSelect();
    },
    onTap: (e: Konva.KonvaEventObject<Event>) => {
      e.cancelBubble = true;
      onSelect();
    },
    onDragStart: (e: Konva.KonvaEventObject<DragEvent>) => {
      e.cancelBubble = true;
    },
    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
      e.cancelBubble = true;
      onMove(e.target.x() / SIZE, e.target.y() / SIZE);
    },
  };
  if (obj.kind === 'image' && obj.image) {
    const w = obj.image.width * SIZE;
    const h = obj.image.height * SIZE;
    return (
      <Group {...common}>
        {image ? (
          <KonvaImage image={image} x={-w / 2} y={-h / 2} width={w} height={h} />
        ) : (
          <Rect x={-w / 2} y={-h / 2} width={w} height={h} fill="rgba(251,250,247,0.4)" />
        )}
        <Rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          stroke={selected ? '#b0281d' : hiddenFromPlayers ? '#fbfaf7' : undefined}
          strokeWidth={selected ? 4 : 1.5}
          dash={hiddenFromPlayers ? [6, 4] : undefined}
        />
      </Group>
    );
  }
  const style = MARKER_STYLE[obj.icon ?? 'pin'];
  return (
    <Group {...common}>
      <Circle
        radius={14}
        fill={style.colour}
        stroke={selected ? '#fbfaf7' : '#1c1b21'}
        strokeWidth={selected ? 4 : 2}
        dash={hiddenFromPlayers ? [4, 3] : undefined}
      />
      <Text
        text={style.symbol}
        x={-14}
        y={-8}
        width={28}
        align="center"
        fontSize={16}
        fill="#fbfaf7"
        listening={false}
      />
      {obj.label ? (
        <Group y={18} listening={false}>
          <Rect
            x={-Math.max(30, obj.label.length * 3.4 + 8)}
            y={0}
            width={Math.max(60, obj.label.length * 6.8 + 16)}
            height={16}
            cornerRadius={3}
            fill="#1c1b21"
            opacity={0.85}
          />
          <Text
            text={obj.label}
            x={-Math.max(30, obj.label.length * 3.4 + 8)}
            y={3}
            width={Math.max(60, obj.label.length * 6.8 + 16)}
            align="center"
            fontSize={10}
            fill="#fbfaf7"
          />
        </Group>
      ) : null}
    </Group>
  );
}

const TOKEN_R = 11;
const PARTY_Y = -SIZE * 0.15;

/**
 * Where each token is drawn. Mice with the party are ringed round it, relative to the party's centre (they ride in
 * its group and walk with it); split-off mice stand where they are, in world pixels.
 */
function tokenSpots(tokens: MapTokenDto[]) {
  const withParty = tokens.filter((t) => !t.position);
  const riding = new Map<string, { x: number; y: number }>();
  withParty.forEach((t, i) => {
    const angle = ((-90 + (i * 360) / Math.max(withParty.length, 1)) * Math.PI) / 180;
    riding.set(t.characterId, { x: Math.cos(angle) * 29, y: PARTY_Y + Math.sin(angle) * 29 });
  });
  const standing = new Map<string, { x: number; y: number }>();
  for (const t of tokens)
    if (t.position) standing.set(t.characterId, { x: t.position.x * SIZE, y: t.position.y * SIZE });
  return { riding, standing };
}

function TokenShape({
  token,
  at,
  origin = { x: 0, y: 0 },
  image,
  draggable,
  showName,
  font,
  onDrop,
}: {
  token: MapTokenDto;
  at: { x: number; y: number };
  /** World position of the group the token is drawn in (the party, for mice riding with it). */
  origin?: { x: number; y: number };
  image: HTMLImageElement | undefined;
  draggable: boolean;
  showName: boolean;
  font: string;
  /** World position in hex units where the token was let go. */
  onDrop: (x: number, y: number) => void;
}) {
  return (
    <Group
      x={at.x}
      y={at.y}
      draggable={draggable}
      onDragStart={(e) => {
        e.cancelBubble = true;
        e.target.moveToTop();
      }}
      onDragEnd={(e) => {
        e.cancelBubble = true;
        const node = e.target;
        const x = (node.x() + origin.x) / SIZE;
        const y = (node.y() + origin.y) / SIZE;
        // Snap back; the page draws it at the new spot once the move is accepted.
        node.position(at);
        onDrop(x, y);
      }}
      onMouseEnter={(e) => {
        if (draggable) e.target.getStage()!.container().style.cursor = 'move';
      }}
      onMouseLeave={(e) => {
        e.target.getStage()!.container().style.cursor = '';
      }}
    >
      <Group clipFunc={(ctx) => ctx.arc(0, 0, TOKEN_R, 0, Math.PI * 2)}>
        <Circle radius={TOKEN_R} fill="#f3dcbd" />
        {image ? (
          // Portraits are 4:5; show the upper part, where the face usually is.
          <KonvaImage
            image={image}
            x={-TOKEN_R}
            y={-TOKEN_R * 1.1}
            width={TOKEN_R * 2}
            height={TOKEN_R * 2.5}
          />
        ) : (
          <Text
            text={token.name.slice(0, 1).toUpperCase()}
            x={-TOKEN_R}
            y={-7}
            width={TOKEN_R * 2}
            align="center"
            fontSize={14}
            fontFamily={font}
            fill="#1c1b21"
          />
        )}
      </Group>
      <Circle radius={TOKEN_R} stroke="#1c1b21" strokeWidth={2} />
      {showName ? (
        <Text
          text={token.name}
          x={-50}
          y={TOKEN_R + 3}
          width={100}
          align="center"
          fontSize={10}
          fontStyle="bold"
          fill="#1c1b21"
          stroke="#fbfaf7"
          strokeWidth={3}
          fillAfterStrokeEnabled
          listening={false}
        />
      ) : null}
    </Group>
  );
}

/** Two expanding rings and the pinger's name, the same size on screen at any zoom. */
function PingRipple({ ping, scale }: { ping: ActivePing; scale: number }) {
  const ringA = useRef<Konva.Circle>(null);
  const ringB = useRef<Konva.Circle>(null);
  const colour = pingColour(ping.userId);
  useEffect(() => {
    const a = ringA.current;
    const b = ringB.current;
    if (!a || !b) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      a.radius(22);
      b.visible(false);
      a.getLayer()?.batchDraw();
      return;
    }
    const anim = new Konva.Animation(() => {
      const t = Math.min(1, (performance.now() - ping.at) / PING_MS);
      for (const [ring, offset] of [
        [a, 0],
        [b, 0.5],
      ] as const) {
        const p = (t * 2 + offset) % 1;
        ring.radius(6 + p * 38);
        ring.opacity((1 - p) * (1 - t * 0.6));
      }
    }, a.getLayer());
    anim.start();
    return () => {
      anim.stop();
    };
  }, [ping.at]);
  return (
    <Group x={ping.x * SIZE} y={ping.y * SIZE} scaleX={1 / scale} scaleY={1 / scale}>
      <Circle ref={ringA} radius={6} stroke={colour} strokeWidth={4} />
      <Circle ref={ringB} radius={6} stroke={colour} strokeWidth={3} />
      <Circle radius={5} fill={colour} stroke="#fbfaf7" strokeWidth={1.5} />
      {ping.name ? (
        <Text
          text={ping.name}
          x={-70}
          y={-34}
          width={140}
          align="center"
          fontSize={13}
          fontStyle="bold"
          fill={colour}
          stroke="#fbfaf7"
          strokeWidth={3}
          fillAfterStrokeEnabled
        />
      ) : null}
    </Group>
  );
}

export function HexCanvas({
  hexes,
  settlementNames,
  isGm,
  tool,
  selected,
  onSelect,
  onAdd,
  onReveal,
  objects,
  selectedObjectId,
  onSelectObject,
  onPlaceMarker,
  onMoveObject,
  party,
  route,
  onExportReady,
  tokens = [],
  tokensDraggable = false,
  onMoveToken,
  pings = [],
  onPing,
}: {
  hexes: HexDto[];
  settlementNames: Map<string, string>;
  isGm: boolean;
  tool: MapTool;
  selected: Axial | null;
  onSelect: (hex: Axial | null) => void;
  onAdd: (hex: Axial) => void;
  /** Reveal brush: toggles a batch of hexes to the opposite of the first hex's state. */
  onReveal: (hexes: Axial[], revealed: boolean) => void;
  /** Markers and images (positions in hex units). */
  objects: MapObjectDto[];
  selectedObjectId: string | null;
  onSelectObject: (id: string | null) => void;
  /** Marker tool: place at a position in hex units. */
  onPlaceMarker: (x: number, y: number) => void;
  onMoveObject: (id: string, x: number, y: number) => void;
  /** The party's hex (TRAVEL-1). */
  party: Axial | null;
  /** Planned route from the party, including its start, to draw on the map. */
  route: Axial[];
  /** Receives a function that renders the whole map to a PNG data URL (B-060). */
  onExportReady?: (exportPng: () => string | null) => void;
  /** Mice on the map (docs/design/tabletop.md). */
  tokens?: MapTokenDto[];
  /** Let the viewer drag the tokens they may move (not on the shared screen). */
  tokensDraggable?: boolean;
  /** A mouse was dropped on a hex (`position`) or back on the party (`null`). */
  onMoveToken?: (characterId: string, position: { x: number; y: number } | null) => void;
  pings?: ActivePing[];
  /** Ping tool or Alt-click: a position in hex units. */
  onPing?: (x: number, y: number) => void;
}) {
  const t = useT(map);
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const [ribbon, setRibbon] = useState<RibbonImages | null>(null);
  const [font, setFont] = useState('serif');
  useEffect(() => {
    let alive = true;
    // Wait for the web font so text measures and draws in it, then load the ribbon art.
    void document.fonts.ready.then(() => alive && setFont(labelFont()));
    loadRibbon().then(
      (images) => alive && setRibbon(images),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);
  const [hover, setHover] = useState<string | null>(null);
  const brush = useRef<{ target: boolean; keys: Set<string> } | null>(null);
  const [brushView, setBrushView] = useState<{ target: boolean; keys: string[] } | null>(null);
  const tiles = useTileImages();
  const imageUrls = useMemo(
    () => [
      ...objects.flatMap((o) => (o.image ? [o.image.url] : [])),
      ...tokens.flatMap((tk) => (tk.portraitUrl ? [tk.portraitUrl] : [])),
    ],
    [objects, tokens],
  );
  const spots = useMemo(() => tokenSpots(tokens), [tokens]);
  // When the map was first drawn: hexes that mount later are new to the viewer and fade in.
  const [bornAt, setBornAt] = useState(0);
  // The party walks from hex to hex: its group (with the mice riding along) glides to the new spot.
  const partyGroup = useRef<Konva.Group>(null);
  const partyAt = party ? axialToPixel(party, SIZE) : null;
  const lastParty = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const node = partyGroup.current;
    const from = lastParty.current;
    lastParty.current = partyAt;
    if (!node || !from || !partyAt || (from.x === partyAt.x && from.y === partyAt.y) || reducedMotion())
      return;
    const hexes = Math.hypot(partyAt.x - from.x, partyAt.y - from.y) / HEX_HEIGHT;
    node.position(from);
    const tween = new Konva.Tween({
      node,
      x: partyAt.x,
      y: partyAt.y,
      duration: Math.min(1.4, 0.45 + hexes * 0.35),
      easing: Konva.Easings.EaseInOut,
    });
    tween.play();
    return () => {
      tween.destroy();
      node.position(partyAt);
    };
  }, [partyAt?.x, partyAt?.y]); // eslint-disable-line react-hooks/exhaustive-deps
  const images = useLoadedImages(imageUrls);

  const byKey = useMemo(() => new Map(hexes.map((h) => [hexKey(h), h])), [hexes]);
  // Players see a faint ring of "unexplored" hexes around what they know; it reveals nothing the GM hasn't.
  const fringe = useMemo(() => frontier(hexes), [hexes]);

  // Latest hexes for the first-measure fit below (read in a ResizeObserver callback, not during render).
  const hexesRef = useRef(hexes);
  useEffect(() => {
    hexesRef.current = hexes;
  }, [hexes]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let fitted = false;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize({ width, height });
      if (!fitted && width > 0) {
        fitted = true;
        setBornAt(performance.now());
        setView(fitView(hexesRef.current, width, height));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const pointerHex = (): Axial | null => {
    const stage = stageRef.current;
    const pos = stage?.getPointerPosition();
    if (!stage || !pos) return null;
    return pixelToAxial((pos.x - stage.x()) / stage.scaleX(), (pos.y - stage.y()) / stage.scaleY(), SIZE);
  };

  const zoomBy = (factor: number, around?: { x: number; y: number }) => {
    setView((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
      const p = around ?? { x: size.width / 2, y: size.height / 2 };
      const world = { x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale };
      return { scale, x: p.x - world.x * scale, y: p.y - world.y * scale };
    });
  };

  const fit = () => setView(fitView(hexes, size.width, size.height));

  // PNG export: fit every hex into the frame, render at 2×, then put the view back.
  useEffect(() => {
    onExportReady?.(() => {
      const stage = stageRef.current;
      if (!stage || !size.width) return null;
      const before = { x: stage.x(), y: stage.y(), scale: stage.scaleX() };
      const v = fitView(hexes, size.width, size.height);
      stage.position({ x: v.x, y: v.y });
      stage.scale({ x: v.scale, y: v.scale });
      // Paint a paper background behind the map so the PNG isn't transparent.
      const drawn = stage.toCanvas({ pixelRatio: 2 });
      const out = document.createElement('canvas');
      out.width = drawn.width;
      out.height = drawn.height;
      const g = out.getContext('2d')!;
      g.fillStyle = '#ece3cf';
      g.fillRect(0, 0, out.width, out.height);
      g.drawImage(drawn, 0, 0);
      const url = out.toDataURL('image/png');
      stage.position({ x: before.x, y: before.y });
      stage.scale({ x: before.scale, y: before.scale });
      stage.batchDraw();
      return url;
    });
  }, [onExportReady, hexes, size.width, size.height]);

  const handleDown = () => {
    if (tool !== 'reveal' || !isGm) return;
    const h = pointerHex();
    const hex = h && byKey.get(hexKey(h));
    if (!hex) return;
    brush.current = { target: !hex.revealed, keys: new Set([hexKey(hex)]) };
    setBrushView({ target: brush.current.target, keys: [...brush.current.keys] });
  };

  const handleMove = () => {
    const h = pointerHex();
    const key = h ? hexKey(h) : null;
    setHover((prev) => (prev === key ? prev : key));
    if (brush.current && key && byKey.has(key) && !brush.current.keys.has(key)) {
      brush.current.keys.add(key);
      setBrushView({ target: brush.current.target, keys: [...brush.current.keys] });
    }
  };

  const handleUp = () => {
    const b = brush.current;
    if (!b) return;
    brush.current = null;
    setBrushView(null);
    const changed = [...b.keys].map((k) => byKey.get(k)!).filter((h) => h.revealed !== b.target);
    if (changed.length)
      onReveal(
        changed.map(({ q, r }) => ({ q, r })),
        b.target,
      );
  };

  const worldPointer = () => {
    const stage = stageRef.current;
    const pos = stage?.getPointerPosition();
    if (!stage || !pos) return null;
    return {
      x: (pos.x - stage.x()) / stage.scaleX() / SIZE,
      y: (pos.y - stage.y()) / stage.scaleY() / SIZE,
    };
  };

  const dropToken = (token: MapTokenDto, x: number, y: number) => {
    const h = pixelToAxial(x, y, 1);
    const onParty = party && hexKey(party) === hexKey(h);
    if (onParty) {
      if (token.position) onMoveToken?.(token.characterId, null);
      return;
    }
    // Only onto hexes this viewer can see (players receive revealed hexes only); otherwise it snaps back.
    if (byKey.has(hexKey(h))) onMoveToken?.(token.characterId, { x, y });
  };

  const handleClick = (e?: Konva.KonvaEventObject<MouseEvent | TouchEvent | Event>) => {
    if (onPing && (tool === 'ping' || (e?.evt as MouseEvent | undefined)?.altKey)) {
      const p = worldPointer();
      if (p) onPing(p.x, p.y);
      return;
    }
    if (tool === 'reveal') return;
    if (tool === 'marker' && isGm) {
      const stage = stageRef.current;
      const pos = stage?.getPointerPosition();
      if (stage && pos)
        onPlaceMarker(
          (pos.x - stage.x()) / stage.scaleX() / SIZE,
          (pos.y - stage.y()) / stage.scaleY() / SIZE,
        );
      return;
    }
    onSelectObject(null);
    const h = pointerHex();
    if (!h) return;
    const key = hexKey(h);
    if (tool === 'add' && isGm) {
      if (!byKey.has(key) && (hexes.length === 0 || fringe.some((f) => hexKey(f) === key))) onAdd(h);
      else if (byKey.has(key)) onSelect(h);
      return;
    }
    onSelect(byKey.has(key) ? h : null);
  };

  const selectedKey = selected ? hexKey(selected) : null;
  const ghostHexes: Axial[] = isGm && tool === 'add' ? (hexes.length ? fringe : [{ q: 0, r: 0 }]) : [];

  return (
    <div className="relative h-[60vh] min-h-80 overflow-hidden rounded-[var(--radius-card)] border border-rule bg-paper-sunken lg:h-[calc(100vh-14rem)]">
      <div
        ref={containerRef}
        className="absolute inset-0"
        style={{ cursor: tool === 'select' ? 'grab' : 'crosshair', touchAction: 'none' }}
      >
        <p className="sr-only" aria-live="polite">
          {pings.length ? t('pingFrom', { name: pings.at(-1)!.name }) : ''}
        </p>
        {size.width > 0 ? (
          <Stage
            ref={stageRef}
            width={size.width}
            height={size.height}
            x={view.x}
            y={view.y}
            scaleX={view.scale}
            scaleY={view.scale}
            draggable={tool !== 'reveal'}
            onDragEnd={(e) => {
              if (e.target === stageRef.current) setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() }));
            }}
            onWheel={(e) => {
              e.evt.preventDefault();
              const pos = stageRef.current?.getPointerPosition();
              zoomBy(e.evt.deltaY < 0 ? 1.1 : 1 / 1.1, pos ?? undefined);
            }}
            onMouseDown={handleDown}
            onTouchStart={handleDown}
            onMouseMove={handleMove}
            onTouchMove={handleMove}
            onMouseUp={handleUp}
            onTouchEnd={handleUp}
            onMouseLeave={() => {
              setHover(null);
              handleUp();
            }}
            onClick={handleClick}
            onTap={handleClick}
          >
            <Layer listening={false}>
              {!isGm
                ? fringe.map((f) => {
                    const { x, y } = axialToPixel(f, SIZE);
                    return (
                      <Line
                        key={hexKey(f)}
                        x={x}
                        y={y}
                        points={CORNERS}
                        closed
                        fill="rgba(107,93,75,0.12)"
                        stroke="rgba(107,93,75,0.35)"
                        dash={[4, 4]}
                      />
                    );
                  })
                : null}
              {hexes.map((h) => (
                <HexShape
                  key={hexKey(h)}
                  hex={h}
                  image={tiles[h.terrain]}
                  dim={isGm && !h.revealed}
                  bornAt={bornAt}
                />
              ))}
            </Layer>
            <Layer listening={false}>
              {ghostHexes.map((g) => {
                const { x, y } = axialToPixel(g, SIZE);
                const hot = hover === hexKey(g);
                return (
                  <Group key={hexKey(g)} x={x} y={y}>
                    <Line
                      points={CORNERS}
                      closed
                      stroke="#b0281d"
                      strokeWidth={hot ? 3 : 1.5}
                      dash={[6, 5]}
                      fill={hot ? 'rgba(140,59,42,0.15)' : undefined}
                    />
                    <Text text="+" x={-8} y={-11} width={16} align="center" fontSize={22} fill="#b0281d" />
                  </Group>
                );
              })}
              {(brushView?.keys ?? []).map((k) => {
                const h = byKey.get(k);
                if (!h) return null;
                const { x, y } = axialToPixel(h, SIZE);
                return (
                  <Line
                    key={`brush-${k}`}
                    x={x}
                    y={y}
                    points={CORNERS}
                    closed
                    fill={brushView?.target ? 'rgba(251,250,247,0.35)' : 'rgba(28,27,33,0.45)'}
                  />
                );
              })}
              {hover && byKey.has(hover) && hover !== selectedKey
                ? (() => {
                    const { x, y } = axialToPixel(byKey.get(hover)!, SIZE);
                    return <Line x={x} y={y} points={CORNERS} closed stroke="#fbfaf7" strokeWidth={2} />;
                  })()
                : null}
              {selectedKey && byKey.has(selectedKey)
                ? (() => {
                    const { x, y } = axialToPixel(byKey.get(selectedKey)!, SIZE);
                    return <Line x={x} y={y} points={CORNERS} closed stroke="#b0281d" strokeWidth={4} />;
                  })()
                : null}
              {view.scale >= LABEL_MIN_SCALE
                ? hexes.map((h) => (
                    <Label
                      key={`label-${hexKey(h)}`}
                      hex={h}
                      settlementName={h.settlementId ? (settlementNames.get(h.settlementId) ?? null) : null}
                      ribbon={ribbon}
                      font={font}
                    />
                  ))
                : null}
            </Layer>
            <Layer>
              {/* Images under markers, whatever order they were added in. */}
              {[...objects]
                .sort((a, b) => Number(a.kind === 'marker') - Number(b.kind === 'marker'))
                .map((o) => (
                  <MapObjectShape
                    key={o.id}
                    obj={o}
                    image={o.image ? images[o.image.url] : undefined}
                    selected={o.id === selectedObjectId}
                    draggable={isGm && tool === 'select'}
                    onSelect={() => onSelectObject(o.id)}
                    onMove={(x, y) => onMoveObject(o.id, x, y)}
                  />
                ))}
            </Layer>
            {/* Travel on top: difficult marks, the planned route and the party. */}
            <Layer listening={false}>
              {hexes
                .filter((h) => h.difficult)
                .map((h) => {
                  const { x, y } = axialToPixel(h, SIZE);
                  return (
                    <Text
                      key={`difficult-${hexKey(h)}`}
                      x={x - SIZE * 0.5}
                      y={y - SIZE * 0.72}
                      text="▲▲"
                      fontSize={10}
                      fill="#fbfaf7"
                      stroke="#1c1b21"
                      strokeWidth={0.4}
                    />
                  );
                })}
              {route.length > 1 ? (
                <Line
                  points={route.flatMap((h) => {
                    const { x, y } = axialToPixel(h, SIZE);
                    return [x, y];
                  })}
                  stroke="#b0281d"
                  strokeWidth={4}
                  dash={[10, 6]}
                  lineCap="round"
                  lineJoin="round"
                  opacity={0.85}
                />
              ) : null}
            </Layer>
            <Layer>
              {partyAt ? (
                <Group ref={partyGroup} x={partyAt.x} y={partyAt.y}>
                  <Group y={PARTY_Y} listening={false}>
                    <Circle radius={17} fill="#fbfaf7" stroke="#4f6b3a" strokeWidth={4} />
                    <Text text="🐭" x={-12} y={-11} width={24} align="center" fontSize={18} />
                  </Group>
                  {tokens.map((tk) => {
                    const at = spots.riding.get(tk.characterId);
                    if (!at) return null;
                    return (
                      <TokenShape
                        key={tk.characterId}
                        token={tk}
                        at={at}
                        origin={partyAt}
                        image={tk.portraitUrl ? images[tk.portraitUrl] : undefined}
                        draggable={tokensDraggable && tk.canMove && tool === 'select'}
                        showName={false}
                        font={font}
                        onDrop={(x, y) => dropToken(tk, x, y)}
                      />
                    );
                  })}
                </Group>
              ) : null}
              {tokens.map((tk) => {
                const at = spots.standing.get(tk.characterId);
                if (!at) return null;
                return (
                  <TokenShape
                    key={tk.characterId}
                    token={tk}
                    at={at}
                    image={tk.portraitUrl ? images[tk.portraitUrl] : undefined}
                    draggable={tokensDraggable && tk.canMove && tool === 'select'}
                    showName={tk.position !== null && view.scale >= LABEL_MIN_SCALE}
                    font={font}
                    onDrop={(x, y) => dropToken(tk, x, y)}
                  />
                );
              })}
            </Layer>
            <Layer listening={false}>
              {pings.map((p) => (
                <PingRipple key={p.pingId} ping={p} scale={view.scale} />
              ))}
            </Layer>
          </Stage>
        ) : null}
      </div>
      <div className="absolute bottom-3 right-3 flex flex-col gap-1">
        {[
          { label: '+', title: t('zoomIn'), act: () => zoomBy(1.25) },
          { label: '−', title: t('zoomOut'), act: () => zoomBy(1 / 1.25) },
          { label: '⤢', title: t('fitMap'), act: fit },
        ].map((b) => (
          <button
            key={b.title}
            type="button"
            title={b.title}
            aria-label={b.title}
            onClick={b.act}
            className="h-9 w-9 rounded-[var(--radius-card)] border border-rule bg-paper-raised text-lg text-ink shadow-[var(--shadow-card)] hover:bg-paper-sunken"
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  );
}
