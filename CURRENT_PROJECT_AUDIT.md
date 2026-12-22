# Current Project Audit — ARISUDAN WORLD

**Date**: 2026-12-21  
**Branch**: `dev/arisudan-world`  
**Stack**: Astro 7.5.2, TypeScript, Three.js 0.187.0, `@dimforge/rapier3d-compat`, Blender 4.2.9 LTS

---

## 1. Completed & Verified Systems
- **Rendering & Dual Camera (`src/game/camera/CameraManager.ts`)**: Orthographic isometric Town View + third-person Adventure Mode follow camera with raycast obstacle avoidance and `KeyC` camera presets.
- **City Environment (`public/models/engineering.glb`, `robotics.glb`)**: Blender-built Engineering HQ, park, tower, waterfront piers, roads, crosswalks, UAV hangar, drone cage, helipad, and animated quadrotors.
- **Human Characters & Rigging (`male.glb`, `female.glb`, 4 `npc_*.glb`)**: MPFB2 + Rigify `DEF-*` skeletons, 38 `Player_*` clips (13 NPC clips), 10 facial Shape Keys, and watertight multi-material clothing.
- **Real-Time Physics (`src/game/physics/`)**: Rapier3D WASM `PhysicsWorld` (`1/60s` fixed step), `CharacterPhysics` capsule controller, 11-body `RagdollController`, and `PhysicsLOD`.
- **Living NPCs (`src/game/npcs/`)**: 8 distinct NPCs with schedules, A* pathfinding, social conversation pairing (`NPCSocialManager`), crosswalk waiting (`NPCBehaviourManager`), and dialogue UI.
- **Portfolio Integration (`src/pages/index.astro`, `src/data/world.ts`)**: Project markers, Work dropdown, About/Resume panels, and plain-page fallback.

## 2. Incomplete / Missing Systems (Required by Master Brief)
1. **Stage 1**: No `EventBus`, `GameClock` (time-of-day), `GameState` (currency, reputation, inventory, missions), or autonomous routine for the inactive protagonist.
2. **Stage 2 Polish**: Eyeballs/eyebrows recessed in MPFB2 socket; minor groin/knee skin patch on `basemesh`; ragdoll limb twist without intermediate `DEF-*` twist bones; Showcase shadow acne.
3. **Stage 3 (World & Atmosphere)**: No live day/night cycle, dynamic sun/sky/streetlights, weather (rain/cloudy/sunset/night), animated clouds, palm trees/coastal beaches, or birds/wildlife.
4. **Stage 4 (Vehicles & Traffic)**: Cars in `engineering.glb`/`robotics.glb` are static meshes; no player-drivable `VehicleController`/`VehiclePhysics` or lane-based `TrafficManager`.
5. **Stage 5 (Transportation)**: No interactive Airport/Railway/Harbour boarding transitions or moving aircraft/trains/boats.
6. **Stage 6 (Township Economy)**: No `ResourceManager`, `ProductionManager`, `InventoryManager`, `DeliveryManager`, or designated construction/upgrade plots.
7. **Stage 7 (Missions & Progression)**: No `MissionRegistry` / `MissionManager` / `RewardManager`.
8. **Stage 9 (Audio & Game HUD)**: No `AudioManager` (Web Audio procedural/licensed ambience & SFX), mini-map, currency/mission/inventory HUD, or settings modal.

## 3. Technical Debt & Risks
- `GameEngine.ts` (780+ lines) still coordinates UI DOM, loop, markers, and input directly; new systems must live in modular managers connected via `EventBus` and `GameState`.
- `SaveManager.ts` uses `version: 1` schema without currency/inventory/missions/buildings; needs `version: 2` with automatic v1→v2 migration.
- Software WebGL in headless Chromium runs at ~2–5 FPS with `2048×2048` shadows + 6 high-poly meshes; desktop/mobile quality tiers (`low`/`medium`/`high`) must scale shadow map size, NPC count, and pixel ratio cleanly.
