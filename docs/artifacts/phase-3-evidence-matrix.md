# Phase 3 evidence matrix

Fill this from owner-supplied photos before implementing appearance details. Each non-mass detail in the model must trace to a row here or be explicitly marked estimated with owner approval. Unphotographed buildings stay plain massing.

## Rules

- Footprint plan shape remains from OSM; photos guide visible appearance only.
- Confirmed floors and names come from `data/buildings.json`; sign text may use only confirmed names.
- Record photo file/caption ID, side (`N`, `E`, `S`, `W`, corner, roof), visible observations and uncertainty.
- Trees, palms and lamps need a source photo and an approximate position note; mark as estimated.
- College photo credit/permission stays in repository docs/JSON; not shown live. OSM attribution remains live.

## Photo register

| Photo ID | File | Building(s) | Side/view | Date/caption | Permission/credit note |
| --- | --- | --- | --- | --- | --- |
| _pending_ | | | | | |

## Building evidence

| No. | Photo IDs by side | Confirmed floors | Storeys above ground seen | Façade base/accent colours | Window rows/bays/style | Parapet/roof form | Entrance/canopy | Name board (confirmed text only) | Notes/uncertainty |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | | | | |
| 2 | | | | | | | | | |
| 3 | | | | | | | | | |
| 4 | | | | | | | | | |
| 5 | | | | | | | | | |
| 6 | | | | | | | | | |
| 7 | | | | | | | | | |
| 8 | | | | | | | | | |
| 9 | | | | | | | | | |
| 12 | | | | | | | | | |
| 13 | | | | | | | | | |
| 14 | | | | | | | | | |
| 15 | | | | | | | | | |
| 16 | | | | | | | | | |
| 18 | | | | | | | | | |
| 19 | | | | | | | | | |
| 20 | | | | | | | | | |
| 21 | | | | | | | | | |

## Site details evidence (trees, palms, lamps, small fixtures)

| Detail ID | Kind/species | Nearest building/road | Photo ID | Approx. local position/offset | Size estimate | Evidence confidence | Allowed to model? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| _pending_ | | | | | | | |

## Output artifacts

- `data/appearance.json` — per-building style config referencing photo IDs and confirmed JSON fields.
- `data/site-details.json` — instanced tree/lamp placements referencing photo IDs and marked estimated.
- `reports/visual-qa/phase-3/` — before/after and per-building captures.
- `docs/APPEARANCE.md`, updated `docs/WORLD.md` and `docs/PERFORMANCE-BUDGET.md`.

## Acceptance

- [ ] Pilot building modelled and compared with its photo before scaling.
- [ ] Every detail evidenced or explicitly estimated; no invented signs/floors/roofs.
- [ ] Unphotographed buildings remain plain and are listed.
- [ ] Phone draw-call/triangle/payload budgets re-measured.
- [ ] Local commits only; stop for review.
