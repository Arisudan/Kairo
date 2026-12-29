# Vehicle interiors: road vehicles

While driving, press **V** to look out from the driver's seat, and **V** again for the chase view.
F leaves the car as before. On a touch screen a **View** button joins the others while you drive; drag
the screen to look round. The view you choose carries over to the next car.

All seven road vehicles (sedan, taxi, van, school bus, police car, sports car, coupe) have a cabin,
built in code from one set of parts and sized per vehicle in `src/game/vehicles/interior/specs.ts`.
The wheel turns with the steering and the instruments show speed and drive direction.
No asset files were added.

![The seven cabins](images/vehicles/road-cabins.jpg)

## Not done
- Not tried on a real phone. On a phone-sized screen the driving prompt and the HUD cover part of the dials.

## Checking it
`node scripts/qa_driver_view.mjs` gets into each of the seven vehicles, by keyboard on a desktop viewport and by
touch on an emulated phone held sideways.

![The view from each seat, desktop and phone](images/vehicles/driver-view-qa.jpg)
- The cabins are stylised and share parts; they are not Blender-modelled interiors.
- Trains and aircraft are separate work (PRs #168 and #169).
