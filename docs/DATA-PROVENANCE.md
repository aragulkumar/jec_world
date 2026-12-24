# Data provenance

## Sources

| Input | Role | Provenance |
| --- | --- | --- |
| `data/source/map.osm` | Only geographic source: campus boundary, building footprints, roads, footways, track, parks and grass | Owner-supplied OpenStreetMap extract, unchanged. SHA-256 `0d626060cc860ab73e01d5b25b08540b50fe0772ec664d1dbbf5f299db63a1ce`. Boundary [`way/1067904862`](https://www.openstreetmap.org/way/1067904862). **© OpenStreetMap contributors**, ODbL 1.0. |
| Owner-supplied building names file | Building numbers, partial names, partial floor counts and removal flags | Migrated into `data/buildings.json`; no second editable copy is kept. Source SHA-256 `8e3dc7b3ae7e0e53eb137f71db30493382fe38b67a6d70b5ef55bbf0de9e6075`. |
| Owner decision (2026-12-25) | Remove three unassigned footprints and keep 18 numbered buildings | `way/1067904818`, `way/1067904831`, `way/1067904832` excluded in `scripts/normalize-campus.mjs` and removed from `data/buildings.json`. Source OSM stays unchanged. |
| `data/generated/campus.json` | Deterministic local-metre geometry consumed by the viewer | Generated only by `scripts/normalize-campus.mjs` from the OSM input above. Never edit by hand. |

The local `SSN_3D/` clone is an architectural reference only. It is ignored by git and none of its data, models, textures, photos, names or code are inputs to this project.

## Projection and coordinate frame

- Projection: WGS 84 / UTM zone 44N (**EPSG:32644**) through `proj4` (`+proj=utm +zone=44 +datum=WGS84 +units=m +no_defs +type=crs`).
- Origin: area centroid of the boundary ring in UTM: easting **415433.168 m**, northing **1422477.920 m** (inverse-projected to about 80.2205977° E, 12.8662947° N).
- World frame: metres, `+X` east, `+Y` up, `-Z` grid north; therefore `+Z` is south. Ground datum is flat at `Y = 0`; OSM supplies no elevation.
- Boundary: 52 unique vertices (53 including the closing repeat), **851.909 m** east–west by **737.228 m** north–south, enclosing **360,962.4 m²** on the UTM grid.

## Inventory after owner exclusions and boundary clipping

| Layer | Count | Notes |
| --- | ---: | --- |
| Building footprints | **18** | 16 closed ways plus 2 multipolygon relations (`relation/14231039`, `relation/14231040`) with courtyards preserved as holes. |
| Numbered buildings | **18** | Numbers 1–9, 12–16, 18–21 from the owner file. |
| Owner-excluded footprints | 3 | `way/1067904818` (~227.9 m²), `way/1067904831` (~264.4 m²), `way/1067904832` (~126.7 m²). Not drawn, listed or numbered. |
| Service roads | 29 | Ways intersecting the boundary; 3 are clipped at the boundary. |
| Footways | 6 | All inside the boundary. |
| Running-track area | 1 | `way/1067904833`, ~11,864 m². |
| Running-track line | 1 | `way/1067904834`, a short mapped track segment. |
| Parks | 2 | `way/1067904835`, `way/1067904838`. |
| Grass areas | 4 | `way/1067904800`–`1067904803`. |

Outside buildings and other outside features are excluded. Multipolygon members are assembled into closed rings before polygon union and courtyard difference; the feature is then intersected with the boundary. Road and track lines are split at boundary crossings and only the inside sub-segments are kept. All generated vertices satisfy the inside-or-on-boundary check in `tests/data.test.mjs`. `campus.meta.counts.excludedBuildings` records the three owner-excluded IDs.

## Building numbers, unknowns and exclusions

- The owner-approved inventory is **18 buildings**. Building numbers **10, 11 and 17 are intentionally unused** and must never be assigned.
- `way/1067904818`, `way/1067904831` and `way/1067904832` are explicitly excluded by owner decision. They have no entries in `data/buildings.json` and do not appear in the generated world.
- Of the 18 numbered entries, 8 have blank names and 7 have `floors: null`. Names and floors remain unknown until the owner supplies them.
- All 11 supplied floor values are 3. The owner-approved default for `floors: null` is 3 floors; the viewer marks these heights as estimated. No confirmed floor count is inferred from imagery or assumptions.

## Measured versus estimated

| Item | Status | Basis |
| --- | --- | --- |
| Boundary, footprints, courtyards, road/footway centrelines, park/grass/track outlines | Mapped | OSM extract, clipped and projected as described above. |
| Building numbers 1–9, 12–16, 18–21 | Owner-supplied | `data/buildings.json`. Numbers 10, 11 and 17 are unused. |
| Supplied names and floors | Owner-supplied | Blank names and null floors stay unknown; nothing is filled in from imagery or guesswork. |
| Height of `floors: null` buildings | Estimated | Owner-approved display default of 3 floors. |
| Storey height, parapet | Display estimate | 3.2 m per floor plus a 0.9 m parapet for the massing model. |
| Road and path widths | Display estimate | 4.6 m service roads, 1.8 m footways, 3.0 m track line; OSM tags do not give widths here. |
| Colours, labels and layer offsets | Display styling | Chosen for legibility; not claims about real paint, roofing or materials. |
| Trees, lamps, entrances, roofs, windows, signs, terrain elevation | Not present | Not mapped and not yet supplied. Phase 3 requires owner photos. |

## Photo permission and credits

- On 2026-12-25 the owner confirmed that Jeppiaar Engineering College has given permission to use campus building photos for JEC World. See `docs/artifacts/college-permission-record.md`.
- Permission and photo credit metadata are kept in repository information (`CREDITS.md`, `data/buildings.json`, docs) only. Per owner instruction, **no college photo-credit line is displayed in the live interface**.
- OSM attribution **© OpenStreetMap contributors** remains visible in the live interface and is a separate legal requirement.
- No photographs have been added yet.

## Licences

OSM source and derived geometry are provided under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Attribution: **© OpenStreetMap contributors**. See `CREDITS.md` for software and asset credits.
