# Flight decks

All 13 craft share one code-built deck per category (`src/game/airport/interiors.ts`): airliner, fast jet, helicopter.
It is the same layout within a category, sized from each craft's pilot position; it is not a separate model per type.

**Follows the game:** attitude, speed, height, heading, climb, power and wheels on the screens; the jet's head-up
glass; throttle levers (power); stick, yoke, cyclic, collective and pedals (the pilot's inputs).

**Shapes only, because the game has no such system:** autopilot row, keypads, radios, overhead switches, warning
lamps. There are no fuel, flap or engine-temperature readings, and no weapons.

A fighter's nose ran up through its cockpit; while sat there a copy of the model is drawn with the triangles round
the seat left out.

**Short of the reference pictures:** plain materials, blocky shapes, no textures, no Blender sources (Windows blocks
Blender on the build laptop). The stick and cyclic are partly below the bottom of the screen. Touch screens and frame
time in the decks have not been tried. Photographed: Velora Lumera, Tarvok Isken, Nimora Sival, at 1440x810.

![Airliner, fast jet and helicopter: pilot view on the left, cockpit view on the right](images/vehicles/flight-decks.jpg)

## Player camera, all three decks

Emulated 1440x810 in headless Chromium, taken after the radio line and key hints were moved: pilot view on the ground,
cockpit view with the controls held over, pilot and cockpit views climbing and banked, and outside in flight. The control
movement is hard to make out at this size; `tests/fleet.test.mjs` checks that the parts move. A change of view takes
0.9 s to travel, and the pictures are taken after it. The round zoom and overview buttons at the right edge of these
pictures covered part of the right-hand screen (airliner and helicopter; a fighter has one screen, in the middle).
They do nothing from inside an aircraft, so they are now hidden in the pilot and cockpit views and are back outside.

![Airliner, fast jet and helicopter from the player camera](images/vehicles/flight-deck-views.jpg)

From inside, on a window over 1000px wide with a mouse, the radio line and key hints stand to the left (Velora Lumera,
1440x810, below). Narrower windows and touch screens are unchanged.

![Airliner pilot view with the radio line and key hints to the left](images/vehicles/flight-deck-overlay.jpg)

All five fighters, pilot view (left) and cockpit view (right), on the ground; no nose shows through any of them. Taken
before the buttons were hidden.

![The five fighters from the pilot and cockpit views](images/vehicles/flight-deck-fighters.jpg)
