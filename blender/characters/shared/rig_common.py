"""Shared MPFB2 + Rigify + Facial Shape Keys + Animation + Wiggle Bones + Better Ragdoll pipeline."""
import math
import os
import bpy
import bmesh
from bl_ext.user_default import mpfb
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.rigservice import RigService
from bl_ext.user_default.mpfb.entities.objectproperties import HumanObjectProperties

# Textures ship with the MPFB2 extension, so look where it is installed; MPFB_TEX_DIR overrides.
MPFB_TEX_DIR = os.environ.get("MPFB_TEX_DIR") or os.path.join(os.path.dirname(mpfb.__file__), "data", "textures")

DEFAULT_PROFILES = {
    # The two playable Explorers; their clothes and hair are built by explorer_outfit.py.
    "male": {
        "gender": 1.0, "age": 0.47, "muscle": 0.46, "weight": 0.36, "proportions": 0.72,
        "face": {
            "chin/chin-width-incr": 0.35, "chin/chin-prominent-incr": 0.25, "chin/chin-height-incr": 0.15,
            "head/head-square": 0.20, "head/head-fat-decr": 0.35, "nose/nose-width1-decr": 0.25,
            "nose/nose-point-width-decr": 0.25, "eyes/?-eye-scale-incr": 0.25, "cheek/?-cheek-bones-incr": 0.30,
            "cheek/?-cheek-volume-decr": 0.25, "mouth/mouth-scale-horiz-incr": 0.10,
        },
        "race": {"asian": 0.25, "caucasian": 0.65, "african": 0.10},
        "scale_factor": 0.76,
        "skin_rgb": (0.36, 0.19, 0.11),
        "hair_rgb": (0.022, 0.014, 0.010),
        "clip_set": "full",
    },
    "female": {
        "gender": 0.0, "age": 0.43, "muscle": 0.38, "weight": 0.26, "proportions": 0.74,
        "face": {
            "head/head-oval": 0.50, "head/head-fat-decr": 0.20, "chin/chin-width-decr": 0.25,
            "nose/nose-width3-decr": 0.35, "nose/nose-width1-decr": 0.25, "nose/nose-scale-depth-decr": 0.15,
            "eyes/?-eye-scale-incr": 0.45, "cheek/?-cheek-bones-incr": 0.25,
            "mouth/mouth-lowerlip-volume-incr": 0.35, "mouth/mouth-upperlip-volume-incr": 0.25,
            "mouth/mouth-angles-up": 0.30,
        },
        "race": {"asian": 0.25, "caucasian": 0.65, "african": 0.10},
        "scale_factor": 0.73,
        "skin_rgb": (0.42, 0.23, 0.14),
        "hair_rgb": (0.026, 0.015, 0.010),
        "clip_set": "full",
    },
    "npc_male_eng": {
        "gender": 0.90, "age": 0.48, "muscle": 0.58, "weight": 0.50, "proportions": 0.52,
        "scale_factor": 0.75,
        "skin_rgb": (0.70, 0.50, 0.38),
        "jacket_rgb": (0.18, 0.37, 0.54),
        "pants_rgb": (0.17, 0.19, 0.23),
        "shoes_rgb": (0.22, 0.20, 0.19),
        "hair_rgb": (0.11, 0.09, 0.08),
        "hair_style": "short_parted",
        "has_backpack": False,
        "has_glasses": True,
        "clip_set": "npc",
    },
    "npc_female_res": {
        "gender": 0.10, "age": 0.42, "muscle": 0.32, "weight": 0.40, "proportions": 0.50,
        "scale_factor": 0.72,
        "skin_rgb": (0.74, 0.54, 0.42),
        "jacket_rgb": (0.88, 0.88, 0.86),
        "pants_rgb": (0.20, 0.23, 0.29),
        "shoes_rgb": (0.86, 0.84, 0.80),
        "hair_rgb": (0.15, 0.10, 0.08),
        "hair_style": "bob",
        "has_backpack": False,
        "has_glasses": True,
        "clip_set": "npc",
    },
    "npc_male_senior": {
        "gender": 0.88, "age": 0.82, "muscle": 0.42, "weight": 0.58, "proportions": 0.50,
        "scale_factor": 0.74,
        "skin_rgb": (0.64, 0.45, 0.35),
        "jacket_rgb": (0.29, 0.48, 0.24),
        "pants_rgb": (0.28, 0.23, 0.17),
        "shoes_rgb": (0.26, 0.21, 0.18),
        "hair_rgb": (0.62, 0.61, 0.59),
        "hair_style": "senior_swept",
        "has_backpack": False,
        "has_glasses": False,
        "clip_set": "npc",
    },
    "npc_female_casual": {
        "gender": 0.12, "age": 0.36, "muscle": 0.36, "weight": 0.44, "proportions": 0.48,
        "scale_factor": 0.72,
        "skin_rgb": (0.86, 0.68, 0.56),
        "jacket_rgb": (0.84, 0.55, 0.20),
        "pants_rgb": (0.23, 0.29, 0.37),
        "shoes_rgb": (0.92, 0.90, 0.86),
        "hair_rgb": (0.34, 0.20, 0.11),
        "hair_style": "ponytail",
        "has_backpack": True,
        "has_glasses": False,
        "clip_set": "npc",
    },
}


def reset_scene_keeping_addons():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)


def make_mat(name: str, rgb: tuple, roughness=0.72, metallic=0.0, sss=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if sss > 0 and "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = sss
    return mat


def make_skin_mat(name: str, rgb: tuple):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = make_mat(name, rgb, roughness=0.56, metallic=0.0, sss=0.14)
    # Subtle natural skin roughness variation from MPFB2 sss.png if available
    sss_tex_path = os.path.join(MPFB_TEX_DIR, "sss.png")
    if os.path.exists(sss_tex_path):
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(sss_tex_path, check_existing=True)
        ramp = nt.nodes.new("ShaderNodeMapRange")
        ramp.inputs["To Min"].default_value = 0.46
        ramp.inputs["To Max"].default_value = 0.66
        nt.links.new(tex.outputs["Color"], ramp.inputs["Value"])
        nt.links.new(ramp.outputs["Result"], bsdf.inputs["Roughness"])
    else:
        print(f"Warning: {sss_tex_path} not found; skin uses a flat roughness. Set MPFB_TEX_DIR to the folder with sss.png.")
    return mat


def create_mpfb2_human(profile_key: str):
    prof = DEFAULT_PROFILES[profile_key]
    basemesh = HumanService.create_human(
        mask_helpers=True,
        detailed_helpers=True,
        extra_vertex_groups=True,
        feet_on_ground=True,
        scale=0.1,
        macro_detail_dict=None,
    )
    HumanObjectProperties.set_value("gender", prof["gender"], entity_reference=basemesh)
    HumanObjectProperties.set_value("age", prof["age"], entity_reference=basemesh)
    HumanObjectProperties.set_value("muscle", prof["muscle"], entity_reference=basemesh)
    HumanObjectProperties.set_value("weight", prof["weight"], entity_reference=basemesh)
    HumanObjectProperties.set_value("proportions", prof["proportions"], entity_reference=basemesh)
    if profile_key in ("male", "female"):
        # Without this the macro values above never reach the mesh. It must run before the rig is fitted.
        from bl_ext.user_default.mpfb.services.targetservice import TargetService
        for race, share in prof["race"].items():
            HumanObjectProperties.set_value(race, share, entity_reference=basemesh)
        TargetService.reapply_macro_details(basemesh)
        targets = os.path.join(os.path.dirname(mpfb.__file__), "data", "targets")
        for target, amount in prof["face"].items():
            folder, name = target.split("/")
            # "?-" stands for both sides of a paired feature.
            for side in (("l-", "r-") if name.startswith("?-") else ("",)):
                path = os.path.join(targets, folder, side + name.replace("?-", "") + ".target.gz")
                TargetService.load_target(basemesh, path, weight=amount, name=side + target)
    basemesh.name = f"{profile_key}_Body"

    # Add Rigify metarig & generate full Rigify control + DEF skeleton BEFORE shape-key removal / decimation
    meta_rig = HumanService.add_builtin_rig(basemesh, "rigify.human", import_weights=True)
    rig = RigService.generate_rigify_rig(meta_rig, name=f"{profile_key}_Rig", meta_rig_action="delete")

    # Bake MPFB2 target shape keys, strip hidden helper skirt/tights geometry, and decimate moderately
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = basemesh
    basemesh.select_set(True)
    if basemesh.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)

    for m in list(basemesh.modifiers):
        if m.type == "MASK":
            bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
            bpy.ops.object.modifier_apply(modifier=m.name)

    # Merge MPFB2 DEF-*-helper* weights into parent DEF-* bones (helper constraints do not bake cleanly to glTF)
    helper_targets = {
        "DEF-elbow-helper.L": "DEF-upper_arm.L.001",
        "DEF-elbow-helper.R": "DEF-upper_arm.R.001",
        "DEF-knee-helper.L": "DEF-thigh.L.001",
        "DEF-knee-helper.R": "DEF-thigh.R.001",
        "DEF-pelvis-helper.L": "DEF-thigh.L",
        "DEF-pelvis-helper.front.L": "DEF-thigh.L",
        "DEF-pelvis-helper.R": "DEF-thigh.R",
        "DEF-pelvis-helper.front.R": "DEF-thigh.R",
        "DEF-shoulder-helper.L": "DEF-shoulder.L",
        "DEF-shoulder-helper.R": "DEF-shoulder.R",
    }
    for h_name, t_name in helper_targets.items():
        h_vg = basemesh.vertex_groups.get(h_name)
        t_vg = basemesh.vertex_groups.get(t_name)
        if h_vg and t_vg:
            for v in basemesh.data.vertices:
                w = 0.0
                for g in v.groups:
                    if g.group == h_vg.index:
                        w = g.weight
                        break
                if w > 0.0:
                    t_vg.add([v.index], w, "ADD")
        if h_vg:
            basemesh.vertex_groups.remove(h_vg)

    # Strip non-DEF helper/selection vertex groups before limiting to 4 DEF influences per vertex
    for vg in list(basemesh.vertex_groups):
        if not vg.name.startswith("DEF-"):
            basemesh.vertex_groups.remove(vg)

    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    bpy.ops.object.shade_smooth()

    # Assign natural PBR skin material
    if profile_key in ("male", "female"):
        # Flat and matte: the roughness map reads as wet plastic on darker skin.
        skin_mat = make_mat(f"MAT_{profile_key}_Skin", prof["skin_rgb"], roughness=0.74)
    else:
        skin_mat = make_skin_mat(f"MAT_{profile_key}_Skin", prof["skin_rgb"])
    basemesh.data.materials.clear()
    basemesh.data.materials.append(skin_mat)

    sf = prof["scale_factor"]
    rig.scale = (sf, sf, sf)
    bpy.context.view_layer.update()

    # Add DEF-HairTail bone parented to DEF-spine.006 for secondary ponytail/hair motion
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    eb = rig.data.edit_bones
    head_def = eb.get("DEF-spine.006")
    if head_def and "DEF-HairTail" not in eb:
        hb = eb.new("DEF-HairTail")
        hb.head = head_def.tail.copy()
        hb.head.y += 0.09
        hb.head.z += 0.04
        hb.tail = hb.head.copy()
        hb.tail.y += 0.14
        hb.tail.z -= 0.14
        hb.parent = head_def
        hb.use_deform = True
    bpy.ops.object.mode_set(mode="OBJECT")

    return basemesh, rig


def add_facial_shape_keys(basemesh):
    """Author runtime facial morph targets (Shape Keys) on the body mesh for Three.js FacialAnimationManager."""
    bpy.context.view_layer.objects.active = basemesh
    if not basemesh.data.shape_keys:
        basemesh.shape_key_add(name="Basis", from_mix=False)

    vg_idx = {vg.name: vg.index for vg in basemesh.vertex_groups}

    def vert_weights(names):
        indices = {vg_idx[n] for n in names if n in vg_idx}
        out = {}
        if not indices:
            return out
        for v in basemesh.data.vertices:
            w = sum(g.weight for g in v.groups if g.group in indices)
            if w > 0.15:
                out[v.index] = min(1.0, w)
        return out

    def add_key(name, deltas_by_vg):
        sk = basemesh.shape_key_add(name=name, from_mix=False)
        sk.value = 0.0  # Blender 5 creates keys at 1.0, which exports every expression switched on
        for vg_names, (dx, dy, dz) in deltas_by_vg:
            weights = vert_weights(vg_names)
            for vi, w in weights.items():
                sk.data[vi].co.x += dx * w
                sk.data[vi].co.y += dy * w
                sk.data[vi].co.z += dz * w

    add_key("Blink_L", [(("DEF-lid.T.L",), (0.0, 0.0, -0.011))])
    add_key("Blink_R", [(("DEF-lid.T.R",), (0.0, 0.0, -0.011))])
    add_key("Smile", [
        (("DEF-lip.T.L.001", "DEF-lip.B.L.001", "DEF-cheek.B.L.001"), (0.004, 0.005, 0.007)),
        (("DEF-lip.T.R.001", "DEF-lip.B.R.001", "DEF-cheek.B.R.001"), (-0.004, 0.005, 0.007)),
    ])
    add_key("Frown", [
        (("DEF-brow.T.L", "DEF-brow.T.L.001"), (0.0, -0.002, -0.007)),
        (("DEF-brow.T.R", "DEF-brow.T.R.001"), (0.0, -0.002, -0.007)),
        (("DEF-lip.B.L.001", "DEF-lip.B.R.001"), (0.0, 0.002, -0.005)),
    ])
    add_key("Surprised", [
        (("DEF-brow.T.L", "DEF-brow.T.L.001", "DEF-brow.T.R", "DEF-brow.T.R.001"), (0.0, 0.0, 0.010)),
        (("DEF-jaw", "DEF-chin"), (0.0, 0.003, -0.016)),
    ])
    add_key("MouthOpen", [(("DEF-jaw", "DEF-lip.B", "DEF-lip.B.L.001", "DEF-lip.B.R.001"), (0.0, 0.003, -0.018))])
    add_key("LookLeft", [(("DEF-eye.L", "DEF-eye.R"), (0.006, 0.0, 0.0))])
    add_key("LookRight", [(("DEF-eye.L", "DEF-eye.R"), (-0.006, 0.0, 0.0))])
    add_key("LookUp", [(("DEF-eye.L", "DEF-eye.R", "DEF-lid.T.L", "DEF-lid.T.R"), (0.0, 0.0, 0.006))])
    add_key("LookDown", [(("DEF-eye.L", "DEF-eye.R", "DEF-lid.B.L", "DEF-lid.B.R"), (0.0, 0.0, -0.006))])


def add_eyes_and_brows(rig, profile_key: str):
    """Add crisp stylized-realistic eyeballs, irises, and eyebrows seated at DEF-eye bone sockets."""
    mat_sclera = make_mat("MAT_EyeSclera", (0.95, 0.94, 0.92), roughness=0.18)
    mat_iris = make_mat(f"MAT_{profile_key}_Iris", (0.14, 0.11, 0.09), roughness=0.12)
    if profile_key in ("male", "female"):
        bsdf = mat_iris.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (0.022, 0.010, 0.004, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.4
    mat_brow = make_mat(f"MAT_{profile_key}_Hair", DEFAULT_PROFILES[profile_key]["hair_rgb"], roughness=0.72)

    # Read actual DEF-eye.{side} bone head positions so sockets align per-archetype (male faces -Y in MPFB2)
    for side, fallback_x in (("L", 0.029), ("R", -0.029)):
        eye_bone = rig.data.bones.get(f"DEF-eye.{side}")
        if eye_bone is not None:
            ex, ey, ez = eye_bone.head_local.x, eye_bone.head_local.y, eye_bone.head_local.z
        else:
            ex, ey, ez = fallback_x, -0.118, 1.553

        # Eyeball seated inside the orbital socket
        mesh = bpy.data.meshes.new(f"{profile_key}_Eye_{side}")
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=0.013)
        bmesh.ops.translate(bm, vec=(ex, ey - 0.002, ez), verts=bm.verts)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(mesh.name, mesh)
        obj.data.materials.append(mat_sclera)
        bpy.context.scene.collection.objects.link(obj)
        vg = obj.vertex_groups.new(name=f"DEF-eye.{side}" if f"DEF-eye.{side}" in rig.pose.bones else "DEF-spine.006")
        vg.add([v.index for v in mesh.vertices], 1.0, "REPLACE")
        am = obj.modifiers.new("Armature", "ARMATURE")
        am.object = rig
        obj.parent = rig

        # Iris/pupil disc flush with front of eyeball
        pmesh = bpy.data.meshes.new(f"{profile_key}_Pupil_{side}")
        pbm = bmesh.new()
        bmesh.ops.create_uvsphere(pbm, u_segments=12, v_segments=8, radius=0.0068)
        bmesh.ops.scale(pbm, vec=(1.0, 0.42, 1.0), verts=pbm.verts)
        bmesh.ops.translate(pbm, vec=(ex, ey - 0.0135, ez), verts=pbm.verts)
        pbm.to_mesh(pmesh)
        pbm.free()
        pobj = bpy.data.objects.new(pmesh.name, pmesh)
        pobj.data.materials.append(mat_iris)
        bpy.context.scene.collection.objects.link(pobj)
        pvg = pobj.vertex_groups.new(name=f"DEF-eye.{side}" if f"DEF-eye.{side}" in rig.pose.bones else "DEF-spine.006")
        pvg.add([v.index for v in pmesh.vertices], 1.0, "REPLACE")
        pam = pobj.modifiers.new("Armature", "ARMATURE")
        pam.object = rig
        pobj.parent = rig

        # Eyebrow seated on the brow ridge above the socket and weighted to DEF-brow.T.{side}
        bmesh_b = bmesh.new()
        bmesh.ops.create_cube(bmesh_b, size=1.0)
        bmesh.ops.scale(bmesh_b, vec=(0.030, 0.007, 0.005), verts=bmesh_b.verts)
        bmesh.ops.bevel(bmesh_b, geom=list(bmesh_b.edges), offset=0.0012, segments=2, affect='EDGES')
        bmesh.ops.translate(bmesh_b, vec=(ex * 1.05, ey - 0.017, ez + 0.023), verts=bmesh_b.verts)
        bm_obj_mesh = bpy.data.meshes.new(f"{profile_key}_Brow_{side}")
        bmesh_b.to_mesh(bm_obj_mesh)
        bmesh_b.free()
        bobj = bpy.data.objects.new(bm_obj_mesh.name, bm_obj_mesh)
        bobj.data.materials.append(mat_brow)
        bpy.context.scene.collection.objects.link(bobj)
        brow_bone = f"DEF-brow.T.{side}" if f"DEF-brow.T.{side}" in rig.pose.bones else "DEF-spine.006"
        bvg = bobj.vertex_groups.new(name=brow_bone)
        bvg.add([v.index for v in bm_obj_mesh.vertices], 1.0, "REPLACE")
        bam = bobj.modifiers.new("Armature", "ARMATURE")
        bam.object = rig
        bobj.parent = rig


def apply_clothing_materials_to_body(basemesh, mat_jacket, mat_pants, mat_shoes):
    """Assign Jacket, Pants, and Shoes materials cleanly using coordinates + bone weights (no groin/knee holes)."""
    basemesh.data.materials.append(mat_jacket)  # index 1
    basemesh.data.materials.append(mat_pants)   # index 2
    basemesh.data.materials.append(mat_shoes)   # index 3

    vg_names = {vg.index: vg.name.lower() for vg in basemesh.vertex_groups}

    def vert_region(v):
        z = v.co.z
        hand_w = 0.0
        foot_w = 0.0
        leg_w = 0.0
        arm_w = 0.0
        for g in v.groups:
            n = vg_names.get(g.group, "")
            w = g.weight
            if any(k in n for k in ("hand", "palm", "thumb", "f_")):
                hand_w += w
            elif "foot" in n or "toe" in n:
                foot_w += w
            elif any(k in n for k in ("pelvis", "thigh", "shin")):
                leg_w += w
            elif any(k in n for k in ("upper_arm", "forearm", "shoulder")):
                arm_w += w

        if hand_w > 0.20:
            return "skin"
        if foot_w > 0.20 or z < 0.09:
            return "shoe"
        if z < 0.90 or leg_w > 0.20:
            return "pant"
        if z < 1.38 or arm_w > 0.20:
            return "jacket"
        return "skin"

    v_reg = [vert_region(v) for v in basemesh.data.vertices]
    mat_map = {"skin": 0, "jacket": 1, "pant": 2, "shoe": 3}

    for poly in basemesh.data.polygons:
        counts = {"skin": 0, "jacket": 0, "pant": 0, "shoe": 0}
        for vi in poly.vertices:
            counts[v_reg[vi]] += 1
        winner = max(counts, key=counts.get)
        poly.material_index = mat_map[winner]

    # Remove bare foot/toe faces below z < 0.068 so sculpted sneakers enclose cleanly with zero toe poke-through
    bm = bmesh.new()
    bm.from_mesh(basemesh.data)
    bm.faces.ensure_lookup_table()
    toe_faces = [f for f in bm.faces if f.calc_center_median().z < 0.068]
    if toe_faces:
        bmesh.ops.delete(bm, geom=toe_faces, context="FACES")
    bm.to_mesh(basemesh.data)
    bm.free()
    basemesh.data.update()


def add_sculpted_part(rig, name: str, kind: str, scale_vec: tuple, loc: tuple, mat, bone_name: str):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    if kind == "sphere":
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.5)
    elif kind == "ring":
        bmesh.ops.create_cone(
            bm,
            cap_ends=False,
            cap_tris=False,
            segments=20,
            radius1=0.5,
            radius2=0.47,
            depth=1.0,
        )
    else:
        bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=scale_vec, verts=bm.verts)
    bmesh.ops.translate(bm, vec=loc, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)

    if kind == "box":
        m = obj.modifiers.new("Bevel", "BEVEL")
        m.width = 0.015
        m.segments = 2
        m.limit_method = "ANGLE"
    elif kind == "ring":
        s = obj.modifiers.new("Solidify", "SOLIDIFY")
        s.thickness = 0.012
        s.offset = 0.0

    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth()

    vg = obj.vertex_groups.new(name=bone_name if bone_name in rig.pose.bones else "DEF-spine.003")
    vg.add([v.index for v in mesh.vertices], 1.0, "REPLACE")
    am = obj.modifiers.new("Armature", "ARMATURE")
    am.object = rig
    obj.parent = rig
    return obj


def add_sneaker(rig, name: str, foot_bounds: tuple, mat_upper, mat_sole, bone_name: str):
    """Build a rounded closed sneaker/shoe mesh strictly enclosing the foot bounds."""
    min_x, max_x, min_y, max_y = foot_bounds
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5
    sx = max(0.095, (max_x - min_x) + 0.024)
    sy = max(0.245, (max_y - min_y) + 0.028)

    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.5)
    for v in bm.verts:
        # Flatten bottom and taper toe slightly
        if v.co.z < 0:
            v.co.z *= 0.35
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= 0.088
        v.co.x += cx
        v.co.y += cy
        v.co.z += 0.042
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat_upper)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth()
    vg = obj.vertex_groups.new(name=bone_name if bone_name in rig.pose.bones else "DEF-spine")
    vg.add([v.index for v in mesh.vertices], 1.0, "REPLACE")
    am = obj.modifiers.new("Armature", "ARMATURE")
    am.object = rig
    obj.parent = rig

    # Rubber sole
    smesh = bpy.data.meshes.new(f"{name}_Sole")
    sbm = bmesh.new()
    bmesh.ops.create_icosphere(sbm, subdivisions=2, radius=0.5)
    for v in sbm.verts:
        v.co.x *= sx + 0.008
        v.co.y *= sy + 0.008
        v.co.z *= 0.024
        v.co.x += cx
        v.co.y += cy
        v.co.z += 0.012
    sbm.to_mesh(smesh)
    sbm.free()
    sobj = bpy.data.objects.new(smesh.name, smesh)
    sobj.data.materials.append(mat_sole)
    bpy.context.scene.collection.objects.link(sobj)
    bpy.context.view_layer.objects.active = sobj
    bpy.ops.object.shade_smooth()
    svg = sobj.vertex_groups.new(name=bone_name if bone_name in rig.pose.bones else "DEF-spine")
    svg.add([v.index for v in smesh.vertices], 1.0, "REPLACE")
    sam = sobj.modifiers.new("Armature", "ARMATURE")
    sam.object = rig
    sobj.parent = rig


def dress_character(basemesh, rig, profile_key: str):
    if profile_key in ("male", "female"):
        import explorer_outfit
        explorer_outfit.dress_explorer(basemesh, rig, profile_key, DEFAULT_PROFILES[profile_key])
        return
    prof = DEFAULT_PROFILES[profile_key]
    mat_jacket = make_mat(f"MAT_{profile_key}_Jacket", prof["jacket_rgb"], roughness=0.68)
    mat_pants = make_mat(f"MAT_{profile_key}_Pants", prof["pants_rgb"], roughness=0.78)
    mat_shoes = make_mat(f"MAT_{profile_key}_Shoes", prof["shoes_rgb"], roughness=0.52)
    mat_sole = make_mat(f"MAT_{profile_key}_ShoeSole", (0.14, 0.14, 0.16), roughness=0.82)
    mat_belt = make_mat(f"MAT_{profile_key}_Belt", (0.16, 0.13, 0.11), roughness=0.55)
    mat_hair = make_mat(f"MAT_{profile_key}_Hair", prof["hair_rgb"], roughness=0.72)
    mat_pack = make_mat(f"MAT_{profile_key}_Backpack", (0.82, 0.58, 0.16), roughness=0.55)
    mat_frame = make_mat(f"MAT_{profile_key}_Glasses", (0.14, 0.14, 0.16), roughness=0.25, metallic=0.7)

    # Measure raw foot bounds BEFORE tucking toes so sneakers enclose 100% of the foot
    foot_bounds = {}
    for side in ("L", "R"):
        f_verts = [v.co for v in basemesh.data.vertices if v.co.z < 0.085 and (v.co.x > 0.0 if side == "L" else v.co.x < 0.0)]
        if f_verts:
            foot_bounds[side] = (
                min(c.x for c in f_verts), max(c.x for c in f_verts),
                min(c.y for c in f_verts), max(c.y for c in f_verts),
            )
        else:
            fx = 0.095 if side == "L" else -0.095
            foot_bounds[side] = (fx - 0.045, fx + 0.045, -0.18, 0.04)

    # Clean watertight multi-material clothing on basemesh
    apply_clothing_materials_to_body(basemesh, mat_jacket, mat_pants, mat_shoes)

    # Closed rounded sneakers enclosing left and right feet (zero bare toes)
    for side in ("L", "R"):
        add_sneaker(rig, f"{profile_key}_Shoe_{side}", foot_bounds[side], mat_shoes, mat_sole, f"DEF-foot.{side}")

    # Smooth sculpted hair styles (subdivisions=3)
    hs = prof["hair_style"]
    add_sculpted_part(rig, f"{profile_key}_HairCrown", "sphere", (0.195, 0.220, 0.145), (0, 0.012, 1.645), mat_hair, "DEF-spine.006")
    add_sculpted_part(rig, f"{profile_key}_HairBack", "sphere", (0.180, 0.150, 0.145), (0, 0.055, 1.575), mat_hair, "DEF-spine.006")
    if hs == "short_parted":
        add_sculpted_part(rig, f"{profile_key}_HairFringe", "sphere", (0.170, 0.095, 0.065), (0, -0.048, 1.635), mat_hair, "DEF-spine.006")
    elif hs == "bob":
        add_sculpted_part(rig, f"{profile_key}_HairSideL", "sphere", (0.065, 0.135, 0.195), (0.082, 0.018, 1.525), mat_hair, "DEF-spine.006")
        add_sculpted_part(rig, f"{profile_key}_HairSideR", "sphere", (0.065, 0.135, 0.195), (-0.082, 0.018, 1.525), mat_hair, "DEF-spine.006")
    elif hs == "ponytail":
        add_sculpted_part(rig, f"{profile_key}_Ponytail", "sphere", (0.075, 0.095, 0.240), (0, 0.125, 1.515), mat_hair, "DEF-HairTail")

    if prof["has_glasses"]:
        add_sculpted_part(rig, f"{profile_key}_GlassesL", "box", (0.044, 0.010, 0.024), (0.030, -0.125, 1.553), mat_frame, "DEF-spine.006")
        add_sculpted_part(rig, f"{profile_key}_GlassesR", "box", (0.044, 0.010, 0.024), (-0.030, -0.125, 1.553), mat_frame, "DEF-spine.006")
        add_sculpted_part(rig, f"{profile_key}_GlassesBridge", "box", (0.022, 0.008, 0.006), (0.0, -0.125, 1.556), mat_frame, "DEF-spine.006")

    if prof["has_backpack"]:
        add_sculpted_part(rig, f"{profile_key}_Backpack", "box", (0.22, 0.10, 0.25), (0, 0.145, 1.22), mat_pack, "DEF-spine.003")
        add_sculpted_part(rig, f"{profile_key}_BackpackFlap", "box", (0.225, 0.105, 0.055), (0, 0.145, 1.335), mat_belt, "DEF-spine.003")


def _pb(rig, name: str):
    return rig.pose.bones.get(name)


def _set_rot(rig, name: str, rx=0.0, ry=0.0, rz=0.0, loc=(0.0, 0.0, 0.0)):
    pb = _pb(rig, name)
    if not pb:
        return
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = (rx, ry, rz)
    if loc != (0.0, 0.0, 0.0):
        pb.location = loc


def _reset_controls(rig):
    for pb in rig.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
    for ctrl in ("upper_arm_parent.L", "upper_arm_parent.R", "thigh_parent.L", "thigh_parent.R"):
        pb = _pb(rig, ctrl)
        if pb and "IK_FK" in pb:
            pb["IK_FK"] = 1.0


def _key_controls(rig, frame: int):
    ctrls = (
        "torso", "hips", "chest", "spine_fk.001", "spine_fk.002", "spine_fk.003",
        "neck", "head",
        "upper_arm_fk.L", "forearm_fk.L", "hand_fk.L",
        "upper_arm_fk.R", "forearm_fk.R", "hand_fk.R",
        "thigh_fk.L", "shin_fk.L", "foot_fk.L",
        "thigh_fk.R", "shin_fk.R", "foot_fk.R",
        "DEF-HairTail",
    )
    for name in ctrls:
        pb = _pb(rig, name)
        if not pb:
            continue
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        if name in ("torso", "hips"):
            pb.keyframe_insert(data_path="location", frame=frame)


def _fcurves(act):
    """F-curves of an action, for both legacy (4.2) and layered (5.x) actions."""
    if hasattr(act, "fcurves"):
        return list(act.fcurves)
    return [fc for layer in act.layers for strip in layer.strips
            for bag in strip.channelbags for fc in bag.fcurves]


def bake_action_nla(rig, name: str, fn, frames: int):
    act = bpy.data.actions.new(name=name)
    if not rig.animation_data:
        rig.animation_data_create()
    rig.animation_data.action = act

    for f in range(1, frames + 1):
        _reset_controls(rig)
        fn(rig, f, frames)
        _key_controls(rig, f)

    # Bake Rigify control motion visually onto DEF-* bones so export_def_bones=True preserves all clips
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")
    for pb in rig.pose.bones:
        # Blender 5 moved pose-bone selection from Bone to PoseBone.
        if hasattr(pb, "select"):
            pb.select = pb.name.startswith("DEF-")
        else:
            pb.bone.select = pb.name.startswith("DEF-")
    bpy.ops.nla.bake(
        frame_start=1,
        frame_end=frames,
        only_selected=True,
        visual_keying=True,
        clear_constraints=False,
        clear_parents=False,
        use_current_action=True,
        bake_types={"POSE"},
    )
    bpy.ops.object.mode_set(mode="OBJECT")

    for fc in _fcurves(act):
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"

    track = rig.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, act)
    strip.action_frame_start = 1
    strip.action_frame_end = frames
    rig.animation_data.action = None
    return act


def author_animation_library(rig, clip_set="full"):
    def idle(r, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        _set_rot(r, "torso", loc=(0, 0, math.sin(t) * 0.008))
        _set_rot(r, "chest", rx=0.02 + math.sin(t) * 0.015)
        _set_rot(r, "head", rz=math.sin(t * 0.5) * 0.03)
        _set_rot(r, "upper_arm_fk.L", rx=0.06, rz=-0.36)
        _set_rot(r, "forearm_fk.L", rx=-0.10)
        _set_rot(r, "upper_arm_fk.R", rx=0.06, rz=0.36)
        _set_rot(r, "forearm_fk.R", rx=-0.10)

    def breathe(r, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        _set_rot(r, "chest", rx=0.03 + math.sin(t) * 0.035)
        _set_rot(r, "upper_arm_fk.L", rz=-0.36 - math.sin(t) * 0.03)
        _set_rot(r, "upper_arm_fk.R", rz=0.36 + math.sin(t) * 0.03)

    def make_stride(leg_amp, knee_amp, arm_amp, lean, bob):
        def _fn(r, f, n):
            t = ((f - 1) / (n - 1)) * math.tau
            s = math.sin(t)
            c = math.cos(t)
            _set_rot(r, "torso", rx=lean, ry=s * 0.04, loc=(0, 0, abs(c) * bob))
            _set_rot(r, "hips", rz=s * 0.07)
            _set_rot(r, "chest", rx=lean * 0.8, rz=-s * 0.07)
            _set_rot(r, "thigh_fk.L", rx=-s * leg_amp)
            _set_rot(r, "shin_fk.L", rx=max(0.0, c) * knee_amp)
            _set_rot(r, "thigh_fk.R", rx=s * leg_amp)
            _set_rot(r, "shin_fk.R", rx=max(0.0, -c) * knee_amp)
            _set_rot(r, "upper_arm_fk.L", rx=s * arm_amp, rz=-0.46)
            _set_rot(r, "forearm_fk.L", rx=-0.35 + max(0.0, s) * 0.2)
            _set_rot(r, "upper_arm_fk.R", rx=-s * arm_amp, rz=0.46)
            _set_rot(r, "forearm_fk.R", rx=-0.35 + max(0.0, -s) * 0.2)
            _set_rot(r, "DEF-HairTail", rx=0.14 + abs(s) * 0.16)
        return _fn

    def walk_back(r, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        s = math.sin(t)
        _set_rot(r, "torso", rx=-0.06, loc=(0, 0, abs(math.cos(t)) * 0.018))
        _set_rot(r, "thigh_fk.L", rx=s * 0.36)
        _set_rot(r, "thigh_fk.R", rx=-s * 0.36)
        _set_rot(r, "upper_arm_fk.L", rx=-s * 0.25, rz=-0.50)
        _set_rot(r, "upper_arm_fk.R", rx=s * 0.25, rz=0.50)

    def side_step(sign: float):
        def _fn(r, f, n):
            s = math.sin(((f - 1) / (n - 1)) * math.pi)
            _set_rot(r, "torso", ry=sign * 0.06 * s, loc=(0, 0, 0.02 * s))
            _set_rot(r, "thigh_fk.L", rz=sign * 0.28 * s)
            _set_rot(r, "thigh_fk.R", rz=-sign * 0.20 * s)
            _set_rot(r, "upper_arm_fk.L", rz=-0.52)
            _set_rot(r, "upper_arm_fk.R", rz=0.52)
        return _fn

    def start_move(r, f, n):
        p = (f - 1) / (n - 1)
        _set_rot(r, "torso", rx=0.10 * p, loc=(0, 0, -0.02 * math.sin(p * math.pi)))
        _set_rot(r, "thigh_fk.L", rx=-0.35 * p)
        _set_rot(r, "upper_arm_fk.L", rz=-0.50)
        _set_rot(r, "upper_arm_fk.R", rx=-0.30 * p, rz=0.50)

    def stop_move(r, f, n):
        p = 1.0 - (f - 1) / (n - 1)
        _set_rot(r, "torso", rx=0.10 * p)
        _set_rot(r, "thigh_fk.R", rx=-0.25 * p)
        _set_rot(r, "upper_arm_fk.L", rz=-0.50)
        _set_rot(r, "upper_arm_fk.R", rz=0.50)

    def jump(r, f, n):
        _set_rot(r, "torso", rx=0.08, loc=(0, 0, 0.04))
        _set_rot(r, "thigh_fk.L", rx=-0.55)
        _set_rot(r, "shin_fk.L", rx=0.75)
        _set_rot(r, "thigh_fk.R", rx=0.20)
        _set_rot(r, "upper_arm_fk.L", rx=-0.75, rz=-0.25)
        _set_rot(r, "upper_arm_fk.R", rx=-0.75, rz=0.25)
        _set_rot(r, "DEF-HairTail", rx=-0.28)

    def fall(r, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        _set_rot(r, "torso", rx=-0.06)
        _set_rot(r, "thigh_fk.L", rx=-0.30 + math.sin(t) * 0.08)
        _set_rot(r, "thigh_fk.R", rx=-0.20 - math.sin(t) * 0.08)
        _set_rot(r, "upper_arm_fk.L", rx=-1.0, rz=-0.15)
        _set_rot(r, "upper_arm_fk.R", rx=-1.0, rz=0.15)

    def land(r, f, n):
        s = math.sin(((f - 1) / (n - 1)) * math.pi)
        _set_rot(r, "torso", rx=0.18 * s, loc=(0, 0, -0.09 * s))
        _set_rot(r, "thigh_fk.L", rx=-0.45 * s)
        _set_rot(r, "shin_fk.L", rx=0.80 * s)
        _set_rot(r, "thigh_fk.R", rx=-0.45 * s)
        _set_rot(r, "shin_fk.R", rx=0.80 * s)
        _set_rot(r, "upper_arm_fk.L", rz=-0.48)
        _set_rot(r, "upper_arm_fk.R", rz=0.48)

    def turn_dir(sign: float):
        def _fn(r, f, n):
            s = math.sin(((f - 1) / (n - 1)) * math.pi)
            _set_rot(r, "torso", rz=sign * 0.16 * s)
            _set_rot(r, "head", rz=sign * 0.25 * s)
            _set_rot(r, "thigh_fk.L", rx=-0.25 * s)
            _set_rot(r, "upper_arm_fk.L", rz=-0.50)
            _set_rot(r, "upper_arm_fk.R", rz=0.50)
        return _fn

    def interact(r, f, n):
        s = math.sin(((f - 1) / (n - 1)) * math.pi)
        _set_rot(r, "chest", rx=0.14 * s, rz=-0.12 * s)
        _set_rot(r, "upper_arm_fk.L", rz=-0.50)
        _set_rot(r, "upper_arm_fk.R", rx=-1.05 * s, rz=0.35)
        _set_rot(r, "forearm_fk.R", rx=-0.35 * s)

    def collect(r, f, n):
        s = math.sin(((f - 1) / (n - 1)) * math.pi)
        _set_rot(r, "torso", rx=0.35 * s, loc=(0, 0, -0.14 * s))
        _set_rot(r, "upper_arm_fk.L", rz=-0.45)
        _set_rot(r, "upper_arm_fk.R", rx=-1.15 * s, rz=0.35)

    def sit(r, f, n):
        _set_rot(r, "torso", rx=-0.05, loc=(0, 0, -0.20))
        _set_rot(r, "thigh_fk.L", rx=-1.35)
        _set_rot(r, "shin_fk.L", rx=1.30)
        _set_rot(r, "thigh_fk.R", rx=-1.35)
        _set_rot(r, "shin_fk.R", rx=1.30)
        _set_rot(r, "upper_arm_fk.L", rx=-0.35, rz=-0.42)
        _set_rot(r, "upper_arm_fk.R", rx=-0.35, rz=0.42)

    def stand(r, f, n):
        p = 1.0 - (f - 1) / (n - 1)
        _set_rot(r, "torso", loc=(0, 0, -0.20 * p))
        _set_rot(r, "thigh_fk.L", rx=-1.35 * p)
        _set_rot(r, "shin_fk.L", rx=1.30 * p)
        _set_rot(r, "thigh_fk.R", rx=-1.35 * p)
        _set_rot(r, "shin_fk.R", rx=1.30 * p)
        _set_rot(r, "upper_arm_fk.L", rz=-0.50)
        _set_rot(r, "upper_arm_fk.R", rz=0.50)

    def board(r, f, n):
        p = (f - 1) / (n - 1)
        _set_rot(r, "torso", rx=0.12 * math.sin(p * math.pi), loc=(0, 0, 0.08 * p))
        _set_rot(r, "thigh_fk.L", rx=-0.7 * math.sin(p * math.pi))
        _set_rot(r, "upper_arm_fk.L", rz=-0.48)
        _set_rot(r, "upper_arm_fk.R", rz=0.48)

    def exit_veh(r, f, n):
        p = 1.0 - (f - 1) / (n - 1)
        _set_rot(r, "torso", loc=(0, 0, 0.08 * p))
        _set_rot(r, "thigh_fk.R", rx=-0.6 * math.sin(p * math.pi))
        _set_rot(r, "upper_arm_fk.L", rz=-0.48)
        _set_rot(r, "upper_arm_fk.R", rz=0.48)

    def look_around(r, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        _set_rot(r, "head", rz=math.sin(t) * 0.36)
        _set_rot(r, "chest", rz=math.sin(t) * 0.10)
        _set_rot(r, "upper_arm_fk.L", rz=-0.52)
        _set_rot(r, "upper_arm_fk.R", rz=0.52)

    def wave(r, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        _set_rot(r, "head", rz=0.06)
        _set_rot(r, "upper_arm_fk.L", rz=-0.52)
        _set_rot(r, "upper_arm_fk.R", rx=-1.55, rz=0.15 + math.sin(t * 2.0) * 0.25)
        _set_rot(r, "forearm_fk.R", rx=-0.75 + math.sin(t * 2.0) * 0.22)

    def point(r, f, n):
        s = math.sin(((f - 1) / (n - 1)) * math.pi)
        _set_rot(r, "chest", rz=-0.12 * s)
        _set_rot(r, "upper_arm_fk.L", rz=-0.52)
        _set_rot(r, "upper_arm_fk.R", rx=-1.35 * s, rz=0.35)

    def talk(r, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        _set_rot(r, "head", rx=0.04 * math.sin(t), rz=0.08 * math.cos(t * 0.5))
        _set_rot(r, "chest", rx=0.04, rz=0.05 * math.sin(t))
        _set_rot(r, "upper_arm_fk.L", rx=-0.45 + 0.18 * math.sin(t), rz=-0.42)
        _set_rot(r, "forearm_fk.L", rx=-0.65)
        _set_rot(r, "upper_arm_fk.R", rx=-0.52 + 0.22 * math.cos(t), rz=0.42)
        _set_rot(r, "forearm_fk.R", rx=-0.72)

    def listen(r, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        _set_rot(r, "head", rx=0.09 * max(0.0, math.sin(t)), rz=0.05)
        _set_rot(r, "upper_arm_fk.L", rx=-0.20, rz=-0.48)
        _set_rot(r, "upper_arm_fk.R", rx=-0.20, rz=0.48)

    def greet(r, f, n):
        s = math.sin(((f - 1) / (n - 1)) * math.pi)
        _set_rot(r, "chest", rx=0.14 * s)
        _set_rot(r, "head", rx=0.10 * s)
        _set_rot(r, "upper_arm_fk.L", rz=-0.50)
        _set_rot(r, "upper_arm_fk.R", rx=-0.85 * s, rz=0.40)

    def bend(r, f, n):
        s = math.sin(((f - 1) / (n - 1)) * math.pi)
        _set_rot(r, "torso", rx=0.45 * s, loc=(0, 0, -0.06 * s))
        _set_rot(r, "upper_arm_fk.L", rx=-0.35 * s, rz=-0.45)
        _set_rot(r, "upper_arm_fk.R", rx=-0.35 * s, rz=0.45)

    def use_workstation(r, f, n):
        t = ((f - 1) / (n - 1)) * math.tau
        _set_rot(r, "chest", rx=0.12)
        _set_rot(r, "head", rx=0.14)
        _set_rot(r, "upper_arm_fk.L", rx=-0.75 + 0.08 * math.sin(t * 2), rz=-0.42)
        _set_rot(r, "forearm_fk.L", rx=-0.85)
        _set_rot(r, "upper_arm_fk.R", rx=-0.75 + 0.08 * math.cos(t * 2), rz=0.42)
        _set_rot(r, "forearm_fk.R", rx=-0.85)

    def stumble(r, f, n):
        s = math.sin(((f - 1) / (n - 1)) * math.pi)
        _set_rot(r, "torso", rx=0.35 * s, ry=0.18 * s, loc=(0, 0, -0.08 * s))
        _set_rot(r, "upper_arm_fk.L", rx=-0.9 * s, rz=-0.2)
        _set_rot(r, "upper_arm_fk.R", rx=-0.7 * s, rz=0.2)
        _set_rot(r, "thigh_fk.L", rx=-0.5 * s)

    def slip(r, f, n):
        p = (f - 1) / (n - 1)
        _set_rot(r, "torso", rx=-0.55 * p, loc=(0, 0, -0.15 * p))
        _set_rot(r, "thigh_fk.L", rx=-0.8 * p)
        _set_rot(r, "upper_arm_fk.L", rx=-1.1 * p, rz=-0.1)
        _set_rot(r, "upper_arm_fk.R", rx=-1.1 * p, rz=0.1)

    def fall_dir(rx_t, ry_t):
        def _fn(r, f, n):
            p = (f - 1) / (n - 1)
            _set_rot(r, "torso", rx=rx_t * p, ry=ry_t * p, loc=(0, 0, -0.45 * p))
            _set_rot(r, "upper_arm_fk.L", rx=-0.8 * p, rz=-0.2)
            _set_rot(r, "upper_arm_fk.R", rx=-0.8 * p, rz=0.2)
        return _fn

    def kneel(r, f, n):
        p = (f - 1) / (n - 1)
        _set_rot(r, "torso", rx=0.18 * p, loc=(0, 0, -0.32 * p))
        _set_rot(r, "thigh_fk.L", rx=-1.1 * p)
        _set_rot(r, "shin_fk.L", rx=1.4 * p)
        _set_rot(r, "upper_arm_fk.L", rz=-0.48)
        _set_rot(r, "upper_arm_fk.R", rz=0.48)

    def get_up(r, f, n):
        p = 1.0 - (f - 1) / (n - 1)
        _set_rot(r, "torso", rx=0.65 * p, loc=(0, 0, -0.38 * p))
        _set_rot(r, "thigh_fk.L", rx=-0.9 * p)
        _set_rot(r, "shin_fk.L", rx=1.1 * p)
        _set_rot(r, "upper_arm_fk.L", rx=-0.7 * p, rz=-0.35)
        _set_rot(r, "upper_arm_fk.R", rx=-0.7 * p, rz=0.35)

    full_clips = [
        ("Player_Idle", idle, 28),
        ("Player_Breathe", breathe, 32),
        ("Player_Walk", make_stride(0.48, 0.55, 0.42, 0.04, 0.024), 24),
        ("Player_FastWalk", make_stride(0.62, 0.72, 0.56, 0.08, 0.032), 20),
        ("Player_Run", make_stride(0.85, 1.05, 0.82, 0.16, 0.050), 18),
        ("Player_Sprint", make_stride(1.02, 1.22, 0.96, 0.24, 0.062), 16),
        ("Player_Start", start_move, 12),
        ("Player_Stop", stop_move, 12),
        ("Player_TurnLeft", turn_dir(1.0), 14),
        ("Player_TurnRight", turn_dir(-1.0), 14),
        ("Player_WalkBack", walk_back, 22),
        ("Player_SideStepL", side_step(1.0), 14),
        ("Player_SideStepR", side_step(-1.0), 14),
        ("Player_Jump", jump, 12),
        ("Player_Fall", fall, 14),
        ("Player_Land", land, 12),
        ("Player_Sit", sit, 14),
        ("Player_Stand", stand, 14),
        ("Player_Bend", bend, 16),
        ("Player_LookAround", look_around, 30),
        ("Player_Wave", wave, 22),
        ("Player_Point", point, 16),
        ("Player_Talk", talk, 24),
        ("Player_Listen", listen, 24),
        ("Player_Greet", greet, 18),
        ("Player_Stumble", stumble, 16),
        ("Player_Slip", slip, 16),
        ("Player_FallForward", fall_dir(1.35, 0.0), 18),
        ("Player_FallBackward", fall_dir(-1.35, 0.0), 18),
        ("Player_FallSideways", fall_dir(0.25, 1.30), 18),
        ("Player_Kneel", kneel, 16),
        ("Player_GetUp", get_up, 22),
        ("Player_Interact", interact, 16),
        ("Player_Collect", collect, 18),
        ("Player_Board", board, 16),
        ("Player_Exit", exit_veh, 16),
        ("Player_UseWorkstation", use_workstation, 24),
    ]

    npc_clips = [
        ("Player_Idle", idle, 28),
        ("Player_Breathe", breathe, 30),
        ("Player_Walk", make_stride(0.48, 0.55, 0.42, 0.04, 0.024), 24),
        ("Player_FastWalk", make_stride(0.62, 0.72, 0.56, 0.08, 0.032), 20),
        ("Player_Sit", sit, 14),
        ("Player_Stand", stand, 14),
        ("Player_Talk", talk, 24),
        ("Player_Listen", listen, 24),
        ("Player_Wave", wave, 22),
        ("Player_UseWorkstation", use_workstation, 24),
        ("Player_LookAround", look_around, 28),
        ("Player_Stumble", stumble, 16),
        ("Player_GetUp", get_up, 22),
    ]

    for cname, fn, frames in (full_clips if clip_set == "full" else npc_clips):
        bake_action_nla(rig, cname, fn, frames)


def apply_wiggle_and_ragdoll(rig, profile_key: str, root_dir: str):
    pb = _pb(rig, "DEF-HairTail")
    if pb and hasattr(pb, "wiggle"):
        try:
            bpy.context.scene.wiggle.enable = True
            pb.wiggle.tail = True
            pb.wiggle.stiff = 280.0
            pb.wiggle.damp = 18.0
        except Exception as exc:
            print("Wiggle config note:", exc)

    if DEFAULT_PROFILES[profile_key]["clip_set"] == "full":
        def impact_fall(r, f, n):
            p = (f - 1) / (n - 1)
            _set_rot(r, "torso", rx=1.15 * p, rz=0.25 * p, loc=(0, 0, -0.35 * p))
            _set_rot(r, "head", rx=0.35 * p)
            _set_rot(r, "upper_arm_fk.L", rx=-0.9 * p, rz=-0.15)
            _set_rot(r, "upper_arm_fk.R", rx=-0.6 * p, rz=0.15)
            _set_rot(r, "thigh_fk.L", rx=-0.35 * p)
            _set_rot(r, "thigh_fk.R", rx=0.20 * p)

        bake_action_nla(rig, "Player_ImpactFall", impact_fall, 24)

        rag_dir = os.path.join(root_dir, "blender", "physics", "ragdoll_tests")
        os.makedirs(rag_dir, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(rag_dir, f"{profile_key}_ragdoll_test.blend"))


def build_and_save_character(profile_key: str, root_dir: str):
    reset_scene_keeping_addons()
    basemesh, rig = create_mpfb2_human(profile_key)
    add_facial_shape_keys(basemesh)
    add_eyes_and_brows(rig, profile_key)
    dress_character(basemesh, rig, profile_key)
    author_animation_library(rig, clip_set=DEFAULT_PROFILES[profile_key]["clip_set"])
    apply_wiggle_and_ragdoll(rig, profile_key, root_dir)

    if profile_key in ("male", "female"):
        src_dir = os.path.join(root_dir, "blender", "characters", profile_key)
        blend_name = f"{profile_key}_source.blend"
    else:
        src_dir = os.path.join(root_dir, "blender", "characters", "npcs")
        blend_name = f"{profile_key}.blend"
    os.makedirs(src_dir, exist_ok=True)
    blend_path = os.path.join(src_dir, blend_name)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"Saved {blend_path} with {len(rig.animation_data.nla_tracks)} NLA clips")
