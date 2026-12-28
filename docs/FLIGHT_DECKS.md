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

Emulated 1440x810 in headless Chromium: on foot, pilot view, controls held over (cockpit view), pilot view climbing and
banked, and outside in flight. The control movement is hard to make out at this size; `tests/fleet.test.mjs` checks that
the parts move. In the pilot view the radio line and key hints sit over the lower instruments.

![Airliner, fast jet and helicopter from the player camera](images/vehicles/flight-deck-views.jpg)
