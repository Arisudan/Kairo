# The Curse of Kallara — Survival-Horror Game Mode

**Status on `main` (`f4585c1`)**: Present on `main` (`src/pages/kallara.astro`, `src/game/kallara/`) with ongoing survival/visual refinement on feature branches.

## Concept

*The Curse of Kallara* is an original, strictly first-person survival-horror game mode inside KAIRO, inspired by the broad survival-horror gameplay principles of *The Forest* without copying proprietary assets, characters, maps, or story.

- **Opening**: Fictional aviation incident (KAIRO Airways flight KR-721) crashing on Kallara Island.
- **World**: 4 km × 4 km island with 8 environmental regions, dense forests, coastline, wetlands, highlands, and caves.
- **Perspective**: Strictly first-person (with first-person hands/equipment and a shadow-only protagonist rig).

## Architectural Decision: Isolated Jolt Physics

Kallara uses **Jolt Physics** isolated to the Kallara game mode (`src/game/kallara/physics/`). Shared KAIRO modes (`Adventure Mode`, `Human Showcase`) continue to use Rapier3D (`@dimforge/rapier3d-compat`).

## Implementation Status (`f4585c1`)

- **Implemented & tested**:
  - Island geography, chunk streaming, weather, and PBR terrain/vegetation (`KallaraIslandMap.ts`, `KallaraChunkManager.ts`, `KallaraForestEcosystem.ts`).
  - Core survival simulation (`KallaraSurvivalSystem.ts`: health, stamina, hunger, thirst, energy, temperature, sanity, bleeding, infection).
  - Inventory (`KallaraInventorySystem.ts`), food preparation (`FoodPrepSystem.ts`), and staged construction (`ConstructionSystem.ts`).
  - Hostile inhabitants (`CannibalAIDirector.ts`, `CannibalCampSystem.ts`) and positional audio (`KallaraAudio.ts`).
- **In progress**:
  - Further GPU performance validation, crafting/equipment polish, and visual acceptance.
