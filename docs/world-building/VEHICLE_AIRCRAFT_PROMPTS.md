# KAIRO Vehicle & Aircraft Prompt Catalogue

Vehicle models must be believable mechanical products, not decorative toy shapes. Each prompt below is a separate brief. Use original fictional makes/models and generic badges unless a specific third-party asset has a verified compatible licence.

## Shared vehicle instruction

"Create an original, production-ready vehicle for KAIRO, a browser-based open-world coastal township game. Use real-world engineering proportions and plausible mechanical construction. Deliver an exterior hero model, an interior where specified, separate collision proxies, correct pivots and a clean GLB. Keep visual geometry, collision geometry and gameplay rigging separate. Do not copy a specific branded vehicle's distinctive design or badges. If a supplied reference is used, verify the licence and use it only within the rights granted."

## Required vehicle data sheet

For each vehicle record asset ID, fictional make/model, class and role; overall length/width/height, wheelbase, track width and ground clearance; front direction and local axis; wheel radius/width, wheel pivot coordinates and steering pivot; door, seat, camera and player entry/exit anchors; suspension/collision proxy strategy; static / AI traffic / player-drivable / service-only classification; LODs, materials, texture resolution, triangle and draw-call budget; GLB size and animation clips; licence/provenance if sourced externally.

## 1. Civilian road vehicles

### VEH_Compact_Hatchback
Create an original compact five-door hatchback suited to everyday coastal-town traffic. Use a practical 4.0–4.2 m length, 1.7–1.8 m width and 1.45–1.6 m height as a starting envelope. Include realistic roofline, glasshouse, wheel arches, bumpers, grille, headlights, taillights, mirrors, door seams, handles, wipers, number-plate recess, tyres and subtle trim. Interior: dashboard, steering wheel, seats, headrests, pedals and door cards visible through glass. Materials: painted metal with clearcoat, rubber, glass, textured plastic and fabric. Include front/rear wheel pivots and a driver-seat anchor. Provide parked and drivable rig variants.

### VEH_Sedan
Create a believable mid-size family sedan with balanced proportions, four doors, practical trunk volume, realistic wheelbase, hood-to-cabin relationship, glazing, lamp housings, panel gaps, mirrors and lower bumper details. Interior must include dashboard, instrument binnacle, centre console, steering, seats, belts and rear bench. Create a clean taxi variant using material/roof-sign variants, not duplicated geometry.

### VEH_SUV
Create a modern family SUV with upright seating, practical ground clearance, roof rails, robust bumpers, realistic wheel arches, rear hatch, glass, underbody and cabin. Keep proportions plausible and avoid oversized off-road accessories unless assigned to a specific trim.

### VEH_Offroad_4x4
Create an original rugged utility 4x4 suitable for rural roads and forest tracks. Include ladder-frame visual structure, high-clearance suspension, realistic tyres, underbody protection, recovery points, roof-rack option, spare wheel and durable interior. Keep wheel travel and steering pivots compatible with the game vehicle rig.

### VEH_Pickup
Create a double-cab utility pickup with realistic bed, tailgate, wheel arches, chassis, suspension, cargo tie-downs, rear bumper and cabin. Make cargo bed a separate material/geometry group so the game can show empty or loaded variants.

### VEH_Sports_Coupe
Create an original high-performance two-door coupe with low centre of gravity, wide stance, aerodynamic underbody, brake discs/calipers visible through wheels, performance tyres, sculpted body panels, functional-looking cooling intakes and detailed cockpit. Do not copy Porsche/Ferrari/Lamborghini styling or logos. Use original proportions and design language.

### VEH_Supercar
Create an original exotic performance car with a distinctive KAIRO silhouette, mid-engine proportions, active-looking aerodynamic surfaces, low nose, wide rear track, premium cabin and high-quality paint/glass/rubber materials. Avoid recognizable trade dress from existing manufacturers. Separate aero parts and wheels for LOD.

### VEH_Electric_Car
Create an original modern EV with a clean front fascia, aerodynamic wheels, charge-port door, underfloor battery-pack silhouette, quiet premium cabin and restrained lighting signature. No real EV brand badges.

## 2. Public and commercial transport

### VEH_City_Bus
Create a low-floor urban bus suited to a coastal South Indian town, approximately 10–12 m long. Include passenger doors, large side windows, destination display panel with blank/runtime text, mirrors, wipers, roof HVAC, wheel arches, accessible entry cues, interior aisle, handrails, seats and driver cockpit. Provide separate front/rear wheel pivots, door animation pivots and a static/traffic rig. Avoid real transport authority logos.

### VEH_School_Bus
Create an original school transport minibus or bus appropriate to the scale of the town. Include high-visibility paint, safe passenger doors, mirrors, blank stop-sign panel, emergency exits, interior seats, handrails and roof ventilation. Adapt to local road context. No student names or school branding.

### VEH_Coach
Create a long-distance coach with luggage bays, passenger windows, mirrors, roof HVAC, destination panel, detailed front/rear lighting, realistic tyres and an interior with seats and aisle. Keep wheelbase and turning radius credible.

### VEH_Delivery_Van
Create a compact commercial delivery van with cargo volume, sliding side door, rear doors, cabin, mirrors, lights, bumper and realistic tyres. Add separate cargo interior shell and door pivots if interactive.

### VEH_Box_Truck
Create a medium rigid box truck with cab, chassis, rear cargo box, loading doors, liftgate option, mirrors, lights, mudguards and appropriate axle layout. Include separate cargo and cab roots.

### VEH_Tow_Truck
Create a recovery/tow truck with chassis, cab, rear lifting boom/wheel-lift assembly, toolboxes, warning lights and realistic hydraulic-cylinder shapes. Moving parts require correct pivots and limited animation; no simulated hydraulic functionality is implied unless implemented.

### VEH_Forklift
Create a compact industrial forklift with mast, forks, carriage, overhead guard, seat, steering axle, solid tyres and safety beacon. Keep fork lift travel as a separate rig only if game interaction is planned.

## 3. Emergency and public safety vehicles

### VEH_Police_Sedan
Create an original police patrol sedan with a restrained fictional KAIRO livery, roof lightbar, grille lights, radio antenna, reinforced-looking bumper, mirrors and detailed cabin. No real police agency badges. Make lightbar emissive elements separate so they can be switched by the game. Provide parked, traffic and drivable rigs.

### VEH_Police_SUV
Create an original police utility SUV with practical cargo volume, lightbar, grille lights, fictional livery, roof antenna and cabin. Match wheel pivots and collision dimensions to the SUV class.

### VEH_Ambulance
Create a realistic emergency ambulance van with high roof, rear patient compartment, side/rear access, stretcher rails, cabinets, warning lights and high-visibility fictional markings. Keep interior equipment generic, no graphic medical content. Provide rear door pivots only if interaction is supported.

### VEH_Fire_Engine
Create a medium fire engine with cab, crew seating, pump panel, hose storage, ladders, shutters, water tank body, warning lights and realistic axle layout. Fit the actual fire-station bay and turning path. Use generic fictional emergency markings.

### VEH_Airport_FollowMe
Create a compact airport follow-me vehicle with roof beacon, high-visibility chevrons, antenna and rugged tyres. Keep branding generic.

### VEH_Airport_Tug
Create a low-profile aircraft tow tractor with heavy chassis, ballast, operator cab, tyres and coupling assembly. Include correct scale relative to assigned aircraft nose gear.

### VEH_Airport_BeltLoader
Create a baggage belt loader with conveyor frame, belt, wheels, support legs and operator station. Keep geometry simple enough for apron background use.

## 4. Motorcycles and two-wheelers

### VEH_Street_Motorcycle
Create an original 150–250 cc commuter motorcycle with tubular frame, fuel tank, seat, engine casing, exhaust, chain, sprockets, front fork, rear suspension, wheels, tyres, headlamp, indicators, mirrors and instrument cluster. Use plausible proportions and separate wheel pivots. Provide rider-seat anchor and handlebar steering pivot.

### VEH_Sport_Motorcycle
Create an original sport motorcycle with fairings, windscreen, clip-on bars, front/rear disc brakes, chain drive, rear swingarm, suspension, exhaust and compact instrument panel. No copied manufacturer bodywork or logos.

### VEH_Cruiser_Motorcycle
Create an original cruiser with low seat, long wheelbase, exposed engine, wide bars, foot controls, fenders, exhaust and relaxed riding geometry. Avoid copying Harley-Davidson styling or badges.

### VEH_Police_Motorcycle
Create a practical patrol motorcycle with panniers, windscreen, light modules, radio antenna and fictional police markings. Maintain a believable riding posture and steering geometry.

### VEH_Dirt_Bike
Create an off-road motorcycle with long-travel suspension, knobby tyres, high fenders, narrow seat, engine protection and exposed frame. Keep it suitable for forest/rally routes.

### VEH_Bicycle
Create a realistic city bicycle with frame tubes, fork, wheels, spokes, chain, pedals, crank, saddle, handlebar, brakes, reflectors and kickstand. Wheel pivots and crank should be correctly located. Provide a low-cost NPC version and a closer player-interaction version.

### VEH_Scooter
Create a compact urban scooter with step-through frame, floorboard, front apron, seat, under-seat storage silhouette, mirrors, lights and small wheels. Keep centre stand and wheel pivots separate.

## 5. Aircraft and helicopters

### AIR_Regional_Passenger_Aircraft
Create an original twin-engine regional passenger aircraft suitable for a small coastal airport. Model fuselage, nose, cockpit glazing, passenger windows, doors, wings, flaps, ailerons, engines, landing gear, tailplane and navigation lights. Use original fictional airline livery and blank logo zones. Maintain plausible proportions and gear geometry. Separate moving control surfaces only if animation is required. Ensure it fits the existing airport stand envelope and jet-bridge alignment.

### AIR_Single_Aisle_Airliner
Create an original narrow-body passenger aircraft for static airport showcase or future taxi/flight simulation. Include full exterior and simplified cabin only if visible. Make landing gear, wheels, engine fans, control surfaces and doors separate components. No real airline branding.

### AIR_Cargo_Aircraft
Create a cargo aircraft with a large freight door, reinforced floor visual, cargo bay, landing gear, wing/engine assembly and generic fictional livery. Ensure cargo-door opening has correct clearance if animated.

### AIR_Light_Utility_Aircraft
Create a small single/twin-engine utility aircraft for island/airstrip use. Include cockpit glazing, wing struts if applicable, landing gear, propeller, control surfaces and passenger/cargo cabin. Keep scale consistent with island runway and hangar dimensions.

### AIR_Helicopter_Utility
Create an original utility helicopter with fuselage, cockpit glazing, cabin doors, skids or wheeled gear, main rotor mast/blades, tail boom, tail rotor, antennas, lights and interior seats. Rotor blades must have correct pivots and a simplified spinning representation for gameplay. No weapon systems.

### AIR_Helicopter_Rescue
Create a civilian rescue helicopter with high-visibility rescue livery, cabin access, stretcher-space silhouette, landing gear, generic winch mount as a non-functional visual component, searchlight and rotor rig. No operational rescue claims unless gameplay supports them.

### AIR_Fighter_Jet_Static
Create an original fictional fast-jet silhouette for static museum/airbase display only. Use an original wing planform and cockpit arrangement; do not reproduce a specific real military aircraft's distinctive design. No weapons, ordnance or operational combat detail. Use display stands/barriers and a static classification.

## 6. Vehicle interior prompt

For every player-drivable road vehicle, create a separate interior asset: believable dashboard and instrument binnacle, steering wheel, pedals, gear selector, seats, headrests, seat belts, door cards, mirrors, windshield wipers and glass thickness. Keep screens blank or generic. Prioritize the visible driver-camera view; hidden under-seat and engine internals may be simplified. Create an interior shell that does not duplicate exterior body surfaces. Use correct driver-seat and camera anchors.

## 7. Vehicle rigging and collision requirements

- Root at ground projection of vehicle centre; document local forward axis.
- Wheel pivots exactly at axle centres; wheel rotation axis correct.
- Steering pivot for front wheels; do not rotate wheel mesh around its own centre incorrectly.
- Suspension visual travel must not alter collision unexpectedly.
- Use simple chassis collider plus wheel/ground interaction as defined by existing Rapier vehicle system.
- Separate glass, rubber, painted body, lights, chrome and interior materials.
- Emissive lights must be independently switchable.
- Use LOD0 for close player vehicle, LOD1 for traffic and LOD2 for distant parked vehicles.
- Verify GLB orientation, scale and wheel names match runtime controller.
- Do not invent drivable behaviour just because a model has wheels; record interaction class honestly.

## 8. Vehicle negative prompt

No toy-like proportions, floating wheels, wheels embedded in fenders, misaligned axles, impossible suspension, paper-thin glass, melted body panels, excessive chrome, fake vents, nonsensical steering-wheel position, random brand logos, readable fake text, copied trademarked designs, weaponized vehicles, high-poly hidden engine detail with no gameplay value, or collision meshes copied from the render mesh.
