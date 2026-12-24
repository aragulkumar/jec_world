# Phase 2 acceptance checklist

Scope: 18 buildings, owner data system and building browsing UI. Checked off only when verified.

## Inventory
- [ ] Converter excludes `way/1067904818`, `way/1067904831`, `way/1067904832`.
- [ ] `data/generated/campus.json` has 18 footprints: 16 ways + 2 courtyard relations.
- [ ] `data/buildings.json` has 18 entries, all numbered 1–9, 12–16, 18–21.
- [ ] No entry, badge or label uses 10, 11 or 17; no unnumbered label/legend remains for this dataset.
- [ ] OSM source file unchanged; exclusion documented in `docs/DATA-PROVENANCE.md`.

## Data and validation
- [ ] `data/buildings.json` remains the single editable building file.
- [ ] `scripts/validate-buildings.mjs` checks schema, allowed numbers, geometry join, blank rules and photo metadata/file existence.
- [ ] Validator runs in build/test and reports clear errors.
- [ ] Photo fields: `src`, `alt`, `credit`, `licence` (plus optional `caption`, `date`); local `photos/...` paths only.
- [ ] Caption/credit/permission metadata checked; college credit not displayed in the live UI.
- [ ] Real owner inputs only; unknown names/floors remain empty/`null`.

## Interface
- [ ] Labels and building meshes are selectable by click/tap; selected footprint is highlighted.
- [ ] Building directory lists all 18 buildings in number order with names or “Name not supplied”.
- [ ] Details card shows number, name state, confirmed-vs-estimated floors, mapped footprint area, OSM ID, photos or empty state.
- [ ] Photo gallery/lightbox works with keyboard and touch when photos exist; no college photo-credit line in live view.
- [ ] Close/back navigation and mobile bottom-sheet layout work; no overlap with controls or attribution.
- [ ] Keyboard/focus behavior and ARIA labels verified.
- [ ] OSM attribution and existing credits remain visible/accessibile.
- [ ] A camera Reset still works; building selection does not break orbit/touch controls.

## QA and operations
- [ ] `pnpm data:check`, `pnpm data:validate`, data tests, `pnpm build` and Phase 1 + Phase 2 Playwright suites pass.
- [ ] Desktop and phone screenshots inspected; saved in `reports/visual-qa/phase-2/`.
- [ ] Each coherent change committed locally; no `git push`, no deployment.
- [ ] `docs/STATUS.md`, `README.md`, `CREDITS.md`, `docs/WORLD.md`, `docs/DATA-PROVENANCE.md` updated.
- [ ] Stop for owner review before Phase 3.
