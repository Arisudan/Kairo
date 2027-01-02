# Airport stage A: gate C terminal bay

Everything here is of the code at `95c34da`, against `main` at `55b833b`.

## Screenshots

Both sides were built with the same local, uncommitted camera hook and shot in headless Chromium
(**SwiftShader, a software renderer**), sunny, about 10:00 in game. No frame rate or frame time can
be read from these.

- **Player camera:** `*-as-played-*-before/after.png`, the normal third-person camera and HUD with its
  orbit angle set to the same value on both sides. `as-played-gate` is the hero view (facade and
  docked bridge together), desktop and phone.
- **Diagnostic:** `*-aerial-3q`, `*-gate-apron-eye`, `*-bridge-door`, and the `concept-5/` folder
  (`main`, first version, now). Fixed cameras a player does not get, HUD hidden.

## Against the owner's Concept 5 reference

Compared by eye with the reference image (`references/airport-concept-5-owner-reference.png` on the
project's Crosswalk, not copied into the repository). Its gate, front and jet bridge panels are the
ones this slice covers.

| Reference | Now | Verdict |
| --- | --- | --- |
| Curved roof with a broad canopy | One arched shell over one bay, pale edge | Partial: one arch, not the run of waves |
| Timber underside with small lamps | Timber boards drawn in code, set-in lamps | Matched in kind; flatter, with no warm glow |
| Pale forked columns | Two forked columns | Matched in kind; thinner detail |
| Tall glass wall with floors behind | Tall mullioned glass, one first-floor band | Partial: darker and more uniform, little depth |
| Warm lit interior, people, shops, plants | A gallery and lamps | **Missing** |
| Glazed jet bridge on a wheeled column | Rotunda, two tunnel sections, wheeled column, bellows | Partial: no truss diagonals, stairs or green glass |
| White and blue detailed airliner | The existing low-poly airliner | **Missing**, not in this slice (livery is PR #158) |
| Detailed tugs, carts and loaders | The existing box vehicles | **Missing**, not in this slice |
| Weathered apron with many markings | Joints, stains, tyre tracks, safety line, hatching | Partial |
| Low golden light, reflections | The game's flat daylight | **Missing**, not in this slice |
| Name on the facade, control tower, trees, hills | Unchanged from `main` | Out of this slice |
| Multiple gates, full terminal, interior, runway | Unchanged | Out of this slice |

It is recognisably the same design idea, and it is not yet close to the reference's realism.

## Whole-scene counts (town included)

| View | Draw calls | Triangles |
| --- | --- | --- |
| desktop aerial-3q | 438 → 455 (+17) | 270,756 → 279,916 (+9,160) |
| desktop gate-apron-eye | 1,139 → 1,143 (+4) | 399,942 → 384,412 (-15,530) |
| desktop bridge-door | 842 → 858 (+16) | 354,354 → 363,474 (+9,120) |
| desktop as-played-gate | 1,089 → 1,105 (+16) | 374,180 → 383,300 (+9,120) |
| desktop as-played-bay | 341 → 355 (+14) | 219,704 → 228,292 (+8,588) |
| desktop as-played-apron | 563 → 576 (+13) | 305,438 → 313,954 (+8,516) |
| mobile aerial-3q | 262 → 279 (+17) | 220,566 → 229,726 (+9,160) |
| mobile gate-apron-eye | 340 → 356 (+16) | 247,194 → 256,304 (+9,110) |
| mobile bridge-door | 262 → 279 (+17) | 220,578 → 229,738 (+9,160) |
| mobile as-played-gate | 259 → 276 (+17) | 255,988 → 265,148 (+9,160) |
| mobile as-played-bay | 219 → 229 (+10) | 210,154 → 218,600 (+8,446) |
| mobile as-played-apron | 253 → 266 (+13) | 217,068 → 225,760 (+8,692) |

The gate budget is +20 draw calls and +10,000 triangles. Views with a smaller or negative triangle
difference include movement elsewhere in the scene (aircraft, traffic), so they are not the bay's
cost. Full counts are in `metrics-before.json` and `metrics-after.json`.

## The bay alone

Measured by hiding the bay in the same frame (phone views and desktop aerial): **18 draw calls and
about 9,300 triangles**. That is 14 meshes with 5,472 triangles, plus the shadow pass drawing 4 of
them again. The triangle figure is close to the 10,000 limit.

Textures the bay creates, all drawn in `TerminalBay.ts`: concrete, metal seams and timber
(512 × 512, 256 on phones), a soft shadow (64 × 64), and on desktop a sky for reflections
(256 × 128). Five on desktop and four on phones, against a limit of six. The renderer's texture count
is for the whole scene and varies between runs, so it cannot audit the bay.

## Collision

`node scripts/qa_airport_bay.mjs` against `npm run preview` of a clean build. Seven walks in a real
browser; the output is in [`qa-walk.log`](qa-walk.log). CI does not run this script on this branch.

## Start-up

Smoke test cold first playable, p75, one run each, alternating on one machine:

| Run | `main` | This branch |
| --- | --- | --- |
| 1 | 5,838 ms | 6,198 ms |
| 2 | 6,174 ms | 5,117 ms |
| 3 | 5,143 ms | not finished |

An earlier pair was 5,026 ms and 5,333 ms. The same build varies by about 1,000 ms between runs, so
these cannot confirm or rule out the 5 % limit. No asset is added to the download.

## Not measured

- **Real-device p95 frame time.**
- Loading is not distance-gated, on `main` or here.
