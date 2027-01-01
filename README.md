# KAIRO

**An interactive 3D browser world and game platform built with Astro, Three.js, TypeScript, and Rapier3D.**

[![Astro](https://img.shields.io/badge/Astro-7.5.2-BC52EE?logo=astro&logoColor=white)](https://astro.build)
[![Three.js](https://img.shields.io/badge/Three.js-0.188.0-000000?logo=threedotjs&logoColor=white)](https://threejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0.3-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Rapier3D](https://img.shields.io/badge/Rapier3D-0.21.0-orange)](https://rapier.rs)

---

## Introduction

KAIRO is a browser-based 3D interactive world and game platform deployed at `https://arisudan.github.io/Kairo/`. It combines an explorable multi-district city, islands, aviation, railway/metro, and maritime transportation systems with character controllers, NPCs, missions, and delivery/economy loops.

## World Overview

Verified world areas on `main`:

- **Central District** (`src/game/world/Districts.ts`, `src/game/world/city/`): Core urban hub with roads, buildings, doors, and NPCs.
- **North Quarter** (`src/game/world/NorthQuarter.ts`): Northern urban expansion.
- **Contributor Island** (`src/game/islands/ContributorIsland.ts`, `src/game/islands/IslandRegistry.ts`): Offshore island connected via sea bridge and ferry/metro routes.
- **Airport** (`src/game/airport/`, `src/game/transport/Airfield.ts`): Terminal, concourse, airside, runway, and aircraft fleet.
- **Ports & Maritime** (`src/game/transport/Ferry.ts`, `src/game/transport/PortOps.ts`): Coastal ports and ferry connections.

## Game Modes

| Mode | Status on `main` | Description |
|---|---|---|
| **Adventure Mode** (`/Kairo/`) | **Playable** | Open-world 3D exploration, character switching, vehicles, metro, aviation, ferry, deliveries, and missions (`src/game/core/GameEngine.ts`). |
| **Human Showcase** (`/Kairo/showcase/`) | **Playable** | Character rig, appearance, and animation inspection (`src/game/showcase/HumanShowcase.ts`). |
| **The Curse of Kallara** | **In Development (Feature Branches)** | First-person survival-horror mode set on a 4 km × 4 km island with 8 regions, crafting, building book, and hostile inhabitants. Uses **Jolt Physics** isolated to Kallara only. See [docs/KALLARA_SURVIVAL.md](docs/KALLARA_SURVIVAL.md). |

## Transportation Systems

### Aviation
- **Airport & Airfield**: `src/game/airport/` (`AirportScene.ts`, `terminal.ts`, `concourse.ts`, `airside.ts`) and `src/game/transport/Airfield.ts`, `AirportOps.ts`, `AtcRadio.ts`, `FlightBoard.ts`.
- **Aircraft Fleet**: `src/data/airportFleet.ts`, `src/game/vehicles/flight/`.

### Railway and Metro
- **Network**: Two-track metro network connecting Central District and Contributor Island across a sea bridge (`src/game/transport/metro/`, `src/game/transport/Railway.ts`, `RailSim.ts`).
- **Simulation**: Train movement, passenger simulation (`src/game/npcs/Passengers.ts`), and `MetroHUD.ts`. See [docs/RAILWAY_AND_METRO.md](docs/RAILWAY_AND_METRO.md) for current operational scope and known limitations.

### Maritime
- **Ferries & Ports**: `src/game/transport/Ferry.ts`, `PortDressing.ts`, `PortOps.ts`, and `src/data/portPlan.ts`.

## Character and NPC Systems

- **Characters** (`src/game/characters/`): Male and female character rigs (`male.glb`, `female.glb`), `CharacterController.ts`, `AnimationManager.ts`, `FootIKController.ts`, `FacialAnimationManager.ts`, and `SecondaryMotionManager.ts`.
- **NPCs & Crowd** (`src/game/npcs/`, `src/game/crowd/`): `NPCManager.ts`, `NPCStateMachine.ts`, `NPCSocialManager.ts`, and worker-backed `CrowdSim.ts`.

## Technical Architecture

- **Framework**: Astro `7.5.2` (`astro.config.mjs` with `base: '/Kairo'`, static output).
- **3D Renderer**: Three.js `0.188.0` (`src/game/core/GameEngine.ts`, `src/game/world/EnvironmentManager.ts`).
- **Physics**: `@dimforge/rapier3d-compat` `0.21.0` (`src/game/physics/PhysicsWorld.ts`, `CharacterPhysics.ts`, `PhysicsLOD.ts`, `RagdollController.ts`).
- **Persistence**: `src/game/save/SaveManager.ts` (versioned `kairo_save_v1` with legacy migration).
- **UI**: `src/game/ui/` (`GameHUD.ts`, `Minimap.ts`, `TouchHUD.ts`, `CabHUD.ts`, `MetroHUD.ts`).

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for a full system diagram.

## Installation and Development

**Prerequisites**: Node.js `>=22.23.4`

```bash
git clone https://github.com/Arisudan/Kairo.git
cd Kairo
npm ci --ignore-scripts
npm run dev        # Starts Astro dev server (http://localhost:4321/Kairo/)
```

### Verification Commands

```bash
npm run build         # Production static build (astro build)
npm run typecheck     # Astro & TypeScript check (astro check)
npm test              # Unit tests (tests/*.test.mjs)
npm run test:smoke    # Playwright smoke test (scripts/qa_smoke.mjs)
npm run test:traffic  # Traffic QA test (scripts/qa_traffic.mjs)
```

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move | `W` `A` `S` `D` / Arrow Keys | Virtual Joystick (`TouchHUD.ts`) |
| Sprint | `Shift` | Touch Sprint |
| Jump | `Space` | Touch Jump |
| Interact / Enter Vehicle | `E` / `F` | Context Action Button |
| Camera Look | Mouse | Touch Drag |

## Documentation

- [Documentation Index](docs/README.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [The Curse of Kallara](docs/KALLARA_SURVIVAL.md)
- [Railway & Metro System](docs/RAILWAY_AND_METRO.md)
- [Changelog](CHANGELOG.md)

## Contribution & Licence

- **Workflow**: Feature branches only; never push directly to `main`, force-push, or rewrite history. See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- **Assets & Licensing**: See [ASSET_SOURCES_AND_LICENSES.md](ASSET_SOURCES_AND_LICENSES.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
