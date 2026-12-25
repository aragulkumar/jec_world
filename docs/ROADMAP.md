# JEC World roadmap and end-of-phase artifacts

Updated: 2026-12-25

This is the master plan for what JEC World will contain at the end of each phase, in build order. Every phase ends with local commits, checks, inspected screenshots, a status update and a stop for owner review. From Phase 2 onward, **commits stay local**; nothing is pushed or deployed without explicit owner instruction.

Live Phase 1 site: <https://jec.aragulkumar.com/> (Vercel). It remains on the last pushed Phase 1 build while local work continues.

## Fixed rules

- Geographic source: `data/source/map.osm`; boundary `way/1067904862`; world metres in EPSG:32644 with `+X` east, `+Y` up, `-Z` grid north.
- Inventory: **18 buildings**, numbers 1–9 and 12–16, 18–21. Numbers **10, 11 and 17 are never assigned**.
- Owner-excluded footprints: `way/1067904812`, `way/1067904818`, `way/1067904831`, `way/1067904832` are removed from the generated world, the JSON file and all live counts.
- `data/buildings.json` is the only editable file for building names, floors and photo references.
- Never invent names, confirmed floors, entrances, roofs, windows, trees or lamps. Unknown data stays blank/`null`; unknown floors render at the 3-floor default and are marked estimated.
- Photos: owner/college-supplied with recorded permission. College permission and photo credits stay in the repository; **no college photo-credit line is added to the live interface**. OSM attribution remains visible in the live interface.
- SSN World (`SSN_3D/`) is architecture inspiration only; no SSN code, data, models, textures, photos or names are used.

## Artifact map

| Phase | End-of-phase artifacts | Status |
| --- | --- | --- |
| 1 | Local-metre dataset, massing viewer, labels, orbit/touch controls, HUD, credits, QA captures, provenance/toolchain/performance docs | Delivered and live; superseded locally once Phase 2 excludes 3 footprints |
| 2 | Roadmap and artifacts, 18-building inventory, validated owner JSON schema, building directory, details card, photo gallery/empty states, owner data/photos, QA captures | Built locally; not deployed |
| 3 | Evidence matrix, appearance configs, architecture detail modules, name boards, instanced trees/lamps, lighting rigs, QA captures and budgets | Built locally; not deployed |
| 4 | Walking character, collision system, walk camera, phone controls, building search/focus, tests and captures | Built locally; not deployed |
| 5 | Adaptive quality/LOD/instancing, final performance evidence, accessibility/licence audit, release checklist, deployment on approval | Built locally; not deployed |

---

## Phase 1 — Metres, massing and controls (delivered)

**End artifacts:** `data/generated/campus.json`, `scripts/normalize-campus.mjs`, `src/data/campus.ts`, `src/world/*`, `src/ui/*`, `tests/data.test.mjs`, `tests/e2e/phase1.spec.ts`, `reports/visual-qa/phase-1/*`, `docs/DATA-PROVENANCE.md`, `docs/WORLD.md`, `docs/TOOLCHAIN.md`, `docs/VISUAL-QA.md`, `docs/PERFORMANCE-BUDGET.md`.

**Completed steps:** bootstrap → OSM projection and clipping → massing/roads/grounds/track → labels and controls → QA and deployment on Vercel at `jec.aragulkumar.com`.

**Phase 2 note:** local Phase 2 work changes the inventory to 18 buildings and refreshes Phase 1 captures; see `artifacts/phase-1-delivered.md`.

---

## Phase 2 — Owner data and building details

**Goal:** make the owner-maintained building records useful, validated and browsable, and prepare to receive real building photos.

**End artifacts**
- `docs/ROADMAP.md` and `docs/artifacts/*`.
- `AGENTS.md` and `docs/STATUS.md` with local-only commit policy and current scope.
- 18-building generated world and `data/buildings.json`; the three unnumbered footprints excluded.
- `scripts/validate-buildings.mjs` (schema, numbers, join, photo metadata/file checks), `package.json` scripts and expanded tests.
- `docs/BUILDINGS-DATA.md` — how to edit the one JSON file and add public photos.
- `src/ui/BuildingDirectory.tsx`, `src/ui/BuildingDetails.tsx`, `src/ui/PhotoLightbox.tsx` and styles.
- `src/data/campus.ts` and `src/world/BuildingMassing.tsx` selection/highlight support; clickable map badges and buildings.
- `tests/e2e/phase2.spec.ts` and `reports/visual-qa/phase-2/*`.
- Owner-supplied names, floors, public photos and metadata merged into `data/buildings.json`; updates to `CREDITS.md` and `docs/artifacts/college-permission-record.md`.

**Step-by-step**
1. **Artifacts commit:** write this roadmap, artifact files, `AGENTS.md` local-only policy, status push freeze and permission record.
2. **Inventory commit:** exclude the three footprints in the normalizer; regenerate `data/generated/campus.json`; trim `data/buildings.json` to 18 entries; update counts, tests, UI summary/legend, docs and Phase 1 captures. Validate.
3. **Schema commit:** define and validate building/photo fields; add `docs/BUILDINGS-DATA.md`; add unit tests. No placeholder content.
4. **Browse/details commit:** make badges and building meshes selectable; add highlight, building directory, details card, confirmed-vs-estimated floors, mapped area, OSM ID, photo gallery/lightbox and empty states; mobile bottom sheet and keyboard access. College photo credits are not shown in the interface.
5. **Owner request:** present the updated `phase-2-owner-request.md` for real names, floors and photos. Do not fill unknowns.
6. **Owner data commits:** after photos/data arrive, process public photos (WebP, metadata stripped, local files only), record caption/credit/permission in JSON/repo docs, update credits and tests; keep private references out of git. Add in small commits (names/floors; photos for each batch).
7. **QA commit:** validator, data tests, build, Phase 2 Playwright tests, inspected desktop/phone screenshots; update status; stop for review.

**Acceptance gate:** 18 numbered footprints only; no unnumbered entries or badges; no numbers 10/11/17; validator and all tests pass; every supplied name/floor/photo is traceable to owner input; no invented data; photos documented and permitted; local commits only; live site untouched.

---

## Phase 3 — Photo-guided architecture, vegetation and lighting

**Goal:** raise the 18 footprints into recognisable buildings using owner photos, without inventing unobserved details.

**End artifacts**
- Completed `docs/artifacts/phase-3-evidence-matrix.md` for every photographed building/side.
- `data/appearance.json` — per-building evidence-linked façade, floor, window, roof, colour and sign configuration.
- `data/site-details.json` — photographed trees, palms, lamps and small site details with estimated positions and photo references.
- `scripts/validate-details.mjs` and tests ensuring every detail references evidence and allowed building IDs.
- `src/world/architecture.ts` and supporting modules: façade bays, instanced windows/frames/sunshades, parapets, roof forms, water tanks/solar only if seen, name boards using confirmed names only.
- `src/world/vegetation.ts`, `src/world/lighting.ts` and generated light-pool textures (instanced foliage; one sun rig plus baked lamp pools; no per-lamp live point lights).
- `docs/APPEARANCE.md`, updated `docs/WORLD.md` and `docs/PERFORMANCE-BUDGET.md`.
- `reports/visual-qa/phase-3/*` before/after, per-building, overview, day/dusk/night and phone captures.

**Step-by-step**
1. Commit evidence matrix and schemas.
2. Pick the best-photographed pilot building; implement architectural detail system and compare against its photo.
3. Review pilot captures; refine proportions, materials and performance.
4. Apply confirmed styles in batches to remaining buildings; unphotographed buildings stay plain.
5. Add signs, trees, lamps and lighting where evidenced; mark estimates and keep clear of mapped roads/footprints.
6. Re-measure draw calls/triangles/payload; optimize batches; commit each batch; stop for review.

**Acceptance gate:** every non-mass detail maps to a photo or is explicitly marked estimated; sign text matches confirmed JSON names; no fabricated floors/names; phone budgets hold; credits updated; local commits only.

---

## Phase 4 — Walking, collisions, phone controls and search

**Goal:** let visitors walk the campus on desktop and phone and find a building.

**End artifacts**
- `src/world/collision.ts`: building footprints with holes, boundary containment, obstacle circles (trunks/lamps if present), sliding circle solver and unit tests.
- `src/world/player.ts`, `src/world/PlayerCharacter.tsx`: original low-poly student model and procedural walk/run animation (no external asset unless CC0 and credited).
- `src/world/WalkCamera.tsx`: third-person follow camera with drag look, wall pull-in and mode switching.
- `src/ui/WalkControls.tsx`: joystick, look pad, run control, exit-walk, safe-area and multi-touch handling.
- `src/ui/SearchPanel.tsx`: search by confirmed name or number; unnumbered handling is not applicable to the 18-building inventory; selecting opens details and focuses/highlights; in Walk mode shows a beacon and straight-line distance, not invented routes or entrances.
- `tests/e2e/phase4.spec.ts`, collision unit tests, `reports/visual-qa/phase-4/*`.

**Step-by-step**
1. Collision math and tests.
2. Player character, animation and follow camera.
3. Explore/Walk switch and keyboard movement.
4. Phone joystick/look/run controls and responsive layouts.
5. Search, focus/highlight, Walk beacon and accessible directory integration.
6. QA collision, boundary, touch, search, desktop/phone captures; commit batches and stop for review.

**Acceptance gate:** cannot walk through buildings or leave campus; smooth sliding; touch controls work without page scroll; search selects correct building; no invented entrances/routes; tests and captures pass.

---

## Phase 5 — Optimisation, audit and release

**Goal:** make the finished model comfortable on mid-range phones and ready for approved deployment.

**End artifacts**
- Adaptive quality: capped DPR, reduced phone shadows, quality tiers, distance LODs for foliage/details, instancing/merging, lazy-loaded Walk mode and photo viewer, compressed images.
- Updated `docs/PERFORMANCE-BUDGET.md` with measured payload, draw calls, triangles and emulated phone results; real-device status stated honestly.
- Accessibility/reduced-motion review, licence and OSM attribution audit, final credits/provenance.
- `docs/artifacts/phase-5-release-checklist.md` completed; final README/STATUS; release tag.
- Deployment record only after explicit approval; verify live URL, screenshots and no console/asset errors.

**Step-by-step**
1. Baseline measurements per view/quality tier.
2. Optimize in measured batches; re-test each batch.
3. Accessibility and licence/privacy audit.
4. Final QA suite, inspected captures, documentation and release checklist.
5. Stop for approval; deploy only when instructed; verify live and commit status.

**Acceptance gate:** budgets met or deviations documented; no unlicensed material; mobile layouts/touch/search/walk verified; final live check completed only after explicit deployment approval.

---

## Commit policy

- One coherent change per local commit, with checks and status updated.
- No `git push`, hosting change or deployment from Phase 2 onward unless the owner explicitly asks.
- Report local commit SHAs and note that `main` is ahead of `origin/main`.

---

## Moving campus (approved 2026-12-25)

0. Loose ends: Walk here from the phone details panel.
1. Better 3D up close: entrances, sunshades, roof tanks, compound wall and gate, kerbs, road markings, trees, shrubs, benches.
2. Drive a car: chase camera, handbrake, horn, speed, get in and out, phone controls, collision.
3. Minimap, and a full map on M.
4. Bicycle, motorbike, auto-rickshaw, college bus; parked vehicles. (Since 2026-12-26 only college buses and two cars are parked inside, and student bikes outside the gate; see the owner's rules in `AGENTS.md`.)
5. People walking, standing and sitting.
6. Light traffic that stops for people.
7. Sound, off until turned on.

### Ideas for later (discuss with the owner first)

- Campus tour bus that stops at each department and shows its card.
- New-student mode: a guided path to a chosen building.
- Delivery game with short timed errands.
- College day mode: lights, banners and crowds.
- Photo mode: hide the interface and save or share a picture.
- Rain with wet roads.

Not planned unless asked: live visitors and chat (needs a server), AR, money, fighting, security guards.
