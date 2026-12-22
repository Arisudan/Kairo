# Autonomous Development Log — ARISUDAN WORLD

## 2026-12-22 — Gate A/B Acceptance & Blender Skills Pilot (`dev/arisudan-world`)
- **Gate B Optimization (`StaticMeshBatcher.ts` + pooled `CharacterAppearance.ts`)**:
  - Merged static non-interactive city meshes by `(material, castShadow)` and disabled shadow-casting on flat ground/road/plaza/lawn meshes (`height <= 0.30m`).
  - Pooled `CharacterAppearance.ts` materials (supporting multi-material `basemesh` `[Skin, Jacket, Pants, Shoes]`).
  - Measured on `http://127.0.0.1:4321/portfolio/` (`SwiftShader Device (Subzero)`, `1440×900`):
    - **8 NPCs**: `2,042 → 743` draw calls (`-63.6%`), `401,270` tris, `324` geometries, `211.1 MB` heap, `medianNpcUpdateMs: 2.7 ms` (`p95: 6.6 ms`).
    - **16 NPCs**: `2,276 → 975` draw calls (`-57.2%`), `636,778` tris, `209.9 MB` heap, `medianNpcUpdateMs: 4.9 ms` (`p95: 12.4 ms`).
    - **32 NPCs**: `2,744 → 1,445` draw calls (`-47.3%`), `1,107,974` tris, `133.1 MB` heap, `medianNpcUpdateMs: 11.5 ms` (`p95: 13.7 ms`).
- **Gate A (`http://127.0.0.1:4321/portfolio/`, 120s observation, `evidence/runtime_acceptance_2026-12-22/gate_ab_acceptance.json`)**:
  - All 8/8 NPCs moved (`Vikram 2.63m`, `Meera 2.13m`, `Arjun 1.34m`, `Karthik 0.87m`, `Suresh 0.76m`, `Divya 0.50m`, `Rohan 0.49m`, `Ananya 0.48m`); `destinationsReached` verified (`Meera: 2`, `Vikram: 1`, `Ananya: 1`); stuck recovery verified (`Rohan: 1`, `Arjun: 1`).
  - Opposing walkers `Karthik` & `Divya` remained `6.4m` apart (`crossedPaths: false` — **PARTIAL**, needs hardware-GPU or closer starting corridor away from cross-street traffic).
- **Blender Skills & MCP Evaluation (`#rdjhcx`)**:
  - Cloned `arjun988/blender-skills` (`7b6c2b12b00c9774d4e504f785db32ce9761f250`, MIT) to `/tmp/blender-skills` and installed curated 10-skill subset into `.agents/skills/blender-pack/` with `LICENSE` and `UPSTREAM_ATTRIBUTION.md`.
  - Evaluated `ahujasid/mcp-for-blender` (`ed60f22a`, GPLv3, `uvx` present): not auto-installed into live Blender/IDE config to keep socket port `9876/9877` unexposed.
  - Non-destructive export pilot (`/tmp/blender_pilot/StreetBench_Pilot.glb`): `32` verts, `24` polys, `3,692` bytes exported cleanly via Blender 4.2.9 LTS.

## 2026-12-22 — Gate A Deterministic Corridor Pass & GLB Loader Smoke Test (`#lwvhwl`, `#noh9jp`)
- **Gate A Deterministic Corridor Encounter (`evidence/runtime_acceptance_2026-12-22/followup_acceptance.json`)**:
  - Strengthened right-hand-rule peer avoidance in `src/game/npcs/NPCController.ts` (`od < 1.35m`, lateral `0.95`, close radial `1.8`), fixed `Suresh` walkable spawn/waypoints in `src/game/npcs/NPCRegistry.ts` (`[-2.2, 0.7] -> [-2.2, 1.8] -> [-3.0, 2.6]`), and added deterministic `setupGateACorridorFixture()` + `stepSimulation(steps, fixedDt)` + separate `rawFrameMs` vs `simDtMs` in `src/game/core/GameEngine.ts` & `src/game/npcs/NPCManager.ts`.
  - Isolated two opposing walkers (`Karthik` `[-0.48, 2.01]` vs `Divya` `[4.20, 2.03]`, no cross-street traffic, `dt = 0.05s`): `crossedPaths: true`, `minPairDistMeters: 0.492`, `finalKarthikDests: 1`, `finalDivyaDests: 1`, `stuck: 0`, `repath: 1` each in `6.4s` sim time (`gateA_corridor_start.png`, `gateA_corridor_pass.png`, `gateA_corridor_end.png`).
  - Browser-observed `rawFrameMs` under `SwiftShader Device (Subzero)` ranged `50.0–2500.0ms` (steady-state `150.0–299.9ms`, `~6 FPS` software rendering), kept strictly separate from `simDtMs` (`80ms` dt clamp). Visual parity (`gateB_visual_parity.png`) preserved shadows, lighting, water, and markers (`drawCalls: 743`, `cityRoots: 152`). One initial Vite `504 (Outdated Optimize Dep)` occurred on Astro's dev toolbar (`@id/astro/runtime/client/dev-toolbar/entrypoint.js`), not app code.
- **Blender Skills & GLB Loader Smoke Test (`#noh9jp`)**:
  - Upstream `arjun988/blender-skills` SHA `7b6c2b12b00c9774d4e504f785db32ce9761f250` (MIT), installed to `.agents/skills/blender-pack/` (`blender-3d-modeling-engine`, `blender-asset-pipeline`, `blender-camera-framing-composition`, `blender-character-rigging`, `blender-lighting-shading`, `blender-material-textures`, `blender-mesh-retopology`, `blender-procedural-geometry-nodes`, `blender-scene-layout`, `blender-universal-workflow`). Rollback: `rm -rf .agents/skills/blender-pack`.
  - Regenerated `/tmp/blender_pilot/StreetBench_Pilot.glb` (`2.9 KB`, UV-mapped) with Blender 4.2.9 LTS and verified via Three.js `GLTFLoader` over `/portfolio/models/pilot/StreetBench_Pilot.glb` (`page.route` non-destructive intercept): `meshCount: 1`, `totalVerts: 48`, `withNormals: 1`, `withUVs: 1`, `materialNames: ["PilotWood"]`, `externalTextures: []`, `boundsSize: [1.4, 0.48, 0.45]`, rendered in `glb_pilot_smoke.png`. No comparison to production static props was made (production assets kept untouched).
  - Commands: `npm run build` and `node evidence/runtime_acceptance_2026-12-22/verify_followup.mjs`.

## 2026-12-22 — Collider Clearance, Gate B Boundary/GPU Audit, & Eye/Brow Socket Fix (`#wz2i3q`, `#i9m3gy`)
- **Collider Clearance & Gate B Audit**:
  - `CharacterPhysics.ts`: Rapier capsule `radius = 0.24m` (`diameter = 0.48m`; combined two-character envelope `0.48m`). Gate A `minPairDistMeters = 0.492m` clears `0.48m` by `+0.012m`.
  - GPU Status: `/dev/dri/renderD128` exists on host, but headless Chromium runs on `SwiftShader Device (Subzero)` (`150–299.9ms` steady-state `rawFrameMs`); hardware-GPU performance is explicitly **unmeasured**.
  - Gate B visual/interactive check (`eyebrow_after.json`): all `4/4` `.map-pin` markers and `2/2` `.pill` district pills render visibly; `StaticMeshBatcher` preserves shadows, lighting, water, and GLB anchors (`drawCalls: 743`, `cityRoots: 152`). Astro dev-toolbar `504 (Outdated Optimize Dep)` on `@id/astro/runtime/client/dev-toolbar/entrypoint.js` recurred on clean reload (dev-server-only, not present in `npm run build` static output).
- **Eye/Brow Socket Depth Fix (`blender/characters/shared/rig_common.py` + `src/game/showcase/HumanShowcase.ts`)**:
  - Root cause: `add_eyes_and_brows` previously hardcoded `(-0.092, 1.565)` / `(-0.102, 1.592)` in Y/Z, burying sclera, irises, and eyebrows ~`2.6cm` inside the head mesh (`DEF-eye.L` is at `(0.0289, -0.1181, 1.5532)`).
  - Updated `add_eyes_and_brows` to read `DEF-eye.{side}.head_local` per archetype and seat eyeballs (`ey - 0.002`), irises (`ey - 0.0135`), and beveled eyebrows (`ey - 0.017, ez + 0.023`, weighted to `DEF-brow.T.{side}`).
  - Rebuilt `male_source.blend`, `female_source.blend`, and 4 `npc_*.blend` files via Blender 4.2.9 LTS, and re-exported all 6 GLBs via `blender/scripts/export_characters.py`.
  - Verified same-camera, same-lighting close-ups on `/portfolio/showcase/` (`eyebrow_male_front_{before,after}.png`, `eyebrow_male_3q_{before,after}.png`, `eyebrow_male_blink_{before,after}.png`, `eyebrow_male_morph_{before,after}.png`, `eyebrow_female_front_{before,after}.png`): sclera and irises now sit cleanly inside the eye sockets, `Blink_L`/`Blink_R` close cleanly, and `LookLeft` + `Frown` deform without vertex stretch or eyelid clipping (note: brow centers are slightly tucked into the brow ridge).
- **Blender Pinning & Security (`#i9m3gy`)**:
  - Upstream check date `2026-12-22`: `arjun988/blender-skills` remains pinned at `7b6c2b12b00c9774d4e504f785db32ce9761f250` (MIT). `ahujasid/mcp-for-blender` (`ed60f22a`) remains disconnected; CVE-2026-10662 patch lineage (`5b37be2...`) must be verified before any future activation.

## 2026-12-22 — KAIRO Rebrand & Game-First Entry (`feat/kairo-rebrand`, `#h8tuaz`)
- **Repository Rename**: Renamed `Arisudan/portfolio` -> `Arisudan/kairo` via `gh repo rename kairo --yes`, updated `origin` to `git@github.com:Arisudan/kairo.git`, and updated `astro.config.mjs` (`base: '/kairo'`), `package.json` (`"name": "kairo"`), and `README.md`.
- **Brand & Entry**: Created `public/favicon.svg` and `public/kairo-logo.svg` (`KAIRO — Explore. Build. Live.`); updated `src/pages/index.astro`, `src/pages/showcase.astro`, `src/data/world.ts`, and `src/game/islands/IslandRegistry.ts` to open directly as **KAIRO** with a `Play` / `Continue` start card and in-world `Exhibits` / `Credits` navigation.
- **Data-Driven Exhibit Registry**: Added `src/data/kairoRegistry.ts` mapping districts and classifying every project honestly as `[A] Playable Simulation`, `[B] Interactive Demo`, or `[C] Inspectable Exhibit`, surfaced in `GameEngine.ts` `#w-card`.
- **Versioned Save Migration**: Updated `src/game/save/SaveManager.ts` to `kairo_save_v1` with automatic migration from `arisudan_world_save_v1`.
