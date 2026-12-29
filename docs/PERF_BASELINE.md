# Performance baseline

Measured 2026-12-24 on the production build (`npm run build`, `astro preview`) in headless
Chromium with SwiftShader, from `window.__KAIRO__` (`drawCalls`, `triangles`, `textures`).
"Before" is `main` at bd450ed. "After" is Phase 0: drones and helipad removed. Each figure
is a single run. Frame rate is not recorded: a software renderer says nothing about real
hardware.

## At the first playable frame

Sampled when `window.__KAIRO_STARTUP__` appears, with a seeded save in each mode. Bytes are
its `transferBytes` (everything fetched before first play). The scene is still filling in at
this point, so draw calls and triangles swing with load timing (see 390x844 Town View);
use the settled figures below to compare geometry.

| Viewport, mode | Draw calls | Triangles | Textures | Bytes |
| --- | ---: | ---: | ---: | ---: |
| 1440x900 Town, before | 512 | 100,870 | 8 | 17,440,242 |
| 1440x900 Town, after | 561 | 103,310 | 8 | 17,077,378 |
| 1440x900 Adventure, before | 371 | 83,626 | 7 | 17,440,242 |
| 1440x900 Adventure, after | 345 | 79,066 | 6 | 17,077,378 |
| 390x844 Town, before | 432 | 65,398 | 7 | 17,440,242 |
| 390x844 Town, after | 492 | 92,038 | 7 | 17,077,378 |
| 390x844 Adventure, before | 321 | 78,370 | 6 | 17,440,242 |
| 390x844 Adventure, after | 311 | 76,158 | 6 | 17,077,378 |

## Settled Town View

12 s after the authored avatar was ready. Bytes are the sum of response bodies. The desktop
and phone runs do not finish loading the same models in that window, so compare each
viewport only with itself.

| 1440x900 | Before | After |
| --- | ---: | ---: |
| Draw calls | 813 | 799 |
| Triangles | 428,426 | 421,794 |
| Textures | 111 | 111 |
| Downloaded bytes | 43,356,837 | 42,993,898 |
| of which GLB | 41,319,812 | 40,957,236 |

| 390x844 | Before | After |
| --- | ---: | ---: |
| Draw calls | 781 | 765 |
| Triangles | 470,526 | 463,726 |
| Textures | 132 | 132 |
| Downloaded bytes | 57,346,557 | 56,983,618 |
| of which GLB | 55,345,996 | 54,983,420 |

Smoke-test startup profile after the change (1920x1080, 4x CPU slowdown, 20 Mbps, 100 ms):
time to first playable 4.9 s cold and 1.6 s warm (median).

## Cold start: physics loaded after the first frame (2026-12-26)

Smoke-test startup profile (same settings as above), five cold boots per build on the same
machine. Rapier now downloads after the first frame instead of beside the city models, and
the north quarter's kit downloads beside them instead of after.

| Time to first playable, cold | Before (main 2a365f6) | After |
| --- | ---: | ---: |
| Runs (ms) | 5169, 5110, 5073, 5083, 5077 | 4246, 4130, 4156, 4155, 4143 |
| Bytes before first play | 6,252,790 | 4,608,871 |

For about a second after entry (on this profile) the explorer walks on the navigation
collision only, and ragdoll input is ignored.

## Cold start: downloads requested before the world is built (2026-12-27)

Same smoke-test profile, ten cold boots per build on one cloud machine (SwiftShader, so only
compare rows with each other). The city, quarter kit and character requests now go out before
the code-built world is constructed, so they arrive while the main thread is busy.

| Time to first playable, cold | p50 | p75 |
| --- | ---: | ---: |
| Before rail, crowd and airport (e0ba5a9) | 5857 ms | 5867 ms |
| Main before this change (a0b6834) | 5003 ms | 5021 ms |
| After | 4455 ms | 4467 ms |

CI runners differ far more than that: the same code measured a p75 of 5344 ms in one run and
7925 ms in another (runs 52051265291 and 52055159361).

## Boardable fleet (2026-12-28)

Production builds of 93f1a9d (before) and of this change, measured one after the other on one laptop with Intel UHD
Graphics, 1920x1080, frame rate uncapped, median of 160 frames from fixed cameras. No graphics card or phone was measured.

| Place | Before, median / p95 (ms) | After, median / p95 (ms) | Draw calls | Triangles, after |
| --- | ---: | ---: | --- | ---: |
| Town | 30.7 / 34.4 | 31.6 / 36.2 | 872 to 883 | 965,226 |
| Check-in | 25.6 / 30.8 | 26.1 / 31.2 | 354 to 370 | 741,401 |
| Lounge | 25.2 / 33.9 | 25.4 / 34.4 | 312 to 350 | 661,574 |
| Gates | 27.1 / 42.9 | 27.8 / 43.6 | 531 to 553 | 767,347 |
| Forecourt | 32.3 / 52 | 31.3 / 51.4 | 546 to 579 | 898,576 |
| Runway | 13.8 / 15.9 | 14 / 17.1 | 159 to 184 | 460,523 |
| East apron | 31.1 / 48.3 | 29.4 / 48.4 | 605 to 646 | 958,176 |
| Air wing apron (new) | 10.7 / 14.7 | 12.5 / 16.1 | 102 to 196 | 258,420 |
| Inside a hangar (new) | 10.7 / 13 | 13.1 / 16.1 | 109 to 177 | 263,680 |
| Heliport (new) | 20.5 / 34.9 | 23.7 / 27.7 | 1305 to 1423 | 1,065,175 |
| Over the airport, 110 m up | 39.7 / 56.7 | 41.8 / 58.7 | 1428 to 1545 | 1,427,234 |

One run each; an earlier pair of runs differed from these by up to 4 ms in the median.

Memory over 1800 frames at the air wing, drawn at the browser's own pace: page 748 to 662 MB, graphics process 690 to
659 MB. Drawn without ever giving way to the browser, the graphics process grew from 689 to 803 MB, and two tabs driven
that way crashed; tools that step the game must pause between frames, as `scripts/qa_fleet.mjs` does.

### Memory growth in the airport facilities check (2026-12-28)

`scripts/qa_airport_facilities.mjs` crashed or ran out of time in some runs on a 16 GB cloud machine with software
drawing. Playwright's default headless shell was the main cause: while a slow frame blocked the page, the shell's browser
process ran about 140,000 to 190,000 "synthesize mouse move" tasks in some 6 seconds, with or without the script using
the mouse. The JavaScript heap stayed level while the page's memory outside it grew. In full Chromium
(`channel: 'chromium'`) a trace of the same steps showed no such tasks.

| Browser | Runs | Time | Page, peak | Browser process, peak |
| --- | ---: | ---: | ---: | ---: |
| Headless shell | 1 | about 230 s | about 2,780 MB | about 1,140 MB |
| Full Chromium | 4 | 55 to 59 s | 1,045 to 1,197 MB | 216 to 219 MB |

These are sampled every 2 s and measured on the build that also holds the hill and cab fixes. They say nothing about the
tab crash on the laptop described in `docs/images/airport-interior/README.md`, whose cause is still unknown.
