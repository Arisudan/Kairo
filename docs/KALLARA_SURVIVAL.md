# The Curse of Kallara — Survival-Horror Game Mode

**Status on `main` (`97c6b10`)**: Not yet merged to `main`. Under active development on dedicated feature branches (`kallara_architecture_audit`, `claude/kallara-assets`, `antigravity/kallara-crafting`, `antigravity/kallara-survival`).

## Concept

*The Curse of Kallara* is an original, strictly first-person survival-horror game mode inside KAIRO, inspired by the broad survival-horror gameplay principles of *The Forest* without copying proprietary assets, characters, maps, or story.

- **Opening**: Fictional aviation incident (KAIRO Airways flight KR-721) crashing on Kallara Island.
- **World**: 4 km × 4 km island with 8 environmental regions, dense forests, coastline, wetlands, highlands, and caves.
- **Perspective**: Strictly first-person (with first-person hands/equipment and a shadow-only protagonist rig).

## Architectural Decision: Isolated Jolt Physics

Kallara uses **Jolt Physics** isolated to the Kallara game mode (`src/game/kallara/physics/`). Shared KAIRO modes on `main` continue to use Rapier3D (`@dimforge/rapier3d-compat`).

## Feature-Branch Development Status

- **Completed on feature branches**:
  - Island geography, chunk streaming, weather, and PBR terrain/vegetation.
  - Core survival simulation (`KallaraSurvivalSystem`: health, stamina, hunger, thirst, energy, temperature, sanity, bleeding, infection).
  - Inventory (`KallaraInventorySystem`), crafting (`KallaraCraftingSystem`), equipment (`KallaraEquipmentSystem`), and food preparation (`FoodPrepSystem`).
  - Building book (`BuildingBookSystem`) and staged construction (`ConstructionSystem`).
  - Hostile inhabitants (`CannibalAIDirector`, `CannibalCampSystem`) and positional audio.
- **In progress**:
  - Final integration, HUD polish, save/load compatibility, and GPU performance validation prior to any `main` merge.
