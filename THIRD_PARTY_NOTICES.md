# Third-Party Notices and Attribution

This project uses open-source Blender tools and assets during offline 3D character authoring. None of the Blender add-ons or Python scripts are bundled into or executed by the browser runtime; only exported `.glb` assets (meshes, deform skeletons, materials, and baked keyframe animation clips) are served in `public/models/`.


The male Explorer (`male.glb`) is an MPFB2 CC0 base body with Rigify skinning; their clothes, hair and gear are original to this repository (`blender/characters/shared/explorer_outfit.py`). Their printed "KAIRO" lettering is mesh converted from the font bundled with Blender.

The female Explorer (`female.glb`) and the earlier male Explorer (`male.glb`) are an MPFB2 CC0 base body with Rigify skinning; their clothes, hair and gear are original to this repository (`blender/characters/shared/explorer_outfit.py`). Their printed "KAIRO" lettering is mesh converted from the font bundled with Blender.

## 1. MPFB2 (MakeHuman Plugin For Blender 2)

- **Repository**: https://github.com/makehumancommunity/mpfb2
- **Version used**: `2.0.18` (Blender 4.2 Extension)
- **Source Code License**: GNU General Public License v3.0 (GPLv3), Copyright (C) 2001-2021 MakeHuman Team (www.makehumancommunity.org).
- **Bundled Assets License**: CC0 1.0 Universal (base mesh, proxies, targets, modifiers, rigs, poses, and textures).
- **Output Notice**: Per Section D of MPFB2's `LICENSE.md`, exported 3D models, renderings, and saved model files produced via MPFB2 are treated as user output with no restrictions imposed by the MakeHuman team.

## 2. Better Ragdoll

- **Repository**: https://github.com/Volko61/better-ragdoll
- **License**: GNU General Public License v3.0 (GPLv3).
- **Usage**: Used offline in Blender for XPBD ragdoll physics authoring and impact keyframe baking (`Player_ImpactFall`) kept locally in `blender/physics/ragdoll_tests/` (not committed to this repository).

## 3. Wiggle Bones

- **Repository**: https://github.com/Hans-xwh/wiggle-bones
- **License**: GNU General Public License v3.0 (GPLv3).
- **Usage**: Used offline in Blender for secondary bone motion (e.g., `DEF-HairTail`) baked into animation keyframes prior to GLB export.

## 4. Blender & Rigify

- **Software**: Blender 4.2.9 LTS (`rigify` built-in extension)
- **License**: GNU General Public License v2.0 or later (GPLv2+ / GPLv3).

The school bus and police car (`public/models/vehicles/schoolbus.glb`, `police.glb`) are original KAIRO work generated with Blender; they contain no third-party material.

The police motorcycle (`public/models/vehicles/police_motorcycle.glb`) is a model from Mint (https://mint.gg/free-3d-models/police-motorcycle), released under CC0 1.0 Universal. No attribution is required; this notice records its source.

The following models are used under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/), modified as noted in `ASSET_SOURCES_AND_LICENSES.md`:

- "Traffic Props" by Blender3D (https://sketchfab.com/3d-models/traffic-props-e551613ced47452c8bcbbb79311243db)
- "Gravel Rally tree pack (27 trees, 3 seasons)" by deni_spa (https://sketchfab.com/3d-models/gravel-rally-tree-pack-27-trees-3-seasons-65da19fc1a4449a988f8dbaf2513ae59)
- "SPY-HYPERSPORT" by Amvall (https://sketchfab.com/3d-models/spy-hypersport-158b48d550144451a59731720f63650a)

The sedan, taxi and van (`public/models/vehicles/sedan.glb`, `taxi.glb`, `van.glb`) are original KAIRO work generated with Blender; they contain no third-party material.

The airliner (`public/models/vehicles/airliner.glb`) is original KAIRO work generated with Blender; it contains no third-party material.

The boardable aircraft and helicopters (`public/models/vehicles/fleet/`, thirteen files) are original KAIRO work generated with Blender from `blender/scripts/build_fleet.py` and `fleet_kit.py`; they contain no third-party meshes or textures. They are original meshes modelled on the look of real aircraft. Their names and makers in the game are invented. KAIRO claims no affiliation or endorsement, and no clearance of names or designs has been obtained.

The district architecture kit (`public/models/district_architecture.glb`) is original KAIRO work generated with Blender; it contains no third-party material.

The passenger ferry (`public/models/vehicles/ferry.glb`) is original KAIRO work generated with Blender; it contains no third-party material.

## 5. Browser Runtime Dependencies

- **@dimforge/rapier3d-compat** (https://github.com/dimforge/rapier.js) — **Apache-2.0 License**. Used for real-time WASM rigid-body physics, character collision capsules, ground/slope raycasting, and articulated 11-body ragdoll simulation.
- **Three.js** (https://github.com/mrdoob/three.js) — **MIT License**. Used for WebGL rendering, `GLTFLoader`, `AnimationMixer`, and `SkeletonUtils`.

The outer districts (`src/game/world/Districts.ts`) add no third-party assets. The same applies to the airport and its run-time textures (`src/game/airport/`).

The airport's travellers (`public/models/npcs/travellers.glb`) derive from the MPFB2 characters in section 1.

## Title menu backgrounds

The pictures in `public/entry/` are Blender Cycles renders of the project's own 3D world, its Explorer models and
scenery built by `blender/environment/start_screen/`; they add no third-party material.

## Track, road, station and tunnel models (CC BY 4.0)
Adapted with `blender/scripts/import_rail_downloads.py` (cut, reduced, textures resized, materials added):
- "Indian Railway Track Terrain (Modular)" by nayanpachori19, https://sketchfab.com/3d-models/d28410e9954a4221b630b0f9ab3f2fb8
- "Modular Roads" by Mexnikt, https://sketchfab.com/3d-models/c1904cc6c65d4059a7a30eac9151350e
- "Abandoned Metro Station - Backrooms Subway" by syedabbas0815, https://sketchfab.com/3d-models/e2967505d53e4fd8b6c8c4b2dd8a0dc3
- "Underground Subway" by emsiardy, https://blendswap.com/blend/13305
- License: https://creativecommons.org/licenses/by/4.0/

## Kenney Train Kit
- **Source**: https://kenney.nl/assets/train-kit (downloaded from https://opengameart.org/content/train-kit)
- **Creator**: Kenney (www.kenney.nl), with Guus Vermeulen and Tony Schaer
- **License**: CC0 1.0 Universal
- **Used**: electric carriage models (the two subway ones are no longer shown), a diesel locomotive, a flatbed wagon and their colour map, unmodified, in `public/models/trains/`
- `docs/images/npcs/*.png`: in-game screenshots of KAIRO itself (issue #171). `crowd-standing-car-*.png` are plan views generated by `scripts/qa_crowd_cars.mjs`.

## Metro line M1
The metro's trains, stations, bridge, track and signs are original KAIRO work built in code (`src/game/transport/metro/`), as are its sounds. They add no third-party assets.

## Surface textures
The road, paving, tile, ground and rock maps in `public/textures/kairo/` were made by the owner's friends for this project and are used with their permission. No licence is required.

The female player body (`female.glb`) is an owner-supplied Blender file (`TF_char_main.blend`) whose author and licence are still to be confirmed before release. It is skinned onto the game's Rigify rig.

The Survivor male NPC (`npcs/npc_male_survival.glb`) comes from an owner-supplied Blender file (`Survival_Character.blend`), whose author and licence are still to be confirmed before release. It is skinned onto the male NPC rig; its textures were not supplied, so the model uses plain colours.

**Explorer portraits** (`public/images/explorers/male.webp`, `female.webp`): cropped from `docs/images/explorers/turnaround.jpg`, this project's own renders of its Explorer models; same terms as the models.

## ICT-FaceKit (male Explorer's face)
The male Explorer (`public/models/characters/hero_male.glb`, `hero_male_far.glb`) has a face built on the ICT-FaceKit light model
(https://github.com/ICT-VGL/ICT-FaceKit, commit `da5f95a607f5e6b37755b38d3385d7f2853732e5`). Its hands are the CC0 MPFB2 hands of
`male.glb` (section 1); everything else on it was made for this project.

```
MIT License

Copyright (c) 2020 USC Institute for Creative Technologies

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
