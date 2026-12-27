# KAIRO Blender → GLB Production Standard

## Purpose

A detailed Blender viewport render is not a completed game asset. Completion requires a clean source scene, verified export, correct runtime placement, collision/navigation compatibility and measured performance.

## 1. First task: reconcile scale

The repository contains legacy visual documentation describing a miniature/isometric presentation, while runtime world data and recent prototypes describe metre-scale coordinates. Before producing a new district kit, Claude must write a scale audit with measured examples from:
- Character controller/capsule height.
- Existing vehicle model dimensions and runtime scale.
- Current city GLB bounds and placement multiplier.
- Hospital, railway and airport world coordinates.
- Existing district architecture GLB bounds.
- Airport-plan runway, terminal and stand dimensions.
- Blender scene unit settings and GLB exporter axis settings.

The load-time factors are already defined in `src/game/world/scale.ts` (`CITY_MODEL_SCALE = 3` for city GLBs and the code-built island, plus per-model character and vehicle factors); start from those and measure the resulting bounds.

The audit must answer whether new assets are authored at 1 BU = 1 m and loaded at scale 1, or whether a documented asset family has a scale conversion. Do not combine miniaturized portfolio assets with full-scale open-world assets without an explicit conversion.

## 2. Blender scene structure

Recommended organization:

- 00_REFERENCE — non-exported image references and measurement guides.
- 01_TERRAIN — terrain and large ground surfaces.
- 02_ARCHITECTURE — building roots and facade modules.
- 03_INTERIORS — accessible interior assemblies.
- 04_ROADS — road/sidewalk modules.
- 05_PROPS — furniture and street props.
- 06_VEGETATION — trees and planting.
- 07_COLLISION — simplified collision objects.
- 08_MARKERS — named Empty anchors.
- 09_LOD — alternate LOD roots.
- 90_LIGHTS_CAMERAS — render-only, excluded from GLB.
- 99_EXPORT — export collection/staging.

Use one root collection per independently placeable asset. Avoid a single giant mesh for an entire district unless the runtime explicitly treats it as a static streamed chunk.

## 3. Naming and transforms

- Prefix objects by type: BLD_, VEH_, AIR_, PROP_, ROAD_, VEG_, INT_, COL_, MARKER_, MAT_.
- Root names must be stable and unique.
- Place building origin at ground-level footprint centre unless runtime contract specifies another anchor.
- Place vehicle origin at ground projection of chassis centre; wheel pivots at axle centres.
- Document forward axis for every vehicle.
- Apply scale and rotation before export; verify no negative scale or unapplied transforms.
- Use metres and record exact bounding dimensions in asset manifest.
- Keep marker empties named and parented so the GLB hierarchy preserves them.

## 4. Geometry rules

- Model wall thickness for accessible buildings; use shell/portal geometry only for background structures.
- Use bevels selectively to catch highlights.
- Use weighted normals or clean bevel normals where appropriate.
- Avoid n-gons in deforming or curved surfaces; triangulate only when exporter/runtime requires it.
- Avoid coplanar overlaps and z-fighting.
- Use modular windows, doors, balconies, roof equipment, stairs and trims.
- Separate moving parts (doors, wheels, rotors, gates, barriers) with correct pivots.
- Create dedicated collision proxies with simple boxes, capsules or convex shapes. Do not feed dense render meshes into Rapier.
- Avoid tiny geometry that will not survive the target screen size.

## 5. Materials and textures

Create a shared material library for painted plaster/render, exposed concrete, sandstone/granite, terracotta/clay tile, painted and galvanized metal, weathered steel, clear/tinted architectural glass, asphalt/road aggregate, ceramic tile, timber, rubber, fabric/awning and vegetation.

Use physically plausible base colour, metallic, roughness, normal and AO maps. Add variation through tiling/detail maps and decals, not hundreds of unique materials. Avoid metallic values on non-metals. Avoid pure black and pure white as default material values. Keep roughness varied by surface and weathering. Glass should use an alpha/transmission strategy supported by the runtime; test in Three.js, not only Blender.

Texture guidelines:
- Hero building: unique textures only where they visibly improve quality; otherwise trim sheets and reusable materials.
- Modular buildings: shared facade atlas and material set.
- Props: shared atlas or material variants.
- Vegetation: atlases with mip-safe alpha and low overdraw.
- Use compressed textures and mipmaps in the final web pipeline.
- Record source/licence for every external texture.

## 6. LOD and browser budgets

Set budgets after profiling the current game and target device. Every asset must have:
- LOD0 close view.
- LOD1 gameplay distance.
- LOD2 distant silhouette where relevant.
- Culling/batching plan.
- Material/draw-call count.
- Triangle count.
- Texture memory estimate.
- GLB byte size.

Instancing candidates: streetlights, bollards, windows, benches, palms, shrubs, road signs, parked background vehicles, repeated seats and warehouse props. Avoid one unique material per object. Do not merge objects that require independent visibility or interaction.

## 7. Export contract

For each asset:
1. Save source Blender file.
2. Run transforms/geometry validation.
3. Export only intended root/collection to GLB.
4. Exclude cameras, lights, render-only guides and hidden reference objects.
5. Preserve required empties/markers.
6. Re-import GLB into a clean Blender scene.
7. Inspect bounds, normals, material slots, texture references and object hierarchy.
8. Load in a minimal Three.js test scene using the same GLTFLoader version/config as KAIRO.
9. Confirm scale, orientation, glass, alpha, shadows and animation.
10. Integrate on a feature branch and check collision/navigation in the real game.

Suggested command pattern (adjust to actual generator interface): blender -b --factory-startup -P generator.py -- --output /tmp/asset.glb

## 8. Asset manifest schema

Maintain ASSET_PRODUCTION_TRACKER.md with one row per asset:

| Field | Meaning |
|---|---|
| Asset ID | Stable ID matching Blender root |
| Asset name | Human-readable name |
| District | Approved world district |
| Priority | P0–P4 |
| Prompt | Link to standalone prompt |
| Reference | Source image/reference provenance |
| Licence | Verified licence and attribution |
| Dimensions | W × D × H in metres |
| Blender source | .blend path |
| Modelling | Not started / in progress / review / done |
| Texturing | Not started / in progress / review / done |
| LOD | Not started / in progress / done |
| Collision | Not started / in progress / done |
| GLB export | Not started / failed / passed |
| Runtime integration | Not started / in progress / passed |
| Performance | Pending / passed / failed |
| QA evidence | Render + runtime screenshot + test report |
| Commit | Feature branch and exact SHA |

## 9. QA checklist

### Visual
- [ ] Correct silhouette and proportions at 5 m, 20 m and aerial view.
- [ ] Materials respond plausibly to light.
- [ ] No visible seams, floating parts, z-fighting or stretched UVs.
- [ ] Weathering is restrained and placed logically.
- [ ] Signage has no baked gibberish or unauthorized branding.
- [ ] Interior/exterior relationship is credible.

### Technical
- [ ] Scale and forward axis verified.
- [ ] Origin/pivot verified.
- [ ] Normals and tangents correct.
- [ ] GLB reopens in clean scene.
- [ ] Textures embedded or correctly referenced.
- [ ] Marker names preserved.
- [ ] Collision proxy tested.
- [ ] Player and vehicle navigation clear.
- [ ] LOD/culling works.
- [ ] Runtime screenshot captured.
- [ ] Performance measured on representative device.

### Legal/provenance
- [ ] Source URL recorded.
- [ ] Creator recorded.
- [ ] Exact licence recorded.
- [ ] Commercial use confirmed if applicable.
- [ ] Modification permission confirmed if applicable.
- [ ] Attribution text recorded.
- [ ] Redistribution/embedding terms checked.
- [ ] No unclear or incompatible asset enters release.

## 10. Completion states

Use these terms precisely:
- **Prompted:** written design brief exists.
- **Referenced:** visual references gathered and rights checked.
- **Modelled:** Blender geometry exists.
- **Textured:** materials and textures authored.
- **Exported:** GLB created and cleanly re-imported.
- **Integrated:** loaded in KAIRO at correct location.
- **Playable:** collision/navigation/interactions verified in browser.
- **Approved:** visual and technical QA passed.

A screenshot of a Blender viewport proves none of the later states by itself.
