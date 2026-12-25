# Campus world

Everything visible in JEC World is generated in the browser from prepared map data. No GLB or downloaded model is used for buildings, ground or labels.

```text
data/source/map.osm ── normalize-campus.mjs ── data/generated/campus.json ─┐
data/buildings.json (owner-edited names, floors, flags) ───────────────────┴─ buildBuildingViews() ─┐
                                                                                                    ▼
                                                                         Canvas + CampusScene modules (src/world/)
```

## Data flow

- `scripts/normalize-campus.mjs` projects OSM lat/lon to EPSG:32644, subtracts the boundary centroid, clips to boundary `way/1067904862`, resolves multipolygon courtyards and writes `data/generated/campus.json`. `pnpm data:check` fails if the generated file is stale.
- `src/data/campus.ts` joins each generated footprint to its entry in `data/buildings.json` by `osm_id`. Entries with `remove: true` are skipped. Every generated footprint must have a valid numbered entry; missing entries or invalid numbers throw instead of inventing a label.
- Floors come from the owner file when supplied. `null` floors use `defaults.assumedFloors` (3) and are marked estimated in the summary and information.
- The owner-approved inventory is 18 buildings, numbered 1–9, 12–16 and 18–21. Numbers 10, 11 and 17 are never assigned, and the three owner-excluded footprints are removed in `scripts/normalize-campus.mjs`.

## Rendering modules

Scene code is under `src/world/`, interface code under `src/ui/`, data access under `src/data/`. Shared types are in `src/contracts.ts`.

| Part | What it does |
| --- | --- |
| Facades | Procedural arched windows, concrete sunshades, pilasters, floor bands, plinths, parapets, finials, porticos, estimated doors and roof stair heads, driven by `data/appearance.json` (see [`APPEARANCE.md`](APPEARANCE.md)). |
| Scenery | Lamps, gates and wetland from `data/generated/site-details.json`, built by `scripts/generate-site-details.mjs`. |
| Planting | `src/world/Vegetation.tsx`: site trees and shrubs, further trees from a fixed seed (`foliage.ts`), woods outside. Each has a cheap distant form; those near the walker or a close orbit view are swapped for trunks with limbs and leaf-card crowns, with flowering bushes and grass tufts. |
| Streets | `src/world/Streets.tsx`: dashed centre line, raised yellow and black kerbs, a compound wall along the boundary with closed grille gates where roads meet it, benches and bins (`furniture.ts`, solid in walk mode). |
| People | `src/world/people.ts`: one original rounded character with colour, hair and clothing variants (`personLook(index)`), drawn as instanced parts so a crowd costs ten draw calls and about 500 triangles a person. `createPeople(capacity, fine)`: crowds should leave `fine` off; the one student uses it. |
| Surroundings | Unlabelled, non-selectable OpenStreetMap buildings, roads, water, green areas and railway from `data/generated/surroundings.json`, fading into the sky at the edge of the extract. |
| Ground and roofs | A procedural patchwork texture, grain, and canvas-drawn grass and asphalt detail (`src/world/ground.ts`, `textures.ts`), rooftop units and water tanks. |
| Lighting | Warm morning, sunset and night (`day`, `dusk`, `night` in code). Lit windows and lamp glow at night, without a light per lamp. On high detail the sun shadow covers the whole campus from afar and narrows to 80 m around the viewer up close; low detail uses soft contact shade. |
| Walk mode | Original rounded student, follow camera, keyboard and touch controls, collision in `src/data/collision.ts`. Walking starts in front of the selected building, otherwise near the viewed spot. Trees that would block the camera are hidden. Benches, bins and trunks are solid; bushes, kerbs and grass are not. The boundary stops the walker at the wall and its gates. |
| Driving | `src/world/life/`: an original rounded hatchback, physics from `src/sim/vehicle.ts`, keyboard and touch input, chase camera that avoids walls, brake lamps and a headlight patch after dark. A vehicle stays where it is left and can be boarded again; it is solid to the walker, and it brakes rather than drive into a person. |
| Camera | Orbit controls, fly-to the selected building, framing that stays clear of open panels. |
| Diagnostics | `?debug` exposes camera, draw counts, mode and walk position for QA. |

## Coordinates and layers

World units are metres with `+X` east, `+Y` up and `-Z` grid north. Shape outlines are built in shape-space `(x, -z)` and rotated into the XZ plane. Extrusions rise from `Y = 0`.

Flat layers use small display offsets to avoid z-fighting: grass 0.05 m, parks 0.10 m, track area 0.15 m, service roads 0.20 m, track line 0.22 m, footways 0.25 m. Buildings sit on the campus slab at `Y = 0`.

The camera is demand-driven (`frameloop="demand"`), so frames render only while the view changes. Orbit damping and reset invalidate the demand loop. The near plane follows the orbit distance (2% of distance, clamped 0.5–120 m) so layered ground polygons remain depth-accurate when zoomed far out on a phone.

## What is measured and what is estimated

Full list: [`DATA-PROVENANCE.md`](DATA-PROVENANCE.md).

- **Mapped**: boundary, footprints and courtyards, roads, footways, park, grass and track outlines, two gates, wetland, and the surrounding footprints, roads, water, green areas and railway.
- **Owner-supplied**: building numbers, available names, supplied floor counts.
- **Photo-guided**: the look of buildings 13 and 20 (building 20 is an assumption about which block the photos show).
- **Estimated**: all other facades, trees (including the extra cover and outside woods), shrubs, flowers, grass tufts, lamps, kerbs, road markings, the compound wall and gate grilles, benches, bins, doors, sunshades, stair heads, paving, field patchwork, rooftop units and tanks, heights of surrounding buildings (a uniform 5 m), floor heights, widths and colours.

## Current limits

- No terrain elevation and no interiors.
- The follow camera pulls in for walls, not for trees or portico roofs.
- Frame rate on a physical phone has not been measured.
