"""Original low-poly traffic sedan and taxi.

Run from the repo root:
    blender -b --factory-startup -P blender/scripts/build_traffic_sedan_taxi.py

1 unit = 1 m, Z up, front faces -Y (glTF +Z), origin at ground centre.
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models", "vehicles")

WHEEL_R = 0.12
WHEEL_X = 0.33
ARCH_R = 0.142


def linear(hex_colour):
    def chan(i):
        c = int(hex_colour[i:i + 2], 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (chan(1), chan(3), chan(5), 1.0)


def material(name, hex_colour, rough=0.55, metal=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = linear(hex_colour)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return mat


class Mesh:
    """Accumulates separately bevelled parts into one multi-material mesh."""

    def __init__(self):
        self.verts, self.faces, self.mats, self.slots = [], [], [], []

    def slot(self, mat):
        if mat not in self.slots:
            self.slots.append(mat)
        return self.slots.index(mat)

    def part(self, verts, faces, mat, bevel=0.0):
        bm = bmesh.new()
        vs = [bm.verts.new(v) for v in verts]
        for f in faces:
            bm.faces.new([vs[i] for i in f])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if bevel:
            sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(20)]
            bmesh.ops.bevel(bm, geom=sharp, offset=bevel, segments=1, profile=0.5,
                            affect="EDGES", clamp_overlap=True)
        bm.verts.index_update()
        base, index = len(self.verts), self.slot(mat)
        self.verts += [v.co.copy() for v in bm.verts]
        for f in bm.faces:
            self.faces.append([base + v.index for v in f.verts])
            self.mats.append(index)
        bm.free()

    def prism(self, profile, half_width, mat, bevel=0.0, top_half_width=None):
        """Extrude a (y, z) polygon along X. Optional tumblehome above the lowest z."""
        low = min(z for _, z in profile)
        high = max(z for _, z in profile)

        def width(z):
            if top_half_width is None:
                return half_width
            return half_width + (top_half_width - half_width) * (z - low) / (high - low)

        n = len(profile)
        verts = [(-width(z), y, z) for y, z in profile] + [(width(z), y, z) for y, z in profile]
        faces = [list(range(n)), list(range(n, 2 * n))]
        faces += [[i, (i + 1) % n, (i + 1) % n + n, i + n] for i in range(n)]
        self.part(verts, faces, mat, bevel)

    def box(self, centre, size, mat, bevel=0.0):
        x, y, z = centre
        sx, sy, sz = (s / 2 for s in size)
        verts = [(x + i * sx, y + j * sy, z + k * sz) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
        faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        self.part(verts, faces, mat, bevel)

    def pillar(self, bottom, top, side, x_bottom, x_top, width, mat):
        """Slanted strip on a cabin side, from (y, z) bottom to (y, z) top."""
        verts = []
        for (y, z), x in ((bottom, x_bottom), (top, x_top)):
            for dy in (-width / 2, width / 2):
                for dx in (-0.012, 0.008):
                    verts.append((side * (x + dx), y + dy, z))
        faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        self.part(verts, faces, mat)

    def build(self, name, location=(0, 0, 0)):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.verts, [], self.faces)
        for mat in self.slots:
            data.materials.append(mat)
        for poly, index in zip(data.polygons, self.mats):
            poly.material_index = index
        data.update()
        obj = bpy.data.objects.new(name, data)
        obj.location = location
        bpy.context.scene.collection.objects.link(obj)
        return obj


def arch(centre_y, bottom):
    """Wheel-arch notch points, walking from front to rear along the sill."""
    start = math.asin((bottom - WHEEL_R) / ARCH_R)
    angles = [math.pi - start + (start - (math.pi - start)) * i / 8 for i in range(9)]
    return [(centre_y + ARCH_R * math.cos(a), WHEEL_R + ARCH_R * math.sin(a)) for a in angles]


def wheel(name, x, y, tyre, hub):
    segments = 16
    # (axial offset, radius, material of the band that ends at this point)
    profile = [(-0.036, 0.022, None), (-0.036, 0.062, "spoke"), (-0.045, 0.072, hub),
               (-0.045, 0.102, tyre), (-0.030, WHEEL_R, tyre), (0.030, WHEEL_R, tyre),
               (0.045, 0.102, tyre), (0.045, 0.072, tyre), (0.036, 0.062, hub),
               (0.036, 0.022, "spoke")]
    mesh = Mesh()
    mesh.slot(tyre)
    mesh.slot(hub)
    rings = []
    for offset, radius, _ in profile:
        rings.append(len(mesh.verts))
        for i in range(segments):
            a = 2 * math.pi * i / segments
            mesh.verts.append(Vector((offset, radius * math.cos(a), radius * math.sin(a))))

    def face(indices, mat):
        mesh.faces.append(indices)
        mesh.mats.append(mesh.slot(mat))

    for k in range(1, len(profile)):
        for i in range(segments):
            j = (i + 1) % segments
            mat = profile[k][2]
            if mat == "spoke":
                mat = tyre if i % 3 == 2 else hub
            a, b = rings[k - 1], rings[k]
            face([a + i, a + j, b + j, b + i], mat)
    face([rings[0] + i for i in reversed(range(segments))], hub)
    face([rings[-1] + i for i in range(segments)], hub)
    obj = mesh.build(name, (x, y, WHEEL_R))
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(obj.data)
    bm.free()


def build(spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    paint = material("Paint", spec["paint"], 0.38, 0.15)
    glass = material("Glass", "#2b3e4f", 0.15, 0.2)
    tyre = material("Tyre", "#202226", 0.85)
    trim = material("Trim", "#33363c", 0.7)
    hub = material("Hub", "#b9bec6", 0.35, 0.6)
    head = material("HeadLight", "#fff3c9", 0.2)
    tail = material("TailLight", "#c8323a", 0.3)

    length = spec["length"]
    half = length / 2
    end = half - 0.03  # body face; bumpers take the last 3 cm
    axle = 0.32 * length
    sill = 0.085
    body = Mesh()

    # Lower shell with wheel arches: nose, hood, belt line, deck, tail.
    lower = [(-end, sill)] + arch(-axle, sill) + arch(axle, sill) + [(end, sill)]
    lower += [(end, spec["tail_z"]), (end - 0.035, spec["deck_z"]),
              (spec["cabin"][3], spec["belt_z"]), (spec["cabin"][0], spec["belt_z"]),
              (-end + 0.07, spec["nose_z"] + 0.02), (-end, spec["nose_z"] - 0.035)]
    body.prism(lower, 0.335, paint, bevel=0.022)
    # Dark core closes the arches between the wheels.
    body.box((0, 0, 0.17), (0.55, 2 * end - 0.04, 0.17), trim)

    # Greenhouse: glass volume, painted roof and pillars.
    base_front, roof_front, roof_rear, base_rear = spec["cabin"]
    belt, roof = spec["belt_z"] - 0.004, spec["roof_z"]
    base_w, top_w = 0.308, 0.262
    body.prism([(base_front, belt), (roof_front, roof), (roof_rear, roof), (base_rear, belt)],
               base_w, glass, bevel=0.01, top_half_width=top_w)
    body.prism([(roof_front - 0.018, roof - 0.008), (roof_front + 0.015, roof + 0.032),
                (roof_rear - 0.015, roof + 0.032), (roof_rear + 0.018, roof - 0.008)],
               top_w + 0.012, paint, bevel=0.012)
    b_pillar = (roof_front + roof_rear) / 2 + 0.01
    for side in (-1, 1):
        body.pillar((base_front + 0.012, belt), (roof_front + 0.008, roof), side, base_w, top_w, 0.028, paint)
        body.pillar((b_pillar, belt), (b_pillar, roof), side, base_w, top_w, 0.038, paint)
        body.pillar((base_rear - 0.028, belt), (roof_rear - 0.022, roof), side, base_w, top_w, spec["c_pillar"], paint)
        # Mirrors, handles, side skirts.
        body.box((side * 0.345, base_front + 0.05, belt + 0.035), (0.055, 0.04, 0.042), paint, 0.01)
        for y in (b_pillar - 0.075, b_pillar + 0.095):
            body.box((side * 0.336, y, belt - 0.055), (0.008, 0.055, 0.016), trim)
        body.box((side * 0.325, 0, sill + 0.022), (0.03, 2 * (axle - ARCH_R) - 0.01, 0.045), trim, 0.008)

    for direction, lamp, lamp_z, lamp_x, lamp_w in (
            (-1, head, spec["nose_z"] - 0.075, 0.23, 0.12),
            (1, tail, spec["tail_z"] - 0.055, 0.245, 0.10)):
        body.box((0, direction * (half - 0.036), 0.135), (0.69, 0.062, 0.085), trim, 0.018)
        for side in (-1, 1):
            body.box((side * lamp_x, direction * (end + 0.001), lamp_z), (lamp_w, 0.022, 0.05), lamp, 0.008)
        body.box((0, direction * (half - 0.004), 0.135), (0.15, 0.008, 0.04), hub)  # plate
    body.box((0, -end - 0.001, spec["nose_z"] - 0.08), (0.24, 0.014, 0.055), trim, 0.006)  # grille

    if spec["taxi"]:
        sign_y = (roof_front + roof_rear) / 2 - 0.03
        top = roof + 0.028
        body.box((0, sign_y, top + 0.01), (0.22, 0.09, 0.022), trim, 0.006)
        body.box((0, sign_y, top + 0.052), (0.26, 0.075, 0.066), head, 0.018)
        for y in (sign_y - 0.04, sign_y + 0.04):
            body.box((0, y, top + 0.052), (0.13, 0.008, 0.028), trim)
        # Two-row chequer band on the doors.
        for side in (-1, 1):
            for i in range(10):
                body.box((side * 0.336, -0.18 + 0.04 * i, 0.232 + 0.026 * (i % 2)),
                         (0.006, 0.04, 0.026), trim)
        # Roof rear spoiler lip and upright bull-bar on the nose.
        body.box((0, roof_rear + 0.025, roof + 0.012), (0.46, 0.05, 0.018), trim, 0.006)
        for x in (-0.14, 0.14):
            body.box((x, -half + 0.012, 0.19), (0.028, 0.024, 0.09), trim, 0.006)
        body.box((0, -half + 0.012, 0.228), (0.33, 0.022, 0.022), trim, 0.006)
    else:
        # Boot lid lip and roof aerial fin.
        body.box((0, end - 0.055, spec["deck_z"] + 0.006), (0.52, 0.035, 0.016), trim, 0.005)
        body.prism([(roof_rear - 0.09, roof + 0.028), (roof_rear - 0.035, roof + 0.07),
                    (roof_rear - 0.025, roof + 0.028)], 0.012, trim)

    body.build("Body")
    for name, sx, sy in (("Wheel_FL", -1, -1), ("Wheel_FR", 1, -1), ("Wheel_RL", -1, 1), ("Wheel_RR", 1, 1)):
        wheel(name, sx * WHEEL_X, sy * axle, tyre, hub)

    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, spec["name"] + ".glb"), export_format="GLB",
        export_yup=True, export_apply=True, export_cameras=False, export_lights=False,
        export_draco_mesh_compression_enable=False, export_image_format="NONE",
        export_texcoords=False, export_animations=False)


SEDAN = dict(name="sedan", taxi=False, paint="#3b729c", length=1.38,
             nose_z=0.305, belt_z=0.355, deck_z=0.362, tail_z=0.325,
             cabin=(-0.23, -0.07, 0.19, 0.39), roof_z=0.535, c_pillar=0.06)
TAXI = dict(name="taxi", taxi=True, paint="#e6b832", length=1.24,
            nose_z=0.32, belt_z=0.365, deck_z=0.372, tail_z=0.35,
            cabin=(-0.25, -0.13, 0.33, 0.46), roof_z=0.585, c_pillar=0.085)

for car in (SEDAN, TAXI):
    build(car)
