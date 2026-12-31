# The Curse of Kallara: acceptance audit, 31 December 2026

- Audited: `kallara_architecture_audit` at `35047601dd59ddda184e3de193a55c6af596a53e`
- Fixed on: `claude/kallara-acceptance-audit`; tested game code is `db9f66e9e7fe9d0bce840b0199ca307f60c3a890`
- Not merged and not deployed

**Verdict: the core loop is playable, but the mode is not ready to accept.** No desktop GPU was available, so frame rate is
unmeasured. The items under "Still open" also need the owner's decision.

## How it was tested

| Check | Result |
| :--- | :--- |
| `npm test` | 42 of 42 pass (it ran only 7 of them before) |
| Strict type check of `src/game/kallara` (this branch has no `typecheck` script) | 0 errors |
| `npm run build` | passes |
| `npm run test:smoke` (main KAIRO game) | passes |
| `npm run test:kallara` (Kallara in Chrome 159) | 49 of 49 checks pass, 0 console errors, 0 failed requests |

The in-game run uses real key presses and mouse clicks for most actions. The clock is stepped by hand, enemies and the player
are sometimes moved into position, and materials for building are given to the pack. It uses the llvmpipe software renderer.
Screenshots and the video are captures of the running game.

## Critical and major defects found and fixed

| # | Severity | Defect at `3504760` | Now |
| :-- | :-- | :--- | :--- |
| 1 | Critical | Inhabitants never moved or animated: `CannibalAIDirector.update()` was not called | Patrol, hear, investigate, call others, search, attack, retreat, die |
| 2 | Critical | All eight recipes built the same shelter, using logs | Shelter, campfire, wall and log holder each have a model, stages, collision and a use; the other four are marked "not available yet" |
| 3 | Critical | Structures were lost on reload | Structures, partial progress, stored logs, felled trees, drops and fires are saved |
| 4 | Critical | Death had no screen and no way back, and a save made then stayed dead | Death screen, respawn, and old dead saves recover |
| 5 | Major | No shadows near the player: the sun's shadow area was fixed at the map centre, 1.5 km away | The shadow area follows the player |
| 6 | Major | Only one stick and one stone existed, so a campfire could not be built | 30 sticks and 24 stones on the beach |
| 7 | Major | Pickups came back on every reload, giving unlimited supplies | Collected items stay collected |
| 8 | Major | Blueprints could overlap each other and trees | Refused, with the reason shown |
| 9 | Major | A felled tree stayed standing | It falls and leaves a stump and three logs |
| 10 | Major | Only 18 trees were solid; wrecks, camps and rocks were not | All are solid |
| 11 | Major | Two camps and the patrol stood in the sea | Moved to dry land |
| 12 | Major | The FPS display was calculated from script time and ignored the GPU | Uses the time between frames |
| 13 | Major | `grass.glb` came from a repository that the provenance file says must not be used; it also drew as black slabs | Removed and replaced with original grass |
| 14 | Major | Characters were 1.3 m tall beside a 1.7 m eye height | 1.8 m |
| 15 | Major | The player could walk along the sea bed | Stopped at 1 m depth |

Also fixed: the primitive cylinder enemy, a compass stuck on north, unstyled inventory buttons, a mast floating above the
shipwreck, shimmering leaves, the cut forearm in the axe swing, repeated actions while holding a key, keys stuck after
switching windows, faster diagonal walking, and GPU memory kept after leaving the mode.

The "174 FPS" recorded for `3504760` came from defect 12 (1000 / 5.74 ms of script time). It is not a frame rate.

## Performance

**Frame rate and frame-time percentiles are not measured.** The software renderer took 2 to 12 seconds a frame. Its raw numbers
are in `evidence/kallara/results.json` and say nothing about a real computer.

These values do not depend on the GPU:

| Scene | Draw calls | Triangles | Script per frame | Physics | AI | JS memory |
| :--- | --: | --: | --: | --: | --: | --: |
| Spawn | 194 | 1.10 M | 4.6 to 5.0 ms | 0.2 to 0.9 ms | 0.7 ms | 99 to 109 MB |
| Inland forest | 92 | 3.07 M | 2.8 to 6.8 ms | 1.9 to 2.8 ms | 0.4 ms | 105 to 117 MB |
| Enemy encounter | 141 | 1.25 M | 4.6 to 5.4 ms | 0.5 ms | 1.0 to 2.4 ms | 75 to 104 MB |
| 12 structures | 291 to 299 | 0.56 M | 3.9 to 4.5 ms | 0.3 to 0.6 ms | 0.5 to 1.3 ms | 79 to 128 MB |

Script times come from 2 to 6 frames on a shared two-core machine, so read them as rough.

- Before the fixes: spawn 83 calls and 1.09 M triangles; inland forest 3.74 M triangles.
- Crossing into new terrain costs 9 to 10 ms of script on average and 18 ms at worst, which can drop a frame.
- Download is 19.5 MB. The character model `male.glb` is 11.2 MB of it.
- Leaving the mode frees 150 of 153 geometries and every texture.

To measure frame rate on the laptop:

```bash
git fetch origin && git switch claude/kallara-acceptance-audit
npm ci --ignore-scripts && npm run build
DISPLAY=:0 node scripts/qa_kallara.mjs --gpu --only=perf
```

It tests 1920x1080 and 1280x720 and writes `evidence/kallara/results-gpu-perf.json`.

## Still open

**Major**
1. Frame rate on a real GPU. The inland forest, at 3 million triangles, is the likely bottleneck.
2. There is no Jolt. `KallaraPhysics.ts` uses Rapier, and `JOLT_VS_RAPIER_REPORT.md` recommends keeping it. Nothing was changed here.
3. The inhabitants reuse the player's city model, recoloured with ash-grey skin. They need their own model, clothing, weapons and attack animation.
4. The aircraft wreck is 1.36 km from the start, although the story opens with the crash. The opening sequence is written but not connected.
5. Nothing in KAIRO links to `/kallara/`.
6. The branch started from an old `main`, now more than 500 commits behind. A trial merge conflicts only in the scripts of `package.json`.
7. No touch controls, so it cannot be played on a phone.

**Minor**
- Trees are about 60 m tall with trunks nearly 4 m thick, one shape repeated. Their canopy keeps most of the beach in shade.
- Hands and axe are low-detail, and the left hand does not move. Pickups, huts and thatch are simple shapes.
- Raindrops and embers are square. Night has no moon or stars.
- A loose spar still leans in the air beside the shipwreck.
- Only 3 of 5 inhabitant types appear, their camps are unguarded, and they return after a reload.
- No cooking, sleeping or boiling water; fires need no fuel; a blueprint cannot be removed; the day counter does not advance.
- Saving is manual (the Save or Exit button).

## Evidence

`evidence/kallara/`: 32 screenshots from the final run, `encounter.mp4` (10 seconds), `results.json`, and `before/` with the same game at `3504760`.
