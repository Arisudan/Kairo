# KAIRO AAA World Design — Master Brief

**Status:** Design specification and prompt-library foundation  
**Owner:** ChatGPT creative direction; Claude implementation after handoff  
**Visual ambition:** contemporary AAA open-world environmental quality, with an original KAIRO identity  
**Runtime:** browser-based Three.js + Rapier; Blender-authored GLB assets

## 1. Creative north star

KAIRO is an original, explorable South Indian coastal township and island world. Its visual ambition is to approach the quality attributes associated with leading open-world games: convincing scale, layered architecture, rich materials, lived-in streets, coherent geography, atmospheric lighting, believable vehicles, purposeful interiors and environmental storytelling.

This is a quality target, not a request to reproduce GTA VI, its map, characters, logos, vehicles, UI, missions, proprietary assets or distinctive copyrighted designs. All KAIRO designs must be original or used under a verified compatible licence.

The world should feel inhabited rather than decorated. Buildings need a reason to exist; roads need destinations; service buildings need service access; vehicles need a role; street props need believable placement; districts must connect spatially and narratively.

### KAIRO identity

- Coastal South Indian setting, not a generic US city.
- Blend contemporary coastal urbanism, South Indian building cues, tropical planting, monsoon-aware construction, fishing/harbour life, transport, research and light industry.
- Architecture may range from vernacular homes and market streets to contemporary civic, medical, aviation and research facilities.
- Avoid caricature and tourist-postcard clichés. Use local references as researched design evidence.
- Establish a consistent palette: sun-warmed plaster, off-white concrete, sandstone/granite, terracotta, weathered timber, coastal teal accents, dark basalt/asphalt, stainless steel, painted metal and tropical greens.
- Use realistic age and maintenance variation: salt spray, humidity, rain streaks, dust, tyre marks, algae at water edges and repaired surfaces in plausible places.

## 2. Verified project facts and design gates

Verified from current main-branch source during preparation:

- KAIRO is a browser-based Three.js + Rapier world.
- Main world coordinate plan uses metres, with north along negative Z in the game.
- The current mainland plan defines KAIRO Central, Coastal Quarter, hospital land, beach, railway land, airport land, west park, port and harbour piers.
- The airport plan is the source of truth for runway, taxiway, apron, terminal, stands, tower, hangars, check-in/security/baggage and service staging coordinates.
- The outer-district runtime still creates several buildings and props as flat-colour procedural geometry. Hospital, railway station and airport are priority candidates for art replacement, but footprints and collision/navigation contracts must be preserved.
- The existing visual specification contains useful facade/material guidance but is legacy portfolio/isometric documentation and has a scale ambiguity. Do not blindly apply its camera, scale or portfolio framing to the open world.
- The district architecture kit creates six original exterior-only buildings. Its documented output has no textures, no interiors, no collision and no runtime integration. Treat it as a seed kit, not a finished AAA asset pack.
- The draft large-island blockout and coastal street kit are not automatically approved runtime truth. The large-island proposal reports an overlap risk at its planned scale factor, roads crossing lake/airfield/harbour and missing junction/collision work. Do not build against proposed island coordinates until reviewed and accepted.
- Load-time scale factors are set in `src/game/world/scale.ts`, where one Three.js unit is one metre. `CITY_MODEL_SCALE = 3`: the city GLBs and the code-built island are authored at diorama size and enlarged once when they load. Character and vehicle models have their own per-model factors in the same file. The north quarter kit (`district_architecture.glb`) is placed without a load-time factor.

### Mandatory pre-production scale audit

Before producing replacement geometry, reconcile:

1. Blender scene unit scale and GLB exporter axis conversion.
2. Runtime world coordinates and all model placement multipliers.
3. Human reference height, door height, floor-to-floor height, kerb, road lane, vehicle dimensions and street furniture dimensions.
4. Existing model bounding boxes and landmark positions.
5. Whether any legacy miniature/isometric asset is intentionally scaled at runtime.
6. Whether the proposed island blockout uses the same coordinate contract.

**Canonical authoring target:** 1 Blender unit = 1 metre, Blender Z-up, GLB/glTF Y-up after exporter conversion, north = negative game Z. This is the target for new full-scale assets. An asset that goes through a loading path with a factor (see section 2) must allow for it: a metre-scale model loaded as a city GLB would appear three times too large. Confirm the loading path of each new asset and audit its measured bounds; `tests/scale-bounds.test.mjs` lists the targets still missed. Never silently add a global scale multiplier.

Suggested reference dimensions (validate against real references and runtime):
- Human adult: 1.65–1.85 m.
- Internal door clear height: 2.1–2.2 m.
- Residential floor-to-floor: 3.0–3.3 m.
- Public/commercial ground floor: 3.6–4.5 m.
- Two-lane local street: typically 6.0–7.0 m carriageway, plus sidewalks.
- Primary urban road: typically 10–14 m carriageway depending on lanes/median.
- Accessible clear pedestrian route: target at least 1.5 m where layout permits.
- Kerb: approximately 0.12–0.18 m.
These are starting dimensions, not permission to overwrite measured project geometry.

## 3. World structure and district design

Treat these as design families, not a mandate to invent disconnected islands.

### KAIRO Central
Civic heart, town hall, market, mixed-use streets, homes, small businesses, public square, parks, schools and everyday services.

### Coastal Quarter
Residential and hospitality streets, waterfront promenade, beach access, local retail, fishing/coastal activity and sea-facing public spaces.

### Hospital precinct
Hospital campus, emergency access, ambulance bay, pharmacy, parking, gardens, service/loading access and support buildings. A hospital is a functioning campus, not a single box.

### Railway precinct
Station building, platforms, concourse, ticketing, footbridge or underpass where appropriate, service yard, bus/taxi/drop-off, parking and safe pedestrian approaches.

### Aviation District
Airport terminal, airside apron, runway/taxiway, hangars, control tower, rescue/fire, cargo, maintenance, perimeter and landside access. Preserve the existing airport-plan coordinates unless a separately reviewed layout change is approved.

### Harbour and Port
Passenger/ferry terminal, fishing quay, working port, cargo sheds, cranes, cold storage, marine service, public promenade and boat access. Separate public and restricted operational zones.

### Research and Innovation
Robotics/SLAM labs, embedded AI annex, workshops, calibration yard, maker spaces, education and demonstration facilities. Keep exhibits physically meaningful and honest about whether they are playable, interactive or informational.

### Industrial and logistics
Warehouses, workshops, small manufacturing, sawmill, materials yards, utilities, waste/recycling and freight access. Buffer noisy/dirty operations from residential uses.

### Natural and recreational areas
Beach, dunes, coastal scrub, palms, native shade trees, parkland, hill lookout, freshwater feature if geographically supported, trails, rural edge and marine environment.

### Contributor Island / future expansion
Use only after the island layout has been reviewed, scale and overlap risks resolved, roads and services connected, and runtime integration accepted.

## 4. AAA visual quality rules

### Geometry
- Silhouette first: proportions and massing must read correctly at gameplay distance.
- Use real construction logic: wall thickness, slabs, parapets, roof drainage, structural columns, stairs, ramps, service zones and realistic openings.
- Bevel edges selectively; avoid razor-sharp CAD edges and over-bevelled toy geometry.
- Avoid floating trim, intersecting surfaces, z-fighting, paper-thin walls and fake windows where an interior is expected.
- Build modular kits for repeated elements, but add controlled variation so repeated blocks do not look cloned.

### Materials
Use physically based materials with plausible roughness, metallic and index-of-refraction response. Separate concrete, plaster, painted metal, oxidized metal, glass, stone, asphalt, tile, timber, rubber, fabric and vegetation materials. Add subtle roughness/normal variation and weathering masks; do not rely on flat colour alone.

### Texture discipline
- Prefer trim sheets, tileable materials, decals and reusable atlases over unique huge textures.
- Keep texel density consistent across assets.
- Use appropriate texture compression and mipmaps for web delivery.
- Do not pack unnecessary 4K/8K textures into every prop.
- Use baked AO only as a subtle supplement, never as dark halos.
- Ensure UVs are clean and avoid obvious stretching.

### Lighting and atmosphere
- Design for the game's actual runtime lighting, not only Blender studio renders.
- Use a consistent sun direction/time-of-day baseline for review renders.
- Add warm/cool balance, atmospheric depth, contact shadows and believable emissive sources.
- Avoid excessive bloom, crushed blacks, neon saturation and wet-looking surfaces everywhere.
- Monsoon/rain variants should be deliberate, not permanent gloss.

### Environmental storytelling
Add specific but restrained details: signage, drain covers, utility conduits, rainwater pipes, electrical meters, AC condensers, rooftop tanks, solar panels, shade canopies, security grilles, awnings, loading equipment, waste bins, benches, bollards, road markings, street lights and maintenance patches. Every detail must make sense for the building and location.

## 5. Technical asset contract

Every production asset must define:
- Stable asset ID and descriptive name.
- District and exact placement anchor/footprint.
- Reference images and source provenance.
- Licence and attribution status.
- Dimensions and bounding box.
- Blender collection hierarchy and object names.
- Origin/pivot and forward axis.
- Materials and texture set.
- Collision strategy (simple primitives/convex hulls; avoid detailed render-mesh collision).
- Interaction anchors and named empties.
- LOD strategy and visibility distance.
- Triangle/mesh/material/draw-call budget appropriate to screen importance.
- GLB export settings and expected file size.
- Three.js loader and placement contract.
- Accessibility/navigation implications.
- QA checklist and screenshots.

### Naming
Use stable prefixes:
- BLD_ building
- VEH_ vehicle
- AIR_ aircraft
- PROP_ prop
- ROAD_ road module
- VEG_ vegetation
- INT_ interior assembly
- COL_ collision proxy
- MARKER_ interaction/landmark anchor
- MAT_ material

Keep root object names stable. Do not rely on mesh index order.

### Export
- Apply transforms; verify dimensions and origin.
- Use Blender Z-up and the agreed GLB exporter conversion; test in Three.js.
- Export only intended collections; exclude cameras, lights and review helpers unless explicitly required.
- Preserve named marker empties when the runtime reads them.
- Confirm normals, tangents, material slots, alpha mode, texture paths and animation clips.
- Reopen the exported GLB in a clean scene and inspect it.
- Run a runtime placement check against actual map coordinates.

## 6. Performance and quality tiers

Assign every asset one of these tiers:

- **Hero:** landmark building, foreground vehicle, close-up interactive asset. Highest detail budget; unique textures only where justified.
- **Primary:** common foreground building/vehicle. Reusable materials, moderate geometry.
- **Background:** distant skyline, hangar row, distant housing. Simplified silhouette, baked detail and low draw-call count.
- **Filler/foliage:** instanced or batched, simple materials, aggressive LOD/culling.

Do not invent a universal triangle budget without measuring target devices. For each asset, propose a budget, then validate in the running scene. Track total visible triangles, draw calls, texture memory, GLB bytes and load time for the whole district.

Use instancing for repeated windows, streetlights, trees, bollards and parked vehicles where appropriate. Use LODs, frustum/distance culling, shared materials and lazy district loading. Keep collision proxies independent from render meshes.

## 7. Prompt-writing contract

Each asset prompt must be standalone and include:
1. Role and purpose.
2. Geographic/contextual placement.
3. Real-world design references to research (not to copy).
4. Dimensions and proportions.
5. Silhouette and component breakdown.
6. Facade/interior/roof details.
7. Material and PBR requirements.
8. Weathering and local environmental effects.
9. Lighting and presentation requirements.
10. Blender hierarchy, pivots and naming.
11. Collision and interaction anchors.
12. LOD and performance constraints.
13. GLB export contract.
14. Negative prompt / failure conditions.
15. Acceptance criteria.

Do not write vague phrases such as "make it ultra realistic" as a substitute for concrete specifications. Each prompt must be usable independently by a human artist or suitable 3D-generation workflow.

## 8. Production sequence

**Gate 0 — scale and map validation:** reconcile dimensions, map coordinates, island proposal and runtime scaling.  
**Gate 1 — hero samples:** one hospital exterior, one airport terminal module, one street corner, one home, one shop, one vehicle.  
**Gate 2 — art-direction approval:** inspect in Blender and in the actual Three.js game at gameplay distance.  
**Gate 3 — modular kits:** build repeatable facade, window, roof, road, sidewalk, vegetation and street-furniture systems.  
**Gate 4 — districts:** replace procedural placeholders district by district without breaking navigation or physics.  
**Gate 5 — interiors and interactions:** only for spaces the player can reach or gameplay requires.  
**Gate 6 — polish and performance:** weather, decals, clutter, lighting, LOD, streaming and profiling.

## 9. Hard rules

- Never claim GTA VI-level technical fidelity has been achieved simply because a render looks detailed.
- Never copy GTA VI assets, maps, brands, characters or distinctive protected designs.
- Never assume a Sketchfab download is copyright-free. Check the exact model's licence and permitted commercial use, modifications and attribution.
- Do not use assets with unclear or incompatible rights in shipped builds.
- Keep a complete asset register with creator, URL, licence, date checked, attribution text and modifications.
- No external asset may enter a release build until its licence is verified.
- Do not replace working runtime systems with untested art.
- Work on feature branches; never push directly to main, force-push or rewrite history.
- Be explicit about what has been designed, modelled, exported, integrated and browser-tested. These are separate completion states.
