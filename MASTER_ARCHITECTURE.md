# KAIRO Master Architecture

> Product direction, world layout and contributor requirements are defined in [KAIRO_WORLD_DESIGN.md](KAIRO_WORLD_DESIGN.md). This file is an implementation architecture snapshot, not proof that every listed subsystem is complete. Recheck the current source and tests before treating a module or feature as implemented. Legacy portfolio references are historical and must not define the game UI.


## 1. Architectural Principles
1. **Modular Domain Managers + `EventBus`**: `GameEngine` orchestrates the main loop and rendering; gameplay domains (`core`, `world`, `characters`, `navigation`, `npcs`, `physics`, `vehicles`, `economy`, `missions`, `transport`, `audio`, `ui`) communicate via typed `EventBus` events and read/write versioned `SaveManager` (`v2`) state.
2. **Unified Movement Pipeline**: `Navigation → Steering → Locomotion → Rapier Physics → Actual Velocity → Animation + FootIK + SecondaryMotion`.
3. **Gameplay Substates**:
   - **Town View (`town`)**: Isometric strategic management (pan, zoom, inspect buildings/production, construct/upgrade plots, track missions, jump to districts/islands).
   - **Adventure Mode (`adventure`)**: Third-person open-world exploration (`onFoot` or `driving` substate). Driving is a substate of Adventure Mode, not a separate top-level mode.
4. **Scalable Performance**: Fixed `1/60s` Rapier physics step, `PhysicsLOD` distance tiers (`near`/`medium`/`far`/`very_far`), instanced environmental props/particles, and `low`/`medium`/`high` graphics presets.

## 2. Module Map
- `src/game/core/`: `EventBus.ts`, `GameClock.ts`, `GameState.ts`, `SaveManager.ts` (`v2` migration), `GameEngine.ts`, `types.ts`
- `src/game/world/`: `EnvironmentManager.ts` (day/night sky, sun, streetlights, clouds, weather, birds/wildlife), `IslandRegistry.ts`
- `src/game/physics/`: `PhysicsWorld.ts`, `CharacterPhysics.ts`, `RagdollController.ts`, `PhysicsLOD.ts`
- `src/game/characters/`: `CharacterController.ts`, `AnimationManager.ts`, `FacialAnimationManager.ts`, `FootIKController.ts`, `SecondaryMotionManager.ts`, `CharacterAppearance.ts`, `CharacterAssetRegistry.ts`
- `src/game/npcs/`: `NPCRegistry.ts`, `NPCStateMachine.ts`, `NPCController.ts`, `NPCManager.ts`, `NPCBehaviourManager.ts`, `NPCSocialManager.ts`
- `src/game/vehicles/`: `VehicleRegistry.ts`, `VehicleController.ts`, `VehicleManager.ts`, `TrafficManager.ts`, `RoadNetwork.ts`
- `src/game/economy/`: `ResourceManager.ts`, `ProductionManager.ts`, `DeliveryManager.ts`, `BuildingUpgradeManager.ts`
- `src/game/missions/`: `MissionRegistry.ts`, `MissionManager.ts`
- `src/game/transport/`: `TransportManager.ts` (data-driven Airport / Railway / Harbour & Island transitions)
- `src/game/audio/`: `AudioManager.ts` (Web Audio procedural coastal ambience, footsteps, engine, UI chimes, mute/volume)
- `src/game/ui/`: `GameHUD.ts` (currency, reputation, clock/weather, mission tracker, mini-map, inventory/build/vehicle panels)
