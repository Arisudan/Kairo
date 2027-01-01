# Kallara Asset Replacement Table

| Current Asset | Current Implementation | Required Replacement | Suitable Source / Method | Est. Budget (Tris / Tex) | LOD Requirements |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Trees (Canopy & Trunks)** | `KallaraForestAssets.ts` (`mergeGeometries` cones + cylinders) | High-detail tropical/subtropical & conifer GLBs with branching & alpha-tested leaf cards | Poly Haven / Quaternius / Blender-authored GLB | 1.5k–4k tris (LOD0), 512–1024px PBR | LOD0 (<35m), LOD1 (<90m), Billboard (>90m) |
| **Ferns & Undergrowth** | `createFernClusterGeometry()` (5-cone cluster) | Alpha-tested crossed-card fern & shrub GLBs | Blender / Poly Haven GLB | 150–400 tris, 512px | LOD0 (<25m), Cull (>45m) |
| **Rocks & Boulders** | `DodecahedronGeometry(0.75, 1)` | Sculpted mossy rock GLBs with normal + AO maps | Poly Haven / Blender GLB | 300–800 tris, 1024px | LOD0 (<40m), LOD1 (<100m) |
| **Shipwreck** | `KallaraChunkManager.ts` (hull box + cabin box + cylinder mast) | Damaged expedition vessel GLB (curved hull, broken deck, interior, rigging) | Custom Blender GLB | 8k–15k tris, 2048px | LOD0 (<80m), LOD1 (<200m) |
| **World Pickups** | Distinct primitive shapes (stick cylinder, stone dodecahedron, etc.) | Authored GLB props per item ID | Custom Blender GLB | 100–300 tris, 256px | Cull (>30m) |
| **Cannibal weapons & ornaments** | Code-built primitives on the rigged character (`cannibalModel.ts`) | Authored weapon, hide clothing and body-paint GLBs/textures | Blender GLB | 200–800 tris, 512px | Cull (>90m) |
| **Built structures** | Code-built logs, thatch and stones (`structureModels.ts`) | Authored GLB per construction stage | Blender GLB | 1k–3k tris, 1024px | LOD0 (<40m) |
| **Terrain Ground** | Vertex-colored `PlaneGeometry` + `256×256` detail `CanvasTexture` | Splat-mapped PBR terrain (dry sand, wet sand, soil, mud, grass, moss, rock) | PBR texture set (1024px) | N/A (chunked) | Chunked `128m` |

## Current Limitation
No external licensed botanical or shipwreck GLB files exist in `public/` yet. Until those GLB assets are sourced/authored, trees, rocks, ferns, and the shipwreck remain procedural placeholders.
