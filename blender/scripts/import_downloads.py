"""Turns licensed Sketchfab downloads into light game models.

Sources are not kept in the repo. Download each as GLB into KAIRO-downloads/<name>/model.glb
(see ASSET_SOURCES_AND_LICENSES.md for the links), then run from the repo root:
    blender -b --factory-startup -P blender/scripts/import_downloads.py -- <KAIRO-downloads folder>
"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

SRC = sys.argv[sys.argv.index("--") + 1]
OUT = os.path.abspath("public/models/props")
os.makedirs(OUT, exist_ok=True)


def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name, "model.glb"))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    # Bake every parent transform into the vertices and drop the empties.
    for o in meshes:
        o.data = o.data.copy()
        o.data.transform(o.matrix_world)
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    return meshes


def bounds(meshes):
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for o in meshes:
        for v in o.data.vertices:
            for i in range(3):
                lo[i], hi[i] = min(lo[i], v.co[i]), max(hi[i], v.co[i])
    return lo, hi


def place(meshes, scale=1.0, turn=0.0):
    """Centres the group on the origin, standing on the ground."""
    lo, hi = bounds(meshes)
    move = Matrix.Scale(scale, 4) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Translation(
        (-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
    for o in meshes:
        o.data.transform(move)


def join(meshes, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    bpy.context.view_layer.objects.active.name = name
    return bpy.context.view_layer.objects.active


def shrink_images(size):
    for image in bpy.data.images:
        if image.size[0] > size:
            image.scale(size, max(1, round(size * image.size[1] / image.size[0])))


def only_base_colour():
    """Normal and roughness maps cost download size and are not missed at this scale."""
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf is None:
            continue
        for socket in ("Normal", "Roughness", "Metallic", "Emission Color"):
            for link in list(bsdf.inputs[socket].links):
                mat.node_tree.links.remove(link)
        bsdf.inputs["Roughness"].default_value = 0.85
        bsdf.inputs["Metallic"].default_value = 0.0
        bsdf.inputs["Emission Strength"].default_value = 0.0


def export(name, image_format="AUTO"):
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_cameras=False,
                              export_lights=False, export_animations=False, export_image_format=image_format,
                              export_image_quality=72, export_draco_mesh_compression_enable=False)
    tris = sum(len(p.vertices) - 2 for o in bpy.context.scene.objects for p in o.data.polygons)
    print(f"wrote {path} ({os.path.getsize(path)} bytes, {tris} triangles)")


def village():
    meshes = load("slum-village")
    floor = bounds(meshes)[0].z
    place(meshes)
    # Its huts stand at zero; a few steps and tyres dip below, and are left under the ground.
    for o in meshes:
        o.data.transform(Matrix.Translation((0, 0, floor)))
    whole = join(meshes, "Village")
    shrink_images(512)
    only_base_colour()
    export("village", "JPEG")
    # Footprints of what stands between shin and head height, on a 1 m grid, merged into strips.
    mesh = whole.data
    mesh.calc_loop_triangles()
    solid = set()
    for tri in mesh.loop_triangles:
        a, b, c = (mesh.vertices[i].co for i in tri.vertices)
        normal = (b - a).cross(c - a)
        if normal.length == 0 or abs(normal.normalized().z) > 0.6:
            continue  # floors, roofs and ramps can be walked over or under
        if max(a.z, b.z, c.z) < 0.6 or min(a.z, b.z, c.z) > 2.0:
            continue
        steps = max(1, int(max((b - a).length, (c - a).length) / 0.3))
        for i in range(steps + 1):
            for j in range(steps + 1 - i):
                p = a + (b - a) * (i / steps) + (c - a) * (j / steps)
                if 0.6 <= p.z <= 2.0:
                    # Blender's -Y is the game's +Z.
                    solid.add((math.floor(p.x), math.floor(-p.y)))
    rects, open_runs = [], {}
    for z in sorted({z for _, z in solid}):
        xs = sorted(x for x, zz in solid if zz == z)
        runs = []
        for x in xs:
            if runs and x == runs[-1][1]:
                runs[-1][1] = x + 1
            else:
                runs.append([x, x + 1])
        now = {}
        for x0, x1 in runs:
            rect = open_runs.get((x0, x1))
            if rect and rect[3] == z:
                rect[3] = z + 1
            else:
                rect = [x0, x1, z, z + 1]
                rects.append(rect)
            now[(x0, x1)] = rect
        open_runs = now
    lo, hi = bounds([whole])
    with open("src/data/villagePlan.json", "w") as handle:
        json.dump({"halfX": round((hi.x - lo.x) / 2, 1), "halfZ": round((hi.y - lo.y) / 2, 1), "solids": rects}, handle,
                  separators=(",", ":"))
    print(f"village collision: {len(rects)} boxes over {len(solid)} cells")


def roadworks():
    meshes = load("traffic-props")
    names = {"traffic_cone_tall": "Barrel", "jersey_barrier": "Barrier", "traffic_sign.002": "Fence",
             "traffic_sign": "Board", "Cube.009": "Rail"}
    for o in list(meshes):
        key = next((n for n in sorted(names, key=len, reverse=True) if o.name.startswith(n + "_")), None)
        if key is None:
            raise SystemExit(f"unexpected prop {o.name}")
        o.name = names[key]
        lo, hi = bounds([o])
        # The pack is in half-centimetres: a barrel is 228 units for 1.1 m. Each prop stands at its own origin.
        o.data.transform(Matrix.Scale(0.0048, 4) @ Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
    shrink_images(256)
    only_base_colour()
    export("roadworks", "JPEG")


def trees():
    meshes = load("tree-pack")
    wanted = {"TreeBroad": ("Object_214", "Object_215"), "TreePine": ("Object_35", "Object_36"),
              "TreePlane": ("Object_11", "Object_12")}
    keep = [n for group in wanted.values() for n in group]
    for o in meshes:
        if o.name not in keep:
            bpy.data.objects.remove(o)
    for name, parts in wanted.items():
        group = [bpy.data.objects[n] for n in parts]
        place(group)
        join(group, name)
    shrink_images(256)
    only_base_colour()
    export("trees")


def motorbike():
    meshes = load("spy-hypersport")
    lo, hi = bounds(meshes)
    whole = join(meshes, "Motorbike")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.object.mode_set(mode="OBJECT")
    ratio = 9000 / sum(len(p.vertices) - 2 for p in whole.data.polygons)
    modifier = whole.modifiers.new("light", "DECIMATE")
    modifier.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    place([whole], scale=2.1 / max(hi.x - lo.x, hi.y - lo.y))
    shrink_images(256)
    only_base_colour()
    export("motorbike", "JPEG")


village()
roadworks()
trees()
motorbike()
