# Kallara Reference Sources & Asset Provenance

| Repository | URL | Licence | Reuse Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **EZ-Tree** | `https://github.com/dgreenheck/ez-tree` | MIT | npm dependency `@dgreenheck/ez-tree` | Generates the tree trunks and leaf cards at run time (`KallaraForestEcosystem.ts`). |
| **Island** | `https://github.com/StarKnightt/island` | MIT | Visual/architectural reference | Coastal/ocean/weather concepts; Kallara uses original `KallaraChunkManager.ts`. |
| **Forest Three.js** | `https://github.com/hexjasur/forest-threejs` | MIT (code) | Architectural reference | Bundled third-party assets are **not** reused due to unclear asset provenance. |
| **IntoTheForestVideoGame** | `https://github.com/ligomezm/IntoTheForestVideoGame` | Unlicensed | Gameplay inspiration only | No code or assets ported. |

`grass.glb` came from Forest Three.js and contradicted the row above, so it was removed. Undergrowth is now the original `createGrassTuftGeometry()`.

The inhabitants and the player's shadow reuse KAIRO's own `public/models/characters/male.glb` (MPFB2 CC0 body, see `ASSET_SOURCES_AND_LICENSES.md`), recoloured at run time.

The remaining GLBs in `public/models/kallara/` (hands, axe, shipwreck, aircraft) were made for this project. Build scripts are kept for the shipwreck and aircraft in `blender/`; the hands and axe have none.
