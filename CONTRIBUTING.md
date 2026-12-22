# Contributing to KAIRO

Thank you for your interest in contributing to **KAIRO** (`Explore. Build. Live.`).

## Prerequisites
- **Node.js** 22.23.4+ (CI uses Node 24) and **npm**
- **Blender 4.2 LTS** (only needed when editing `.blend` character, district, or vehicle sources under `blender/`)
- **Playwright** (optional, for browser smoke tests)

## Local Setup
```bash
git clone https://github.com/Arisudan/Kairo.git
cd Kairo
npm install
npm run dev
```
Open `http://127.0.0.1:4321/Kairo/` in your browser.

## Workflow & Branching
1. Check existing [Issues](https://github.com/Arisudan/Kairo/issues) or open a new issue first for substantial changes.
2. Branch from `main`, and open your pull request against `main` (do not commit to it directly):
   - `feat/<short-topic>` for features
   - `fix/<short-topic>` for bug fixes
   - `docs/<short-topic>` for documentation
3. Keep pull requests focused and small.

## Coding & Asset Conventions
- **TypeScript**: Strict modular separation under `src/game/` (`core/`, `camera/`, `characters/`, `npcs/`, `physics/`, `vehicles/`, `navigation/`, `world/`, `ui/`). Avoid monolithic files.
- **3D Assets**: Author meshes, UVs, rigs, and animations in Blender (`blender/`), export deterministic GLBs to `public/models/`, and keep runtime Three.js code focused on rendering, camera, physics, and interaction.
- **Asset Provenance & Licences**: Every external or generated asset must be documented in `ASSET_SOURCES_AND_LICENSES.md` and `THIRD_PARTY_NOTICES.md`. Never import unverified or unlicensed third-party models, textures, or audio.

## Verification Before Opening a PR
- Run `npm run typecheck` (no errors) and `npm run build` (`dist/` builds cleanly). CI runs both.
- Test your changes in the browser (`npm run preview` at `/Kairo/`).
- Include before/after screenshots for any visual, UI, or 3D asset change.

## Good First Issues
Look for issues labelled [`good first issue`](https://github.com/Arisudan/Kairo/labels/good%20first%20issue). For questions, open a GitHub issue with the `question` label.
