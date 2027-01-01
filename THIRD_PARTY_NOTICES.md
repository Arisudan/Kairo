# Third-Party Notices and Attribution

This project uses open-source Blender tools and assets during offline 3D character authoring. None of the Blender add-ons or Python scripts are bundled into or executed by the browser runtime; only exported `.glb` assets (meshes, deform skeletons, materials, and baked keyframe animation clips) are served in `public/models/`.

## 1. MPFB2 (MakeHuman Plugin For Blender 2)

- **Repository**: https://github.com/makehumancommunity/mpfb2
- **Version used**: `2.0.18` (Blender 4.2 Extension)
- **Source Code License**: GNU General Public License v3.0 (GPLv3), Copyright (C) 2001-2021 MakeHuman Team (www.makehumancommunity.org).
- **Bundled Assets License**: CC0 1.0 Universal (base mesh, proxies, targets, modifiers, rigs, poses, and textures).
- **Output Notice**: Per Section D of MPFB2's `LICENSE.md`, exported 3D models, renderings, and saved model files produced via MPFB2 are treated as user output with no restrictions imposed by the MakeHuman team.

## 2. Better Ragdoll

- **Repository**: https://github.com/Volko61/better-ragdoll
- **License**: GNU General Public License v3.0 (GPLv3).
- **Usage**: Used offline in Blender for XPBD ragdoll physics authoring and impact keyframe baking (`Player_ImpactFall`) stored in `blender/physics/ragdoll_tests/`.

## 3. Wiggle Bones

- **Repository**: https://github.com/Hans-xwh/wiggle-bones
- **License**: GNU General Public License v3.0 (GPLv3).
- **Usage**: Used offline in Blender for secondary bone motion (e.g., `DEF-HairTail`) baked into animation keyframes prior to GLB export.

## 4. Blender & Rigify

- **Software**: Blender 4.2.9 LTS (`rigify` built-in extension)
- **License**: GNU General Public License v2.0 or later (GPLv2+ / GPLv3).

## 5. Browser Runtime Dependencies

- **@dimforge/rapier3d-compat** (https://github.com/dimforge/rapier.js) — **Apache-2.0 License**. Used for real-time WASM rigid-body physics, character collision capsules, ground/slope raycasting, and articulated 11-body ragdoll simulation.
- **Three.js** (https://github.com/mrdoob/three.js) — **MIT License**. Used for WebGL rendering, `GLTFLoader`, `AnimationMixer`, and `SkeletonUtils`.

## Kallara sounds and camp props (`public/kallara/`)

Taken from **Island** by Prasenjit (https://github.com/StarKnightt/island, commit 2c182ac, MIT, with the author's
permission). The originals are CC0 1.0. His builds are optimised copies (Ogg loops; meshopt and KTX2 glTF).

| File | Original | Author | Source |
|---|---|---|---|
| `audio/amb_jungle.ogg`, `audio/amb_birds.ogg` | Jungle, Tropical birds and insects | myrinvp | freesound 423711 |
| `audio/amb_night.ogg` | Lake at night 1 | i_luv_soundz | freesound 412942 |
| `audio/amb_wind.ogg` | Strong Wind | florianreichelt | freesound 459981 |
| `audio/amb_rain.ogg` | Soft Rain in Forest | Borgory | freesound 678435 |
| `audio/amb_rain_heavy.ogg` | Rain_06 | Q.K. | freesound 56311 |
| `audio/thunder_1.ogg` | Rain and Thunder 4 | FlatHill | freesound 237729 |
| `audio/thunder_2.ogg` | Thunder | lennyboy | freesound 244053 |
| `audio/thunder_3.ogg` | sfx_thunder blast | bajko | freesound 399656 |
| `audio/step_sand_*.ogg` | Foot_Step_grit_Sand | savataivanov | freesound 384082 |
| `audio/step_leaves_*.ogg` | Footsteps Dirt Gravel | PotatokingXII | freesound 352870 |
| `audio/step_stone_*.ogg` | Stone Steps | Phil25 | freesound 208103 |
| `audio/step_water_*.ogg` | Foot_Step_grit_Sand mixed with Swimming | savataivanov, 13FPanska_Marval_Lukas | freesound 384082, 379334 |
| `props/wooden_barrels_01.glb` | Wooden Barrels 01 | James Ray Cock | polyhaven.com/a/wooden_barrels_01 |
| `props/wooden_crate_01.glb` | Wooden Crate 01 | James Ray Cock | polyhaven.com/a/wooden_crate_01 |
| `props/wooden_bucket_01.glb` | Wooden Bucket 01 | James Ray Cock | polyhaven.com/a/wooden_bucket_01 |
| `props/wicker_basket_01.glb` | Wicker Basket 01 | Kuutti Siitonen | polyhaven.com/a/wicker_basket_01 |
| `props/wooden_lantern_01.glb` | Wooden Lantern 01 | James Ray Cock | polyhaven.com/a/wooden_lantern_01 |

`basis/` is the Basis Universal texture transcoder shipped with three.js (Apache 2.0, Binomial LLC).
