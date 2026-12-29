# Vehicle interiors: road vehicles

While driving, press **V** to look out from the driver's seat, and **V** again for the chase view.
F leaves the car as before.

All seven road vehicles (sedan, taxi, van, school bus, police car, sports car, coupe) have a cabin,
built in code from one set of parts and sized per vehicle in `src/game/vehicles/interior/specs.ts`.
The wheel turns with the steering and the instruments show speed and drive direction.
No asset files were added.

![The seven cabins](images/vehicles/road-cabins.jpg)

## Not done
- No button for it on a touch screen yet; the key only.
- The cabins are stylised and share parts; they are not Blender-modelled interiors.
- Trains and aircraft are separate work (PRs #168 and #169).
