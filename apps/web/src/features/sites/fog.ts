import { FOG_COLS, FOG_MAX_ROWS, MAP_QUOTAS } from '@mausritter/contracts';

/**
 * Fog of war on a location map: a grid of FOG_COLS columns, one character per cell ('1' hidden, '0' clear).
 * Positions are fractions of the picture. The GM's browser renders the picture with the fog painted in, and that
 * copy is all players receive (docs/design/tabletop.md).
 */

type Point = { x: number; y: number };

/** How far around a room its reveal clears the fog, as a fraction of the picture's width. */
export const REVEAL_RADIUS = 0.12;
/** Brush radius in cells. */
export const BRUSH_CELLS = 1.3;
export const FOG_COLOUR = '#24222b';

export const fogRows = (aspect: number) => Math.min(FOG_MAX_ROWS, Math.max(1, Math.round(FOG_COLS * aspect)));
export const fullFog = (rows: number) => '1'.repeat(FOG_COLS * rows);

export function isFogged(hidden: string, rows: number, at: Point): boolean {
  const col = Math.min(FOG_COLS - 1, Math.max(0, Math.floor(at.x * FOG_COLS)));
  const row = Math.min(rows - 1, Math.max(0, Math.floor(at.y * rows)));
  return hidden[row * FOG_COLS + col] === '1';
}

/** Sets every cell whose centre lies within `radius` cells of `at` (in cell units on both axes). */
function setAround(hidden: string, rows: number, at: Point, radius: number, value: '0' | '1', rx = radius) {
  const cx = at.x * FOG_COLS;
  const cy = at.y * rows;
  const cells = hidden.split('');
  for (let r = Math.max(0, Math.floor(cy - radius)); r <= Math.min(rows - 1, Math.ceil(cy + radius)); r++)
    for (let c = Math.max(0, Math.floor(cx - rx)); c <= Math.min(FOG_COLS - 1, Math.ceil(cx + rx)); c++) {
      const dx = (c + 0.5 - cx) / rx;
      const dy = (r + 0.5 - cy) / radius;
      if (dx * dx + dy * dy <= 1) cells[r * FOG_COLS + c] = value;
    }
  return cells.join('');
}

export const paint = (hidden: string, rows: number, at: Point, value: '0' | '1') =>
  setAround(hidden, rows, at, BRUSH_CELLS, value);

/** Clears a round patch around a room (round on the picture, whatever its shape). */
export function clearAround(hidden: string, rows: number, at: Point, aspect: number) {
  const rx = REVEAL_RADIUS * FOG_COLS;
  return setAround(hidden, rows, at, (REVEAL_RADIUS / aspect) * rows, '0', rx);
}

/** The picture with the fog painted in, as a WebP file small enough to upload. */
export async function renderFogged(imageUrl: string, hidden: string, rows: number): Promise<File> {
  const img = new Image();
  img.src = imageUrl;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const g = canvas.getContext('2d')!;
  g.drawImage(img, 0, 0);
  g.fillStyle = FOG_COLOUR;
  const w = canvas.width / FOG_COLS;
  const h = canvas.height / rows;
  for (let i = 0; i < hidden.length; i++) {
    if (hidden[i] !== '1') continue;
    const c = i % FOG_COLS;
    const r = Math.floor(i / FOG_COLS);
    // A pixel of overlap so no seams show between neighbouring cells.
    g.fillRect(Math.floor(c * w) - 1, Math.floor(r * h) - 1, Math.ceil(w) + 2, Math.ceil(h) + 2);
  }
  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    if (blob && blob.size <= MAP_QUOTAS.imageBytes)
      return new File([blob], 'location-fogged.webp', { type: 'image/webp' });
  }
  throw new Error('The fogged map is too large to upload.');
}
