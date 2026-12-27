"""Original twin-engine airliner -> public/models/vehicles/airliner.glb.

Run from the repo root, in Blender 4.2 or later:
    blender -b --factory-startup -P blender/scripts/build_airliner.py
or with the `bpy` module installed: python blender/scripts/build_airliner.py

1 unit = 1 m, Z up, nose faces -Y (glTF +Z), origin on the ground amidships.
The undercarriage is its own node, "Gear", so the game can fold it away in flight. "DoorPort" is an
empty at the sill of the forward left door, where a boarding bridge docks.
Colours are painted on the vertices, so the whole aircraft is three materials.
"""
import math
import os

import bpy  # first: with the `bpy` module, bmesh comes from it
import bmesh

OUT = os.path.abspath("public/models/vehicles/airliner.glb")
AXIS, R = 3.3, 1.75
NOSE, TAIL = -16.0, 16.0

bpy.ops.wm.read_factory_settings(use_empty=True)


def linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb(code):
    return tuple(linear(int(code[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


def material(name, rough, metal):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return mat


PAINT, METAL, GLASS = 0, 1, 2
MATS = [material("Air_Paint", 0.3, 0.0), material("Air_Metal", 0.28, 0.75), material("Air_Glass", 0.08, 0.5)]
WHITE, BELLY, BLUE, NAVY = rgb("f4f6f7"), rgb("c3cad0"), rgb("1f56b0"), rgb("173a7d")
WING, STEEL, DARK, PANE = rgb("c6ccd1"), rgb("d2d6d9"), rgb("1e2226"), rgb("1b2935")
LINE, RED, GREEN = rgb("8b949b"), rgb("ff2a20"), rgb("22e05a")

parts = {}


def mesh_for(node):
    if node not in parts:
        bm = bmesh.new()
        parts[node] = (bm, bm.loops.layers.float_color.new("Color"))
    return parts[node]


def faces(polygons, colour, mat=PAINT, node="Plane", smooth=True):
    """Adds polygons of points, sharing the points that coincide. `colour` may depend on the centre."""
    bm, layer = mesh_for(node)
    seen = {}

    def vert(p):
        key = tuple(round(c, 4) for c in p)
        if key not in seen:
            seen[key] = bm.verts.new(p)
        return seen[key]

    made = []
    for polygon in polygons:
        ring = []
        for p in polygon:
            v = vert(p)
            if v not in ring:
                ring.append(v)
        if len(ring) < 3:
            continue
        face = bm.faces.new(ring)
        face.material_index = mat
        face.smooth = smooth
        c = colour(face.calc_center_median()) if callable(colour) else colour
        for loop in face.loops:
            loop[layer] = c
        made.append(face)
    return made


def outward(made, node="Plane"):
    bmesh.ops.recalc_face_normals(parts[node][0], faces=made)


def loft(rings, colour, mat=PAINT, node="Plane", caps=True, smooth=True):
    n = len(rings[0])
    polygons = [(a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]) for a, b in zip(rings, rings[1:]) for i in range(n)]
    if caps:
        polygons += [rings[0], rings[-1][::-1]]
    outward(faces(polygons, colour, mat, node, smooth), node)


def box(x0, x1, y0, y1, z0, z1, colour, mat=PAINT, node="Plane"):
    x0, x1 = sorted((x0, x1))
    ring = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    loft([[(x, y, z) for x, y in ring] for z in (z0, z1)], colour, mat, node, smooth=False)


# --- fuselage ------------------------------------------------------------------
def section(y):
    """Radius and rise of the fuselage at a station: a blunt, drooped nose and an upswept tail."""
    if y < -11.4:
        t = max(0.0, (y - NOSE) / 4.6)
        return R * (1 - (1 - t) ** 2.15) ** 0.58, -0.52 * (1 - t) ** 1.7
    if y > 6.0:
        t = (y - 6.0) / 10.0
        r = R * (1 - 0.9 * t ** 1.55)
        return r, (R - r) * 0.72
    return R, 0.0


def skin(y, angle, off=0.0):
    r, rise = section(y)
    return ((r + off) * math.cos(angle), y, AXIS + rise + (r + off) * math.sin(angle))


SIDES = 36
stations = [NOSE + 4.6 * (i / 11) ** 1.7 for i in range(12)] + [-6.0, 0.0, 6.0] + [6 + 10 * (i / 9) for i in range(1, 10)]
loft([[skin(y, 2 * math.pi * i / SIDES) for i in range(SIDES)] for y in stations], lambda c: BELLY if c.z < AXIS + section(c.y)[1] - section(c.y)[0] * 0.45 else WHITE)


def patch(y0, y1, a0, a1, colour, mat=PAINT, off=0.012, skew=0.0, ny=1, na=2):
    """A panel lying on the skin between two stations and two angles (degrees)."""
    def at(i, j):
        a = math.radians(a0 + (a1 - a0) * j / na)
        return skin(y0 + (y1 - y0) * i / ny + skew * j / na, a, off)
    made = faces([(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)) for i in range(ny) for j in range(na)], colour, mat)
    outward_from_axis(made)


def outward_from_axis(made, node="Plane"):
    for f in made:
        c = f.calc_center_median()
        f.normal_update()
        if f.normal.x * c.x + f.normal.z * (c.z - AXIS) < 0:
            f.normal_flip()


for side in (0, 1):
    m = (lambda a: a) if side == 0 else (lambda a: 180 - a)
    # Flight deck: three panes a side.
    for y0, y1, a0, a1, skew in ((-14.78, -14.02, 88, 62, 0.06), (-14.70, -13.86, 59, 38, 0.22), (-14.42, -13.58, 35, 19, 0.16)):
        patch(y0, y1, m(a0), m(a1), PANE, GLASS, 0.02, skew, 3, 3)
    # Cabin windows, broken at the wing exits.
    y = -9.9
    while y < 8.4:
        patch(y, y + 0.27, m(8), m(21), PANE, GLASS, 0.014)
        y += 0.62
    # Doors: an outline, then the leaf, with its window.
    low, high = math.degrees(math.asin(-0.55 / R)), math.degrees(math.asin(1.28 / R))
    for y0 in (-11.6, 9.2):
        patch(y0 - 0.05, y0 + 1.0, m(low - 2), m(high + 2), LINE, PAINT, 0.012, 0, 2, 6)
        patch(y0, y0 + 0.95, m(low), m(high), WHITE, PAINT, 0.022, 0, 2, 6)
        patch(y0 + 0.34, y0 + 0.6, m(16), m(26), PANE, GLASS, 0.03)
    # Hold door, low on the right.
    if side:
        patch(-7.6, -5.7, 180 + 14, 180 + 42, LINE, PAINT, 0.012, 0, 1, 4)
        patch(-7.54, -5.76, 180 + 16, 180 + 40, BELLY, PAINT, 0.02, 0, 1, 4)


# The name, drawn here as strokes on a grid one unit high, so that no font is involved.
ARC = [(math.cos(math.radians(a)), math.sin(math.radians(a))) for a in range(-90, 91, 18)]
LETTERS = {
    "K": (0.68, [[(0, 0), (0, 1)], [(0.6, 1), (0.04, 0.42)], [(0.2, 0.58), (0.62, 0)]]),
    "A": (0.84, [[(0, 0), (0.38, 1)], [(0.38, 1), (0.76, 0)], [(0.14, 0.3), (0.62, 0.3)]]),
    "I": (0.22, [[(0, 0), (0, 1)]]),
    "R": (0.72, [[(0, 0), (0, 1)], [(0, 1), (0.34, 1)], [(0, 0.48), (0.34, 0.48)], [(0.34 + 0.26 * c, 0.74 + 0.26 * n) for c, n in ARC], [(0.28, 0.48), (0.6, 0)]]),
    "O": (0.96, [[(0.44 + 0.44 * math.cos(math.radians(a)), 0.5 + 0.5 * math.sin(math.radians(a))) for a in range(0, 361, 15)]]),
}


def title(text, size, y, z, side):
    """Lettering pressed on to the side of the fuselage, reading from the nose on the left side."""
    width, gap = 0.15, 0.16
    span = sum(LETTERS[c][0] for c in text) + gap * (len(text) - 1)
    mesh = bpy.data.meshes.new("Title")
    points, quads, at = [], [], -span / 2
    for c in text:
        for stroke in LETTERS[c][1]:
            # Mitred joints, so a curve is one unbroken band.
            normals = []
            for i in range(len(stroke)):
                (x0, y0), (x1, y1) = stroke[max(0, i - 1)], stroke[min(len(stroke) - 1, i + 1)]
                length = math.hypot(x1 - x0, y1 - y0)
                normals.append((-(y1 - y0) / length, (x1 - x0) / length))
            if stroke[0] == stroke[-1] or math.dist(stroke[0], stroke[-1]) < 1e-6:
                normals[0] = normals[-1] = (1.0, 0.0) if normals[0][0] > 0 else (-1.0, 0.0)
            first = len(points)
            for (px, py), (nx, ny) in zip(stroke, normals):
                points += [((at + px + nx * width / 2) * size, (py + ny * width / 2) * size, 0), ((at + px - nx * width / 2) * size, (py - ny * width / 2) * size, 0)]
            quads += [(first + 2 * i, first + 2 * i + 1, first + 2 * i + 3, first + 2 * i + 2) for i in range(len(stroke) - 1)]
        at += LETTERS[c][0] + gap
    mesh.from_pydata(points, [], quads)
    # Sliced into narrow bands, so that it bends with the fuselage instead of cutting through it.
    flat = bmesh.new()
    flat.from_mesh(mesh)
    for i in range(1, 12):
        bmesh.ops.bisect_plane(flat, geom=flat.verts[:] + flat.edges[:] + flat.faces[:], plane_co=(0, size * i / 12, 0), plane_no=(0, 1, 0))
    flat.to_mesh(mesh)
    flat.free()
    polygons = []
    for poly in mesh.polygons:
        ring = []
        for i in poly.vertices:
            v = mesh.vertices[i].co
            h = z + v.y
            ring.append((side * (math.sqrt(max(0, R * R - (h - AXIS) ** 2)) + 0.024), y + side * v.x, h))
        polygons.append(ring)
    outward_from_axis(faces(polygons, NAVY, smooth=False))
    bpy.data.meshes.remove(mesh)


for side in (1, -1):
    title("KAIRO", 0.8, -6.9, AXIS + 0.82, side)

# Wing-root fairing.
loft([[(x * k, y, z) for x, z in ((-1.7, 1.75), (-1.35, 1.32), (1.35, 1.32), (1.7, 1.75), (1.75, 2.6), (-1.75, 2.6))] for y, k in ((-4.9, 0.55), (-3.4, 1.02), (2.6, 1.02), (4.6, 0.5))], BELLY)

FOIL = [(0.0, 0.0), (0.04, 0.42), (0.16, 0.85), (0.36, 1.0), (0.64, 0.66), (1.0, 0.03), (0.64, -0.24), (0.36, -0.5), (0.12, -0.42)]


def foil(s, x, lead, chord, z, thick):
    return [(s * x, lead + chord * u, z + thick * v) for u, v in FOIL]


def wing(s, sections, colour):
    loft([foil(s, *q) for q in sections], colour)


def cylinder(x, z, rows, colour, mat=PAINT, sides=24, node="Plane", caps=False):
    loft([[(x + r * math.cos(2 * math.pi * i / sides), y, z + r * math.sin(2 * math.pi * i / sides)) for i in range(sides)] for y, r in rows], colour, mat, node, caps)


for s in (-1, 1):
    # Root, the kink behind the engine, tip, then the sharklet curving up.
    wing(s, [(1.2, -4.0, 6.4, 2.25, 0.48), (5.6, -1.6, 4.0, 2.62, 0.34), (13.9, 2.5, 1.75, 3.45, 0.14)], WING)
    wing(s, [(13.9, 2.5, 1.75, 3.45, 0.14), (14.5, 2.95, 1.55, 3.62, 0.11), (14.85, 3.4, 1.3, 4.05, 0.08), (15.0, 4.1, 0.75, 5.35, 0.04)], lambda c: BLUE if c.z > 3.6 else WING)
    # Flap tracks and control-surface gaps.
    for x, y, z in ((3.4, 1.9, 2.18), (7.6, 2.1, 2.62), (10.6, 3.0, 2.95)):
        loft([[(s * x + dx * k, y + dy, z + dz * k) for dx, dz in ((-0.14, 0), (0, -0.22), (0.14, 0), (0, 0.16))] for dy, k in ((-1.5, 0.2), (-0.4, 1), (0.9, 0.7), (1.5, 0.1))], WING)
    lamp = GREEN if s < 0 else RED
    box(s * 14.0, s * 14.4, 2.62, 2.8, 3.46, 3.56, lamp)
    # Tailplane.
    wing(s, [(0.45, 11.9, 3.1, 4.05, 0.24), (6.1, 14.5, 1.25, 4.62, 0.09)], WING)
    # Engine: nacelle with a polished lip, fan and spinner, core and plug, and the pylon.
    x, z = s * 5.4, 1.52
    cylinder(x, z, [(-4.86, 1.02), (-4.3, 1.12), (-3.2, 1.13), (-2.0, 1.02), (-1.25, 0.86)], WHITE)
    cylinder(x, z, [(-4.72, 0.86), (-4.98, 0.9), (-5.05, 0.97), (-4.98, 1.02), (-4.84, 1.026)], STEEL, METAL)
    faces_ring = [(-4.72, 0.86), (-4.25, 0.84)]
    inner = [[(x + r * math.cos(2 * math.pi * i / 24), y, z + r * math.sin(2 * math.pi * i / 24)) for i in range(24)] for y, r in faces_ring]
    made = faces([(a[i], a[(i + 1) % 24], b[(i + 1) % 24], b[i]) for a, b in [inner] for i in range(24)], DARK)
    for f in made:
        f.normal_update()
        c = f.calc_center_median()
        if f.normal.x * (c.x - x) + f.normal.z * (c.z - z) > 0:
            f.normal_flip()
    # Fan blades, twisted, in front of a dark disc.
    disc = [(x + 0.85 * math.cos(2 * math.pi * i / 24), -4.24, z + 0.85 * math.sin(2 * math.pi * i / 24)) for i in range(24)]
    made = faces([disc], DARK)
    for f in made:
        f.normal_update()
        if f.normal.y > 0:
            f.normal_flip()
    for i in range(18):
        a = 2 * math.pi * i / 18
        b = a + 0.24
        blade = [(x + r * math.cos(t), y, z + r * math.sin(t)) for r, t, y in ((0.24, a, -4.42), (0.82, a, -4.4), (0.82, b, -4.28), (0.24, b, -4.3))]
        for f in faces([blade], rgb("777f86"), METAL):
            f.normal_update()
            if f.normal.y > 0:
                f.normal_flip()
    cylinder(x, z, [(-4.82, 0.015), (-4.68, 0.13), (-4.36, 0.25)], DARK)
    cylinder(x, z, [(-1.4, 0.84), (-1.25, 0.62), (-0.55, 0.5)], STEEL, METAL)
    cylinder(x, z, [(-0.7, 0.36), (0.0, 0.02)], DARK, METAL, 16)
    loft([[(x + dx, y, zz) for dx, y, zz in ((-0.12, y0, z0), (0.12, y0, z0), (0.12, y1, z0), (-0.12, y1, z0))] for y0, y1, z0 in ((-3.9, -0.6, 2.5), (-1.9, 0.9, 2.86))], WHITE, smooth=False)

# --- fin, with a white device -----------------------------------------------------
loft([[(0, y, z), (-t, y + c * 0.3, z), (0, y + c, z), (t, y + c * 0.3, z)][::-1] for y, c, z, t in
      ((8.0, 6.7, 4.75, 0.05), (9.9, 5.0, 5.3, 0.17), (13.6, 2.35, 10.3, 0.08))], lambda c: BLUE)
for s in (-1, 1):
    for lead, z0, rise in ((11.55, 6.3, 0.5), (12.05, 7.15, 0.42), (12.6, 7.95, 0.34)):
        made = faces([[(s * 0.185, lead, z0), (s * 0.13, lead + 2.2, z0 + 0.75), (s * 0.12, lead + 2.25, z0 + 0.75 + rise * 0.5), (s * 0.175, lead + 0.4, z0 + rise)]], WHITE, smooth=False)
        for f in made:
            f.normal_update()
            if f.normal.x * s < 0:
                f.normal_flip()
cylinder(0, AXIS + section(15.95)[1], [(15.7, 0.2), (16.0, 0.16)], DARK, METAL, 12, caps=True)
box(-0.03, 0.03, -3.2, -2.7, AXIS + R - 0.02, AXIS + R + 0.32, WHITE)
box(-0.09, 0.09, 0.5, 0.75, AXIS + R - 0.02, AXIS + R + 0.1, RED)

# --- undercarriage -------------------------------------------------------------
for x, y, radius, twin in ((0, -11.0, 0.42, 0.26), (-2.6, -0.4, 0.6, 0.44), (2.6, -0.4, 0.6, 0.44)):
    side = (x > 0) - (x < 0)
    cylinder_rows = [(radius, 0.1), (1.25, 0.1), (1.27, 0.15), (2.5, 0.15)]
    loft([[(x + r * math.cos(2 * math.pi * i / 10), y + r * math.sin(2 * math.pi * i / 10), z) for i in range(10)] for z, r in cylinder_rows], STEEL, METAL, "Gear", True)
    box(x - twin, x + twin, y - 0.07, y + 0.07, radius - 0.07, radius + 0.07, STEEL, METAL, "Gear")
    loft([[(x + dx, yy + dy, zz) for dx, dy in ((-0.05, -0.05), (0.05, -0.05), (0.05, 0.05), (-0.05, 0.05))] for yy, zz in ((y, 1.15), (y + 1.1, 2.4))], STEEL, METAL, "Gear", smooth=False)
    if side:
        box(x + side * 0.24, x + side * 0.3, y - 0.42, y + 0.42, 1.15, 2.35, WHITE, PAINT, "Gear")
    else:
        for dx in (-0.42, 0.38):
            box(dx, dx + 0.04, y - 0.7, y + 0.5, 1.2, 1.75, WHITE, PAINT, "Gear")
        box(-0.16, 0.16, y - 0.2, y - 0.12, 1.45, 1.62, rgb("fff6df"), PAINT, "Gear")
    for wx in (x - twin, x + twin):
        for rows, colour in ((((-0.17, 0.78), (-0.12, 0.98), (0.12, 0.98), (0.17, 0.78)), DARK), (((-0.175, 0.5), (0.175, 0.5)), STEEL)):
            loft([[(wx + dx, y + radius * k * math.cos(2 * math.pi * i / 20), radius + radius * k * math.sin(2 * math.pi * i / 20)) for i in range(20)] for dx, k in rows], colour, PAINT, "Gear")

for name, (bm, layer) in parts.items():
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in MATS:
        mesh.materials.append(m)
    mesh.set_sharp_from_angle(angle=math.radians(38))
    mesh.color_attributes.active_color_index = 0
    mesh.color_attributes.render_color_index = 0
    bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, mesh))
door = bpy.data.objects.new("DoorPort", None)
door.location = (R, -11.125, AXIS - 0.55)
bpy.context.scene.collection.objects.link(door)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_apply=True,
                          export_cameras=False, export_lights=False, export_texcoords=False,
                          export_vertex_color="ACTIVE", export_draco_mesh_compression_enable=False)
tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
print(f"wrote {OUT} ({os.path.getsize(OUT)} bytes, {tris} triangles)")
