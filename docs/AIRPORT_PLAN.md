# Airport

The airport stands on its own ground north of the city, a causeway road away from the railway.
1400 m runway, 320 m terminal, gates A to C worked by flights, and thirteen craft players can board.

## Built
1. Three flights sharing one field under first-come ground control; timetable board. A flight that has landed
   waits at the far edge of the runway, short of the middle link, while the player is in the link or coming
   past, or a player's aircraft is landing behind it, and backs out if they meet inside. None lands, enters the runway or starts its take-off run while the
   player is on the runway. Island flights land from the east and leave to the east.
2. Passengers on the apron, weather delays, ramp duty job, freight, crews and security.
3. The rest of the owner's specification, as far as the table at the end says.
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

## The owner's full specification: where it stands

### Implemented
| Item | What there is |
| --- | --- |
| Walkable upper floors | Gallery and mezzanine, and a footbridge to a departures deck |
| Escalators and lift | Two moving pairs; a lift that is called and ridden with E |
| Shops that sell | Both floors, for town coins; purchases are saved. What is bought has no further use |
| Taxiway edge and approach-slope lights | Blue edge lights; four red and white lamps beside each runway end |
| Marshallers at every gate | One at each of gates A to F and stands G and H, there while an aircraft comes or goes |
| Self-service kiosks | Four inside the second way in: a boarding pass, hand luggage only; the desk still takes a bag |
| Taxis, shuttles, people mover | A cab into town, a free shuttle to the car park, a two-station people mover |

### Partial
| Item | Done | Not done |
| --- | --- | --- |
| Two-level kerbside | A walkable footway on the upper deck | The traffic on it is decoration; no one is dropped off or picked up there |
| Multi-storey car park | Two decks; parked cars are solid on the ground floor | The upper deck is scenery and cannot be reached |
| General aviation ramp | Flying club hangar and three light aircraft | The aircraft cannot be boarded |
| Cargo bays | Warehouse, containers, a moving forklift | The bay doors do not open and no freight is worked there |
| ATC radio for pilots | Tower calls as aircraft change state, with an off switch | One way only, and heard only within the airport's area |

### Not implemented
- Security states: screened passenger, authorised crew (uniform, licence), graduated breach.

Not planned without the owner saying so: firearms (the game has none).

| File | What it does |
| --- | --- |
| `airport/decks.ts`, `carriage.ts` | Walking above the ground; the lift and people mover |
| `airport/facilities.ts` | Departures deck, parked cars, guideway, flying club, cargo |
| `transport/AirportLife.ts` | Moving steps and cars, marshallers, lights |
| `transport/AtcRadio.ts`, `economy/Shops.ts` | Tower calls; buying |

Checks: `tests/airport-facilities.test.mjs` and `node scripts/qa_airport_facilities.mjs <url>` (upper floors, lift,
a purchase, kiosk, desk and gate, cab, shuttle, people mover, reload upstairs; it does not check marshallers, lights or radio, which only
have unit tests). Pictures: `docs/images/airport-facilities/`.
