# District architecture kit (prototype)

`district_architecture_kit.py` generates six original buildings. The game places them in the
north quarter (`src/game/world/NorthQuarter.ts`) from `public/models/district_architecture.glb`.

## Generate

From the repo root:

```bash
blender -b --factory-startup -P blender/environment/district_architecture_kit.py -- --output public/models/district_architecture.glb
```

`--output` is required. The script prints a table of meshes, triangles and sizes, and stops
if a building does not sit on the ground (lowest point at 0) or has no door.

## Contents

| Root node | Building | Meshes | Triangles | Size W x D x H (m) |
|---|---|---:|---:|---|
| `BLD_CoastalResidential2` | Two-storey homes with balconies | 7 | 872 | 12.7 x 9.4 x 8.8 |
| `BLD_CoastalResidential3` | Three-storey homes with balconies | 5 | 1424 | 14.7 x 10.4 x 12.0 |
| `BLD_CivicTownHall` | Town hall with portico, steps and clock tower | 7 | 1202 | 23.0 x 17.0 x 14.2 |
| `BLD_ResearchRoboticsLab` | Lab with ribbon glazing, workshop door, solar roof | 6 | 1164 | 20.4 x 12.0 x 9.4 |
| `BLD_HarbourWarehouseTerminal` | Warehouse with three loading doors | 7 | 1004 | 25.0 x 15.0 x 8.2 |
| `BLD_MarketFrontage` | Three shop bays with awnings | 8 | 684 | 15.0 x 9.5 x 7.8 |

The export has 6 root nodes, 40 meshes, 9 shared materials, no textures, cameras or lights.
Sizes include overhangs, steps and awnings.

## Conventions

- 1 unit = 1 m, Z up in Blender, fronts face -Y (glTF +Z).
- Each root's origin is on the ground under the centre of the main volume. Roots are spread
  along X for review; reset the translation before placing one.
- One child mesh per material, so a placed building costs 5 to 8 draw calls. Instance or
  batch repeated buildings.
- Doors 2.1 m, storeys 3.2 m, shop and public ground floors 3.6 m.
- Palette: cream, sandstone, terracotta, coastal teal, charcoal.

## Limitations

- Checked with the `bpy` 4.2.23 LTS Python package, not the Blender 4.2.9 application.
- Collision is one box per building (`NorthQuarter.ts`); not checked on a physical phone.
- Exteriors only: doors and windows are surface details, with no openings or interiors.
- The town hall steps and plinth are solid; they cannot be climbed yet.

## License

Original procedural work for KAIRO, under the project licence (MIT). No third-party meshes,
textures or paid generators.
