# Building appearance and site dressing

## `data/appearance.json`

Keyed by OSM id, separate from `data/buildings.json` (which stays the single file for names, floors and public photos). `styles` holds the palettes and facade flags; `buildings` assigns one to each of the 18 footprints. Contract: `AppearanceFile` in `src/contracts.ts`.

| Buildings (number) | Style | Evidence |
| --- | --- | --- |
| 13 CSE | `campus`, north portico with department sign | **photo** (`block4-cse`): white walls, yellow pilasters, arched windows, finials, portico |
| 20 University Building | `university`, east portico | **photo** (`main-block-front`, `main-block-side`): white walls, arched windows, white porch, turrets |
| 3, 4, 6, 7 | `pink`, `rose`, `arcade` | **video**: pink blocks with three gabled towers. Seen from above only, so ground floors, doors and backs are a guess |
| 2 | `pink`, `arcade` | **estimated**: drawn like its neighbours |
| 12, 16 | `white`, `milk`, `arcade` | **video**: white blocks, towers at both ends, round-columned porch, roof rooms; board on 12, striped east end on 16. Backs are a guess |
| 9 EC Department | `cream`, `arcade` | **video** (seconds in `seenAt`): cream arcade, flat west tower, gabled centre and east towers, porch on the plaza side |
| 5, 14, 15 | `cream`, `ivory`, `ochre`, `arcade` | **video**: same family as 9 and 13 |
| 1 Hostel | `hostel`, model `hostel` | **video**, from afar: beige south end, white rest, three low storeys, portico on the east. North, west and courtyard sides are a guess |
| 8 Blue Building | `blue`, model `blue` | **video**: glass front with round tower; the other three sides are a guess |
| 18 Food Mess | `hall`, model `hall` | **video**: one storey under round arches, bare columns on the roof. North and west sides are a guess |
| 19 | `weathered`, model `block` | **estimated**: only its roof is seen |
| 21 | `house`, model `kiosk` | **video**: one storey, stair, railing and domed kiosk on the roof; west side a guess. The low wall beside its stair and the object under the dome are left out |

The photos are private references in `references/private/` (git-ignored, never published). `photos` holds their ids, not paths.

### Looks read from the video

`evidence: "video"` needs `seenAt`, the seconds listed in [`VIDEO-SURVEY.md`](VIDEO-SURVEY.md). `levels`, `levelM` and `topM` are for drawing only and never replace `floors` in `data/buildings.json`. `arcade` describes a teaching block: `front` side, `runs` of bays from left to right as seen from outside (`tower`: `gable` or `flat`; `door`: bay with a ground doorway), `finials`, the `left` and `right` end walls, what opens in the tower side walls and the `porch`. `pnpm data:validate` checks that the bays fit the mapped wall.

The porch is its own field on purpose: `portico` also clears a wide forecourt of trees in the generated site details, and in the video trees stand close to these porches.

How strongly rain and dirt show (`wear`, 0 fresh to 0.9 streaked) is set per part of each model in `src/world/buildings/`; an end wall can bring its own in the data. It is read by eye. The older style fields `glass`, `arched`, `pilasters` and `finials` are still checked but no longer drawn from: each model decides these itself (`arcade.finials` for the roof turrets).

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
