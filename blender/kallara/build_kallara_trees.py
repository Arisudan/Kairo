import bpy
import math
import random
import os

random.seed(42)

def make_mat(name, color, rough=0.88, metal=0.0):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return m

# ==========================================
# 1. Broadleaf Branching Tree (No cones/blobs)
# ==========================================
bpy.ops.wm.read_factory_settings(use_empty=True)
mat_bark = make_mat("TropicalBark", (0.19, 0.13, 0.08), 0.92)
mat_leaf = make_mat("TropicalLeaf", (0.07, 0.21, 0.06), 0.72)

# Irregular curved trunk + root buttresses
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.34, depth=5.5, location=(0, 2.75, 0))
trunk = bpy.context.active_object
trunk.data.materials.append(mat_bark)

# 6 angled primary & secondary branches
for i in range(6):
    a = (i / 6) * math.pi * 2 + random.uniform(-0.2, 0.2)
    h = 3.4 + (i % 3) * 0.75
    bpy.ops.mesh.primitive_cylinder_add(vertices=7, radius=0.10, depth=2.6, location=(math.cos(a)*0.9, h + 0.7, math.sin(a)*0.9))
    br = bpy.context.active_object
    br.rotation_euler = (math.sin(a)*0.85, 0, -math.cos(a)*0.85)
    br.data.materials.append(mat_bark)

    # Leaf-card clusters at branch tips (thin crossed planes, not spheres/cones)
    for j in range(5):
        lx = math.cos(a) * (1.6 + j * 0.25) + random.uniform(-0.5, 0.5)
        ly = h + 1.3 + random.uniform(-0.4, 0.6)
        lz = math.sin(a) * (1.6 + j * 0.25) + random.uniform(-0.5, 0.5)
        bpy.ops.mesh.primitive_plane_add(size=1.45, location=(lx, ly, lz))
        lf = bpy.context.active_object
        lf.rotation_euler = (random.uniform(0.3, 1.2), random.uniform(0, 6.28), random.uniform(-0.5, 0.5))
        lf.data.materials.append(mat_leaf)

out_dir = "/home/htic/.gemini/antigravity/worktrees/portfolio-main/kallara_architecture_audit/public/models/kallara"
os.makedirs(out_dir, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.join(out_dir, "kallara_broadleaf_tree.glb"), export_format="GLB", export_apply=True)

# ==========================================
# 2. Survival Axe
# ==========================================
bpy.ops.wm.read_factory_settings(use_empty=True)
mat_handle = make_mat("AxeHandleWood", (0.28, 0.16, 0.08), 0.78)
mat_steel = make_mat("AxeSteel", (0.48, 0.50, 0.52), 0.35, 0.85)

bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.022, depth=0.58, location=(0, 0, 0))
hdl = bpy.context.active_object
hdl.scale = (0.85, 1.15, 1.0)
hdl.data.materials.append(mat_handle)

bpy.ops.mesh.primitive_cube_add(size=1, location=(0.06, 0.22, 0))
head = bpy.context.active_object
head.scale = (0.17, 0.09, 0.032)
head.data.materials.append(mat_steel)

bpy.ops.export_scene.gltf(filepath=os.path.join(out_dir, "kallara_survival_axe.glb"), export_format="GLB", export_apply=True)
print("EXPORTED TREE & AXE")
