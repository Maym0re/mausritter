# 07 — Map and procedural generation strategy

## 1. Current implementation, evaluated

| Aspect | Today | Assessment |
|---|---|---|
| Representation | `HexCell(q, r, s)` rows; sparse set grown from the centre | ✅ Sparse axial storage is right for a hexcrawl that "expands as explored" (SRD). `s` is redundant. |
| Orientation / layout | Flat-top, radius 35 px, `honeycomb-grid` for axial→pixel | ✅ Fine. The library is only used for one conversion. |
| Rendering | react-konva; per hex a `Group` + clip function + tile image + transparent `RegularPolygon`; labels on hover; markers and images on separate layers | 🟡 Works for tens of hexes. Per-hex clip groups and full-layer re-renders on hover won't scale to hundreds [Risk, unmeasured]. |
| Terrain generation | d6 hex type ✅; d20 landmark only for 2 of 4 types ⚠️; landmark details mis-distributed ⚠️; 20 % settlement chance (House) | Needs a correct table engine |
| Settlement generation | Partly correct (size ✅, governance ⚠️, d20 tables truncated) | Same |
| Seeded generation | None (`Math.random`) | Not reproducible or testable |
| Manual editing | Floating window with selects; add-hex frontier mode; delete | 🟡 Good ideas, buggy persistence (audit H4) |
| Persistence | Cell upserts; generated content partly not persisted | ⚠️ |
| Visibility | `isRevealed` flag, not enforced; GM notes sent to players | ⚠️ Security-relevant (H1) |
| Annotations | Up to 20 markers; images as base64 rows (≤ 2 MB each, 10 MB per map client-side) | 🟡 Keep the feature, change storage |
| Import / export | None | ❌ |

## 2. Target design

### 2.1 Module split

```mermaid
flowchart LR
  subgraph rules["packages/rules (pure)"]
    HC[hex/coords.ts<br/>axial, neighbours, distance,<br/>ring, spiral, line, rectangle-ish shapes]
    HG[hex/generate.ts<br/>hexcrawl generator]
    TE[tables/engine.ts<br/>RollTable, d66, 2d6-keep-low…]
    SRD[srd/hexcrawl.ts · srd/settlement.ts<br/>data]
  end
  subgraph server["packages/server/modules/world"]
    WS[service: generate, edit, reveal]
    WP[projections: GM vs player]
    WR[repo: hex_map, hex, settlement, map_object]
  end
  subgraph web["apps/web/features/map"]
    MR[MapRenderer<br/>Konva stage, layers]
    MT[tools: select, add-hex, paint terrain,<br/>reveal brush, marker, image, measure]
    MI[Inspector panel<br/>hex details + reroll buttons]
    MS["map store (Zustand) + TanStack Query data"]
  end
  HG --> HC & TE & SRD
  WS --> HG
  MS --> HC
  MR --> MS
  MT --> MS
  MI --> MS
```

* **`rules/hex/coords.ts`** (own code, ~150 lines): `Axial {q, r}`, `neighbours`, `distance`, `ring(center, n)`, `spiral`, `axialToPixel/pixelToAxial(layout)`, `key(q,r)`. Exhaustively tested (round-trips, symmetry).
* **`rules/tables/engine.ts`**: a typed `RollTable<T>` with a die expression (`d6`, `d8`, `d12`, `d20`, `d66`, `2d6`, `2d6kl1`, `d6+size`) and inclusive ranges. `roll(table, rng, modifier?)` returns `{ value, roll }` so the UI can show "rolled 14 → Stone bridge". A coverage test asserts that every table covers its die's full range exactly once. This would have caught the governance and landmark-detail bugs.
* **`rules/hex/generate.ts`**: SRD hexcrawl procedure:

```ts
export function generateHexcrawl(opts: {
  seed: string; shape: { kind: 'hexagon'; radius: 2 } | { kind: 'rect'; cols: 5; rows: 5 };
  center?: { settlement: 'generate' | SettlementSeed };
}): GeneratedHexcrawl  // { hexes: GeneratedHex[], settlements: GeneratedSettlement[], seed, rolls: RollTrace[] }
```

  Per hex: type (d6) → landmark (d20 on the type's column) → detail (d6 group → d8 within group; group 1 = "Mouse settlement…" → `generateSettlement`). The centre hex gets a friendly settlement (SRD step 1). Optionally pick 2–4 landmarks as adventure-site candidates (SRD step 3) and flag them for the GM; their content generation is P2.
* **Settlement generator**: size `2d6 keep lowest`, governance `d6 + size` with the SRD's bands, inhabitants/feature/industry/event from the full d20 tables, two features for cities, two industries for towns and cities, name from d12 Start A/B + End A/B, tavern for hamlets and larger.

### 2.2 Seeds and rerolls

* The map stores its `seed`. Generation is deterministic: the same seed and the same table version give the same map. Tests pin outputs with golden snapshots for fixed seeds.
* **Results are persisted**, not regenerated from the seed on read. Fixing a table must not silently rewrite a campaign's world.
* Rerolling a single field in the inspector uses a derived seed (`hash(mapSeed, q, r, field, n)`), so other hexes don't change and the reroll can be undone with "previous".
* The UI shows the roll trace ("d6 = 3 → Forest; d20 = 11 → Huge pine tree"). It teaches the tables and keeps the GM in control.

### 2.3 Editing UX (replaces floating windows)

* **Tool palette** (left): Select · Add hex (frontier ghosts, as today) · Paint terrain · Reveal brush · Marker · Image · Measure (hex distance → Watches, doubling on difficult terrain as a GM toggle).
* **Inspector** (right drawer): name, terrain, landmark (SRD select + free text override), detail, settlement summary with "open settlement", site link, player notes, GM notes, revealed toggle, reroll buttons per field.
* **Keyboard:** arrows move the selected hex, `R` reveal, `E` edit name, `Del` clear content, `Ctrl+Z` undo (client-side command stack for map edits; each step is a server command).
* **Bulk operations:** "Generate 5×5 hexcrawl" on an empty map; "Fill empty frontier"; "Reveal path".

### 2.4 Visibility and fog of war

| Element | GM sees | Player sees |
|---|---|---|
| Unrevealed hex | Everything | Configurable per campaign: **nothing** (default) or **outline only** ("blank version of your map", SRD "Running a hexcrawl") |
| Revealed hex | Everything | name, terrain, landmark, detail **text**, settlement *public* fields, player notes |
| GM notes, settlement `gm_notes`, site secrets | ✅ | ❌ never serialised |
| Map objects | All | `visibility = 'all'` only |

Enforced by server projections (`toPlayerHexDto`), covered by authorization tests and an E2E test that inspects network payloads for GM-only strings ([10](10-quality-and-ai-workflow.md)). Per-player visibility (scouting alone) is a P3 extension: add `hex_visibility(map_id, q, r, member_id)` only if a table asks for it.

### 2.5 Rendering

* **react-konva**, ported from the current `HexGridCanvas` rendering pieces but split into small components (`TerrainLayer`, `OverlayLayer`, `ObjectsLayer`, `LabelsLayer`) fed by selectors, so a hover or selection change re-renders only the overlay. Hexes are memoised per `(q, r, version)`.
* Layers: `terrain` (static, `cache()`d to a bitmap and rebuilt only on terrain changes) · `overlay` (selection, hover, fog) · `objects` (markers, images) · `labels`.
* One `Shape` per hex with a custom `sceneFunc` drawing the clipped tile pattern (`fillPatternImage`), instead of a Group plus clip per hex.
* Hover highlight on the overlay layer only, so hovering never re-renders terrain.
* Expected comfortable scale: a few hundred hexes on phones, more on desktop (spike S-3 measured 3.5 ms per full redraw at 469 hexes on desktop; see [11](11-roadmap-and-backlog.md), Phase 5). Hexcrawls in Mausritter are usually tens to a couple of hundred hexes, so this is ample.
* **Player view on phones:** a read-only SVG renderer of revealed hexes is simpler, accessible (each hex a focusable element with a label) and fast at hexcrawl scale. It is optional (P2) if Konva performs well on mobile.
* **Accessibility:** a "Hex list" alternative view (table of revealed hexes with names and notes) keeps the map usable without the canvas.

### 2.6 Persistence and assets

* `hex` rows keyed by `(map_id, q, r)`; edits are commands (`setHexTerrain`, `setHexContent`, `revealHexes(coords[])`, `editHexNotes(expectedVersion)`).
* Images go to R2 via presigned PUT (server checks type and size, records an `asset`); `map_object` references the asset. The client downscales before upload (max side 2048 px, WebP/JPEG at quality ~0.85). Storage quotas are enforced server-side per campaign.
* Markers: `map_object(type='marker', icon_key)`; icon set shipped in the app. The arbitrary 20-marker limit becomes a configurable soft limit.

### 2.7 Import / export

* **Export:** `mausritter-companion.map/v1` JSON (hexes, settlements, sites, map objects with asset URLs, seed, table version) plus PNG via `stage.toDataURL()` (GM or player view).
* **Import:** the same JSON, validated with Zod, into a new map, with assets re-uploaded.
* Export doubles as a backup/portability promise for a solo-maintained service (P2).

## 3. Explicitly out of scope

* A game engine (Phaser, PixiJS scene graphs), tile-based dungeon editors, or real-time cursor sharing. None of these is required by the SRD's hexcrawl procedure or by the GM journeys in [09](09-ux.md).
* Multiple map types in the MVP. Adventure-site maps are uploaded images with room notes in P2; a dungeon room editor would be P3.
