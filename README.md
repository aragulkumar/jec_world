# JEC World

A browser-based 3D model of **Jeppiaar Engineering College, Chennai**, built from a supplied OpenStreetMap extract and owner-supplied building numbers. Stack: Vite, React, TypeScript, Three.js and React Three Fiber. Static output only; no backend.

> Status: **Phase 1 in progress**. The project scaffold and source inputs are in place; the campus viewer follows in the next commits. See [`docs/STATUS.md`](docs/STATUS.md).

## Source data

- `data/source/map.osm` — unchanged owner-supplied OSM extract. Campus boundary: `way/1067904862`.
- `data/buildings.json` — the single editable file for building numbers, names, floors, removal flags and photo references. Numbers 10, 11 and 17 are intentionally unused.
- `data/generated/campus.json` — generated local-metre geometry (never edit by hand).

## Development

```sh
export PATH="$HOME/.local/share/pnpm/bin:$PATH"
pnpm install
pnpm dev
```

Checks:

```sh
pnpm data:check
pnpm build
pnpm test:data
pnpm test:e2e
```

See [`AGENTS.md`](AGENTS.md) for phase and data rules, [`docs/DATA-PROVENANCE.md`](docs/DATA-PROVENANCE.md) for sources and estimates, and [`CREDITS.md`](CREDITS.md) for attribution.

Map data **© OpenStreetMap contributors**, licensed under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
