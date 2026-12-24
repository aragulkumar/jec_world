# Status

Updated: 2026-12-25

## Phase overview

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Local-metre conversion, 3D massing, labels, orbit and touch controls | **Complete — awaiting owner review** |
| 2 | Owner names, floors and photos in one editable JSON file | Not started — awaits Phase 1 review |
| 3 | Photo-guided windows, roofs, boards, trees and lighting | Not started — needs owner photos |
| 4 | Walking character, collisions, phone controls, building search | Not started |
| 5 | Mid-range phone optimisation and deployment | Not started |

## Phase 1 log

- 2026-12-25: Project bootstrap, guardrails, credits, toolchain notes and source inputs added. Pushed to `origin/main` as `b1de625`. No SSN data or assets are included.
- 2026-12-25: OSM conversion to EPSG:32644 local metres implemented (`scripts/normalize-campus.mjs`), generating `data/generated/campus.json`: 21 footprints (19 ways + 2 courtyard relations), 35 clipped roads/footways, 1 track area, 1 track line, 2 parks, 4 grass areas. `pnpm data:check` and 6 data tests pass. Provenance documented in `docs/DATA-PROVENANCE.md`. Pushed as `b8261ba`.
- 2026-12-25: Metre-scale world modules added under `src/data/` and `src/world/` (geometry, ground layers, building massing, camera rig, label projector, debug bridge) and documented in `docs/WORLD.md`. Pushed as `7132869`.
- 2026-12-25: Viewer integrated with responsive HUD, legend, data notes, credits dialog, OSM attribution, numbered badges and compact dashed `?` badges for the 3 unnumbered footprints. Playwright Phase 1 QA and captures added under `tests/e2e/phase1.spec.ts` and `reports/visual-qa/phase-1/`; docs updated (`README.md`, `VISUAL-QA.md`, `PERFORMANCE-BUDGET.md`).
- 2026-12-25: Final Phase 1 verification passed: `pnpm data:check`, 6 node tests, `pnpm build`, and 4 Playwright tests (load/labels/attribution, mouse orbit/zoom/pan/reset, phone touch orbit/pinch/pan/reset, credits dialog). Screenshots inspected at 1440 × 900 and 390 × 844 (DPR 2). Phase 1 viewer commit pushed after this log entry; see `git log` for its SHA.

## Verified Phase 1 results

| Check | Result |
| --- | --- |
| `pnpm data:check` | Campus data current |
| `pnpm test:data` | 6 / 6 passed |
| `pnpm build` | Passed (JS 1.19 MB min / 0.33 MB gzip; CSS 0.011 MB min / 0.003 MB gzip) |
| `pnpm test:e2e` | 4 / 4 passed, 0 console errors |
| Screenshots inspected | `desktop-initial.png`, `desktop-orbit.png`, `desktop-credits.png`, `mobile-initial.png`, `mobile-after-touch.png` |
| Phone FPS on physical hardware | Not measured |

Known upstream warning: React Three Fiber logs `THREE.Clock` deprecation once; it does not affect behaviour.

## Known data gaps for Phase 2

- 21 mapped footprints inside the boundary; 18 have supplied numbers and 3 remain **Unnumbered**.
- Building numbers 10, 11 and 17 are intentionally unused.
- Of the 18 numbered entries, 8 have blank names and 7 have `null` floors. All 3 unnumbered entries also have empty names and `null` floors. Ten footprints therefore use the marked 3-floor display default.
- No photographs, trees, lamps, entrances or façade details are mapped or supplied yet.
