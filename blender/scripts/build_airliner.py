"""Original twin-engine airliner -> public/models/vehicles/airliner.glb.

Run from the repo root (Blender 4.2):
    blender -b --factory-startup -P blender/scripts/build_airliner.py

1 unit = 1 m, Z up, nose faces -Y (glTF +Z), origin on the ground amidships.
The undercarriage is its own node, "Gear", so the game can fold it away in flight.
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector

OUT = os.path.abspath("public/models/vehicles/airliner.glb")

bpy.ops.wm.read_factory_settings(use_empty=True)


def linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name, hexcode, rough=0.5, metal=0.0, glow=0.0):
    rgb = [linear(int(hexcode[i:i + 2], 16) / 255) for i in (0, 2, 4)]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if glow:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
        bsdf.inputs["Emission Strength"].default_value = glow
    return mat


WHITE = material("Air_White", "f5f5f0", 0.35)
TEAL = material("Air_Teal", "2c6e7a", 0.4)
CORAL = material("Air_Coral", "c4452f", 0.4)
GREY = material("Air_Wing", "c9ced1", 0.4, 0.2)
DARK = material("Air_Dark", "2b2f33", 0.6)
GLASS = material("Air_Glass", "2b3e4f", 0.1, 0.2)
RED = material("Air_NavRed", "e02a2a", 0.3, glow=1.0)
GREEN = material("Air_NavGreen", "3fbf5f", 0.3, glow=1.0)
MATS = [WHITE, TEAL, CORAL, GREY, DARK, GLASS, RED, GREEN]

parts = {}


def part(node):
    return parts.setdefault(node, bmesh.new())


def loft(rings, mat, node="Plane", caps=True, mat_for=None):
    bm = bmesh.new()
    rows = [[bm.verts.new(p) for p in ring] for ring in rings]
    if caps:
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1][::-1])
    n = len(rows[0])
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], b[i], b[j], a[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.material_index = MATS.index(mat_for(f.calc_center_median()) if mat_for else mat)
    mesh = bpy.data.meshes.new("temp")
    bm.to_mesh(mesh)
    bm.free()
    part(node).from_mesh(mesh)
    bpy.data.meshes.remove(mesh)


def box(x0, x1, y0, y1, z0, z1, mat, node="Plane"):
    ring = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    loft([[(x, y, z) for x, y in ring] for z in (z0, z1)], mat, node)


def circle(y, radius, z, sides=20, x=0.0):
    return [(x + radius * math.cos(2 * math.pi * i / sides), y, z + radius * math.sin(2 * math.pi * i / sides))
            for i in range(sides)]


# --- fuselage: blunt nose at -Y, upswept tail at +Y ----------------------------
AXIS, R = 3.3, 1.75
stations = [(-16.0, 0.12, -0.45), (-15.5, 0.70, -0.32), (-14.6, 1.18, -0.18), (-13.2, 1.58, -0.04),
            (-11.6, R, 0.0), (7.0, R, 0.0), (10.0, 1.50, 0.20), (13.0, 0.95, 0.60), (16.0, 0.22, 1.05)]
loft([circle(y, r, AXIS + dz) for y, r, dz in stations], WHITE,
     mat_for=lambda c: TEAL if c.z < AXIS - 0.75 else WHITE)
# Cockpit glazing and two rows of cabin windows.
for s in (-1, 1):
    for x0, y0 in ((0.12, -14.75), (0.72, -14.35)):
        loft([[(s * x0, y0, AXIS + 0.62), (s * (x0 + 0.5), y0 + 0.25, AXIS + 0.55),
               (s * (x0 + 0.5), y0 + 0.25, AXIS + 0.98), (s * x0, y0 + 0.05, AXIS + 1.06)],
              [(s * x0, y0 + 0.35, AXIS + 0.80), (s * (x0 + 0.5), y0 + 0.6, AXIS + 0.73),
               (s * (x0 + 0.5), y0 + 0.6, AXIS + 1.16), (s * x0, y0 + 0.4, AXIS + 1.24)]], GLASS)
    y = -10.4
    while y < 7.0:
        box(*sorted((s * 1.70, s * 1.765)), y, y + 0.28, AXIS + 0.22, AXIS + 0.62, GLASS)
        y += 0.72
    for y in (-11.6, 7.4):  # doors
        box(*sorted((s * 1.66, s * 1.758)), y, y + 0.95, AXIS - 0.55, AXIS + 1.0, GREY)
    box(*sorted((s * 1.70, s * 1.77)), -10.6, 7.2, AXIS - 0.12, AXIS + 0.04, CORAL)


def wing(s, root_y, root_chord, tip_y, tip_chord, root_x, tip_x, z0, z1, thick, mat):
    def section(x, lead, chord, z, t):
        return [(s * x, lead, z), (s * x, lead + chord * 0.3, z + t), (s * x, lead + chord, z),
                (s * x, lead + chord * 0.3, z - t * 0.55)]
    loft([section(root_x, root_y, root_chord, z0, thick), section(tip_x, tip_y, tip_chord, z1, thick * 0.35)], mat)


for s, lamp in ((-1, GREEN), (1, RED)):
    wing(s, -3.6, 5.4, 2.6, 1.6, 1.3, 14.6, 2.5, 3.7, 0.36, GREY)
    box(*sorted((s * 14.55, s * 14.75)), 2.6, 3.9, 3.62, 3.78, lamp)
    # Winglet and tailplane.
    loft([[(s * 14.6, 2.6, 3.7), (s * 14.6, 4.2, 3.7), (s * 14.66, 4.2, 3.7), (s * 14.66, 2.6, 3.7)],
          [(s * 15.2, 3.9, 5.3), (s * 15.2, 4.7, 5.3), (s * 15.26, 4.7, 5.3), (s * 15.26, 3.9, 5.3)]], TEAL)
    wing(s, 11.4, 2.9, 14.6, 1.1, 0.5, 6.2, 4.0, 4.5, 0.18, GREY)
    # Engine under the wing, with its pylon.
    x, z = s * 5.4, 1.55
    loft([circle(y, r, z, 16, x) for y, r in ((-4.6, 0.86), (-4.2, 0.98), (-2.4, 0.94), (-0.9, 0.62))], TEAL)
    loft([circle(y, r, z, 16, x) for y, r in ((-4.66, 0.66), (-4.55, 0.66))], DARK)
    loft([circle(y, r, z, 12, x) for y, r in ((-4.9, 0.02), (-4.64, 0.24))], GREY)
    box(x - 0.12, x + 0.12, -3.2, -0.6, z + 0.7, 2.75, GREY)

# Fin: swept, in two colours.
def fin(y0, c0, z0, y1, c1, z1, mat):
    loft([[(-t, y, z), (0, y - 0.1, z), (t, y, z), (0, y + c, z)] for y, c, z, t in
          ((y0, c0, z0, 0.16), (y1, c1, z1, 0.08))], mat)


fin(9.4, 5.6, 4.6, 12.0, 3.9, 7.4, TEAL)
fin(12.0, 3.9, 7.4, 13.9, 2.6, 9.6, CORAL)

# --- undercarriage -------------------------------------------------------------
for x, y, radius, twin in ((0, -11.0, 0.45, 0.28), (-2.6, -0.4, 0.62, 0.42), (2.6, -0.4, 0.62, 0.42)):
    box(x - 0.09, x + 0.09, y - 0.09, y + 0.09, radius, 2.3, GREY, "Gear")
    box(x - twin, x + twin, y - 0.06, y + 0.06, radius - 0.06, radius + 0.06, GREY, "Gear")
    for wx in (x - twin, x + twin):
        loft([[(wx + dx, y + radius * k * math.cos(2 * math.pi * i / 16), radius + radius * k * math.sin(2 * math.pi * i / 16))
               for i in range(16)] for dx, k in ((-0.16, 0.82), (-0.11, 1.0), (0.11, 1.0), (0.16, 0.82))], DARK, "Gear")

for name, bm in parts.items():
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in MATS:
        mesh.materials.append(m)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, mesh))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_apply=True,
                          export_cameras=False, export_lights=False, export_texcoords=False,
                          export_draco_mesh_compression_enable=False)
tris = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
print(f"wrote {OUT} ({os.path.getsize(OUT)} bytes, {tris} triangles)")
