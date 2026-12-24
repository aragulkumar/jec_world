# Status

Updated: 2026-12-25

## Phase overview

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Local-metre conversion, 3D massing, labels, orbit and touch controls | In progress |
| 2 | Owner names, floors and photos in one editable JSON file | Not started — awaits Phase 1 review |
| 3 | Photo-guided windows, roofs, boards, trees and lighting | Not started — needs owner photos |
| 4 | Walking character, collisions, phone controls, building search | Not started |
| 5 | Mid-range phone optimisation and deployment | Not started |

## Phase 1 log

- 2026-12-25: Project bootstrap, guardrails, credits, toolchain notes and source inputs added. Pushed to `origin/main` as `b1de625`. No SSN data or assets are included.
- 2026-12-25: OSM conversion to EPSG:32644 local metres implemented (`scripts/normalize-campus.mjs`), generating `data/generated/campus.json`: 21 footprints (19 ways + 2 courtyard relations), 35 clipped roads/footways, 1 track area, 1 track line, 2 parks, 4 grass areas. `pnpm data:check` and 6 data tests pass. Provenance documented in `docs/DATA-PROVENANCE.md`.

## Known data gaps

- 21 mapped footprints inside the boundary; 18 have supplied numbers and 3 remain **Unnumbered**.
- Building numbers 10, 11 and 17 are intentionally unused.
- 8 supplied entries have blank names; 7 supplied entries have `null` floors and will use the marked 3-floor display default.
- No photographs, trees, lamps, entrances or façade details are mapped or supplied yet.
