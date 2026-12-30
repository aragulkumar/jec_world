# JEC World

A browser-based 3D model of **Jeppiaar Engineering College, Chennai**, built from the supplied OpenStreetMap extract and owner-supplied building numbers. Stack: Vite, React, TypeScript, Three.js and React Three Fiber. Static output only; no backend.

![JEC World campus overview](reports/visual-qa/phase-1/desktop-initial.png)

> The live site <https://jec.aragulkumar.com/> (Vercel) shows the current build. Further changes are pushed or deployed only when the owner asks. See [`docs/STATUS.md`](docs/STATUS.md).

## Current model

- 18 campus buildings with facades, windows and roof detail; names on the map for those the owner has named.
- Building search and directory, details panel, camera fly-to, and walking with collision.
- "Fly over" tour of the campus with place names, and an opening flight.
- Driving with keys or touch: car, college bus, auto-rickshaw, motorbike and bicycle.
- Students, traffic, a convoy of college buses, pigeons, waving flags and fountains. These are illustrative.
- Main gate, avenue, plaza and sports courts modelled after a video and two street pictures supplied by the owner; neither is in this repository. Sides they do not show are estimates.
- Minimap, full map, and sound that stays off until turned on.
- Morning, afternoon, golden hour, sunset and night, with the sun where it stands over Chennai; high and low detail.
- Real surroundings from OpenStreetMap, drawn as plain unlabelled context.
- Trees, lamps, ground texture and facade detail are estimates, not surveyed.
- Two footprints are excluded by owner decision (`way/1067904812`, `way/1067904818`). The glass building north of the avenue (`way/1067904831` and `way/1067904832`) is drawn without a number, name or label. Building numbers 10, 11 and 17 are unused.

## Quick start

The environment used here had no npm/pnpm on `PATH`; pnpm was bootstrapped locally. If pnpm is already installed, skip the first line.

```sh
export PATH="$HOME/.local/share/pnpm/bin:$PATH"
pnpm install
pnpm dev
```

Open the URL Vite prints (default `http://127.0.0.1:5173`).

Production build and preview:

```sh
pnpm build
pnpm preview
```

## Controls

| Input | Action |
| --- | --- |
| Left-drag / one finger | Orbit |
| Wheel / pinch | Zoom |
| Right-drag / two fingers | Pan |
| Label, place bar or search (`/`) | Fly to a building |
| **Walk here**, then W A S D or arrows, Shift | Walk and run |
| Escape or **Whole campus** | Leave walking or return to the overview |

## Checks

```sh
pnpm data:check
pnpm data:validate
pnpm test:data
pnpm test
```

- `pnpm data:build` regenerates `data/generated/campus.json`; `pnpm data:check` fails if it is stale.
- `pnpm data:validate` validates `data/buildings.json`, photo metadata/files and the 18-building geometry join. See [`docs/BUILDINGS-DATA.md`](docs/BUILDINGS-DATA.md) and `data/buildings.schema.json`.
- `pnpm test:data` runs the node data and validator tests covering source hashes, boundary clipping, 18-building inventory, exclusions, courtyard holes, layer counts, owner-data gaps and photo schema rules.
- `pnpm test` runs data checks, validation, data tests, builds, then runs the Playwright suite and refreshes the QA captures.
- `pnpm qa:windows pnpm exec playwright test` runs the Playwright suite with Chrome for Windows, on Linux; see [`docs/VISUAL-QA.md`](docs/VISUAL-QA.md).

## Data truth

- **Geographic source**: owner-supplied OSM extract at `data/source/map.osm`. Campus data is the geometry inside boundary `way/1067904862`; geometry outside it is surroundings only. Coordinates are projected to EPSG:32644 and stored in metres with `+X` east, `+Y` up, `-Z` grid north.
- **Editable building file**: [`data/buildings.json`](data/buildings.json) is the single file for building numbers, names, floors, removal flags and photo references. It currently has 18 entries. Entries with blank names or `null` floors stay unknown.
- **Owner exclusions**: `way/1067904812` and `way/1067904818` are excluded in the normalizer; `way/1067904831` and `way/1067904832` are drawn unnumbered and unnamed; numbers 10, 11 and 17 are unused and must never be assigned.
- **Display estimates**: unknown floors default to 3 (marked estimated), storey height 3.2 m, parapet 0.9 m, service-road width 4.6 m, footway width 1.8 m, track-line width 3.0 m, plus colours and layer offsets. Details are in [`docs/DATA-PROVENANCE.md`](docs/DATA-PROVENANCE.md).
- **Photos and permission**: the owner confirmed college permission on 2026-12-25. Permission and photo metadata are kept in the repository only; **no college photo-credit line is shown in the live interface**. OSM attribution remains visible live. No photos have been added yet.
- **Not invented**: names, confirmed floors and landmarks stay absent until supplied. Trees, lamps, windows, roof detail and ground texture are illustrative estimates, approved by the owner. No GLB models or third-party 3D assets are used.

## Project layout

```text
data/source/map.osm          unchanged OSM input
data/buildings.json          single editable owner file (18 entries)
data/generated/campus.json   deterministic local-metre geometry
scripts/normalize-campus.mjs OSM -> EPSG:32644 -> clipped campus data
src/data/campus.ts           types, owner-data join, summary helpers
src/world/                   scene, camera, geometry, layers, labels, debug bridge
src/ui/                      HUD, building badges, credits dialog, Phase 2 panels
tests/data.test.mjs          node data tests
tests/e2e/phase1.spec.ts     Phase 1 viewer QA + captures
reports/visual-qa/           inspected captures by phase
docs/                        roadmap, artifacts, status, provenance, world, QA, performance
```

Architecture patterns (offline geographic normalisation, generated world modules, provenance, visual QA and phase artifacts) were inspired by the local, ignored `SSN_3D/` reference clone. No SSN code, data, models, textures, photos or names are used.

## Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Metres conversion, 3D massing, numbering, orbit/touch controls | Delivered and live |
| 2 | 18-building inventory, owner names/floors/photos, validated JSON, directory and details UI | **In progress — awaiting owner photos** |
| 3 | Windows, roofs, name boards, trees and lighting guided by owner photos | Not started — needs owner photos |
| 4 | Walking character, collisions, phone controls and building search | Not started |
| 5 | Mid-range phone optimisation and static deployment | Not started |

See [`docs/ROADMAP.md`](docs/ROADMAP.md) for end-of-phase artifacts and step-by-step processes. Each phase stops for owner review; from Phase 2 onward updates are committed locally only.

## Credits

- Map data **© OpenStreetMap contributors**, licensed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Boundary: [`way/1067904862`](https://www.openstreetmap.org/way/1067904862).
- Building numbers and partial entries from the owner-supplied names file; no photographs added yet. College photo permission is recorded in the repository only and is not displayed in the live interface.
- [SSN World](https://github.com/Itz-mehanth/SSN_3D) (MIT) for architecture inspiration only.
- Software: React, Three.js, React Three Fiber, Vite, proj4, polygon-clipping, fast-xml-parser (MIT); TypeScript, Playwright (Apache-2.0); Instrument Sans (SIL OFL 1.1).

Full list and licence notes: [`CREDITS.md`](CREDITS.md). Working rules for future changes: [`AGENTS.md`](AGENTS.md).
