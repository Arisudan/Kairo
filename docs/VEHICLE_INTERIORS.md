# Vehicle interiors

## What can be operated

| Vehicle | Where | Interior |
|---|---|---|
| Sedan, taxi, van, school bus, police car, sports car, coupé | `TrafficManager` | Built in code, driver's view (this document) |
| Hatchback | has a type but no car of it is in traffic | cabin exists, cannot be reached in play |
| Metro M1 | `transport/metro`, `CabDrive` | cab in the train model; live screens on its desk (computer); drawn cab (touch) |
| Heritage train | `Railway`, `CabDrive` | cab built in `interior/TrainCab.ts` (computer); drawn cab (touch) |
| 5 airliners, 5 fast jets, 3 helicopters | airport branches, not on `main` | decks with screens; furnished further in draft PR #169 |
| Ramp tug and ramp cars | airport branches | none |

There is no operable business jet, SUV, jeep, truck, motorcycle, boat or ship. The ferry only carries passengers.

## Road cabins

`src/game/vehicles/interior/`: `specs.ts` says what differs between kinds, `CarInterior.ts` builds one.
Press V (the eye button on a touch screen) at the wheel. The outside of the car is hidden while looking
out of it. Speed, direction (R/N/D), the steering wheel and the map screen follow the game.

Not connected, because the game has no such thing: revs, fuel, temperature, warning lamps, headlights,
indicators, wipers, climate, audio, mirrors that reflect. These are shapes only.

## Cost

Built when first looked out of and freed on leaving. Measured by constructing each in Node on an Intel
laptop (2026-12-28); frame time in the browser has not been measured.

| Kind | Meshes | Triangles | Vertex data, KB | Build, ms |
|---|---|---|---|---|
| sedan | 18 | 29,480 | 2,764 | 197 |
| taxi | 18 | 30,116 | 2,823 | 101 |
| van | 18 | 27,764 | 2,603 | 80 |
| school bus | 19 | 45,284 | 4,245 | 158 |
| police | 18 | 32,012 | 3,001 | 116 |
| sports | 18 | 27,128 | 2,543 | 117 |
| coupé | 18 | 29,480 | 2,764 | 111 |

## Not met from the brief

No Blender sources: Windows on the build laptop blocks Blender from starting, so the shapes are written in
TypeScript. The finish is well below the reference pictures: plain materials, no stitching or textures.
No passenger camera, no look-around beyond the driver's own, no rider or driver hands.

## In the game

Sedan, taxi, van, school bus, police car, sports car, coupé (desktop, 1280x720):

![Road cabins](images/vehicles/road-cabins.jpg)

## Train cabs

Screens (speed and limit, line, destination, distance, lamps), the power and brake handle on the heritage train
and its wipers in rain follow the game. The metro model's own handle and buttons do not move.

![Heritage train cab](images/vehicles/heritage-cab.png)

# Vehicle interiors: road vehicles

While driving, press **V** to look out from the driver's seat, and **V** again for the chase view.
F leaves the car as before. On a touch screen a **View** button joins the others while you drive; drag
the screen to look round. The view you choose carries over to the next car.

Every road vehicle you can drive (sedan, taxi, van, school bus, police car, sports car, coupe) has a cabin,
built in code from one set of parts and sized per vehicle in `src/game/vehicles/interior/specs.ts`.
The wheel turns with the steering and the instruments show speed and drive direction.
No asset files were added.

The code also declares a `hatchback` vehicle kind, and it has a cabin spec covered by the unit tests, but no
hatchback is placed in the world (there is no model for it either), so it cannot be driven or checked in a browser.

![The seven cabins](images/vehicles/road-cabins.jpg)

## Not done
- People walk through a parked or stopped car, so one can appear inside the cabin. This happens without the
  driver's view too.
- Not tried on a real phone. On a phone-sized screen the driving prompt and the HUD cover part of the dials.

## Checking it
`node scripts/qa_driver_view.mjs` gets into each of the seven vehicles, by keyboard on a desktop viewport and by
touch on an emulated phone held sideways. On the desktop it then turns the head in a car, gets out and takes a
train's controls, to check that the train's cab starts with a level look.

![The view from each seat, desktop and phone](images/vehicles/driver-view-qa.jpg)
- The cabins are stylised and share parts; they are not Blender-modelled interiors.
- Trains and aircraft are separate work (PRs #168 and #169).
