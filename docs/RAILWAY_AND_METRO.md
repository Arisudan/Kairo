# Railway and Metro System

Audited against `origin/main` (`97c6b10`) as of **1 January 2027**.

## Implemented Infrastructure

- **Core Modules**: `src/game/transport/Railway.ts`, `src/game/transport/RailSim.ts`, `src/game/transport/metro/`, `src/data/metroPlan.ts`, `src/data/railPlan.ts`, `src/data/undergroundPlan.ts`.
- **Network**: Two-track metro network connecting **Central District** and **Contributor Island** via a sea bridge.
- **Simulation**:
  - Train movement along planned track splines (`RailSim.ts`).
  - Passenger simulation (`src/game/npcs/Passengers.ts`).
  - Metro HUD (`src/game/ui/MetroHUD.ts`).

## Known Limitations

- The metro system is an active in-world transport feature; full signalling, electrical interlocks, and edge-case passenger navigation/boarding remain under ongoing refinement.
