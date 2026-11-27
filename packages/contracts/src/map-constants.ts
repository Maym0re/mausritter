import { srd } from '@mausritter/rules';

export const TERRAIN_LIST = srd.TERRAINS;
export const SETTLEMENT_SIZES_LIST = srd.SETTLEMENT_SIZES;

/** Map annotations (B-053). Icons are drawn by the app (no third-party art). */
export const MARKER_ICONS = ['pin', 'party', 'danger', 'treasure', 'camp', 'question', 'flag'] as const;
export const OBJECT_VISIBILITIES = ['all', 'gm'] as const;

/** Quotas (ADR 0012). The server enforces them; the UI uses them for hints. */
export const MAP_QUOTAS = {
  markersPerMap: 200,
  imagesPerCampaign: 20,
  imageBytes: 2 * 1024 * 1024,
  campaignImageBytes: 20 * 1024 * 1024,
  imageMaxSide: 4096,
} as const;
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
