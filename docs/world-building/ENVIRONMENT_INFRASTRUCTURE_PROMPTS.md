# KAIRO Environment, Infrastructure & Interior Prompt Catalogue

These prompts cover the assets that make the world feel inhabited. Each is an independent brief. Reuse modular systems and shared materials; do not create thousands of unique high-cost objects.

## Shared environment instruction

"Create an original, physically plausible KAIRO world asset for a humid South Indian coastal setting. Respect the current map plan, metres, north direction and player/vehicle scale. Prioritize believable silhouette, material response, weathering, construction logic, safe pedestrian/vehicle flow and browser performance. Provide Blender collections, stable names, pivots, collision proxies, LODs and clean GLB export. Do not use unlicensed third-party content or copy recognizable protected designs."

## 1. Road network and street modules

### ROAD_Local_TwoLane
Create a modular two-lane local road section with realistic asphalt aggregate, subtle patching, longitudinal/cross fall, kerbs, stormwater inlets, lane/edge markings, driveway transitions and sidewalk tie-ins. Provide straight, left/right bend, T-junction, four-way junction and termination modules. Match actual road widths from the map plan; do not assume a generic width. Keep markings as decals/geometry with consistent offsets and provide vehicle-safe collision surfaces.

### ROAD_Primary_Avenue
Create a primary urban avenue module with multi-lane carriageway as defined by the approved plan, central divider or painted median, turning pockets, lane arrows, bus-stop inset, streetlights, planted median, pedestrian crossings and drainage. Make junction geometry continuous; avoid visible seams between modules.

### ROAD_Coastal_Promenade
Create a pedestrian-first waterfront promenade with stone paving, tactile edge cues, low sea wall/railing where required, benches, palms, lighting, drainage and occasional access ramps. Materials should show salt-air wear and wet/dry variation without looking permanently soaked.

### ROAD_Highway_Interchange
Create an original regional highway module with realistic merge/diverge lanes, shoulders, barriers, signage supports, drainage, expansion joints and underpass/overpass transitions. Design in modular segments with exact curvature and lane continuity. Do not invent interchanges that exceed map space.

### ROAD_Bridge
Create a coastal road bridge with believable deck slab, piers, abutments, expansion joints, parapets, pedestrian protection, lighting, drainage and underside structure. Provide separate deck and collision surface. Ensure land/shore connection and water clearance match the map.

### ROAD_Tunnel
Create a short road tunnel with portal geometry, retaining walls, drainage, lighting, service alcoves as appropriate, ventilation grilles and realistic surface transitions. Do not fake a tunnel if the map does not contain a route through terrain.

### ROAD_Speed_Bump
Create a modular speed hump with correct approach profile, reflective markings, drainage and pavement transition. It must not be a sharp vertical block that launches vehicles.

### ROAD_Traffic_Circle
Create a compact roundabout with central planted island, mountable apron if required, splitter islands, yield markings, pedestrian crossings, signs and curb geometry. Ensure vehicle swept paths work at selected scale.

## 2. Sidewalk and public-realm assets

### PROP_Sidewalk_Module
Create modular sidewalk paving with kerb, tactile paving at crossings, accessible ramp, drainage covers, utility access covers, furnishing strip and clear walking strip. Include straight, corner, curb-ramp and driveway-crossing modules. No floating slabs or gaps.

### PROP_Streetlight
Create a contemporary coastal streetlight with tapered pole, base plate, access hatch, arm, LED head, cable entry and realistic mounting. Provide warm/neutral emissive option only if runtime lighting supports it; otherwise use restrained emissive material and baked appearance. Separate pole/head for LOD.

### PROP_Traffic_Signal
Create a modular traffic signal assembly with pole, mast arm, signal heads, pedestrian signal, push-button box, control cabinet and cable conduit. Signal lenses must be independently switchable; do not bake active colours into one static texture if gameplay changes signal state.

### PROP_Road_Sign
Create a sign family: regulatory, warning, directional, street-name and destination boards. Use blank replaceable panels or runtime text; avoid baked gibberish and copied real agency logos. Include correct posts, brackets, reflective face and rear structure.

### PROP_Bus_Stop
Create a shaded bus shelter with roof, side panels, seating, route-information panel, accessible boarding space, lighting and drainage. Keep one open side facing sidewalk and preserve bus approach clearance.

### PROP_Bench
Create a robust public bench using powder-coated metal, timber/composite slats, anchor bolts and subtle wear. Keep seat height/depth human-scale and collision simple.

### PROP_Bollard
Create a family of fixed, removable and illuminated bollards with realistic base anchoring and reflective bands. Ensure they do not block accessibility routes.

### PROP_Bin
Create public waste and recycling bins with lids, liners, replaceable labels, anchoring and service clearance. Use separate bin lid and body only if interaction is planned.

### PROP_Utility_Cabinet
Create realistic street electrical/telecom cabinets with doors, hinges, vents, generic warning labels, base plinth and conduit entry. Keep branding generic.

### PROP_Drainage
Create modular stormwater grates, manhole covers, channel drains, catch basins and inspection covers. Ensure surfaces remain flush with pedestrian/vehicle routes.

### PROP_Fence_Gate
Create modular compound walls, railings, gates, posts, hinges and vehicle gates. Include straight/corner/end modules and preserve sightlines.

## 3. Vegetation and landscape

### VEG_Coastal_Palm
Create a believable tropical palm suited to a coastal South Indian climate. Model trunk taper and scars, crownshaft, varied fronds and natural leaf curvature. Avoid identical radial spikes. Provide 3 LODs and an instanced low-cost variant; use alpha cards only where they remain visually stable.

### VEG_Rain_Tree
Create a mature broad-canopy tropical shade tree with branching structure, layered canopy, irregular silhouette and believable trunk/root flare. Provide high/medium/low LODs and seasonal/material variation.

### VEG_Mangrove
Create a mangrove cluster for appropriate brackish shoreline zones with exposed root structure, dense small leaves and wet sediment base. Place only where coastline/ecology supports it.

### VEG_Pine_Forest
Create a pine/conifer species pack for the upland/temperate forest zone only if approved world geography justifies it. Provide several silhouettes and age variations; do not mix alpine pines randomly into tropical coastal streets.

### VEG_Shrub_Grass
Create instanced ground-cover families: coastal grass, ornamental shrubs, hedges, low groundcover and dune vegetation. Use controlled clumps, varied height and wind-ready pivots only if runtime has wind animation.

### VEG_Tree_Pack
Create a cohesive pack of 8–12 original tree silhouettes for KAIRO climate zones: palms, broadleaf shade trees, flowering street trees, mangrove/shoreline plants and upland species where appropriate. Include scale/colour variation and shared atlas materials.

### ENV_Beach_Dune
Create a coastal dune section with layered sand forms, sparse dune grass, driftwood, beach access path, erosion edge and transition to scrub. Keep walkable surfaces and collision stable.

### ENV_Rocky_Shore
Create an irregular rock shelf with believable strata, tide pools, wet/dry material variation and foam edge only if supported by the water system. Avoid repeating obvious rock clones.

### ENV_Mountain_Slope
Create a terrain tile with natural height variation, erosion channels, rock outcrops, vegetation bands and a clean seam to adjacent tiles. Keep terrain mesh and collision mesh separately optimized.

### ENV_Park
Create a public park kit with paths, lawns, shade trees, seating, small play area, exercise station, bins, lighting and accessible connections. Avoid placing props in the clear path.

### ENV_Lake_Edge
Create a freshwater edge with gentle bank slope, reeds, rocks, path, safety edge and natural vegetation transition. Use only where approved map plan includes freshwater.

## 4. Port, harbour and waterfront infrastructure

### PROP_Pier_Module
Create modular timber/concrete pier sections with deck boards, pile supports, fenders, bollards, cleats, ladders, safety rails and service conduits. Match water level and vessel clearance; avoid piles floating above or buried through seabed.

### BLD_Ferry_Terminal
Create a small passenger ferry terminal with ticket hall, covered waiting, boarding ramp/gangway, accessible route, pier interface, service kiosk, toilets and maritime wayfinding. Keep passenger and working-port traffic separated.

### PROP_Container_Crane
Create a simplified but mechanically plausible container-handling crane with portal legs, trolley beam, spreader and service stairs. For distant port views, use a low-cost static model; do not simulate moving machinery unless gameplay requires it.

### PROP_Shipping_Container
Create generic 20 ft and 40 ft freight containers with corrugated panels, corner castings, locking bars, weathering, blank labels and varied paint. No shipping company logos or legible container IDs. Provide instanced LODs.

### PROP_Fishing_Boat
Create an original small coastal fishing boat with hull, deck, canopy, engine, net storage, ropes, fenders, navigation lights and weathered paint. Include waterline and mooring points; no weaponry.

### PROP_Mooring
Create bollards, cleats, fenders, ladders, safety rings and dock-edge modules. Keep these props scaled to vessels and pier geometry.

## 5. Airport and transport infrastructure

### PROP_Runway_Marking
Create runway threshold, centreline, edge lines, touchdown-zone markings, taxiway centreline, hold-short lines and apron stand markings as separate, correctly scaled decal/geometry sets. Use the airport plan and recognized public aviation marking references; do not invent dimensions or shift runway geometry.

### PROP_Airfield_Light
Create runway/taxiway edge and approach light fixtures with low-profile housings, coloured lenses and emissive variants. Use instancing and avoid one draw call per lamp where possible.

### PROP_Airport_Fence
Create perimeter fencing with posts, mesh panels, gates, service access and warning signs. Keep it as a visual boundary and match approved collision/navigation constraints.

### PROP_Rail_Track
Create rail track sections with rails, sleepers, ballast, fasteners, drainage and transition joints. Use a consistent gauge from existing transport system. Track geometry and collision must align with train path.

### PROP_Rail_Platform_Canopy
Create modular platform canopy bays with columns, roof trusses, gutters, lighting, signage brackets and platform-edge clearance. Export repeatable sections.

### PROP_Toll_Plaza
Create a regional toll plaza with lanes, booths, overhead canopy, lane signals, barriers, signage and service building. Use generic payment equipment and ensure vehicle lanes remain continuous.

## 6. Interior prompts for non-residential places

### INT_Retail_Shop
Create a small local shop interior with counter, shelving, refrigerator, storage, ceiling fans/AC, tiled floor, lighting and a visible entrance-to-counter path. Use generic products and blank labels; no real brands.

### INT_Restaurant
Create a coastal restaurant interior with dining tables, chairs, service counter, kitchen pass, menu board with replaceable blank content, ceiling fans, warm lighting and washable surfaces. Separate customer and staff circulation.

### INT_Cafe
Create a compact cafe interior with counter, generic coffee machine, display case, seating, menu panel, pendant lights and window bench. Keep all equipment non-branded.

### INT_Hotel_Lobby
Create a mid-range coastal hotel lobby with reception desk, lounge seating, luggage area, planted courtyard view, durable stone/timber materials and controlled daylight. Keep service access separate.

### INT_Bank_Hall
Create a local bank customer hall with service desks, queue, seating, ATM vestibule and privacy-aware layout. No real account data or logos.

### INT_Police_Reception
Create a public-facing police station reception with desk, waiting seats, noticeboard, secure internal door and generic signage. Keep it calm and non-threatening.

### INT_Office
Create a modular contemporary office interior with workstations, meeting room, storage, cable management, daylight control and acoustic ceiling. Build reusable modules rather than unique furniture for every desk.

### INT_Workshop
Create a small engineering/vehicle workshop interior with benches, tool cabinets, parts shelving, work lights, floor markings and utility connections. Use generic tools; no hazardous interactive simulation implied.

### INT_Warehouse
Create a warehouse interior with racking, pallet stacks, loading aisle, dock doors, safety markings and roof structure. Use instancing and ensure forklift paths and egress stay clear.

## 7. Small props and environmental storytelling

Create each as a separate prompt/asset or tightly related modular family:
- PROP_AC_OutdoorUnit: condenser, wall brackets, drain pipe and service clearance.
- PROP_Rooftop_WaterTank: tank, support frame, pipework and overflow.
- PROP_Solar_Panel: panel modules, rails, inverter and cable conduit.
- PROP_Satellite_Dish: dish, mast and cable route.
- PROP_Rain_Gutter: gutter, downpipe, brackets and drain outlet.
- PROP_Electrical_Meter: meter box and conduit, generic markings.
- PROP_Planter: concrete/stone/terracotta planter with plausible drainage.
- PROP_Awning: fabric/metal canopy with frame, seams and rain runoff.
- PROP_Signboard: blank replaceable sign face, brackets and lighting.
- PROP_Power_Pole: pole, crossarms, insulators and safe wire routing as a distant visual asset.
- PROP_Street_Cable: grouped cable runs with sag and support points; avoid dense spaghetti.
- PROP_Roadwork: cones, barriers, temporary signs and patch asphalt.
- PROP_Construction_Site: scaffolding, hoarding, materials and safe access.
- PROP_Bicycle_Rack: anchored metal rack with realistic spacing.
- PROP_Playground: modular play equipment with safe surfacing and clear space.
- PROP_Park_Exercise: simple outdoor fitness equipment.
- PROP_Beach_Shower: shower head, privacy screen, drainage and footwash.
- PROP_Public_Toilet: accessible cubicle/amenity module with signage and ventilation.

## 8. Environment negative requirements

- No repeated identical tree silhouettes in a visible cluster.
- No grass cards that shimmer excessively or float above terrain.
- No palms in every biome; use climate-appropriate species.
- No road markings that conflict with actual lane geometry.
- No props blocking accessible routes, emergency access, taxiways, runway clearances or rail clearances.
- No floating pier piles, submerged benches, broken shoreline seams or mismatched water levels.
- No unreadable pseudo-text baked into signage.
- No high-poly bolts, leaves or hidden details with no gameplay value.
- No collisions copied directly from complex render meshes.
