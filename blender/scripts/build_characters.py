"""Model stylized articulated Male and Female characters in Blender and export to GLB."""
import os
import bpy
import bmesh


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


def add_part(parent, name: str, size: tuple, loc: tuple, mat, bevel=0.015, pivot_offset=(0, 0, 0)):
    sx, sy, sz = size
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if pivot_offset != (0, 0, 0):
        bmesh.ops.translate(bm, vec=pivot_offset, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    bpy.context.scene.collection.objects.link(obj)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    return obj


def add_empty(parent, name: str, loc: tuple):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.1
    obj.location = loc
    if parent is not None:
        obj.parent = parent
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_character(gender: str, out_glb: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)

    skin = make_mat("MAT_Skin", (0.86, 0.67, 0.54), roughness=0.68)
    hair = make_mat("MAT_Hair", (0.14, 0.11, 0.10) if gender == "male" else (0.24, 0.14, 0.10), roughness=0.78)
    jacket = make_mat("MAT_Jacket", (0.17, 0.37, 0.54) if gender == "male" else (0.76, 0.27, 0.22), roughness=0.65)
    shirt = make_mat("MAT_Shirt", (0.95, 0.93, 0.88), roughness=0.75)
    pants = make_mat("MAT_Pants", (0.18, 0.20, 0.24), roughness=0.80)
    shoes = make_mat("MAT_Shoes", (0.92, 0.90, 0.85), roughness=0.65)
    pack = make_mat("MAT_Backpack", (0.82, 0.58, 0.16), roughness=0.55)
    eyes = make_mat("MAT_Eyes", (0.08, 0.08, 0.10), roughness=0.30)

    root = add_empty(None, "Char_Root", (0, 0, 0))
    pelvis = add_empty(root, "Char_Pelvis", (0, 0, 0.42))

    # Torso (slightly slimmer waist for female, broader shoulders for male)
    tw = 0.28 if gender == "male" else 0.24
    add_part(pelvis, "Char_Hips", (tw * 0.92, 0.16, 0.10), (0, 0, 0.0), pants, bevel=0.02)
    torso = add_part(pelvis, "Char_Torso", (tw, 0.17, 0.28), (0, 0, 0.18), jacket, bevel=0.025)
    add_part(torso, "Char_ShirtCollar", (tw * 0.55, 0.18, 0.08), (0, -0.01, 0.11), shirt, bevel=0.01)
    add_part(torso, "Char_Backpack", (tw * 0.78, 0.10, 0.22), (0, 0.12, 0.01), pack, bevel=0.02)

    # Head & Hair
    head = add_part(torso, "Char_Head", (0.21, 0.21, 0.22), (0, 0, 0.26), skin, bevel=0.045)
    for sx in (-0.045, 0.045):
        add_part(head, f"Char_Eye_{sx}", (0.025, 0.02, 0.03), (sx, -0.105, 0.01), eyes, bevel=0.005)
    if gender == "male":
        add_part(head, "Char_HairTop", (0.22, 0.22, 0.09), (0, 0.01, 0.10), hair, bevel=0.03)
        add_part(head, "Char_HairBack", (0.21, 0.06, 0.14), (0, 0.09, 0.03), hair, bevel=0.02)
    else:
        add_part(head, "Char_HairTop", (0.23, 0.23, 0.10), (0, 0.01, 0.10), hair, bevel=0.035)
        add_part(head, "Char_HairBack", (0.22, 0.08, 0.22), (0, 0.095, -0.03), hair, bevel=0.025)
        add_part(head, "Char_Ponytail", (0.09, 0.10, 0.18), (0, 0.14, -0.04), hair, bevel=0.02)

    # Arms (pivoted at shoulder)
    arm_x = tw / 2 + 0.045
    for side, tag in ((-1, "L"), (1, "R")):
        arm = add_empty(torso, f"Char_Arm{tag}", (side * arm_x, 0, 0.11))
        add_part(arm, f"Char_Sleeve{tag}", (0.075, 0.08, 0.22), (0, 0, -0.11), jacket, bevel=0.02)
        add_part(arm, f"Char_Hand{tag}", (0.06, 0.06, 0.07), (0, 0, -0.24), skin, bevel=0.015)

    # Legs (pivoted at hip)
    for side, tag in ((-1, "L"), (1, "R")):
        leg = add_empty(pelvis, f"Char_Leg{tag}", (side * 0.075, 0, -0.02))
        add_part(leg, f"Char_Pants{tag}", (0.09, 0.10, 0.32), (0, 0, -0.16), pants, bevel=0.02)
        add_part(leg, f"Char_Shoe{tag}", (0.095, 0.14, 0.07), (0, -0.02, -0.35), shoes, bevel=0.015)

    os.makedirs(os.path.dirname(out_glb), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    print(f"Exported character {gender} to {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    base = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "models", "characters"))
    build_character("male", os.path.join(base, "male.glb"))
    build_character("female", os.path.join(base, "female.glb"))
