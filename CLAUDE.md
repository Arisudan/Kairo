# KAIRO: notes for coding agents

Browser open-world township: Astro, TypeScript, Three.js, Rapier, Blender-authored GLBs.
Every push to `main` deploys to GitHub Pages.

## Read first
- `KAIRO_WORLD_DESIGN.md`: product direction. It wins over older portfolio framing.
- `CONTRIBUTING.md`: setup, branching, asset provenance.

## Rules
- Branch from fresh `origin/main`. Never push `main`, force-push or rewrite history.
- Do not edit `.github/workflows/` unless the owner asks for it.
- Keep old saves loading. Renaming a saved id needs a mapping in `SaveManager` and a test.
- Do not reintroduce drones.
- Document every new asset in `ASSET_SOURCES_AND_LICENSES.md` and `THIRD_PARTY_NOTICES.md`.

## Checks before a PR
```bash
npm ci --ignore-scripts
npm test
npm run typecheck
npm run build
npm run test:smoke   # needs Chromium; rewrites evidence/smoke
```
`npm run preview` keeps a server running in the background; stop it with
`npx astro preview stop`, or the smoke test cannot start its own.

## Layout
- `src/game/`: `core/` (GameEngine), `camera/`, `characters/`, `npcs/`, `physics/`,
  `vehicles/`, `navigation/`, `transport/`, `economy/`, `save/`, `world/`, `ui/`.
- `src/data/`: map pins (`world.ts`) and the contributor and district registries.
- `public/models/`: exported GLBs. `blender/`: their sources and build scripts.
- Object names in the city GLBs drive collision, navigation and map pins (`MARKER_<pin id>`).

## World scale
One unit is one metre; targets and load-time factors live in `src/game/world/scale.ts`.
City GLBs and the code-built island are authored at diorama size and enlarged by
`CITY_MODEL_SCALE` when they load; coordinates written in TypeScript are already metres
(the meshes inside `ContributorIsland.ts` are diorama units inside a scaled group).
`tests/scale-bounds.test.mjs` reports the remaining misses as `todo`.

## Performance
Compare changes with `docs/PERF_BASELINE.md`.
