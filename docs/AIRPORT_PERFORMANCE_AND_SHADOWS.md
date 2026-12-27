# Airport performance baseline and shadow proposal

Fills two gaps left by the airport visual audit (PR #153): measurements on a real GPU, and the
shadow distance. Screenshots, the gap list and the stages are in that audit and are not repeated
here. No game code is changed.

The comparison with the owner's reference is in `AIRPORT_REFERENCE_COMPARISON.md`.

## How it was measured

2026-12-27, `main` at `55b833b`, production build, headed Chromium at 1920 × 1080 on a laptop with
**Intel UHD Graphics** (Direct3D 11), frame rate uncapped, Adventure Mode, default quality. A
temporary hook, not committed, set the camera for the diagnostic views and the width of the shadow
box. `gate-as-played` is the player's own camera; the other three are diagnostic angles.

Limits: one laptop, one pass of 300 frames per setting, no phone. Several medians sit near 16 or
31 ms, so differences of a few milliseconds are noise. The raw figures are in
`images/airport-performance/metrics.json`, keyed by half the box width.

## Baseline, whole scene

| View | Median frame | p95 frame | Draw calls | Triangles |
| --- | --- | --- | --- | --- |
| Gate, as played | 20.9 ms | 23.5 ms | 389 | 535,118 |
| Apron, three-quarter | 31.6 ms | 50.4 ms | 578 | 739,486 |
| Runway | 20.4 ms | 44.2 ms | 350 | 629,214 |
| Aerial | 31.8 ms | 49.9 ms | 731 | 814,796 |

The audit proposes a p95 of 16.7 ms on desktop. **This laptop misses that in every view before any
new art is added.** Either the target names a stronger reference machine, or frame time has to come
down first.

| | Measured |
| --- | --- |
| Download, live site, empty cache, settled | 26.4 MB in 58 requests (3 of 3 runs) |
| Extra download on going to the airport | 0: nothing is gated by distance |
| Playable after opening the page, live site | 4.0 to 5.1 s (5 runs, one connection) |
| Texture memory, whole scene, estimated uncompressed | 191 MB in 117 textures |
| Texture memory, `Airfield` group, same estimate | 17.6 MB in 25 textures |
| Geometry memory, whole scene / `Airfield` group | 28 MB / 0.3 MB |

Six character and resident models are 22.2 MB of the 26.4 MB. The airport is not what makes the
download large. The `Airfield` group holds aircraft, vehicles and dressing; the terminal and paving
are merged with the other districts and were not separated. Texture figures count material textures
at four bytes a pixel, with mipmaps where generated; render targets are left out.

## Shadows

One 2048 map (1024 on phones) covers a 100 m box around the point the camera looks at. The airfield
is 1,400 m long, so aircraft two stands away have no shadow and seem to float.

Same map, wider box:

| Box | Ground per texel | Gate median / p95 | Gate draw calls | Apron median / p95 | Apron draw calls |
| --- | --- | --- | --- | --- | --- |
| Off | - | 9.7 / 12.7 ms | 247 | 16.8 / 40.6 ms | 447 |
| 100 m (now) | 5 cm | 20.9 / 23.5 ms | 389 | 31.6 / 50.4 ms | 578 |
| 400 m | 20 cm | 22.0 / 24.6 ms | 587 | 31.8 / 48.6 ms | 881 |
| 1,000 m | 49 cm | 23.8 / 31.1 ms | 829 | 33.2 / 49.3 ms | 1,088 |

| Box | Runway median / p95 | Runway draw calls | Aerial median / p95 | Aerial draw calls |
| --- | --- | --- | --- | --- |
| Off | 10.3 / 13.3 ms | 98 | 18.7 / 34.9 ms | 585 |
| 100 m (now) | 20.4 / 44.2 ms | 350 | 31.8 / 49.9 ms | 731 |
| 400 m | 18.0 / 41.4 ms | 448 | 26.4 / 31.7 ms | 1,008 |
| 1,000 m | 31.3 / 48.1 ms | 1,164 | 31.9 / 49.3 ms | 1,185 |

- **Having shadows at all costs 10 to 15 ms at the median in all four views** with today's box. Soft
  filtering on every lit pixel is a likely cause; that has not been isolated.
- **What widening costs depends on the view.** Going to 400 m, the median rose by 1.1 ms at the gate
  and 0.2 ms at the apron, and fell in the other two, which can only be noise. Going to 1,000 m cost
  2.9 ms at the gate and **10.9 ms on the runway (20.4 to 31.3 ms)**, where draw calls went from 350
  to 1,164. With one pass per setting, 400 m needs repeated runs before it is adopted.
- **400 m grounds all six stands** (`apron-3q-400m.jpg` against `apron-3q-100m.jpg`).
- **1,000 m is not usable:** striping on the terminal walls and floor, and the player's shadow
  becomes a smudge (`gate-as-played-1000m.jpg`). Covering the runway with one map would be worse.

### Proposal

1. **Keep the 100 m map near the player, and widen it to 400 m only when the camera is high** (rides,
   flights, zoomed out). It is a few lines, and it changes nothing for a player on foot.
2. **Beyond the map, draw projected shadows for the airfield.** The sun's direction is fixed in
   `GameEngine.ts` and the airfield is flat, so a shadow is the object flattened onto the ground along
   that direction: right in shape at any distance, with no shadow map. Aircraft (2,492 triangles
   each) can be instanced; the terminal, tower and hangars never move and can be one mesh built once.
   Expected cost is under 10 draw calls and 30,000 triangles. **This is an estimate; no prototype
   exists.** It must fade out inside the real map so shadows do not double, fade at night, and not
   darken twice where two overlap.
3. **Separately, try a cheaper filter** (`PCFShadowMap` in place of `PCFSoftShadowMap`) and compare
   frame time and looks. If filtering is the cost, this is the largest saving available.

Cascaded shadow maps are the usual answer, but they add a shadow pass per cascade and more sampling
per pixel, and both look costly in the figures above. Worth trying only if 1 and 2 leave a
visible seam.

## Stage A acceptance, in numbers

Proposed for the one-bay slice, on this laptop with the same script, before and after in one sitting:

| | Limit |
| --- | --- |
| Gate as played, median and p95 frame | no more than 10 % over the parent commit |
| Draw calls at the gate | +20 |
| Triangles at the gate | +10,000 |
| New generated textures | 6, and 16 MB of texture memory |
| New download before first playable | 0 |
| CI cold load, p75 | under 8 s, and no more than 5 % over the parent, over 3 runs |

The visual checks are those in the audit: paved apron, bridge docked at the aircraft door, no blank
slab roof, same-angle shots before and after. The gate prompt, collision, an Adventure Mode save
reloading and the Port Westerly freight duty must still work.

Shadow work is its own pull request, not part of Stage A, so that each cost can be seen.
