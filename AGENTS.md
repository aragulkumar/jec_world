# JEC World — working rules

JEC World is a browser-based 3D model of Jeppiaar Engineering College, Chennai. Read `README.md`, `docs/ROADMAP.md`, `docs/STATUS.md` and `docs/DATA-PROVENANCE.md` before changing it.

## Phase gates and local commits

- Work in the five agreed phases and **stop after each phase for owner review**. Do not start the next phase in the same handoff.
- **Commit every coherent, validated update locally.** The sequence is: implement → run checks and inspect screenshots → update `docs/STATUS.md` → `git add` only the intended files → commit → report the local SHA.
- **Do not push to GitHub or deploy unless the owner explicitly asks.** From Phase 2 onward the owner has paused GitHub pushes. `origin` stays at the last approved pushed commit; local `main` may be ahead. Never run `git push`, enable Pages, or trigger a deployment without explicit instruction.
- The Phase 1 site is live at `https://jec.aragulkumar.com/` through Vercel. Do not change or redeploy it implicitly.
- Never report an update as finished while it is uncommitted or failing checks.
- `SSN_3D/` is an ignored local reference clone. Never stage it and never copy its data, models, textures, photos or code. Use it for architectural ideas only.

## Owner update, 2026-12-25

The owner asked for Phases 1–5 to be executed in one run, with checks after each phase (this replaces the stop-after-each-phase gate for this run). No push, no deployment. The owner also approved adding trees, windows and similar scenery in suitable places; it must be marked as estimated. Photos copied to `references/private/` are reference only and are never published or committed.

The owner then supplied a larger OSM extract (about 1.8 × 1.2 km) so the campus sits in its real surroundings. Geometry outside the boundary may be drawn as plain, unlabelled context. The campus itself, its numbering and its exclusions are unchanged, and the camera and walker stay focused on the campus.

Owner decisions, 2026-12-25 (later): `way/1067904812` is excluded and gets no number. Map labels and lists show building **names**, not numbers; numbers stay in the data only. A building with no supplied name gets no label, and no name is invented. The interface should follow the style of SSN World, using our own code and assets only.

Owner decisions, 2026-12-25 (moving campus): steps 0–7 in `docs/ROADMAP.md` "Moving campus" are approved and run without a stop between steps. Commit each step locally; **no push until the owner says so**. Vehicles, people, traffic, parking spots, gate and street furniture are illustrative and marked as estimated. Later ideas listed there are not approved yet.

Owner update, 2026-12-25 (campus video): the owner supplied a video of the whole college and allowed it as a **reference** to make the model accurate, with animation in the spirit of SSN World.

- The video, its frames and crops stay in ignored folders. Never commit or publish them and never use them as textures.
- Looks, signs, landmarks, courts and planting seen in the video may be modelled even where OSM has none. What was seen is recorded in `docs/VIDEO-SURVEY.md`, measured positions in `data/landmarks.json`, building looks in `data/appearance.json` with evidence `video`. Anything not seen stays estimated.
- No likeness of real people: no faces, portraits or recognisable statue.
- Level counts read from the video are for drawing only; `floors` in `data/buildings.json` remains the owner's.
- The four excluded footprints stay out, including the glass building by the avenue, until the owner decides.

Owner decisions, 2026-12-25 (evening):

- Building 12 is named "School of Engineering & Technology".
- The Food Mess (18) has a ground floor only (`floors` is 1).
- The two-storey glass building north of the entrance road (`way/1067904831` and `way/1067904832`) is added. This replaces its earlier exclusion. It gets no number, no name and no label, and the inventory stays at 18 numbered buildings. `way/1067904812` and `way/1067904818` stay excluded.

Owner decisions, 2026-12-26 (vehicles inside the campus):

- Only cars come inside the gate, and the college's own buses. Students park their bikes outside; guests come in by car for events.
- Eight student motorbikes are parked in a row outside the main gate. Inside the gate no motorbike, bicycle or auto-rickshaw is parked, and none drives by itself anywhere.
- At most three cars are inside at a time: two parked and one moving. What the visitor drives comes on top.
- The Drive menu keeps all five vehicles for the visitor to the site: car, bicycle, motorbike, auto-rickshaw and college bus. Everyone else walks.
- These rules go before what the video shows. Commit locally; **no push until the owner says so**.

Owner update, 2026-12-26 (main gate):

- The owner supplied two street pictures of the main gate (Google Street View, April 2026) to model it after. They are for looking at only: they stay in the ignored `references/private/`, and are never committed, published or used as textures.
- Two security guards in blue shirts stand at the gate. They are generic figures, no likeness of anybody.
- The pictures show more parked motorbikes, an auto-rickshaw and a car. The vehicle rules above go before them.

Owner decision, 2026-12-26 (pull requests of the realism work):

- Every finished category of the realism work (`docs/REALISM.md`) is pushed as a pull request of its own, for GitHub user `kushvinth` to review. This replaces "no push" for these branches only.
- The branches are `realism/1-buildings`, `realism/2-light` and so on. Each builds on the one before, and the first merges into `feature/next-update`, whose draft pull request into `main` collects them.
- `main` and the live site stay as they are until the owner says so.

Owner decision, 2026-12-26 (after the merge):

- `kushvinth` merged the realism work, #1 to #13, into `main`, which put it on the live site.
- The last changes to it (`docs/REALISM.md`, both follow-ups) go straight to `main` once all tests have passed. This is for those changes only; anything later needs the owner's word again.

Owner update, 2026-12-28 (driving and optimisation):

- A visitor could not drive and went to a computer for it. Driving is to work for everybody, on a phone and on a computer.
- A second round of optimisation: memory and processor, found with flame graphs.
- Commit every update locally, straight on `main`, without other branches. **No push** until the owner has read the report and says so.
- The owner read the report and said so on 2026-12-29: this work goes to `main`, which puts it on the live site. Anything later needs the owner's word again.

Owner update, 2026-12-30 (Windows):

- The 3D view crashed in Edge on a Windows laptop ("The graphics context was lost", later "3D view unavailable"). It is to work there.
- Commit every update locally, straight on `main`. **No push** until the owner says so.
- The owner read the report and said so on 2026-12-31: this work goes to `main`, which puts it on the live site. Anything later needs the owner's word again.

## Data truth

- The supplied OSM extract is the only geographic source, except for features measured from the owner's video (`data/landmarks.json`). The campus boundary is `way/1067904862`; only geometry inside it is campus data. Geometry outside it is surroundings only.
- The owner-approved current inventory is **18 buildings**, numbered 1–9 and 12–16, 18–21. Building numbers **10, 11 and 17 are intentionally unused** and must never be assigned.
- The four unassigned footprints `way/1067904812`, `way/1067904818`, `way/1067904831` and `way/1067904832` are **excluded by owner decision**. Keep them in the exclusion list in the normalizer and document the exclusion; do not draw, list or number them.
- Never invent building names, confirmed floor counts, entrances, roofs, windows, trees or lamps. Blank names and `null` floors stay unknown until the owner supplies them.
- Unknown floors render with the owner-approved default of 3 and must be marked as estimated. Display-only estimates (floor height, parapet, road widths, colours) are documented in `docs/DATA-PROVENANCE.md`.
- `data/buildings.json` is the single editable file for building names, floors and photo references. Do not create a second editable copy.
- Photos and other assets must be free-licensed or supplied by the owner/college with permission recorded. The owner confirmed college permission for campus building photos; record it in the repository only. **Do not add a college photo-credit line to the live interface.** OSM attribution must remain visible in the live interface. Photo credit/licence metadata stays in `data/buildings.json` and repository docs.

## Technical conventions

- Stack: Vite, React, TypeScript, Three.js, React Three Fiber. Static output only; no backend.
- World coordinates are metres: `+X` east, `+Y` up, `-Z` grid north (EPSG:32644, origin at the boundary centroid).
- Keep generated geographic data in `data/generated/campus.json`; regenerate with `pnpm data:build` and verify with `pnpm data:check`.
- Keep scene code under `src/world/`, interface code under `src/ui/`, and data access under `src/data/`.
- Package manager: pnpm. In this environment the binary may need `export PATH="$HOME/.local/share/pnpm/bin:$PATH"` first.
- Always run `pnpm build`, `pnpm test:data`, data validation and the relevant Playwright QA; inspect captured screenshots with the image viewer before calling a phase done.
- After a change of a shader run the browser tests for Windows too (`pnpm qa:windows pnpm exec playwright test`): Direct3D refuses things that every other driver accepts.

## Credits

Keep `CREDITS.md` current. OSM attribution in the live interface must always read **© OpenStreetMap contributors** and link to the ODbL terms. SSN World is credited as architecture inspiration only.
