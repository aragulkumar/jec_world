# Status

Updated: 2026-12-31

## The 3D view on Windows (on `main` since 2026-12-31)

The owner opened the site in Edge on a Windows laptop: "The graphics context was lost", again after every reload, and later "3D view unavailable".

**Cause.** Browsers on Windows hand shaders to Direct3D. Its compiler refuses to compare a shadow at a chosen level of detail in a vertex program (`error X4532: cannot map expression to vs_5_0 instruction set`), which is what the grass did to read its shade. Chrome and Edge call such a program linked all the same and crash when the first blade of grass is drawn, every time. Firefox leaves the grass out and goes on. After a second crash the browser keeps 3D from the page for two minutes, unless the visitor reloads it by hand, and after a third from every site until it is started anew; that is the second message. Played back with Chrome for Windows on the build that was live then (`c939c65`): the opening flight ends after 16 seconds, the first grass is drawn after 20, and after 21 the page says "The 3D view stopped".

**Since when.** Since the realism programme went live on 2026-12-26 (`69a0cad`), in Chrome and Edge on Windows. The driving update of 2026-12-29 did not bring it: the builds before it crash in the same way. No test noticed, because all of them ran on Linux, where every compiler accepts the shader.

| Step | What changed |
| --- | --- |
| 1 The cause | The grass asks for its shade in the way Direct3D allows in a vertex program. The answer is the same |
| 2 One bad shader is not the end | Every program is looked at before it is drawn with, also for what Direct3D writes into its log. One that is refused draws nothing: with the old mistake put back in, only the grass is missing and the scene goes on |
| 3 After a crash | The scene starts again by itself, in the same canvas. High detail that crashes within a minute comes back as low detail. A second crash within ten minutes ends it, before the browser gives up 3D altogether. What a phone or a sleeping laptop takes from a page nobody looks at does not count |
| 4 What the visitor reads | "One moment…" while it starts again; if it does not, what to do, and "Open the map", the flat map that needs no 3D. The old "Reload" button is gone: after a second crash the browser gives 3D back only if the visitor reloads the page, not if the page does it. Names of buildings no longer lie over the message, and it can be read at night |
| 5 Windows in the tests | `pnpm qa:windows` runs the tests and tools with Chrome for Windows and Microsoft's compiler ([`VISUAL-QA.md`](VISUAL-QA.md)) |
| 6 Taps after a swipe | Found by those tests: after a quick swipe Chrome takes the page to be gliding on and spends the next tap on stopping it, so the button under the finger does nothing. On Windows this took every first tap, even seconds later, on Linux one that came within a few tenths of a second. The scene, the names, the joystick and the arrows now keep swipes to themselves, and every tap counts |

**Checked:**

| What | Result |
| --- | --- |
| All 90 browser tests in Chrome 159 for Windows, Direct3D 11, Microsoft's compiler | All pass at the first try, and the graphics never crash unasked |
| The graphics process crashed for real, twice, on Windows and on Linux | Back by itself with low detail after the first time, the message after the second, back again when the visitor reloads the page |
| The same 90 tests on Linux, on the Intel and on the Nvidia card | All pass |
| The build that was live until then (`c939c65`) against this one on Linux, 23 views on both cards | No measurable difference, 0.00 % in every view |
| This build on Linux against the same on Windows, 23 views | At most 0.10 % apart |
| Direct3D 10.1, as laptops from about 2011 have it | Every shader is accepted, the picture is right |
| Windows with four slow processor cores | First picture after 12 seconds (6 with all cores); no draw holds the graphics up for more than a quarter of a second |
| Firefox 162 for Windows | Works, with the grass that was missing there |
| Six places to swipe and then tap at once, with emulated fingers, on Windows and on Linux | No tap is lost. With the build before, all six were lost on Linux |
| Data and logic, 188 tests | All pass |

**Not checked:** a real Windows computer, with a graphics driver and a touch screen of its own, and Edge itself. If it still fails there, the text of `edge://gpu` tells why.

## Driving for everybody (on `main` since 2026-12-29)

A visitor could not drive on the phone and went to a computer. Tried out on the build that was live then (`e364926`) with 14 emulated screens, the engine of iPhone and iPad, and drivers who steer at random:

| What stopped people | Now |
| --- | --- |
| Somebody stood before the car, which braked and could then go neither on nor back: 6 of 11 random drives ended like that for good | People step aside for a driver who presses the pedal or sounds the horn, and one can always back away |
| For somebody in the way the car stopped dead, from 36 km/h to 0 in one picture | It brakes as hard as a driver would and stops half a metre short |
| Holding the brake never went over into reverse, so the car seemed broken at a wall | It stops, holds for half a second, then reverses; the pedal is labelled "Reverse" while the vehicle stands |
| A tap on "Go" did nothing, and nothing said that it has to be held | A tap moves the vehicle a little, and "Hold Go to drive" shows until it does |
| While walking there was no way to a vehicle | "Drive ▾" while walking too |
| Tablets with a keyboard and laptops with a touch screen got no pedals | The first touch brings them |
| On narrow phones ▶ touched the brake, and "Get out" lay over the car | Four pads side by side from 320 px on, larger on tablets; one thumb may slide from pad to pad |
| Wedged in, one had to leave the car | After 3.5 s "Stuck? Back to the road" shows (key R at any time) |

On 320 px phones "Night" was cut off as well; all five times of day fit now. The speed could not be read in front of a white wall; it has a fine dark edge now. The logic is in `src/sim/pilot.ts`, apart from the picture, and tested by drivers at random in `tests/pilot.test.mjs`. Not tried: a phone one can hold.

## Less memory and less work, second round (on `main` since 2026-12-29)

Every step is found with a flame graph or a heap snapshot, measured in the same run against the build that was live until then (`e364926`, "live" below), and compared with it in 23 pictures on an Intel Iris Xe and an RTX 4060.

Found on the way, on the live site as well: **pressing HD took all sun shadows, the grass and the skyline in the windows away until the page was loaded again.** The new detail level was in use before the old one cleaned up, and the old one cleared what both share. `tests/e2e/same.spec.ts` compares the picture before and after, and does the same for a lost graphics context.

| Step | What changed | Measured |
| --- | --- | --- |
| 1 The page | Shapes that never change stay on the card only; plants are one table instead of 7,000 objects; walls are filed only where they come near; shader texts go once linked; the scripts are stored with one byte a character instead of two | Desktop, page: 86 to 70 MB (an empty page needs 37); script heap 22.6 to 17.2, arrays 12.8 to 5.9. Phone: 78 to 67. Pictures: 0 to 0.02 % of pixels differ |
| 2 The shaders | The programs that paint textures go after use; the traffic of the main road, letters, flags, the gate leaf, the fountain and nets share one program instead of six; a change of the detail level leaves no programs behind | Desktop: 41 to 28 programs, 66.6 to 51.7 MB in the driver, 6.2 to 4.1 s to compile one after another. Graphics process: 138 to 122 MB, phone 120 to 107; after pressing HD twice 222 to 133, phone 202 to 115. Pictures: 0 to 0.04 % of pixels differ |
| 3 The pixels | What is lit has a pixel program of our own instead of three's general one; all shadow maps lie in one picture; pictures are read in groups, so the card waits once instead of ten times. A first form, with a loop over the shadow maps, was smaller but 5 % slower than step 2 (the loop alone costs 7 to 8 %) and was thrown away | Card time of the main pass on the Intel card against the live build: 7 to 9 % less at the gate, on the street and from the air, but only 1 to 2 % on the avenue and at the sports ground; see step 5. Programs 51.7 to 49.1 MB, 4.1 to 3.6 s. Pictures: 0 to 0.03 % of pixels differ; low detail chosen on a computer now looks as it does on a phone (on the live site its shadows are gone) |
| 4 The processor | Everybody on the campus asks only those who are near instead of all 134; random habits are remembered while they last (a third of the time for drawing people went into one sine); numbers are handed over in objects, so that V8 need not wrap each of them | Driving, phone profile: 8.8 to 7.1 ms of processor work a picture, 20 % less. New objects while walking: 823 to 285 KB a picture. The simulation alone: 0.55 to 0.15 ms, and not one of its numbers changed over six minutes with 134 people |
| 5 Leaves and nets | Plants are shaded 8 pixels at a time instead of 16, for of 16 side by side one nearly always lies on a leaf and none could be skipped; nets, which had become dearer in step 2, leave out the gaps between their threads | Far plants 18 to 28 % less card time, near ones 10 % on the avenue, nets 40 % at the sports ground. Main pass on the Intel card against the live build, all steps together: 10 to 14 % less on a computer by day, 8 to 13 % at night, 3 to 10 % in the phone profile, at every place. Pictures: 0 to 0.03 % of pixels differ |

All together, live against now: 8 to 10 % less memory on the Intel card (desktop 534 to 492 MB, phone profile 346 to 312), 5 % on the RTX; what the scripts hold fell by a third, and after a change of the detail level the graphics process holds 40 % less. The buildings begin to rise 1.7 to 1.8 s sooner, and a whole picture takes on average 11 % less time on a computer and 15 % less in the phone profile. Every number, and what was tried without gain, is in [`REALISM.md`](REALISM.md), "Second round of optimisation".

**Checked on the finished build:** types, data check and validation, 184 data tests; 23 regression views on both cards (0 to 0.03 % of pixels differ from the live site, apart from low detail chosen on a computer, see step 3); the browser suite, 85 of 85 on the Intel card and on the RTX; driving once more in the engine of iPhone and iPad (a tap gives 3 km/h, held 40 km/h). Without a graphics card 77 of 85 passed at first, and none of the eight was a fault of the site: six ran out of time at the laptop's power-saving clock, one took two looks at the same picture for standing still, one counted the ground that is cut finer there on purpose. The tests are corrected, and the eight pass.

## Realism programme (merged into `main` and live since 2026-12-26)

The owner's directive of 2026-12-26: make the campus as close to a real place as a browser allows, in phases without a stop between them. What each phase changed, measured and left open is in [`REALISM.md`](REALISM.md). Each finished phase was a pull request of its own, #2 to #13, collected by #1. kushvinth approved and merged them into `main` on 2026-12-26 at 23:10 IST, and Vercel put that build (`69a0cad`) on the live site at once: a merge into `main` is a deployment.

| Phase | State |
| --- | --- |
| 1 Buildings, landmarks, street furniture | Done. 90 of 90 data tests and 73 of 73 browser tests passed; the walking test timed out once while three test lanes shared the machine and passed alone. |
| 2 Light and shadows | Done. 96 of 96 data tests passed. Browser tests on the graphics card (`E2E_GPU=vulkan`): 72 of 73, and the last one after its limit was split into steady pictures and those that redraw shadows. The software run followed at the end of the programme, see the last row. |
| 3 Plants | Done. 102 of 102 data tests and 73 of 73 browser tests on the graphics card passed; after the last changes to palms and reeds the 13 nearest browser tests ran again and passed. |
| 4 People | Done. 113 of 113 data tests and 73 of 73 browser tests on the graphics card passed. |
| 5 Vehicles | Done. 124 of 124 data tests and 73 of 73 browser tests on the graphics card passed. Two traffic tests counted frames and failed on a fast, idle machine; they now wait for simulated time. |
| 6 Ground and roads | Done. 131 of 131 data tests, ten of them new for the ground, and 73 of 73 browser tests on the graphics card passed. |
| 7 Sky, wind and water | Done. 135 of 135 data tests and 75 of 75 browser tests on the graphics card passed. |
| 8 Performance | Done. 144 of 144 data tests passed. 77 of 78 browser tests on the graphics card passed; the phone limit for pictures with new shadows was over by 1 % and is met again. The 26 tests nearest to that fix passed afterwards. |
| 9 Visual check | Done. The main gate is rebuilt from the owner's two street pictures, and the five most visible defects of the ten audit views are fixed. 156 of 156 data tests and 78 of 78 browser tests on the graphics card passed. |
| 10 Final pass | Done. The model was looked at from random places and in motion, and what gave it away was fixed. 161 of 161 data tests and 78 of 78 browser tests on the graphics card passed. |
| 11 Optimisation | Done. The app holds 12 to 19 % less memory on an Intel card and 4 to 16 % less on an RTX, and the first picture of the opening comes about 40 % sooner; nothing else looks different. Pictures and measurements of all phases are gathered in [`reports/visual-qa/realism/README.md`](../reports/visual-qa/realism/README.md). 161 of 161 data tests and 79 of 79 browser tests on the graphics card passed. |
| 12 Follow-ups, straight into `main` | Without a graphics card pictures come 4 to 5 times as fast as in phase 11, the overview comes to rest by time, no land shows through the lake, and walker and bus are rarely hidden from their camera. 81 of 81 browser tests passed on an Intel Iris Xe, on an RTX 4060 and without a card on `13c72e4`. The cut of the level ground came after that: 166 of 166 data tests and the regression pictures passed on it, the browser suite has not run again. What is open is in [`OPEN-POINTS.md`](OPEN-POINTS.md). |

## Current state, 2026-12-25

- Phases 1–5 were pushed (`bc7baa9`) and deployed to <https://jec.aragulkumar.com/> on 2026-12-25 at the owner's request, before the full test run was green. Live smoke test: desktop and phone size loaded with no errors.
- Added since: larger OSM extract with surroundings, name labels, SSN-style interface, college logo, "Under development" badge, GitHub star link.
- `way/1067904812` is excluded by owner decision.
- The layout defects found at first deploy are fixed. Full run on 2026-12-25: 33/33 data tests and 37/37 browser tests passed.
- Known limitation: on phones "Walk here" is hidden while building details are open.
- Open: floors for Block 4 (photo shows G+3, data says 3); 7 buildings have no name (Building 12 was named by the owner on 2026-12-25); no landmarks supplied; written permission for the college logo not recorded.
- Not tested: a real phone, and the photo gallery (no photos published).

## Vehicles inside the campus (pushed and deployed on 2026-12-26 at the owner's request)

The owner's rules of 2026-12-26 are in `AGENTS.md`.

- Parked inside: eight college buses and two cars. All motorbikes, bicycles and auto-rickshaws are gone, also the auto-rickshaw that stood outside the gate building.
- Outside the main gate: eight student motorbikes in a row, added at the owner's request.
- Moving by themselves: one car and the convoy of three college buses. The car keeps to the connected roads; before, it could be set down on the road along the east wall and never leave it.
- The Drive menu keeps all five vehicles for the visitor.
- `pnpm data:validate` refuses a parked bicycle or auto-rickshaw, and a motorbike anywhere but outside the gate; `tests/e2e/rules.spec.ts` checks the rules in the app.
- Full run on `3008d20`: 90 of 90 data tests and 72 of 73 browser tests passed. The handbrake test measured while the car was still skidding sideways after a turn; it now waits until the car is still, with the same 10 cm limit. After that all 7 driving tests passed, and the handbrake test 5 times more. Pictures of the gate, avenue, bus yard, plaza, Blue Building, Drive menu and the bikes were inspected.

## Moving campus and campus video (pushed and deployed on 2026-12-26 at the owner's request)

The owner's video is the reference (`docs/VIDEO-SURVEY.md`). Each part is built in its own worktree, reviewed, merged to `main` and checked there with the data tests, a build and screenshots. The browser suite ran again on `main` when all parts were in.

| Part | State |
| --- | --- |
| Walk here on phones, minimap and full map, sound (off until turned on) | Merged. Sound has not been listened to by a person. |
| Driving: car, college bus, auto-rickshaw, motorbike, bicycle | Merged. Checked with keys and touch; browser tests for driving, its display, maps and mode switching. |
| 36 parked vehicles that can be driven | Merged; now 18, see the section above |
| 80 students walking, standing and sitting | Merged |
| Main gate with sign and guard house | Merged |
| Plaza: turf, dome, channel, globe tower, letters, flags | Merged |
| Planting as in the video | Merged |
| Buildings 5, 8 (Blue Building), 9, 13, 14, 15 as in the video | Merged; sides not visible in the video stay a guess |
| Daylight like the video, sky with clouds, stars at night, far skyline, reeds in the wetland | Merged |
| Traffic: ten vehicles that keep left, stay out of buildings and stop for people | Merged; now one car and three college buses, see the section above. Watched for 16 s in a browser; stopping for the walker and the car is tested in `tests/e2e/life.spec.ts`. |
| Football turf, clay courts, nets, cricket ground, palm avenue | Merged |
| Waving flags and fountain jets | Merged |
| Opening flight and "Fly over" tour of the video's shots | Merged; the interface fades out during the tour and place names appear |
| Pale concrete roads, clear gate forecourt, bare earth under the bus parking | Merged |
| University Building as in the video | Merged; sides not visible in the video stay a guess |
| Two-storey glass building north of the entrance road (owner decision, no number or name) | Merged; hidden sides are a guess, and the avenue wall is open at its doorway |
| Pink blocks 3, 4, 6, 7 and white blocks 12, 16 as in the video | Merged; Building 2 is not visible in the video and is drawn like its neighbours, marked estimated |
| Buildings 1, 18, 21 as far as the video shows them | Merged; 19 is marked estimated except its roof, and sides not visible in the video stay a guess |
| Pigeons, convoy of three college buses | Merged |

Full run before the push, on `1b00a8c`: 88 of 88 data tests and 71 of 71 browser tests passed, including nine for the opening and the "Fly over" tour. A clean clone installed and built to the same files. Phone detail stays within 150,000 triangles and 110 draw calls.

Not checked yet: a real phone, and the sound by ear.

The sections below are history.

## Phase overview

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Local-metre conversion, 3D massing, labels, orbit and touch controls | Delivered and live (Phase 1 build at `jec.aragulkumar.com`) |
| 2 | 18-building inventory, owner names/floors/photos, validated JSON, directory and details UI | **In progress — artifacts first, awaiting owner photos** |
| 3 | Photo-guided windows, roofs, boards, trees and lighting | Not started — needs owner photos |
| 4 | Walking character, collisions, phone controls, building search | Not started |
| 5 | Mid-range phone optimisation and deployment | Not started |

## Working policy from Phase 2

- **Local commits only.** The owner paused GitHub pushes from Phase 2 onward. `origin/main` remains at the last Phase 1 commit (`0b70fc8`); do not push or deploy without explicit approval.
- The live Vercel site at <https://jec.aragulkumar.com/> stays on the Phase 1 build while local work proceeds.
- Every coherent update is committed locally with checks, inspected captures and a status entry.
- Owner decisions: inventory is **18 buildings**; footprints `way/1067904818`, `way/1067904831` and `way/1067904832` are removed; numbers 10, 11 and 17 are never used; college photo permission is recorded in the repository only and **no college photo-credit line appears in the live interface**; OSM attribution remains visible live.

## Phase 2 log

- 2026-12-25: Created `docs/ROADMAP.md` and `docs/artifacts/*` (artifact index, Phase 1 delivered record, owner data/photo request, Phase 2 acceptance, college permission record, Phase 3 evidence matrix, Phase 4 acceptance, Phase 5 release checklist). Updated `AGENTS.md` to local-only commits and the 18-building scope; recorded college permission in `CREDITS.md` and `docs/artifacts/college-permission-record.md`. Local commit `ab6c9a6`.
- 2026-12-25: Applied owner exclusion of `way/1067904818`, `way/1067904831` and `way/1067904832`. Normalizer now omits them and records them in `meta.counts.excludedBuildings`; `data/buildings.json` trimmed from 21 to 18 numbered entries; unnumbered badges/legend/fallback removed from the viewer data path; status reads “18 buildings · 18 numbered · 7 floor estimates”; tests, docs, performance baseline (84 draw calls, 1,277 triangles) and Phase 1 captures refreshed. `pnpm test:data` 6/6, `pnpm build`, Playwright 4/4 passed. Local commit `8b80c99`.
- 2026-12-25: Added Phase 2 data schema and validator: `data/buildings.schema.json`, `scripts/validate-buildings.mjs`, `tests/buildings-validator.test.mjs`, `docs/BUILDINGS-DATA.md`, and `data:validate` in dev/build/test. Validates allowed and missing numbers, forbidden 10/11/17, excluded footprints, unique OSM ids, floor/name rules, repository-only photo metadata, local photo path safety and file existence. `pnpm data:validate` passes for 18 buildings (8 blank names, 7 unknown floors, 0 photos); 13/13 data + validator tests pass.

## Phase 1 log (historic, already pushed)

- 2026-12-25: Project bootstrap, guardrails, credits, toolchain notes and source inputs added. Pushed to `origin/main` as `b1de625`. No SSN data or assets are included.
- 2026-12-25: OSM conversion to EPSG:32644 local metres implemented (`scripts/normalize-campus.mjs`), generating `data/generated/campus.json`: 21 footprints (19 ways + 2 courtyard relations), 35 clipped roads/footways, 1 track area, 1 track line, 2 parks, 4 grass areas. `pnpm data:check` and 6 data tests pass. Provenance documented in `docs/DATA-PROVENANCE.md`. Pushed as `b8261ba`.
- 2026-12-25: Metre-scale world modules added under `src/data/` and `src/world/` (geometry, ground layers, building massing, camera rig, label projector, debug bridge) and documented in `docs/WORLD.md`. Pushed as `7132869`.
- 2026-12-25: Viewer integrated with responsive HUD, legend, data notes, credits dialog, OSM attribution, numbered badges and compact dashed `?` badges for the 3 unnumbered footprints. Playwright Phase 1 QA and captures added under `tests/e2e/phase1.spec.ts` and `reports/visual-qa/phase-1/`; docs updated (`README.md`, `VISUAL-QA.md`, `PERFORMANCE-BUDGET.md`).
- 2026-12-25: Final Phase 1 verification passed: `pnpm data:check`, 6 node tests, `pnpm build`, and 4 Playwright tests (load/labels/attribution, mouse orbit/zoom/pan/reset, phone touch orbit/pinch/pan/reset, credits dialog). Screenshots inspected at 1440 × 900 and 390 × 844 (DPR 2). Pushed as `4bdb404`; docs status pushed as `0b70fc8`.

## Phase 1 verification (historic)

| Check | Result |
| --- | --- |
| `pnpm data:check` | Campus data current |
| `pnpm test:data` | 6 / 6 passed |
| `pnpm build` | Passed (JS 1.19 MB min / 0.33 MB gzip; CSS 0.011 MB min / 0.003 MB gzip) |
| `pnpm test:e2e` | 4 / 4 passed, 0 console errors |
| Screenshots inspected | `desktop-initial.png`, `desktop-orbit.png`, `desktop-credits.png`, `mobile-initial.png`, `mobile-after-touch.png` |
| Phone FPS on physical hardware | Not measured |

Known upstream warning: React Three Fiber logs `THREE.Clock` deprecation once; it does not affect behaviour.

## Current data gaps

- Owner-approved inventory: **18 numbered buildings**. The three unnumbered footprints are removed from the data, geometry and viewer.
- Building numbers 10, 11 and 17 are intentionally unused and excluded.
- Of the 18 numbered entries, 7 have blank names and 7 have `null` floors, so 7 use the marked 3-floor display default until owner confirmation.
- Real building names/floors and photographs are awaited from the owner; no placeholders will be invented.
