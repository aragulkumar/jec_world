# Realism programme

Started 2026-12-26 on the owner's directive to make JEC World as close to a real place as a browser allows. The work runs in phases on `feature/next-update`; every phase states what was limiting, what was changed, what was measured and what is still open. Geography, building numbers, names, exclusions and the vehicle rules of `AGENTS.md` do not change.

## How it is judged

A build that compiles proves nothing about realism, so every phase is judged on pictures and numbers from the same places.

- **Pictures:** `pnpm qa:audit` captures ten fixed viewpoints (`scripts/qa/views.mjs`) from the production build. The state before the programme is kept in [`reports/visual-qa/realism/before`](../reports/visual-qa/realism/before).
- **Numbers:** `pnpm qa:bench` measures processor time, GPU time, draw calls, triangles and memory at six viewpoints, for a desktop and for a phone profile (390 × 844 touch screen at 2×, processor slowed four times). The state before is [`reports/performance/realism-before.json`](../reports/performance/realism-before.json).
- **Reference:** the owner's private photos and campus video. They are looked at, never copied into textures or published.

Timings are from one laptop (Intel Iris Xe, no frame limit). They compare one build with another; they do not predict a given phone. A real phone has not been measured.

## Before the programme

| Profile | View | Draw calls | Triangles | Processor ms | GPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 62 | 158,741 | 0.6 | 2.0 |
| Desktop | Street | 61 | 172,611 | 0.5 | 2.3 |
| Desktop | Gate | 74 | 227,823 | 0.6 | 2.8 |
| Phone | Aerial | 49 | 67,773 | 1.6 | 1.3 |
| Phone | Street | 47 | 64,511 | 1.6 | 1.5 |
| Phone | Gate | 67 | 92,804 | 1.3 | 2.2 |

GPU memory: 114 MB on the desktop profile, 34 MB on the phone profile. JavaScript heap: 15.5 MB and 15.0 MB.

What the pictures show, in order of how much it hurts:

1. Walls are one flat colour with no surface, reflections or change of sheen, and every edge is knife-sharp.
2. Trees past the first ring are faceted blobs, near ones are half-shells of leaves, palms are flat blades.
3. The ground is flat colour: turf, concrete and paving have no grain, joints, wear or edges.
4. Light comes from one sun and an even fill. Nothing darkens where surfaces meet, arches are too bright inside, and nothing reflects the sky.
5. The sky is a plain gradient; far towers float over a gap in the haze; the land ends in white.
6. At night every window has the same orange light.
7. People are blocky and their feet slide; vehicles stay level when they brake and turn.

## Phase 1: buildings, landmarks and street furniture

Pictures: [`phase-1`](../reports/visual-qa/realism/phase-1). Numbers: [`realism-phase-1.json`](../reports/performance/realism-phase-1.json).

**What limited it.** Four buildings had real detail; the rest shared a painted-on facade. No surface had grain, sheen or age, every edge was knife-sharp, and each landmark had its own way of making shapes and materials.

**What changed**

- Every building is a model made from its own entry in `data/appearance.json`. The shared painted facade is gone.
- Arches, windows, corridors, doors, sills, mouldings and pilasters have depth. The shader follows the view line into each opening, so the depth holds at every angle and costs no triangles.
- Walls, landmarks and street furniture share one table of twelve materials (`src/world/materials/kinds.ts`): plaster, concrete, roof screed, coated metal, granite, tile, gloss paint, steel, soil, leaf, water and wood, each with its own roughness, metalness, grain and way of ageing.
- Their fine structure is painted by the graphics card at start into one small picture per surface. No image file is shipped.
- Rain streaks below copings and sills, splashes at the foot of walls, standing-water marks on roofs and worn edges follow the shape of each building. How strong they are is set per building.
- Free edges are rounded by the light, inner corners are darker.
- Buildings, roof turrets, lamps, benches and bins change to a finer shape near the viewer.

**What it costs** (same laptop as above)

| Profile | View | Draw calls | Triangles | Processor ms | GPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 62 | 194,521 | 0.3 | 2.3 |
| Desktop | Street | 62 | 234,035 | 0.5 | 2.7 |
| Desktop | Gate | 74 | 263,299 | 0.6 | 3.3 |
| Phone | Aerial | 49 | 68,659 | 1.6 | 1.5 |
| Phone | Street | 48 | 73,378 | 1.8 | 1.4 |
| Phone | Gate | 67 | 93,690 | 1.9 | 2.3 |

GPU memory: 127 MB on the desktop profile (114 before), 37 MB on the phone profile (34 before). Script time at start: 2.5 s (2.1 s before). The first version needed 4.8 s, because the Intel driver took over four seconds to compile the program that paints the surfaces. Each noise is now called in one place and the loops cannot be unrolled, which brought that step down to 67 ms.

**Still open**

- Shaded walls look muddy and nothing beyond 80 m has a shadow: phase 2.
- Ground, turf and paving are still flat colour: phase 6.
- Sides of buildings that no reference shows stay plain and are marked as estimated.
