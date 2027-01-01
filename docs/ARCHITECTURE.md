# KAIRO System Architecture

Audited against `origin/main` (`97c6b10`) as of **1 January 2027**.

## Overview

KAIRO is a static-built Astro application (`astro.config.mjs`, `base: '/Kairo'`) hosting interactive Three.js (`0.188.0`) 3D worlds and Rapier3D (`0.21.0`) physics.

```mermaid
flowchart TD
  Astro["Astro Pages (src/pages/index.astro, showcase.astro)"] --> Engine["GameEngine (src/game/core/GameEngine.ts)"]
  Engine --> World["World & Districts (src/game/world/, islands/, airport/)"]
  Engine --> Physics["Rapier3D Physics (src/game/physics/PhysicsWorld.ts)"]
  Engine --> Chars["Characters & NPCs (src/game/characters/, npcs/, crowd/)"]
  Engine --> Transport["Transport (src/game/transport/, vehicles/, traffic/)"]
  Engine --> Save["SaveManager (src/game/save/SaveManager.ts)"]
  Engine --> UI["HUD & Controls (src/game/ui/)"]
```

## Directory Structure (`src/game/`)

- `core/` — `GameEngine.ts`, `GameState.ts`, `GameClock.ts`, `EventBus.ts`, `contextAction.ts`
- `physics/` — `PhysicsWorld.ts`, `CharacterPhysics.ts`, `PhysicsLOD.ts`, `RagdollController.ts` (Rapier3D)
- `world/` — `Districts.ts`, `NorthQuarter.ts`, `WorldStreamer.ts`, `EnvironmentManager.ts`, `StaticMeshBatcher.ts`
- `characters/` — `CharacterController.ts`, `AnimationManager.ts`, `FootIKController.ts`, `FacialAnimationManager.ts`, `SecondaryMotionManager.ts`
- `npcs/` & `crowd/` — `NPCManager.ts`, `NPCStateMachine.ts`, `NPCSocialManager.ts`, `CrowdSim.ts`, `crowdWorker.ts`
- `transport/` & `vehicles/` — `TransportManager.ts`, `Airfield.ts`, `Railway.ts`, `RailSim.ts`, `Ferry.ts`, `TrafficManager.ts`, `VehicleController.ts`
- `airport/` — `AirportScene.ts`, `terminal.ts`, `concourse.ts`, `airside.ts`, `Travellers.ts`
- `economy/` & `missions/` — `EconomyManager.ts`, `DeliveryManager.ts`, `MissionManager.ts`
- `save/` — `SaveManager.ts` (`kairo_save_v1`)
- `ui/` — `GameHUD.ts`, `Minimap.ts`, `TouchHUD.ts`, `CabHUD.ts`, `MetroHUD.ts`

## Physics Isolation

- **KAIRO Adventure & Showcase (`main`)**: Uses `@dimforge/rapier3d-compat` (`0.21.0`).
- **The Curse of Kallara (feature branches)**: Uses **Jolt Physics** exclusively for Kallara, without altering shared KAIRO physics.
