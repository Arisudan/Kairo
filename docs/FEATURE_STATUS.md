# KAIRO Feature Status Matrix

Audited against `origin/main` (`f4585c1`) as of **2 January 2027**.

| System | Status | Evidence (Source / Tests / PRs) |
|---|---|---|
| **Adventure Mode (`/Kairo/`)** | Implemented and verified | `src/pages/index.astro`, `src/game/core/GameEngine.ts`, `npm run build`, `scripts/qa_smoke.mjs` (PR #209) |
| **Human Showcase (`/Kairo/showcase/`)** | Implemented and verified | `src/pages/showcase.astro`, `src/game/showcase/HumanShowcase.ts`, `npm run build` |
| **Character Rigs & Controllers** | Implemented and verified | `src/game/characters/`, `male.glb`, `female.glb` (PR #193, PR #199) |
| **Airport & Aviation** | Implemented and verified | `src/game/airport/`, `src/game/transport/Airfield.ts`, `tests/runway-markings.test.mjs`, `tests/terminal-bay.test.mjs` (PR #157, PR #158, PR #188) |
| **Maritime & Drivable Boats** | Implemented and verified | `src/game/transport/Ferry.ts`, `src/game/transport/boats/`, `tests/boats.test.mjs`, `tests/sea.test.mjs` (PR #191, PR #194) |
| **Railway & Metro (Line M1)** | Implemented but requiring further validation | `src/game/transport/metro/`, `src/game/vehicles/interior/TrainCab.ts` (PR #164, PR #168) |
| **The Curse of Kallara (`/Kairo/kallara/`)** | Implemented but requiring further validation | `src/pages/kallara.astro`, `src/game/kallara/`, `tests/kallara-*.test.mjs` (PR #214) |
| **Save & Persistence (`kairo_save_v1`)** | Implemented and verified | `src/game/save/SaveManager.ts`, `tests/save-manager.test.mjs` |
| **Full Metro Signalling & Electrical** | Partially implemented | `src/game/transport/metro/` — basic movement and cab exist; full interlocks pending |
