"""Model rigged, skinned Male, Female, and NPC base characters with baked GLTF animation clips."""
import math
import os
import bpy
import bmesh
from mathutils import Vector


def make_mat(name: str, rgb: tuple, roughness=0.72, metallic=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def create_armature(name: str):
    arm_data = bpy.data.armatures.new(name)
    arm_obj = bpy.data.objects.new(name, arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(bname: str, head: tuple, tail: tuple, parent=None, connect=False):
        b = eb.new(bname)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent is not None:
            b.parent = parent
            b.use_connect = connect
        return b

    pelvis = add_bone("Pelvis", (0, 0, 0.44), (0, 0, 0.56))
    spine = add_bone("Spine", (0, 0, 0.56), (0, 0, 0.84), pelvis, connect=True)
    head = add_bone("Head", (0, 0, 0.84), (0, 0, 1.10), spine, connect=True)

    add_bone("Arm.L", (-0.19, 0, 0.80), (-0.19, 0, 0.50), spine, connect=False)
    add_bone("Arm.R", (0.19, 0, 0.80), (0.19, 0, 0.50), spine, connect=False)

    add_bone("Leg.L", (-0.08, 0, 0.44), (-0.08, 0, 0.04), pelvis, connect=False)
    add_bone("Leg.R", (0.08, 0, 0.44), (0.08, 0, 0.04), pelvis, connect=False)

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def add_weighted_box(arm_obj, name: str, size: tuple, loc: tuple, mat, bone_name: str, bevel=0.015):
    sx, sy, sz = size
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=loc, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)

    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"

    vg = obj.vertex_groups.new(name=bone_name)
    vg.add([v.index for v in mesh.vertices], 1.0, "REPLACE")

    arm_mod = obj.modifiers.new("Armature", "ARMATURE")
    arm_mod.object = arm_obj
    obj.parent = arm_obj
    return obj


def set_pose_rot(arm_obj, bone: str, rx=0.0, ry=0.0, rz=0.0, loc_z=0.0):
    pb = arm_obj.pose.bones[bone]
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = (rx, ry, rz)
    if loc_z != 0.0 or bone == "Pelvis":
        pb.location = (0.0, 0.0, loc_z)


def reset_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)


def key_all(arm_obj, frame: int):
    for pb in arm_obj.pose.bones:
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        if pb.name == "Pelvis":
            pb.keyframe_insert(data_path="location", frame=frame)


def bake_clip(arm_obj, clip_name: str, frames_fn, length: int):
    action = bpy.data.actions.new(name=clip_name)
    arm_obj.animation_data_create()
    arm_obj.animation_data.action = action
    reset_pose(arm_obj)

    for f in range(1, length + 1):
        reset_pose(arm_obj)
        frames_fn(arm_obj, f, length)
        key_all(arm_obj, f)

    # Push to NLA track so glTF exporter exports every clip cleanly
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = clip_name
    strip = track.strips.new(clip_name, 1, action)
    strip.action_frame_start = 1
    strip.action_frame_end = length
    arm_obj.animation_data.action = None


def create_all_clips(arm_obj):
    def idle_fn(a, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        set_pose_rot(a, "Pelvis", loc_z=math.sin(t) * 0.012)
        set_pose_rot(a, "Spine", rx=0.02 + math.sin(t) * 0.015)
        set_pose_rot(a, "Head", rz=math.sin(t * 0.5) * 0.04)
        set_pose_rot(a, "Arm.L", rx=math.sin(t) * 0.04)
        set_pose_rot(a, "Arm.R", rx=-math.sin(t) * 0.04)

    def walk_fn(a, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        s = math.sin(t)
        set_pose_rot(a, "Pelvis", loc_z=abs(math.cos(t)) * 0.028)
        set_pose_rot(a, "Spine", rx=0.06, rz=s * 0.05)
        set_pose_rot(a, "Leg.L", rx=s * 0.55)
        set_pose_rot(a, "Leg.R", rx=-s * 0.55)
        set_pose_rot(a, "Arm.L", rx=-s * 0.45)
        set_pose_rot(a, "Arm.R", rx=s * 0.45)

    def run_fn(a, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        s = math.sin(t)
        set_pose_rot(a, "Pelvis", loc_z=abs(math.cos(t)) * 0.055)
        set_pose_rot(a, "Spine", rx=0.18, rz=s * 0.09)
        set_pose_rot(a, "Leg.L", rx=s * 0.90)
        set_pose_rot(a, "Leg.R", rx=-s * 0.90)
        set_pose_rot(a, "Arm.L", rx=-s * 0.80)
        set_pose_rot(a, "Arm.R", rx=s * 0.80)

    def jump_fn(a, f, n):
        set_pose_rot(a, "Pelvis", loc_z=0.04)
        set_pose_rot(a, "Spine", rx=0.10)
        set_pose_rot(a, "Leg.L", rx=0.38)
        set_pose_rot(a, "Leg.R", rx=-0.28)
        set_pose_rot(a, "Arm.L", rx=-0.65)
        set_pose_rot(a, "Arm.R", rx=-0.65)

    def sit_fn(a, f, n):
        set_pose_rot(a, "Pelvis", loc_z=-0.16)
        set_pose_rot(a, "Spine", rx=-0.06)
        set_pose_rot(a, "Leg.L", rx=-1.35)
        set_pose_rot(a, "Leg.R", rx=-1.35)
        set_pose_rot(a, "Arm.L", rx=-0.35)
        set_pose_rot(a, "Arm.R", rx=-0.35)

    def interact_fn(a, f, n):
        t = ((f - 1) / (n - 1)) * math.pi
        set_pose_rot(a, "Spine", rx=math.sin(t) * 0.14)
        set_pose_rot(a, "Arm.R", rx=-math.sin(t) * 1.15)

    def work_fn(a, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        set_pose_rot(a, "Spine", rx=0.16)
        set_pose_rot(a, "Head", rx=0.14)
        set_pose_rot(a, "Arm.L", rx=-0.75 + math.sin(t) * 0.18)
        set_pose_rot(a, "Arm.R", rx=-0.75 - math.sin(t) * 0.18)

    def talk_fn(a, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        set_pose_rot(a, "Head", rz=math.sin(t) * 0.10, rx=math.sin(t * 2) * 0.06)
        set_pose_rot(a, "Arm.R", rx=-0.55 + math.sin(t) * 0.25)
        set_pose_rot(a, "Arm.L", rx=-0.25 - math.sin(t) * 0.15)

    def look_fn(a, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        set_pose_rot(a, "Head", rz=math.sin(t) * 0.35)

    bake_clip(arm_obj, "Idle", idle_fn, 32)
    bake_clip(arm_obj, "Walk", walk_fn, 24)
    bake_clip(arm_obj, "Run", run_fn, 18)
    bake_clip(arm_obj, "Jump", jump_fn, 12)
    bake_clip(arm_obj, "Sit", sit_fn, 16)
    bake_clip(arm_obj, "Interact", interact_fn, 16)
    bake_clip(arm_obj, "Work", work_fn, 24)
    bake_clip(arm_obj, "Talk", talk_fn, 24)
    bake_clip(arm_obj, "LookAround", look_fn, 36)


def build_rigged_character(variant: str, out_glb: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)

    skin = make_mat("MAT_Skin", (0.86, 0.67, 0.54), roughness=0.68)
    hair = make_mat("MAT_Hair", (0.14, 0.11, 0.10) if variant != "female" else (0.24, 0.14, 0.10), roughness=0.78)
    jacket_rgb = (0.17, 0.37, 0.54) if variant == "male" else (0.76, 0.27, 0.22) if variant == "female" else (0.82, 0.82, 0.80)
    jacket = make_mat("MAT_Jacket", jacket_rgb, roughness=0.65)
    shirt = make_mat("MAT_Shirt", (0.95, 0.93, 0.88), roughness=0.75)
    pants = make_mat("MAT_Pants", (0.18, 0.20, 0.24), roughness=0.80)
    shoes = make_mat("MAT_Shoes", (0.92, 0.90, 0.85), roughness=0.65)
    pack = make_mat("MAT_Backpack", (0.82, 0.58, 0.16), roughness=0.55)
    eyes = make_mat("MAT_Eyes", (0.08, 0.08, 0.10), roughness=0.30)

    arm = create_armature("Char_Armature")

    tw = 0.28 if variant != "female" else 0.24
    add_weighted_box(arm, "Char_Hips", (tw * 0.92, 0.16, 0.11), (0, 0, 0.46), pants, "Pelvis", bevel=0.02)
    add_weighted_box(arm, "Char_Torso", (tw, 0.17, 0.29), (0, 0, 0.68), jacket, "Spine", bevel=0.025)
    add_weighted_box(arm, "Char_Collar", (tw * 0.55, 0.18, 0.07), (0, -0.01, 0.80), shirt, "Spine", bevel=0.01)

    if variant in ("male", "female"):
        add_weighted_box(arm, "Char_Backpack", (tw * 0.78, 0.10, 0.22), (0, 0.12, 0.68), pack, "Spine", bevel=0.02)

    add_weighted_box(arm, "Char_Head", (0.21, 0.21, 0.22), (0, 0, 0.97), skin, "Head", bevel=0.045)
    for sx in (-0.045, 0.045):
        add_weighted_box(arm, f"Char_Eye_{sx}", (0.025, 0.02, 0.03), (sx, -0.105, 0.98), eyes, "Head", bevel=0.005)

    if variant == "female":
        add_weighted_box(arm, "Char_HairTop", (0.23, 0.23, 0.10), (0, 0.01, 1.07), hair, "Head", bevel=0.035)
        add_weighted_box(arm, "Char_HairBack", (0.22, 0.08, 0.22), (0, 0.095, 0.94), hair, "Head", bevel=0.025)
        add_weighted_box(arm, "Char_Ponytail", (0.09, 0.10, 0.18), (0, 0.14, 0.93), hair, "Head", bevel=0.02)
    else:
        add_weighted_box(arm, "Char_HairTop", (0.22, 0.22, 0.09), (0, 0.01, 1.07), hair, "Head", bevel=0.03)
        add_weighted_box(arm, "Char_HairBack", (0.21, 0.06, 0.14), (0, 0.09, 1.00), hair, "Head", bevel=0.02)

    arm_x = tw / 2 + 0.045
    for side, tag in ((-1, "L"), (1, "R")):
        bone = f"Arm.{tag}"
        add_weighted_box(arm, f"Char_Sleeve{tag}", (0.075, 0.08, 0.22), (side * arm_x, 0, 0.69), jacket, bone, bevel=0.02)
        add_weighted_box(arm, f"Char_Hand{tag}", (0.06, 0.06, 0.07), (side * arm_x, 0, 0.56), skin, bone, bevel=0.015)

    for side, tag in ((-1, "L"), (1, "R")):
        bone = f"Leg.{tag}"
        add_weighted_box(arm, f"Char_Pants{tag}", (0.09, 0.10, 0.32), (side * 0.075, 0, 0.26), pants, bone, bevel=0.02)
        add_weighted_box(arm, f"Char_Shoe{tag}", (0.095, 0.14, 0.07), (side * 0.075, -0.02, 0.06), shoes, bone, bevel=0.015)

    create_all_clips(arm)

    os.makedirs(os.path.dirname(out_glb), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_animations=True,
        export_nla_strips=True,
        export_materials="EXPORT",
    )
    print(f"Exported rigged {variant} to {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    # Legacy placeholder rig: write outside public/ so it cannot overwrite the shipped models.
    c_base = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "out", "legacy", "characters"))
    n_base = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "out", "legacy", "npcs"))
    os.makedirs(c_base, exist_ok=True)
    os.makedirs(n_base, exist_ok=True)
    build_rigged_character("male", os.path.join(c_base, "male.glb"))
    build_rigged_character("female", os.path.join(c_base, "female.glb"))
    build_rigged_character("npc", os.path.join(n_base, "npc_base.glb"))
