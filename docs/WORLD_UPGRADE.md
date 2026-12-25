# KAIRO World Upgrade: master prompt

You are the lead game engineer and technical artist for this repository (Astro, TypeScript, Three.js `WebGLRenderer`, Rapier, Blender-authored GLBs). Turn KAIRO from a small diorama into a real-scale coastal township that plays as a third-person open-world game in the browser.

**How to use this issue.** It is the full specification, split into phases. A comment names the phase to do. Do only that phase, then stop. If a comment names no phase, do the lowest-numbered phase that is not yet merged.

---

## 1. What the finished game must be

1. The player walks, drives, rides and flies through one connected world, in third person, with the feel of an open-world city game.
2. KAIRO Central is a complete township: homes, hospital, temple, school, market, stations, port, airport, farms, industry, beach.
3. Contributor Island is a separate island far out at sea. **No bridge, causeway or footbridge connects it.** People reach it by metro, local train, aeroplane or ship.
4. The player can board every kind of vehicle, as driver or passenger, and travel with it.
5. Roads carry cars, buses, auto-rickshaws, motorbikes, scooters, cycles and bullock carts.
6. The town has everything a real town needs (section 16), with trees, proper roads and dividers. **There are no drones anywhere in the game.**
7. Streets feel alive through a layered crowd system, not through individual "thinking" brains.
8. People, doors, vehicles and buildings are at correct real-world scale.
9. Characters look and move like grounded humans, within browser limits.
10. A third island, Mathikettan Solai, is a wild forest with its own story, reached only by ship, boat or swimming (section 19).

Genre inspiration only. Do not copy maps, characters, missions, names, UI, logos, sounds or assets from any commercial game, and do not use real vehicle or company brands.

---

## 2. Facts about the current code (measured at commit `775f6c9`)

Re-check any fact you rely on, since the code may have moved on.

### 2.1 Why humans feel too big

`ART_DIRECTION.md` says 1 unit = 1 metre, but the city was modelled at about one third of that scale and the people at about three quarters.

| Object | Size now | Real size | Factor needed |
|---|---|---|---|
| Player male / female height | 1.31 / 1.25 | 1.78 / 1.65 | x1.36 / x1.32 |
| Doors `CS_Door`, `BW_Door` | 0.72 / 0.66 | 2.1 | about x3 |
| Lobby storey `HQ_LobbyCore` | 1.02 | 3.0 to 3.3 | about x3 |
| Street-light pole `SL_Pole` | 1.35 | 4 to 6 | x3 or more |
| Traffic car length (`TrafficManager.ts`) | 1.24 to 1.55 | 3.7 to 4.7 | x3 |
| Two-lane road width | 1.9 | 5.7 to 7 | x3 |

A person is currently almost twice as tall as the doors and as tall as a street light. This is a data problem. Do not try to hide it by moving the camera.

### 2.2 What exists and must be extended, not rewritten

| Area | Files | State |
|---|---|---|
| Engine loop | `src/game/core/GameEngine.ts` | 1,564 lines; owns UI, input and loop. New systems go in their own modules |
| Islands | `islands/IslandRegistry.ts`, `islands/ContributorIsland.ts` | Island is box meshes joined to Central by a 6 m footbridge |
| Transport | `transport/TransportManager.ts` | Three terminals. Pressing E only shows a toast; nothing moves |
| Traffic | `vehicles/TrafficManager.ts`, `RoadNetwork.ts` | 3 cars made of boxes, 2 hard-coded loops |
| Driving | `vehicles/VehicleController.ts` | F enters and exits; arcade kinematics |
| Drones (to be removed) | `hoverDrones` in `GameEngine.ts`, both city GLBs, pins, NPC, economy, save, tests | See section 6.1 |
| NPCs | `npcs/*` | 8 named residents with schedules, A*, social pairing, dialogue |
| Navigation | `navigation/NavigationManager.ts` | One 0.4 m grid; the A* open list is a linear scan |
| Characters | `characters/*`, `blender/characters/*` | MPFB2 + Rigify, 38 player clips, 13 NPC clips, 10 facial morphs, basic foot IK, hair spring |
| Economy, missions, save | `economy/*`, `missions/*`, `save/SaveManager.ts` | Working, save version 3 |

### 2.3 Traps in the current code

- **Hard-coded places.** Coordinates are baked into navigation bounds and `WATER_CHANNEL`, the camera pan clamp, `CITY_ROAD_LANES`, `TRANSPORT_TERMINALS`, `NPC_REGISTRY`, `TOWN_PLOTS`, `CONTRIBUTOR_PLOTS`, economy buildings, `districts`, the shadow frustum, and the crossing test `Math.abs(npcPos.z - 3.1)` in `NPCBehaviourManager.ts`.
- **Short ground collider.** `PhysicsWorld.ts` builds one slab that ends at x = 30, but Contributor Island runs to x = 37.2.
- **Dead setting.** `SaveData.quality` is saved but nothing in the renderer reads it.
- **Heavy rigs.** Every character has 182 joints, 13 to 18 meshes and about 25,000 triangles. Each player GLB is 11 MB and each resident 7 MB, uncompressed.
- **Bridge dependencies.** The bridge also lives in `mapModel.ts` (`crossesBridge`), `WorldMap.ts`, `map.css`, `src/data/world.ts`, `README.md`, `tests/world-map.test.mjs` and `scripts/qa_smoke.mjs`.
- **Save rules in tests.** The smoke test asserts `saveVersion === 3`, and the save sanitizer rejects positions beyond 200 m.
- **Download limit.** The smoke test fails if the critical download is over 18 MB or the cold p75 start is over 8 s. Keep both limits.

---

## 3. Working rules

1. Before coding, read `CLAUDE.md` if present, `KAIRO_WORLD_DESIGN.md`, `CONTRIBUTING.md` and every file the phase touches. Where this issue and an older document disagree, this issue wins; update the older document in the same change.
2. One phase is one branch and one reviewable change. If a phase is too large, finish a complete slice that works, list what is left, and stop.
3. The game must be playable at the end of every phase. Never leave Contributor Island unreachable.
4. Content is data. New places, buildings, vehicles, routes and NPC types go in typed registries, not in the game loop. All distances are in metres.
5. Do not add a runtime dependency unless the phase names it.
6. Every save change bumps the version, adds a migration and adds a test. Existing players keep their coins, inventory, buildings and missions.
7. Update a test only when this specification changes the behaviour it checks. Replace the old assertion with an equally strong one. Never delete, skip or loosen a test to make it pass.
8. New art must be original and made in this repo, or CC0. Record it in `ASSET_SOURCES_AND_LICENSES.md`.
9. No final asset may be a plain box or coloured primitive. If something must be temporary, name it `PLACEHOLDER_*` and list it in the summary.
10. Every feature must work with keyboard and mouse **and** with the touch controls at 390 x 844.
11. Do not edit `.github/workflows/`. If a workflow change is needed, describe it in the summary.
12. Report honestly. CI has no real GPU, so never claim 60 FPS from it. Report draw calls, triangles and download size, and list what the owner should check on a real device.

**Before finishing any phase, run:** `npm test`, `npm run typecheck`, `npm run build`, `npm run test:smoke`. All must pass. Take before and after screenshots from the same camera position.

**Finish with a comment containing:** what now works, how to try it (exact keys and place), test results, measured numbers, placeholders left, known problems.

---

## 4. World plan

Axes stay as they are: +X is east, +Z is south, ground at y = 0.16.

| Area | Centre (x, z) | Size | Contents |
|---|---|---|---|
| KAIRO Central | (0, 0) | 900 x 640 m | The township |
| Open sea | x 450 to 1000 | 550 m wide | Shipping lane; metro and rail tunnels below |
| Mathikettan Solai | (0, 1000) | 640 x 520 m | Forest island, open sea on all sides (section 19) |
| Contributor Island | (1260, 0) | 520 x 360 m | Contributor homes, plaza, station, ferry pier, airstrip |

Island outlines are irregular coastlines, not rectangles. Terrain has gentle height changes: a hill of about 25 m with a viewpoint and temple, dunes, and a river or canal through Central.

### Districts on KAIRO Central

| District | Where | Must contain |
|---|---|---|
| Innovation Quarter | Centre (existing models, scaled) | Engineering HQ, workshops, transport depot |
| Civic Centre | North of centre | Town hall, hospital, school, library, police, fire, post office |
| Market Street | South-west of centre | Shops, open market, cafes, bank, cinema, bus stand |
| Residential | West | Houses, row houses, apartments, playground, small shrine |
| Temple Hill | North-west | Main temple with tank, steps and flower stalls; viewpoint |
| Fishing Harbour | South-east | Ferry terminal, fishing boats, jetty, fish market, net sheds |
| Cargo Port | Far south-east | Container yard, cranes, warehouses, cargo ship berth, customs office, truck road, rail siding |
| Sports and Parks | East of centre | Stadium, sports complex, swimming pool, playgrounds, central park with lake |
| Utilities | North-east edge | Water treatment, sewage plant, substation, waste and recycling yard |
| Beach | South | Section 10 |
| Industrial Yard | North-east | Sawmill, factory, warehouse, power substation, freight siding |
| Farm Belt | Far west | Fields, barn, farmhouse, bullock-cart tracks |
| Airport | North shore | 500 m runway, terminal, tower, hangar |
| Rail and metro | Through the centre | Central Station, metro stations, local-train loop |

Add new files `src/data/worldPlan.ts` (districts, coastline, zones) and `src/game/world/WorldStreamer.ts` (128 m chunks; load within 260 m, unload beyond 340 m; distant chunks use merged low-detail silhouettes). Registries hold positions; nothing else hard-codes them.

---

## 5. Phases

| Phase | Delivers |
|---|---|
| 0 | Safety net and complete removal of drones |
| 1 | Correct scale for people, city, vehicles and camera |
| 2 | Real-size islands, streaming, bridge removed, working ferry |
| 3 | Road network with dividers, and all road vehicles |
| 4A | Buildings: homes, health, safety, schools, civic, faith |
| 4B | Buildings: markets, work, transport, utilities, harbour, port |
| 4C | Playgrounds, stadium, sports, parks and leisure buildings |
| 5 | Metro, local train, aeroplane, ships |
| 6 | Trees, street furniture, utilities and animals |
| 7 | Living streets: crowd and traffic AI |
| 8 | Beach and places to vibe |
| 9A | Character optimisation and motion |
| 9B | Character body, topology and skin (needs Blender + MPFB2) |
| 10 | Daily life, activities, performance and final polish |
| 11A | Add-on: Mathikettan Solai island and forest |
| 11B | Add-on: ship, boat and swimming crossings |
| 11C | Add-on: story, voyage scene, audio and animation |

---

## 6. Phase 0: safety net and drone removal

- Create `CLAUDE.md`, under 80 lines: commands, the working rules in section 3, axes and units, folder map, and "one phase at a time".
- Add `src/game/world/scale.ts` with the target sizes from section 7, and a test that measures GLB bounds and compares them with it. Mark the known failures as expected until Phase 1.
- Record the baseline in `docs/PERF_BASELINE.md`: draw calls, triangles, textures, bytes before first play, for Town View and Adventure Mode.

### 6.1 Remove all drones

Drones are no longer part of KAIRO. Remove them, do not hide them behind a flag.

| Where | Action |
|---|---|
| `engineering.glb`, `robotics.glb` | Strip quadrotors, netted test cage and helipad nodes with a script using `@gltf-transform/core` (dev dependency). Remove the same items from `blender/scripts/build_*.py` |
| `GameEngine.ts`, navigation, physics, batcher | Remove `hoverDrones` and the drone, cage and pad name prefixes. Rename the "Robotics & UAV" district to "Robotics Yard" |
| `TransportManager.ts` | Remove `term_helipad`; the airport arrives in Phase 5 |
| `world.ts`, `kairoRegistry.ts` | Remove the `drone15` pin and exhibit, the drone wording in other pins, and the Aviation District entry (re-added as Airport in Phase 5) |
| `NPCRegistry.ts`, `NPCDialogue.ts` | Keep all 8 residents. Meera becomes a transport planner. Rewrite every drone line |
| Economy and save | Turn `bld_uav_hangar` into `bld_depot` (Transport Depot). Keep its level, recipe and ready items through a save migration |
| Tests and `qa_smoke.mjs` | Point checks that used `drone15` or the UAV hangar at another pin or the depot, with equally strong assertions |
| `README.md`, design docs, map | Remove drone and UAV content |

**Done when:** all checks pass; a search of `src/`, `scripts/` and `public/` for `drone|uav|quadrotor|helipad` finds only the save migration; no drone is visible; an old save keeps its hangar progress as depot progress; all other gameplay is unchanged.

---

## 7. Phase 1: correct scale

Make 1 unit = 1 metre true everywhere.

| Item | Target |
|---|---|
| Player male / female | 1.78 m / 1.65 m |
| Residents | 1.55 to 1.85 m, varied |
| Door / ordinary storey / shop storey | 2.1 m / 3.0 m / 3.6 m |
| Kerb / stair riser / railing | 0.15 m / 0.17 m / 1.05 m |
| Street light / two-storey house / mature tree | 6 m / 7 to 8 m / 6 to 12 m |
| Lane width / pavement width | 3.0 to 3.5 m / 2 to 3 m |

Steps:

1. Scale both existing city models by 3 at load and offset them so the walking surface stays at y = 0.16. Apply this once, in one constant. Lower the sea so the quay stands about 1 m above it.
2. Fix objects that x3 makes wrong: server racks, stools and bench seat height (0.45 m).
3. Scale characters to target height. Update the capsule (radius 0.28, half-height 0.60), step height, foot-IK ray lengths and limits, ragdoll bodies, peer avoidance, seat heights and the stand-in body.
4. Move all hard-coded coordinates listed in 2.3 to the new scale.
5. Retune motion: walk 1.5, jog 3.2, sprint 6.0 m/s. Match clip speed to ground speed so feet do not slide.
6. Camera on foot: look-at height 1.45 m, distances 3.8 / 5.2 / 8.0 m, field of view 58 degrees. Let collision see every building, not only the current name prefixes. Scale the Town View frustum, offset, pan limits and far plane.
7. Make the shadow frustum follow the player at a suitable size.
8. Save version 4: multiply old Central positions by 3, send players saved on Contributor Island to its spawn point, and widen the position limit to 3,000 m.

**Done when:**
- The Phase 0 scale test passes with no expected failures.
- In Adventure Mode, the player beside a door, a car and a street light looks right in three screenshots.
- The player can walk through any opening meant to be a doorway.
- An old version 3 save loads with nothing lost.

---

## 8. Phase 2: islands without a bridge

1. Build the terrain, coastline, sea floor and chunk streaming from section 4. Lay out districts with roads and ground first; buildings follow in Phase 4.
2. Replace the single ground slab with per-chunk terrain colliders (Rapier heightfield or trimesh).
3. Split navigation into 64 m chunks with 0.5 m cells, created around active agents. Replace the linear open list with a binary heap.
4. Remove the footbridge completely: mesh, railings, `WATER_CHANNEL`, `crossesBridge`, the map drawing, CSS, copy, README text and old assertions.
5. Rebuild Contributor Island as its own place: curved shore, plaza with a KAIRO monument, tree-lined lanes, 24 home plots, community hall, pier. Keep the opt-in contributor registry, consent rules and house customisation.
6. **In the same change**, add a working passenger ferry between the two piers, so the island stays reachable. Build it on the ride system below.

### Ride system (`src/game/transport/RideManager.ts`)

One system serves ferry, metro, train, plane, bus and taxi:

`idle -> boarding -> riding -> arriving -> idle`

- Boarding walks the player to a door, attaches them to a seat or standing anchor and switches off the capsule.
- While riding, the vehicle really moves along its route. The player moves with it, can look around, and can change between seat, cabin and outside cameras.
- On arrival the player is placed at a checked walkable exit point.
- "Skip journey" fades to the arrival. It never appears as a bare teleport.
- A save made during a ride restores the player at the last station.

**Map routes** now return legs, for example `walk -> ferry -> walk`, with the transport name and waiting time. The World menu's island entries start guidance to the nearest terminal. Keep the debug `travelToIsland` function for tests only.

**Done when:** tests prove that no walkable or drivable path links the islands, the ferry carries the player both ways, a save during the crossing restores safely, and the map plans a route across.

---

## 9. Phase 3: roads and vehicles

### Roads

Replace the two loops with a `RoadGraph`: nodes and directed lanes with speed limit, lane count, one-way flag, allowed vehicle types, junction control, stop lines and crossings. Traffic keeps **left**. Include main roads, side streets, a coastal drive, roundabouts, signals, parking bays, bus stops, cycle lanes and farm tracks. Build the cross-sections, dividers and markings in section 17.1.

### Vehicles

| Type | Length x width x height (m) | Top speed (km/h) | Seats | Notes |
|---|---|---|---|---|
| Hatchback, sedan, SUV | 3.8 to 4.7 x 1.7 to 1.9 x 1.5 to 1.8 | 110 to 130 | 4 to 5 | 4 body variants, 8 colours |
| Taxi | 4.4 x 1.7 x 1.5 | 110 | 4 | Can be hailed as a passenger |
| Pickup, delivery van | 5.0 x 1.9 x 2.0 | 100 | 2 | Carries cargo |
| City bus | 10.5 x 2.5 x 3.1 | 70 | 30 | Runs a timetable between stops |
| Ambulance, fire engine | 5.5 to 8 long | 110 | 2 to 4 | Siren; traffic gives way |
| Auto-rickshaw | 2.7 x 1.3 x 1.7 | 55 | 1 + 3 | Three wheels, open sides |
| Motorbike | 2.0 x 0.8 x 1.1 | 110 | 2 | Leans into turns |
| Scooter | 1.8 x 0.7 x 1.1 | 75 | 2 | |
| Bicycle | 1.75 x 0.6 x 1.05 | 28 | 1 | Pedals drive the leg animation |
| Bullock cart | 5.5 x 1.7 x 2.0 | 7 | 1 + 2 | Two animated bullocks; farm roads and market |

Implementation:

- `VehicleRegistry.ts` holds dimensions, mass, engine, steering, seats, door positions, sounds and allowed lanes.
- Four-wheeled vehicles use Rapier's `DynamicRayCastVehicleController`. Two-wheelers use a kinematic bicycle model with visual lean. The bullock cart follows the animals with a slow turning radius.
- Models need shaped bodies, wheel arches, separate wheels, a steering wheel or handlebar, lights, and a visible interior. Each has two lower-detail versions.
- Controls: **F** enters the nearest door as driver, or exits. **Hold F** boards as passenger. W A S D drive, Space is the handbrake, H the horn, L the lights, C changes camera. Touch gets matching buttons.
- Seated poses differ for car, bus, bike, scooter, cycle and cart. Hands reach the wheel or handlebar with IK.
- Exiting picks a free spot beside the vehicle, never inside a wall, in water or in moving traffic. Parked vehicles stay where the player left them, and the last one is saved.
- Driving camera is 6 to 9 m back, scaled by vehicle size, and its field of view widens slightly with speed.
- Damage is limited to dents, smoke and a stall. No blood.

**Done when:** the player can enter, drive or ride, and leave every type in the table, on desktop and touch; a bus completes its loop with the player aboard; an automated test drives each type for 100 m and turns both ways.

---

## 10. Phases 4 and 8: the township and the beach

### Phases 4A, 4B, 4C: buildings

Do one of the three at a time, using the groups marked in section 16. Every rule below applies to each.

Author a modular kit with a Blender Python script (`blender/scripts/build_township_kit.py`): walls, windows, doors, balconies, roofs, parapets, stairs, shutters, signs, awnings, tanks, AC units, compound walls. `BuildingRegistry.ts` describes each building; `BuildingFactory.ts` assembles it and draws repeated parts with `InstancedMesh` or `BatchedMesh`.

| Group | Types |
|---|---|
| Homes | Small tiled-roof house, two-storey family house, row house, villa, 4-storey apartment, 9-storey apartment, farmhouse, fisherman's cottage |
| Health and safety | Hospital with emergency entrance and ambulance bay, clinic, pharmacy, police station, fire station |
| Faith | Hilltop temple with gopuram-style tower and tank, small street shrine, church, mosque |
| Learning and civic | Town hall, school with playground, college block, library, post office, community hall |
| Trade | Grocery, bakery, cafe, restaurant, open market, bank, clothes shop, repair garage, fuel station, hotel, cinema |
| Work | Sawmill, factory, warehouse, substation, water tower, barn |
| Transport | Central Station, metro entrance, bus stand, airport terminal, control tower, ferry terminal, cargo sheds |
| Leisure | Park pavilion, stadium, gym, beach cafe, lighthouse |

Rules:

- Together, Phases 4A, 4B and 4C deliver every item in section 16, with at least **60 building types** and **220 placed buildings** on Central. No two neighbouring homes look identical: vary form, colour, roof, signs and props by seed.
- Every type reads clearly from outside without a label. A hospital must not look like a recoloured office.
- Buildings meet the ground properly: plinth, steps, ramp, path, fence or compound wall, planting.
- Real interiors for at least eight: home, hospital lobby, temple hall, school room, grocery, cafe, station hall, town hall. Interiors load on entry. Other buildings use lit window cards with depth.
- Every building has a purpose: a service, a job, a shop, a mission, an economy recipe or a home for named residents.
- Windows, signs and street lights react to time of day.
- The Build menu places these same buildings on plots, with preview, rotation, collision check and visible construction stages. Existing recipes, orders and saved plots keep working.
- Treat places of worship respectfully: no combat, damage or jokes there.

**Done when:** the counts above are met, an overlap test finds no building on a road, in water or inside another, and each district has a street-level and an aerial screenshot.

### Phase 8: beach and places to vibe

- A 350 m curved sandy beach with dunes, wet-sand shading, foam, waves that follow the shoreline, shells and footprints that fade.
- Swimming and wading with proper animation; deep water leads back to shore.
- Promenade with palms, string lights, benches, food carts, beach cafe, volleyball court, lifeguard tower, fishing pier, surfboards, sunbeds and a bonfire circle.
- "Vibe" spots: sit, lean, lie down, dance, watch the sunset, play guitar, feed birds, take a photo. Each one plays a pose, eases to a slow cinematic camera and layers ambient sound.
- More spots elsewhere: hill viewpoint, park lake, rooftop cafe, lighthouse, harbour wall.
- Original ambient music, generated with the existing Web Audio manager, that changes with place and time. Mute stays respected.
- Evening life: bonfire, lit stalls, fireflies in the park, a night market twice a week.

**Done when:** at least 12 vibe spots work on touch and desktop, residents use them too, and sunset at the beach is shown in a screenshot.

---

## 11. Phase 5: metro, local train, aeroplane, ships

All use the ride system from Phase 2.

| Mode | Route | How it feels |
|---|---|---|
| Metro | Underground: Market, Central, Harbour, then a **tunnel under the sea** to Contributor Plaza | Platform with screen doors, 3-car train every 90 s |
| Local train | Surface loop on Central (Residential, Central Station, Industrial, Farm), plus a through service that enters a rail tunnel at the coast and surfaces on Contributor Island | Open doors, window views, level crossings that stop traffic |
| Aeroplane | Airport to the Contributor Island airstrip | Twin-propeller aircraft: taxi, take-off, cruise, landing |
| Ships | Passenger ferry, small speedboat the player can drive, cargo ship and fishing boats as traffic | Bobbing, wake, horn |

- Tunnels have visible portals on both coasts. No track, pier or viaduct crosses open water.
- Trains follow splines with correct bogie motion, timetable, signals and doors. Arrival boards show real times.
- Stations have entrances, stairs, a lift, ticket gates, benches, signs and waiting residents.
- Fares use the existing coins. The player must never be stranded: if they cannot pay, the ride is free.
- The aeroplane is a scheduled ride first. Piloting it is optional later work.

**Done when:** a test completes a round trip by each of the four modes, trains never pass through vehicles or people, and saving in the middle of any journey restores safely.

---

## 12. Phase 6: trees, streets, utilities and animals

Build sections 17.2 to 17.4.

- Trees, poles, railings and props are instanced, with lower-detail versions and billboards far away.
- Placement is data driven and seeded. Nothing may stand in a lane, doorway, track or runway.
- Animals use simple state machines and are never harmed by the player or traffic.

**Done when:** every street has trees or planting, lighting, drainage and signs; an overlap test passes; and the draw-call budget in section 15 still holds.

---

## 13. Phase 7: living streets

Use a layered system. **No language models and no per-person planning brain.** Keep the 8 named residents with their homes, schedules and dialogue; the crowd below is separate and anonymous.

### Layer 1: population (`PopulationManager.ts`)

- Each zone has density by hour, weather and day, plus a mix of archetypes and vehicles.
- Spawn 60 to 110 m from the player and out of view. Despawn beyond 140 m or after 10 s unseen. Never pop in on screen. Reuse pooled bodies.
- Limits: low 16 people and 8 vehicles, medium 32 and 16, high 60 and 30.
- Each person gets traits: calm, fear, temper, sociability, pace. Types include resident, student, office worker, vendor, tourist, farmer, dock worker, devotee, jogger, police.

### Layer 2: scenarios (`ScenarioRegistry.ts`)

Points in the world that invite an animation: sit, lean, phone call, chat in a pair or group, queue at a bus stop or shop, sweep, sell, pray, exercise, fish, take photos, wait for a train. Each has capacity, hours, allowed types and a duration.

### Layer 3: navigation

- A pavement graph and the road graph, each in two tiers: a coarse district graph for long routes and a fine graph for turns, lanes and crossings.
- When someone leaves the pavement, use the chunked grid path from Phase 2 around dynamic obstacles such as a crashed car.

### Layer 4: decisions

Finite state machine: `Wander, UseScenario, Queue, Board, Ride, React, Flee, Cower, Argue, Help, Recover`. Transitions come from world events on the `EventBus`: horn, near miss, collision, siren, train horn, sudden rain, player bump, player greeting. Each event has a radius and strength; traits decide the response. State returns to normal after a cooldown.

### Layer 5: steering

Separation, collision prediction, passing on one side, matching walking speed in groups. Drivers follow the car ahead (Intelligent Driver Model), obey signals, yield at crossings and to emergency vehicles, overtake slow carts when the lane is clear, honk, and clear jams after 20 s.

### Player interaction

Hold **E** near someone to choose Greet, Ask the way, or Tease. The choice changes that person's state and a small local reputation value. Reckless driving brings traffic police who stop the player and issue a coin fine. No weapons and no killing.

### Cost control

| Distance | Update rate | Body |
|---|---|---|
| Under 20 m | Every frame | Full rig, face, foot IK |
| 20 to 50 m | 20 per second | Lower detail, no face or IK |
| 50 to 140 m | 5 per second | Instanced, baked animation texture |

Total crowd and traffic logic stays under 4 ms per frame at the high setting on a desktop.

**Done when:** seeded tests show no deadlock over 10 simulated minutes, no one spawns in view, everyone near a horn or crash reacts and later recovers, vehicles stop at red, and the counts above are met.

---

## 14. Phase 9: believable characters

Work from the existing MPFB2 and Rigify pipeline in `blender/characters/`.

### Phase 9A: optimisation and motion (no Blender needed)

**Skeleton.** Write a script with `@gltf-transform/core` (dev dependency) that merges helper and facial bone weights into their parents and reduces 182 joints to 65 or fewer:

| Group | Bones |
|---|---|
| Root, pelvis, 3 spine, neck, head | 7 |
| Per arm: clavicle, upper arm, upper-arm twist, forearm, forearm twist, hand | 12 |
| Fingers: 3 bones x 5 x 2 | 30 |
| Per leg: thigh, thigh twist, shin, foot, toe | 10 |
| Two eyes, jaw | 3 |
| Hair or jacket springs | 3 |

- Keep the `DEF-*` names used by `FootIKController`, `SecondaryMotionManager`, `FacialAnimationManager` and `RagdollController`, or change all of them together. Facial morphs must still work.
- Put clips in shared files: `animations_player.glb` and `animations_npc.glb`, retargeted once to the shared skeleton, so bodies and outfits do not repeat them.
- Merge each body to 3 or fewer draw calls. Compress geometry with Meshopt and textures with KTX2. Use one method per asset: do not combine Draco and Meshopt.

| Level | Triangles | Joints | Textures |
|---|---|---|---|
| LOD0, player and close | 25,000 to 30,000 | 65 | 2048 body, 1024 face detail |
| LOD1 | 10,000 to 12,000 | 65 | 1024 |
| LOD2 | 3,000 to 4,000 | 28 | 512 |
| Crowd | under 1,000 | baked | 256 atlas |

Target sizes: player GLB 4 MB or less, resident 1.5 MB or less.

**Foot IK.** Replace the pelvis-only offset with true two-bone IK. For each foot: ray down from hip height, find target height and normal, lower the pelvis to the lower foot, solve the knee with the law of cosines using a forward pole vector, then align the ankle to the slope (limit 30 degrees). Lock a planted foot in world space while its contact curve is on; release when the leg passes 98% stretch. Blend out in the air, while seated and above 4.5 m/s.

**Weight and inertia.** Run in this order: animation, procedural lean, IK, springs.
- Lean into turns: roll = atan(speed x yaw rate / 9.81) x 0.5, limit 8 degrees, split 40% pelvis and 60% spine.
- Lean forward up to 6 degrees when accelerating and back up to 5 degrees when braking, through a critically damped spring of about 3 Hz.
- Landing compresses the pelvis by up to 12 cm depending on fall speed.
- Idle: breathing at 0.25 Hz in chest and clavicles, slow weight shift every 6 to 10 s, small head and eye movement.
- Springs for hair, collar and jacket hem: damped, substepped at 60 Hz, with sphere colliders for head and chest. Stop beyond 20 m.

**Done when:** a slope and stair scene shows planted feet with under 2 cm slide, all 38 player and 13 NPC clips still play, face and ragdoll still work, and size targets are met.

### Phase 9B: body, topology and skin (Blender 4.2 + MPFB2)

If Blender or MPFB2 is unavailable, do not fake this phase. Say what is missing and stop.

**Proportions.** Adult figure of 7.5 heads. Landmark heights as a share of total height:

| Landmark | Share | At 1.78 m |
|---|---|---|
| Eyes | 0.936 | 1.67 m |
| Chin | 0.870 | 1.55 m |
| Shoulder (acromion) | 0.818 | 1.46 m |
| Elbow | 0.630 | 1.12 m |
| Hip joint | 0.530 | 0.94 m |
| Wrist | 0.485 | 0.86 m |
| Fingertip | 0.377 | 0.67 m |
| Knee (patella) | 0.285 | 0.51 m |
| Ankle (malleolus) | 0.039 | 0.07 m |

Centre of gravity is near 0.55 of height, over the mid-foot in the rest pose. Outer ankle sits slightly lower than inner. Clavicles, lower ribcage, iliac crest, patella and ankles must be readable under light. Refine deltoids, pectorals, trapezius, quads and calves on a Multires copy, then bake to normals instead of adding polygons.

**Topology.** Quads around joints. Shoulder: 5 loops following the deltoid, with the armpit fold supported. Elbow and knee: 3 loops outside, 2 inside, so the inner side folds. Wrist and neck: 3 to 4 even loops. Hip: loops follow the groin crease and gluteal fold. Test at arm raised 160 degrees, elbow 140, hip 110, knee 130, forearm twisted 80.

**Weights.** Maximum 4 influences, normalised (Limit Total 4, Normalize All, then Smooth). Split forearm twist across the twist bone, because Three.js uses linear skinning and will collapse the wrist otherwise. Copy weights to clothes with Data Transfer, and delete skin hidden under clothing.

**Corrective shapes.** Player only, up to 12: shoulder raise and forward, elbow bend with biceps bulge, hip flexion, knee fold, each side. Model them with Corrective Smooth as a guide. **Blender drivers do not export to glTF.** Export only the shape keys, then set `morphTargetInfluences` in TypeScript from the joint angle with a smooth ramp. Apply modifiers before adding shape keys.

**Textures.** Bake with Cycles, selected to active, with a cage: normal map, ambient occlusion, cavity, and a painted roughness map. Roughness: nose and forehead 0.38 to 0.45, cheeks and shoulders 0.50, arms and legs 0.60 to 0.68, lips 0.35. Pack occlusion, roughness and metalness into one texture. Add a tiling pore normal at close range.

**Skin material.** `MeshPhysicalMaterial` with `roughnessMap`, `normalMap` (about 0.7), low `sheen` (about 0.15, warm tint) and `ior` 1.4. Use `clearcoat` only for eyes and lips. Do **not** use `thickness` and `attenuationColor` for skin: in Three.js they act only with `transmission`, which adds a render pass and makes the body look like glass. Approximate soft scatter in `onBeforeCompile` with wrapped diffuse light, a red-shifted shadow edge and a baked thickness map for ears and fingers. LOD1 and below use `MeshStandardMaterial`.

Make 3 male and 3 female body shapes, a range of ages and skin tones, 6 hairstyles, and modular outfits including shirts, kurta, saree, uniforms and beachwear, all on the shared skeleton.

**Done when:** the showcase page displays rest pose, extreme poses, face close-up and a walk cycle in daylight and at sunset, with no candy-wrapper twist, holes, or clothing poking through at the test angles.

---

## 15. Phase 10: activities, performance, polish

- **Things to do:** taxi and auto fares, parcel delivery, bus shift, train guard shift, farm work, port crane loading, street and boat races, cricket and football mini-games, fishing, photo challenges, market trading, helping residents. At least 20 missions, using the existing mission, economy and reputation systems.
- **Map and guidance:** GPS line on roads, legend for all transport, live vehicle positions, discovered places.
- **Quality settings:** make `quality` control pixel ratio, shadows, view distance, crowd limits, water and effects. Choose a default by device and allow changes in Settings.
- **Audio:** engines by type, horns, trains, waves, birds, crowd, temple bells, each with distance.
- **Accessibility:** remappable keys, subtitles, reduced motion, readable contrast.
- **README:** update features and screenshots to match what really works.

| Budget | Desktop high | Phone low |
|---|---|---|
| Draw calls | 450 or fewer | 220 or fewer |
| Triangles in view | 1.2 million or fewer | 350,000 or fewer |
| Texture memory | 350 MB or less | 140 MB or less |
| Download before first play | 18 MB or less | 12 MB or less |
| Target on a real device | 60 FPS | 30 FPS |

Also build section 18.

**Done when:** a 20-minute scripted tour (walk, drive, metro, island, plane back, stadium, beach) finishes with no errors, no stuck player and steady memory, and every budget has a measured value in `docs/PERF_BASELINE.md`.

---

## 16. Town essentials

Every item must exist in the world, be reachable by road or path, and have a purpose (service, job, shop, home, mission or scenario point). Place them sensibly: schools and hospital away from industry, fire and police with fast road access, utilities at the edge. The categories follow common urban-planning practice; counts are for a game, not a legal standard.

| Group | Required |
|---|---|
| Homes (4A) | Tiled-roof houses, family houses, row houses, villas, low and high apartments, worker housing, farmhouses, fishermen's cottages, hostel, player's own home |
| Health (4A) | Multi-speciality hospital with emergency bay, primary health centre, clinics, pharmacy, veterinary clinic, ambulance bay |
| Safety and government (4A) | Police station and traffic booths, fire station, municipal office, town hall, court, post office, ration shop, disaster shelter |
| Education (4A) | Preschool, primary school, higher secondary school, arts college, engineering college, technical training centre, library |
| Faith and community (4A) | Hilltop temple with tank, neighbourhood shrines, church, mosque, community hall, marriage hall, senior citizens' home, quiet memorial garden |
| Commerce (4B) | Vegetable market, fish market, grocery, supermarket, bakery, tea stall, restaurants, clothes, electronics, hardware, books, salon, tailor, bank, ATM, milk booth, hotel, lodge |
| Work (4B) | Sawmill, factory, food processing unit, warehouses, cold storage, offices, software park, repair workshops, construction sites |
| Land transport (4B) | Bus terminus and depot, bus shelters, central and suburban railway stations, goods yard, metro stations, auto and taxi stands, parking lots, cycle stands, fuel stations, EV charging, garages |
| Air and water (4B) | Airport terminal, control tower, runway, apron, hangar, fire tender shed; fishing harbour, ferry terminal, marina; cargo port with cranes and containers, lighthouse, coast guard post |
| Utilities (4B) | Overhead water tank, treatment plant, sewage plant, substation, telecom tower, waste transfer and recycling yard, gas cylinder godown, public toilets, drinking water points |
| Farming (4B) | Paddy and vegetable fields, coconut grove, irrigation canal, well, pond, cattle shed, grain store |
| Sports and leisure (4C) | Stadium with stands and floodlights, cricket ground, football field, athletics track, indoor sports complex, swimming pool, gym, neighbourhood playgrounds, central park with lake, botanical garden, museum, cinema, open-air theatre, amusement corner |

---

## 17. Streets, greenery, street life and vehicles

### 17.1 Roads

| Road | Cross-section |
|---|---|
| Main road | 2 lanes each way, planted central divider 1.2 to 2 m, cycle track, footpath, tree strip |
| Connecting road | 1 or 2 lanes each way, painted or kerbed divider, footpath, trees |
| Residential street | 5.5 to 7 m shared carriageway, footpath or shoulder, speed breakers |
| Farm track | Packed earth, width for a bullock cart and a cycle |

- Keep the lane widths from section 7. A cycle track is at least 2 m.
- Include kerbs, ramps, drains, manholes, lane markings, arrows, zebra crossings, stop lines, traffic signals, roundabouts, median openings, U-turns, railway level crossings, bus bays, name boards and direction signs.
- Dividers, railings and kerbs have collision. No vehicle drives through them.

### 17.2 Trees and landscape

- At least 12 kinds: neem, banyan, peepal, rain tree, gulmohar, mango, tamarind, coconut, palmyra, areca, banana, bamboo, plus shrubs, hedges, flower beds, grass and crops.
- Avenue trees every 8 to 12 m where the footpath allows, palms on the coast, large shade trees at the temple, bus stops and market.
- At least 3,000 trees across both islands, instanced, with wind sway and seasonal flowers.

### 17.3 Street furniture and utilities

Street lights, electric poles and wires, transformers, hydrants, bins, benches, bollards, shelters, post boxes, hoardings with original artwork, shop signs, vendor carts, construction barriers, compound walls, gates and fountains.

### 17.4 Animals

Cows, buffaloes, goats, dogs, cats, hens, crows, pigeons, egrets, gulls, fish and butterflies, each with places where it belongs.

### 17.5 More vehicles

Add to the Phase 3 table, built the same way: lorry, mini truck, container truck, water tanker, garbage truck, tractor with trailer, school bus, police jeep, share auto, electric rickshaw, cycle rickshaw, handcart, excavator at construction sites, fishing boat, speedboat, ferry and cargo ship.

---

## 18. Living-world features

| Feature | Requirement |
|---|---|
| Time and weather | Day and night, sun, rain with puddles and umbrellas, fog, sea wind; shops open and close by hour |
| Seasons and festivals | Original town festivals with lights, stalls, music and processions |
| Player life | Own home, sleep to pass time, change clothes, eat at stalls, earn and spend coins, own and park vehicles |
| Jobs and economy | Existing resources, orders and buildings extended to farm, port and market supply chains |
| Onboarding | A short guided first 10 minutes: move, talk, drive, take the metro, build |
| Map and phone | One in-game menu for map, missions, transport times, contacts and settings |
| Photo mode | Free camera, time-of-day slider, hide HUD |
| Sound | Distinct soundscape for every district |
| Safety nets | Unstuck button, respawn if in an invalid place, autosave, reset-save confirmation |
| Community | Contributor homes, names on a plaza board, adding a building or vehicle needs only a registry entry and a model |

---

## 19. Add-on: Mathikettan Solai, the forest island

Build after Phase 10, or earlier only if a comment asks and Phase 2 is merged.

### 19.1 Truth and tone

- This island is **fiction inspired by real places**. The name is used in South India for shola forest, including a patch near Berijam Lake in the Palani Hills and a national park in Idukki, Kerala. Neither is an island.
- The name is usually explained as the forest that confuses the mind, because people lose their way in it.
- Show this once on first arrival and in Credits: "A fictional island inspired by the shola forests of the Western Ghats."
- Do not present curses, deaths or disappearances as real facts. Do not portray any real tribal community, official or person.
- The mystery has natural causes, and the story ends in care for the forest.

### 19.2 Isolation rules

- The only ways in or out are **passenger ship, small boat and swimming**.
- No bridge, road, tunnel, metro, train or aeroplane connects it. No World menu teleport. Map routes use only the three water modes.
- Open sea surrounds it on every side: at least 400 m from the nearest coast. Add a test that proves all of this.

### 19.3 Phase 11A: the island

| Zone | Contents |
|---|---|
| Landing | Old wooden jetty, ranger hut, rules board, one rest house |
| Outer woods | Clear trail, stream, ferns, bird calls |
| Deep shola | Closed canopy, mist, moss, deep leaf litter, few paths, basin-shaped ground |
| Grass ridge | Open shola grassland, watchtower, the only wide view |
| Hidden pool | Waterfall, fireflies, end of the story |

- Plants: layered shola evergreens with low twisted crowns, tree ferns, orchids, mosses, medicinal herbs, stinging nettle (a brief itch, no lasting effect), and a plantation of invasive wattle on one side.
- Animals: elephant, gaur, sloth bear, leopard (glimpsed only), Nilgiri langur, Malabar giant squirrel, hornbill, frogs, leeches, fireflies. They warn, move away or block a path. No killing and no gore.
- **Losing your way:** in the deep shola the GPS and mini-map fade out. The player finds the way by stream sound, the watchtower, marked stones and the ranger's notes. Provide an accessibility compass and a "lead me back" button. The player can never be permanently stuck.

### 19.4 Phase 11B: crossings

| Mode | Time | Behaviour |
|---|---|---|
| Ship | about 100 s | Scheduled from the Harbour. Walk the deck freely. Plays the voyage scene the first time |
| Boat | about 45 s | Hire at the beach or harbour and steer it. Waves, wake, engine, spray |
| Swim | 5 to 7 min | Stamina bar, floating rest buoys every 100 m, stroke animation that tires. At zero stamina a rescue boat collects the player. No drowning |

- Swimming from Phase 8 is extended to this channel only; elsewhere deep water still leads back to shore.
- The return trip works the same way. A save at sea restores at the last shore.
- "Skip journey" is available after the first completed voyage.

### 19.5 Phase 11C: story, "The Forest That Keeps Your Way"

Characters (original): **Captain Selvi**, who runs the ship. **Arul**, a young ranger. **Perumal**, a retired forest watcher, heard only through his notebook.

**Voyage scene** (first ship trip, about 100 s, skippable, real-time in engine):

| Time (s) | Camera | Animation | Sound | Line |
|---|---|---|---|---|
| 0-10 | Wide, harbour | Ropes cast off, gangway lifts | Horn twice, gulls, engine start | none |
| 10-25 | Over the player's shoulder | Selvi turns from the wheel | Engine steady, water on hull | Selvi: "First time to Mathikettan? Then listen before you look." |
| 25-40 | Stern, town shrinking | Player leans on rail, wake spreads | Town noise fades out, wind rises | Selvi: "No bridge goes there. No train. The sea kept it that way." |
| 40-55 | Close on hands | Selvi hands over a worn notebook | Page turn, soft strings | Selvi: "Perumal walked that forest thirty years. This is his." |
| 55-70 | Page fills screen | Ink map draws itself, then blurs | His voice, older, calm | Perumal: "The forest does not take your way. It asks you to pay attention." |
| 70-85 | Low, bow | Fog rolls over deck, birds turn back | Horn muffled, engine slows, drone tone | Selvi: "My compass is fine. It is people who stop reading it in there." |
| 85-100 | Rising crane shot | Island appears through mist, langur on the jetty | Langur call, rain drip, music swells then stops | Arul: "You made it. Stay on the stones until you learn the trees." |

**Chapters**

1. **Landing:** meet Arul, learn the rules and the stone markers.
2. **First page:** follow the stream and recover torn notebook pages.
3. **The circle:** mist falls and every path looks alike. Use sound and landmarks to get out.
4. **What confuses:** find the real causes: thick mist, look-alike trunks, a bowl of land that hides the sun and bends sound.
5. **The new threat:** wattle is crowding out the shola. Help Arul remove it and plant saplings.
6. **Perumal's pool:** reach the hidden pool at dusk. Fireflies rise while his last page is read.

Afterwards: the sapling grows over game days, wildlife photo log, rescue of lost hikers, night walk with Arul.

**Boat and swim arrivals** skip the voyage scene. Arul finds the player on the shore, hands over the notebook and gives a 20 s version of the same briefing.

### 19.6 Audio and animation requirements

- A data file `src/data/mathikettanScript.ts` holds every cue: id, start time, speaker, English line, Tamil line, audio file, camera, animation. The scene plays only from this file.
- Subtitles in English and Tamil, always available. Mark Tamil text for the owner to review.
- Voice files go in `public/audio/mathikettan/<cue-id>.ogg`. If a file is missing, play subtitles with a short synthesised tone and list the file as missing. Do not use a cloned voice or copyrighted audio.
- Ambience and effects are original (Web Audio synthesis) or CC0, with sources recorded. Mix in layers: sea, engine, rain, wind, insects, birds, music. Duck music under speech.
- Sounds are positional: the stream and calls come from real directions, since the player navigates by them.
- Animations: casting off, steering, handing over a book, reading, rail lean, swim, tired swim, climbing the jetty, wading, pushing through ferns, planting.
- Load island assets and audio only when a crossing starts, within 25 MB.

**Done when:** all three crossings work both ways on desktop and touch; the isolation test passes; the voyage scene plays in sync and can be skipped; the six chapters can be finished and survive a reload; and the owner gets a list of voice files still to record.

---

## 20. How to work, look and feel (applies to every phase)

This section overrides earlier sections where they conflict on process.

### 20.1 Keeping the automation reliable

- In Phase 0, create `CLAUDE.md` (rules, commands, folder map) and `docs/PROGRESS.md` (done, in progress, next, known bugs). Read both before every task and update them after it.
- Split each phase into tasks small enough for one run. Post the checklist first. Do one task per comment, commit after each working step and push before the run ends.
- If a run is cut short, resume from `docs/PROGRESS.md`. Do not restart.
- Finish with: what changed, commands run with real results, screenshots, what was not tested, and the pull request link.
- If the same failure survives three attempts, stop and explain it. Never weaken a test to pass.
- Never claim something works unless it was run. Never merge; the owner does.

### 20.2 Self-checking the game

- Add `tests/visual/`: Playwright loads fixed scenes (fixed camera, time, weather and random seed) at 1440x900 and 390x844 and saves screenshots. Look at them before finishing and fix clipping, floating objects, wrong scale, missing textures and overlapping UI.
- Add a debug start option (for example `?scene=harbour`) to jump to any district.
- Add play tests that drive input: walk, climb, enter and drive each vehicle, ride each transport, swim.
- Fail on console errors and on budget overruns (draw calls, triangles, download size).
- CI cannot judge frame rate or feel. List those for the owner to test on a real phone and laptop.

### 20.3 Human-made look

- Before Phase 4A, write `docs/ART_BIBLE.md`: one style (stylised realism, Tamil Nadu township), palette, scale, texel density, roof and window kit, signboard lettering. Build one sample street and **stop for owner approval**.
- Prefer good existing assets over code-generated shapes. Use CC0 only (Kenney, Quaternius, Poly Haven, ambientCG), in one consistent style. The repository is public, so do not commit raw Mixamo files or assets with unclear licences.
- If an asset cannot be downloaded in the run, list it with its source link for the owner to add to `assets/incoming/`. Do not substitute a box and call it finished.
- Record every asset in `docs/ASSET_LICENSES.md`.
- Build from modular kits with 3 to 5 variants each. Vary colour, wear, signs and clutter. No identical neighbours, no perfect grids.
- Lighting: one sun with soft shadows near the player, HDRI ambient, baked ambient occlusion, warm night windows, light fog, filmic tone mapping. Offer low, medium and high quality.
- Ground every object: kerbs, contact shadows, edge dirt, plants at wall bases.
- Animation: blend idle, walk, run, turn and stop with no foot sliding. Add doors, sitting and boarding.
- Optimise with gltf-transform (meshopt, KTX2), instancing and LOD.

### 20.4 Controls and camera

| Action | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Move | WASD | Left stick | Left floating joystick |
| Camera | Mouse | Right stick | Drag right side |
| Run | Shift | Press left stick | Push joystick to edge |
| Jump / brake | Space | A | Button |
| Enter, exit, interact | F (hold: passenger) | Y (hold) | Context button |
| Map / pause | M / Esc | View / Menu | Buttons |

- Movement follows the camera. Accelerate and stop over about 0.15 s; turn smoothly.
- Forgiving input: jump works for 0.1 s after leaving a ledge and is buffered for 0.1 s before landing.
- Camera never passes through walls, eases in and out, and recentres only after about 2 s without camera input.
- Vehicles: each type has its own acceleration, braking, turning and lean. Steering is gentler at speed. One button rights a stuck vehicle.
- Settings: rebinding, sensitivity, invert axes, camera distance, motion reduction, subtitle size, separate volumes. Save them.
- On screen, prompts match the device in use. Touch targets are at least 48 px.
- Keep all tuning numbers in `src/data/tuning.ts` so the owner can adjust them.

### 20.5 Owner review after every phase

Walk, drive and ride on a phone and a laptop. Report each problem as: where, what you did, what happened, what you expected, screenshot.
