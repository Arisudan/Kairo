"""Shared shapes for the flyable fleet: see build_fleet.py.

1 unit = 1 m, Z up, nose faces -Y (glTF +Z), so the left side is +X. The origin is on the ground.
Colours are painted on the vertices; every aircraft uses the same three materials. Nodes:
Plane (the airframe), Detail (windows, doors, lettering: close to only), Gear, any rotors and
propellers (turning about their own origin), and Far (a few hundred triangles for the distance).
"""
import math

import bpy  # first: with the `bpy` module, bmesh comes from it
from mathutils.bvhtree import BVHTree
import bmesh

PAINT, METAL, GLASS = 0, 1, 2
TAU = 2 * math.pi


def linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb(code):
    return tuple(linear(int(code[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


STEEL, DARK, PANE, TYRE = rgb("c4c9cd"), rgb("1e2226"), rgb("16232e"), rgb("202225")
WHITE, LINE, RED, GREEN = rgb("f4f6f7"), rgb("8b949b"), rgb("ff2a20"), rgb("22e05a")
YELLOW = rgb("e9b010")


class Craft:
    def __init__(self):
        self.parts = {}
        self.pivots = {}

    def mesh_for(self, node):
        if node not in self.parts:
            bm = bmesh.new()
            self.parts[node] = (bm, bm.loops.layers.float_color.new("Color"))
        return self.parts[node]

    def faces(self, polygons, colour, mat=PAINT, node="Plane", smooth=True):
        bm, layer = self.mesh_for(node)
        px, py, pz = self.pivots.get(node, (0, 0, 0))
        seen, made = {}, []
        for polygon in polygons:
            ring = []
            for p in polygon:
                key = tuple(round(c, 4) for c in p)
                if key not in seen:
                    seen[key] = bm.verts.new((p[0] - px, p[1] - py, p[2] - pz))
                if seen[key] not in ring:
                    ring.append(seen[key])
            if len(ring) < 3:
                continue
            face = bm.faces.new(ring)
            face.material_index = mat
            face.smooth = smooth
            centre = [sum(p[i] for p in polygon) / len(polygon) for i in range(3)]
            c = colour(*centre) if callable(colour) else colour
            for loop in face.loops:
                loop[layer] = c
            made.append(face)
        return made

    def loft(self, rings, colour, mat=PAINT, node="Plane", caps=True, smooth=True):
        n = len(rings[0])
        polygons = [(a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]) for a, b in zip(rings, rings[1:]) for i in range(n)]
        if caps:
            polygons += [rings[0], rings[-1][::-1]]
        made = self.faces(polygons, colour, mat, node, smooth)
        bmesh.ops.recalc_face_normals(self.mesh_for(node)[0], faces=made)
        return made

    def face_to(self, polygons, colour, look, mat=PAINT, node="Detail", smooth=False):
        """Polygons turned to face along `look`, a direction or a function of their centre."""
        for polygon in polygons:
            for f in self.faces([polygon], colour, mat, node, smooth):
                f.normal_update()
                c = [sum(p[i] for p in polygon) / len(polygon) for i in range(3)]
                d = look(*c) if callable(look) else look
                if sum(f.normal[i] * d[i] for i in range(3)) < 0:
                    f.normal_flip()

    def box(self, x0, x1, y0, y1, z0, z1, colour, mat=PAINT, node="Plane"):
        ring = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        self.loft([[(x, y, z) for x, y in ring] for z in (z0, z1)], colour, mat, node, smooth=False)

    def tube(self, x, z, rows, colour, mat=PAINT, sides=20, node="Plane", caps=False, squash=1.0):
        """Turned about an axis along the aircraft: rows of (y, radius)."""
        self.loft([[(x + r * math.cos(TAU * i / sides), y, z + squash * r * math.sin(TAU * i / sides)) for i in range(sides)] for y, r in rows], colour, mat, node, caps)

    def post(self, x, y, rows, colour, mat=METAL, sides=10, node="Gear", caps=True):
        """Turned about an upright axis: rows of (z, radius)."""
        self.loft([[(x + r * math.cos(TAU * i / sides), y + r * math.sin(TAU * i / sides), z) for i in range(sides)] for z, r in rows], colour, mat, node, caps)

    def bar(self, a, b, wide, colour, mat=METAL, node="Gear", deep=None):
        """A straight bar between two points."""
        d = [b[i] - a[i] for i in range(3)]
        l = math.sqrt(sum(c * c for c in d))
        d = [c / l for c in d]
        s = (d[1], -d[0], 0) if abs(d[2]) < 0.95 else (1, 0, 0)
        k = math.sqrt(sum(c * c for c in s))
        s = [c / k for c in s]
        u = (s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0])
        w, h = wide / 2, (deep or wide) / 2
        self.loft([[tuple(p[i] + s[i] * w * m + u[i] * h * n for i in range(3)) for m, n in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for p in (a, b)], colour, mat, node, smooth=False)

    def wing(self, side, sections, colour, node="Plane"):
        """Sections of (x, leading edge, chord, z, half thickness)."""
        foil = [(0.0, 0.0), (0.04, 0.42), (0.16, 0.85), (0.36, 1.0), (0.64, 0.66), (1.0, 0.03), (0.64, -0.24), (0.36, -0.5), (0.12, -0.42)]
        self.loft([[(side * x, lead + chord * u, z + t * v) for u, v in foil] for x, lead, chord, z, t in sections], colour, PAINT, node)

    def fin(self, x, sections, colour, lean=0.0, node="Plane"):
        """An upright surface: sections of (leading edge, chord, z, half thickness); `lean` is metres out for each metre up."""
        z0 = sections[0][2]
        foil = [(0.0, 0.0), (0.08, 0.7), (0.3, 1.0), (0.65, 0.7), (1.0, 0.04), (0.65, -0.7), (0.3, -1.0), (0.08, -0.7)]
        self.loft([[(x + lean * (z - z0) + t * v, lead + chord * u, z) for u, v in foil] for lead, chord, z, t in sections], colour, PAINT, node)

    def wheel(self, x, y, radius, width, node="Gear", drop=0.0):
        w = width / 2
        for rows, colour in ((((-w, 0.8), (-w * 0.6, 1.0), (w * 0.6, 1.0), (w, 0.8)), TYRE), (((-w - 0.01, 0.5), (w + 0.01, 0.5)), STEEL)):
            self.loft([[(x + dx, y + radius * k * math.cos(TAU * i / 16), radius + drop + radius * k * math.sin(TAU * i / 16)) for i in range(16)] for dx, k in rows], colour, PAINT, node)

    def bogie(self, x, y, top, radius, twin, axles=1, pitch=1.4, door=None):
        """An undercarriage leg with its wheels, struts and door."""
        thick = 0.1 + radius * 0.13
        self.post(x, y, [(radius, thick * 0.65), (radius + (top - radius) * 0.45, thick * 0.65), (radius + (top - radius) * 0.46, thick), (top, thick)], STEEL)
        self.bar((x, y, radius + (top - radius) * 0.5), (x, y + (top - radius) * 0.6, top), thick * 0.8, STEEL)
        ys = [y + (i - (axles - 1) / 2) * pitch for i in range(axles)]
        if axles > 1:
            self.box(x - 0.1, x + 0.1, ys[0], ys[-1], radius - 0.12, radius + 0.12, STEEL, METAL, "Gear")
        for wy in ys:
            self.box(x - max(twin, 0.05), x + max(twin, 0.05), wy - 0.07, wy + 0.07, radius - 0.07, radius + 0.07, STEEL, METAL, "Gear")
            for wx in ((x - twin, x + twin) if twin > 0.05 else (x,)):
                self.wheel(wx, wy, radius, radius * 0.62 if twin > 0.05 else radius * 0.5)
        if door:
            out = math.copysign(thick + 0.12, x) if abs(x) > 0.1 else 0
            for dx in ((out,) if out else (-0.45, 0.45)):
                self.box(x + dx - 0.02, x + dx + 0.02, y - radius * 0.9, y + radius * 0.9, top * 0.55, top, door, PAINT, "Gear")

    def jet(self, x, y, z, r, length, cowl, lip=STEEL):
        """A turbofan: cowl with its lip, fan, core and plug. `y` is the front, `r` the cowl's radius."""
        self.tube(x, z, [(y + 0.18 * r, r * 0.9), (y + 0.7 * r, r), (y + length * 0.45, r), (y + length * 0.72, r * 0.9), (y + length, r * 0.74)], cowl, sides=28)
        self.tube(x, z, [(y + 0.3 * r, r * 0.76), (y + 0.06 * r, r * 0.8), (y, r * 0.86), (y + 0.06 * r, r * 0.9), (y + 0.2 * r, r * 0.905)], lip, METAL, 28)
        ring = lambda yy, rr: [(x + rr * math.cos(TAU * i / 28), yy, z + rr * math.sin(TAU * i / 28)) for i in range(28)]
        a, b = ring(y + 0.3 * r, r * 0.76), ring(y + 0.75 * r, r * 0.74)
        self.face_to([(a[i], a[(i + 1) % 28], b[(i + 1) % 28], b[i]) for i in range(28)], DARK, lambda cx, cy, cz: (x - cx, 0, z - cz), node="Plane", smooth=True)
        self.face_to([ring(y + 0.76 * r, r * 0.75)], DARK, (0, -1, 0), node="Plane")
        blades = []
        for i in range(20):
            t = TAU * i / 20
            blades.append([(x + rr * r * math.cos(u), y + yy * r, z + rr * r * math.sin(u)) for rr, u, yy in ((0.2, t, 0.6), (0.73, t, 0.62), (0.73, t + 0.23, 0.72), (0.2, t + 0.23, 0.7))])
        self.face_to(blades, rgb("777f86"), (0, -1, 0), METAL)
        self.tube(x, z, [(y + 0.28 * r, 0.02), (y + 0.4 * r, 0.12 * r), (y + 0.68 * r, 0.22 * r)], DARK, node="Detail", sides=14)
        self.tube(x, z, [(y + length * 0.96, r * 0.72), (y + length, r * 0.55), (y + length * 1.16, r * 0.42)], STEEL, METAL)
        self.tube(x, z, [(y + length * 1.1, r * 0.3), (y + length * 1.32, 0.02)], DARK, METAL, 14)

    def export(self, path, empties=(), far=700):
        bpy.ops.object.select_all(action="SELECT")
        bpy.ops.object.delete()
        mats = [bpy.data.materials.get(n) or material(n, rough, metal) for n, rough, metal in (("Air_Paint", 0.3, 0.0), ("Air_Metal", 0.28, 0.75), ("Air_Glass", 0.08, 0.5))]
        scene = bpy.context.scene.collection.objects
        made = {}
        for name, (bm, _) in self.parts.items():
            mesh = bpy.data.meshes.new(name)
            bm.to_mesh(mesh)
            bm.free()
            for m in mats:
                mesh.materials.append(m)
            mesh.set_sharp_from_angle(angle=math.radians(38))
            mesh.color_attributes.active_color_index = 0
            mesh.color_attributes.render_color_index = 0
            made[name] = bpy.data.objects.new(name, mesh)
            made[name].location = self.pivots.get(name, (0, 0, 0))
            scene.link(made[name])
        # The far version: everything but the detail, joined, in one material and thinned out.
        joined = bmesh.new()
        for name, obj in made.items():
            if name == "Detail":
                continue
            copy = obj.data.copy()
            copy.transform(obj.matrix_basis)
            joined.from_mesh(copy)
        mesh = bpy.data.meshes.new("Far")
        for f in joined.faces:
            f.material_index = 0
        bmesh.ops.remove_doubles(joined, verts=joined.verts[:], dist=0.02)
        joined.to_mesh(mesh)
        # Thinning loses the paint, so each thinned face takes the colour of the skin nearest to it.
        joined.faces.ensure_lookup_table()
        paint = joined.loops.layers.float_color.active or joined.loops.layers.float_color["Color"]
        skin = BVHTree.FromBMesh(joined)
        colours = [tuple(f.loops[0][paint]) for f in joined.faces]
        joined.free()
        mesh.materials.append(mats[0])
        obj = bpy.data.objects.new("Far", mesh)
        scene.link(obj)
        count = sum(len(p.vertices) - 2 for p in mesh.polygons)
        thin = obj.modifiers.new("Thin", "DECIMATE")
        thin.ratio = min(1.0, far / count)
        bpy.context.view_layer.update()
        thinned = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        obj.modifiers.clear()
        obj.data = thinned
        for old in list(thinned.color_attributes):
            thinned.color_attributes.remove(old)
        painted = thinned.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
        for f in thinned.polygons:
            nearest = skin.find_nearest(f.center)[2]
            for loop in f.loop_indices:
                painted.data[loop].color = colours[nearest]
        thinned.color_attributes.active_color_index = 0
        thinned.color_attributes.render_color_index = 0
        for name, place in empties:
            e = bpy.data.objects.new(name, None)
            e.location = place
            scene.link(e)
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False)
        tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in [*made.values(), obj]}
        return tris


def material(name, rough, metal):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return mat


# The name as strokes on a grid one unit high, so that no font is involved.
ARC = [(math.cos(math.radians(a)), math.sin(math.radians(a))) for a in range(-90, 91, 30)]
LETTERS = {
    "K": (0.68, [[(0, 0), (0, 1)], [(0.6, 1), (0.04, 0.42)], [(0.2, 0.58), (0.62, 0)]]),
    "A": (0.84, [[(0, 0), (0.38, 1)], [(0.38, 1), (0.76, 0)], [(0.14, 0.3), (0.62, 0.3)]]),
    "I": (0.22, [[(0, 0), (0, 1)]]),
    "R": (0.72, [[(0, 0), (0, 1)], [(0, 1), (0.34, 1)], [(0, 0.48), (0.34, 0.48)], [(0.34 + 0.26 * c, 0.74 + 0.26 * n) for c, n in ARC], [(0.28, 0.48), (0.6, 0)]]),
    "O": (0.96, [[(0.44 + 0.44 * math.cos(math.radians(a)), 0.5 + 0.5 * math.sin(math.radians(a))) for a in range(0, 361, 24)]]),
}


def lettering(craft, text, size, y, z, side, colour, reach):
    """Lettering on the side of a body. `reach(y, z)` is how far out its skin is at that place."""
    width, gap = 0.17, 0.16
    span = sum(LETTERS[c][0] for c in text) + gap * (len(text) - 1)
    at = -span / 2
    for c in text:
        for stroke in LETTERS[c][1]:
            for (x0, y0), (x1, y1) in zip(stroke, stroke[1:]):
                l = math.hypot(x1 - x0, y1 - y0)
                nx, ny = -(y1 - y0) / l * width / 2, (x1 - x0) / l * width / 2
                steps = max(1, round(abs(y1 - y0) * size / 0.1))
                for k in range(steps):
                    a, b = k / steps, (k + 1) / steps
                    ring = []
                    for t, s in ((a, 1), (b, 1), (b, -1), (a, -1)):
                        u, v = at + x0 + (x1 - x0) * t + nx * s, y0 + (y1 - y0) * t + ny * s
                        py, pz = y + side * u * size, z + v * size
                        ring.append((side * (reach(py, pz) + 0.035), py, pz))
                    craft.face_to([ring], colour, (side, 0, 0))
        at += LETTERS[c][0] + gap
