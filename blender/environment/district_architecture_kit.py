"""Original modular coastal district architecture kit for KAIRO (prototype).

Run from the repo root (Blender 4.2):
    blender -b --factory-startup -P blender/environment/district_architecture_kit.py -- --output /tmp/kairo_district_architecture.glb

1 unit = 1 m, Z up, every front faces -Y (glTF +Z). Each building is one root
node, BLD_<name>, with its origin on the ground under the centre of the main
volume and one child mesh per material. The roots are spread along X only so the
kit can be reviewed; reset a root's translation before placing it.
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

DOOR_H = 2.1
STOREY = 3.2          # ordinary storey, inside the 3.0-3.3 m target
TALL_STOREY = 3.6     # ground floor of shops and public buildings
GAP = 8.0             # spacing between buildings in the review layout

PALETTE = {
    "cream": ("e9dcc0", 0.85),
    "sandstone": ("cbb18a", 0.85),
    "teal": ("2f7378", 0.60),
    "terracotta": ("b4553a", 0.75),
    "charcoal": ("33373d", 0.70),
    "trim": ("f6f1e4", 0.65),
    "glass": ("2b4654", 0.15),
    "wood": ("7a4f30", 0.80),
    "metal": ("9aa3a8", 0.40),
}

MATERIALS = {}


def linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(key):
    if key not in MATERIALS:
        hexcode, rough = PALETTE[key]
        rgba = (*(linear(int(hexcode[i:i + 2], 16) / 255) for i in (0, 2, 4)), 1.0)
        mat = bpy.data.materials.new(f"MAT_KAIRO_{key}")
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = rough
        if key in ("glass", "metal"):
            bsdf.inputs["Metallic"].default_value = 0.2 if key == "glass" else 0.6
        mat.diffuse_color = rgba
        MATERIALS[key] = mat
    return MATERIALS[key]


class Building:
    """Collects faces per material, then writes one mesh object per material."""

    def __init__(self, name):
        self.name = name
        self.parts = {}
        self.doors = []

    def add(self, key, verts, faces):
        vs, fs = self.parts.setdefault(key, ([], []))
        base = len(vs)
        vs.extend(verts)
        fs.extend(tuple(base + i for i in f) for f in faces)

    def box(self, key, x, y, z, w, d, h):
        """Box centred on (x, y) with its bottom at z."""
        x0, x1, y0, y1, z1 = x - w / 2, x + w / 2, y - d / 2, y + d / 2, z + h
        self.add(key,
                 [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z),
                  (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
                 [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4),
                  (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])

    def gable(self, key, x, y, z, w, d, rise, overhang=0.35):
        """Closed gable prism, ridge along X."""
        x0, x1 = x - w / 2 - overhang, x + w / 2 + overhang
        y0, y1 = y - d / 2 - overhang, y + d / 2 + overhang
        self.add(key,
                 [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z),
                  (x0, y, z + rise), (x1, y, z + rise)],
                 [(0, 3, 2, 1), (0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)])

    def parapet(self, key, x, y, z, w, d, h=0.6, t=0.25):
        for sy in (-1, 1):
            self.box(key, x, y + sy * (d - t) / 2, z, w, t, h)
        for sx in (-1, 1):
            self.box(key, x + sx * (w - t) / 2, y, z, t, d - 2 * t, h)

    def window(self, face, x, y, z, w, h, frame="trim"):
        """Surface window on a wall. face is the outward axis: '-y', '+y', '-x', '+x'."""
        sign = -1 if face[0] == "-" else 1
        for key, depth, pw, ph, pz in ((frame, 0.08, w + 0.18, h + 0.18, z - 0.09),
                                       ("glass", 0.12, w, h, z)):
            if face[1] == "y":
                self.box(key, x, y + sign * depth / 2, pz, pw, depth, ph)
            else:
                self.box(key, x + sign * depth / 2, y, pz, depth, pw, ph)

    def door(self, x, y, z=0.0, w=1.1, key="wood"):
        """Door on a -Y wall."""
        self.box("trim", x, y - 0.04, z, w + 0.24, 0.08, DOOR_H + 0.12)
        self.box(key, x, y - 0.07, z, w, 0.14, DOOR_H)
        self.doors.append(DOOR_H)

    def windows_around(self, w, d, z, h, xs, ys, back_xs=None, win_w=1.2, frame="trim"):
        for x in xs:
            self.window("-y", x, -d / 2, z, win_w, h, frame)
        for x in (xs if back_xs is None else back_xs):
            self.window("+y", x, d / 2, z, win_w, h, frame)
        for y in ys:
            self.window("-x", -w / 2, y, z, win_w, h, frame)
            self.window("+x", w / 2, y, z, win_w, h, frame)


def spread(count, width, margin=1.4):
    """Evenly spaced centres across a wall."""
    span = width - 2 * margin
    return [-span / 2 + span * i / (count - 1) for i in range(count)]


def residential(name, width, depth, storeys, wall, roof):
    b = Building(name)
    height = storeys * STOREY
    b.box("sandstone", 0, 0, 0, width + 0.2, depth + 0.2, 0.35)
    b.box(wall, 0, 0, 0.35, width, depth, height - 0.35)
    xs = spread(4, width)
    for level in range(storeys):
        z = level * STOREY + 1.0
        front = xs if level else [xs[0], xs[3]]
        b.windows_around(width, depth, z, 1.4, front, [-depth / 4, depth / 4], back_xs=xs)
        if level:
            # Balcony slab and rail under each pair of front windows.
            for cx in ((xs[0] + xs[1]) / 2, (xs[2] + xs[3]) / 2):
                span = xs[1] - xs[0] + 1.7
                floor = level * STOREY
                b.box("trim", cx, -depth / 2 - 0.55, floor - 0.14, span, 1.1, 0.14)
                b.box("teal", cx, -depth / 2 - 1.07, floor + 0.95, span, 0.06, 0.08)
                for i in range(9):
                    px = cx - span / 2 + 0.05 + (span - 0.1) * i / 8
                    b.box("teal", px, -depth / 2 - 1.07, floor, 0.05, 0.05, 0.95)
    b.door(0, -depth / 2)
    b.box("teal", 0, -depth / 2 - 0.5, DOOR_H + 0.25, 2.2, 1.0, 0.12)
    b.box("trim", 0, 0, height, width + 0.3, depth + 0.3, 0.18)
    b.gable(roof, 0, 0, height + 0.18, width, depth, 2.2)
    return b


def civic():
    b = Building("CivicTownHall")
    width, depth = 22.0, 12.0
    base, height = 0.6, 0.6 + 2 * TALL_STOREY
    b.box("sandstone", 0, -1.6, 0, width + 1.0, depth + 4.4, base)
    for i in range(2):                                   # two steps up to the 0.6 m plinth
        b.box("sandstone", 0, -depth / 2 - 3.96 - 0.32 * (1 - i), 0, 9.0, 0.32, 0.2 * (i + 1))
    b.box("cream", 0, 0, base, width, depth, height - base)
    xs = [-9.2, -6.6, 6.6, 9.2]
    for level in range(2):
        z = base + level * TALL_STOREY + 1.0
        b.windows_around(width, depth, z, 1.9, xs, [-3, 0, 3],
                         back_xs=spread(7, width), win_w=1.3, frame="teal")
    for x in (-2.6, 0, 2.6):
        b.window("-y", x, -depth / 2, base + TALL_STOREY + 1.0, 1.3, 1.9, "teal")
    for x in (-2.6, 0, 2.6):
        b.door(x, -depth / 2, base, w=1.3, key="teal")
    for x in (-4.2, -1.4, 1.4, 4.2):                     # portico columns
        b.box("trim", x, -depth / 2 - 2.4, base, 0.45, 0.45, height - base)
    b.box("trim", 0, -depth / 2 - 1.4, height, 10.0, 3.0, 0.4)
    b.gable("terracotta", 0, -depth / 2 - 1.4, height + 0.4, 9.4, 2.4, 1.5, overhang=0.3)
    b.box("trim", 0, 0, height, width + 0.4, depth + 0.4, 0.3)
    b.parapet("cream", 0, 0, height + 0.3, width, depth)
    # Clock tower.
    b.box("cream", 0, 0, height + 0.3, 4.0, 4.0, 3.4)
    b.box("trim", 0, -2.04, height + 1.6, 1.5, 0.08, 1.5)
    b.box("charcoal", 0, -2.1, height + 2.3, 0.1, 0.05, 0.6)
    b.box("charcoal", 0.22, -2.1, height + 2.3, 0.5, 0.05, 0.1)
    b.box("trim", 0, 0, height + 3.7, 4.4, 4.4, 0.25)
    apex = height + 3.95
    b.add("terracotta",
          [(-2.3, -2.3, apex), (2.3, -2.3, apex), (2.3, 2.3, apex), (-2.3, 2.3, apex), (0, 0, apex + 2.4)],
          [(0, 3, 2, 1), (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])
    return b


def research():
    b = Building("ResearchRoboticsLab")
    width, depth = 20.0, 11.0
    height = TALL_STOREY + STOREY
    b.box("charcoal", 0, 0, 0, width + 0.2, depth + 0.2, 0.25)
    b.box("cream", 0, 0, 0.25, width, depth, height - 0.25)
    # Ribbon glazing with mullions on the upper floor.
    for x in spread(10, width, 1.5):
        b.window("-y", x, -depth / 2, TALL_STOREY + 0.9, 1.75, 1.6, "teal")
        b.window("+y", x, depth / 2, TALL_STOREY + 0.9, 1.75, 1.6, "teal")
    for y in (-3, 0, 3):
        b.window("-x", -width / 2, y, TALL_STOREY + 0.9, 2.2, 1.6, "teal")
        b.window("+x", width / 2, y, 1.1, 2.2, 1.8, "teal")
    for x in (-7.8, -5.2, -2.6):
        b.window("-y", x, -depth / 2, 0.9, 2.0, 2.2, "teal")
    b.door(0.6, -depth / 2, w=1.4, key="glass")
    # Workshop roller door for robots and equipment, 4 m x 3 m.
    b.box("charcoal", 6.2, -depth / 2 - 0.05, 0, 4.3, 0.1, 3.15)
    for i in range(10):
        b.box("metal", 6.2, -depth / 2 - 0.11, i * 0.3, 4.0, 0.06, 0.27)
    b.box("teal", 0, -depth / 2 - 0.45, TALL_STOREY - 0.2, width + 0.4, 0.9, 0.2)
    b.parapet("teal", 0, 0, height, width, depth)
    for x in (-6.5, -3.5, -0.5, 2.5):                    # roof solar panels
        for y in (-2.2, 1.8):
            b.box("charcoal", x, y, height + 0.25, 2.4, 1.5, 0.08)
            b.box("metal", x, y, height, 0.12, 0.12, 0.25)
    b.box("metal", 7.0, 1.5, height, 2.6, 2.0, 1.1)      # plant unit
    b.box("metal", 8.6, -2.8, height, 0.14, 0.14, 2.6)   # antenna mast
    b.box("trim", 8.6, -2.8, height + 2.4, 1.2, 0.08, 0.08)
    return b


def warehouse():
    b = Building("HarbourWarehouseTerminal")
    width, depth, eaves = 24.0, 14.0, 5.4
    b.box("charcoal", 0, 0, 0, width + 0.2, depth + 0.2, 0.3)
    b.box("sandstone", 0, 0, 0.3, width, depth, eaves - 0.3)
    b.gable("teal", 0, 0, eaves, width, depth, 2.8, overhang=0.5)
    for x in (-8.0, -2.0, 4.0):                          # loading doors
        b.box("trim", x, -depth / 2 - 0.05, 0, 4.0, 0.1, 4.15)
        for i in range(12):
            b.box("metal", x, -depth / 2 - 0.12, i * 0.33, 3.7, 0.06, 0.3)
        for sx in (-1.95, 1.95):
            b.box("terracotta", x + sx, -depth / 2 - 0.45, 0, 0.18, 0.18, 0.9)
    b.door(9.0, -depth / 2, key="teal")
    b.window("-y", 9.0, -depth / 2, 3.0, 2.0, 1.1, "teal")
    for x in spread(7, width, 2.0):
        b.window("+y", x, depth / 2, 3.2, 1.8, 1.0, "teal")
    for y in (-3.5, 0, 3.5):
        b.window("-x", -width / 2, y, 3.2, 1.8, 1.0, "teal")
        b.window("+x", width / 2, y, 1.0, 2.0, 1.8, "teal")
    for x in spread(6, width, 0.15):                     # wall ribs
        b.box("trim", x, -depth / 2 - 0.08, 4.3, 0.3, 0.16, eaves - 4.3)
    return b


def market():
    b = Building("MarketFrontage")
    bay, depth = 5.0, 8.0
    walls = ("cream", "sandstone", "cream")
    awnings = ("terracotta", "teal", "terracotta")
    for i, (wall, awning) in enumerate(zip(walls, awnings)):
        x = (i - 1) * bay
        height = TALL_STOREY + STOREY + (0.5 if i == 1 else 0.0)
        b.box(wall, x, 0, 0, bay, depth, height)
        front = -depth / 2
        b.window("-y", x - 0.75, front, 0.6, 2.4, 2.1, "teal")
        b.door(x + 1.55, front, w=1.0)
        # Sloped awning, clear of a standing character (lowest edge 2.6 m).
        y0, y1, x0, x1 = front - 1.4, front, x - 2.3, x + 2.3
        b.add(awning,
              [(x0, y0, 2.6), (x1, y0, 2.6), (x1, y1, 3.0), (x0, y1, 3.0),
               (x0, y0, 2.7), (x1, y0, 2.7), (x1, y1, 3.1), (x0, y1, 3.1)],
              [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4),
               (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
        b.box("charcoal", x, front - 0.06, 3.2, 3.6, 0.12, 0.55)        # sign band
        for dx in (-1.2, 1.2):
            b.window("-y", x + dx, front, TALL_STOREY + 0.9, 1.1, 1.4)
            b.window("+y", x + dx, depth / 2, TALL_STOREY + 0.9, 1.1, 1.4)
        b.parapet("trim", x, 0, height, bay, depth, h=0.45, t=0.2)
    return b


def build_kit():
    return [
        residential("CoastalResidential2", 12.0, 8.0, 2, "cream", "terracotta"),
        residential("CoastalResidential3", 14.0, 9.0, 3, "sandstone", "teal"),
        civic(),
        research(),
        warehouse(),
        market(),
    ]


def bounds(building):
    points = [v for verts, _ in building.parts.values() for v in verts]
    return ([min(p[i] for p in points) for i in range(3)],
            [max(p[i] for p in points) for i in range(3)])


def instantiate(building, collection, x):
    root = bpy.data.objects.new(f"BLD_{building.name}", None)
    root.location = (x, 0, 0)
    collection.objects.link(root)
    for key, (verts, faces) in building.parts.items():
        name = f"BLD_{building.name}_{key}"
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        mesh.materials.append(material(key))
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        obj.parent = root
        collection.objects.link(obj)
    return root


def add_review_rig(scene, centre_x, span):
    """Camera and sun for review renders. They are never exported."""
    review = bpy.data.collections.new("KAIRO_Review_Only")
    scene.collection.children.link(review)
    camera = bpy.data.objects.new("CAM_District_Review", bpy.data.cameras.new("CAM_District_Review"))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = span * 1.08
    target = Vector((centre_x, 0, 5))
    camera.location = target + Vector((45, -110, 75))
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    review.objects.link(camera)
    scene.camera = camera
    sun = bpy.data.objects.new("LIGHT_District_Review", bpy.data.lights.new("LIGHT_District_Review", "SUN"))
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    review.objects.link(sun)


def validate(buildings):
    for b in buildings:
        low, _ = bounds(b)
        if abs(low[2]) > 1e-6:
            raise SystemExit(f"{b.name}: lowest point is z={low[2]:.3f}, expected 0")
        if not b.doors:
            raise SystemExit(f"{b.name}: no door")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, help="GLB file to write")
    args = parser.parse_args(argv)
    output = os.path.abspath(args.output)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    kit = bpy.data.collections.new("KAIRO_District_Architecture_Kit")
    scene.collection.children.link(kit)

    buildings = build_kit()
    validate(buildings)
    cursor = 0.0
    print(f"{'building':<26}{'meshes':>7}{'tris':>7}  size W x D x H (m)")
    for b in buildings:
        low, high = bounds(b)
        x = cursor - low[0]
        instantiate(b, kit, x)
        cursor = x + high[0] + GAP
        tris = sum(len(f) - 2 for _, faces in b.parts.values() for f in faces)
        size = " x ".join(f"{high[i] - low[i]:.1f}" for i in range(3))
        print(f"{b.name:<26}{len(b.parts):>7}{tris:>7}  {size}")
    span = cursor - GAP
    add_review_rig(scene, span / 2, span)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in kit.objects:
        obj.select_set(True)
    os.makedirs(os.path.dirname(output), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", use_selection=True,
                              export_yup=True, export_cameras=False, export_lights=False)
    print(f"KAIRO district architecture kit: {len(buildings)} buildings -> {output}")


if __name__ == "__main__":
    main()
