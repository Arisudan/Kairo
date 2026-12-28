# Airport

The airport stands on its own ground north of the city, a causeway road away from the railway.
1400 m runway, 320 m terminal, gates A to C worked by flights, and thirteen craft players can board.

## Built
1. Three flights sharing one field under first-come ground control; timetable board.
2. Passengers on the apron, weather delays, ramp duty job, freight, crews and security.

4. The Concept 5 redesign, below.
5. The boardable fleet, below.

## How it is built
`src/data/airportPlan.ts` holds every position; `Districts.ts` makes things solid and `src/game/airport/` draws them:

| File | What it draws |
| --- | --- |
| `build.ts` | Collects geometry by material, one mesh each |
| `surfaces.ts` | All materials and the textures drawn for them |
| `roofline.ts` | The shape of the three roofs |
| `terminal.ts` | Roofs, atrium dome, glazing, outside columns |
| `concourse.ts` | Everything inside: upper floors, check-in, shops, lounges, signs, planting |
| `Travellers.ts` | The people inside, instanced from `travellers.glb` |
| `hills.ts` | The wooded headland across the water (scenery) |
| `bridges.ts` | A boarding bridge at each of the six stands |
| `airfieldGround.ts` | Paving and markings |
| `landmarks.ts` | Tower, hangars, fire station, fuel farm, masts, signs, trees |
| `vehicles.ts` | Ground vehicles, one mesh each |
| `AirportScene.ts` | Builds one part a frame once the player is within 540 m, and hides layers far away |

The roofs and upper walls lift away when the camera looks in from outside at a player inside. The
follow camera collides with full-height walls, so in Adventure Mode it stays in the hall.

Checks: `tests/airport-scene.test.mjs`, `scripts/qa_airport_walk.mjs` (collision in a browser) and
`scripts/qa_airport_views.mjs` (screenshots and costs). Evidence: `docs/images/airport-redesign/` and `docs/images/airport-interior/`.

## The boardable fleet
Eight zones, from west to east. Positions are in `src/data/airportFleet.ts`.

| Zone | Where (x) | What is there |
| --- | --- | --- |
| Air wing hangars, restricted | -706 to -440 | Zephrin, Umbrix, Draxen, Veylan and Isken, a hangar each, all unarmed; fence, gate and guard post |
| Wing apron and taxi link | -700 to -446 | The hangars' own way to the taxiway |
| Service hangars | -390 to -220 | Maintenance |
| Terminal and gates A to F | -120 to 200 | Flights at A to C; Caelora at D, Lumera at E, Auralis at F, each with a bridge set to its door |
| Fire station, tower, fuel | 200 to 340 | Crews and ground vehicles |
| Remote stands G and H | 262 to 340 | Solenne and Pelora, boarded by steps |
| Heliport | 400 to 524 | Sival, Tulva and Orrin in bays of one hangar; apron and pad |
| Runway, taxiway and service road | -800 to 600 | Join all of the above |

The aircraft and their makers have invented names, and the liveries carry KAIRO's own.

**Boarding.** Walk up, press E, choose from the card. The player walks to the steps, climbs in, and the
camera travels to the seat. From inside the terminal a gate leads down the bridge. The fast jets ask for
a sign-in at the guard post first. E again gives the choices on board; a craft must be at rest to be left.

**Controls**

| | Aeroplane | Helicopter |
| --- | --- | --- |
| W, S | Power up, down; held at rest S calls the pushback tug | Forward, back; towed on the ground |
| A, D | Steer, bank | Turn |
| Up, Down | Climb, dive | Rise, sink; Up starts the rotor |
| Left, Right | Rudder | Sideways |
| Space | Brake | Stop and hover |
| Shift | Roll freely (jets) | |
| C | Next view | Next view |

On a phone the stick steers and gives power on the ground and climbs in the air; for helicopters Jump rises and Run sinks.

**Passengers.** The Auralis, Caelora, Lumera and Solenne fly a tour of the city and bay and return to the gate; the Pelora and
the helicopters fly to Contributor Island and back. They share the runway with the scheduled flights.

| File | What it does |
| --- | --- |
| `vehicles/Fleet.ts` | State of every craft, choices, walking aboard, passenger trips, doors |
| `vehicles/flight/` | One controller for aeroplanes, one for helicopters, airspace collision, routes |
| `vehicles/FleetScene.ts` | Loads models within 620 m, one at a time; near, detail and far versions |
| `airport/airbase.ts`, `interiors.ts` | Hangars, heliport, flight decks, cabins, steps |
| `camera/CraftCamera.ts`, `ui/VehiclePanel.ts` | Views; card and pilot's strip |
| `blender/scripts/build_fleet.py` | Builds the thirteen models |

A crash hurts nobody: the picture fades and the craft is back on its stand. The same
happens to anyone who gets out where nobody can walk, such as the headland. A craft left about for 45 s is towed home.
Not simulated: fuel, flaps, engine failures, wind. There are no weapons.

Checks: `tests/fleet.test.mjs` and `node scripts/qa_fleet.mjs <url>` (boards everything, flies a helicopter, an airliner
and a jet with key presses, takes the passenger trips). Pictures: `docs/images/airport-fleet/`.

## Still to do, from the owner's full specification
In rough order:
1. Security states: screened passenger, authorised crew (uniform, licence), graduated breach.
2. Terminal: self-service kiosks, shops that sell, working escalators and lift, walkable upper floors.
3. Marshallers at every gate.
4. Taxiway edge lights and working approach-slope lights.
5. Landside: two-level kerbside, taxis and shuttles, multi-storey car park, people mover.
6. General aviation ramp, cargo bays.
7. ATC radio for pilots.

Not planned without the owner saying so: firearms (the game has none).
