# KAIRO Large Island — Masterplan v0.1

Status: standalone construction blockout; not connected to the live runtime.
Authoring scale: 1 Blender unit = 1 metre.
Prototype footprint: approximately 340 m × 280 m including headlands of irregular land, surrounded by a 440 m × 380 m ocean field.
Target experience: a large walkable island with a civic core, distinct neighbourhoods, working waterfront and room for future transport.

## District plan

| District | Approximate centre (m) | Blockout footprint | Intended role |
|---|---:|---:|---|
| Civic Core | (0, 0) | 46 × 38 m | Town Hall, market square, civic services and central transit |
| North Residential | (-28, 53) | 68 × 46 m | Low-rise homes, school, clinic, pocket parks and local shops |
| East Residential | (70, 22) | 64 × 48 m | Mixed homes, apartments, sports ground and neighbourhood retail |
| Research & Robotics | (-78, 20) | 58 × 48 m | Robotics, mapping, computer vision and sensor laboratories |
| Harbour & Marina | (78, -61) | 68 × 48 m | Passenger terminal, fishing quay, freight yard and marina |
| Industrial & Logistics | (-76, -61) | 64 × 48 m | Warehouse, sawmill, workshop, materials yard and freight access |
| Innovation Campus | (0, -62) | 52 × 40 m | Maker spaces, electronics studios and learning campus |
| Coastal Airport (future) | (100, 76) | 58 × 34 m | Future regional airfield, hangars and perimeter access |
| Central Green & Lake | (-8, 94) | 74 × 30 m | Hill park, freshwater pond, trails and lookout |

## Movement hierarchy

- 12 m coastal distributor loop around the island.
- 10 m civic east-west avenue.
- Two 8 m north-south spines connecting research, residential, harbour and industrial areas.
- 8 m innovation spine through the civic core.
- 7 m neighbourhood connectors; local streets and pedestrian-only lanes are a later detail pass.
- Harbour breakwater walk, waterfront promenade, beach access and inland park trails.

## Landscape and shoreline

- Irregular coastline with headlands and shallow coves, not a rectangular platform.
- Gently raised interior ridge and a secondary eastern hill.
- Four initial beach / sandy-cove markers.
- Harbour basin, three piers, breakwater and marina zone.
- Central green with an indicative lake. The lake is a planning placeholder, not a terrain excavation.

## Construction sequence

1. Landform blockout — coastline, elevation, ocean margin and shoreline readability.
2. District massing — confirm each footprint fits inside the coast and has road access.
3. Architecture kits — residential, civic, research, industrial and harbour families (parallel asset task).
4. Road and pedestrian pass — intersections, sidewalks, crossings, accessible routes and safe harbour access.
5. Landscape pass — beaches, cliffs, dunes, palms, park trees, trails and water edge.
6. Runtime integration — only after Phase 0 is merged and Phase 1 scale / navigation / bounds are validated.

## Integration constraints

- This prototype does not move or replace engineering.glb, robotics.glb, ContributorIsland.ts, IslandRegistry.ts or GameEngine.ts.
- Existing island coordinates and world bounds must be reconciled against the approved Phase 1 scale contract before integration.
- Roads are not collision-ready; district pads are not buildable plots.
- Airport, ferry, rail, harbour boarding, NPC schedules and economy systems are not implemented merely because their zones are represented.
- No third-party geometry, textures or paid generation tools are used.
- Run the headless Blender 4.2.9 command, inspect the exported GLB in Three.js, and perform collision / navigation / mobile performance checks before promotion from prototype.
