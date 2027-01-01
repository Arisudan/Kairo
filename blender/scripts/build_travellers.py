"""Builds the airport's travellers: light copies of KAIRO's own resident characters.

Usage: blender -b --factory-startup -P blender/scripts/build_travellers.py -- public/models/npcs public/models/npcs/travellers.glb

Each resident is thinned out twice, for close by and for further off. Its poses (a walk in four
steps, standing, sitting) are kept as shape keys, so that one instanced mesh can show any number of
people, each at their own point in their stride. Material colours are baked into the vertices; the
alpha of a vertex says how much of an instance's own colour it takes (clothes do, skin does not).
"""
import os
import sys

import bmesh
import bpy
from mathutils import Vector

PEOPLE = {"npc_female_casual": "WomanA", "npc_female_res": "WomanB", "npc_male_eng": "ManA", "npc_male_senior": "ManB"}
WALK_STEPS = 4
LEVELS = {"Near": 1500, "Far": 320}
CLOTH = ("jacket", "shirt", "vest", "cardigan", "blouse")


def colour_of(material):
    node = next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if material and material.use_nodes else None
    return tuple(node.inputs["Base Color"].default_value)[:3] if node else (0.5, 0.5, 0.5)


def action_named(name):
    found = next((a for a in bpy.data.actions if f"Player_{name}" in a.name and f"Player_{name}Back" not in a.name), None)
    if not found:
        raise RuntimeError(f"no {name} among {[a.name for a in bpy.data.actions]}")
    return found


def seated(points):
    """The residents' own sitting clip only bends the back, so the legs are folded here."""
    tall = max(p.z for p in points)
    hip, knee, arm = tall * 0.5, tall * 0.27, tall * 0.165
    middle = sum(p.y for p in points) / len(points)
    thigh = hip - knee
    out = []
    for p in points:
        x, y, z = p.x, p.y - middle, p.z
        if abs(x) > arm or z >= hip:
            # Arms are brought forward a little, on to the lap.
            reach = max(0.0, (tall * 0.8 - z) / tall) if abs(x) > arm else 0.0
            out.append(Vector((x * (1 - reach * 0.7), y - reach * 0.55, z - thigh + reach * 0.3)))
        elif z >= knee:
            out.append(Vector((x, z - hip, hip - y - tall * 0.05 - thigh)))
        else:
            out.append(Vector((x, y - thigh, z)))
    return out


def build(folder, source, name, out):
    before = {o.name for o in bpy.data.objects}
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    bpy.ops.import_scene.gltf(filepath=os.path.join(folder, source + ".glb"))
    new = [o for o in bpy.data.objects if o.name not in before]
    rig = next(o for o in new if o.type == "ARMATURE")
    meshes = [o for o in new if o.type == "MESH" and any(m.type == "ARMATURE" for m in o.modifiers)]
    print("PARTS", name, sorted({m.name for o in meshes for m in o.data.materials if m}))
    for track in list(rig.animation_data.nla_tracks) if rig.animation_data else []:
        rig.animation_data.nla_tracks.remove(track)
    rig.data.pose_position = "REST"
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        if o.data.shape_keys:
            o.shape_key_clear()
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    whole = bpy.context.view_layer.objects.active
    # The parts were exported with a corner for each face; weld them so that they thin out cleanly.
    work = bmesh.new()
    work.from_mesh(whole.data)
    bmesh.ops.remove_doubles(work, verts=work.verts, dist=0.0002)
    work.to_mesh(whole.data)
    work.free()

    for level, target in LEVELS.items():
        body = whole.copy()
        body.data = whole.data.copy()
        bpy.context.collection.objects.link(body)
        bpy.context.view_layer.objects.active = body
        body.data.calc_loop_triangles()
        thin = body.modifiers.new("Thin", "DECIMATE")
        thin.ratio = target / max(1, len(body.data.loop_triangles))
        thin.use_collapse_triangulate = True
        while body.modifiers[0] != thin:
            bpy.ops.object.modifier_move_up(modifier="Thin")
        bpy.ops.object.modifier_apply(modifier="Thin")
        mesh = body.data
        # Thinning leaves behind the corners of the smallest parts.
        work = bmesh.new()
        work.from_mesh(mesh)
        bmesh.ops.delete(work, geom=[v for v in work.verts if not v.link_faces], context="VERTS")
        work.to_mesh(mesh)
        work.free()
        # Colours, one flat shade for each face's material.
        paint = mesh.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
        crown = max(v.co.z for v in mesh.vertices)
        hair = colour_of(next((m for m in mesh.materials if m and "Hair" in m.name), None))
        for polygon in mesh.polygons:
            material = mesh.materials[polygon.material_index] if mesh.materials else None
            r, g, b = colour_of(material)
            # From far off the hair is too fine to survive: colour the top of the head instead.
            if level == "Far" and polygon.center.z > crown * 0.94:
                r, g, b = hair
            cloth = 1.0 if material and any(word in material.name.lower() for word in CLOTH) else 0.0
            for loop in polygon.loop_indices:
                paint.data[loop].color = (r, g, b, cloth)
        # Poses.
        rig.data.pose_position = "POSE"
        shapes = {}

        def take(key, action, at):
            rig.animation_data_create()
            rig.animation_data.action = action
            first, last = action.frame_range
            frame = first + (last - first) * at
            bpy.context.scene.frame_set(int(frame), subframe=frame % 1)
            posed = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
            world = posed.matrix_world
            shapes[key] = [world @ v.co for v in posed.data.vertices]

        take("Stand", action_named("Idle"), 0.0)
        for step in range(WALK_STEPS):
            take(f"Walk{step}", action_named("Walk"), step / WALK_STEPS)
        shapes["Sit"] = seated(shapes["Stand"])
        for modifier in list(body.modifiers):
            body.modifiers.remove(modifier)
        body.parent = None
        body.matrix_world.identity()
        body.vertex_groups.clear()
        # The base is the first pose; a walk leaves the ground under the body, not behind it.
        for key, points in shapes.items():
            middle = sum((p.y for p in points), 0.0) / len(points) if key.startswith("Walk") else 0.0
            block = body.shape_key_add(name=key, from_mix=False)
            for i, p in enumerate(points):
                block.data[i].co = (p.x, p.y - middle, p.z)
        for i, p in enumerate(shapes["Stand"]):
            mesh.vertices[i].co = p
        plain = bpy.data.materials.get("Traveller") or bpy.data.materials.new("Traveller")
        mesh.materials.clear()
        mesh.materials.append(plain)
        for uv in list(mesh.uv_layers):
            mesh.uv_layers.remove(uv)
        for other in [a for a in mesh.color_attributes if a.name != "Color"]:
            mesh.color_attributes.remove(other)
        mesh.color_attributes.active_color = mesh.color_attributes["Color"]
        mesh.shade_smooth()
        body.name = mesh.name = f"{name}_{level}"
        out.append(body)
        heights = [p.z for p in shapes["Stand"]]
        print("BUILT", body.name, len(mesh.polygons), "faces", len(mesh.vertices), "vertices", f"{min(heights):.2f}..{max(heights):.2f} m")
    keep = {o.name for o in out}
    for old in [o.name for o in bpy.data.objects if o.name not in keep]:
        bpy.data.objects.remove(bpy.data.objects[old], do_unlink=True)


def main():
    folder, target = (os.path.abspath(a) for a in sys.argv[sys.argv.index("--") + 1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    out = []
    for source, name in PEOPLE.items():
        build(folder, source, name, out)
    bpy.ops.object.select_all(action="DESELECT")
    for o in out:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=target, export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_skins=False,
        export_morph=True, export_morph_normal=False, export_materials="PLACEHOLDER", export_vertex_color="ACTIVE", export_all_vertex_colors=False,
        export_texcoords=False,
    )
    print("WROTE", target, os.path.getsize(target))


try:
    main()
except Exception:
    import traceback
    traceback.print_exc()
    sys.exit(1)
