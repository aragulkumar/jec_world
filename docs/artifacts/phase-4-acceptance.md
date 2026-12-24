# Phase 4 acceptance checklist

## Walking and camera
- [ ] Explore/Walk toggle; OrbitControls disabled in Walk mode and restored on exit.
- [ ] Original low-poly student character with procedural walk/run animation, grounded at Y = 0.
- [ ] Third-person follow camera with drag look and wall pull-in; no camera passing through buildings.
- [ ] Documented gameplay spawn point on open mapped ground (not claimed as a real entrance).
- [ ] Keyboard: W/A/S/D or arrows move, Shift runs, Escape/close returns to Explore.

## Collision
- [ ] Circle-vs-footprint solver handles outer rings and courtyard holes; building footprints are solid from ground.
- [ ] Boundary containment prevents leaving campus; movement slides along walls instead of sticking.
- [ ] Optional tree-trunk/lamp colliders from `data/site-details.json`; no collision with non-solid decoration.
- [ ] Unit tests cover corners, sliding, holes and boundary.

## Phone controls
- [ ] Joystick with pointer capture for movement; look-drag area; run hold/toggle; exit button.
- [ ] Multi-touch works (move + look simultaneously); page does not scroll/zoom.
- [ ] Portrait and short-landscape layouts keep controls, attribution and cards clear of safe areas.

## Building search
- [ ] Search by confirmed name or number, case-insensitive; blank names are not invented.
- [ ] Results select/open details and highlight/focus the building; no number 10/11/17 can match.
- [ ] In Walk mode, destination beacon and straight-line distance/bearing shown; no invented entrances or turn-by-turn routes.
- [ ] Keyboard accessible (`/` or button opens, arrows/Enter select, Escape closes) and screen-reader labelled.

## QA
- [ ] Collision unit tests, data tests and Playwright Phase 1–4 suites pass.
- [ ] Captures inspected: `phase-4/walk-desktop.png`, `walk-collision.png`, `walk-mobile-portrait.png`, `walk-mobile-landscape.png`, `search-results.png`, `building-beacon.png`.
- [ ] Performance snapshot recorded; no console errors.
- [ ] Local commits only; stop for review.
