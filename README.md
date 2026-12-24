# JEC World

A browser-based 3D model of **Jeppiaar Engineering College, Chennai**, built from the supplied OpenStreetMap extract and owner-supplied building numbers. Stack: Vite, React, TypeScript, Three.js and React Three Fiber. Static output only; no backend.

![JEC World Phase 1 campus overview](reports/visual-qa/phase-1/desktop-initial.png)

> **Phase 1 is complete and awaits owner review.** Phases 2–5 have not been started. See [`docs/STATUS.md`](docs/STATUS.md).

## What Phase 1 includes

- 21 mapped building footprints extruded in local metres: 18 numbered from the owner file and 3 marked with dashed `?` **Unnumbered** badges. Numbers 10, 11 and 17 are never assigned.
- Service roads (29, including boundary-clipped segments), footways (6), parks (2), grass areas (4), a running-track area and a short track line, all clipped to boundary `way/1067904862`.
- Courtyard holes preserved for the two multipolygon buildings (`relation/14231039`, `relation/14231040`).
- Mouse orbit/zoom/pan, one-finger touch orbit, pinch zoom and two-finger pan, with Reset view.
- Responsive HUD: legend, dataset summary, data notes, credits dialog and visible **© OpenStreetMap contributors** attribution.
- Unknown floors use the approved 3-floor default and are flagged as estimates; floor height, parapet, road widths and colours are documented display assumptions.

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
pnpm test:data
pnpm test
```

- `pnpm data:build` regenerates `data/generated/campus.json`; `pnpm data:check` fails if it is stale.
- `pnpm test:data` runs six node tests covering source hashes, boundary clipping, footprint inventory, courtyard holes, layer counts and owner-data gaps.
- `pnpm test` runs the data check/tests, builds, then runs the Phase 1 Playwright suite and regenerates the QA captures in `reports/visual-qa/phase-1/`.

## Data truth

- **Geographic source**: unchanged owner-supplied OSM extract at `data/source/map.osm`. Only geometry inside boundary `way/1067904862` is kept. Coordinates are projected to EPSG:32644 and stored in metres with `+X` east, `+Y` up, `-Z` grid north.
- **Editable building file**: [`data/buildings.json`](data/buildings.json) is the single file for building numbers, names, floors, removal flags and photo references. Entries with blank names or `null` floors stay unknown.
- **Unnumbered footprints**: `way/1067904818`, `way/1067904831` and `way/1067904832` have `number: null`. Numbers 10, 11 and 17 are intentionally unused and must never be assigned.
- **Display estimates**: missing floors default to 3 (marked estimated), storey height 3.2 m, parapet 0.9 m, service-road width 4.6 m, footway width 1.8 m, track-line width 3.0 m, plus colours and layer offsets. Details are in [`docs/DATA-PROVENANCE.md`](docs/DATA-PROVENANCE.md).
- **Not invented**: names, confirmed floors, trees, lamps, windows, roofs, signs, entrances and terrain elevation are absent until supplied. No GLB models or external image assets are used.

## Project layout

```text
data/source/map.osm          unchanged OSM input
data/buildings.json          single editable owner file (21 entries)
data/generated/campus.json   deterministic local-metre geometry
scripts/normalize-campus.mjs OSM -> EPSG:32644 -> clipped campus data
src/data/campus.ts           types, owner-data join, summary helpers
src/world/                   scene, camera, geometry, layers, labels, debug bridge
src/ui/                      HUD, building badges, credits dialog
tests/data.test.mjs          node data tests
tests/e2e/phase1.spec.ts     Playwright QA + screenshot capture
reports/visual-qa/phase-1/   inspected Phase 1 captures
docs/                        status, provenance, world, toolchain, QA, performance
```

Architecture patterns (offline geographic normalisation, generated world modules, provenance, visual QA and pushed milestones) were inspired by the local, ignored `SSN_3D/` reference clone. No SSN code, data, models, textures, photos or names are used.

## Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Metres conversion, 3D massing, numbering, orbit/touch controls | **Complete — awaiting owner review** |
| 2 | Ask owner for names, floors and photos; store in `data/buildings.json`; info cards | Not started |
| 3 | Windows, roofs, name boards, trees and lighting guided by owner photos | Not started — needs owner photos |
| 4 | Walking character, collisions, phone controls and building search | Not started |
| 5 | Mid-range phone optimisation and static deployment | Not started |

Each phase stops for owner review and every validated update is committed and pushed to `origin/main`.

## Credits

- Map data **© OpenStreetMap contributors**, licensed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Boundary: [`way/1067904862`](https://www.openstreetmap.org/way/1067904862).
- Building numbers and partial entries from the owner-supplied names file; no photographs have been added yet.
- [SSN World](https://github.com/Itz-mehanth/SSN_3D) (MIT) for architecture inspiration only.
- Software: React, Three.js, React Three Fiber, Vite, proj4, polygon-clipping, fast-xml-parser (MIT); TypeScript, Playwright (Apache-2.0); Instrument Sans (SIL OFL 1.1).

Full list and licence notes: [`CREDITS.md`](CREDITS.md). Working rules for future changes: [`AGENTS.md`](AGENTS.md).
