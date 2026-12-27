"""Turns the licensed track, road and station downloads into light game models.

Sources are not kept in the repo (see ASSET_SOURCES_AND_LICENSES.md for the links). Put them in
KAIRO-downloads/<name>/, then run from the repo root:
    blender -b --factory-startup --disable-autoexec -P blender/scripts/import_rail_downloads.py -- <KAIRO-downloads folder>
"""
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

SRC = sys.argv[sys.argv.index("--") + 1]
OUT = os.path.abspath("public/models/rail")
os.makedirs(OUT, exist_ok=True)


def bake():
    """Puts every transform into the vertices and drops everything that is not a mesh."""
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in meshes:
        matrix = o.matrix_world.copy()
        o.data = o.data.copy()
        o.parent = None
        o.data.transform(matrix)
        o.matrix_world = Matrix.Identity(4)
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    return meshes


def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name, "model.glb"))
    return bake()


def join(meshes, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    meshes[0].name = name
    return meshes[0]


def colour_only(size):
    """One small colour picture a material: the game lights these simply."""
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf is None:
            continue
        # The station's pictures hang on the emission socket: that is its baked light.
        glow = bsdf.inputs["Emission Color"].links
        if glow and not bsdf.inputs["Base Color"].links:
            mat.node_tree.links.new(glow[0].from_socket, bsdf.inputs["Base Color"])
        for socket in ("Normal", "Roughness", "Metallic", "Emission Color"):
            for link in list(bsdf.inputs[socket].links):
                mat.node_tree.links.remove(link)
        bsdf.inputs["Roughness"].default_value = 0.85
        bsdf.inputs["Metallic"].default_value = 0.0
        bsdf.inputs["Emission Strength"].default_value = 0.0
    for image in bpy.data.images:
        if image.size[0] > size:
            image.scale(size, max(1, round(size * image.size[1] / image.size[0])))


def export(name):
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_cameras=False,
                              export_lights=False, export_animations=False, export_image_format="JPEG",
                              export_image_quality=75, export_apply=True)
    tris = sum(len(p.vertices) - 2 for o in bpy.context.scene.objects for p in o.data.polygons)
    print(f"wrote {path} ({os.path.getsize(path)} bytes, {tris} triangles)")


def cut(obj, y_min, y_max):
    """Keeps only what lies between two planes across the y axis."""
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    for y, outward in ((y_min, -1), (y_max, 1)):
        bmesh.ops.bisect_plane(mesh, geom=mesh.verts[:] + mesh.edges[:] + mesh.faces[:], plane_co=(0, y, 0),
                               plane_no=(0, outward, 0), clear_outer=True)
    mesh.to_mesh(obj.data)
    mesh.free()


def track():
    meshes = {o.name: o for o in load("indian-track")}
    bpy.data.objects.remove(meshes["defaultMaterial.001"])  # The grass plain round it.
    rails, bed, pole, wire = (meshes[f"defaultMaterial{s}"] for s in ("", ".002", ".003", ".004"))
    length = 4101.9 / 4
    for o in (rails, bed, wire):
        cut(o, -length / 2, length / 2)
    across, up = 1 / 108, 1 / 300
    for o in (rails, bed):
        # The bed sits on the ground; squashed so the wheels ride just clear of the rails.
        o.data.transform(Matrix.Diagonal((across, across, up, 1)) @ Matrix.Translation((0, 0, -82.5)))
    pole.data.transform(Matrix.Diagonal((across, across, across, 1)) @ Matrix.Translation((0, -8, -82.5)))
    wire.data.transform(Matrix.Diagonal((across, across, across, 1)) @ Matrix.Translation((0, 0, -82.5)))
    join([rails, bed], "Track")
    pole.name, wire.name = "Pole", "Wire"
    colour_only(512)
    export("track")


def roads():
    meshes = load("modular-roads")
    wanted = ("Road1_Road1Surface_0", "Guardrail1_Road1Surface_0", "Guardrail2_Road1Surface_0")
    keep = [o for o in meshes if o.name in wanted]
    for o in meshes:
        if o not in keep:
            bpy.data.objects.remove(o)
    join(keep, "Deck")
    colour_only(512)
    export("road")


def station():
    meshes = load("metro-station")
    for o in meshes:
        mesh = bmesh.new()
        mesh.from_mesh(o.data)
        lo = min((v.co.y for v in mesh.verts), default=0)
        hi = max((v.co.y for v in mesh.verts), default=0)
        # The walls across both ends come out: one end is the way in, the other leads to the tunnel.
        ends = [f for f in mesh.faces if abs(f.normal.y) > 0.9 and f.calc_area() > 2
                and (f.calc_center_median().y < -11.4 or 105.5 < f.calc_center_median().y < 111.5)
                and -0.5 < f.calc_center_median().x < 9]
        ends = ends if hi - lo > 5 else []

        def outer(f):
            """The roof and the backs of the outside walls: they would hide the inside from the camera."""
            c, n = f.calc_center_median(), f.normal
            return ((n.z > 0.5 and c.z > 3.02) or (n.x > 0.9 and (c.x > 8.3 or (c.x > 5.45 and c.y > 11.5)))
                    or (n.x < -0.9 and c.x < -3.7))

        gone = set(ends) | {f for f in mesh.faces if outer(f)}
        if gone:
            bmesh.ops.delete(mesh, geom=list(gone), context="FACES")
            mesh.to_mesh(o.data)
        mesh.free()
    for o in meshes:
        faces = len(o.data.polygons)
        if faces > 8000:
            modifier = o.modifiers.new("light", "DECIMATE")
            modifier.ratio = 0.14
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=modifier.name)
    colour_only(512)
    join([o for o in bpy.context.scene.objects if o.type == "MESH"], "Station")
    export("station")


def tunnel():
    bpy.ops.wm.open_mainfile(filepath=os.path.join(SRC, "subway", "unzipped", "Subway_tex1_packed.blend"),
                             use_scripts=False)
    bpy.ops.object.select_all(action="DESELECT")
    graph = bpy.context.evaluated_depsgraph_get()
    baked = []
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        mesh = bpy.data.meshes.new_from_object(o.evaluated_get(graph))
        mesh.transform(o.matrix_world)
        baked.append((o.name, mesh))
    for o in list(bpy.context.scene.objects):
        bpy.data.objects.remove(o)
    # The author left it without materials: concrete shell, dark floor and steel rails.
    paints = {}

    def paint(name, rgb):
        if name not in paints:
            mat = bpy.data.materials.new(name)
            mat.use_nodes = True
            bsdf = mat.node_tree.nodes["Principled BSDF"]
            bsdf.inputs["Base Color"].default_value = (*rgb, 1)
            bsdf.inputs["Roughness"].default_value = 0.85
            paints[name] = mat
        return paints[name]

    objects = []
    for name, mesh in baked:
        o = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(o)
        mesh.materials.clear()
        kind = (("concrete", (0.23, 0.21, 0.19)) if name == "Cylinder" else
                ("steel", (0.12, 0.12, 0.13)) if name in ("Cylinder.001", "Cylinder.002") else
                ("lamp", (0.8, 0.72, 0.5)) if name == "Cube.001" else ("floor", (0.07, 0.065, 0.06)))
        mesh.materials.append(paint(*kind))
        for polygon in mesh.polygons:
            polygon.material_index = 0
        objects.append(o)
    join(objects, "Tunnel")
    modifier = objects[0].modifiers.new("light", "DECIMATE")
    modifier.ratio = 0.1
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    export("tunnel")
    lo = Vector(min(v.co[i] for v in objects[0].data.vertices) for i in range(3))
    hi = Vector(max(v.co[i] for v in objects[0].data.vertices) for i in range(3))
    print("TUNNEL", [round(v, 2) for v in lo], [round(v, 2) for v in hi])


track()
roads()
station()
tunnel()
