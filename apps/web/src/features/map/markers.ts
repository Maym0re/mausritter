import type { MapObjectDto } from '@mausritter/contracts';

type Icon = NonNullable<MapObjectDto['icon']>;

/** Marker icons are drawn by the app (Unicode symbols on a coloured disc), so no third-party art is needed. */
export const MARKER_STYLE: Record<Icon, { label: string; symbol: string; colour: string }> = {
  pin: { label: 'Pin', symbol: '●', colour: '#8c3b2a' },
  party: { label: 'Party', symbol: '★', colour: '#4f6b3a' },
  danger: { label: 'Danger', symbol: '☠', colour: '#a3261b' },
  treasure: { label: 'Treasure', symbol: '◆', colour: '#b8860b' },
  camp: { label: 'Camp', symbol: '▲', colour: '#6b4f2a' },
  question: { label: 'Mystery', symbol: '?', colour: '#3d4a63' },
  flag: { label: 'Flag', symbol: '⚑', colour: '#5a3d63' },
};
