# 0010 — Konva (react-konva) for the hexcrawl map canvas

**Status:** Accepted

## Context

The hexcrawl map needs pan, zoom around the pointer, tile images clipped to hexes, overlays (selection, fog, add-hex ghosts) and a reveal brush. The old app already drew its map with react-konva and the plan ([05](../rebuild/05-strategy-and-architecture.md), [07 §2.5](../rebuild/07-maps-and-generation.md)) chose to port those pieces rather than switch libraries.

## Decision

`apps/web` depends on `konva` and `react-konva`. The canvas lives in `features/map/hex-canvas.tsx`, loaded with `next/dynamic` (`ssr: false`) because Konva needs the DOM. One closed `Line` per hex with the terrain tile as a pattern fill (no per-hex clip groups); hexes are memoised so panning and hovering don't redraw terrain. Hex geometry (axial ↔ pixel, corners, frontier) comes from `@mausritter/rules`, not from the renderer. A "Hex list" view is the accessible alternative to the canvas.

## Consequences

About 1 MB of extra client JavaScript, only on the map route. If Konva proves slow on phones, a read-only SVG renderer for players is the fallback (07 §2.5, P2).
