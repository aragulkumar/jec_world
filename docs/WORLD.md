# Campus world

Everything visible in JEC World is generated in the browser from prepared map data. No GLB or downloaded model is used for buildings, ground or labels.

```text
data/source/map.osm ── normalize-campus.mjs ── data/generated/campus.json ─┐
data/buildings.json (owner-edited names, floors, flags) ───────────────────┴─ buildBuildingViews() ─┐
                                                                                                    ▼
                                                                         Canvas + CampusScene modules (src/world/)
```

## Data flow

- `scripts/normalize-campus.mjs` projects OSM lat/lon to EPSG:32644, subtracts the boundary centroid, clips to boundary `way/1067904862`, resolves multipolygon courtyards and writes `data/generated/campus.json`. `pnpm data:check` fails if the generated file is stale.
- `src/data/campus.ts` joins each generated footprint to its entry in `data/buildings.json` by `osm_id`. Entries with `remove: true` are skipped. Every generated footprint must have a valid numbered entry; missing entries or invalid numbers throw instead of inventing a label.
- Floors come from the owner file when supplied. `null` floors use `defaults.assumedFloors` (3) and are marked estimated in the summary and information.
- The owner-approved inventory is 18 buildings, numbered 1–9, 12–16 and 18–21. Numbers 10, 11 and 17 are never assigned, and the three owner-excluded footprints are removed in `scripts/normalize-campus.mjs`.

## Rendering modules

| Module | Responsibility |
| --- | --- |
| `src/world/config.ts` | Display constants: floor height, parapet, layer offsets, road widths, palette. All are display estimates. |
| `src/world/geometry.ts` | XZ shape builders: flat clipped polygons with holes, extruded building massing and mitered road/track ribbons. |
| `src/world/GroundLayers.tsx` | Extruded campus slab, grass/park/track areas, merged service-road and footway ribbons, track line. |
| `src/world/BuildingMassing.tsx` | One extruded mesh per visible footprint, with distinct roof caps and façades, keyed by building number and OSM ID for selection. |
| `src/world/CameraRig.tsx` | Three.js `OrbitControls`, fitted initial view, responsive portrait preset, dynamic near plane, target clamp and exact reset. |
| `src/world/LabelProjector.tsx` | Projects roof anchors to screen space and nudges crowded badges apart so every footprint stays readable. |
| `src/world/DebugBridge.tsx` | Exposes camera, draw and light diagnostics at `?debug` for QA. |
| `src/ui/BuildingLabels.tsx` | DOM label layer with one numbered badge for each of the 18 buildings. |
| `src/ui/Hud.tsx`, `src/ui/CreditsDialog.tsx` | Brand, dataset summary, legend, data notes, reset, attribution and credits dialog. |

## Coordinates and layers

World units are metres with `+X` east, `+Y` up and `-Z` grid north. Shape outlines are built in shape-space `(x, -z)` and rotated into the XZ plane. Extrusions rise from `Y = 0`.

Flat layers use small display offsets to avoid z-fighting: grass 0.05 m, parks 0.10 m, track area 0.15 m, service roads 0.20 m, track line 0.22 m, footways 0.25 m. Buildings sit on the campus slab at `Y = 0`.

The camera is demand-driven (`frameloop="demand"`), so frames render only while the view changes. Orbit damping and reset invalidate the demand loop. The near plane follows the orbit distance (2% of distance, clamped 0.5–120 m) so layered ground polygons remain depth-accurate when zoomed far out on a phone.

## What is measured and what is estimated

Measured/mapped geometry, owner-supplied names and numbers, and every display estimate are listed in [`DATA-PROVENANCE.md`](DATA-PROVENANCE.md). In short:

- **Mapped**: boundary, footprint outlines and courtyards, road/footway centrelines, park/grass/track outlines.
- **Owner-supplied**: building numbers, available names, supplied floor counts.
- **Estimated for display**: missing floors (3), 3.2 m storey height, 0.9 m parapet, road/footway/track-line widths, colours, layer offsets and label badge placement nudges.
- **Not present yet**: trees, lamps, windows, roof forms, signs, entrances, terrain elevation and photographs.

## Current limits

- Phase 1 shows massing only; windows, roofs, name boards, trees and lighting from photos belong to Phase 3.
- Labels are numbered circular badges; the HUD reports 18 buildings, 18 numbered and the number of estimated floor counts.
- Footprints `way/1067904818`, `way/1067904831` and `way/1067904832` are excluded entirely, and numbers 10, 11 and 17 are never used.
