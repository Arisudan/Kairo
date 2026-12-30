"""world.glb -> world.blend"""
import bpy, sys, time
J=sys.argv[-1]; t=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
import io_scene_gltf2.blender.imp.gltf2_blender_mesh as M
class Ordered(dict):
    def __init__(self, it=()): super().__init__((k, None) for k in it)
    def update(self, it): super().update((k, None) for k in it)
    def add(self, k): self[k] = None
M.set = Ordered   # Blender 4.2 pairs a list with an unordered set of custom attributes
bpy.ops.import_scene.gltf(filepath=J+'/world.glb')
bpy.ops.wm.save_as_mainfile(filepath=J+'/world.blend',compress=False); print('saved',round(time.time()-t))
