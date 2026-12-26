"""Original double-ended passenger ferry -> public/models/vehicles/ferry.glb.

Run from the repo root (Blender 4.2):
    blender -b --factory-startup -P blender/scripts/build_ferry.py

1 unit = 1 m, Z up, length along Y, origin at sea datum amidships.
Every part is mirrored by a half turn about Z, so the boat looks the same whichever
end leads: the game turns it round between crossings and nobody can tell.
Doors, deck height and gangway hinges match FERRY_* in
src/game/transport/TransportManager.ts; tests/ferry-model.test.mjs checks them.
"""
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

OUT = os.path.abspath("public/models/vehicles/ferry.glb")

DECK = 1.4
HALF_L = 9.0
HALF_W = 3.5
CABIN_X = 2.5
CABIN_Y = 5.0
DOOR = 0.6                         # half width of the doorway
GATE = 0.78                        # half width of the gap in the deck rail
GANGWAY = 3.418                    # hinge to foot
RAIL = 1.05

bpy.ops.wm.read_factory_settings(use_empty=True)


def linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name, hexcode, rough=0.6, metal=0.0, glow=0.0, alpha=1.0):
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
    if alpha < 1:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
    mat.use_backface_culling = True
    return mat


WHITE = material("Ferry_White", "f5f5f0", rough=0.45)
TEAL = material("Ferry_Teal", "2c6e7a", rough=0.45)
RED = material("Ferry_Red", "c4452f", rough=0.55)
TIMBER = material("Ferry_Deck", "b88b5a", rough=0.8)
SEAT = material("Ferry_Seat", "35586b", rough=0.75)
DARK = material("Ferry_Rubber", "2b2f33", rough=0.85)
STEEL = material("Ferry_Steel", "c9ced1", rough=0.35, metal=0.5)
LAMP = material("Ferry_Lamp", "ffe6a8", rough=0.3, glow=1.0)
GLASS = material("Ferry_Glass", "9cc4cc", rough=0.08, alpha=0.24)
MATS = [WHITE, TEAL, RED, TIMBER, SEAT, DARK, STEEL, LAMP, GLASS]


class Part:
    """One mesh; `twice` adds each piece again after a half turn about Z."""

    def __init__(self, twice):
        self.bm = bmesh.new()
        self.turns = [Matrix.Identity(4)] + ([Matrix.Rotation(math.pi, 4, "Z")] if twice else [])

    def merge(self, bm, mat, bevel=0.0, once=False):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            hard = [e for e in bm.edges if e.calc_face_angle(0) > math.radians(25)]
            bmesh.ops.bevel(bm, geom=hard, offset=bevel, segments=1, profile=0.5,
                            affect="EDGES", clamp_overlap=True)
        for f in bm.faces:
            f.material_index = MATS.index(mat)
        for turn in self.turns[:1] if once else self.turns:
            mesh = bpy.data.meshes.new("temp")
            bm.to_mesh(mesh)
            mesh.transform(turn)
            self.bm.from_mesh(mesh)
            bpy.data.meshes.remove(mesh)
        bm.free()

    def loft(self, rings, mat, bevel=0.0, once=False, caps=True):
        """Skin between matching closed loops of points."""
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
        self.merge(bm, mat, bevel, once)

    def box(self, x0, x1, y0, y1, z0, z1, mat, bevel=0.0, once=False):
        ring = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        self.loft([[(x, y, z) for x, y in ring] for z in (z0, z1)], mat, bevel, once)

    def bar(self, a, b, width, height, mat):
        """A straight rail from a to b, `height` measured upwards."""
        a, b = Vector(a), Vector(b)
        along = (b - a).normalized()
        side = along.cross(Vector((0, 0, 1)))
        side = (side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))) * width / 2
        up = side.cross(along).normalized() * height / 2
        self.loft([[p + side + up, p - side + up, p - side - up, p + side - up] for p in (a, b)], mat)

    def tube(self, x, y, z0, z1, r0, r1, mat, sides=12, once=False):
        ring = [(math.cos(2 * math.pi * i / sides), math.sin(2 * math.pi * i / sides)) for i in range(sides)]
        self.loft([[(x + r * c, y + r * s, z) for c, s in ring] for r, z in ((r0, z0), (r1, z1))], mat, once=once)

    def ring(self, centre, radius, thick, sides=12):
        """A lifebuoy lying against a cabin side wall, in four red and white quarters."""
        x, y, z = centre
        for quarter in range(4):
            loops = []
            for i in range(sides // 4 + 1):
                a = 2 * math.pi * (quarter / 4 + i / sides)
                loops.append([(x + dx, y + (radius + dr) * math.cos(a), z + (radius + dr) * math.sin(a))
                              for dx, dr in ((0, -thick), (thick, 0), (0, thick))])
            self.loft(loops, RED if quarter % 2 else WHITE)

    def object(self, name, location=(0, 0, 0)):
        mesh = bpy.data.meshes.new(name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for m in MATS:
            mesh.materials.append(m)
        obj = bpy.data.objects.new(name, mesh)
        obj.location = location
        bpy.context.scene.collection.objects.link(obj)
        return obj


def beam(u):
    """Half width of the deck, 0..1 of full, at u = -1..1 along the length."""
    u = abs(u)
    return 1.0 if u <= 0.42 else max(0.06, max(0.0, 1 - ((u - 0.42) / 0.58) ** 2.3) ** 0.72)


def outline(width, length, z, steps=30):
    """Plan of the hull at one height, anticlockwise from the +X side amidships."""
    us = [math.sin(math.pi / 2 * (i / steps * 2 - 1)) for i in range(steps + 1)]
    right = [(width * beam(u), length * u, z) for u in us]
    return right + [(-x, -y, z) for x, y, _ in right]


def edge(u, inset=0.09):
    return Vector(((HALF_W - inset) * beam(u), (HALF_L - inset) * u, DECK))


# --- hull: flared bands from the keel to the deck, both ends alike ------------
boat = Part(twice=True)
LEVELS = [(-0.80, 2.45, 7.4), (-0.32, 3.18, 8.35), (-0.12, 3.26, 8.5), (0.55, 3.40, 8.78),
          (0.95, 3.46, 8.9), (DECK, HALF_W, HALF_L)]
rings = [outline(w, l, z) for z, w, l in LEVELS]
for i, mat in enumerate((RED, RED, WHITE, TEAL, WHITE)):
    boat.loft(rings[i:i + 2], mat, once=True, caps=False)
boat.loft([outline(2.44, 7.39, -0.80), outline(2.45, 7.4, -0.79)], RED, once=True)
boat.loft([outline(HALF_W, HALF_L, DECK - 0.05), outline(HALF_W, HALF_L, DECK)], TIMBER, once=True)

# Rubbing strake, broken where the gangways fold up.
US = [i / 24 for i in range(-24, 25)]
for a, b in zip(US, US[1:]):
    p, q = (Vector((3.46 * beam(u) + 0.02, 8.92 * u, 1.0)) for u in (a, b))
    boat.bar(p, q, 0.12, 0.16, DARK)

# Tyre fenders hung on the pier sides.
for y in (-3.4, -1.7, 1.7, 3.4):
    sides = 10
    loops = []
    for i in range(sides + 1):
        a = 2 * math.pi * i / sides
        loops.append([(3.42 + dx, y + r * math.cos(a), 0.62 + r * math.sin(a))
                      for dx, r in ((0, 0.16), (0.17, 0.2), (0.17, 0.32), (0, 0.36))])
    boat.loft(loops, DARK, caps=False)

# --- deck rail: posts, two rails and a toe board, open at the gangways --------
g = GATE / (HALF_L - 0.09)
stops = [g + (1 - g) * i / 11 for i in range(12)]
for s in (1, -1):
    for i, u in enumerate(stops):
        p = edge(s * u)
        boat.bar(p, p + Vector((0, 0, RAIL)), 0.06, 0.06, WHITE)
        if i + 1 < len(stops):
            q = edge(s * stops[i + 1])
            for z, w, h, mat in ((RAIL, 0.09, 0.06, TIMBER), (0.68, 0.035, 0.035, WHITE),
                                 (0.36, 0.035, 0.035, WHITE), (0.07, 0.05, 0.14, TEAL)):
                up = Vector((0, 0, z))
                boat.bar(p + up, q + up, w, h, mat)
# The rail closes across each blunt end.
tip = edge(1)
for z in (RAIL, 0.68, 0.36):
    up = Vector((0, 0, z))
    boat.bar(tip + up, Vector((-tip.x, tip.y, DECK)) + up, 0.06, 0.05, TIMBER if z == RAIL else WHITE)

# --- open decks: bench, bollards, anchor winch --------------------------------
boat.box(-1.3, 1.3, 5.25, 5.7, DECK + 0.38, DECK + 0.45, TIMBER, 0.015)
boat.box(-1.3, 1.3, 5.10, 5.16, DECK + 0.55, DECK + 0.92, TIMBER, 0.015)
for x in (-1.1, 0, 1.1):
    boat.box(x - 0.04, x + 0.04, 5.12, 5.65, DECK, DECK + 0.38, DARK)
    boat.box(x - 0.03, x + 0.03, 5.10, 5.14, DECK + 0.38, DECK + 0.92, DARK)
for x in (-1.25, 1.25):
    boat.tube(x, 7.0, DECK, DECK + 0.34, 0.09, 0.09, DARK, 8)
    boat.tube(x, 7.0, DECK + 0.34, DECK + 0.42, 0.15, 0.15, DARK, 8)
boat.box(-0.4, 0.4, 7.15, 7.65, DECK, DECK + 0.3, TEAL, 0.03)
boat.tube(0, 7.4, DECK + 0.3, DECK + 0.62, 0.16, 0.12, STEEL, 10)

# --- cabin: hollow, two doorways amidships, windows all round -----------------
WALL = 0.15
IN = CABIN_X - WALL
SILL, HEAD, TOP = 2.3, 3.5, 3.8
for y0, y1 in ((DOOR, CABIN_Y), (-CABIN_Y, -DOOR)):
    boat.box(IN, CABIN_X, y0, y1, DECK, SILL, WHITE)
    boat.box(IN + 0.055, IN + 0.085, y0 + 0.1, y1 - 0.1, SILL, HEAD, GLASS)
    boat.box(CABIN_X, CABIN_X + 0.02, y0 + 0.12, y1, 1.62, 1.80, TEAL)
for y in (0.72, 2.12, 3.52, 4.9):
    for s in (1, -1):
        boat.box(IN, CABIN_X, s * y - 0.1, s * y + 0.1, SILL, HEAD, WHITE)
boat.box(IN, CABIN_X, -CABIN_Y, CABIN_Y, HEAD, TOP, TEAL)
for s in (1, -1):                  # door frame, standing proud of the wall
    boat.box(IN - 0.03, CABIN_X + 0.05, s * 0.66 - 0.06, s * 0.66 + 0.06, DECK, HEAD, TEAL)
boat.box(IN - 0.03, CABIN_X + 0.05, -0.72, 0.72, HEAD - 0.1, HEAD + 0.02, TEAL)
boat.box(IN - 0.04, CABIN_X + 0.1, -DOOR, DOOR, DECK, DECK + 0.02, STEEL)
boat.box(-IN, IN, CABIN_Y - WALL, CABIN_Y, DECK, SILL, WHITE)
boat.box(-IN, IN, CABIN_Y - WALL, CABIN_Y, HEAD, TOP, TEAL)
boat.box(-IN, IN, CABIN_Y - 0.09, CABIN_Y - 0.06, SILL, HEAD, GLASS)
for x in (-2.25, -0.75, 0.75, 2.25):
    boat.box(x - 0.1, x + 0.1, CABIN_Y - WALL, CABIN_Y, SILL, HEAD, WHITE)
boat.box(-2.75, 2.75, -5.3, 5.3, TOP, TOP + 0.14, WHITE, 0.04, once=True)

# Benches face outwards from the doors; aisles run along both side walls.
for y in (1.5, 3.4):
    boat.box(-1.3, 1.3, y - 0.25, y + 0.25, DECK + 0.38, DECK + 0.45, SEAT, 0.02)
    boat.box(-1.3, 1.3, y - 0.34, y - 0.27, DECK + 0.45, DECK + 0.95, SEAT, 0.02)
    for x in (-1.05, 1.05):
        boat.box(x - 0.05, x + 0.05, y - 0.32, y + 0.2, DECK, DECK + 0.38, STEEL)
for y in (0.95, 3.2):              # ceiling lights and grab poles
    boat.box(-0.5, 0.5, y - 0.07, y + 0.07, TOP - 0.05, TOP, LAMP)
boat.tube(1.42, 1.18, DECK, TOP, 0.022, 0.022, STEEL, 6)
boat.tube(-1.42, 1.18, DECK, TOP, 0.022, 0.022, STEEL, 6)

# Lifebuoys either side of each door.
for y in (-1.42, 1.42):
    boat.ring((CABIN_X + 0.02, y, 2.06), 0.23, 0.06)

# KAIRO in raised letters on each side of the roof edge; strokes in a 3 x 5 cell.
LETTERS = {
    "K": [((0, 0), (0, 5)), ((0, 2.3), (3, 5)), ((0.9, 3.1), (3, 0))],
    "A": [((0, 0), (1.5, 5)), ((1.5, 5), (3, 0)), ((0.6, 1.7), (2.4, 1.7))],
    "I": [((1.5, 0), (1.5, 5))],
    "R": [((0, 0), (0, 5)), ((0, 5), (3, 5)), ((3, 5), (3, 2.5)), ((3, 2.5), (0, 2.5)), ((1.4, 2.5), (3, 0))],
    "O": [((0, 0), (0, 5)), ((0, 5), (3, 5)), ((3, 5), (3, 0)), ((3, 0), (0, 0))],
}
SIZE = 0.1
boat.box(2.62, 2.68, -1.55, 1.55, TOP + 0.14, TOP + 0.86, TEAL, 0.02)
for i, letter in enumerate("KAIRO"):
    for (ax, az), (bx, bz) in LETTERS[letter]:
        # From outside, looking at the +X wall, +Y is to the right.
        a, b = ((2.69, -1.28 + 0.56 * i + px * SIZE, TOP + 0.25 + pz * SIZE) for px, pz in ((ax, az), (bx, bz)))
        d = (Vector(b) - Vector(a)).normalized() * 0.03
        boat.bar(Vector(a) - d, Vector(b) + d, 0.04 if abs(d.z) < 0.02 else 0.065, 0.065 if abs(d.z) < 0.02 else 0.04, WHITE)

# --- roof: wheelhouse with raked windows, twin funnels, mast, rafts -----------
ROOF = TOP + 0.14
boat.box(-1.25, 1.25, -1.5, 1.5, ROOF, ROOF + 0.95, WHITE, 0.04, once=True)
low = [(-1.2, -1.45), (1.2, -1.45), (1.2, 1.45), (-1.2, 1.45)]
high = [(-1.3, -1.65), (1.3, -1.65), (1.3, 1.65), (-1.3, 1.65)]
W0, W1 = ROOF + 0.95, ROOF + 1.85
boat.loft([[(x * 0.97, y * 0.97, z) for x, y in r] for r, z in ((low, W0), (high, W1))], SEAT, once=True)
for i in range(4):
    j = (i + 1) % 4
    for k in (0, 1 / 3, 2 / 3):
        a, b = (Vector((r[i][0] + (r[j][0] - r[i][0]) * k, r[i][1] + (r[j][1] - r[i][1]) * k, z))
                for r, z in ((low, W0), (high, W1)))
        both = boat.turns
        boat.turns = boat.turns[:1]
        boat.bar(a, b, 0.09, 0.09, WHITE)
        boat.turns = both
boat.box(-1.5, 1.5, -1.85, 1.85, W1, W1 + 0.13, TEAL, 0.03, once=True)
boat.tube(0, 0, W1 + 0.13, W1 + 1.75, 0.06, 0.035, WHITE, 8, once=True)
boat.box(-0.6, 0.6, -0.05, 0.05, W1 + 1.1, W1 + 1.17, WHITE, once=True)
boat.box(-0.5, 0.5, -0.07, 0.07, W1 + 0.62, W1 + 0.74, DARK, 0.02, once=True)
boat.tube(0, 0, W1 + 1.75, W1 + 1.9, 0.08, 0.08, LAMP, 8, once=True)
boat.box(-0.14, 0.14, 1.86, 1.98, W1 - 0.02, W1 + 0.12, LAMP, 0.02)
boat.tube(1.7, 3.1, ROOF, ROOF + 1.1, 0.36, 0.32, RED, 14)
boat.tube(1.7, 3.1, ROOF + 1.1, ROOF + 1.34, 0.33, 0.31, DARK, 14)
boat.tube(1.7, 3.1, ROOF + 0.6, ROOF + 0.8, 0.355, 0.345, WHITE, 14)
for y in (2.75, 3.65):             # raft canisters
    ring = [(math.cos(2 * math.pi * i / 10) * 0.24, math.sin(2 * math.pi * i / 10) * 0.24) for i in range(10)]
    boat.loft([[(x, y + a, ROOF + 0.32 + b) for a, b in ring] for x in (-2.1, -1.1)], WHITE)
    for x in (-1.85, -1.35):
        boat.box(x - 0.04, x + 0.04, y - 0.27, y + 0.27, ROOF, ROOF + 0.12, DARK)

boat.object("Ferry_Boat")


# --- gangways: modelled level, reaching out from the hinge at the deck edge ---
def gangway(name, s):
    part = Part(twice=False)
    span = lambda a, b: sorted((s * a, s * b))
    part.box(*span(0, GANGWAY), -0.6, 0.6, -0.08, -0.02, TIMBER)
    for y in (-0.62, 0.62):
        part.box(*span(0, GANGWAY), y - 0.03, y + 0.03, -0.12, 0.05, TEAL)
        part.bar((s * 0.1, y, 0.86), (s * (GANGWAY - 0.1), y, 0.86), 0.05, 0.05, WHITE)
        part.bar((s * 0.1, y, 0.46), (s * (GANGWAY - 0.1), y, 0.46), 0.03, 0.03, WHITE)
        for i in range(5):
            x = 0.1 + (GANGWAY - 0.2) * i / 4
            part.bar((s * x, y, 0.0), (s * x, y, 0.88), 0.045, 0.045, WHITE)
    for i in range(1, 12):         # treads
        x = GANGWAY * i / 12
        part.box(*span(x - 0.02, x + 0.02), -0.57, 0.57, -0.02, 0.005, DARK)
    part.object(name, (s * HALF_W, 0, DECK))


gangway("Ferry_Gangway_Right", 1)
gangway("Ferry_Gangway_Left", -1)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True,
                          export_apply=True, export_cameras=False,
                          export_lights=False, export_texcoords=False,
                          export_draco_mesh_compression_enable=False)
tris = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
print(f"wrote {OUT} ({os.path.getsize(OUT)} bytes, {tris} triangles)")
