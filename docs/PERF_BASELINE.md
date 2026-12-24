# Performance baseline

Measured 2026-12-24 on the production build (`npm run build`, `astro preview`) in headless
Chromium with SwiftShader, 12 s after the authored avatar was ready, default Town View,
from `window.__KAIRO__` (`drawCalls`, `triangles`, `geometries`, `textures`) and the sum of
response body sizes. Each figure is a single run, so animated objects move it slightly.
Frame rate is not recorded: a software renderer says nothing about real hardware.

"Before" is `main` at bd450ed. "After" is that commit with the drones removed.

| 1440x900 | Before | After |
| --- | ---: | ---: |
| Draw calls | 813 | 757 |
| Triangles | 428,426 | 370,634 |
| Geometries | 408 | 376 |
| Textures | 111 | 85 |
| Requests | 31 | 31 |
| Downloaded bytes | 43,356,837 | 43,012,194 |
| of which GLB | 41,319,812 | 40,975,492 |

| 390x844 | Before | After |
| --- | ---: | ---: |
| Draw calls | 781 | 768 |
| Triangles | 470,526 | 464,098 |
| Geometries | 443 | 432 |
| Textures | 132 | 132 |
| Requests | 35 | 35 |
| Downloaded bytes | 57,346,557 | 57,001,914 |
| of which GLB | 55,345,996 | 55,001,676 |

The desktop and phone runs do not finish loading the same set of models within the window,
so compare each viewport only with itself.

Smoke-test startup profile after the change (1920x1080, 4x CPU slowdown, 20 Mbps, 100 ms):
time to first playable 4.9 s cold and 1.5 s warm (median).
