# ARISUDAN WORLD — Phase 0 Architecture Audit

## 1. Existing Working Systems
- **Framework & Build**: Astro 7.5 + TypeScript + Three.js 0.187 (`GLTFLoader`), deploying statically to GitHub Pages (`base: '/portfolio'`).
- **Blender Pipeline**: Blender 4.2.9 LTS (`blender/scripts/materials.py`, `build_assets.py`, `build_engineering.py`, `build_robotics.py`, `export_glb.py`) exporting `public/models/engineering.glb` (`2.4 MB`) and `public/models/robotics.glb` (`1.4 MB`) with `MARKER_*` anchors.
- **Portfolio & UI**: Verified data in `src/data/site.ts` and `src/data/world.ts`, plain-page fallback, `#w-card` project detail sheet, `#w-work-menu` dropdown, and responsive mobile layout.

## 2. Systems Requiring Modification
- **`src/world/viewer.ts`**: Refactor from a single-file isometric viewer into modular managers under `src/game/`, keeping `viewer.ts` as the clean bootstrapper.
- **`src/pages/index.astro` & `src/styles/world.css`**: Add Mode Switch (`Town View` / `Adventure Mode`), Character Switch (`Male` / `Female`), compact HUD, and mobile virtual joystick + action buttons.

## 3. New Modular Systems (`src/game/`)
- `core/`: `GameStateManager`, `types`
- `save/`: `SaveManager` (`localStorage` persistence + reset)
- `islands/`: `IslandRegistry`, `IslandManager` (data-driven archipelago + lazy GLB loading)
- `navigation/`: `NavigationManager` (walkable grid + A* pathfinding + AABB collision from GLB meshes)
- `camera/`: `CameraManager` (Town View isometric ortho + Adventure Mode 3rd-person perspective with collision)
- `characters/`: `CharacterSelectionManager`, `CharacterController` (male/female GLB characters, animations, WASD/point-and-click movement)
- *Phases 2–10*: `npcs/`, `vehicles/`, `transportation/` (railway, harbour, airport), `environment/` (sky, clouds, birds, weather, day/night), `collectibles/`, `progression/`, `audio/`, `ui/`.

## 4. Reusable Assets
- `blender/materials.blend`, `blender/asset_library.blend`, `public/models/engineering.glb`, `public/models/robotics.glb`.

## 5. New Blender Assets Required
- **Phase 1**: `blender/scripts/build_characters.py` → `public/models/characters/male.glb` & `public/models/characters/female.glb`.
- **Phases 2–9**: NPCs, drivable vehicles, railway station & train, harbour & ships, airport & aircraft, birds, clouds, and additional islands (`research.glb`, `open_source.glb`, `aviation.glb`, `personal.glb`).

## 6. Performance & Compatibility Risks
- Mobile WebGL memory & draw calls: mitigated via lazy island loading, `Low/Medium/High` graphics presets, distance-based activation, and explicit resource disposal.
- Mobile touch conflicts: mitigated via `touch-action: none` on `#world` and isolated virtual joystick controls.

## 7. Phased Implementation Plan
- **Phase 1**: Dual Camera & Gameplay Modes (`Town View` + `Adventure Mode`), Male/Female characters, A* point-and-click + WASD movement, 3rd-person camera with obstacle avoidance, mobile controls, `SaveManager`.
- **Phase 2**: NPCs, pedestrian navigation, lightweight dialogue.
- **Phase 3**: Drivable vehicles & ambient road traffic.
- **Phase 4**: Stamp collectibles, stamp book, & island unlocking.
- **Phases 5–7**: Railway, Harbour/Ships, Airport/Flights.
- **Phase 8**: Birds, clouds, dynamic weather, day/night cycle, & audio.
- **Phases 9–11**: Additional islands, full portfolio integration, polish & optimization.
