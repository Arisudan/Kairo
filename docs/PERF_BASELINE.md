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

## Intel UHD, airport branch against main (2026-12-28)

Chromium 153.0.8010.12, ANGLE Intel UHD Graphics (0x46A3) on Direct3D 11, 1920x1080, frame cap off, identical camera per view. main is 55b833b, airport is afd38ed. Four runs each in mirrored order (main, airport, airport, main, main, airport, airport, main); all eight finished with no crash and no page error. Figures are the median of the four runs.

| View | main p50 / p95 ms | airport p50 / p95 ms | main p50 range | airport p50 range | calls main / airport | triangles main / airport |
|---|---|---|---|---|---|---|
| town | 62.9 / 89.1 | 55.8 / 83 | 32.7–67.3 | 33.2–58.4 | 957 / 880.5 | 1195338 / 962728 |
| hall | 48.2 / 67.7 | 48.5 / 82.3 | 25–48.9 | 32.6–65.5 | 528.5 / 534.5 | 851580 / 897340 |
| checkin | 42.5 / 63.6 | 54 / 86 | 21.1–47.8 | 50.2–93.1 | 357.5 / 419.5 | 818564 / 797627 |
| lounge | 32.2 / 44.8 | 49.5 / 100 | 22.7–40.6 | 44–97 | 339 / 388 | 572846 / 703124 |
| gate | 36.8 / 53.1 | 52 / 86.4 | 21–41.1 | 47.9–65.2 | 621 / 587.5 | 756844 / 775330.5 |
| forecourt | 52.3 / 86.3 | 59.9 / 97.8 | 48.1–79.1 | 48.5–62.7 | 630 / 623 | 884970 / 869753.5 |
| runway | 21.1 / 41.2 | 24.5 / 46.5 | 13–22.1 | 24–33.1 | 161 / 211 | 443086 / 482827 |
| upper-floor | 47.9 / 91.3 | 58.3 / 80.5 | 42.5–49.8 | 57.1–63.6 | 479 / 468 | 794714 / 862757 |
| departures-deck | 47.5 / 78.7 | 60.7 / 83.8 | 32.3–81.7 | 51.9–67 | 558 / 540.5 | 884246 / 905488.5 |

Graphics process private memory, median: main 1113 MB, airport 1287 MB. Page process: main 708 MB, airport 683 MB.

Read with care: the spread between runs is large (see the ranges; main alone varies by about two to one), type checks and tests ran on the same laptop during some later runs, and nothing else was closed. The airport branch was slower in the check-in, lounge, gate, upper-floor and departures-deck views in the medians; the cause has not been investigated. The six crashes seen earlier on the airport branch did not recur, which does not show they are fixed.

## Metro line M1 (2026-12-28)

`main` at 55b833b against the metro branch, production builds, headless Chromium with SwiftShader,
1280x720, one run each, the same held camera at 13:00. Draw calls and triangles vary a little with
the crowd and traffic in view. No frame rate is given: this is a software renderer.

| View | Draw calls, before | After | Triangles, before | After |
| --- | ---: | ---: | ---: | ---: |
| Start | 618 | 671 | 421,850 | 526,546 |
| Central District station | 804 | 997 | 375,830 | 612,262 |
| Sea bridge | 209 | 259 | 193,048 | 246,064 |
| Island terminal | 212 | 303 | 200,288 | 258,856 |
| City ring | 1,021 | 1,135 | 981,180 | 733,692 |
| Town | 1,758 | 1,879 | 1,381,880 | 1,400,208 |

The ring view's fall in triangles was not investigated.
