# Airport

The airport stands on its own ground north of the city, a causeway road away from the railway.
1400 m runway, 320 m terminal, six stands (A to C worked by flights, D to F laid over).

## Built
1. Three flights sharing one field under first-come ground control; timetable board.
2. Passengers on the apron, weather delays, ramp duty job, freight, crews and security.

4. The Concept 5 redesign, below.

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

## Still to do, from the owner's full specification
In rough order:
1. Security states: screened passenger, authorised crew (uniform, licence), graduated breach.
2. Terminal: self-service kiosks, shops that sell, working escalators and lift, walkable upper floors.
3. Marshallers at every gate, and aircraft that change over at gates D to F.
4. Taxiway edge lights and working approach-slope lights.
5. Landside: two-level kerbside, taxis and shuttles, multi-storey car park, people mover.
6. General aviation ramp, hangars that can be owned, cargo bays.
7. Flyable aircraft and helicopters with ATC radio.

Not planned without the owner saying so: firearms (the game has none).
