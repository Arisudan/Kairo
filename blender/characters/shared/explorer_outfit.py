"""Clothes, hair and gear for the two playable Explorers.

Garments are cut from the body mesh itself, so they carry its skin weights and bend with it.
Coordinates are the body's own (before the rig's scale): Z is up and the character faces -Y.
"""
import math
import random

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise
from mathutils.kdtree import KDTree

ARM = ("upper_arm", "forearm")
HAND = ("hand", "palm", "thumb", "f_")
LEG = ("thigh", "shin")
FOOT = ("foot", "toe")


def _mat(name, rgb, rough=0.75, metal=0.0, two_sided=False):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    mat.use_backface_culling = not two_sided
    return mat


def _palette(key, prof):
    return {
        "jacket": _mat("MAT_Explorer_Jacket", (0.011, 0.012, 0.015), 0.62, two_sided=True),
        "orange": _mat("MAT_Explorer_Orange", (0.80, 0.17, 0.008), 0.55, two_sided=True),
        "shirt": _mat("MAT_Explorer_Shirt", (0.66, 0.64, 0.60), 0.85),
        "trouser": _mat("MAT_Explorer_Trousers", (0.022, 0.023, 0.027), 0.86, two_sided=True),
        "strap": _mat("MAT_Explorer_Webbing", (0.006, 0.006, 0.008), 0.7, two_sided=True),
        "shoe": _mat("MAT_Explorer_Shoe", (0.035, 0.037, 0.043), 0.7),
        "sole": _mat("MAT_Explorer_Sole", (0.008, 0.008, 0.009), 0.9),
        "metal": _mat("MAT_Explorer_Metal", (0.20, 0.21, 0.23), 0.35, 0.9),
        "white": _mat("MAT_Explorer_Print", (0.78, 0.78, 0.76), 0.6, two_sided=True),
        "hair": _hair_mat(key, prof["hair_rgb"]),
    }


class Body:
    """Landmarks and per-vertex regions of the finished body mesh."""

    def __init__(self, basemesh, rig):
        self.mesh = basemesh
        self.rig = rig
        me = basemesh.data
        me.update()
        self.co = [v.co.copy() for v in me.vertices]
        self.groups = [g.name for g in basemesh.vertex_groups]
        self.weights = [[(self.groups[g.group], g.weight) for g in v.groups] for v in me.vertices]
        self.dominant = [max(w, key=lambda x: x[1])[0] if w else "" for w in self.weights]
        self.tree = KDTree(len(self.co))
        for i, c in enumerate(self.co):
            self.tree.insert(c, i)
        self.tree.balance()
        self.height = max(c.z for c in self.co)

    def head(self, bone):
        return self.rig.data.bones[bone].head_local.copy()

    def tail(self, bone):
        return self.rig.data.bones[bone].tail_local.copy()

    def has(self, i, names, threshold=0.5):
        return sum(w for n, w in self.weights[i] if any(k in n for k in names)) > threshold

    def weights_at(self, point):
        return self.weights[self.tree.find(point)[1]]


def _bind(obj, rig):
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = rig
    obj.parent = rig


def _new_object(name, bm, mats, rig, smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in mats:
        mesh.materials.append(m)
    for p in mesh.polygons:
        p.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    _bind(obj, rig)
    return obj


def _weigh(obj, chooser):
    """Give every vertex of obj the weights chooser(co) returns, as (bone, weight) pairs."""
    for v in obj.data.vertices:
        for name, w in chooser(v.co):
            group = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
            group.add([v.index], w, "REPLACE")


def _cut(body, name, keep, mats, offset, smooth_steps=0, planes=(), relax=0):
    """Copy the body faces keep() accepts into a garment standing off the skin.

    offset(vertex_index_on_body, position) -> distance. planes are (point, normal) pairs bisected
    afterwards so that hems are straight edges rather than a staircase of faces.
    """
    src = body.mesh
    obj = src.copy()
    obj.data = src.data.copy()
    obj.name = name
    obj.data.name = name
    bpy.context.scene.collection.objects.link(obj)
    if obj.data.shape_keys:
        obj.shape_key_clear()
        for v, co in zip(obj.data.vertices, body.co):
            v.co = co
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    origin = bm.verts.layers.int.new("origin")
    for v in bm.verts:
        v[origin] = v.index
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep([v[origin] for v in f.verts])], context="FACES")
    bm.normal_update()
    normals = {v: v.normal.copy() for v in bm.verts}
    start = {v: v.co.copy() for v in bm.verts}
    for _ in range(smooth_steps):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.55,
                              use_axis_x=True, use_axis_y=True, use_axis_z=True)
    for v in bm.verts:
        want = offset(v[origin], start[v])
        have = (v.co - start[v]).dot(normals[v])
        if have < want:
            v.co += normals[v] * (want - have)
    # A last light pass takes off the bumps the skin clearance pushed back in.
    for _ in range(relax):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5,
                              use_axis_x=True, use_axis_y=True, use_axis_z=True)
    for point, normal in planes:
        geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=point, plane_no=normal)
    bm.verts.layers.int.remove(origin)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.materials.clear()
    for m in mats:
        obj.data.materials.append(m)
    for p in obj.data.polygons:
        p.material_index = 0
        p.use_smooth = True
    for mod in list(obj.modifiers):
        obj.modifiers.remove(mod)
    _bind(obj, body.rig)
    return obj


def _edit_faces(obj, remove=None, paint=None):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.normal_update()
    if paint:
        for f in bm.faces:
            index = paint(f.calc_center_median(), f.normal)
            if index is not None:
                f.material_index = index
    if remove:
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if remove(f.calc_center_median(), f.normal)],
                         context="FACES")
    bm.to_mesh(obj.data)
    bm.free()


def _loft(rings, cap=True):
    """A closed tube through rings of points, all rings the same length."""
    bm = bmesh.new()
    loops = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(loops[0])
    for a, b in zip(loops, loops[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap:
        bm.faces.new(list(reversed(loops[0])))
        bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def _superellipse(cx, cz, rx, rz, y, n=16, power=2.6, flat_bottom=False):
    ring = []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        x = cx + rx * math.copysign(abs(c) ** (2 / power), c)
        z = cz + rz * math.copysign(abs(s) ** (2 / power), s)
        if flat_bottom and s < 0:
            z = cz + rz * 0.45 * math.copysign(abs(s) ** (1 / power), s)
        ring.append((x, y, z))
    return ring


def _strand(bm, points, radius, sides=4, mat=0, flat=None, thin=0.4, taper=0.85):
    """A tapered tube along points. flat is the centre of the skull, to squash the tube against it."""
    loops = []
    for i, p in enumerate(points):
        ahead = points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]
        u = ahead.orthogonal().normalized()
        w = ahead.normalized().cross(u)
        if flat is not None:
            u = ahead.normalized().cross(p - flat).normalized()
            w = ahead.normalized().cross(u) * thin
        r = radius * (1.0 - taper * (i / (len(points) - 1)) ** 1.5)
        loops.append([bm.verts.new(p + (u * math.cos(2 * math.pi * k / sides) +
                                        w * math.sin(2 * math.pi * k / sides)) * r) for k in range(sides)])
    uv = bm.loops.layers.uv.verify()
    start = random.random()
    for j, (a, b) in enumerate(zip(loops, loops[1:])):
        v0, v1 = j / (len(loops) - 1), (j + 1) / (len(loops) - 1)
        for k in range(sides):
            f = bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
            f.material_index = mat
            u0, u1 = start + k / sides * 0.4, start + (k + 1) / sides * 0.4
            for loop, coords in zip(f.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1))):
                loop[uv].uv = coords


# --- body -----------------------------------------------------------------------------------------

def _landmarks(body, female):
    b = body
    waist = b.head("DEF-spine.001").z + (0.030 if female else 0.0)
    neck = b.tail("DEF-spine.004")
    return {
        "waist": waist,
        "hem": waist - 0.055,
        "neck": neck,
        "ankle": b.head("DEF-foot.L").z + 0.035,
        "crotch": b.head("DEF-thigh.L").z - 0.085,
        "eye": b.head("DEF-eye.L"),
        "knee": b.head("DEF-shin.L").z,
    }


def _wrists(body):
    """Cut plane for each sleeve: a point on the forearm and the direction towards the hand."""
    out = {}
    for side in ("L", "R"):
        elbow = body.head(f"DEF-forearm.{side}")
        hand = body.head(f"DEF-hand.{side}")
        out[side] = (elbow.lerp(hand, 0.90), (hand - elbow).normalized())
    return out


def _past_wrist(wrists, c, margin=0.0):
    point, direction = wrists["L" if c.x > 0 else "R"]
    return (c - point).dot(direction) > margin


def _neck_cut(body, marks, c, lower=0.0):
    """True above the neckline, which dips at the front."""
    neck = marks["neck"]
    radial = math.hypot(c.x, c.y - neck.y)
    if radial >= 0.105:
        # Out on the shoulders nothing is cut; further up than the neck base is the head.
        return c.z > neck.z + 0.035
    line = neck.z - 0.025 - lower - min(0.05, max(0.0, -(c.y - neck.y)) * 0.45)
    return c.z > line


def _srgb(linear):
    linear = np.clip(linear, 0.0, 1.0)
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)


def _textured(name, pixels, rough):
    """A material whose colour is an image painted here; pixels are linear RGB, rows bottom up."""
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(name, width, height, alpha=True)
    rgba = np.ones((height, width, 4), np.float32)
    rgba[..., :3] = _srgb(pixels)
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    mat = _mat(name, (1.0, 1.0, 1.0), rough, two_sided=True)
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    mat.node_tree.links.new(node.outputs["Color"], mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
    return mat


def _hair_mat(key, colour):
    """Fine light and dark streaks along each lock."""
    rng = np.random.default_rng(11)
    columns = rng.uniform(0.45, 1.9, 96)
    columns = (columns + np.roll(columns, 1)) / 2
    shine = 1.0 + 0.9 * np.exp(-((np.linspace(0, 1, 128) - 0.42) / 0.16) ** 2)
    pixels = np.array(colour)[None, None, :] * columns[None, :, None] * shine[:, None, None]
    return _textured(f"MAT_{key}_Hair", pixels.astype(np.float32), 0.48)


def _smooth(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _speckle(points, frequency, seed):
    """Repeatable 0..1 grain over a set of 3D points."""
    cells = np.floor(points * frequency).astype(np.int64)
    mixed = cells[..., 0] * 374761393 + cells[..., 1] * 668265263 + cells[..., 2] * 2147483647 + seed * 1442695041
    for shift in (13, 16):
        mixed = (mixed ^ (mixed >> shift)) * 1274126177
    return (((mixed >> 7) & 0xFFFF) / 65535.0).astype(np.float32)


def _segment_distance(x, z, line):
    """Distance in the X/Z plane to a polyline, and how far along it (0..1) the nearest point is."""
    best, along = np.full(x.shape, 9.0), np.zeros(x.shape)
    for i, ((x0, z0), (x1, z1)) in enumerate(zip(line, line[1:])):
        dx, dz = x1 - x0, z1 - z0
        t = np.clip(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0.0, 1.0)
        d = np.hypot(x - x0 - t * dx, z - z0 - t * dz)
        closer = d < best
        best = np.where(closer, d, best)
        along = np.where(closer, (i + t) / (len(line) - 1), along)
    return best, along


def _face_texture(body, marks, key, prof, size=1024):
    """Give the head its own unwrap and paint skin, lips, brows, lashes and stubble on it."""
    me = body.mesh.data
    eye, female = marks["eye"], key == "female"
    lip_points = [body.co[i] for i, d in enumerate(body.dominant) if d.startswith("DEF-lip")]
    mouth_z = sum(c.z for c in lip_points) / len(lip_points)
    low, high = mouth_z - 0.085, body.height + 0.005
    axis_y = eye.y + 0.085
    head = [i for i, c in enumerate(body.co) if c.z > low and abs(c.x) < 0.12]
    head_set = set(head)
    uv = me.uv_layers.active or me.uv_layers.new(name="UVMap")
    lipness = np.array([sum(w for n, w in body.weights[i] if n.startswith("DEF-lip"))
                        for i in range(len(body.co))], np.float32)
    position = np.zeros((size, size, 3), np.float32)
    lips = np.zeros((size, size), np.float32)
    covered = np.zeros((size, size), bool)
    depth = np.zeros((size, size), np.float32)

    def outward(poly):
        c = poly.center
        radial = Vector((c.x, c.y - axis_y, 0))
        return radial.length < 0.03 or poly.normal.dot(radial.normalized()) > -0.15
    face_polys = [p for p in me.polygons if all(v in head_set for v in p.vertices) and outward(p)]
    for poly in face_polys:
        ids = list(poly.vertices)
        # Cylindrical unwrap with the seam at the back of the head.
        us = [0.5 + math.atan2(body.co[i].x, -(body.co[i].y - axis_y)) / (2 * math.pi) for i in ids]
        if max(us) - min(us) > 0.5:
            us = [u + 1.0 if u < 0.5 else u for u in us]
        vs = [(body.co[i].z - low) / (high - low) for i in ids]
        for loop, u, v in zip(poly.loop_indices, us, vs):
            uv.data[loop].uv = (u, v)
        for a, b in zip(range(1, len(ids) - 1), range(2, len(ids))):
            tri = (0, a, b)
            px = np.array([us[k] * size for k in tri])
            py = np.array([vs[k] * size for k in tri])
            area = (px[1] - px[0]) * (py[2] - py[0]) - (px[2] - px[0]) * (py[1] - py[0])
            if abs(area) < 1e-6:
                continue
            gx, gy = np.meshgrid(np.arange(int(px.min()) - 1, int(px.max()) + 2),
                                 np.arange(int(py.min()) - 1, int(py.max()) + 2))
            cx, cy = gx + 0.5, gy + 0.5
            w1 = ((cx - px[0]) * (py[2] - py[0]) - (px[2] - px[0]) * (cy - py[0])) / area
            w2 = ((px[1] - px[0]) * (cy - py[0]) - (cx - px[0]) * (py[1] - py[0])) / area
            w0 = 1 - w1 - w2
            inside = (w0 > -0.03) & (w1 > -0.03) & (w2 > -0.03) & (gy >= 0) & (gy < size)
            if not inside.any():
                continue
            row, col = gy[inside], gx[inside] % size
            weights = np.stack([w0[inside], w1[inside], w2[inside]], 1)
            corners = np.array([body.co[ids[k]] for k in tri], np.float32)
            points = weights @ corners
            radius = np.hypot(points[:, 0], points[:, 1] - axis_y)
            nearer = radius > depth[row, col]
            row, col, weights, points = row[nearer], col[nearer], weights[nearer], points[nearer]
            depth[row, col] = radius[nearer]
            position[row, col] = points
            lips[row, col] = weights @ lipness[[ids[k] for k in tri]]
            covered[row, col] = True

    x, y, z = position[..., 0], position[..., 1], position[..., 2]
    skin = np.array(prof["skin_rgb"], np.float32)
    colour = np.broadcast_to(skin, (size, size, 3)).copy()

    def blend(mask, target):
        nonlocal colour
        colour = colour + mask[..., None] * (np.array(target, np.float32) - colour)

    colour *= (0.95 + 0.10 * _speckle(position, 260, 1))[..., None]
    front = _smooth(axis_y + 0.005, axis_y - 0.035, y)
    for sx in (-1, 1):
        cheek = np.exp(-(((x - sx * 0.040) / 0.024) ** 2 + ((z - (eye.z - 0.035)) / 0.022) ** 2))
        blend(cheek * front * (0.30 if female else 0.18), skin * (1.22, 0.78, 0.76))
        socket = np.exp(-(((x - sx * abs(eye.x)) / 0.020) ** 2 + ((z - (eye.z + 0.006)) / 0.015) ** 2))
        blend(socket * front * 0.30, skin * (0.66, 0.60, 0.60))
    nose = np.exp(-((x / 0.015) ** 2 + ((z - (mouth_z + 0.030)) / 0.014) ** 2))
    blend(nose * front * 0.28, skin * (1.18, 0.86, 0.82))

    mouth = _smooth(0.28, 0.62, lips) * _smooth(0.034, 0.028, np.abs(x)) * _smooth(0.022, 0.014, np.abs(z - mouth_z))
    mouth *= front
    if not female:
        beard = _smooth(mouth_z + 0.024, mouth_z + 0.010, z) * _smooth(0.066, 0.050, np.abs(x) + np.maximum(0, z - mouth_z) * 0.4)
        beard *= _smooth(axis_y - 0.020, axis_y - 0.052, y) * _smooth(mouth_z - 0.075, mouth_z - 0.052, z)
        jaw = _smooth(mouth_z + 0.050, mouth_z + 0.005, z) * _smooth(0.044, 0.060, np.abs(x))
        jaw *= _smooth(axis_y + 0.010, axis_y - 0.030, y) * _smooth(mouth_z - 0.065, mouth_z - 0.040, z)
        stubble = np.clip(beard + jaw * 0.9, 0, 1) * (1 - mouth)
        grain = _speckle(position, 430, 5)
        blend(stubble * (0.55 + 0.30 * grain), (0.030, 0.017, 0.012))
    blend(mouth * 0.80, skin * ((1.05, 0.56, 0.62) if female else (0.92, 0.62, 0.66)))
    seam = np.exp(-((z - mouth_z) / 0.0016) ** 2) * _smooth(0.027, 0.020, np.abs(x)) * front
    blend(seam * 0.75, skin * (0.35, 0.24, 0.24))

    brow_dark = (0.012, 0.007, 0.005)
    hairs = 0.75 + 0.25 * _speckle(position * np.array((1.0, 1.0, 3.0), np.float32), 520, 9)
    for sign in (-1, 1):
        ex = abs(eye.x)
        brow = [(sign * (ex - 0.019), eye.z + 0.0195), (sign * (ex - 0.008), eye.z + 0.0228),
                (sign * (ex + 0.004), eye.z + 0.0242), (sign * (ex + 0.015), eye.z + 0.0232),
                (sign * (ex + 0.024), eye.z + 0.0200)]
        distance, along = _segment_distance(x, z, brow)
        width = (0.0040 if female else 0.0062) * (1.0 - 0.55 * along)
        blend(_smooth(1.15, 0.45, distance / width) * hairs * front * 0.96, brow_dark)
        lid = [(sign * (ex - 0.014), eye.z + 0.0035), (sign * (ex - 0.004), eye.z + 0.0085),
               (sign * (ex + 0.007), eye.z + 0.0085), (sign * (ex + 0.017), eye.z + 0.0045)]
        distance, along = _segment_distance(x, z, lid)
        width = (0.0026 if female else 0.0018) * (0.7 + 0.6 * along)
        blend(_smooth(1.2, 0.4, distance / width) * front * (0.95 if female else 0.75), brow_dark)

    # Spread the painted edge outwards so seams do not show the empty background.
    for _ in range(6):
        for shift, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            grow = ~covered & np.roll(covered, shift, ax)
            colour[grow] = np.roll(colour, shift, ax)[grow]
            covered |= grow
    colour[~covered] = skin
    me.materials.append(_textured(f"MAT_{key}_Face", colour.astype(np.float32), 0.66))
    index = len(me.materials) - 1
    for poly in face_polys:
        poly.material_index = index


# --- clothes --------------------------------------------------------------------------------------

def _garments(body, marks, female, mats):
    wrists = _wrists(body)
    ease = 0.8 if female else 1.0

    def is_hand(i):
        return body.has(i, HAND, 0.35) and _past_wrist(wrists, body.co[i], 0.03)

    def upper(ids, low, top_lower=0.0):
        c = sum((body.co[i] for i in ids), Vector()) / len(ids)
        if c.z < low - 0.03 or any(is_hand(i) for i in ids):
            return False
        if any(body.dominant[i].startswith(("DEF-spine.006", "DEF-jaw", "DEF-chin", "DEF-lip", "DEF-ear", "DEF-cheek",
                                              "DEF-nose", "DEF-temple", "DEF-forehead", "DEF-teeth", "DEF-tongue")) for i in ids):
            return False
        if any(body.has(i, LEG, 0.75) for i in ids) or _past_wrist(wrists, c, 0.0):
            return False
        return not _neck_cut(body, marks, c - Vector((0, 0, 0.03)), top_lower)

    wrist_planes = [wrists["L"], wrists["R"]]
    hem = (Vector((0, 0, marks["hem"])), Vector((0, 0, 1)))

    def clip_below(obj, z):
        _edit_faces(obj, remove=lambda c, n: c.z < z)

    neckline = (Vector((0, marks["neck"].y, marks["neck"].z - 0.025)), Vector((0, -0.42, 1)).normalized())

    def clip_neck(obj, radius):
        point, normal = neckline
        middle = marks["neck"].y + 0.012

        def radial(c):
            return math.hypot(c.x, c.y - middle)

        _edit_faces(obj, remove=lambda c, n: (c - point).dot(normal) > 0 and radial(c) < radius)
        # Draw the ragged edge of the hole onto a circle, where the collar covers it.
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        for v in {v for e in bm.edges if e.is_boundary for v in e.verts}:
            r = radial(v.co)
            if r < radius + 0.030 and (v.co - point).dot(normal) > -0.035:
                v.co.x *= radius / r
                v.co.y = middle + (v.co.y - middle) * radius / r
        bm.to_mesh(obj.data)
        bm.free()

    def clip_wrists(obj):
        _edit_faces(obj, remove=lambda c, n: abs(c.x) > 0.2 and _past_wrist(wrists, c))

    shirt = _cut(body, "Shirt", lambda ids: upper(ids, marks["waist"], 0.0) and
                 not any(body.has(i, ARM, 0.6) for i in ids), [mats["shirt"]],
                 lambda i, c: 0.0045, smooth_steps=12, planes=[neckline])
    clip_neck(shirt, 0.064 if female else 0.074)

    def jacket_offset(i, c):
        if body.has(i, ARM, 0.4):
            point, direction = wrists["L" if c.x > 0 else "R"]
            cuff = max(0.0, min(1.0, -(c - point).dot(direction) / 0.06))
            elbow = body.head("DEF-forearm.L" if c.x > 0 else "DEF-forearm.R")
            crease = math.sin((c - elbow).length * 260) * max(0.0, 1.0 - (c - elbow).length / 0.09)
            return (0.007 + 0.015 * cuff + 0.0035 * crease) * ease
        gather = max(0.0, min(1.0, (c.z - marks["hem"]) / 0.09))
        fold = 0.0040 * noise.noise(Vector((c.x * 22, c.y * 22, c.z * 48)))
        return (0.022 if female else 0.026) * (0.62 + 0.38 * gather) + fold

    # The front opening narrows from the collar bones down to the hem.
    top_z, low_z = marks["neck"].z, marks["hem"]
    top_w, low_w = (0.052, 0.030) if female else (0.064, 0.036)

    def opening(z):
        return low_w + (top_w - low_w) * max(0.0, min(1.0, (z - low_z) / (top_z - low_z)))

    def edge_planes(extra):
        # Planes through the line x = +/-(opening(z) + extra), so the edge and its piping are straight.
        slope = (top_w - low_w) / (top_z - low_z)
        return [(Vector((s * (low_w + extra), 0, low_z)), Vector((s, 0, -slope)).normalized())
                for s in (1, -1)]

    chest = marks["neck"].z - (0.13 if female else 0.15)
    panel = [(Vector((s * (0.098 + extra), 0, chest + 0.1)), Vector((s, 0, 0.16)).normalized())
             for s in (1, -1) for extra in (-0.0075, 0.0075)]

    jacket = _cut(body, "Jacket", lambda ids: upper(ids, marks["hem"]), [mats["jacket"], mats["orange"]],
                  jacket_offset, smooth_steps=30, relax=5 if female else 2,
                  planes=[hem, *wrist_planes, *edge_planes(0.0), *edge_planes(0.011), *panel, neckline])
    clip_neck(jacket, 0.078 if female else 0.092)
    clip_below(jacket, marks["hem"])
    clip_wrists(jacket)

    def paint(c, n):
        front = c.y < marks["neck"].y - 0.02
        if front and opening(c.z) <= abs(c.x) < opening(c.z) + 0.011:
            return 1
        # A shoulder panel line, as on the reference jacket.
        line = 0.098 + (chest + 0.1 - c.z) * 0.16
        if chest - 0.16 < c.z < chest + 0.13 and abs(abs(c.x) - line) < 0.0085 and abs(n.y) > 0.3:
            return 1
        return 0

    _edit_faces(jacket, paint=paint)
    _edit_faces(jacket, remove=lambda c, n: c.y < marks["neck"].y - 0.02 and abs(c.x) < opening(c.z)
                and c.z > marks["hem"] and n.y < -0.2)

    # Trousers: loose over the thigh, straight below the knee, gathered at the ankle.
    hip = marks["waist"]

    def leg_keep(ids):
        c = sum((body.co[i] for i in ids), Vector()) / len(ids)
        if c.z > hip + 0.03 or c.z < marks["ankle"] - 0.03:
            return False
        return not any(body.has(i, HAND, 0.35) for i in ids)

    def leg_offset(i, c):
        cuff = max(0.0, min(1.0, (c.z - marks["ankle"]) / 0.10))
        below = max(0.0, min(1.0, (marks["knee"] + 0.08 - c.z) / 0.16))
        fold = 0.0060 * noise.noise(Vector((c.x * 24, c.y * 24, c.z * 60)))
        behind_knee = math.sin(c.z * 230) * max(0.0, 1.0 - abs(c.z - marks["knee"]) / 0.07)
        fold += 0.0028 * behind_knee
        loose = (0.010 + 0.016 * below) * ease * cuff + 0.007
        if abs(c.x) < 0.035 and c.z > marks["crotch"] - 0.02:
            loose = min(loose, 0.009)
        return loose + fold * cuff

    trousers = _cut(body, "Trousers", leg_keep, [mats["trouser"], mats["strap"]], leg_offset, smooth_steps=4,
                    planes=[(Vector((0, 0, hip)), Vector((0, 0, 1))),
                            (Vector((0, 0, hip - 0.032)), Vector((0, 0, 1))),
                            (Vector((0, 0, marks["ankle"])), Vector((0, 0, 1))),
                            (Vector((0, 0, marks["ankle"] + 0.03)), Vector((0, 0, 1)))])
    _edit_faces(trousers, remove=lambda c, n: c.z > hip or c.z < marks["ankle"])
    _edit_faces(trousers, paint=lambda c, n: 1 if c.z > hip - 0.032 or c.z < marks["ankle"] + 0.03 else 0)

    # Cargo pockets and their flaps lie on the outer thigh and bend with it.
    mid = marks["knee"] + (hip - marks["knee"]) * 0.42
    for label, low, high, lift, slot in (("Pocket", mid - 0.075, mid + 0.055, 0.010, 0),
                                         ("PocketFlap", mid + 0.035, mid + 0.070, 0.015, 1)):
        planes = [(Vector((0, 0, z)), Vector((0, 0, 1))) for z in (low, high)]

        def keep(ids, low=low, high=high):
            c = sum((body.co[i] for i in ids), Vector()) / len(ids)
            axis_x = body.head("DEF-shin.L").x
            return low - 0.02 < c.z < high + 0.02 and abs(c.x) > axis_x - 0.005 and \
                all(body.has(i, LEG, 0.5) for i in ids)

        pocket = _cut(body, label, keep, [mats["trouser"], mats["strap"]],
                      lambda i, c, lift=lift: leg_offset(i, c) + lift, smooth_steps=2, planes=planes)
        _edit_faces(pocket, remove=lambda c, n, low=low, high=high: not low <= c.z <= high)
        _edit_faces(pocket, paint=lambda c, n, slot=slot: slot)

    buckle = bmesh.new()
    bmesh.ops.create_cube(buckle, size=1.0)
    front_y = min(v.co.y for v in trousers.data.vertices
                  if abs(v.co.x) < 0.03 and abs(v.co.z - (hip - 0.016)) < 0.03)
    bmesh.ops.scale(buckle, vec=(0.038, 0.010, 0.028), verts=buckle.verts)
    bmesh.ops.translate(buckle, vec=(0, front_y - 0.004, hip - 0.016), verts=buckle.verts)
    obj = _new_object("Buckle", buckle, [mats["metal"]], body.rig, smooth=False)
    belt_weights = body.weights_at(Vector((0, front_y, hip - 0.016)))
    _weigh(obj, lambda co: belt_weights)
    return shirt, jacket, trousers


def _around(target, centre, z, angle, gap, reach=0.6):
    """The outermost point of target at height z in the direction angle (0 = front), pushed out by gap."""
    direction = Vector((math.sin(angle), -math.cos(angle), 0))
    origin = Vector((centre.x, centre.y, z))
    hit, location, _, _ = target.ray_cast(origin + direction * reach, -direction)
    return location + direction * gap if hit else None


def _ring_piece(name, rings, mat, body, closed=False):
    bm = bmesh.new()
    loops = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(loops[0])
    for a, b in zip(loops, loops[1:]):
        for i in range(n if closed else n - 1):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = _new_object(name, bm, [mat], body.rig)
    _weigh(obj, body.weights_at)
    return obj


def _tailoring(body, marks, female, shirt, jacket, mats):
    """The parts that make it read as a jacket: collar, neckband, zips, cuffs, hem and pockets."""
    neck = marks["neck"]
    centre = Vector((0, neck.y + 0.012, 0))

    def neck_radius(angle, z):
        direction = Vector((math.sin(angle), -math.cos(angle), 0))
        near = [(c - Vector((centre.x, centre.y, c.z))).dot(direction) for c in body.co
                if abs(c.z - z) < 0.012 and abs(c.x) < 0.09
                and (c - Vector((centre.x, centre.y, c.z))).normalized().dot(direction) > 0.93]
        return max(near) if near else 0.055

    def neckline(angle):
        # Higher at the back than at the front, like the hems cut into the garments.
        return neck.z - 0.028 - 0.020 * max(0.0, math.cos(angle))

    middle = neck.y + 0.012

    def ring_at(angle, lift, radius):
        z = neckline(angle) + lift
        return Vector((math.sin(angle) * radius, middle - math.cos(angle) * radius, z))

    around = [2 * math.pi * i / 40 for i in range(40)]
    inner = 0.064 if female else 0.074
    outer = 0.078 if female else 0.092

    def skin(angle, lift, gap):
        return neck_radius(angle, neckline(angle) + lift) + gap

    _ring_piece("Neckband", [[ring_at(a, -0.004, inner + 0.006) for a in around],
                             [ring_at(a, 0.010, skin(a, 0.010, 0.008)) for a in around],
                             [ring_at(a, 0.016, skin(a, 0.016, 0.003)) for a in around]],
                mats["shirt"], body, closed=True)
    # Stand-up collar, open at the front.
    open_angle = math.radians(40)
    sweep = [open_angle + (2 * math.pi - 2 * open_angle) * i / 36 for i in range(37)]
    _ring_piece("Collar", [[ring_at(a, -0.022, outer + 0.022) for a in sweep],
                           [ring_at(a, 0.004, outer + 0.004) for a in sweep],
                           [ring_at(a, 0.046, skin(a, 0.040, 0.022)) for a in sweep],
                           [ring_at(a, 0.046, skin(a, 0.040, 0.014)) for a in sweep],
                           [ring_at(a, 0.000, skin(a, 0.000, 0.012)) for a in sweep]], mats["jacket"], body)

    def collar(angle, lift, gap):
        return ring_at(angle, 0.047, skin(angle, 0.040, 0.0225))

    piping = bmesh.new()
    _strand_even(piping, [collar(a, 0.031, 0.0205) for a in sweep], 0.0028)
    obj = _new_object("CollarPiping", piping, [mats["orange"]], body.rig)
    _weigh(obj, body.weights_at)

    def line(name, points, radius, mat):
        points = [p for p in points if p]
        if len(points) > 1:
            bm = bmesh.new()
            _strand_even(bm, points, radius)
            obj = _new_object(name, bm, [mat], body.rig)
            _weigh(obj, body.weights_at)

    top_z, low_z = neck.z - 0.05, marks["hem"] + 0.006
    top_w, low_w = (0.052, 0.030) if female else (0.064, 0.036)

    def front(x, z, gap=0.003):
        return _on_surface(jacket, x, z, -1.0, 1, gap)

    steps = [low_z + (top_z - low_z) * i / 14 for i in range(15)]
    for sign in (-1, 1):
        line(f"Zip{sign}", [front(sign * (low_w + (top_w - low_w) * (z - marks["hem"]) / (neck.z - marks["hem"]) + 0.015), z)
                           for z in steps], 0.0022, mats["metal"])
        # Zipped hand pockets, slanting down towards the sides.
        pocket = [(sign * (0.062 + 0.030 * t), marks["hem"] + 0.095 - 0.055 * t) for t in (i / 6 for i in range(7))]
        line(f"HandPocket{sign}", [front(x, z) for x, z in pocket], 0.0030, mats["strap"])
    chest = neck.z - (0.185 if female else 0.21)
    line("ChestZip", [front(-0.062 - 0.008 * i, chest + 0.001 * i) for i in range(6)], 0.0026, mats["orange"])

    # Ribbed hem and cuffs.
    hem_rings = []
    for lift, gap in ((-0.004, 0.001), (0.002, 0.006), (0.022, 0.004)):
        ring = [_around(jacket, Vector((0, neck.y, 0)), marks["hem"] + max(0.003, lift), 2 * math.pi * i / 48, gap, 0.3)
                for i in range(48)]
        if all(ring):
            hem_rings.append([p + Vector((0, 0, min(0.0, lift))) for p in ring])
    if len(hem_rings) > 1:
        _ring_piece("Hem", hem_rings, mats["strap"], body, closed=True)
    for side in ("L", "R"):
        elbow, hand = body.head(f"DEF-forearm.{side}"), body.head(f"DEF-hand.{side}")
        axis = (hand - elbow).normalized()
        u = axis.orthogonal().normalized()
        w = axis.cross(u)
        rings = []
        for along, grow in ((0.76, 0.010), (0.80, 0.013), (0.905, 0.009)):
            base = elbow.lerp(hand, along)
            near = [(c - base) for c in body.co if abs((c - base).dot(axis)) < 0.014 and (c - base).length < 0.06]
            spread = [d - axis * d.dot(axis) for d in near]
            middle = sum(spread, Vector()) / len(spread)
            radius = sum((d - middle).length for d in spread) / len(spread) + grow
            rings.append([base + middle + (u * math.cos(a) + w * math.sin(a)) * radius
                          for a in (2 * math.pi * i / 20 for i in range(20))])
        _ring_piece(f"Cuff_{side}", rings, mats["strap"], body, closed=True)
    # Elastic gathered at each ankle.
    for side, sign in (("L", 1), ("R", -1)):
        foot = body.head(f"DEF-foot.{side}")
        rings = []
        for lift, grow in ((0.000, 0.012), (0.014, 0.022), (0.030, 0.014)):
            z = marks["ankle"] + lift
            near = [c for c in body.co if c.x * sign > 0 and abs(c.z - z) < 0.014]
            middle = Vector((sum(c.x for c in near) / len(near), sum(c.y for c in near) / len(near), z))
            radius = sum((Vector((c.x, c.y, z)) - middle).length for c in near) / len(near) + grow
            rings.append([middle + Vector((math.cos(a), math.sin(a), 0)) * radius
                          for a in (2 * math.pi * i / 20 for i in range(20))])
        _ring_piece(f"Ankle_{side}", rings, mats["strap"], body, closed=True)


def _strand_even(bm, points, radius, sides=5):
    """A tube of constant thickness."""
    loops = []
    for i, p in enumerate(points):
        ahead = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        u = ahead.orthogonal().normalized()
        if loops:
            u = (last - ahead * last.dot(ahead)).normalized()
        last = u
        w = ahead.cross(u)
        loops.append([bm.verts.new(p + (u * math.cos(2 * math.pi * k / sides) +
                                        w * math.sin(2 * math.pi * k / sides)) * radius) for k in range(sides)])
    for a, b in zip(loops, loops[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))


def _hide_covered_skin(body, marks):
    """Delete the body faces under the clothes, so no skin can push through while moving."""
    wrists = _wrists(body)

    def covered(i):
        c = body.co[i]
        if body.has(i, HAND, 0.2):
            return False
        if c.z < marks["ankle"] + 0.02:
            return True
        if c.z > marks["neck"].z - 0.11 and math.hypot(c.x, c.y - marks["neck"].y) < 0.13:
            return False
        if body.has(i, ARM, 0.5):
            return not _past_wrist(wrists, c, -0.05)
        return c.z < marks["neck"].z - 0.05

    bm = bmesh.new()
    bm.from_mesh(body.mesh.data)
    bm.verts.ensure_lookup_table()
    hidden = [covered(i) for i in range(len(bm.verts))]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(hidden[v.index] for v in f.verts)], context="FACES")
    bm.to_mesh(body.mesh.data)
    bm.free()
    body.mesh.data.update()


# --- shoes ----------------------------------------------------------------------------------------

def _shoes(body, marks, mats):
    for side, sign in (("L", 1), ("R", -1)):
        pts = [c for c in body.co if c.x * sign > 0.02 and c.z < 0.075]
        xs, ys = [c.x for c in pts], [c.y for c in pts]
        cx = (min(xs) + max(xs)) / 2
        half = (max(xs) - min(xs)) / 2 + 0.008
        toe, heel = min(ys) - 0.012, max(ys) + 0.012
        length = heel - toe
        # (position heel to toe, width, height)
        upper = [(0.0, 0.62, 0.062), (0.06, 0.90, 0.090), (0.20, 0.97, 0.112), (0.36, 0.90, 0.108),
                 (0.52, 0.95, 0.078), (0.70, 1.04, 0.058), (0.86, 0.98, 0.048), (0.95, 0.80, 0.038),
                 (1.0, 0.45, 0.028)]

        def ring(t, w, z_low, z_high, power):
            return _superellipse(cx, (z_low + z_high) / 2, half * w, (z_high - z_low) / 2,
                                 heel - length * t, power=power)

        toe_y = body.head(f"DEF-toe.{side}").y

        def weights(co, side=side, toe_y=toe_y):
            k = max(0.0, min(1.0, (toe_y + 0.025 - co.y) / 0.05))
            return [(f"DEF-foot.{side}", 1.0 - k), (f"DEF-toe.{side}", k)]

        parts = (
            ("Sole", [ring(t, w * 1.08, 0.0, 0.024, 5.0) for t, w, _ in upper], mats["sole"]),
            ("Midsole", [ring(t, w * 1.12, 0.012, 0.021, 5.0) for t, w, _ in upper], mats["orange"]),
            ("Upper", [ring(t, w, 0.018, h, 2.4) for t, w, h in upper], mats["shoe"]),
            ("Collar", [ring(t, w * 0.93, h - 0.014, h + 0.010, 2.0) for t, w, h in upper[1:4]], mats["strap"]),
        )
        for label, rings, mat in parts:
            obj = _new_object(f"{label}_{side}", _loft(rings), [mat], body.rig)
            _weigh(obj, weights)
        laces = bmesh.new()
        for i in range(4):
            t = 0.47 + i * 0.075
            z = 0.090 - i * 0.012
            y = heel - length * t
            points = [Vector((cx + (k - 2) * half * 0.27, y, z - abs(k - 2) * 0.008)) for k in range(5)]
            _strand(laces, points, 0.0042, mat=0)
        obj = _new_object(f"Laces_{side}", laces, [mats["orange"] if side == "" else mats["strap"]], body.rig)
        _weigh(obj, weights)


# --- hair and brows -------------------------------------------------------------------------------

def _scalp(body, marks, female):
    """A predicate for vertices that grow hair, with the hairline running front to nape."""
    eye = marks["eye"]

    def line(y):
        lift = 0.012 if female else 0.0
        stops = [(eye.y - 0.02, 0.066 + lift), (eye.y + 0.035, 0.052 + lift / 2), (eye.y + 0.065, 0.026),
                 (eye.y + 0.095, 0.034), (eye.y + 0.13, -0.030), (eye.y + 0.19, -0.055)]
        if y <= stops[0][0]:
            return eye.z + stops[0][1]
        for (y0, z0), (y1, z1) in zip(stops, stops[1:]):
            if y <= y1:
                return eye.z + z0 + (z1 - z0) * (y - y0) / (y1 - y0)
        return eye.z + stops[-1][1]

    def grows(c):
        return c.z > line(c.y) and abs(c.x) < 0.098
    return grows


def _hair(body, marks, female, mats):
    rng = random.Random(7 if female else 3)
    grows = _scalp(body, marks, female)
    eye = marks["eye"]
    top = body.height

    def keep(ids):
        cs = [body.co[i] for i in ids]
        return all(c.z > eye.z - 0.08 for c in cs) and grows(sum(cs, Vector()) / len(cs))

    def lift(i, c):
        crown = max(0.0, min(1.0, (c.z - eye.z) / (top - eye.z)))
        wave = noise.noise(Vector((c.x * 42, c.y * 42, c.z * 42)))
        if female:
            return 0.011 + 0.010 * crown + 0.0008 * wave
        return 0.007 + 0.022 * crown ** 2 + 0.005 * wave

    cap = _cut(body, "HairCap", keep, [mats["hair"]], lift, smooth_steps=6 if female else 2, relax=3 if female else 0)
    cap_uv = cap.data.uv_layers.active
    for loop in cap.data.loops:
        co = cap.data.vertices[loop.vertex_index].co
        cap_uv.data[loop.index].uv = (co.x * 7, 0.25 + co.z)
    normals = [(v.co.copy(), v.normal.copy()) for v in cap.data.vertices]

    bm = bmesh.new()
    roots = [(p, n) for p, n in normals if female or p.z > eye.z + 0.030]
    rng.shuffle(roots)
    centre = Vector((0, eye.y + 0.085, eye.z + 0.005))
    if female:
        tie = Vector((0, max(p.y for p, n in normals) + 0.016, eye.z + 0.048))
        # Streaks on the cap run into the tie, so it reads as hair combed back.
        pole = (tie - centre).normalized()
        u_axis = pole.orthogonal().normalized()
        w_axis = pole.cross(u_axis)
        for poly in cap.data.polygons:
            values = []
            for i in poly.loop_indices:
                d = (cap.data.vertices[cap.data.loops[i].vertex_index].co - centre).normalized()
                values.append((math.atan2(d.dot(w_axis), d.dot(u_axis)) / (2 * math.pi), pole.angle(d) / math.pi))
            wraps = max(u for u, _ in values) - min(u for u, _ in values) > 0.5
            for i, (u, v) in zip(poly.loop_indices, values):
                cap_uv.data[i].uv = ((u + 1.0 if wraps and u < 0 else u) * 3.0, v * 0.6)
        # A full ponytail, waving down past the shoulders.
        for i in range(64):
            a, r = rng.uniform(0, 2 * math.pi), rng.uniform(0, 1) ** 0.5
            spread = Vector((math.cos(a) * r * 0.062, abs(math.sin(a)) * r * 0.042, math.sin(a) * r * 0.026))
            length = rng.uniform(0.24, 0.36)
            phase = rng.uniform(-0.7, 0.7)
            points = []
            for k in range(11):
                t = k / 10
                swell = math.sin(math.pi * min(1.0, t * 0.82 + 0.06))
                points.append(tie + spread * swell + Vector((
                    0.017 * math.sin(t * 10 + phase) * t,
                    0.070 * math.sin(math.pi * min(1.0, t * 1.05)) + 0.022 * t + 0.012 * math.cos(t * 10 + phase) * t,
                    0.026 * math.sin(math.pi * min(1.0, t * 2.2)) - length * t)))
            _strand(bm, points, rng.uniform(0.0100, 0.0145), sides=4)
        band = bmesh.new()
        bmesh.ops.create_icosphere(band, subdivisions=2, radius=0.028)
        bmesh.ops.scale(band, vec=(1.0, 0.8, 0.85), verts=band.verts)
        bmesh.ops.translate(band, vec=tie, verts=band.verts)
        # Two soft lengths falling each side of the face.
        for sign in (1, -1):
            for i in range(3):
                start = Vector((sign * (0.014 + 0.014 * i), eye.y + 0.030 + 0.012 * i, eye.z + 0.092 - 0.004 * i))
                end = Vector((sign * (0.070 + 0.006 * i), eye.y + 0.030 + 0.022 * i, eye.z - 0.105 + 0.020 * i))
                points = []
                for k in range(11):
                    t = k / 10
                    bow = math.sin(math.pi * min(1.0, t * 1.15))
                    points.append(start.lerp(end, t) + Vector((
                        sign * 0.036 * bow + 0.008 * math.sin(t * 13 + i), -0.020 * bow, 0.008 * (1 - t))))
                _strand(bm, points, 0.0080 - 0.0012 * i, sides=4)
    else:
        # Thick waves lifted off the forehead and swept across and back.
        for p, n in roots[:250]:
            crown = max(0.0, min(1.0, (p.z - eye.z - 0.03) / (top - eye.z - 0.03)))
            fringe = 1.0 if p.y < eye.y + 0.055 else 0.0
            flow = Vector((-0.55 if p.x < 0.030 else 0.70, 0.75, 0.30 * fringe - 0.35 * (1 - crown)))
            flow = (flow - n * flow.dot(n)).normalized()
            side = n.cross(flow)
            length = rng.uniform(0.060, 0.085) * (0.55 + 0.60 * crown)
            phase = rng.uniform(-0.5, 0.5) + p.x * 45
            points = [p - n * 0.005]
            for k in range(1, 9):
                t = k / 8
                rise = math.sin(math.pi * t ** 0.8) * (0.004 + 0.022 * crown * (0.4 + 0.8 * fringe)) * rng.uniform(0.6, 1.3)
                points.append(p + flow * (length * t) + n * rise + side * (0.012 * math.sin(t * 5.0 + phase) * t))
            _strand(bm, points, rng.uniform(0.0095, 0.0135), sides=3, flat=centre, thin=0.22, taper=0.9)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    locks = _new_object("HairLocks", bm, [mats["hair"]], body.rig)
    head = [("DEF-spine.006", 1.0)]

    def hair_weights(co):
        if female and co.y > eye.y + 0.11 and co.z < eye.z + 0.02:
            k = max(0.0, min(1.0, (eye.z + 0.02 - co.z) / 0.10))
            return [("DEF-spine.006", 1.0 - k), ("DEF-HairTail", k)]
        return head

    _weigh(locks, hair_weights)
    if female:
        tie_obj = _new_object("HairTie", band, [mats["strap"]], body.rig)
        _weigh(tie_obj, lambda co: head)


# --- gear -----------------------------------------------------------------------------------------

def _on_surface(target, x, z, from_y, direction, gap):
    """Where a ray from (x, from_y, z) meets target, lifted off it by gap."""
    hit, location, normal, _ = target.ray_cast(Vector((x, from_y, z)), Vector((0, direction, 0)))
    if not hit:
        return None
    return location - Vector((0, direction * gap, 0))


def _logo(name, targets, centre, width, direction, body, mats):
    """KAIRO and its orange swoosh, laid on a surface. direction is the way the ray travels in Y."""
    curve = bpy.data.curves.new(name, "FONT")
    curve.body = "KAIRO"
    curve.align_x = curve.align_y = "CENTER"
    curve.size = 1.0
    curve.offset = 0.022
    text = bpy.data.objects.new(name + "Text", curve)
    bpy.context.scene.collection.objects.link(text)
    flat = bpy.data.meshes.new_from_object(text.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(text)
    bm = bmesh.new()
    bm.from_mesh(flat)
    span = max(v.co.x for v in bm.verts) - min(v.co.x for v in bm.verts)
    arc = []
    for k in range(9):
        t = k / 8
        x = -0.15 + 0.66 * t
        z = 0.50 + 0.26 * math.sin(math.pi * t * 0.8)
        h = 0.02 + 0.10 * math.sin(math.pi * t)
        arc.append((bm.verts.new((x * span, z, 0)), bm.verts.new((x * span, z + h, 0))))
    for (a, b), (c, d) in zip(arc, arc[1:]):
        bm.faces.new((a, c, d, b)).material_index = 1
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.2], cuts=1)
    scale = width / span
    y0 = centre.y
    for v in bm.verts:
        x = centre.x - direction * -v.co.x * scale
        z = centre.z + v.co.y * scale
        best = None
        for target in targets:
            p = _on_surface(target, x, z, y0 - direction * 0.4, direction, 0.0035)
            if p and (best is None or (p.y - best.y) * direction < 0):
                best = p
        v.co = best if best else Vector((x, y0, z))
    obj = _new_object(name, bm, [mats["white"], mats["orange"]], body.rig, smooth=False)
    _weigh(obj, body.weights_at)
    return obj


def _backpack(body, marks, female, jacket, mats):
    top = marks["neck"].z - 0.060
    low = marks["waist"] + (0.040 if female else 0.050)
    half = 0.128 if female else 0.152
    height = top - low
    # Start from the jacket's own back, so the pack rests on it.
    back = max(v.co.y for v in jacket.data.vertices
               if abs(v.co.x) < half * 0.8 and low < v.co.z < top) - 0.012

    def block(name, z0, z1, width, y0, depth, mat, taper):
        rings = []
        for k in range(9):
            t = k / 8
            z = z0 + (z1 - z0) * t
            edge = math.sin(math.pi * (0.08 + 0.84 * t)) ** 0.35
            w = width * edge * (1.0 - taper * t)
            d = depth * edge
            ring = []
            for i in range(20):
                a = 2 * math.pi * i / 20
                c, s = math.cos(a), math.sin(a)
                ring.append((w * math.copysign(abs(c) ** 0.5, c),
                             y0 + d / 2 + d / 2 * math.copysign(abs(s) ** 0.6, s), z))
            rings.append(ring)
        obj = _new_object(name, _loft(rings), [mat], body.rig)
        weights = body.weights_at(Vector((0, back, (marks["neck"].z + marks["waist"]) / 2 + 0.05)))
        _weigh(obj, lambda co: weights)
        return obj

    depth = 0.115 if female else 0.135
    pack = block("Pack", low, top, half, back, depth, mats["strap"], 0.16)
    pocket = block("PackPocket", low + height * 0.08, low + height * 0.52, half * 0.72,
                   back + depth * 0.86, 0.032, mats["jacket"], 0.05)
    block("PackZip", low + height * 0.50, low + height * 0.535, half * 0.66,
          back + depth * 0.90, 0.030, mats["orange"], 0.0)
    for sign in (-1, 1):
        side = block("PackSide", low + height * 0.06, low + height * 0.46, half * 0.16,
                     back + depth * 0.24, depth * 0.48, mats["jacket"], 0.05)
        for v in side.data.vertices:
            v.co.x += sign * half * 0.98
    block("PackZipTop", low + height * 0.83, low + height * 0.850, half * 0.74,
          back + depth * 0.62, depth * 0.40, mats["metal"], 0.0)
    handle = bmesh.new()
    _strand_even(handle, [Vector((0.042 * math.cos(math.pi * i / 8), back + 0.030,
                                  top - 0.008 + 0.030 * math.sin(math.pi * i / 8))) for i in range(9)], 0.008)
    obj = _new_object("PackHandle", handle, [mats["strap"]], body.rig)
    weights = body.weights_at(Vector((0, back, top)))
    _weigh(obj, lambda co: weights)
    _logo("PackLogo", [pack, pocket], Vector((0, back + depth, low + height * 0.68)), half * 0.95, -1, body, mats)

    # Shoulder straps: a band of the jacket, lifted off it.
    bm = bmesh.new()
    bm.from_mesh(jacket.data)
    centre_x = 0.120 if female else 0.138
    for x in (-centre_x - 0.019, -centre_x + 0.019, centre_x - 0.019, centre_x + 0.019):
        bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
                               plane_co=(x, 0, 0), plane_no=(1, 0, 0))
    under_arm = low + 0.02
    bmesh.ops.delete(bm, geom=[f for f in bm.faces
                               if not (abs(abs(f.calc_center_median().x) - centre_x) < 0.019
                                       and f.calc_center_median().z > under_arm)], context="FACES")
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * 0.0065
    for f in bm.faces:
        f.material_index = 0
    # Vertex group names live on the mesh, so write into a copy of the jacket's.
    straps = jacket.copy()
    straps.data = mesh = jacket.data.copy()
    straps.name = mesh.name = "Straps"
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.clear()
    mesh.materials.append(mats["strap"])
    bpy.context.scene.collection.objects.link(straps)


def _watch(body, mats):
    elbow, hand = body.head("DEF-forearm.L"), body.head("DEF-hand.L")
    axis = (hand - elbow).normalized()
    centre = elbow.lerp(hand, 0.93)
    ring_points = [c for i, c in enumerate(body.co)
                   if abs((c - centre).dot(axis)) < 0.02 and ((c - centre) - axis * (c - centre).dot(axis)).length < 0.06]
    spread = [((c - centre) - axis * (c - centre).dot(axis)) for c in ring_points]
    middle = sum(spread, Vector()) / len(spread)
    radius = sum((s - middle).length for s in spread) / len(spread) + 0.004
    u = axis.orthogonal().normalized()
    w = axis.cross(u)
    base = centre + middle

    def circle(offset, r):
        return [base + axis * offset + (u * math.cos(a) + w * math.sin(a)) * r
                for a in (2 * math.pi * i / 16 for i in range(16))]

    band = _new_object("WatchBand", _loft([circle(-0.013, radius), circle(0.013, radius)], cap=False),
                       [mats["strap"]], body.rig)
    # The face sits on the back of the wrist, which looks away from the body.
    out = Vector((1, 0, 0.4))
    out = (out - axis * out.dot(axis)).normalized()
    side = axis.cross(out)
    face = bmesh.new()
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    loops = [[base + out * d + axis * (a * 0.019) + side * (b * 0.019) for a, b in corners]
             for d in (radius - 0.001, radius + 0.010)]
    face.free()
    dial = _new_object("WatchFace", _loft(loops), [mats["metal"]], body.rig, smooth=False)
    weights = body.weights_at(base)
    for obj in (band, dial):
        _weigh(obj, lambda co: weights)


# --- assembly -------------------------------------------------------------------------------------

def _join(rig, basemesh, key):
    """One mesh for everything worn, so there is one primitive per material.

    Built by hand: bpy.ops.object.join crashes on these pieces under Blender 5.
    """
    parts = [o for o in bpy.context.scene.collection.objects
             if o.type == "MESH" and o.parent == rig and o != basemesh
             and not o.name.startswith(("WGT-", f"{key}_Eye", f"{key}_Pupil"))]
    verts, faces, face_mats, smooth, mats, weights, uvs = [], [], [], [], [], [], []
    for obj in parts:
        me, base = obj.data, len(verts)
        names = [g.name for g in obj.vertex_groups]
        for v in me.vertices:
            verts.append(v.co.copy())
            top = sorted(((g.weight, names[g.group]) for g in v.groups if g.weight > 0), reverse=True)[:4]
            total = sum(w for w, _ in top)
            weights.append([(n, w / total) for w, n in top] if total else [("DEF-spine.003", 1.0)])
        layer = me.uv_layers.active
        for poly in me.polygons:
            uvs.extend(tuple(layer.data[i].uv) if layer else (0.0, 0.0) for i in poly.loop_indices)
            mat = me.materials[poly.material_index]
            if mat not in mats:
                mats.append(mat)
            faces.append([base + i for i in poly.vertices])
            face_mats.append(mats.index(mat))
            smooth.append(poly.use_smooth)
    mesh = bpy.data.meshes.new(f"{key}_Explorer")
    mesh.from_pydata(verts, [], faces)
    for mat in mats:
        mesh.materials.append(mat)
    for poly, index, soft in zip(mesh.polygons, face_mats, smooth):
        poly.material_index = index
        poly.use_smooth = soft
    layer = mesh.uv_layers.new(name="UVMap")
    for loop, coords in zip(layer.data, uvs):
        loop.uv = coords
    for obj in parts:
        bpy.data.objects.remove(obj)
    worn = bpy.data.objects.new(f"{key}_Explorer", mesh)
    bpy.context.scene.collection.objects.link(worn)
    groups = {}
    for i, pairs in enumerate(weights):
        for name, w in pairs:
            group = groups.get(name) or groups.setdefault(name, worn.vertex_groups.new(name=name))
            group.add([i], w, "REPLACE")
    _bind(worn, rig)
    return worn


def dress_explorer(basemesh, rig, key, prof):
    female = key == "female"
    mats = _palette(key, prof)
    # add_eyes_and_brows left box eyebrows; the Explorers get shaped ones.
    for side in ("L", "R"):
        old = bpy.data.objects.get(f"{key}_Brow_{side}")
        if old:
            bpy.data.objects.remove(old)
    body = Body(basemesh, rig)
    marks = _landmarks(body, female)
    shirt, jacket, _ = _garments(body, marks, female, mats)
    _tailoring(body, marks, female, shirt, jacket, mats)
    _hair(body, marks, female, mats)
    _shoes(body, marks, mats)
    _logo("ChestLogo", [jacket], Vector((0.077 if female else 0.092, marks["neck"].y - 0.3,
                                         marks["neck"].z - (0.135 if female else 0.155))),
          0.040 if female else 0.046, 1, body, mats)
    _backpack(body, marks, female, jacket, mats)
    _watch(body, mats)
    _face_texture(body, marks, key, prof)
    _hide_covered_skin(body, marks)
    _join(rig, basemesh, key)
