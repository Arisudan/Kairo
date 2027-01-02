# The Curse of Kallara — Survival-Horror Game Mode

**Status on `main` (`f4585c1`)**: Merged on `main` via **PR #210** and **PR #214** (`src/pages/kallara.astro`, `src/game/kallara/`), with ongoing gameplay and visual refinement.

## Concept

*The Curse of Kallara* is an original, strictly first-person survival-horror game mode inside KAIRO, inspired by the broad survival-horror gameplay principles of *The Forest* without copying proprietary assets, characters, maps, or story.

- **Opening**: Fictional aviation incident (KAIRO Airways flight KR-721) crashing on Kallara Island.
- **World**: 4 km × 4 km island with 8 environmental regions, dense forests, coastline, wetlands, highlands, and caves.
- **Perspective**: Strictly first-person (with first-person hands/equipment and a shadow-only protagonist rig).

## Physics Implementation (`KallaraPhysics.ts`)

`src/game/kallara/physics/KallaraPhysics.ts` implements a Kallara-isolated **Rapier3D** (`@dimforge/rapier3d-compat`) physics wrapper. Although Jolt WASM was previously evaluated (see `src/game/kallara/physics/benchmark/JOLT_VS_RAPIER_REPORT.md`), Rapier3D was selected over Jolt WASM because `@dimforge/rapier3d-compat` is already bundled in KAIRO's dependencies, avoiding duplicate WASM payloads.

## Implementation Status (`f4585c1`)

- **Implemented & tested**:
  - Island geography, chunk streaming, weather, and PBR terrain/vegetation (`KallaraIslandMap.ts`, `KallaraChunkManager.ts`, `KallaraForestEcosystem.ts`).
  - Core survival simulation (`KallaraSurvivalSystem.ts`: health, stamina, hunger, thirst, energy, temperature, sanity, bleeding, infection).
  - Inventory (`KallaraInventorySystem.ts`), food preparation (`FoodPrepSystem.ts`), and staged construction (`ConstructionSystem.ts`).
  - Hostile inhabitants (`CannibalAIDirector.ts`, `CannibalCampSystem.ts`) and positional audio (`KallaraAudio.ts`).
- **In progress**:
  - Further GPU performance validation, crafting/equipment polish, and visual acceptance.
