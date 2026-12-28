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
