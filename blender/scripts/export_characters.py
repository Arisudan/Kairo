"""Export editable Male, Female, and NPC archetype .blend sources to runtime GLBs (DEF bones + Shape Keys)."""
import os
import sys
import bpy


def export_character_glb(in_blend: str, out_glb: str):
    bpy.ops.wm.open_mainfile(filepath=in_blend)
    os.makedirs(os.path.dirname(out_glb), exist_ok=True)

    for col in bpy.data.collections:
        if col.name.startswith("WGTS_"):
            col.hide_viewport = True
            col.hide_render = True

    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.view_layer.objects:
        if obj.type in {"MESH", "ARMATURE"} and not obj.name.startswith("WGT-"):
            obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_def_bones=True,
        export_morph=True,
        export_animations=True,
        export_nla_strips=True,
        export_materials="EXPORT",
    )
    print(f"Exported {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    missing = []
    for g in ("male", "female"):
        src = os.path.join(ROOT, "blender", "characters", g, f"{g}_source.blend")
        if os.path.exists(src):
            export_character_glb(src, os.path.join(ROOT, "public", "models", "characters", f"{g}.glb"))
        else:
            missing.append(src)

    for npc in ("npc_male_eng", "npc_female_res", "npc_male_senior", "npc_female_casual"):
        src = os.path.join(ROOT, "blender", "characters", "npcs", f"{npc}.blend")
        if os.path.exists(src):
            export_character_glb(src, os.path.join(ROOT, "public", "models", "npcs", f"{npc}.glb"))
        else:
            missing.append(src)

    if missing:
        # Sources are generated locally and are not in the repository; say so instead of exiting quietly.
        print("Missing .blend sources, nothing exported for:\n  " + "\n  ".join(missing))
        sys.exit(1)
