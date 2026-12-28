# Terminal interior and headland: evidence

> **A snapshot from before the airport facilities were built.** It was published with commit `93f1a9d`
> (28 December 2026); the exact commit of the "Now" build was not written down at the time. Nothing below has been
> remeasured since. From `74c7fdf` on the upper floors became walkable, the escalators and lift began to run and the shops
> began to sell, so the lines below that say otherwise are out of date, and **the frame times, including the 56 ms at
> check-in, do not describe the airport as it is now**. For what is built today see
> [`AIRPORT_PLAN.md`](../../AIRPORT_PLAN.md) and the [facilities pictures](../airport-facilities/). The fleet, added in
> between, was measured on a laptop with Intel UHD graphics in [`PERF_BASELINE.md`](../../PERF_BASELINE.md). A laptop comparison
> of `main` with the finished redesign has not been done yet.

Before is `286d916` (the redesign before its interior was fitted out). All `played-*` pictures use the
game's own third-person camera, by `scripts/qa_airport_views.mjs`; `hills` is a free camera by the runway.
`played-hall` was taken before the travellers had finished loading, so it shows the hall without them.

## Against the interior brief (Concept 1, with the atrium and columns of Concept 5)

| Asked for | Here |
| --- | --- |
| Multi-level hall, timber slat vault, integrated lighting | Built; two upper floors, seen but not walkable |
| Glass atrium with daylight | Built: an oval opening under a glass dome, over a garden |
| Tall forked columns | Built |
| Check-in, queues, screens, overhead signs | Built: 23 numbered counters |
| Lounges, gate desks, windows over the apron | Built at all six gates |
| Cafés, shops, duty-free | Built as fronts with stock; nothing can be bought |
| Passengers, staff, luggage | About 170, a third of that on phones; they do not talk |
| Realistic reflections | **Partly.** The floor reflects a painted picture of the hall, not the hall itself. No bounced light or ambient occlusion |

Escalators and the lift are solid and do not run. Clothing edges on the travellers are ragged close up.

## Frame time, one laptop

Intel UHD graphics, 1920 x 1080, uncapped, production builds, fixed cameras. Each build ran twice in
mirrored order (main, before, now, now, before, main). Median frame, mean of the two runs, in ms.

| View | `main` | Before | Now | Draw calls, before to now | Triangles, before to now |
| --- | --- | --- | --- | --- | --- |
| Town | 58 | 63 | 49 | 979 to 857 | 1.25 M to 0.95 M |
| Hall | 41 | 52 | 44 | 546 to 447 | 1.00 M to 0.74 M |
| Check-in | 43 | 51 | 56 | 402 to 399 | 0.92 M to 0.79 M |
| Lounge | 39 | 38 | 40 | 331 to 311 | 0.75 M to 0.65 M |
| Gate | 41 | 48 | 38 | 524 to 490 | 0.93 M to 0.74 M |
| Forecourt | 50 | 48 | 50 | 549 to 549 | 1.04 M to 0.88 M |
| Runway and hills | 20 | 25 | 16 | 165 to 164 | 0.55 M to 0.46 M |

The laptop's own speed moved by 10 to 40% between runs of the same build, so small differences mean
nothing. **Check-in is slower than `main` by about a third.** Counts fell because town props are now drawn
by neighbourhood and residents more than 32 m away throw no shadow.

Memory after walking the airport: tab 781 MB and GPU process 1,272 MB, against 701 and 1,124 MB on `main`.

**Not measured: any phone, or any computer with a separate graphics card.**

## Open: an unexplained tab crash

In six uncapped measuring runs of this branch in a row (four recorded by the first comparison, both
before and after the interior; two repeats) the browser tab crashed. Two runs of `main` did not. Later
runs of the same builds did not crash, and no reason was captured. The laptop was later seen with 401 MB
of committable memory left with two copies open, so running out of memory is a possible cause, not a proven one.

## Checks

- 29 player walks (`scripts/qa_airport_walk.mjs`), 11 of them new, against the production build.
- `tests/airport-scene.test.mjs`: everyone stands and walks clear of what is solid; the headland is clear
  of the flight paths. The airport alone is 102 meshes (26 cast shadows) and 214,792 triangles; the
  limit was raised from 200,000 to 230,000.
