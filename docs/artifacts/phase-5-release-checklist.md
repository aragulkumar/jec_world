# Phase 5 release checklist

Complete only after Phases 2–4 are reviewed. No push or deployment happens without explicit owner approval.

## Performance
- [ ] Baseline payload, draw calls, triangles and shadow settings measured per viewport/quality tier.
- [ ] Adaptive DPR and phone quality tier; reduced/disabled phone shadows where needed.
- [ ] Repeated windows, trees, lamps and site props instanced/merged; distance LODs for foliage/details.
- [ ] Walk mode, photo lightbox and heavy detail code split/lazy-loaded.
- [ ] Photos compressed (WebP/AVIF where sensible), metadata stripped, no oversized textures.
- [ ] Budgets in `docs/PERFORMANCE-BUDGET.md` met or deviations documented.
- [ ] Physical-phone status stated honestly; emulation results not described as real-device FPS.

## Quality and accessibility
- [ ] Desktop and phone captures inspected for all modes (Explore, Walk, details, search, lighting).
- [ ] Keyboard focus, labels, reduced-motion behavior and touch target sizes verified.
- [ ] No console errors or failed requests; known upstream warnings documented.
- [ ] All buildings remain numbered 1–9, 12–16, 18–21; exclusions 10/11/17 and removed footprints still respected.

## Data, licences and credits
- [ ] `data/buildings.json` is the only editable building file; validator passes.
- [ ] Photo permissions recorded in repo; college credit not shown live; OSM attribution **© OpenStreetMap contributors** visible live with ODbL link.
- [ ] `CREDITS.md`, `docs/DATA-PROVENANCE.md`, `docs/WORLD.md`, `docs/APPEARANCE.md`, `docs/ROADMAP.md` current.
- [ ] No SSN data/assets/code; `SSN_3D/` untracked/ignored.
- [ ] No secrets, private references or personal data in git or deployed assets.

## Release and deployment
- [ ] Final `pnpm test` passes; build artifacts deterministic.
- [ ] Local commits complete; status documents pending push/deploy.
- [ ] Owner explicitly approves deployment target and push/deploy action.
- [ ] Deploy, verify URL over HTTPS, capture live desktop/phone screenshots and asset checks.
- [ ] Tag release, update status with live URL and final commit, report result.

Current host reference: Vercel at <https://jec.aragulkumar.com/> (Phase 1 live). GitHub Pages/other target only if the owner chooses later.
