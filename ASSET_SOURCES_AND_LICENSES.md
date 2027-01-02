# Asset Sources and Licenses

All 3D assets, textures, Blender tools, and runtime physics libraries used in **KAIRO** are free, open-source, or project-owned and legally redistributable for public web deployment.

---

## 0. Brand Assets

- `public/branding/KAIRO_Logo_Transparent.png`: Canonical KAIRO mountain wordmark lockup (`2172×724` RGBA PNG; supplied master SHA-256 `ac05a15d9399edf3610ca4e6afb3825f66f5aa423fdc39aa534650e98ad73840`, keyed from baked grey checkerboard to true RGBA alpha transparency).
- `docs/images/kairo_readme_banner.png`: Derived dark-navy (`#141a24`) README header banner compositing `KAIRO_Logo_Transparent.png` without altering the lockup.
- `docs/images/npcs/*.png`: in-game screenshots of KAIRO itself, taken in Chromium for the standing-vehicle fix (#171). The two `crowd-standing-car-*.png` files are plan views drawn by `scripts/qa_crowd_cars.mjs` from KAIRO's own walking grid.
- `public/favicon.svg`: Derived mountain-ridge icon using the same `#141a24` / `#ffffff` / `#F28A20` brand palette.

## 0b. Title Menu Backgrounds

- `public/entry/bay-*.webp`, `ledge-*.webp`, `explorer-{male,female}.webp`, `explorer-{male,female}-idle.avif` and `drone.webp`: the layers of the start screen, path-traced with Blender's Cycles (`blender/environment/start_screen/`). The city, marina and airport are the game's own scene, and the figure is the game's own Explorer model in its own idle clip. The ledge, plants, tree, drone, boats under way, far hills, sea and sky are built or computed by those scripts. Project-owned; no third-party art and no generated images beyond the models listed below. Blender (GPL) is used only offline.

## 1. Human Models, Textures & Morph Targets

| Asset / Pack | Source URL | Creator / Org | License | Commercial & Redistribution | Usage in Project |
|---|---|---|---|---|---|
| **MPFB2 Base Human Mesh (`base.obj`) & Targets** | https://github.com/makehumancommunity/mpfb2 | MakeHuman Team | **CC0 1.0 Universal** (Assets) | Permitted without restriction (per `LICENSE.md` Sec. C & D) | Base anatomical geometry and morph targets for Male/Female player characters and 4 NPC archetypes |
| **MPFB2 Bundled Facial & Skin Textures** (`mpfb_face.jpg`, `mpfb_eyelids.jpg`, `mpfb_lips.jpg`, `mpfb_ears.jpg`, `sss.png`) | https://github.com/makehumancommunity/mpfb2 | MakeHuman Team | **CC0 1.0 Universal** | Permitted without restriction | `sss.png` drives resident skin roughness (packed into the resident `.blend` / `.glb`); the playable Explorers use only textures painted by `explorer_outfit.py` |
| **Custom Stylized Hair, Clothing & Accessory Meshes** | Authored in-repo (`blender/characters/shared/rig_common.py`) | Project Author | Project License (MIT / Original) | Full rights | Fitted jackets, shirts, trousers, shoes, glasses/ID badges, backpacks, sculpted hair |
| **KAIRO Explorer outfit, hair, gear and chest/pack print** (`public/models/characters/male.glb`) | Authored in-repo (`blender/characters/shared/explorer_outfit.py`) | Project Author | Project License (MIT / Original) | Full rights | Original meshes for the male playable character: jacket, shirt, cargo trousers, belt, trail shoes, daypack, watch and hair, plus face and hair textures painted by the same script. The "KAIRO" lettering is converted to mesh from Blender's bundled default font. Look follows an owner-supplied concept sheet; no image from it is used in the models |
| **Female character body, clothes, hair and head** (`public/models/characters/female.glb`) | Owner-supplied `TF_char_main.blend` (`Kairo Asssets` folder), skinned onto the game's Rigify rig and its 38 `Player_*` clips by weight transfer; facial keys (Blink_L/R, Smile, Frown, Surprised, MouthOpen, Look*) copied from the previous female head | Project Author (the owner, original work) | Project License (MIT / Original) | Owner-made; the owner confirmed authorship | Replaces the former female body. The facial keys are approximations: they are transferred from a different head |
| **Survivor male NPC** (`public/models/npcs/npc_male_survival.glb`) | Owner-supplied `Survival_Character.blend` (`Kairo Asssets` folder), skinned onto the `npc_male_eng` rig and its 13 `Player_*` clips by weight transfer; scaled to the male NPC height. Its textures are not in the supplied folder, so the model uses plain material colours | Owner's artist (not recorded) | **To confirm before release** | Owner-supplied; licence and author to be confirmed | One NPC (`npc_survivor`, placeholder name Rohan) |

| **KAIRO Explorer outfit, hair, gear and chest/pack print** (`public/models/characters/male.glb`, `female.glb`) | Authored in-repo (`blender/characters/shared/explorer_outfit.py`) | Project Author | Project License (MIT / Original) | Full rights | Original meshes for the two playable characters: jacket, shirt, cargo trousers, belt, trail shoes, daypack, watch and hair, plus face and hair textures painted by the same script. The "KAIRO" lettering is converted to mesh from Blender's bundled default font. Look follows an owner-supplied concept sheet; no image from it is used in the models |
| **Male Explorer** (`public/models/characters/hero_male.glb`, `hero_male_far.glb`) | Outfit, pack, hair, gear and textures made for this project from the owner's model; `hero_male_far.glb` carries the near model's clips (`scripts/pack_hero_far.mjs`) | Project Author | Project License (MIT / Original), except the two rows below | Full rights | The male playable character. The face was shaped and coloured from an AI-generated portrait supplied by the owner; the picture is not in the repository |
| **ICT-FaceKit light face model** (in the male Explorer's head) | https://github.com/ICT-VGL/ICT-FaceKit (commit `da5f95a607f5e6b37755b38d3385d7f2853732e5`) | USC Institute for Creative Technologies | **MIT** | Permitted; keep the notice | Base of the face mesh, fitted and sculpted for this character |
| **MPFB2 hand** (male Explorer) | https://github.com/makehumancommunity/mpfb2 | MakeHuman Team | **CC0 1.0 Universal** | Permitted without restriction | Hands taken from the previous male Explorer |

---

## 1b. Traffic Vehicles

| Asset / Pack | Source URL | Creator / Org | License | Commercial & Redistribution | Usage in Project |
|---|---|---|---|---|---|
| **Airliner** (`public/models/vehicles/airliner.glb`) | Authored in-repo (`blender/scripts/build_airliner.py`) | Project Author | Project License (MIT / Original) | Full rights | Aircraft at KAIRO Airport; original model in the project's own white and blue livery, not a copy of a manufacturer's design. Lettering uses Blender's built-in font |
| **Boardable fleet** (`public/models/vehicles/fleet/`: `lumera`, `auralis`, `pelora`, `solenne`, `caelora`, `tulva`, `umbrix`, `veylan`, `sival`, `zephrin`, `draxen`, `isken`, `orrin` `.glb`) | Authored in-repo (`blender/scripts/build_fleet.py`, `blender/scripts/fleet_kit.py`) | Project Author | Original KAIRO work | No third-party meshes or textures. Names are invented; no clearance of names or designs is claimed | Aircraft that can be boarded and flown, original meshes modelled on the look of real aircraft, without real type names, airline names, emblems, national markings or weapons |
| **Trains** (`public/models/trains/`) | [Kenney Train Kit](https://kenney.nl/assets/train-kit), from [OpenGameArt](https://opengameart.org/content/train-kit) | Kenney | CC0 1.0 | Permitted without restriction | Eight electric carriages, a diesel locomotive, a flatbed wagon and colour map, unmodified; scaled when loaded |
| **Railway track** (`public/models/rail/track.glb`) | [Sketchfab](https://sketchfab.com/3d-models/d28410e9954a4221b630b0f9ab3f2fb8) | nayanpachori19 | CC BY 4.0 | Credit required, changes noted | Grass removed, cut to a quarter length, resized textures |
| **Bridge road** (`public/models/rail/road.glb`) | [Sketchfab](https://sketchfab.com/3d-models/c1904cc6c65d4059a7a30eac9151350e) | Mexnikt | CC BY 4.0 | Credit required, changes noted | Straight piece and guardrails, resized textures |
| **Underground station** (`public/models/rail/station.glb`) | [Sketchfab](https://sketchfab.com/3d-models/e2967505d53e4fd8b6c8c4b2dd8a0dc3) | syedabbas0815 | CC BY 4.0 | Credit required, changes noted | End walls opened, train reduced, resized textures |
| **Tunnel** (`public/models/rail/tunnel.glb`) | [BlendSwap](https://blendswap.com/blend/13305) | emsiardy | CC BY 4.0 | Credit required, changes noted | Modifiers applied, reduced, plain materials added |
| **Traffic Props** (`public/models/props/roadworks.glb`) | [Sketchfab](https://sketchfab.com/3d-models/traffic-props-e551613ced47452c8bcbbb79311243db) | [Blender3D](https://sketchfab.com/Blender3D) | CC BY 4.0 | Credit required, changes noted | Resized textures, base colour only; `blender/scripts/import_downloads.py` |
| **Gravel Rally tree pack (27 trees, 3 seasons)** (`public/models/props/trees.glb`) | [Sketchfab](https://sketchfab.com/3d-models/gravel-rally-tree-pack-27-trees-3-seasons-65da19fc1a4449a988f8dbaf2513ae59) | [deni_spa](https://sketchfab.com/deni_spa) | CC BY 4.0 | Credit required, changes noted | Resized textures, base colour only, three trees of the pack; `blender/scripts/import_downloads.py` |
| **SPY-HYPERSPORT** (`public/models/props/motorbike.glb`) | [Sketchfab](https://sketchfab.com/3d-models/spy-hypersport-158b48d550144451a59731720f63650a) | [Amvall](https://sketchfab.com/Amvall.Vall) | CC BY 4.0 | Credit required, changes noted | Resized textures, base colour only, simplified mesh; `blender/scripts/import_downloads.py` |
| **Sports cars** (`public/models/vehicles/{sports,coupe}.glb`) | Authored in-repo (`blender/scripts/build_town_vehicles.py`) | Project Author | Project License (MIT / Original) | Full rights | Original designs, no real make or model |
| **School bus and police car** (`public/models/vehicles/schoolbus.glb`, `police.glb`) | Authored in-repo (`blender/scripts/build_town_vehicles.py`) | Project Author | Project License (MIT / Original) | Full rights | Traffic on the port, town and airport route; original low-poly models with their own drawn lettering, no real make, no third-party meshes, fonts or textures |
| **Police motorcycle** (`public/models/vehicles/police_motorcycle.glb`) | https://mint.gg/free-3d-models/police-motorcycle | Mint (Mint Modeler); no individual author named | **CC0 1.0 Universal** | Permitted without restriction; no attribution required | Two parked police motorcycles on the police headquarters forecourt. Single static mesh (19,644 triangles, 3 textures); no wheel or rider nodes, so it does not ride in traffic. |
| **Sedan and taxi** (`public/models/vehicles/sedan.glb`, `taxi.glb`) | Authored in-repo (`blender/scripts/build_traffic_sedan_taxi.py`) | Project Author | Project License (MIT / Original) | Full rights | Road traffic; original low-poly models, no third-party meshes or textures |
| **Van** (`public/models/vehicles/van.glb`) | Authored in-repo (`blender/scripts/build_traffic_van.py`) | Project Author | Project License (MIT / Original) | Full rights | Road traffic; original low-poly model, no third-party meshes or textures |
| **Passenger ferry** (`public/models/vehicles/ferry.glb`) | Authored in-repo (`blender/scripts/build_ferry.py`) | Project Author | Project License (MIT / Original) | Full rights | Ferry between the islands; original low-poly model with its own drawn lettering, no third-party meshes, fonts or textures |

## 1c. Buildings

| Asset | Source | Author | License | Rights | Use |
|---|---|---|---|---|---|
| **District architecture kit** (`public/models/district_architecture.glb`) | Authored in-repo (`blender/environment/district_architecture_kit.py`) | Project Author | Project License (MIT / Original) | Full rights | North quarter buildings; original models, no third-party meshes or textures |

---

## 1d. Surface Textures
| Asset | Source | Author | License | Rights | Use |
| --- | --- | --- | --- | --- | --- |
| **Road, paving, tile, ground and rock scans** (`public/textures/kairo/`: `road_asphalt_009`, `road_asphalt_010`, `road_lines_020c`, `paving_070`, `paving_004`, `tiles_084`, `ground_019`, `ground_054`, `ground_055s`, `ground_029`, `rock_006`, `rock_025`) | Supplied by the owner, made by the owner's friends for this project | The owner's friends | Used with the owner's permission; no licence required | Owner-approved for this project | Colour, normal (OpenGL), roughness, ambient occlusion and, for road lines, opacity maps, resized to 1024 px JPG; used by `src/game/world/PbrSurface.ts` for roads, pavements, plazas, lawns, the dirt base and the airport hills |

## 2. Offline Blender Tooling (Not Bundled in Browser Runtime)

| Tool / Add-on | Source URL | Creator / Org | License | Usage |
|---|---|---|---|---|
| **Blender 4.2.9 LTS** | https://www.blender.org/ | Blender Foundation | **GPLv2+ / GPLv3** | Offline 3D modelling, rigging, baking, GLB export |
| **Rigify** (`rigify.human`) | Bundled with Blender 4.2.9 LTS | Blender Foundation | **GPLv2+ / GPLv3** | Humanoid control & deform (`DEF-*`) skeleton generation |
| **MPFB2 v2.0.18** (Python source) | https://github.com/makehumancommunity/mpfb2 | MakeHuman Team | **GPLv3** | Offline character generation & Rigify weight transfer |
| **Better Ragdoll** | https://github.com/Volko61/better-ragdoll | Volko61 | **GPLv3** | Offline XPBD ragdoll test scenes & impact action baking |
| **Wiggle Bones v1.1.2** | https://github.com/Hans-xwh/wiggle-bones | Hans-xwh | **GPLv3** | Offline secondary motion reference & keyframe baking |

---

## 3. Browser Runtime Libraries

| Package | Source URL | Creator / Org | License | Usage |
|---|---|---|---|---|
| **Three.js (`^0.187.0`)** | https://github.com/mrdoob/three.js | Three.js Authors | **MIT** | WebGL rendering, `GLTFLoader`, `AnimationMixer`, `SkeletonUtils` |
| **@dimforge/rapier3d-compat** | https://github.com/dimforge/rapier.js | Dimforge | **Apache-2.0** | Real-time WASM 3D rigid-body physics, character collision capsules, articulated ragdoll bodies & joint constraints |

## Outer districts

The hospital, railway station, airport, beach, port and harbour are original geometry generated in `src/game/world/Districts.ts`. No third-party models or textures.

The terminal bay, jet bridge and paving at gate C are original geometry generated in `src/game/transport/TerminalBay.ts`. Its textures (concrete, metal seams, timber boards, sky reflection, soft shadow) are drawn on a canvas by that file at run time; no image files are shipped.

The airport's buildings, boarding bridges, paving, ground vehicles, signs and trees are original geometry generated in `src/game/airport/`. Every texture (concrete, asphalt, roof seams, timber, polished floor, shopfronts, sky reflection, soft shadow, leaves, lettering) is drawn on a canvas at run time in `src/game/airport/surfaces.ts`. The shop names are invented. The owner's Concept 5 image was used as direction only and is not in the repository.

The airport's travellers (`public/models/npcs/travellers.glb`) are light copies of KAIRO's own resident characters (section 1, CC0 MPFB2 base), made by `blender/scripts/build_travellers.py`. Their luggage, and the interior's timber, stone, signs and furniture, are generated in `src/game/airport/`.

## Metro line M1
Trains, stations, sea bridge, track, overhead line, signs and sounds: original KAIRO work, built in code in `src/game/transport/metro/`. No model, texture or audio files were added. The look follows a concept image supplied by the owner, which is not included in the repository.

**Explorer portraits** (`public/images/explorers/male.webp`, `female.webp`): cropped from `docs/images/explorers/turnaround.jpg`, this project's own renders of its Explorer models; same terms as the models.
