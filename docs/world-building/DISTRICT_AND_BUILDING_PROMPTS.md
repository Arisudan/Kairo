# KAIRO District & Building Prompt Catalogue

All prompts below are independent briefs. Preserve measured footprints and access routes. All designs are original KAIRO assets, not replicas of a named game's buildings.

## Shared instruction to prepend to every building prompt

"Create an original, production-ready, real-world-plausible architectural asset for KAIRO, a South Indian coastal open-world game. Work to the supplied metre dimensions and verified placement plan. Prioritize correct massing, believable construction, layered facade depth, realistic PBR materials, climate-appropriate detailing, human-scale access and a coherent relationship with surrounding streets. Deliver an organized Blender scene and game-ready GLB, not merely a beauty render. Do not invent or alter the map footprint, door access, navigation route or runtime coordinates. Use original design language and no unlicensed third-party assets."

## 1. Hospital campus — BLD_Hospital_Main

Design a contemporary regional multi-specialty hospital for a humid South Indian coastal city. The main block should read as a credible 4–6 storey healthcare facility with a clear public entrance, legible emergency department entrance, separate service/loading access, shaded pedestrian drop-off, ambulance loop and public parking. Use a restrained off-white concrete/plaster facade, pale stone or ceramic cladding at ground level, muted teal wayfinding accents, sun-shading fins, recessed windows, deep canopies, rainwater downpipes, rooftop water tanks screened from view, HVAC plant and solar panels where plausible, plus realistic facade joints. Show a believable hierarchy between public, clinical and service zones. The main entrance must be accessible by a gentle ramp and stairs, with clear doors and a covered drop-off. Design an optional visible lobby through glazing, but do not fake an interior if the space is not modelled. Use realistic weathering: monsoon streaks below ledges, dust near service zones, subtle salt-air corrosion on exposed metal. Provide separate collision proxies, accessible entrance marker, emergency entrance marker, loading marker and rooftop marker. Keep current hospital land footprint and road access unchanged. Export exterior hero building, separate wings and modular canopy; create LODs and shared materials.

**Acceptance:** recognizable as a hospital at distance; separate emergency/public/service routes; doors and ramps at human scale; no blocked road or ambulance turning path; roof equipment has screening and maintenance access; GLB reopens cleanly.

## 2. Hospital emergency department — BLD_Hospital_ED

Design a clearly identifiable 24-hour emergency department wing attached to or immediately adjacent to the hospital main block. Include a dedicated ambulance canopy with sufficient clear height, two or more vehicle bays as footprint allows, automatic sliding entrance doors, triage signage, protected pedestrian approach, bollards, wall-mounted emergency lighting, accessible ramp and a separate public walk-in door. Add realistic concrete soffit, weather seals, metal canopy supports, drainage, impact-resistant lower wall finish and restrained red/teal wayfinding. The ambulance apron must allow a vehicle to enter, stop, turn and exit without crossing the main public queue. Model bay markings and door threshold as separate materials. Include MARKER_HospitalEmergency and MARKER_AmbulanceStop plus a simple ED collision shell. Do not model graphic medical scenes or identifiable patients.

## 3. Hospital ambulance bay and service yard — PROP_Hospital_AmbulanceBay

Create a modular ambulance/service yard kit: canopy, bay numbers, wheel stops, bollards, wall protection, service doors, waste holding enclosure, loading dock, oxygen cylinder storage represented safely as generic secured utility storage, and drainage channel. Use durable concrete, galvanized steel, painted safety markings and weathered rubber impact strips. Ensure turning radius and vehicle clearance are respected. Provide separate modular pieces and low-cost collision boxes; no tiny bolts or high-poly clutter at gameplay distance.

## 4. Hospital interiors — individual room prompts

### INT_Hospital_Lobby
Create a calm, functional public lobby with a generous ceiling, reception counter, queue rails, seating clusters, clear wayfinding, accessible circulation, daylight through shaded glazing, durable terrazzo/stone floor, acoustic ceiling, indoor planting and subtle signage. Keep corridors and doorways clear for player navigation. Provide a simplified collision layout and modular furniture.

### INT_Hospital_Waiting
Create a realistic outpatient waiting room with grouped chairs, reception/queue display, drinking-water point, wall-mounted information board, accessible wheelchair spaces, daylight and privacy-aware glazing. Materials should be durable, washable and low-gloss. Avoid a repetitive chair grid; vary seating groups and sightlines.

### INT_Hospital_Consultation
Create a compact consultation room with clinician desk, two visitor chairs, examination couch, hand-wash basin, storage cabinets, privacy curtain and computer workstation. Keep clinical equipment generic and non-branded. Ensure usable circulation around couch and door.

### INT_Hospital_PatientWard
Create a multi-bed ward module with beds, privacy curtains, bedside cabinets, monitor mounts, generic medical gas rail, nurse-call panel and hand-wash point. Keep the room calm, uncluttered and accessible. Use instanced beds only if placement remains varied and believable.

### INT_Hospital_ICU
Create a higher-acuity ICU room module with one or two beds, monitor arms, generic ventilator-like equipment, ceiling service pendants, washable surfaces, controlled lighting and clear staff circulation. No readable patient data, logos or graphic content. Model equipment as modular silhouettes with appropriate LOD.

### INT_Hospital_OperatingTheatre
Create a clean operating theatre environment with surgical light, operating table, stainless storage, scrub zone, sealed floor/wall junctions, ceiling service panels and controlled cool lighting. Use generic, non-graphic equipment. This is environmental art, not a medical simulation.

### INT_Hospital_Pharmacy
Create a public hospital pharmacy with service counter, secure shelving, medicine storage drawers, queue space, small waiting area and clear generic signage. Do not include real medicine branding or legible prescription data.

### INT_Hospital_Lab
Create a diagnostic laboratory with sample reception counter, bench runs, generic analysers, microscopes, refrigerators, task lighting, wash basin and controlled-access door. Keep equipment silhouettes plausible and avoid fake readable data.

### INT_Hospital_Corridor
Create a modular hospital corridor kit with fire doors, room number plates, handrails, wall protection, ceiling lights, service panels, floor transitions and directional signs. Deliver straight, corner, T-junction and lift-lobby modules with consistent dimensions.

## 5. Airport campus — BLD_Airport_Terminal

Design a modern regional coastal airport terminal with a distinctive but restrained KAIRO identity. It must fit the exact existing terminal footprint and airport-plan coordinates; do not move runway, taxiway, apron, stands, tower or security/check-in markers. Use a low-rise, horizontally extended terminal with a shaded landside drop-off, deep roof canopy, high-performance glazing with solar control, robust concrete/steel structure, coastal corrosion-resistant metalwork, clear passenger entrance and legible airside/landside separation. Include roof drainage, service doors, screened plant, rooftop solar where plausible, baggage/service access and realistic facade joints. The apron-facing facade must align with existing aircraft stands and gate marker. Design modular zones: check-in hall, security, departures, gate lounge, baggage reclaim, arrivals and staff/service spaces. Create interior geometry only for areas the player can enter or see through glazing; use staged interior shells and occlusion where practical. Export a stable root with named marker anchors for public entrance, check-in, security, gate, baggage and staff access.

**Acceptance:** exact footprint and stand alignment preserved; player route from south entrance to check-in/security/gate is continuous; apron and runway remain unobstructed; no unverified aircraft operations implied.

## 6. Airport sub-assets — separate prompts

### BLD_Airport_ATCT
Create a regional air traffic control tower with a slender reinforced-concrete shaft, equipment/service levels, glazed 360-degree cab with angled mullions, sun shading, maintenance ladder/stair core, lightning protection, antenna mast and rooftop equipment. Place at the existing tower coordinate. Avoid a generic skyscraper silhouette. Include collision shell and service access.

### BLD_Airport_Hangar
Create a clear-span aircraft maintenance hangar sized to the actual hangar footprint. Include large sliding/folding hangar doors, structural steel portal frames, translucent roof panels, roof drainage, maintenance bays, service doors, safety markings, apron-side access and screened utility equipment. Door opening must fit assigned aircraft class. Create closed and open door variants only if runtime supports them.

### BLD_Airport_Cargo
Create a functional cargo terminal with loading docks, roller shutters, truck staging, covered loading canopy, pallet storage visible through selected openings, security fencing and a landside truck loop. Separate public passenger flows from freight operations.

### BLD_Airport_FireRescue
Create an airport rescue and firefighting station with wide high-clearance vehicle bays, rapid-response doors, watch windows, training tower, equipment yard and airside access. Use appropriate airport emergency visual language without copying a real airport's branding.

### PROP_Airport_GroundService
Create a modular ground-support equipment set: baggage cart train, belt loader, tow tractor, service stairs, GPU cart, cones, chocks, wheel stops, service cabinets and apron markings. Each item gets its own pivot, collision proxy and scale. Keep apron uncluttered and respect aircraft clearance.

## 7. Airport interior prompts

### INT_Airport_CheckIn
Create a regional terminal check-in hall with modular counters, queue stanchions, generic flight-information display, baggage scales, self-service kiosks, seating edges, daylight and visible wayfinding. Do not use real airline logos or legible copyrighted branding.

### INT_Airport_Security
Create a believable passenger screening area with queue lanes, generic x-ray conveyor, walk-through detector, tray return and staff desk. Keep it non-operational and non-instructional; this is environmental art. Preserve a clear path.

### INT_Airport_Departures
Create a gate lounge with seating clusters, window wall overlooking apron, gate podium, charging points, washroom wayfinding and subtle retail kiosk. Use realistic glass reflections and sun shading.

### INT_Airport_Baggage
Create an arrivals baggage hall with a carousel, luggage carts, claim-zone signage, service door and clear passenger circulation loop. Carousel and baggage props should be simple and readable.

### INT_Airport_ControlRoom
Create a compact tower operations room with panoramic glazing, console desks, generic screens, ergonomic chairs, communication equipment and subdued task lighting. No real-world restricted operational data or authentic airport system interfaces.

## 8. Railway precinct — BLD_Railway_Station

Design a regional railway station for a South Indian coastal town. Preserve the existing station footprint and track/platform elevations from runtime data. Use a long shaded platform canopy, durable stone/concrete plinth, tiled or metal roof, rainwater drainage, clear platform numbers, ticket hall, accessible ramps, footbridge or underpass only where approved track geometry supports it, and a human-scale clock feature. The station should feel active and practical rather than monumental. Include ticketing, waiting, toilets, staff rooms, parcel/service access and safe pedestrian routes. Add weathering from dust and monsoon rain, platform tactile edge markings and benches. Export separate station building, canopy modules, signage, furniture and collision proxies.

### INT_Railway_Concourse
Create a station concourse with ticket counters, generic timetable board, queue rails, benches, public information, ticket gates only if gameplay needs them and clear routes to platforms. Keep text replaceable and avoid real railway logos.

### PROP_Railway_Platform
Create platform edge, tactile warning strip, drainage, benches, bins, signposts, canopy supports, lighting and safe stair/ramp transitions. Use repeatable modules and exact platform alignment.

## 9. Police and emergency services

### BLD_Police_Station
Create a medium-sized local police station for a coastal South Indian town: public reception at street level, shaded entrance, secure vehicle yard behind a controlled gate, interview/admin rooms, staff parking, evidence/service access and a modest upper floor. Use civic-scale architecture, durable plaster/concrete, shaded windows, discreet security grilles and clear signage zones. Do not make it look like a militarized fortress. No real police insignia or copied agency branding; use a neutral KAIRO emblem placeholder. Provide public and restricted access markers.

### BLD_Police_HQ
Create a larger regional police headquarters with a civic forecourt, reception, administration wing, operations room, training room, vehicle garage and secure rear service yard. Distinguish it from the neighbourhood station through scale and massing, not exaggerated fortification.

### BLD_Fire_Station
Create a fire station with two or three high-clearance vehicle bays, glazed bay doors, hose-drying tower or training element, crew entrance, equipment store, wash-down apron and a direct road exit. Vehicle bay dimensions must fit the selected fire engine. Provide clear driveway collision and turning path.

### BLD_Ambulance_Station
Create a small ambulance station with covered parking, crew room, dispatch desk, equipment store, wash-down point and direct access to the hospital route. Keep public and emergency vehicle movement separate.

### BLD_Courthouse
Create a modest civic courthouse with shaded public entrance, clear security threshold, public waiting, courtroom wing, administrative offices, service access and landscaped forecourt. Use a dignified civic language without copying a famous courthouse.

### BLD_City_Hall
Create a coastal-town municipal building with public service counters, council chamber, shaded verandah, civic plaza, accessible entrance, civic marker, rooftop service zone and durable local materials. Preserve the established town-hall identity if already present; upgrade its facade rather than replacing its role.

### BLD_Prison_Complex
Create a distant, non-graphic correctional facility as a secure institutional campus with perimeter wall, controlled gatehouse, administration block, service road and neutral watch structures. Do not glamorize violence or include procedural security details. Keep it visually distinct from military facilities.

## 10. Residential architecture — separate assets

### BLD_Coastal_House_Type_A
Design a modest 1–2 storey South Indian coastal family home with shaded front verandah, deep roof overhang, weather-protected entrance, tiled or metal roof, ventilated openings, grillework, rainwater downpipes, small compound wall, gate and planted frontage. Use lime/plaster or painted masonry, local stone/tile, timber accents and practical cross-ventilation. Add salt-air wear and monsoon staining in plausible locations. Keep proportions grounded in real homes; do not make every house a luxury villa.

### BLD_Coastal_House_Type_B
Design a compact urban row house with narrow frontage, 2–3 floors, balcony, shaded windows, small shop/home threshold option, rooftop water tank screened by parapet and external AC units. Make it modular but vary facade rhythm, paint, balcony rails and entrance treatment.

### BLD_Apartment_Block
Design a mid-rise 4–6 storey apartment building with clear structural grid, balconies, sunshades, stair/elevator core, parking/service ground floor where footprint allows, rooftop water tank and utility plant. Show different household curtains, balcony plants and subtle facade variation without unique heavy geometry for every unit.

### BLD_Luxury_Villa
Design a contemporary coastal villa with courtyard, shaded outdoor living, deep roof edges, stone/plaster facade, timber screens, controlled glazing, pool only if site has safe and logical space, boundary wall and landscaped entry. Avoid generic glass-box architecture and ensure tropical heat/rain response.

### BLD_Gated_Community_Gate
Design a modest residential entrance gate with guard kiosk, visitor lane, pedestrian gate, signage panel, barrier arm and planting. Keep it safe and human-scaled, with sightlines for vehicles and pedestrians.

### BLD_School
Design a 2–3 storey local school campus with shaded corridors, classrooms, assembly court, playground edge, library, staff/admin block, accessible ramp, toilets and safe bus drop-off. Use bright but restrained colour accents, durable materials and shaded play areas. Avoid legible student personal data or branded uniforms.

### BLD_College
Design a regional college campus building with classroom wings, lab blocks, shaded courtyard, library, canteen, bicycle parking, auditorium and planted walkways. Create a coherent campus system with repeated modules and distinct entry landmarks.

## 11. Commercial buildings — individual prompts

### BLD_Market_Street_Shops
Create a row of 3–5 independent ground-floor shop bays with upper residential/office floors. Each bay needs a distinct shutter, recessed entrance, signboard zone, awning, display glazing, service meter and upper-floor windows. Use a shared structural rhythm but varied paint, signage and clutter. Provide empty sign surfaces for runtime-generated text; do not bake gibberish lettering into textures.

### BLD_Supermarket
Create a medium neighbourhood supermarket with wide glazed frontage, shaded entrance, trolley bay, delivery door, rooftop plant, parking edge and clear pedestrian access. Show shelves only where visible from outside; interior can be a separate modular shell.

### BLD_Shopping_Mall
Create a regional shopping centre with layered atrium glazing, shaded entrance plaza, multiple shopfront bays, food-court wing, service/loading dock, parking structure and rooftop plant. Avoid an oversized generic global mall; fit KAIRO's town scale.

### BLD_Petrol_Station
Create a coastal highway fuel station with a wide canopy, multiple pump islands, clear vehicle circulation, cashier/convenience kiosk, air/water point, utility cabinet, price-sign placeholder, drainage and safe pedestrian path. Do not include real fuel-company branding.

### BLD_EV_Charging_Hub
Create a small EV charging court with 4–8 charging bays depending on site, weather canopy, charger pedestals, cable management, accessible bay, transformer/service enclosure and clear vehicle circulation. Use generic brandless equipment.

### BLD_Bank
Create a local bank branch with shaded entry, ATM vestibule, secure glazing, customer service hall visible through glass, back-office wing and service access. Avoid real bank logos, security-system specifics or legible account data.

### BLD_Hotel
Create a mid-range coastal hotel with shaded porte-cochere, reception glazing, guest balconies, planted courtyard, restaurant frontage, rooftop plant screened by parapet and service/loading route. Design a believable hospitality identity without copying a real hotel.

### BLD_Restaurant
Create a standalone restaurant with shaded outdoor seating, kitchen/service entrance, display frontage, signboard zone, awning, exhaust stack routed plausibly and weather-resistant materials. Create a separate interior kit if accessible.

### BLD_Cafe
Create a small coastal cafe with corner glazing, deep awning, outdoor tables, bicycle parking, service counter and warm interior lighting. Give it a distinct but restrained facade identity.

### BLD_Cinema
Create a compact multiplex/cinema with a strong entrance canopy, poster display panels with blank replaceable content, ticket foyer, auditorium massing, service access and night lighting. Avoid copyrighted film posters.

### BLD_Auto_Showroom
Create a modern vehicle showroom with a double-height glass display facade, shaded customer entry, service workshop behind, delivery bay and parking. Use neutral vehicles unless specific licensed KAIRO models are assigned.

### BLD_Workshop_Garage
Create a neighbourhood automotive workshop with multiple roller doors, service bays, tool storage, tyre racks, compressor enclosure, covered forecourt and oil-resistant concrete. No brand logos.

## 12. Industrial, logistics and port buildings

### BLD_Warehouse
Create a practical warehouse with steel portal frame, insulated cladding, loading docks, roller shutters, truck apron, roof vents, fire exits, dock bumpers, rainwater goods and a small admin office. Add realistic dirt near loading zones and subtle metal oxidation.

### BLD_Factory
Create a small light-industrial factory with production hall, clerestory daylight, ventilation plant, loading bay, staff entrance, utility yard, pipe/cable trays and coherent structural grid. Avoid smoke stacks unless process and environmental setting justify them.

### BLD_Sawmill
Create a timber-processing workshop with covered log receiving, saw hall, timber drying racks, dust extraction ductwork, forklift route, finished lumber storage and office. Use a clean, readable industrial layout with safety markings.

### BLD_Cold_Storage
Create a harbour-side cold-storage facility with insulated panel walls, loading dock seals, refrigerated plant enclosure, service access, truck staging and drainage. Use robust coastal corrosion-resistant materials.

### BLD_Port_Control
Create a small port operations building with elevated view over quay, dispatch room, shaded windows, radio mast, staff access and secure yard. No real port operator logos.

### BLD_Fishing_Harbour_Shed
Create a weathered fishing-cooperative shed with net-drying racks, ice storage, fish crate staging, wash-down area, shaded work canopy and direct quay access. Keep the environment respectful and non-graphic.

### BLD_Water_Treatment
Create a municipal water-treatment campus with settling tanks, pump house, pipe racks, maintenance walkways, safety rails, generic closed utility containers and perimeter access. Keep equipment non-operational as game art.

### BLD_Electrical_Substation
Create a fenced utility substation with transformer silhouettes, insulators, busbars, control kiosk, warning signs, cable trenches and maintenance access. Represent electrical equipment safely and at a distance; do not create interactive hazardous access.

## 13. Public, recreation and culture

### BLD_Library
Create a civic library with shaded reading terrace, large but sun-controlled windows, quiet reading room, book stacks visible through glazing, community room and bicycle parking.

### BLD_Museum
Create a small coastal heritage museum with a contemporary interpretation of local materials, shaded courtyard, display windows, entry canopy and service space. Keep exhibits original and avoid copying protected artefacts or museum branding.

### BLD_Community_Centre
Create a flexible community hall with covered verandah, multipurpose hall, meeting rooms, kitchen, accessible entry and landscaped forecourt. Use a familiar civic scale.

### BLD_Sports_Club
Create a local sports club with changing rooms, equipment storage, shaded viewing terrace, court access and simple signage. Connect it to a believable outdoor sports area.

### BLD_Beach_Shower_Block
Create a small coastal public amenity building with outdoor showers, accessible toilets, changing cubicles, shaded waiting, durable non-slip finishes, privacy screens and salt-resistant fittings.

## 14. Building negative requirements

Apply to every building:
- No toy-like proportions, flat unbroken cuboids, fake window stickers on hero assets or paper-thin walls.
- No arbitrary US suburban styling where a local coastal design is required.
- No nonsensical roof clutter, floating AC units, impossible cantilevers or unsupported balconies.
- No repeated identical facade modules without controlled variation.
- No illegible baked pseudo-text; use blank sign panels and runtime text where possible.
- No real logos, copyrighted poster art, trademarked signage or copied landmark architecture.
- No unverified dimensions or movement of map anchors.
- No interior promises where only an exterior shell is delivered.
- No high-detail hidden surfaces that waste the browser budget.
