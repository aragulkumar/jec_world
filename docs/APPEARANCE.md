# Building appearance and site dressing

## `data/appearance.json`

Keyed by OSM id, separate from `data/buildings.json` (which stays the single file for names, floors and public photos). `styles` holds the palettes and facade flags; `buildings` assigns one to each of the 18 footprints. Contract: `AppearanceFile` in `src/contracts.ts`.

| Buildings (number) | Style | Evidence |
| --- | --- | --- |
| 13 CSE | `campus`, north portico with department sign | **photo** (`block4-cse`): white walls, yellow pilasters, arched windows, finials, portico |
| 20 University Building | `university`, east portico | **photo** (`main-block-front`, `main-block-side`): white walls, arched windows, white porch, turrets |
| 2–7, 9, 12, 14–16 | `campus` | estimated, same family as block 4 |
| 1 Hostel | `hostel` | estimated |
| 8 Blue Building | `blue` | estimated from the supplied name only |
| 18 Food Mess, 19, 21 | `plain` | estimated |

The photos are private references in `references/private/` (git-ignored, never published). `photos` holds their ids, not paths.

### Assumptions to confirm with the owner

- The "main block" photos show building **20**. Nothing in the photos or OSM states this.
- Portico directions come from geometry: CSE faces north to the road and park; building 20 faces east, where the open ground is (the north side has a road about 12 m from the wall).
- No other building has a portico, because there is no evidence for one.
- Window spacing (`bayM`) and hex colours are read by eye, not measured.

## `data/generated/site-details.json`

Written by `scripts/generate-site-details.mjs` (fixed seed; run `pnpm data:build`, never hand-edit).

| Item | Status |
| --- | --- |
| Two private gates (`node/11292921402`, `node/13347580765`) | mapped |
| Wetland outline (`way/1131919642`, clipped to the boundary) | mapped |
| Trees, palms, shrubs, lamps, garden in front of building 20 | **estimated placement** |
| Walk spawn (40 m in front of the CSE portico) | gameplay choice, not a real entrance |

Portico forecourts hold no trees, shrubs or lamps: 35 m wide by 32 m deep at building 13, 48 m by 47 m at building 20 (its paved lawn), with an 18 m approach continuing to 60 m.

`scripts/validate-details.mjs` (part of `pnpm data:validate`) rejects placements on buildings, roads, the running track or the wetland, or outside the boundary. Clearances are in `scripts/site-geometry.mjs`.
