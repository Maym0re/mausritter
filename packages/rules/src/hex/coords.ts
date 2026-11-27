/**
 * Axial hex coordinates (q, r), flat-top layout. s = -q - r is derived, never stored.
 * Reference: the standard cube/axial formulas (redblobgames). Pure and fully tested.
 */
export type Axial = { readonly q: number; readonly r: number };

export const hexKey = (h: Axial) => `${h.q},${h.r}`;

export function parseHexKey(key: string): Axial {
  const [q, r] = key.split(',').map(Number);
  if (!Number.isInteger(q) || !Number.isInteger(r)) throw new RangeError(`Bad hex key "${key}"`);
  return { q: q!, r: r! };
}

const DIRECTIONS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function neighbours(h: Axial): Axial[] {
  return DIRECTIONS.map((d) => ({ q: h.q + d.q, r: h.r + d.r }));
}

export function hexDistance(a: Axial, b: Axial): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** All hexes within `radius` of the origin (a hexagon-shaped map). */
export function hexagon(radius: number): Axial[] {
  const out: Axial[] = [];
  for (let q = -radius; q <= radius; q++) {
    for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) out.push({ q, r });
  }
  return out;
}

/**
 * A cols × rows "rectangle" of flat-top hexes (odd-q offset columns), centred on (0, 0) for odd sizes.
 * SRD "Making a hexcrawl": start with a 5×5 map of one-mile hexes, settlement in the centre.
 */
export function rectangle(cols: number, rows: number): Axial[] {
  const out: Axial[] = [];
  const c0 = Math.floor(cols / 2);
  const r0 = Math.floor(rows / 2);
  for (let col = 0; col < cols; col++) {
    for (let row = 0; row < rows; row++) {
      const x = col - c0;
      const y = row - r0;
      // odd-q offset → axial, with the centre column even so (0,0) maps to (0,0)
      const q = x;
      const r = y - (x - (x & 1)) / 2;
      out.push({ q, r });
    }
  }
  return out;
}

/** Unoccupied neighbours of a set of hexes: where the map can grow ("add hex" mode). */
export function frontier(occupied: Iterable<Axial>): Axial[] {
  const taken = new Set([...occupied].map(hexKey));
  const out = new Map<string, Axial>();
  for (const key of taken) {
    for (const n of neighbours(parseHexKey(key))) {
      const k = hexKey(n);
      if (!taken.has(k)) out.set(k, n);
    }
  }
  return [...out.values()];
}

/** Flat-top axial → pixel centre for hexes of circumradius `size`. */
export function axialToPixel(h: Axial, size: number): { x: number; y: number } {
  return { x: size * 1.5 * h.q, y: size * Math.sqrt(3) * (h.r + h.q / 2) };
}

/** Pixel → nearest axial hex (cube rounding). */
export function pixelToAxial(x: number, y: number, size: number): Axial {
  const q = ((2 / 3) * x) / size;
  const r = ((-1 / 3) * x + (Math.sqrt(3) / 3) * y) / size;
  return roundAxial(q, r);
}

export function roundAxial(qf: number, rf: number): Axial {
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);
  const dq = Math.abs(q - qf);
  const dr = Math.abs(r - rf);
  const ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q: q + 0, r: r + 0 }; // +0 normalises -0
}

/** Corner points of a flat-top hex centred at (0,0), as a flat [x0,y0,x1,y1,…] array for canvas lines. */
export function hexCorners(size: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i);
    pts.push(size * Math.cos(a), size * Math.sin(a));
  }
  return pts;
}
