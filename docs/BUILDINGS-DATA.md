# Editing building data

[`data/buildings.json`](../data/buildings.json) is the **single editable file** for JEC World building numbers, names, floors and public photo references. Do not create another copy. Geographic footprint shapes live separately in generated data from OSM.

A machine-readable description of the same format is in [`data/buildings.schema.json`](../data/buildings.schema.json); the validator script is authoritative.

## Rules

- The owner-approved inventory is **18 buildings**: numbers 1–9, 12–16 and 18–21.
- Numbers **10, 11 and 17 never appear** in this file.
- Excluded footprints `way/1067904812` and `way/1067904818` must not have entries. Neither must the glass building by the avenue (`way/1067904831` and `way/1067904832`): it is drawn from `unnumberedBuildings` in `data/generated/campus.json`, without a number or a name.
- Blank name `""` means the name is not supplied. `floors: null` means unknown; the viewer shows the 3-floor default (`defaults.assumedFloors`) and marks it estimated. Never fill unknowns by guessing.
- Do not add unknown fields; the validator rejects them.
- `remove: true` hides that building in the viewer. It still needs a valid entry and needs owner approval; it is not a tool for removing the owner-excluded footprints (already excluded upstream).

## File shape

```json
{
  "defaults": { "assumedFloors": 3 },
  "buildings": [
    {
      "number": 2,
      "remove": false,
      "name": "Mechanical Department",
      "osm_id": "way/1067904821",
      "floors": 3,
      "photos": []
    }
  ]
}
```

| Building field | Type | Notes |
| --- | --- | --- |
| `number` | integer | One of 1–9, 12–16, 18–21; unique; displayed badge and directory label |
| `remove` | boolean | `true` hides the building; keep `false` unless approved |
| `name` | string | Confirmed name, or `""` when not supplied; no leading/trailing spaces; max 120 characters |
| `osm_id` | string | Must match the generated footprint id; every generated footprint needs one entry |
| `floors` | integer or `null` | Confirmed floor count (1–50), or `null` when unknown |
| `photos` | array | Public gallery photos; `[]` when none supplied |

`defaults.assumedFloors` is the owner-approved display default for `null` floors and is `3`.

## Photos

Public gallery photos are optional per building. Only add photos supplied or approved by the owner/college.

```json
"photos": [
  {
    "src": "photos/building-02/front.webp",
    "alt": "Front view of the Mechanical Department building",
    "caption": "Seen from the service road",
    "credit": "Owner-supplied; college permission recorded",
    "licence": "Permission for JEC World",
    "date": "2026-12-25"
  }
]
```

| Photo field | Required | Notes |
| --- | --- | --- |
| `src` | yes | Relative local path under `public/photos/`, e.g. `photos/building-02/front.webp`. No remote URLs, absolute paths or `..`. Extensions allowed: `.webp`, `.jpg`, `.jpeg`, `.png`, `.avif` |
| `alt` | yes | Short accessible description of what is visible; no personal data |
| `caption` | no | Optional visible caption; do **not** put a college credit line here |
| `credit` | yes | Repository-only credit/permission note; not shown in the live interface |
| `licence` | yes | Repository-only permission/licence note; not shown in the live interface |
| `date` | no | `YYYY-MM-DD` |

### Display and permission rules

- **OSM attribution stays visible live:** **© OpenStreetMap contributors**, ODbL 1.0.
- **College photo credit/permission stays in the repository only.** Do not add a college photo-credit line to `alt`, `caption`, the HUD, the details card or the credits dialog. Record it in `credit`, `licence`, `CREDITS.md` and `docs/artifacts/college-permission-record.md`.
- Each `src` must be a real non-empty file under `public/`; duplicate sources across buildings are rejected.
- Prefer compressed WebP files, metadata stripped, with descriptive lowercase names. Keep files under 4 MB (validator warns above that).
- Private reference-only photos must **not** go under `public/` or into `data/buildings.json`; place them outside git (for example `references/private/`, already ignored) and use them only to guide modelling.

### Adding a photo

1. Confirm permission and choose whether the photo is public or private reference-only.
2. For public photos, copy/convert into `public/photos/<building-folder>/<slug>.webp` (for example `public/photos/building-02/front.webp`). Strip location/personal metadata.
3. Add the photo object to that building's `photos` array in `data/buildings.json`.
4. Record any repository-only credit/permission wording in `CREDITS.md`.
5. Run `pnpm data:validate`, then `pnpm build` and the relevant Playwright QA.
6. Commit the JSON, image, docs and QA changes locally in one coherent commit.

## Validation

```sh
export PATH="$HOME/.local/share/pnpm/bin:$PATH"
pnpm data:build       # regenerate campus geometry from OSM
pnpm data:validate    # validate data/buildings.json, photo files and the 18-building join
pnpm test:data        # data tests and validator unit tests
```

`pnpm dev`, `pnpm build` and `pnpm test` run `data:validate` automatically. A valid file prints a summary such as:

```text
Validated data/buildings.json: 18 buildings (18 numbered, 7 blank names, 7 unknown floors, 0 photos)
```

Validation checks include: root shape, allowed/unique numbers, forbidden 10/11/17, every generated footprint matched, excluded footprints absent, name/floor rules, photo metadata completeness, local path safety, file existence and duplicate photo paths.
