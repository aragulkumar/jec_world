# Toolchain

Qualified locally on Linux x64 on 2026-12-25.

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 26.14.0 | `/usr/bin/node` |
| pnpm | 12.30.1 | installed locally; add `$HOME/.local/share/pnpm/bin` to `PATH` |
| React / React DOM | 19.3.1 | pinned |
| React Three Fiber | 9.8.2 | pinned |
| Three.js | 0.187.0 | pinned |
| Vite | 8.4.4 | uses Vite's built-in TSX transform; no React plugin dependency |
| TypeScript | 7.0.2 | `tsc --noEmit` |
| proj4 | 2.20.9 | EPSG:32644 projection |
| polygon-clipping | 0.15.7 | polygon union, difference and boundary clipping |
| fast-xml-parser | 5.12.2 | OSM XML parsing |
| Playwright | 1.66.0 | drives the system Chromium; no downloaded browser |
| Chromium | 158.0.8127.107 | `/usr/bin/chromium` for QA captures |

The environment did not provide npm, corepack or pnpm on `PATH`. pnpm was installed with the official standalone installer and is pinned through `packageManager` in `package.json`. `pnpm-lock.yaml` pins all transitive dependencies.

Commands:

```sh
export PATH="$HOME/.local/share/pnpm/bin:$PATH"
pnpm data:build
pnpm data:check
pnpm build
pnpm test:data
pnpm test:e2e
```
