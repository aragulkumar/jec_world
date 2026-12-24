# Credits and licences

## Geographic data

- **© OpenStreetMap contributors** — map data licensed under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Attribution and licence: <https://www.openstreetmap.org/copyright>.
- Source extract: the owner-supplied `map.osm` file, stored unchanged at `data/source/map.osm`. Campus boundary: [`way/1067904862`](https://www.openstreetmap.org/way/1067904862) (Jeppiaar Engineering College).
- Derived geometry in `data/generated/campus.json` is a Produced Work / Derivative Database of the OpenStreetMap data and is likewise available under ODbL 1.0.

## Owner-supplied data

- Building numbers, names, floor entries and removal flags originate from the owner-supplied `building names.json`, migrated to `data/buildings.json`. Blank names and null floors remain unknown. Building numbers 10, 11 and 17 are intentionally unused.
- No photographs have been supplied or used yet. When added, each photo must record its credit and permission in `data/buildings.json` and be listed here.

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

Dependency licence texts are available from their published packages. All other code, geometry, generated materials and documentation in this repository are original to JEC World unless stated above.
