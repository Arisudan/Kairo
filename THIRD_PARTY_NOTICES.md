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

## The Kallara island (`/kallara/island/`)

Game code, geography, shaders and assets from **Island** by Prasenjit, https://github.com/StarKnightt/island
(commit 2c182ac), MIT License, used with the author's permission. Copyright (c) 2026 Prasenjit.
Licence text: `src/game/kallara/island/LICENSE`. Its third-party assets (Poly Haven CC0, Microsoft Rocketbox MIT,
Quaternius CC0, sound recordings, Marcellus font SIL OFL 1.1) are listed one by one, with authors and sources, in
`src/game/kallara/island/CREDITS.md`. Files: `public/kallara/island/`.
