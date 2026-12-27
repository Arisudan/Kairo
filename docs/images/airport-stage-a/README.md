# Airport stage A: gate C terminal bay

**The pictures and counts below, down to "Collision", are of the first version (`7e4af04`), with a flat
roof. The current bay is in the next section.**

## Now: compared with the owner's Concept 5 reference

`concept-5/<view>-1-main.jpg`, `-2-first-version.jpg` and `-3-now.jpg` show `main` (`55b833b`), the
first version and this one from the same **diagnostic** cameras (`eye`, `front`, `aerial`, `bridge`),
in a headed browser. They are not views a player gets. No new player-camera or phone views were taken.

| Reference | Now |
| --- | --- |
| Curved roof with a broad canopy | One arched shell, 52 m long, reaching up to 8.4 m past the glass, with a pale edge |
| Timber underside with small lamps | Timber boards drawn in code, with set-in lamps |
| Pale forked columns | Two, tapered, each with two arms to the canopy and one back to the wall |
| Tall dark glass, warm inside | Darker glass, a white band at first-floor level, lit back wall, rows of lamps |
| People, plants and shops behind the glass | **Not done.** A gallery and lamps only |
| Detailed white and blue aircraft | **Not here.** White and blue is in PR #158; the shape is unchanged |
| Detailed ground vehicles | **Not done.** Still simple shapes |

Cost, from `tests/terminal-bay.test.mjs`: 14 meshes, 4 of them drawn again for shadows, so 18 draws
against a limit of 20; 5,472 triangles before the shadow pass. One more texture than before (timber),
so five on desktop and four on phones, against a limit of six. Frame time was not measured.

The bridge's wheeled column no longer moves when the bridge draws back, so it stays inside its
collision box.

## First version

Before is `main` at `5938a5a`; after is this change. Both were built with the same local,
uncommitted camera hook and shot in headless Chromium (**SwiftShader, a software renderer**), sunny,
about 10:00 in game. No frame rate or frame time can be read from these.

- `*-aerial-3q`, `*-gate-apron-eye`, `*-bridge-door`: **diagnostic** camera, HUD hidden.
- `*-as-played-*`: the normal third-person camera and HUD, with its orbit angle set to the same
  value on both sides. `as-played-gate` is the hero view: facade and docked bridge together.

The owner's reference was not available for this version, so nothing was compared with it.

## Whole-scene counts (town included)

| View | Draw calls | Triangles |
| --- | --- | --- |
| desktop aerial-3q | 438 → 452 (+14) | 270,756 → 278,448 |
| desktop gate-apron-eye | 1,139 → 1,152 (+13) | 399,942 → 407,632 |
| desktop bridge-door | 840 → 857 (+17) | 354,350 → 362,058 |
| desktop as-played-gate | 1,089 → 1,102 (+13) | 374,180 → 381,832 |
| desktop as-played-bay | 342 → 354 (+12) | 219,716 → 227,076 |
| desktop as-played-apron | 563 → 576 (+13) | 305,438 → 335,070 |
| mobile aerial-3q | 262 → 276 (+14) | 220,566 → 228,258 |
| mobile gate-apron-eye | 340 → 353 (+13) | 247,146 → 254,884 |
| mobile bridge-door | 262 → 277 (+15) | 220,530 → 228,282 |
| mobile as-played-gate | 259 → 273 (+14) | 255,988 → 263,632 |
| mobile as-played-bay | 218 → 228 (+10) | 210,038 → 216,940 |
| mobile as-played-apron | 252 → 265 (+13) | 217,056 → 223,956 |

The budget at the gate is +20 draw calls and +10,000 triangles. Texture counts are in the
`metrics-*.json` files; see below for why they are not a measure of the bay.

`desktop as-played-apron` shows about 30,000 more triangles, above the budget. The bay alone is
7,880; in that view `main` itself measured between 305,000 and 330,000 across runs, as aircraft and
traffic move.

## What the bay costs

Measured by hiding the bay in the same frame (aerial view, desktop and phone alike):
**15 draw calls and 7,880 triangles**. That is 12 meshes with 4,728 triangles, plus the shadow pass
drawing the 3 metal meshes a second time (3 draws, 3,152 triangles).

Textures the bay creates, all drawn in `TerminalBay.ts`:

| Texture | Desktop | Phone |
| --- | --- | --- |
| Concrete joints and stains | 512 × 512 | 256 × 256 |
| Metal seams | 512 × 512 | 256 × 256 |
| Sky for reflections | 256 × 128 | none |
| Soft contact shadow | 64 × 64 | 64 × 64 |

Four on desktop, three on phones, against a limit of six. Three.js also makes one prefiltered copy
of the sky on the GPU. By calculation this is under 4 MB on desktop and 1 MB on phones. The
renderer's own texture count is for the whole scene and moves by ten or more between runs of the
same build, as models and signs load, so it cannot audit the bay.

## Other costs

- **Download:** no new asset. Built JavaScript grows by about 4 KB gzipped.
- **Start-up:** the bay is built after the airliner model arrives. It took about 26 ms in headless
  Chromium on this machine (measured on the first version, which drew more textures). Smoke test
  cold first playable p75: 5,134 ms here (4,850 ms on the first version) against 5,026 ms on `main`,
  one run each, so within the 5 % limit and within run-to-run spread.
- **Loading is not distance-gated**, on `main` or here.
- **Real-device p95 frame time: not measured.**

## Collision

`node scripts/qa_airport_bay.mjs` walks the player, in a real browser, into the glazed wall from both
sides, a bay column, a gate portal post, the bridge rotunda and the drive column, and along the open
road as a control. All seven behave on this branch. The facade is blocked by the terminal's existing
wall solid; the columns, portal posts and bridge columns have their own. The tunnel and cab are
overhead.
