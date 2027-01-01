import bpy
import bmesh
import math
import os

bpy.ops.wm.read_factory_settings(use_empty=True)

def make_mat(name, color, rough=0.88, metal=0.0):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return m

mat_hull_ext = make_mat("ExteriorHullWood", (0.20, 0.12, 0.07), 0.88)
mat_hull_wet = make_mat("WaterloggedLowerHull", (0.08, 0.05, 0.03), 0.42)
mat_deck = make_mat("WeatheredDeckWood", (0.15, 0.10, 0.06), 0.92)
mat_splinter = make_mat("ExposedSplinterWood", (0.38, 0.27, 0.16), 0.85)
mat_iron = make_mat("CorrodedIron", (0.16, 0.13, 0.12), 0.72, 0.65)

def hull_profile(z_norm):
    """Returns (half_beam, sheer_y, keel_y) for z_norm in [-1 (stern), 1 (bow)]."""
    if z_norm > 0:
        beam = 2.8 * math.cos(z_norm * math.pi * 0.48) ** 0.75
    else:
        beam = 2.8 * (1.0 - 0.35 * (z_norm ** 2))
    sheer = 2.2 + 0.85 * (z_norm ** 2)
    keel = 0.0 + 0.45 * (max(0, z_norm) ** 2)
    return max(0.08, beam), sheer, keel

# 1. Curved Lofted Hull (with starboard breach)
mesh_hull = bpy.data.meshes.new("ShipHullMesh")
obj_hull = bpy.data.objects.new("ShipHull", mesh_hull)
bpy.context.collection.objects.link(obj_hull)
obj_hull.data.materials.append(mat_hull_ext)

bm = bmesh.new()
stations = 16
rings = []
for i in range(stations):
    zn = -1.0 + (2.0 * i) / (stations - 1)
    z = zn * 7.2
    beam, sheer, keel = hull_profile(zn)
    ring = []
    # 7 cross-section points from port gunwale -> keel -> starboard gunwale
    for j in range(7):
        u = -1.0 + (2.0 * j) / 6.0
        x = u * beam
        y = keel + (sheer - keel) * (abs(u) ** 1.45)
        ring.append(bm.verts.new((x, y, z)))
    rings.append((zn, ring))

for i in range(stations - 1):
    zn, r0 = rings[i]
    _, r1 = rings[i + 1]
    for j in range(6):
        # Create hull breach on starboard midship (j >= 4, zn in [-0.25, 0.35])
        if j >= 4 and -0.25 <= zn <= 0.35:
            continue
        bm.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(mesh_hull)
bm.free()

# 2. Internal Structural Ribs
for i in range(1, stations - 1):
    zn = -1.0 + (2.0 * i) / (stations - 1)
    z = zn * 7.2
    beam, sheer, keel = hull_profile(zn)
    for side in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(side * beam * 0.72, (sheer + keel) * 0.45, z))
        rib = bpy.context.active_object
        rib.name = f"HullRib_{i}_{side}"
        rib.scale = (0.14, (sheer - keel) * 0.85, 0.18)
        rib.rotation_euler = (0, 0, side * -0.42)
        rib.data.materials.append(mat_splinter)

# 3. Damaged Deck Planks
for i in range(11):
    zn = -0.85 + (1.7 * i) / 10.0
    z = zn * 7.2
    if -0.2 <= zn <= 0.25 and i % 2 == 0:
        continue  # Breached deck opening
    beam, sheer, _ = hull_profile(zn)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, sheer - 0.35, z))
    dk = bpy.context.active_object
    dk.name = f"DeckPlank_{i}"
    dk.scale = (beam * 1.75, 0.12, 0.95)
    dk.rotation_euler = (0.03 * (i % 3 - 1), 0.02 * (i % 2), 0)
    dk.data.materials.append(mat_deck)

# 4. Broken Main Mast, Crossbeam Spar & Bowsprit
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.22, depth=7.8, location=(0, 4.6, -0.4))
mast = bpy.context.active_object
mast.name = "BrokenMainMast"
mast.rotation_euler = (0.16, 0, 0.22)
mast.data.materials.append(mat_hull_wet)

bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.11, depth=4.8, location=(0.6, 6.0, -0.2))
spar = bpy.context.active_object
spar.name = "CrossbeamSpar"
spar.rotation_euler = (0.1, 0.25, math.pi / 2 + 0.22)
spar.data.materials.append(mat_splinter)

bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.13, depth=4.2, location=(0, 3.0, 7.8))
bow = bpy.context.active_object
bow.name = "Bowsprit"
bow.rotation_euler = (1.18, 0, 0)
bow.data.materials.append(mat_hull_ext)

# Iron anchor / fitting
bpy.ops.mesh.primitive_torus_add(major_radius=0.35, minor_radius=0.07, location=(1.4, 2.2, 5.2))
ring = bpy.context.active_object
ring.name = "IronRing"
ring.data.materials.append(mat_iron)

out_dir = "/home/htic/.gemini/antigravity/worktrees/portfolio-main/kallara_architecture_audit/public/models/kallara"
os.makedirs(out_dir, exist_ok=True)
out_path = os.path.join(out_dir, "kallara_shipwreck.glb")
bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_apply=True)
print("EXPORTED:", out_path)
