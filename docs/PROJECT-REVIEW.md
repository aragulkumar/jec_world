JEC World - project review, 25 December 2026

WHAT IS BUILT (Phases 1-5, committed locally, not pushed or deployed)
- 3D campus from OpenStreetMap data with 18 buildings.
- Selection, building details and camera fly-to.
- Facades, windows, porticos, trees, lamps and day/night lighting.
- Building search, walk mode with collision, and a high/low detail setting.

TEST RESULTS (latest full run)
- 26 browser tests passed, 7 failed. The run stops if the data checks or build fail, so those passed.
- "Target crashed" (2 walk collision tests): the browser crashed; low memory is the likely cause.
- Low detail pixel ratio (2 tests): the app allows up to 1.25, the tests expect 1. One of the two must change.
- Walk keys, reduced-motion jump, clicking a building (3 tests): cause not yet confirmed. It may be slow software rendering or a real bug.
- The live site still shows Phase 1 only.

PLEASE CONFIRM
- Block 4 photo shows 4 levels (G+3); the data says 3 floors.
- The white main-block photos are assumed to be building 20.

LIMITS
- No 3D model file was found in Downloads; buildings were built procedurally, using 3 photos as reference.
- The photos look web-sourced, so they are kept private and are not published.
- Trees, lamps and most facades are estimates, not surveyed.
- Walking and frame rate have not been tested on a real phone.
- The photo gallery is untested because no photos are published.

NEXT STEPS
1. Rerun the tests with the other apps closed and fix any real failures.
2. Add the new Phase 4-5 tests to the main branch.
3. Update README, STATUS and ROADMAP.
4. Deploy only when you ask.
