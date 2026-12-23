"""Export editable Male, Female, and NPC archetype .blend sources to runtime GLBs (DEF bones + Shape Keys)."""
import os
import shutil
import sys
import tempfile
import traceback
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


def main():
    ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    jobs = []
    for g in ("male", "female"):
        src = os.path.join(ROOT, "blender", "characters", g, f"{g}_source.blend")
        jobs.append((src, os.path.join(ROOT, "public", "models", "characters", f"{g}.glb")))

    for npc in ("npc_male_eng", "npc_female_res", "npc_male_senior", "npc_female_casual"):
        src = os.path.join(ROOT, "blender", "characters", "npcs", f"{npc}.blend")
        jobs.append((src, os.path.join(ROOT, "public", "models", "npcs", f"{npc}.glb")))

    missing = [src for src, _ in jobs if not os.path.isfile(src)]
    if missing:
        # Sources are generated locally and are not in the repository; say so instead of exiting quietly.
        print("Missing .blend sources, nothing exported. Not found:\n  " + "\n  ".join(missing))
        sys.exit(1)

    # Export everything to a staging folder first, so a failure leaves the published models alone.
    staging_parent = os.path.join(ROOT, "blender", "out")
    os.makedirs(staging_parent, exist_ok=True)
    staging = tempfile.mkdtemp(dir=staging_parent)
    keep_staging = False
    try:
        staged = []
        for src, out in jobs:
            tmp = os.path.join(staging, os.path.basename(out))
            export_character_glb(src, tmp)
            staged.append((tmp, out))
        keep_staging = not publish(staged, os.path.join(staging, "backup"))
    finally:
        if not keep_staging:
            shutil.rmtree(staging)
    if keep_staging:
        sys.exit(1)


def publish(staged, backup_dir):
    """Move every staged file into place, or leave all the old ones. False if one could not be restored."""
    os.makedirs(backup_dir)
    backups = {}
    for _, out in staged:
        if os.path.exists(out):
            backups[out] = shutil.copy2(out, os.path.join(backup_dir, os.path.basename(out)))

    try:
        for tmp, out in staged:
            os.makedirs(os.path.dirname(out), exist_ok=True)
            os.replace(tmp, out)
            print(f"Published {out}")
    except BaseException:
        traceback.print_exc()
        restored = True
        for tmp, out in staged:
            if os.path.exists(tmp):
                continue  # never moved, so the old file is still there
            try:
                if out in backups:
                    os.replace(backups[out], out)
                else:
                    os.remove(out)
            except OSError as error:
                restored = False
                print(f"Could not restore {out} ({error}); previous file: {backups.get(out, 'none')}")
        if restored:
            print("Publishing failed; the previous models are unchanged.")
            raise
        return False
    return True


if __name__ == "__main__":
    # Blender exits 0 after a script traceback, so report failures ourselves.
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
