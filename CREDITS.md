# Credits and licences

## Geographic data

- **© OpenStreetMap contributors** — map data licensed under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Attribution and licence: <https://www.openstreetmap.org/copyright>.
- Source extract: the owner-supplied `map.osm` file, stored unchanged at `data/source/map.osm`. Campus boundary: [`way/1067904862`](https://www.openstreetmap.org/way/1067904862) (Jeppiaar Engineering College).
- Derived geometry in `data/generated/campus.json`, `data/generated/surroundings.json` (context outside the boundary) and the mapped gates and wetland in `data/generated/site-details.json` is derived from OpenStreetMap data and is likewise available under ODbL 1.0.

## Owner-supplied data

- Building numbers, names, floor entries and removal flags originate from the owner-supplied `building names.json`, migrated to `data/buildings.json`. Blank names and null floors remain unknown. Building numbers 10, 11 and 17 are intentionally unused.
- The current inventory is 18 buildings. Footprints `way/1067904812` and `way/1067904818` are excluded by owner decision and are not drawn, listed or numbered. `way/1067904831` and `way/1067904832` (one glass building) are drawn, but not listed, named or numbered.
- **College photo permission:** the owner confirmed on 2026-12-25 that Jeppiaar Engineering College has given permission to use campus building photographs for JEC World. The permission record lives in `docs/artifacts/college-permission-record.md`. Per the owner's instruction, no college photo-credit line is shown in the live interface; credits and permission details are kept in this repository only.
- Three campus photographs supplied by the owner on 2026-12-25 were used only as private visual references for modelling. Their original source and rights are unconfirmed, so they are not committed or published.
- Two street pictures of the main gate (Google Street View, April 2026), supplied by the owner on 2026-12-26, were used the same way: to look at while modelling. They are Google's, and are not committed, published or used as textures.
- No photographs have been added to the project yet. When supplied, each photo's caption, credit and permission metadata will be recorded in `data/buildings.json` and this file, and the public assets listed here. Photo credit metadata is repository information and is not displayed in the live interface.

## Architecture inspiration

- [SSN World / SSN_3D](https://github.com/Itz-mehanth/SSN_3D) (MIT licence) inspired the project architecture only: offline geographic normalisation, generated runtime world modules, provenance notes, visual QA and pushed-milestone workflow. No SSN code, data, models, textures, photos or names are used. The local reference clone is ignored by git.

## Software

| Package | Version | Licence |
| --- | --- | --- |
| React / React DOM | 19.3.1 | MIT |
| Three.js | 0.187.0 | MIT |
| React Three Fiber | 9.8.2 | MIT |
| Vite | 8.4.4 | MIT |
| TypeScript | 7.0.2 | Apache-2.0 |
| proj4 | 2.20.9 | MIT |
| polygon-clipping | 0.15.7 | MIT |
| fast-xml-parser | 5.12.2 | MIT |
| Instrument Sans variable font (`@fontsource-variable/instrument-sans`) | 5.3.1 | SIL Open Font License 1.1 |
| Playwright | 1.66.0 | Apache-2.0 |
| pnpm | 12.30.1 | MIT |

`scripts/qa/windows.mjs` downloads Wine (LGPL-2.1-or-later), DXVK (zlib), Node.js (MIT), Chrome for Testing (Google's terms) and Microsoft's `d3dcompiler_47.dll` into a cache folder of whoever runs it. None of them is part of this repository or of the site.

Dependency licence texts are available from their published packages. All other code, geometry, generated materials and documentation in this repository are original to JEC World unless stated above.

## College logo

`public/brand/jec-logo.png` is the Jeppiaar Engineering College emblem, cropped from an image the owner linked (Pinterest pin 967429563685311073). It belongs to the college, not to this project. Added at the owner's request; written permission is not yet recorded here.
