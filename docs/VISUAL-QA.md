# Visual QA

QA runs against the production build (`pnpm preview`) using Playwright 1.66 and the system Chromium 158 (`/usr/bin/chromium`) in headless mode with SwiftShader WebGL. The software renderer is adequate for layout and interaction checks; it is not a frame-rate benchmark for real phones.

## Commands

```sh
export PATH="$HOME/.local/share/pnpm/bin:$PATH"
pnpm data:check
pnpm test:data
pnpm build
pnpm exec playwright test tests/e2e/phase1.spec.ts
```

The suite always starts its own preview server and fails if the port is taken. Set `E2E_PORT` (default 4173) to run beside another worktree's server.

`pnpm test` runs the data check, data tests, build and Playwright suite together.

## Phase 1 viewer checks and captures (refreshed for the 18-building inventory)

Spec: `tests/e2e/phase1.spec.ts`. Each run regenerates these images in `reports/visual-qa/phase-1/`:

| Capture | Viewport | What it records |
| --- | --- | --- |
| [`desktop-initial.png`](../reports/visual-qa/phase-1/desktop-initial.png) | 1440 × 900, DPR 1 | Fitted overview: slab, 18 numbered buildings, roads, footways, parks, grass, track, legend, data note, OSM attribution and controls hint. |
| [`desktop-orbit.png`](../reports/visual-qa/phase-1/desktop-orbit.png) | 1440 × 900, DPR 1 | After a mouse orbit drag: lower, closer angle with visible cast shadows and rotated labels. |
| [`desktop-credits.png`](../reports/visual-qa/phase-1/desktop-credits.png) | 1440 × 900, DPR 1 | Credits dialog with **© OpenStreetMap contributors**, ODbL link, building-data caveats, SSN inspiration note and software licences. |
| [`mobile-initial.png`](../reports/visual-qa/phase-1/mobile-initial.png) | 390 × 844 CSS, DPR 2 | Portrait preset: top-down fitted overview, compact numbered badges, two-column legend and attribution. |
| [`mobile-after-touch.png`](../reports/visual-qa/phase-1/mobile-after-touch.png) | 390 × 844 CSS, DPR 2 | After one-finger orbit, two-finger pinch zoom-in and two-finger pan, with no page scroll. |

## What passed in the Phase 1 run

- **Data**: `pnpm data:check` current; 6 node tests pass (source hash, inside-boundary check, 18 footprints, 16 ways + 2 courtyard relations, owner-excluded footprints absent, clipped road/ground/track inventory, owner-data gaps, unused numbers 10/11/17).
- **Load**: all 18 labels visible with numbers 1–9, 12–16, 18–21; excluded footprints `way/1067904818`, `way/1067904831`, `way/1067904832` and numbers 10, 11 and 17 are absent; status reads “18 buildings · 18 numbered · 7 floor estimates”.
- **Labels**: every visible pair is non-overlapping at both desktop and phone initial views; all phone labels remain inside the viewport.
- **Scene**: WebGL canvas present; debug snapshot shows 84 draw calls, 1,277 triangles, shadows enabled, 38° camera FOV. All requests are same-origin and no console errors, page errors or failed requests occurred.
- **Mouse**: left-drag orbit changes camera position while keeping target; wheel zooms in; right-drag pans target; Reset restores the fitted camera and target exactly.
- **Touch (CDP touch events in a mobile context)**: one-finger orbit, pinch zoom-in and two-finger pan all change the camera as expected; `touch-action: none`; page scroll stays at 0; Reset restores the fitted camera.
- **Credits**: opens from the top button and footer link, shows attribution and links, closes with the close button and Escape.

## Inspected outcomes

- Desktop scene fits with all 18 labels legible; the legend has seven items and no clipping.
- Portrait initial view uses a steeper fitted camera so the campus is larger than a landscape-preset fit would allow.
- The three unnumbered footprints are removed; no dashed `?` badge or “Unnumbered” legend entry remains in the 18-building dataset.
- Credits dialog fits within the viewport; backdrop blurs and dims the scene.

## Phase 2 browsing checks (2026-12-25)

Spec: `tests/e2e/phase2.spec.ts`; captures in `reports/visual-qa/phase-2/`. 5 of 6 tests pass: badge, mesh and directory selection, details content, 18 numbers with 10/11/17 absent, keyboard flow and focus return, attribution, no console errors or external requests.

**Failing (open):** at 390 × 844 the details and directory bottom sheets cover the whole bottom tool bar (Buildings, Reset view, Detail, Credits). The acceptance checklist asks for no overlap with controls; awaiting a UI fix or an owner decision that the covering sheet is intended.

Not testable yet: the photo gallery and lightbox, because `data/buildings.json` lists no photos.

## Phase 3 scene checks (2026-12-25)

Spec: `tests/e2e/phase3.spec.ts`; captures in `reports/visual-qa/phase-3/`. 3 of 3 pass: day, dusk and night get progressively darker, the scene stays within the phone budget on low detail, and there are no console errors or external requests. Inspected captures show window facades, trees, lamps, lit windows at night, the forecourt and the CSE portico; no visual defects found beyond the phone sheet above. Dusk is noticeably muddy from the overview distance.

## Known limitations and warnings

- One upstream warning appears in the console during development and QA: `THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.` It comes from React Three Fiber 9.8.2 internals with Three.js 0.187 and does not affect behaviour.
- Touch checks use Chromium DevTools touch events, not a physical handset.
- Only the initial/overview, post-orbit, post-touch and credits states are captured. Phase 2–5 states will add their own capture sets after owner review.
