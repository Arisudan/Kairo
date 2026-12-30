import bpy
import math
import os

bpy.ops.wm.read_factory_settings(use_empty=True)

def make_mat(name, color, rough=0.6, metal=0.2):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return m

mat_livery = make_mat("KairoAirwaysWhite", (0.78, 0.80, 0.82), 0.45, 0.35)
mat_stripe = make_mat("KairoAirwaysBlue", (0.08, 0.22, 0.45), 0.4, 0.3)
mat_charred = make_mat("CharredMetal", (0.09, 0.08, 0.08), 0.85, 0.5)
mat_glass = make_mat("CockpitGlass", (0.04, 0.06, 0.09), 0.12, 0.1)
mat_seat = make_mat("CabinSeat", (0.16, 0.20, 0.28), 0.85, 0.0)

# 1. Main Fuselage (horizontal along X in Blender -> X in Three.js)
bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=1.95, depth=14.0, location=(0, 0, 1.8))
fus = bpy.context.active_object
fus.name = "FuselageMain"
fus.rotation_euler = (0, math.pi / 2, 0)
fus.data.materials.append(mat_livery)

# 2. Cockpit Nose Cone
bpy.ops.mesh.primitive_cone_add(vertices=18, radius1=1.95, radius2=0.35, depth=4.2, location=(9.1, 0, 1.8))
nose = bpy.context.active_object
nose.name = "CockpitNose"
nose.rotation_euler = (0, math.pi / 2, 0)
nose.data.materials.append(mat_livery)

# Cockpit windshield
bpy.ops.mesh.primitive_cube_add(size=1, location=(8.6, 0, 2.7))
win = bpy.context.active_object
win.scale = (1.1, 1.6, 0.65)
win.rotation_euler = (0, 0.35, 0)
win.data.materials.append(mat_glass)

# 3. Tail Stabilizer
bpy.ops.mesh.primitive_cube_add(size=1, location=(-6.2, 0, 4.4))
tail = bpy.context.active_object
tail.name = "TailFin"
tail.scale = (2.8, 0.18, 3.6)
tail.rotation_euler = (0, -0.35, 0)
tail.data.materials.append(mat_stripe)

# 4. Detached Wing + Engine Nacelle
bpy.ops.mesh.primitive_cube_add(size=1, location=(1.5, 6.8, 0.8))
wing = bpy.context.active_object
wing.name = "DetachedWing"
wing.scale = (3.2, 9.5, 0.28)
wing.rotation_euler = (0.18, 0.08, -0.32)
wing.data.materials.append(mat_livery)

bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.85, depth=2.6, location=(2.8, 5.2, 0.9))
eng = bpy.context.active_object
eng.name = "DamagedEngine"
eng.rotation_euler = (0, math.pi / 2, 0.2)
eng.data.materials.append(mat_charred)

# 5. Scattered Cabin Seats & Luggage
for i in range(6):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(-2.0 + i * 1.4, -3.5 - (i % 2) * 1.8, 0.55))
    st = bpy.context.active_object
    st.name = f"EjectedSeat_{i}"
    st.scale = (0.65, 0.65, 0.95)
    st.rotation_euler = (0.2 * (i % 3), 0.4 * i, 0.3)
    st.data.materials.append(mat_seat)

out_dir = "/home/htic/.gemini/antigravity/worktrees/portfolio-main/kallara_architecture_audit/public/models/kallara"
os.makedirs(out_dir, exist_ok=True)
out_path = os.path.join(out_dir, "kallara_aircraft_wreck.glb")
bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_apply=True)
print("EXPORTED:", out_path)
