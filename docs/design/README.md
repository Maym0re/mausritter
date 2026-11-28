# Design system

The look of Burrow (UI/UX iteration, 2026-11-28). References: the official site [mausritter.com](https://mausritter.com) (white space, black blackletter, plain text), the printed character sheet, and the landing artwork from the original app. Principle: Mausritter first, generic SaaS second; functional before decorative.

## Colour

Colours come from the landing artwork: ink-black trees, snow-white paper, dusk-violet sky, cream foliage, the red of the campfire. Every component uses semantic tokens (`apps/web/src/app/globals.css`), never raw colours, so both themes apply everywhere.

| Token                            | Light                                      | Dark                                       | Use                                          |
| -------------------------------- | ------------------------------------------ | ------------------------------------------ | -------------------------------------------- |
| `paper`                          | `#fbfaf7`                                  | `#15141b`                                  | page background                              |
| `paper-raised`                   | `#ffffff`                                  | `#1d1c25`                                  | cards, the sheet, inputs                     |
| `paper-sunken`                   | `#f2f0ea`                                  | `#101016`                                  | hover, wells, empty states                   |
| `ink` / `ink-muted`              | `#1c1b21` / `#5c5966`                      | `#eeeae2` / `#aaa6b5`                      | text                                         |
| `rule` / `rule-strong`           | `#e1ded6` / `#1c1b21`                      | `#34313f` / `#eeeae2`                      | hairlines / inked sheet boxes                |
| `accent` (+ `on-accent`)         | `#3d3860`                                  | `#f0d3ab`                                  | primary buttons, links, focus (dusk / cream) |
| `cream`                          | `#f3dcbd`                                  | `#f0d3ab`                                  | drop targets, highlights                     |
| `moss`, `dusk`, `warn`, `danger` | `#3b6a3c`, `#5b5689`, `#8f5600`, `#b0281d` | `#9cc58b`, `#b9b4e3`, `#e8b660`, `#f28b7f` | success, GM, warnings, errors                |

Contrast (WCAG 2.1, measured): every text token is at least **5.7:1** on its backgrounds in both themes (ink 14–17:1, muted 6.5–7.7:1); accent buttons 10.9:1 (light) and 11.9:1 (dark). The white wordmark on the artwork's sky is 3.2:1, which passes for large text only, so only the wordmark sits on the art.

The dark theme is the same scene at night, not an inversion: violet-black paper, snow-white ink, cream as the accent. The map canvas and the ribbon art keep fixed colours because they draw on top of fixed artwork (hex tiles).

## Themes

- `<html data-theme="light|dark">`, or no attribute to follow `prefers-color-scheme`.
- The choice lives in the `burrow-theme` cookie and the server renders the attribute, so there is no flash and no inline script. The header button cycles System → Light → Dark (`apps/web/src/app/theme-switcher.tsx`).

## Typography

| Role                                               | Font                            | Licence     | Notes                                                                                                                                                                  |
| -------------------------------------------------- | ------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wordmark, page titles, big display headings        | **Pirata One**                  | SIL OFL 1.1 | The font of the original app (Google Fonts); a free blackletter in the spirit of the Mausritter wordmark. The official site's commercial font is not used. Latin only. |
| Section headings, labels on the sheet, ribbon text | **Alegreya SC** (500/700)       | SIL OFL 1.1 | Small caps like the printed sheet's labels; also the Cyrillic fallback for Pirata One.                                                                                 |
| Body and dense UI                                  | **Alegreya Sans** (400/500/700) | SIL OFL 1.1 | Latin + Cyrillic.                                                                                                                                                      |

All fonts are self-hosted by `next/font` (downloaded at build time, served from the app, `font-display: swap`). Tokens: `font-display`, `font-heading`, `font-sans`.

## Shapes and components

- Thin borders, square-ish corners (2–4 px), no shadows or gradients. Inked boxes (`border-rule-strong/70`) where the printed sheet has boxes: scores, inventory slots, the sheet frame.
- Badges are small square tags. Buttons: primary (accent), secondary (outlined), ghost, danger.
- Modal dialogs use `Dialog` from `shared/ui` (the native `<dialog>`: focus is trapped and returned, Escape or a backdrop click closes it). They are for things the table must notice, such as the GM's encounter card. There are no floating or draggable windows.
- Focus is always visible (2 px accent outline). `prefers-reduced-motion` turns off transitions and the parallax.

## The landing page

- The original six-layer illustration (made for the project by the owner's family; files `apps/web/public/images/parallax/Mouse1–6.png`, copied unchanged from the legacy app) is the full-width hero. The layers move at different speeds on scroll and very slightly with a fine pointer; one rAF loop with transforms only, paused off-screen; off for reduced motion. On phones the scene keeps its proportions and is cropped at the sides around the mice. `next/image` serves resized WebP/AVIF.
- Below it: what the app is, entry points for GMs and for players (paste an invite link), the demo, and three previews (sheet, map, table) drawn with the real tokens. A signed-in visitor gets a "welcome back" link to their campaigns.

## The character sheet

Arranged like the printed sheet: name, identity (background, birthsign, coat, physical detail) and portrait on top; one strip of scores (STR/DEX/WIL with a save button each, HP, pips, level with grit, XP); the inventory full width, with paws / body / pack blocks side by side and how quickly items come to hand under each. Every number on the scores strip can be edited in place (click, type, Enter; Escape cancels). Play controls (harm and healing, spells, hirelings) and notes follow below. Drag and drop shows where the dragged item fits; clicking an item opens the same actions as a menu (keyboard and screen-reader friendly).

## Map labels

Named hexes get the original illustrated ribbon (`hex-title-left/middle/right.webp`): the caps keep their proportions, only the middle stretches to the text; text in Alegreya SC. Labels don't listen to pointer events and are hidden when zoomed far out (below 0.55×), which keeps dense maps readable. Only named hexes and settlements get labels.

Related: [portraits](portraits.md), [tabletop exploration](tabletop.md), [i18n](../adr/0014-i18n.md).

## Screenshots

Captured from a production build of the demo campaign with Playwright (2026-11-28), in `docs/design/screenshots/`: landing (desktop light, phone dark), character sheet (desktop light and dark, phone), map with ribbon labels, table (desktop dark, tablet light), campaign page and the shared screen.
