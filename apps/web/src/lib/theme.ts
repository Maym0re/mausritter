/** Theme choice (docs/design/README.md): 'system' follows prefers-color-scheme; the others pin a theme. */
export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_COOKIE = 'burrow-theme';

export const parseTheme = (v: unknown): Theme =>
  typeof v === 'string' && (THEMES as readonly string[]).includes(v) ? (v as Theme) : 'system';
