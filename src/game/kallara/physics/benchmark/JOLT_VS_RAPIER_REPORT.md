# Phase J1 — Jolt Physics vs Rapier3D: Benchmark & Migration Feasibility

## 1. Existing Rapier3D Integration
- **Package**: `@dimforge/rapier3d-compat` `^0.21.0` (MIT/Apache-2.0).
- **Usage**: `src/game/physics/PhysicsWorld.ts` (shared KAIRO) and `src/game/kallara/physics/KallaraPhysics.ts` (Kallara-isolated).
- **Current Kallara Load**: Static cylinder/sphere/box colliders for harvestable trees, rocks, and cave walls (`0.1–0.2 ms` per frame in live browser).

## 2. JoltPhysics.js Evaluation (`jrouwe/JoltPhysics.js`)
- **Licence**: MIT.
- **WASM Payload**: ~1.2–2.0 MB additional WASM binary.
- **Multithreading**: Requires `SharedArrayBuffer` + COOP/COEP HTTP headers. KAIRO deploys as a static site on **GitHub Pages**, which does not send COOP/COEP headers by default, forcing Jolt into single-threaded WASM mode.
- **Memory Management**: Requires explicit `Jolt.destroy()` on temporary vectors/shapes to prevent WASM heap leaks.

## 3. Recommendation
**Keep Rapier3D** as the physics foundation for Kallara and KAIRO:
1. Zero additional WASM download or bundle bloat.
2. No COOP/COEP header dependency on GitHub Pages.
3. Sub-millisecond step times for Kallara's survival-horror collider counts.
