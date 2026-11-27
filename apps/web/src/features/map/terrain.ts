import type { HexDto } from '@mausritter/contracts';

/** Display names and art for the SRD hex types (HEX-1). Colours are the fallback while tiles load. */
export const TERRAIN_STYLE: Record<HexDto['terrain'], { label: string; colour: string; tile: string }> = {
  countryside: { label: 'Countryside', colour: '#b9c47a', tile: '/images/hexes/hex-vilage.webp' },
  forest: { label: 'Forest', colour: '#5f7d45', tile: '/images/hexes/hex-forest.webp' },
  river: { label: 'River', colour: '#7fa6b8', tile: '/images/hexes/hex-river.webp' },
  'human-town': { label: 'Human town', colour: '#a99a86', tile: '/images/hexes/hex-city.webp' },
};

/** The hex's display label: custom name, then settlement name. Landmarks stay in the inspector to keep the map calm. */
export function hexLabel(hex: Pick<HexDto, 'name'>, settlementName: string | null): string | null {
  return hex.name ?? settlementName;
}
