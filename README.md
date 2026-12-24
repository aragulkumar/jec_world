# JEC World

A browser-based 3D model of **Jeppiaar Engineering College, Chennai**, built from the supplied OpenStreetMap extract and owner-supplied building numbers. Stack: Vite, React, TypeScript, Three.js and React Three Fiber. Static output only; no backend.

![JEC World campus overview](reports/visual-qa/phase-1/desktop-initial.png)

> **Phase 2 is in progress locally.** The live Phase 1 site is <https://jec.aragulkumar.com/> (Vercel). From Phase 2 onward commits stay local until the owner approves a push or deployment. See [`docs/STATUS.md`](docs/STATUS.md) and [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Current model (Phase 2 local update)

- **18 mapped buildings** numbered 1–9, 12–16, 18–21, extruded in local metres from their OSM footprints.
- Numbers **10, 11 and 17 are never used**. The three previously unassigned footprints (`way/1067904818`, `way/1067904831`, `way/1067904832`) are excluded by owner decision and are not drawn or listed.
- 29 service roads, 6 footways, 2 parks, 4 grass areas, a running-track area and a short track line, all clipped to boundary `way/1067904862`.
- Courtyard holes preserved for the two multipolygon buildings (`relation/14231039`, `relation/14231040`).
- Mouse orbit/zoom/pan, one-finger touch orbit, pinch zoom, two-finger pan and Reset view.
- Responsive HUD: legend, dataset summary, data notes, credits dialog, visible **© OpenStreetMap contributors** attribution and building badges.
- Unknown floors use the approved 3-floor default and are flagged as estimates; floor height, parapet, road widths and colours are documented display assumptions.

Phase 2 work in progress adds the 18-building inventory, validated owner data schema, building directory and details card. Names, floors and photos supplied later by the owner are merged into `data/buildings.json`; nothing is invented.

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
| **Reset view** | Return to the fitted view for the current screen shape |
| **Credits** or footer link | Open attribution and licences |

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

## Data truth

- **Geographic source**: unchanged owner-supplied OSM extract at `data/source/map.osm`. Only geometry inside boundary `way/1067904862` is kept. Coordinates are projected to EPSG:32644 and stored in metres with `+X` east, `+Y` up, `-Z` grid north.
- **Editable building file**: [`data/buildings.json`](data/buildings.json) is the single file for building numbers, names, floors, removal flags and photo references. It currently has 18 entries. Entries with blank names or `null` floors stay unknown.
- **Owner exclusions**: `way/1067904818`, `way/1067904831`, `way/1067904832` are excluded in the normalizer; numbers 10, 11 and 17 are unused and must never be assigned.
- **Display estimates**: unknown floors default to 3 (marked estimated), storey height 3.2 m, parapet 0.9 m, service-road width 4.6 m, footway width 1.8 m, track-line width 3.0 m, plus colours and layer offsets. Details are in [`docs/DATA-PROVENANCE.md`](docs/DATA-PROVENANCE.md).
- **Photos and permission**: the owner confirmed college permission on 2026-12-25. Permission and photo metadata are kept in the repository only; **no college photo-credit line is shown in the live interface**. OSM attribution remains visible live. No photos have been added yet.
- **Not invented**: names, confirmed floors, trees, lamps, windows, roofs, signs, entrances and terrain elevation are absent until supplied. No GLB models or external image assets are used.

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
