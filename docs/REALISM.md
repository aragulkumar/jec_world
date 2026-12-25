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
