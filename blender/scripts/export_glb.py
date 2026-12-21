"""Export a Blender .blend scene to an optimized .glb for Three.js GLTFLoader."""
import os
import sys
import bpy


def main():
    argv = sys.argv
    args = argv[argv.index("--") + 1 :] if "--" in argv else []
    if len(args) < 2:
        print("Usage: blender -b <input.blend> -P export_glb.py -- <output.glb>")
        sys.exit(1)

    in_blend = os.path.abspath(args[0]) if len(args) > 2 else None
    out_glb = os.path.abspath(args[-1])
    if in_blend:
        bpy.ops.wm.open_mainfile(filepath=in_blend)

    os.makedirs(os.path.dirname(out_glb), exist_ok=True)

    # Remove cameras and lights from GLB export (Three.js owns camera & lighting)
    for obj in list(bpy.data.objects):
        if obj.type in {"CAMERA", "LIGHT"}:
            bpy.data.objects.remove(obj, do_unlink=True)

    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_extras=True,
        export_cameras=False,
        export_lights=False,
        export_draco_mesh_compression_enable=False,
    )
    print(f"Exported GLB to {out_glb} ({os.path.getsize(out_glb)} bytes)")


if __name__ == "__main__":
    main()
