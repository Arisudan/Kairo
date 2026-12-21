# Arisudan Portfolio — Blender Visual & Technical Specification

## 1. Reference Analysis (`danielyesung.com`)
- **Isometric Camera**: Orthographic projection at `45°` azimuth and `35.264°` elevation (`atan(1/sqrt(2))`). Consistent framing with zero perspective distortion.
- **Lighting & Shadows**: Single warm golden-hour key sun (`#ffe6c4`, soft shadow angle) from upper-right-front casting crisp, soft-edged shadows across plazas, roofs, and curbs, balanced by a cool sky hemisphere fill (`#e8eef6` / `#b8a99a`).
- **Architectural Craft**: Multi-tiered roofs with overhangs and eaves, recessed window openings with frames and mullions, raised stone plinths and entry stairs, striped awnings, rooftop HVAC/water tanks/skylights, and bevelled edges that catch highlights.
- **Surface & Material Harmony**: Matte architectural stone (`roughness 0.85`), warm terracotta brick (`roughness 0.86`), dark slate/zinc roofs (`roughness 0.55–0.70`), glazed architectural glass (`roughness 0.08`, clearcoat), dark charcoal asphalt (`roughness 0.90`), and warm timber (`roughness 0.78`).

## 2. Blender Pipeline & Naming Standards
- **Units**: Metric (`1 Blender Unit = 1 meter` in miniature diorama scale; city block ~`14m × 12m`).
- **Origins**: Buildings and props have their origin at `(0, 0, 0)` on the bottom-center of their ground plinth so they snap cleanly to street/plaza elevation (`z = 0.15` in Blender Z-up, which exports as `y = 0.15` in Three.js Y-up).
- **Interactive Marker Anchors**: Named `Empty` objects (`MARKER_sweepsar`, `MARKER_walle`, `MARKER_drone15`, `MARKER_toolkit`, etc.) parented inside each district `.blend` and exported into the `.glb` so Three.js reads marker world positions directly from the GLB scene graph.
- **Modifiers & Geometry**: Bevel modifiers (`Bevel` / `Solidify` / `Array`) applied cleanly on export; shared materials and linked duplicates (`Alt+D` / `data.copy()`) for repeated windows, streetlights, benches, trees, and vehicles.

## 3. District 01 — Engineering District (Gate 1 Target)
- **Role**: Identity & embedded/flight-software headquarters (`SweepSAR`, `Walle GCS`).
- **Layout**: Stepped urban city block with continuous perimeter asphalt avenue, raised granite sidewalks, zebra crosswalks, central paved stone plaza, landscaped pocket park with stepping stones, and waterfront promenade edge.
- **Hero Architecture**:
  - `ENG_HQ_Building`: 4-story stepped modern engineering campus with recessed ground-floor glass lobby, entry stairs, cantilevered gold-trimmed entrance canopy, vertical sun-shading fins, 3rd-floor balcony terrace with glass railing, rooftop atrium skylight, solar panel array, and HVAC units.
  - `ENG_Corner_Studio`: Rounded-corner 3-story urban lab/café with recessed storefront, striped awning, framed upper windows with sills, rooftop stairwell penthouse, and AC units.
  - `ENG_Brick_Workshop`: 2-story running-bond brick workshop with stone plinth/cornice, Juliet balcony, framed multi-pane windows, rooftop skylight, and timber water tower.
- **Urban Life**: Streetlights, timber-and-iron benches, stone planters, layered sculpted trees (oak, autumn ginkgo, pine, blossom), parked and moving miniature vehicles, and a hovering inspection quadrotor.
