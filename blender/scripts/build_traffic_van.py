"""Original low-poly delivery van -> public/models/vehicles/van.glb.

Run from the repo root:
    blender -b --factory-startup -P blender/scripts/build_traffic_van.py

1 unit = 1 m, Z up, front faces -Y (glTF +Z), origin on the ground under the van.
"""
import math
import os

import bmesh
import bpy

OUT = os.path.abspath("public/models/vehicles/van.glb")

LENGTH = 1.55
HALF_W = 0.34                      # body shell half width
WHEEL_R = 0.12
WHEEL_X = 0.33
WHEEL_Y = 0.32 * LENGTH
ARCH_R = 0.142

bpy.ops.wm.read_factory_settings(use_empty=True)


def linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name, hexcode, rough=0.6, metal=0.0, glow=0.0):
    rgb = [linear(int(hexcode[i:i + 2], 16) / 255) for i in (0, 2, 4)]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if glow:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
        bsdf.inputs["Emission Strength"].default_value = glow
    mat.diffuse_color = (*rgb, 1)
    return mat


PAINT = material("Van_Paint", "d96b43", rough=0.42)
GLASS = material("Van_Glass", "2b3e4f", rough=0.15, metal=0.2)
TRIM = material("Van_Trim", "33373d", rough=0.7)
HEAD = material("Van_Headlight", "fff1c4", rough=0.25, glow=0.6)
TAIL = material("Van_Taillight", "c92f2a", rough=0.3, glow=0.4)
TYRE = material("Van_Tyre", "202226", rough=0.9)
HUB = material("Van_Hub", "b9bec4", rough=0.35, metal=0.6)
BODY_MATS = [PAINT, GLASS, TRIM, HEAD, TAIL]

body = bmesh.new()


def merge(bm, mat, bevel=0.0, segments=1):
    """Recalculate normals, optionally bevel hard edges, append to the body."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        hard = [e for e in bm.edges if e.calc_face_angle(0) > math.radians(25)]
        bmesh.ops.bevel(bm, geom=hard, offset=bevel, segments=segments,
                        profile=0.5, affect="EDGES", clamp_overlap=True)
    index = BODY_MATS.index(mat)
    for f in bm.faces:
        f.material_index = index
    temp = bpy.data.meshes.new("temp")
    bm.to_mesh(temp)
    bm.free()
    body.from_mesh(temp)
    bpy.data.meshes.remove(temp)


def prism(a, b, mat, bevel=0.0, segments=1):
    """Solid between two matching point loops."""
    bm = bmesh.new()
    va = [bm.verts.new(p) for p in a]
    vb = [bm.verts.new(p) for p in b]
    bm.faces.new(va)
    bm.faces.new(vb[::-1])
    for i in range(len(va)):
        j = (i + 1) % len(va)
        bm.faces.new((va[i], vb[i], vb[j], va[j]))
    merge(bm, mat, bevel, segments)


def box(x0, x1, y0, y1, z0, z1, mat, bevel=0.0):
    prism([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)],
          [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], mat, bevel)


def side(points, mat, depth=0.004, base=HALF_W):
    """Panel given in (y, z), applied to both body sides."""
    for s in (-1, 1):
        prism([(s * (base - 0.002), y, z) for y, z in points],
              [(s * (base + depth), y, z) for y, z in points], mat)


def strip(y0, y1, z0, z1):
    side([(y0, z0), (y1, z0), (y1, z1), (y0, z1)], TRIM, depth=0.002)


# --- shell: side profile with wheel arches, extruded across the width ---------
def arch(cy, z_floor, steps=8):
    start = math.asin((z_floor - WHEEL_R) / ARCH_R)
    for i in range(steps + 1):
        a = math.pi - start - (math.pi - 2 * start) * i / steps
        yield (cy + ARCH_R * math.cos(a), WHEEL_R + ARCH_R * math.sin(a))


FLOOR = 0.11
profile = [(-0.750, FLOOR), *arch(-WHEEL_Y, FLOOR), *arch(WHEEL_Y, FLOOR),
           (0.750, FLOOR), (0.755, 0.16), (0.755, 0.775), (0.700, 0.830),
           (-0.270, 0.830), (-0.385, 0.805), (-0.600, 0.515),
           (-0.725, 0.470), (-0.755, 0.420), (-0.755, 0.150)]
prism([(-HALF_W, y, z) for y, z in profile],
      [(HALF_W, y, z) for y, z in profile], PAINT, bevel=0.022, segments=2)

# --- windscreen: slab lying on the sloped face --------------------------------
foot, head = (-0.600, 0.515), (-0.385, 0.805)
dy, dz = head[0] - foot[0], head[1] - foot[1]
ny, nz = -dz / math.hypot(dy, dz), dy / math.hypot(dy, dz)


def screen(x, t, off):
    return (x, foot[0] + dy * t + ny * off, foot[1] + dz * t + nz * off)


corners = [(-0.295, 0.11), (0.295, 0.11), (0.275, 0.90), (-0.275, 0.90)]
prism([screen(x, t, -0.002) for x, t in corners],
      [screen(x, t, 0.005) for x, t in corners], GLASS)

# --- side windows -------------------------------------------------------------
side([(-0.535, 0.545), (-0.215, 0.545), (-0.215, 0.755), (-0.380, 0.755)], GLASS)
side([(-0.140, 0.545), (0.175, 0.545), (0.175, 0.755), (-0.140, 0.755)], GLASS)

# --- door lines, slide track, handles ----------------------------------------
LINE = 0.007
for y in (-0.190, -0.170, 0.205):          # cab door rear, sliding door edges
    strip(y, y + LINE, 0.160, 0.785)
strip(-0.170, 0.212, 0.785, 0.785 + LINE)  # sliding door top and bottom
strip(-0.170, 0.212, 0.160, 0.160 + LINE)
strip(-0.560, -0.553, 0.270, 0.520)        # cab door front edge
strip(0.212, 0.640, 0.490, 0.502)          # slide track
side([(-0.265, 0.490), (-0.215, 0.490), (-0.215, 0.508), (-0.265, 0.508)],
     TRIM, depth=0.010)
side([(-0.145, 0.490), (-0.095, 0.490), (-0.095, 0.508), (-0.145, 0.508)],
     TRIM, depth=0.010)

# --- wheel arch trims and sills ----------------------------------------------
for cy in (-WHEEL_Y, WHEEL_Y):
    inner = list(arch(cy, FLOOR + 0.004, 8))
    outer = [(cy + (y - cy) * 1.16, WHEEL_R + (z - WHEEL_R) * 1.16)
             for y, z in inner]
    for i in range(len(inner) - 1):
        side([inner[i], outer[i], outer[i + 1], inner[i + 1]], TRIM, depth=0.008)
side([(-0.325, 0.112), (0.325, 0.112), (0.325, 0.150), (-0.325, 0.150)],
     TRIM, depth=0.006)

# --- bumpers, grille, lights --------------------------------------------------
box(-0.335, 0.335, -LENGTH / 2, -0.730, 0.130, 0.225, TRIM, bevel=0.012)
box(-0.335, 0.335, 0.730, LENGTH / 2, 0.130, 0.225, TRIM, bevel=0.012)
box(-0.140, 0.140, -0.761, -0.750, 0.255, 0.355, TRIM, bevel=0.004)
for z in (0.280, 0.310):
    box(-0.120, 0.120, -0.764, -0.758, z, z + 0.008, PAINT)
for s in (-1, 1):
    box(*sorted((s * 0.175, s * 0.295)), -0.766, -0.750, 0.300, 0.370,
        HEAD, bevel=0.010)
    box(*sorted((s * 0.250, s * 0.310)), 0.750, 0.765, 0.330, 0.470,
        TAIL, bevel=0.006)
    # mirrors: stalk plus housing, widest point of the van
    box(*sorted((s * 0.335, s * 0.362)), -0.490, -0.470, 0.545, 0.565, TRIM)
    box(*sorted((s * 0.350, s * 0.380)), -0.505, -0.460, 0.545, 0.635,
        TRIM, bevel=0.008)

# --- rear doors ---------------------------------------------------------------
box(-0.004, 0.004, 0.752, 0.757, 0.240, 0.760, TRIM)
for s in (-1, 1):
    box(*sorted((s * 0.035, s * 0.250)), 0.752, 0.759, 0.560, 0.735,
        GLASS, bevel=0.003)
    box(*sorted((s * 0.020, s * 0.055)), 0.752, 0.766, 0.460, 0.478, TRIM)


def make_mesh(name, bm, mats):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in mats:
        mesh.materials.append(m)
    return mesh


def add_object(name, mesh, location=(0, 0, 0)):
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    bpy.context.scene.collection.objects.link(obj)
    return obj


add_object("Body", make_mesh("Body", body, BODY_MATS))


# --- wheels: surface of revolution about X, origin at the hub -----------------
def wheel(segments=20):
    bm = bmesh.new()
    # (x, radius, material of the band ending at this ring); 0 tyre, 1 hub
    rings = [(-0.046, 0.030, 1), (-0.042, 0.066, 1), (-0.045, 0.076, 0),
             (-0.045, 0.102, 0), (-0.030, WHEEL_R, 0), (0.030, WHEEL_R, 0),
             (0.045, 0.102, 0), (0.045, 0.076, 0), (0.042, 0.066, 1),
             (0.046, 0.030, 1)]
    loops = []
    for x, r, _ in rings:
        loops.append([bm.verts.new((x, r * math.cos(2 * math.pi * i / segments),
                                    r * math.sin(2 * math.pi * i / segments)))
                      for i in range(segments)])
    for k in range(len(rings) - 1):
        for i in range(segments):
            j = (i + 1) % segments
            f = bm.faces.new((loops[k][i], loops[k][j],
                              loops[k + 1][j], loops[k + 1][i]))
            f.material_index = rings[k + 1][2]
    for loop in (loops[0], loops[-1]):
        bm.faces.new(loop).material_index = 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


wheel_mesh = make_mesh("Wheel", wheel(), [TYRE, HUB])   # shared: smaller GLB
for name, sx, sy in (("FL", -1, -1), ("FR", 1, -1), ("RL", -1, 1), ("RR", 1, 1)):
    add_object("Wheel_" + name, wheel_mesh,
               (sx * WHEEL_X, sy * WHEEL_Y, WHEEL_R))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True,
                          export_apply=True, export_cameras=False,
                          export_lights=False, export_texcoords=False,
                          export_draco_mesh_compression_enable=False)
print(f"wrote {OUT} ({os.path.getsize(OUT)} bytes)")
