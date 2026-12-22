![KAIRO — Explore. Build. Live.](docs/images/kairo_readme_banner.png)

# KAIRO — Explore. Build. Live.

**KAIRO** is a browser-based open-world coastal township and living-world simulation created by **Arisudan TH.** ([github.com/Arisudan/kairo](https://github.com/Arisudan/kairo)). It combines third-person exploration, driving, NPC routines, and town management with interactive in-world engineering exhibits.

![KAIRO coastal township title screen showing KAIRO Central, Aviation District, and the Play/Exhibits entry UI](docs/images/kairo_title_screen.png)



## World design and contributor handbook

The product direction, island layout, Contributor Island home system, township gameplay loop, technical boundaries, roadmap and acceptance criteria are documented in the [KAIRO World Design Handbook](KAIRO_WORLD_DESIGN.md). Read it before proposing or implementing major world, economy, contributor or navigation changes.

## Current Status (Honest Scope)
| System | Status | Notes |
|---|---|---|
| **KAIRO Central & Aviation District** | Implemented | Isometric Town View + third-person Adventure Mode, static mesh batching, animated water, drone pad |
| **Playable Protagonists & NPCs** | Implemented | Male/female switchable protagonists, 8 scheduled NPCs with dialogue and corridor avoidance |
| **In-World Exhibit Registry** | Implemented | Data-driven classification (`[A]` Playable, `[B]` Interactive Demo, `[C]` Inspectable Exhibit) in `src/data/kairoRegistry.ts` |
| **Save Persistence & Migration** | Implemented | `kairo_save_v1` with automatic migration from `arisudan_world_save_v1` |
| **Road Traffic & Vehicle GLBs** | Prototype | 3 procedural moving vehicles (`TrafficManager.ts`); full Blender vehicle GLBs & junction AI planned |
| **Research / Industrial / Innovation Districts** | Planned | Registered in `src/data/kairoRegistry.ts` and `IslandRegistry.ts` |

![KAIRO in-world inspectable exhibit card for SweepSAR](docs/images/kairo_exhibit_card.png)

## Controls
- **Town View**: Drag to pan, scroll/pinch to zoom, click ground to navigate, click buildings/exhibits/NPCs to inspect.
- **Adventure Mode**: `W/A/S/D` or Arrow keys to move, `Shift` to run, `Space` to jump, `E` to interact/talk, `F` to enter/exit vehicles. Touch controls are shown automatically on mobile.

## Local Setup, Build & Verification
```bash
npm install
npm run dev      # Local dev server at http://127.0.0.1:4321/kairo/
npm run build    # Static build to dist/
npm run preview  # Preview built site
```

## Architecture Overview
- **Frontend**: Astro (`output: "static"`, `base: "/kairo"`), TypeScript, Three.js (`0.187.0`), `@dimforge/rapier3d-compat` (`0.21.0`).
- **3D Pipeline**: Blender `4.2.9 LTS` (MPFB2 + Rigify + glTF/GLB export under `blender/` -> `public/models/`).
- **World Modules (`src/game/`)**: Modular split across `core/`, `camera/`, `characters/`, `npcs/`, `physics/`, `vehicles/`, `navigation/`, `world/`, `save/`, and `ui/`.

## Contributing & Community
- Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, branching, coding conventions, and PR checklist.
- Follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) (Contributor Covenant v2.1).
- Report security issues privately via [SECURITY.md](SECURITY.md).
- Browse or file tasks on the [Issue Tracker](https://github.com/Arisudan/kairo/issues).

## Asset Provenance & Licences
- Project-authored Blender assets and runtime models are documented in [ASSET_SOURCES_AND_LICENSES.md](ASSET_SOURCES_AND_LICENSES.md).
- Third-party software and asset notices are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Curated Blender workflow skills under `.agents/skills/blender-pack/` are pinned from `arjun988/blender-skills` (`7b6c2b12b00c9774d4e504f785db32ce9761f250`, MIT); see `UPSTREAM_ATTRIBUTION.md`.
