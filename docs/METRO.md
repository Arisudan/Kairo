# KAIRO Metro, line M1

Two tracks from **Central District**, beside KAIRO Central station, over a cable-stayed sea bridge to
the **Contributor Island** terminal on the island's south shore. The city ring uses the same track,
overhead line and trains.

## Playing it
- Walk in from the street, through the gates, and take the stairs, an escalator or the lift (E).
- Walk through an open door or press E to board. Walk about, press E by a bench to sit, V for the
  view over the shoulder.
- At a platform, press E at the front of the train for the driver's seat: W power, S brake, Space
  emergency brake, F doors, R pantograph, H headlights, N horn, Q acknowledge a warning, C outside
  view, E leave the seat. The signals set the route and direction.
- The panel at the far end of each platform switches traction power off and on.

- On a touch screen the desk has buttons for power, brake, doors, emergency stop, signals, pantograph, view and
  leaving the seat. Headlights and horn are keyboard only.
- Flights to the island land from the east and leave to the east, and cross the bridge at 60 m or more.
  Aircraft that players fly hit the bridge and the stations as they do buildings (`flightHazards`).

## Where things are
| File | What it holds |
| --- | --- |
| `src/data/metroPlan.ts` | The one route definition: tracks, crossovers, stops, limits, sections, stations, solids |
| `src/game/transport/RailSim.ts` | Turn-back lines, one-train sections, traction power (shared by every train) |
| `src/game/transport/CabDrive.ts` | Driving, for the metro and the long trains alike |
| `src/game/transport/metro/` | Train, viaduct and wires, bridge, stations, walkways, ride, passengers, sound |
| `tests/metro.test.mjs`, `scripts/qa_metro.mjs` | Checks in Node and in a browser |

A train arrives on its own track, stops at the platform, and leaves over the crossover to the other.
Each terminal and each half of each track is a section that holds one train; the timetable and a
player's train obey the same sections.

## Not built
- No station part way: the line is 460 m between platforms, nearly all over water.
- Platform 2 at each terminal has track and wire but no booked service.
- A driver cannot choose a direction or a route, and there are no gamepad driving controls.
- Passengers are the crowd's simple figures even close to; their number is fixed at 28.
- Only the M1 trains can be walked about in. The ring is still ridden from its stair towers.
- No measurements on real graphics hardware yet.
