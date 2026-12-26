# Performance budget

Measured and target values are kept separate. Headless Chromium 158 with SwiftShader in this environment is a software renderer; its numbers describe workload, not real-phone frame rate.

## Massing baseline — measured (18-building inventory)

Build output (`pnpm build`, 2026-12-25):

| Asset | Minified / raw | Compressed |
| --- | ---: | ---: |
| Application JavaScript (React, Three.js, R3F, app, embedded campus data) | 1,193.30 kB | 326.57 kB gzip (Vite report) |
| CSS | 10.57 kB | 3.25 kB gzip |
| Instrument Sans woff2 (2 subsets) | 41,236 bytes | already compressed |
| Generated campus JSON on disk | 37 KB | 5,707 bytes gzip if served separately (it is bundled in JS) |

Initial transfer is therefore about **0.37 MB compressed** plus HTML; there are no external fonts, images, analytics or network calls.

Scene workload at the fitted initial view (from `?debug`):

| View | Renderer | Draw calls | Triangles | Shadow map | Camera distance from target |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop 1440 × 900, DPR 1 | SwiftShader | 84 | 1,277 | 2048² | 1,085 m |
| Phone 390 × 844, DPR 2 | SwiftShader | 84 | 1,277 | 2048² | 3,532 m |

The renderer is demand-driven (`frameloop="demand"`): no frames are drawn while the view is still, and orbit damping invalidates frames only while it settles. Camera near plane is adjusted with orbit distance to preserve depth precision.

Frame rate on a physical mid-range phone has **not** been measured. The 84 draw calls are within the preferred steady-state target and leave limited room for Phase 3 detail; Phase 3 must instance or merge additions rather than multiplying draw calls per window or tree.

## Phase 3 scene — measured (2026-12-25, SwiftShader, fitted initial view)

| View | Lighting | Draw calls | Triangles |
| --- | --- | ---: | ---: |
| Desktop 1440 × 900, high detail | day / dusk / night | 66 / 68 / 68 | 194,042 / 194,258 / 194,258 |
| Desktop 1440 × 900, low detail | day / dusk / night | 43 / 45 / 45 | 94,309 / 94,525 / 94,525 |
| Phone 390 × 844, low detail (default) | day / dusk / night | 43 / 45 / 45 | 94,309 / 94,525 / 94,525 |

Low detail meets the phone targets (< 100 draw calls, < 150,000 triangles). High detail exceeds 150,000 triangles, which the target does not cover.

## Current scene with surroundings — measured (2026-12-25, SwiftShader, fitted initial view)

| View | Draw calls (day / sunset / night) | Triangles (day / sunset / night) |
| --- | --- | --- |
| Desktop 1440 × 900, high detail | 54 / 78 / 78 | 206,251 / 245,660 / 245,660 |
| Desktop 1440 × 900, low detail | 52 / 54 / 54 | 129,559 / 129,771 / 129,771 |
| Phone 390 × 844, low detail (default) | 52 / 54 / 54 | 129,559 / 129,771 / 129,771 |

Low detail meets the phone targets (< 100 draw calls, < 150,000 triangles). These figures replace the Phase 3 measurements above.

## Realism programme

Measured with `pnpm qa:bench` before the programme and after each phase; the tables are in [`REALISM.md`](REALISM.md). The phone limits (150,000 triangles, 110 draw calls) stay for what is drawn picture after picture. Since phase 2 phones have shadows; a single picture that draws the kept shadows anew, every few steps, may take up to 170,000 triangles and 130 calls. Both are checked by `tests/e2e/budget.spec.ts`. To compare two builds, measure them in one run: `pnpm qa:bench --against /path/to/older/dist --out reports/performance/<name>.json`.

## Targets

| Area | Target | Phase | Status |
| --- | --- | --- | --- |
| Initial compressed JS + CSS + fonts | ≤ 1.2 MB; ideally ≤ 0.6 MB | 5 | 0.60 MB; the interface alone needs 0.17 MB |
| Steady-state draw calls | < 110 on phone quality | 3–5 | At most 45, checked by `tests/e2e/budget.spec.ts` |
| Rendered triangles | < 150,000 on phone quality | 3–5 | At most 102,000, checked by the same test |
| Device pixel ratio | ≤ 1.75, adaptive reduction on slow frames | 5 | Capped at 1.75 on high detail and 1.25 on low detail; reduced in steps on slow graphics cards (`src/sim/resolution.ts`); at most 720 × 450 pixels without a graphics card |
| Shadow cost | One 2048² map desktop; lower size or disabled on phone quality | 5 | Two maps of 2048² and one of 1024² on high detail, two of 1024² on low; still things are drawn into them only when needed |
| Repeated detail | Instanced windows, trees, lamps; merged static meshes; LODs for foliage | 3–5 | Done |
| External requests | None at runtime | 1–5 | None |
| 3D view, full map, photos, credits | Lazy-loaded; not in the first script | 4–5 | Done |
| Physical mid-range phone | Sustained target 30 FPS | 5 | Unmeasured; report as unverified |

## How to re-measure

1. `pnpm build && pnpm preview`
2. Open `http://127.0.0.1:4173/?debug` at the target viewport.
3. Read `window.__JEC_WORLD__.snapshot()` in the console (camera, draw calls, triangles, shadow settings).
4. Update this table and `docs/STATUS.md` before committing the change.
