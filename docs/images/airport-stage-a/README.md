# Airport stage A: gate C terminal bay

Before is `main` at `5938a5a`; after is this change. Both were built with the same local,
uncommitted camera hook and shot in headless Chromium (**SwiftShader, a software renderer**), sunny,
about 10:00 in game. No frame rate or frame time can be read from these.

- `*-aerial-3q`, `*-gate-apron-eye`, `*-bridge-door`: **diagnostic** camera, HUD hidden.
- `*-as-played-*`: the normal third-person camera and HUD, with its orbit angle set to the same
  value on both sides.

The owner's reference images are not available here, so nothing is compared with them.

## Whole-scene counts (town included)

| View | Draw calls | Triangles | Textures |
| --- | --- | --- | --- |
| Desktop aerial | 438 → 486 | 270,804 → 278,874 | 66 → 74 |
| Desktop gate apron | 1,127 → 1,174 | 399,926 → 407,994 | 67 → 74 |
| Desktop bridge door | 841 → 887 | 354,342 → 362,408 | 73 → 81 |
| Desktop as played, bay | 341 → 381 | 219,704 → 227,098 | 59 → 73 |
| Desktop as played, apron | 573 → 603 | 330,102 → 335,366 | 63 → 70 |
| Mobile aerial | 262 → 309 | 220,518 → 228,624 | 49 → 54 |
| Mobile gate apron | 328 → 373 | 247,130 → 255,222 | 43 → 52 |
| Mobile as played, bay | 218 → 253 | 210,142 → 217,184 | 46 → 39 |

The full sets are in `metrics-before.json` and `metrics-after.json`. Draw calls rise by 30 to 48,
more than the 20 first budgeted: 27 meshes, plus the shadow pass over the upright ones.

## Cost

- **Airport only:** 27 meshes, 4,678 triangles, at most 6 textures drawn at run time. By
  calculation, about 8 MB of GPU memory on desktop (512 px) and 2 MB on phones (256 px); not
  measured on a GPU.
- **Download:** no new asset. Built JavaScript grows by about 4 KB gzipped.
- **Start-up:** the bay is built after the airliner model arrives, taking about 26 ms in headless
  Chromium on this machine. Smoke test cold first playable p75: 5,026 ms on `main`, 4,850 ms here
  (one run each, so read it as no change).
- **Loading is not distance-gated**, on `main` or here.
- **Real-device p95 frame time: not measured.**
