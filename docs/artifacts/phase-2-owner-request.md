# Phase 2 owner request — building names, floors and photos

Updated: 2026-12-25

The model now has **18 buildings** (numbers 1–9 and 12–16, 18–21). Numbers 10, 11 and 17 are never used. Unknown values are not guessed: blanks stay blank and `null` floors display the marked 3-floor default until you supply confirmed values.

## Current entries and gaps

| No. | Current name | Floors in JSON | OSM source | Needed from owner |
| ---: | --- | --- | --- | --- |
| 1 | Hostel (boys half / girls half) | `null` → 3 estimated | `relation/14231040` | Confirm floors; check name; photos |
| 2 | Mechanical Department | 3 | `way/1067904821` | Confirm floors; photos |
| 3 | AI & DS Department | 3 | `way/1067904823` | Confirm floors; photos |
| 4 | Biotech | 3 | `way/1067904820` | Confirm floors; photos |
| 5 | **blank** | 3 | `way/1067904822` | Name; confirm floors; photos |
| 6 | **blank** | 3 | `way/1067566326` | Name; confirm floors; photos |
| 7 | **blank** | `null` → 3 estimated | `way/1067566322` | Name; floors; photos |
| 8 | Blue Building | `null` → 3 estimated | `way/1067904819` | Confirm floors; photos |
| 9 | EC Department | 3 | `way/1067904824` | Confirm floors; photos |
| 12 | **blank** | 3 | `way/1067904813` | Name; confirm floors; photos |
| 13 | CSE | 3 | `way/1067904814` | Confirm floors; photos |
| 14 | IT Department | 3 | `way/1067904816` | Confirm floors; photos |
| 15 | **blank** | 3 | `way/1067904817` | Name; confirm floors; photos |
| 16 | **blank** | 3 | `way/1067904815` | Name; confirm floors; photos |
| 18 | Food Mess | `null` → 3 estimated | `way/1067904811` | Confirm floors; photos |
| 19 | **blank** | `null` → 3 estimated | `way/1067904810` | Name; floors; photos |
| 20 | University Building | `null` → 3 estimated | `relation/14231039` | Confirm floors; check name; photos |
| 21 | **blank** | `null` → 3 estimated | `way/1067904861` | Name; floors; photos |

## What to send

### 1. Names

- Names for numbers **5, 6, 7, 12, 15, 16, 19, 21**.
- Corrections to any existing name (for example spelling or official department name).
- Names can be in English; add Tamil or another official form only if you want both recorded.
- Do not provide names for numbers 10, 11 or 17 — those numbers do not exist in this project.

### 2. Floors

- Confirmed floor counts for **1, 7, 8, 18, 19, 20, 21** (currently unknown → 3-floor display default).
- Confirm whether the existing `3` values for the other 11 buildings are correct; correct any that are wrong.
- If a count is uncertain, leave it unknown (`null`); it will stay marked estimated rather than being guessed.

### 3. Photos

For each building, photos you own or the college has permitted for JEC World:

- Building number/name and which side/road the camera faces.
- One straight-on view per main façade where available.
- One corner/oblique view showing depth, plus roof/parapet if visible.
- Entrance and name-board close-ups where present.
- Caption or short description, optional date, and the repository credit/permission note.
- Confirm the photo may be published on the live site. Public gallery images go under `public/photos/`; private reference-only photos stay outside the repository and are not shown in the app.
- Avoid identifiable people, private interiors and security-sensitive areas; crop/blur if needed.

**Display rule:** per the owner's instruction, college photo-credit lines are **not** shown in the live interface. Photo credit/permission metadata is recorded in repository information only. OSM attribution remains visible live.

## What happens after receipt

1. Names/floors are entered into `data/buildings.json` exactly as supplied and validated.
2. Public photos are compressed/cleaned into `public/photos/<building-key>/`, referenced from the same JSON and listed in `CREDITS.md` (not shown live).
3. Private reference photos are kept out of git and used only to guide Phase 3 modelling.
4. Tests, validation and Phase 2 captures are refreshed; each batch is committed locally only.
