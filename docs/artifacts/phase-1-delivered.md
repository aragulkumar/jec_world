# Phase 1 delivered

Status: delivered and live. Later Phase 2 local work supersedes the building count from 21 to 18 (see `docs/STATUS.md`).

## Delivered

- Unchanged OSM source `data/source/map.osm` projected to EPSG:32644 local metres, clipped to boundary `way/1067904862`.
- Extruded 3D massing, clipped service roads and footways, parks, grass areas, track area and track line.
- Courtyard holes on both multipolygon buildings.
- Numbered badges, HUD, legend, data notes, Reset view, orbit/zoom/pan, touch orbit/pinch/pan, credits dialog and visible **© OpenStreetMap contributors** attribution.
- Docs: `docs/DATA-PROVENANCE.md`, `docs/WORLD.md`, `docs/TOOLCHAIN.md`, `docs/VISUAL-QA.md`, `docs/PERFORMANCE-BUDGET.md`.
- QA: `tests/data.test.mjs`, `tests/e2e/phase1.spec.ts`, captures in `reports/visual-qa/phase-1/`.

## Live

- URL: <https://jec.aragulkumar.com/>
- Host: Vercel; HTTP redirects (308) to HTTPS.
- Phase 1 build at the time of handoff: JS `index-zLpigYGM.js`, CSS `index-n5KTDSyM.css`.
- The live site is not updated by local Phase 2 commits until the owner explicitly approves a push or deployment.

## Known limits at Phase 1 review

- Massing only: no windows, roof forms, signs, trees, lamps or terrain elevation.
- Unknown floors used the marked 3-floor default.
- Physical mid-range phone FPS not measured.
- One upstream console warning (`THREE.Clock` deprecation from React Three Fiber internals).
