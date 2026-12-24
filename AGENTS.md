# JEC World — working rules

JEC World is a browser-based 3D model of Jeppiaar Engineering College, Chennai. Read `README.md`, `docs/STATUS.md` and `docs/DATA-PROVENANCE.md` before changing it.

## Phase gates and pushes

- Work in the five agreed phases and **stop after each phase for owner review**. Do not start the next phase in the same handoff.
- **Commit and push every coherent, validated update.** The sequence is: implement → run checks and inspect screenshots → update `docs/STATUS.md` → `git add` only the intended files → commit → `git push origin main` → report the pushed SHA.
- Never report an update as finished while it is uncommitted, unpushed, or failing checks. If a push or check fails, stop and report it plainly.
- `SSN_3D/` is an ignored local reference clone. Never stage it and never copy its data, models, textures, photos or code.

## Data truth

- The supplied OSM extract is the only geographic source. The campus boundary is `way/1067904862`; only geometry inside it is kept.
- Building numbers **10, 11 and 17 are intentionally unused**. Never assign them or invent replacement numbers. Footprints without an entry stay labelled **Unnumbered**.
- Never invent building names, confirmed floor counts, entrances, roofs, windows, trees or lamps. Blank names and `null` floors stay unknown until the owner supplies them.
- Unknown floors render with the owner-approved default of 3 and must be marked as estimated. Display-only estimates (floor height, parapet, road widths, colours) are documented in `docs/DATA-PROVENANCE.md`.
- `data/buildings.json` is the single editable file for building names, floors and photo references. Do not create a second editable copy.
- Photos and other assets must be free-licensed or supplied by the owner with credit and permission recorded.

## Technical conventions

- Stack: Vite, React, TypeScript, Three.js, React Three Fiber. Static output only; no backend.
- World coordinates are metres: `+X` east, `+Y` up, `-Z` grid north (EPSG:32644, origin at the boundary centroid).
- Keep generated geographic data in `data/generated/campus.json`; regenerate with `pnpm data:build` and verify with `pnpm data:check`.
- Keep scene code under `src/world/`, interface code under `src/ui/`, and data access under `src/data/`.
- Package manager: pnpm. In this environment the binary may need `export PATH="$HOME/.local/share/pnpm/bin:$PATH"` first.
- Always run `pnpm build`, `pnpm test:data` and the relevant Playwright QA; inspect captured screenshots with the image viewer before calling a phase done.

## Credits

Keep `CREDITS.md` and the in-app credits current. OSM attribution must always read **© OpenStreetMap contributors** and link to the ODbL terms.
