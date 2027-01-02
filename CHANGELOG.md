# Changelog

All notable changes to KAIRO on `main` (verified from Git history up to `f4585c1` on **2 January 2027**).

## Recent Merged Pull Requests (`main`)

### Gameplay, World & Transportation
- **PR #191** (`f4585c1`): Drivable boats and ships (`src/game/transport/boats/`).
- **PR #214** (`172d741`): Fix Kallara not starting with the forest switched off.
- **PR #210** (`10ea568`): Integrate *The Curse of Kallara* survival-horror mode (`src/pages/kallara.astro`, `src/game/kallara/`).
- **PR #194** (`47cb401`): Fix ferry berth overlap.
- **PR #183** (`564c60b`): Sea, coast, and street surfaces (`src/game/world/look/`).
- **PR #158** (`b5ee2e0`): Runway markings and livery (`src/game/world/runwayMarkings.ts`).
- **PR #157** (`97f1561`): Airport Stage A bay (`src/game/transport/TerminalBay.ts`).
- **PR #199** (`faca15b`): Female player model and drivable traffic.
- **PR #168** (`635bac4`): Mobile cockpit HUD and metro driver's cab (`src/game/ui/CockpitHUD.ts`, `src/game/vehicles/interior/TrainCab.ts`).
- **PR #164** (`977c6b4`): Metro Line M1 — drivable two-track metro over a sea bridge to Contributor Island.

### Bug Fixes & Infrastructure
- **PR #209** (`97c6b10`): Wait for the turn-your-phone screen before measuring its way out; stabilise Playwright smoke tests (`scripts/qa_smoke.mjs`).
- **PR #208** (`172b105`): Bump `three` (`0.188.0`) and `@types/three` (`0.188.0`).
- **PR #204 / #206** (`c5e9f2b`, `40f3fa6`): Bump `@fontsource/space-grotesk` (`6.0.1`) and `@fontsource/pixelify-sans` (`6.0.0`).
- **PR #203** (`ecb6332`): Update canvas pixel ratio on resize so browser zoom does not leave a stale buffer.
- **PR #195** (`7050669`): Add route guidance (`src/game/navigation/RouteGuide.ts`).
- **PR #188** (`912d793`): Add airport entrance door (`src/game/airport/entranceDoors.ts`).
- **PR #193** (`4876cd0`): Add male hero character rig (`male.glb`).
