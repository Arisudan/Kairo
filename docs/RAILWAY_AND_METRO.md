# Railway and Metro System

Audited against `origin/main` (`f4585c1`) as of **2 January 2027**.

## Implemented Infrastructure

- **Core Modules**: `src/game/transport/Railway.ts`, `src/game/transport/RailSim.ts`, `src/game/transport/metro/`, `src/data/metroPlan.ts`, `src/data/railPlan.ts`, `src/data/undergroundPlan.ts`, `src/game/vehicles/interior/TrainCab.ts`.
- **Network**: Metro Line M1 — a drivable two-track metro network connecting **Central District** and **Contributor Island** via a sea bridge (merged in **PR #164**).
- **Driver & HUD**: Mobile cockpit HUD and metro driver's cab (merged in **PR #168**), plus `MetroHUD.ts` and passenger simulation (`src/game/npcs/Passengers.ts`).

## Known Limitations

- Full signalling interlocks, electrical subsystem simulation, and edge-case passenger navigation/boarding remain under ongoing refinement.
