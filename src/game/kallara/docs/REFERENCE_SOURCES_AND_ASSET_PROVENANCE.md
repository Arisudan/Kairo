# Kallara Reference Sources & Asset Provenance

| Repository | URL | Licence | Reuse Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **EZ-Tree** | `https://github.com/dgreenheck/ez-tree` | MIT | Architectural reference | Procedural recursive tree skeleton concepts; Kallara uses original `KallaraSylvaTreeGen.ts`. |
| **Island** | `https://github.com/StarKnightt/island` | MIT | Visual/architectural reference | Coastal/ocean/weather concepts; Kallara uses original `KallaraChunkManager.ts`. |
| **Forest Three.js** | `https://github.com/hexjasur/forest-threejs` | MIT (code) | Architectural reference | Bundled third-party assets are **not** reused due to unclear asset provenance. |
| **IntoTheForestVideoGame** | `https://github.com/ligomezm/IntoTheForestVideoGame` | Unlicensed | Gameplay inspiration only | No code or assets ported. |

All 3D GLB assets in `public/models/kallara/` and all TypeScript modules in `src/game/kallara/` are original to KAIRO / Kallara.

## Cannibals

The cannibals reuse KAIRO's own `public/models/characters/male.glb` (rig, meshes and 38
clips authored in this repository; bundled MPFB2 textures are CC0, see
`ASSET_SOURCES_AND_LICENSES.md`). Nothing new is downloaded or added to `public/`. At load
time `enemies/cannibalModel.ts` repaints the materials, removes the backpack, attaches
code-built weapons and ornaments, and generates the `cannibal_attack` clip from the idle pose.
