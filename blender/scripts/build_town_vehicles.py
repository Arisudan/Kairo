"""Original school bus, police car and two sports cars -> public/models/vehicles/*.glb.

Run from the repo root (Blender 4.2):
    blender -b --factory-startup -P blender/scripts/build_town_vehicles.py

1 unit = 1 m at real size, Z up, front faces -Y (glTF +Z), origin on the ground.
Traffic keeps left, so the bus door is on +X and the driver sits on -X.
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector

OUT = os.path.abspath("public/models/vehicles")


def linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name, hexcode, rough=0.6, metal=0.0, glow=0.0, alpha=1.0):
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
    if alpha < 1:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
    return mat


# Strokes in a 3 x 5 cell.
LETTERS = {
    "P": [(0, 0, 0, 5), (0, 5, 3, 5), (3, 5, 3, 2.4), (3, 2.4, 0, 2.4)],
    "O": [(0, 0, 0, 5), (0, 5, 3, 5), (3, 5, 3, 0), (3, 0, 0, 0)],
    "L": [(0, 5, 0, 0), (0, 0, 3, 0)],
    "I": [(1.5, 0, 1.5, 5)],
    "C": [(3, 5, 0, 5), (0, 5, 0, 0), (0, 0, 3, 0)],
    "E": [(3, 5, 0, 5), (0, 5, 0, 0), (0, 0, 3, 0), (0, 2.5, 2.4, 2.5)],
    "S": [(3, 5, 0, 5), (0, 5, 0, 2.5), (0, 2.5, 3, 2.5), (3, 2.5, 3, 0), (3, 0, 0, 0)],
    "H": [(0, 0, 0, 5), (3, 0, 3, 5), (0, 2.5, 3, 2.5)],
    "B": [(0, 0, 0, 5), (0, 5, 2.6, 5), (2.6, 5, 2.6, 2.5), (0, 2.5, 3, 2.5), (3, 2.5, 3, 0), (3, 0, 0, 0)],
    "U": [(0, 5, 0, 0), (0, 0, 3, 0), (3, 0, 3, 5)],
}
# For each face of the vehicle: which way it looks and which way reads left to right.
FACES = {"left": ((1, 0, 0), (0, 1, 0)), "right": ((-1, 0, 0), (0, -1, 0)),
         "front": ((0, -1, 0), (1, 0, 0)), "rear": ((0, 1, 0), (-1, 0, 0))}


class Model:
    """Separately bevelled parts gathered into one multi-material mesh."""

    def __init__(self, mats):
        self.bm, self.mats = bmesh.new(), mats

    def merge(self, bm, mat, bevel=0.0, segments=1):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            hard = [e for e in bm.edges if e.calc_face_angle(0) > math.radians(25)]
            bmesh.ops.bevel(bm, geom=hard, offset=bevel, segments=segments, profile=0.5,
                            affect="EDGES", clamp_overlap=True)
        for f in bm.faces:
            f.material_index = self.mats.index(mat)
        mesh = bpy.data.meshes.new("temp")
        bm.to_mesh(mesh)
        bm.free()
        self.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)

    def loft(self, rings, mat, bevel=0.0, segments=1):
        bm = bmesh.new()
        rows = [[bm.verts.new(p) for p in ring] for ring in rings]
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1][::-1])
        n = len(rows[0])
        for a, b in zip(rows, rows[1:]):
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((a[i], b[i], b[j], a[j]))
        self.merge(bm, mat, bevel, segments)

    def box(self, x0, x1, y0, y1, z0, z1, mat, bevel=0.0):
        ring = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        self.loft([[(x, y, z) for x, y in ring] for z in (z0, z1)], mat, bevel)

    def pair(self, x0, x1, *rest, **kw):
        self.box(x0, x1, *rest, **kw)
        self.box(-x1, -x0, *rest, **kw)

    def profile(self, points, half, mat, bevel=0.0, top_half=None, segments=1):
        """Extrude a (y, z) side view across the width, narrowing towards the top."""
        low, high = min(z for _, z in points), max(z for _, z in points)
        width = lambda z: half + ((top_half if top_half else half) - half) * (z - low) / (high - low)
        self.loft([[(s * width(z), y, z) for y, z in points] for s in (-1, 1)], mat, bevel, segments)

    def slab(self, corners, normal, depth, mat):
        n = Vector(normal) * depth
        self.loft([[Vector(c) - n * 0.2 for c in corners], [Vector(c) + n for c in corners]], mat)

    def bar(self, a, b, size, mat):
        a, b = Vector(a), Vector(b)
        along = (b - a).normalized()
        side = along.cross(Vector((1, 0, 0) if abs(along.x) < 0.9 else (0, 0, 1))).normalized() * size / 2
        up = side.cross(along).normalized() * size / 2
        self.loft([[p + side + up, p - side + up, p - side - up, p + side - up] for p in (a, b)], mat)

    def text(self, words, face, centre, height, mat, stroke=0.13):
        """Raised capitals centred on a point of one face."""
        normal, right = (Vector(v) for v in FACES[face])
        unit = height / 5
        width = (len(words) * 4.4 - 1.4) * unit
        half = height * stroke / 2
        for i, letter in enumerate(words):
            for ax, az, bx, bz in LETTERS.get(letter, []):
                a, b = (Vector(centre) + right * (-width / 2 + (i * 4.4 + x) * unit) + Vector((0, 0, (z - 2.5) * unit))
                        for x, z in ((ax, az), (bx, bz)))
                d = (b - a).normalized() * half
                n = normal.cross(d).normalized() * half
                self.slab([a - d - n, b + d - n, b + d + n, a - d + n], normal, 0.012, mat)

    def object(self, name):
        return add(name, self.bm, self.mats)


def add(name, bm, mats, location=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in mats:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    bpy.context.scene.collection.objects.link(obj)
    return obj


def arch(cy, radius, reach, sill, steps=10):
    """Wheel-arch notch from front to rear along the sill."""
    start = math.asin((sill - radius) / reach)
    return [(cy + reach * math.cos(a), radius + reach * math.sin(a))
            for a in (math.pi - start - (math.pi - 2 * start) * i / steps for i in range(steps + 1))]


def wheels(radius, width, x, front, rear, tyre, hub, dark):
    """One shared mesh turned about X, placed four times."""
    w, seg = width / 2, 24
    rings = [(-w * 0.55, 0.12, 1), (-w * 0.45, 0.50, 1), (-w * 0.8, 0.60, 1), (-w, 0.66, 0), (-w, 0.90, 0),
             (-w * 0.75, 1.0, 0), (w * 0.75, 1.0, 0), (w, 0.90, 0), (w, 0.66, 0), (w * 0.8, 0.60, 1),
             (w * 0.45, 0.50, 1), (w * 0.55, 0.12, 1)]
    bm = bmesh.new()
    loops = [[bm.verts.new((px, radius * r * math.cos(2 * math.pi * i / seg), radius * r * math.sin(2 * math.pi * i / seg)))
              for i in range(seg)] for px, r, _ in rings]
    for k in range(1, len(rings)):
        for i in range(seg):
            j = (i + 1) % seg
            face = bm.faces.new((loops[k - 1][i], loops[k - 1][j], loops[k][j], loops[k][i]))
            spoke = k in (1, len(rings) - 1) and i % 4 == 0
            face.material_index = 2 if spoke else rings[k][2]
    for loop in (loops[0], loops[-1]):
        bm.faces.new(loop).material_index = 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    first = None
    for name, sx, y in (("FL", -1, front), ("FR", 1, front), ("RL", -1, rear), ("RR", 1, rear)):
        if first is None:
            first = add("Wheel_" + name, bm, [tyre, hub, dark], (sx * x, y, radius))
        else:
            obj = bpy.data.objects.new("Wheel_" + name, first.data)
            obj.location = (sx * x, y, radius)
            bpy.context.scene.collection.objects.link(obj)


def export(name):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_apply=True,
                              export_cameras=False, export_lights=False, export_texcoords=False,
                              export_animations=False, export_draco_mesh_compression_enable=False)
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
    print(f"wrote {path} ({os.path.getsize(path)} bytes, {tris} triangles)")


def school_bus():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    paint = material("Bus_Paint", "f0b429", 0.42)
    cream = material("Bus_Roof", "f5f1e6", 0.5)
    dark = material("Bus_Trim", "2b2f33", 0.75)
    glass = material("Bus_Glass", "9cc4cc", 0.1, alpha=0.3)
    seat = material("Bus_Seat", "2c6e7a", 0.8)
    steel = material("Bus_Steel", "c9ced1", 0.35, 0.5)
    lamp = material("Bus_Lamp", "fff1c4", 0.25, glow=0.6)
    amber = material("Bus_Amber", "f08a24", 0.3, glow=0.4)
    red = material("Bus_Red", "c92f2a", 0.3, glow=0.4)
    m = Model([paint, cream, dark, glass, seat, steel, lamp, amber, red])
    half, front, rear = 1.15, -3.70, 3.70
    axle_f, axle_r, r = -2.35, 2.15, 0.42
    sill, belt, head, roof = 0.42, 1.30, 2.28, 2.62

    # Lower body with wheel arches; its top is the saloon floor line hidden below the belt.
    m.profile([(front, sill + 0.05), *arch(axle_f, r, 0.54, sill), *arch(axle_r, r, 0.54, sill),
               (rear, sill + 0.05), (rear + 0.02, belt), (front + 0.03, belt), (front - 0.03, 0.95)],
              half, paint, 0.05, segments=2)
    m.box(-0.82, 0.82, front + 0.1, rear - 0.1, 0.34, 0.95, dark)
    # Rub rails and arch lips.
    for z in (0.72, 1.14):
        m.pair(half - 0.01, half + 0.018, front + 0.12, rear - 0.12, z, z + 0.05, dark)
    for cy in (axle_f, axle_r):
        inner, outer = arch(cy, r, 0.54, sill), arch(cy, r, 0.61, sill)
        for i in range(len(inner) - 1):
            for s in (-1, 1):
                ring = [inner[i], outer[i], outer[i + 1], inner[i + 1]]
                m.loft([[(s * (half + d), y, z) for y, z in ring] for d in (-0.01, 0.03)], dark)

    # Saloon: pillars, panes and the band above the windows. The door bay is behind the front axle.
    bays = [front + 0.12, -2.75, -1.80, -0.75, 0.30, 1.35, 2.40, rear - 0.12]
    for y in bays:
        m.pair(half - 0.09, half - 0.01, y - 0.05, y + 0.05, belt - 0.02, head + 0.02, paint)
    for a, b in zip(bays, bays[1:]):
        m.pair(half - 0.06, half - 0.045, a + 0.04, b - 0.04, belt, head, glass)
        if a > -2:                                     # sliding window split and guard rails
            m.pair(half - 0.07, half - 0.03, a, b, 1.86, 1.89, dark)
            for z in (1.46, 1.60):
                m.pair(half - 0.03, half - 0.01, a, b, z, z + 0.025, steel)
    m.pair(half - 0.10, half, front + 0.10, rear - 0.04, head, head + 0.16, paint, bevel=0.015)
    # Roof: a rounded cap running the whole length.
    section = [(-half, head + 0.14), (-half, roof - 0.14), (-half + 0.10, roof - 0.03), (-half + 0.32, roof + 0.05),
               (0, roof + 0.09), (half - 0.32, roof + 0.05), (half - 0.10, roof - 0.03), (half, roof - 0.14),
               (half, head + 0.14)]
    m.loft([[(x * k, y, head + 0.14 + (z - head - 0.14) * h) for x, z in section]
            for y, k, h in ((front + 0.02, 0.93, 0.62), (front + 0.22, 1, 1), (rear - 0.2, 1, 1), (rear, 0.94, 0.7))], cream)
    for y in (-1.4, 1.4):                              # roof hatches
        m.box(-0.35, 0.35, y - 0.35, y + 0.35, roof + 0.06, roof + 0.14, paint, 0.02)

    # Front: windscreen, wipers, name board, grille, lamps, bumper, plate.
    m.box(-half + 0.08, half - 0.08, front + 0.05, front + 0.07, belt, head, glass)
    m.box(-0.035, 0.035, front + 0.02, front + 0.09, belt, head, dark)
    m.box(-half + 0.02, half - 0.02, front - 0.02, front + 0.12, belt - 0.06, belt + 0.03, dark, 0.01)
    m.box(-half + 0.02, half - 0.02, front - 0.04, front + 0.14, head, head + 0.32, paint, 0.03)
    m.box(-0.86, 0.86, front - 0.06, front - 0.03, head + 0.05, head + 0.27, dark)
    m.text("SCHOOL BUS", "front", (0, front - 0.06, head + 0.16), 0.13, lamp, 0.17)
    for x in (-0.55, 0.45):
        m.bar((x, front + 0.01, belt + 0.03), (x + 0.32, front + 0.03, belt + 0.55), 0.02, dark)
    m.box(-0.52, 0.52, front - 0.05, front, 0.74, 1.08, dark, 0.02)
    for z in (0.81, 0.90, 0.99):
        m.box(-0.47, 0.47, front - 0.065, front - 0.04, z, z + 0.03, steel)
    m.pair(0.64, 0.92, front - 0.06, front, 0.78, 0.98, lamp, bevel=0.03)
    m.pair(0.95, 1.06, front - 0.05, front + 0.02, 0.78, 0.98, amber, bevel=0.02)
    m.box(-half + 0.01, half - 0.01, front - 0.05, front + 0.14, 0.36, 0.62, dark, 0.04)
    m.box(-0.26, 0.26, front - 0.065, front - 0.04, 0.44, 0.56, cream)
    # Flashing lamps above both ends.
    for y in (front - 0.05, rear + 0.02):
        m.pair(0.90, 1.06, y - 0.03, y + 0.03, head + 0.09, head + 0.23, amber, bevel=0.02)

    # Rear: window, lettering, lamps, ladder-free bumper.
    m.box(-half + 0.08, half - 0.08, rear - 0.07, rear - 0.05, belt, head, glass)
    m.pair(half - 0.14, half - 0.02, rear - 0.12, rear, belt - 0.02, head + 0.02, paint)
    m.box(-0.05, 0.05, rear - 0.1, rear - 0.02, belt, head, paint)
    m.box(-half + 0.02, half - 0.02, rear - 0.12, rear + 0.02, head, head + 0.30, paint, 0.03)
    m.text("SCHOOL BUS", "rear", (0, rear + 0.02, 1.05), 0.17, dark, 0.17)
    m.pair(0.90, 1.05, rear - 0.01, rear + 0.05, 0.62, 0.90, red, bevel=0.02)
    m.pair(0.76, 0.88, rear - 0.01, rear + 0.05, 0.62, 0.76, amber, bevel=0.015)
    m.box(-half + 0.01, half - 0.01, rear - 0.12, rear + 0.05, 0.36, 0.56, dark, 0.04)
    m.box(-0.26, 0.26, rear + 0.045, rear + 0.06, 0.42, 0.53, cream)

    # Door on the kerb side, behind the front axle, with its stop arm and step.
    x = half
    m.box(x - 0.02, x + 0.022, -1.70, -0.85, 0.50, head - 0.02, dark, 0.01)
    for y0, y1 in ((-1.66, -1.30), (-1.25, -0.89)):
        m.box(x + 0.015, x + 0.030, y0, y1, 0.98, head - 0.08, seat)
        m.box(x + 0.015, x + 0.030, y0, y1, 0.56, 0.92, paint)
        m.box(x + 0.028, x + 0.05, (y0 + y1) / 2 - 0.12, (y0 + y1) / 2 + 0.12, 1.24, 1.27, steel)
    m.box(x - 0.1, x + 0.12, -1.66, -0.89, 0.30, 0.36, steel, 0.01)
    # Lettering between the axles.
    m.text("SCHOOL BUS", "left", (half, 0.38, 0.94), 0.22, dark, 0.17)
    m.text("SCHOOL BUS", "right", (-half, -0.05, 0.94), 0.22, dark, 0.17)
    # Mirrors on arms.
    for s in (-1, 1):
        m.bar((s * 1.08, front + 0.05, 2.2), (s * 1.27, front - 0.16, 2.12), 0.03, dark)
        m.box(*sorted((s * 1.19, s * 1.35)), front - 0.19, front - 0.14, 1.78, 2.12, dark, 0.02)

    # Seats either side of the aisle, the driver's seat and the wheel.
    for y in (-0.35, 0.40, 1.15, 1.90, 2.65, 3.30):
        for s in (-1, 1):
            a, b = sorted((s * 0.28, s * 1.02))
            m.box(a, b, y - 0.22, y + 0.22, belt - 0.02, belt + 0.05, seat)
            m.box(a, b, y + 0.17, y + 0.26, belt, belt + 0.52, seat, 0.03)
            m.box(a + 0.05, b - 0.05, y + 0.19, y + 0.24, belt + 0.52, belt + 0.56, steel)
    m.box(-0.90, -0.42, -2.62, -2.52, belt - 0.02, belt + 0.62, dark, 0.03)
    ring = [Vector((-0.66 + 0.21 * math.cos(a), -3.12 + 0.12 * math.sin(a), belt + 0.16 + 0.17 * math.sin(a)))
            for a in (2 * math.pi * i / 14 for i in range(14))]
    for i in range(14):
        m.bar(ring[i], ring[(i + 1) % 14], 0.03, dark)
    m.bar((-0.66, -3.12, belt + 0.16), (-0.66, -3.36, belt - 0.02), 0.05, dark)
    m.box(-1.02, 1.02, front + 0.12, front + 0.42, belt - 0.02, belt + 0.10, dark, 0.03)

    m.object("Body")
    wheels(r, 0.27, 0.98, axle_f, axle_r, dark, steel, dark)
    export("schoolbus")


def police_car():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    paint = material("Police_Paint", "f5f5f0", 0.35, 0.05)
    navy = material("Police_Navy", "23395b", 0.4, 0.05)
    glass = material("Police_Glass", "2b3e4f", 0.12, 0.2)
    dark = material("Police_Trim", "2b2f33", 0.75)
    steel = material("Police_Hub", "b9bec6", 0.35, 0.6)
    lamp = material("Police_Lamp", "fff3c9", 0.2, glow=0.6)
    tail = material("Police_Tail", "c8323a", 0.3, glow=0.4)
    amber = material("Police_Amber", "f08a24", 0.3)
    b_red = material("Beacon_Red", "e02a2a", 0.25, glow=1.0)
    b_blue = material("Beacon_Blue", "2a5ce0", 0.25, glow=1.0)
    m = Model([paint, navy, glass, dark, steel, lamp, tail, amber, b_red, b_blue])
    half, front, rear = 0.90, -2.24, 2.24
    axle_f, axle_r, r = -1.42, 1.36, 0.33
    sill = 0.24

    # One white shell with wheel arches; the navy flanks are panels laid on it.
    waist = 0.62
    m.profile([(front, 0.34), *arch(axle_f, r, 0.41, sill), *arch(axle_r, r, 0.41, sill), (rear, 0.34),
               (rear + 0.02, waist), (rear - 0.01, 0.90), (rear - 0.10, 0.97), (1.50, 1.00), (-0.98, 0.98),
               (front + 0.42, 0.86), (front + 0.06, 0.76), (front - 0.02, waist)], 0.89, paint, 0.045, segments=2)
    m.box(-0.66, 0.66, front + 0.1, rear - 0.1, 0.20, 0.72, dark)
    for y0, y1 in ((front + 0.09, axle_f - 0.45), (axle_f + 0.45, axle_r - 0.45), (axle_r + 0.45, rear - 0.07)):
        m.pair(0.87, 0.897, y0, y1, 0.30, waist, navy)
    for cy in (axle_f, axle_r):
        inner, outer = arch(cy, r, 0.405, sill), arch(cy, r, 0.455, sill)
        for i in range(len(inner) - 1):
            for s in (-1, 1):
                quad = [inner[i], outer[i], outer[i + 1], inner[i + 1]]
                m.loft([[(s * (half + d), y, z) for y, z in quad] for d in (-0.03, 0.018)], dark)

    # Cabin: glass, roof skin and pillars.
    belt, top = 0.96, 1.43
    a_low, a_top, c_top, c_low = -1.02, -0.38, 0.78, 1.52
    base_w, top_w = 0.80, 0.64
    m.profile([(a_low, belt), (a_top, top), (c_top, top), (c_low, belt)], base_w, glass, 0.02, top_w)
    m.profile([(a_top - 0.05, top - 0.02), (a_top + 0.06, top + 0.05), (c_top - 0.05, top + 0.05), (c_top + 0.07, top - 0.02)],
              top_w + 0.03, paint, 0.025)
    for s in (-1, 1):
        for (y0, y1), w, mat in (((a_low + 0.03, a_top + 0.02), 0.07, paint), ((0.16, 0.18), 0.09, dark),
                                 ((c_low - 0.10, c_top - 0.02), 0.13, paint)):
            m.loft([[(s * (x + d), y + e, z) for d, e in ((-0.03, -w / 2), (0.018, -w / 2), (0.018, w / 2), (-0.03, w / 2))]
                    for x, y, z in ((base_w, y0, belt), (top_w, y1, top))], mat)
        # Mirrors, door gaps, handles, sill.
        m.box(*sorted((s * 0.80, s * 1.00)), -0.80, -0.68, 0.99, 1.10, navy, 0.03)
        for y in (-0.92, 0.17, 1.10):
            m.box(*sorted((s * 0.86, s * 0.905)), y - 0.006, y + 0.006, 0.34, 0.90, dark)
        for y in (0.08, 0.98):
            m.box(*sorted((s * 0.85, s * 0.905)), y - 0.09, y + 0.05, 0.80, 0.835, steel, 0.008)
        m.box(*sorted((s * 0.84, s * 0.915)), -0.96, 0.90, 0.22, 0.31, dark, 0.02)
        # A checked band under the lettering, on the doors only.
        for i in range(11):
            m.box(*sorted((s * 0.89, s * 0.906)), -0.88 + i * 0.16, -0.80 + i * 0.16, 0.35 + 0.07 * (i % 2),
                  0.42 + 0.07 * (i % 2), paint)
    m.text("POLICE", "left", (0.89, -0.44, 0.76), 0.16, navy, 0.15)
    m.text("POLICE", "right", (-0.89, -0.44, 0.76), 0.16, navy, 0.15)
    m.text("POLICE", "rear", (0, rear + 0.005, 0.76), 0.13, navy, 0.15)

    # Nose and tail.
    m.box(-0.88, 0.88, front - 0.06, front + 0.10, 0.24, 0.46, dark, 0.04)
    m.box(-0.88, 0.88, rear - 0.10, rear + 0.06, 0.24, 0.46, dark, 0.04)
    m.box(-0.42, 0.42, front - 0.035, front + 0.05, 0.50, 0.68, dark, 0.02)
    for z in (0.545, 0.60, 0.655):
        m.box(-0.38, 0.38, front - 0.045, front - 0.02, z - 0.008, z + 0.008, steel)
    m.pair(0.50, 0.80, front - 0.035, front + 0.05, 0.55, 0.69, lamp, bevel=0.03)
    m.pair(0.81, 0.885, front - 0.02, front + 0.12, 0.55, 0.67, amber, bevel=0.02)
    m.pair(0.54, 0.86, rear - 0.05, rear + 0.035, 0.64, 0.78, tail, bevel=0.025)
    for y in (front - 0.07, rear + 0.05):
        m.box(-0.26, 0.26, y, y + 0.02, 0.30, 0.41, paint)
    # Push bar.
    for x in (-0.34, 0.34):
        m.box(x - 0.03, x + 0.03, front - 0.11, front - 0.05, 0.28, 0.72, dark, 0.015)
    for z in (0.44, 0.68):
        m.box(-0.40, 0.40, front - 0.12, front - 0.07, z, z + 0.05, dark, 0.015)
    # Light bar: red to the right of the driver's view, blue to the left; aerial at the back.
    m.box(-0.56, 0.56, -0.02, 0.22, top + 0.05, top + 0.09, dark, 0.01)
    m.box(-0.10, 0.10, 0.00, 0.20, top + 0.09, top + 0.18, paint, 0.015)
    m.box(0.12, 0.55, 0.00, 0.20, top + 0.09, top + 0.19, b_blue, 0.03)
    m.box(-0.55, -0.12, 0.00, 0.20, top + 0.09, top + 0.19, b_red, 0.03)
    m.bar((0.3, 0.70, top + 0.04), (0.3, 0.86, top + 0.50), 0.012, dark)

    m.object("Body")
    wheels(r, 0.21, 0.80, axle_f, axle_r, dark, steel, dark)
    export("police")


def sports_car(name, body_hex, wing):
    """A low two-seater of our own; `wing` adds wide arches and a rear wing."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    paint = material("Sport_Paint", body_hex, 0.28, 0.25)
    glass = material("Sport_Glass", "1d2a36", 0.08, 0.3)
    dark = material("Sport_Carbon", "1c1f23", 0.6)
    steel = material("Sport_Hub", "c9ced1", 0.3, 0.7)
    lamp = material("Sport_Lamp", "fff3c9", 0.2, glow=0.8)
    tail = material("Sport_Tail", "e0303a", 0.3, glow=0.7)
    m = Model([paint, glass, dark, steel, lamp, tail])
    half, front, rear = 0.93 if wing else 0.91, -2.20, 2.15
    axle_f, axle_r, r = -1.38, 1.30, 0.35 if wing else 0.34
    sill = 0.20
    m.profile([(front, 0.24), *arch(axle_f, r, 0.43, sill), *arch(axle_r, r, 0.43, sill), (rear, 0.32),
               (rear + 0.03, 0.74), (rear - 0.20, 0.86), (1.05, 0.90), (-0.70, 0.78), (-1.55, 0.66),
               (front + 0.12, 0.46), (front - 0.02, 0.34)], half, paint, 0.07, top_half=half - 0.09, segments=2)
    m.box(-0.66, 0.66, front + 0.15, rear - 0.15, 0.16, 0.55, dark)
    # Cabin, well back and narrow at the top.
    m.profile([(-0.72, 0.76), (-0.02, 1.17), (0.62, 1.16), (1.45, 0.86)], 0.76, glass, 0.03, top_half=0.52)
    m.profile([(-0.05, 1.15), (0.02, 1.20), (0.58, 1.19), (0.72, 1.13)], 0.54, paint, 0.02)
    for s in (-1, 1):
        for cy in (axle_f, axle_r):
            inner, outer = arch(cy, r, 0.425, sill), arch(cy, r, 0.52 if wing else 0.47, sill)
            for i in range(len(inner) - 1):
                ring = [inner[i], outer[i], outer[i + 1], inner[i + 1]]
                m.loft([[(s * (half + d), y, z) for y, z in ring] for d in (-0.04, 0.05 if wing else 0.012)], dark)
        m.box(*sorted((s * 0.84, s * (half + 0.012))), -0.85, 0.85, 0.19, 0.30, dark, 0.02)     # skirt
        m.box(*sorted((s * 0.86, s * (half + 0.006))), 0.35, 0.82, 0.40, 0.62, dark, 0.02)      # side intake
        m.box(*sorted((s * 0.80, s * 1.02)), -0.62, -0.50, 0.82, 0.92, paint, 0.03)              # mirror
        m.box(*sorted((s * 0.36, s * 0.80)), front - 0.015, front + 0.16, 0.45, 0.52, lamp, 0.015)
        m.box(*sorted((s * 0.30, s * 0.82)), rear - 0.02, rear + 0.05, 0.62, 0.68, tail, 0.012)
    m.box(-0.80, 0.80, front - 0.09, front + 0.18, 0.18, 0.27, dark, 0.03)                        # splitter
    m.box(-0.46, 0.46, front - 0.03, front + 0.06, 0.28, 0.40, dark, 0.02)
    m.box(-0.72, 0.72, rear - 0.12, rear + 0.08, 0.20, 0.40, dark, 0.03)                          # diffuser
    for x in (-0.45, -0.25, 0.25, 0.45):
        m.box(x - 0.015, x + 0.015, rear - 0.05, rear + 0.14, 0.17, 0.34, dark)
    for x in (-0.12, 0.12):
        m.box(x - 0.07, x + 0.07, rear + 0.04, rear + 0.11, 0.42, 0.53, steel, 0.02)              # exhausts
    if wing:
        for x in (-0.55, 0.55):
            m.box(x - 0.025, x + 0.025, rear - 0.34, rear - 0.22, 0.82, 1.14, dark)
        m.box(-0.92, 0.92, rear - 0.42, rear - 0.12, 1.14, 1.19, dark, 0.015)
        for s in (-1, 1):
            m.box(*sorted((s * 0.90, s * 0.94)), rear - 0.46, rear - 0.08, 1.07, 1.24, paint, 0.01)
    else:
        m.box(-0.80, 0.80, rear - 0.16, rear + 0.04, 0.85, 0.90, dark, 0.012)                     # lip spoiler
    m.object("Body")
    wheels(r, 0.30 if wing else 0.26, 0.80, axle_f, axle_r, dark, steel, dark)
    export(name)


school_bus()
police_car()
sports_car("sports", "c4271f", False)
sports_car("coupe", "1f6f8b", True)
