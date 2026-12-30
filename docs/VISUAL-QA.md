# Visual QA

QA runs against the production build (`pnpm preview`) using Playwright 1.66 and the system Chromium 158 (`/usr/bin/chromium`) in headless mode. Frame rates measured here compare builds; they are no benchmark for real phones.

## Commands

```sh
export PATH="$HOME/.local/share/pnpm/bin:$PATH"
pnpm data:check
pnpm test:data
pnpm build
pnpm exec playwright test tests/e2e/phase1.spec.ts
```

The suite always starts its own preview server and fails if the port is taken. Set `E2E_PORT` (default 4173) to run beside another worktree's server.

The tests draw with the machine's graphics card, or in software where there is none (`tests/e2e/renderer.ts`). `E2E_GPU=gl`, `vulkan`, `metal`, `d3d11` or `swiftshader` (software) chooses. In software the app draws as it does for a visitor without a card, and the whole suite takes about an hour instead of a quarter of one, less in several lanes with a port each. Time limits in the tests are written as a card needs them; `patience` gives a software run four times as long.

**Windows.** Edge, Chrome and Firefox draw through Direct3D there, and Microsoft's shader compiler refuses things that every other one accepts: a mistake of that kind crashed the site in Chrome and Edge on Windows for four days without a test noticing. `pnpm qa:windows <command>` runs a command with Chrome for Windows on Linux, through Wine, for example `pnpm qa:windows pnpm exec playwright test`. Run it after every change of a shader. The first time it downloads 300 MB into `~/.cache/jec-world-windows` (1.9 GB unpacked, can be deleted at any time) and installs nothing. Up to three tests run at a time, as many as the free memory allows (2.5 GB each). Every test worker has a browser of its own, and a test that fails runs once more in a new one, because Wine now and then freezes a browser for good; the report calls such a test flaky. Only that second try leaves a trace. On every system a test fails if the graphics crash under it, which the scene itself would hide by starting again. The tools take part with `--gpu d3d11`; `pnpm qa:windows pnpm qa:compare --set regression --before dist --after dist --before-gpu vulkan --gpu d3d11` puts the same build on Linux and on Windows side by side. This is Chrome's and Microsoft's own code up to Direct3D, but not a Windows computer: the driver below it, the speed and Edge itself still need a real one.

`pnpm test` runs the data check, data tests, build and Playwright suite together.

Pictures for the realism programme come from ten fixed viewpoints: `pnpm qa:audit` (see [`REALISM.md`](REALISM.md)). `pnpm qa:bench` measures frame time and memory, `pnpm qa:motion` moves the camera along five paths and shows where one picture jumps to the next, `pnpm qa:compare` puts two builds side by side from the same cameras and measures how far they are apart (for a regression check on every kind of card there is: `--set regression --gpu gl,vulkan --max-change 1 --max-specks 40`), `pnpm qa:load` measures a cold start (`--net 10` over a connection of 10 Mbit/s, `--visitor` with the opening), and `pnpm qa:opening` shows what a visitor sees second by second.

More tools look inside. `pnpm qa:memory <build> <older build>` tells what the page, the browser's graphics process and the graphics card hold, as the system counts it. `pnpm qa:flame --dist <build with source maps> --stage start|street|walk|drive --out <name>` writes a flame graph of processor time by source file, with `--allocations` of new objects, or with `--held card|arrays|heap` of what is still held in memory, by who asked for it. `pnpm qa:programs <build>` weighs every shader program in the graphics process. `pnpm qa:card <build> <other build>` times the main pass of a picture on the graphics card, builds in quick turns. `pnpm qa:processor "<name>=<older build>" "<name>=dist"` measures what a visitor without a graphics card gets. Measure alone on the machine, and compare only builds measured in one run.

## Full suite, 2026-12-25 (name labels, dock and walk start)

Specs `tests/e2e/phase1..5.spec.ts`, captures in `reports/visual-qa/phase-1..5/`. 30 of 37 tests pass. The 7 failures are open interface defects:

- Walk mode on 1440 × 900: the destination readout covers the "Under development" badge.
- Walk mode: the selected building's label is hidden.
- Walk mode on 844 × 390: the joystick overlaps the readout.
- Walk-mode details sheet: covers the joystick and Run/Exit buttons at 390 × 844, and Run/Exit at 844 × 390.
- 844 × 390 overview: a building label sits under the bottom bar.
- Without WebGL, "Walk here" is still offered (all three sizes).

Seen in captures, not asserted: at 390 × 844 the "Link copied" message covers the "Under development" badge.

Not testable: the photo gallery and lightbox, because `data/buildings.json` lists no photos.

The sections below on Phase 1 describe the earlier interface (numbered badges and map key).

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

## Known limitations and warnings

- One upstream warning appears in the console during development and QA: `THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.` It comes from React Three Fiber 9.8.2 internals with Three.js 0.187 and does not affect behaviour.
- Touch checks use Chromium DevTools touch events, not a physical handset.
- Only the initial/overview, post-orbit, post-touch and credits states are captured. Phase 2–5 states will add their own capture sets after owner review.
