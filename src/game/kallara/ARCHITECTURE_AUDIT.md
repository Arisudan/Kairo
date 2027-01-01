# KAIRO Architecture Audit & Kallara Integration Plan (Package 00)

This document records the verified source-code audit of the existing KAIRO browser game (`kairo` v2.0.0) and defines the isolation boundary for **The Curse of Kallara**.

---

## 1. Existing KAIRO Architecture (Verified in Source)

1. **Astro Application Entry Points & Routing**
   - `astro.config.mjs`: Static Astro site configured for `https://arisudan.github.io` with `base: '/Kairo'`.
   - `src/pages/index.astro`: Main entry point. Renders the portfolio/landing page and `#world` container with `#world-canvas`. Dynamically imports `../world/viewer` (`startCity`) when WebGL2 is available and not disabled.
   - `src/pages/showcase.astro`: Secondary page for character/humanoid showcase (`HumanShowcase`).
   - `src/world/viewer.ts`: Thin wrapper calling `startGame(canvas, data, baseUrl)` in `src/game/core/GameEngine.ts`.

2. **Three.js Renderer & Configuration**
   - `src/game/core/GameEngine.ts`: Instantiates `WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })`, `SRGBColorSpace`, `PCFSoftShadowMap`, `NeutralToneMapping`, pixel ratio capped at `1.5` (coarse/mobile) or `2` (desktop).

3. **GameEngine Architecture**
   - `src/game/core/GameEngine.ts` (`startGame`): Monolithic orchestrator function (~1,307 lines) that creates `Scene`, lights, `WebGLRenderer`, and all managers (`SaveManager`, `EventBus`, `GameClock`, `GameState`, `AudioManager`, `EconomyManager`, `TownshipManager`, `MissionManager`, `TransportManager`, `NavigationManager`, `PhysicsWorld`, `CameraManager`, `CharacterController`, `NPCManager`, `TrafficManager`, `VehicleController`, `EnvironmentManager`, `GameHUD`), runs the `requestAnimationFrame` loop, and binds DOM/input listeners.

4. **WorldManager & World Lifecycle**
   - There is **no** standalone `WorldManager` class. World lifecycle is managed directly inside `startGame` in `src/game/core/GameEngine.ts`, alongside `src/game/islands/IslandRegistry.ts` (`main_city`, `contributor_island`) and `src/game/islands/ContributorIsland.ts`.

5. **CharacterController & Camera System**
   - `src/game/characters/CharacterController.ts`: Manages `male`/`female` GLB rigs, movement, jumping, sitting, partner NPC following, and `CharacterPhysics` / `RagdollController` integration.
   - `src/game/camera/CameraManager.ts`: Dual-camera system:
     - `ortho` (`OrthographicCamera`) for `'town'` mode (isometric overview).
     - `persp` (`PerspectiveCamera`, FOV 48, near 0.15, far 220) for `'adventure'` mode (third-person orbit with yaw/pitch/distance presets and raycasted camera collision).

6. **First-Person or Third-Person Support**
   - **Third-person** (`'adventure'` mode) and **isometric** (`'town'` mode) exist in `CameraManager.ts`.
   - **First-person** camera mode does **not** exist yet. Kallara will implement its own first-person camera controller.

7. **Input Handling & Control Mapping**
   - Handled inside `GameEngine.ts` (keyboard `WASD`/arrows, `Shift` run, `Space` jump, `E` interact, pointer drag/zoom, and touch controls `#w-touch` joystick/buttons).

8. **Physics & Collision Systems**
   - `src/game/physics/PhysicsWorld.ts`: `@dimforge/rapier3d-compat` (WASM) with fixed `1/60s` timestep accumulator, static AABB colliders extracted from GLB roots, and vehicle rigid bodies.
   - `src/game/physics/CharacterPhysics.ts`, `PhysicsLOD.ts`, `RagdollController.ts`.

9. **Terrain & World Generation**
   - No procedural terrain heightmap or biome generator exists. KAIRO uses pre-authored GLB models (`engineering.glb`, `robotics.glb`) and flat ground slabs (`groundY = 0.16`).

10. **Water & Environmental Systems**
    - Water in `GameEngine.ts` is a procedural `CanvasTexture` (`createWaterTexture()`) on a flat `PlaneGeometry`.
    - `src/game/world/EnvironmentManager.ts` manages `FogExp2`, sky color interpolation, clouds, procedural birds, and rain `Points`.

11. **GLB/GLTF Asset Loading**
    - Uses Three.js `GLTFLoader` directly in `GameEngine.ts`, `CharacterController.ts`, and `NPCManager.ts`.

12. **Animation System**
    - `src/game/characters/AnimationManager.ts`, `FacialAnimationManager.ts`, `FootIKController.ts`, `SecondaryMotionManager.ts` wrapping Three.js `AnimationMixer` and `AnimationClip`s.

13. **NPCManager & AI Architecture**
    - `src/game/npcs/NPCManager.ts`, `NPCController.ts`, `NPCStateMachine.ts`, `NPCBehaviourManager.ts`, `NPCSocialManager.ts`, `NPCDialogue.ts`, `NPCRegistry.ts`. Uses `NavigationManager` for waypoint/corridor walking and social pauses.

14. **Vegetation & Instancing Systems**
    - `src/game/world/StaticMeshBatcher.ts` batches static city meshes. No instanced forest/foliage/harvestable tree system exists.

15. **Day/Night & Weather Systems**
    - `src/game/core/GameClock.ts` advances `timeOfDay` (0–24h).
    - `EnvironmentManager.ts` interpolates sun/hemi/ambient lighting, fog, and sky color across morning/noon/sunset/night, and toggles rain particles (`WeatherKind`).

16. **Audio & Positional Audio**
    - `src/game/audio/AudioManager.ts`: Minimal Web Audio API wrapper (`AudioContext`, `unlock()`, `setMuted()`, `playChime()`). No `THREE.AudioListener` / `PositionalAudio` or ambient/SFX banks exist yet.

17. **World Streaming & LOD**
    - `src/game/physics/PhysicsLOD.ts` exists for physics LOD. No chunked terrain streaming or visual HLOD system exists.

18. **UI & HUD**
    - `src/pages/index.astro` defines `#world` overlay elements (`#w-name`, `.r-modes`, `.r-nav`, `#w-title`, `#w-card`, `#w-prompt`, `#w-touch`).
    - `src/game/ui/GameHUD.ts` dynamically appends `#w-game-hud`, `#w-ops-panel`, and `#w-toast` to `#world`.

19. **Save/Load & Persistence**
    - `src/game/save/SaveManager.ts`: `localStorage` under `kairo_save_v1` (with migration from `arisudan_world_save_v1`), version `3`, clamped bounds, unit-tested in `tests/save-manager.test.mjs`.

20. **KAIRO Account & World-Entry Integration**
    - No user account/auth system exists; `index.astro` boots `startCity()` directly into `main_city` (or saved `islandId`).

21. **Desktop & Mobile Support**
    - `coarse = matchMedia('(pointer: coarse)').matches || innerWidth < 760` in `GameEngine.ts` and `CameraManager.ts`.
    - Mobile touch joystick & action buttons (`#w-touch`) are built into `index.astro`.

22. **Tests, Build Pipeline & Deployment**
    - `npm test`: `node --test tests/save-manager.test.mjs` (7 tests passing).
    - `npm run test:smoke`: `node scripts/qa_smoke.mjs`.
    - `npm run build`: `astro build` (static output for GitHub Pages).

---

## 2. Reuse vs. Kallara-Specific Implementation

| System | Decision | Rationale |
| :--- | :--- | :--- |
| Astro + Three.js + TypeScript + Rapier3D | **Reuse** | Mandatory stack; already configured. |
| `WebGLRenderer` / `GLTFLoader` | **Reuse** | Standard Three.js primitives. |
| `EventBus`, `GameClock` | **Reuse / Adapt** | Clean, decoupled utilities. |
| `GameEngine.ts` | **Do Not Rewrite** | Protected shared system; Kallara runs its own isolated game-mode lifecycle (`KallaraGameMode`) mounted via an adapter or dedicated entry point. |
| `SaveManager.ts` | **Do Not Rewrite** | Kallara uses its own `KallaraSaveManager` (`kairo_kallara_save_v1`) so survival state never pollutes `kairo_save_v1`. |
| `CameraManager.ts` / `CharacterController.ts` | **Kallara-Specific** | Kallara requires a true first-person controller (`src/game/kallara/player/`). |
| Terrain, Caves, Vegetation, Crafting, Building, Survival, Wildlife, Enemies, Story | **Kallara-Specific** | Not present in KAIRO; built under `src/game/kallara/`. |
| Audio | **Kallara-Specific** | Needs positional 3D audio, ambient wind/ocean/forest, and horror SFX. |
