"""Build reusable urban, vehicle, vegetation, and robotics assets into blender/asset_library.blend."""
import math
import os
import bpy
import bmesh


def load_materials():
    mat_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "materials.blend"))
    with bpy.data.libraries.load(mat_path, link=False) as (data_from, data_to):
        data_to.materials = data_from.materials


def get_mat(name: str):
    return bpy.data.materials[name]


def ensure_collection(name: str, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def add_box(col, name, size, loc, mat_name, bevel=0.0, rot=(0.0, 0.0, 0.0)):
    sx, sy, sz = size
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        n = face.normal
        for loop in face.loops:
            v = loop.vert.co
            if abs(n.z) > 0.5:
                loop[uv_layer].uv = (v.x / max(sx, 0.01) + 0.5, v.y / max(sy, 0.01) + 0.5)
            elif abs(n.y) > 0.5:
                loop[uv_layer].uv = (v.x / max(sx, 0.01) + 0.5, v.z / max(sz, 0.01) + 0.5)
            else:
                loop[uv_layer].uv = (v.y / max(sy, 0.01) + 0.5, v.z / max(sz, 0.01) + 0.5)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(get_mat(mat_name))
    col.objects.link(obj)

    if bevel > 0.0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    return obj


def add_cyl(col, name, radius1, radius2, depth, segs, loc, mat_name, rot=(0.0, 0.0, 0.0)):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
    )
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(get_mat(mat_name))
    col.objects.link(obj)
    return obj


def add_sphere(col, name, radius, loc, mat_name, scale=(1.0, 1.0, 1.0)):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=radius)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(get_mat(mat_name))
    col.objects.link(obj)
    return obj


def add_torus(col, name, major_r, minor_r, loc, mat_name):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=20,
        minor_segments=8,
        major_radius=major_r,
        minor_radius=minor_r,
        location=loc,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(get_mat(mat_name))
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def build_streetlight(col):
    sub = ensure_collection("ASSET_Streetlight", col)
    add_cyl(sub, "SL_Base", 0.065, 0.045, 0.18, 10, (0, 0, 0.09), "MAT_DarkMetal")
    add_cyl(sub, "SL_Pole", 0.032, 0.022, 1.35, 10, (0, 0, 0.80), "MAT_DarkMetal")
    add_box(sub, "SL_Arm", (0.28, 0.04, 0.03), (0.12, 0, 1.46), "MAT_DarkMetal", bevel=0.005)
    add_box(sub, "SL_Hood", (0.14, 0.10, 0.045), (0.22, 0, 1.44), "MAT_DarkMetal", bevel=0.008)
    add_box(sub, "SL_Lamp", (0.10, 0.07, 0.025), (0.22, 0, 1.41), "MAT_WarmGlass")


def build_bench(col):
    sub = ensure_collection("ASSET_Bench", col)
    for sx in (-0.28, 0.28):
        add_box(sub, f"Bench_Leg_{sx}", (0.04, 0.24, 0.22), (sx, 0, 0.11), "MAT_DarkMetal", bevel=0.005)
        add_box(sub, f"Bench_BackLeg_{sx}", (0.04, 0.04, 0.28), (sx, -0.10, 0.28), "MAT_DarkMetal", bevel=0.005)
    for sy in (-0.06, 0.01, 0.08):
        add_box(sub, f"Bench_Seat_{sy}", (0.68, 0.055, 0.03), (0, sy, 0.23), "MAT_Timber", bevel=0.004)
    for sz in (0.31, 0.38):
        add_box(sub, f"Bench_Back_{sz}", (0.68, 0.035, 0.055), (0, -0.09, sz), "MAT_Timber", bevel=0.004)


def build_tree(col, name: str, variant: str):
    sub = ensure_collection(name, col)
    leaf_mat = {
        "oak": "MAT_LeafOak",
        "pine": "MAT_LeafPine",
        "autumn": "MAT_LeafAutumn",
        "blossom": "MAT_LeafBlossom",
    }[variant]

    if variant == "pine":
        # Stylized sculptural bonsai/pine pads on curved trunk (inspired by reference)
        add_cyl(sub, f"{name}_Trunk", 0.085, 0.045, 0.95, 10, (0, 0, 0.47), "MAT_Trunk")
        pads = [
            (-0.18, 0.06, 0.76, 0.34, 0.42),
            (0.20, -0.08, 0.96, 0.30, 0.40),
            (0.0, 0.04, 1.18, 0.26, 0.38),
        ]
        for idx, (x, y, z, r, flat) in enumerate(pads):
            add_sphere(sub, f"{name}_Pad_{idx}", r, (x, y, z), leaf_mat, scale=(1.15, 1.0, flat))
    else:
        add_cyl(sub, f"{name}_Trunk", 0.085, 0.05, 0.70, 10, (0, 0, 0.35), "MAT_Trunk")
        blobs = [
            (0.0, 0.0, 0.92, 0.40, 0.64),
            (-0.24, 0.14, 0.82, 0.28, 0.66),
            (0.26, -0.10, 0.85, 0.29, 0.64),
            (0.05, 0.16, 1.06, 0.26, 0.68),
            (-0.12, -0.18, 1.00, 0.25, 0.65),
        ]
        for idx, (x, y, z, r, flat) in enumerate(blobs):
            add_sphere(sub, f"{name}_Canopy_{idx}", r, (x, y, z), leaf_mat, scale=(1.08, 1.0, flat))


def build_vehicle(col, name: str, is_van: bool, paint_mat: str):
    sub = ensure_collection(name, col)
    length = 1.18 if is_van else 1.0
    width = 0.52
    add_box(sub, f"{name}_Body", (length, width, 0.22), (0, 0, 0.19), paint_mat, bevel=0.025)
    cab_len = 0.88 if is_van else 0.54
    cab_x = -0.05 if is_van else -0.04
    add_box(sub, f"{name}_Cabin", (cab_len, width - 0.06, 0.20), (cab_x, 0, 0.39), paint_mat, bevel=0.02)
    add_box(sub, f"{name}_Glass", (cab_len + 0.02, width - 0.04, 0.12), (cab_x, 0, 0.39), "MAT_Glass", bevel=0.008)
    for y in (-0.16, 0.16):
        add_box(sub, f"{name}_Headlight_{y}", (0.03, 0.09, 0.055), (length / 2 + 0.005, y, 0.20), "MAT_WarmGlass")
        add_box(sub, f"{name}_Taillight_{y}", (0.03, 0.09, 0.055), (-length / 2 - 0.005, y, 0.20), "MAT_AccentRed")
    for x in (-length * 0.31, length * 0.31):
        for y in (-width / 2 - 0.01, width / 2 + 0.01):
            add_cyl(sub, f"{name}_Wheel_{x}_{y}", 0.095, 0.095, 0.06, 14, (x, y, 0.095), "MAT_DarkMetal", rot=(math.pi / 2, 0, 0))


def build_quadrotor(col):
    sub = ensure_collection("ASSET_Quadrotor", col)
    add_box(sub, "UAV_Frame", (0.32, 0.22, 0.08), (0, 0, 0.08), "MAT_DarkMetal", bevel=0.01)
    add_box(sub, "UAV_Stack", (0.18, 0.15, 0.055), (0, 0, 0.145), "MAT_AccentGold", bevel=0.008)
    add_cyl(sub, "UAV_LiDAR", 0.055, 0.055, 0.05, 14, (0, 0, 0.195), "MAT_BrushedSteel")
    add_box(sub, "UAV_DepthCam", (0.05, 0.14, 0.045), (0.17, 0, 0.08), "MAT_BrushedSteel", bevel=0.005)
    for y in (-0.13, 0.13):
        add_box(sub, f"UAV_Skid_{y}", (0.34, 0.025, 0.02), (0, y, 0.01), "MAT_DarkMetal")
        for x in (-0.09, 0.09):
            add_box(sub, f"UAV_Strut_{x}_{y}", (0.02, 0.02, 0.08), (x, y * 0.85, 0.045), "MAT_DarkMetal")
    for ax, ay in [(0.24, 0.24), (0.24, -0.24), (-0.24, 0.24), (-0.24, -0.24)]:
        ang = math.atan2(ay, ax)
        add_box(sub, f"UAV_Arm_{ax}_{ay}", (0.34, 0.035, 0.03), (ax * 0.5, ay * 0.5, 0.085), "MAT_DarkMetal", rot=(0, 0, ang))
        add_cyl(sub, f"UAV_Motor_{ax}_{ay}", 0.042, 0.042, 0.06, 12, (ax, ay, 0.11), "MAT_BrushedSteel")
        add_torus(sub, f"UAV_Rotor_{ax}_{ay}", 0.14, 0.01, (ax, ay, 0.145), "MAT_BrushedSteel")


def build_hvac(col):
    sub = ensure_collection("ASSET_HVAC", col)
    add_box(sub, "HVAC_Body", (0.62, 0.44, 0.34), (0, 0, 0.17), "MAT_ConcreteMid", bevel=0.015)
    add_box(sub, "HVAC_Cap", (0.66, 0.48, 0.04), (0, 0, 0.35), "MAT_BrushedSteel", bevel=0.008)
    for x in (-0.14, 0.15):
        add_cyl(sub, f"HVAC_Fan_{x}", 0.13, 0.13, 0.05, 14, (x, 0, 0.38), "MAT_DarkMetal")


def build_solar_array(col):
    sub = ensure_collection("ASSET_SolarArray", col)
    for idx, y in enumerate((-0.55, 0.0, 0.55)):
        add_box(sub, f"Solar_Frame_{idx}", (0.58, 0.41, 0.02), (0, y, 0.11), "MAT_BrushedSteel", rot=(0.35, 0, 0))
        add_box(sub, f"Solar_Panel_{idx}", (0.54, 0.37, 0.025), (0, y, 0.12), "MAT_AccentBlue", rot=(0.35, 0, 0))


def build_bus_stop(col):
    sub = ensure_collection("ASSET_BusStop", col)
    add_box(sub, "BS_Base", (1.6, 0.65, 0.06), (0, 0, 0.03), "MAT_Curb", bevel=0.01)
    for sx in (-0.72, 0.72):
        add_cyl(sub, f"BS_Post_{sx}", 0.03, 0.03, 1.15, 8, (sx, 0.24, 0.60), "MAT_DarkMetal")
    add_box(sub, "BS_BackGlass", (1.42, 0.04, 0.92), (0, 0.24, 0.62), "MAT_Glass")
    add_box(sub, "BS_Roof", (1.68, 0.76, 0.06), (0, 0.02, 1.18), "MAT_DarkMetal", bevel=0.015)
    add_box(sub, "BS_Bench", (1.1, 0.28, 0.05), (0, 0.06, 0.26), "MAT_Timber", bevel=0.008)
    add_box(sub, "BS_Sign", (0.28, 0.04, 0.36), (-0.78, -0.15, 1.05), "MAT_AccentBlue", bevel=0.005)


def build_bollard(col):
    sub = ensure_collection("ASSET_Bollard", col)
    add_cyl(sub, "Bollard_Post", 0.045, 0.04, 0.42, 10, (0, 0, 0.21), "MAT_DarkMetal")
    add_cyl(sub, "Bollard_Band", 0.046, 0.046, 0.06, 10, (0, 0, 0.34), "MAT_AccentGold")


def build_planter(col):
    sub = ensure_collection("ASSET_Planter", col)
    add_box(sub, "Planter_Box", (1.35, 0.46, 0.22), (0, 0, 0.11), "MAT_Curb", bevel=0.015)
    add_box(sub, "Planter_Soil", (1.22, 0.34, 0.06), (0, 0, 0.20), "MAT_Trunk")
    for idx, x in enumerate((-0.42, 0.0, 0.42)):
        add_sphere(sub, f"Planter_Shrub_{idx}", 0.17, (x, 0, 0.30), "MAT_LeafOak", scale=(1.0, 1.0, 0.8))


def build_bush(col):
    sub = ensure_collection("ASSET_Bush", col)
    for idx, (x, y, z, r) in enumerate([(0, 0, 0.16, 0.20), (-0.14, 0.06, 0.13, 0.15), (0.14, -0.05, 0.14, 0.16)]):
        add_sphere(sub, f"Bush_Clump_{idx}", r, (x, y, z), "MAT_LeafPine", scale=(1.0, 1.0, 0.82))


def build_workstation(col):
    sub = ensure_collection("ASSET_Workstation", col)
    add_box(sub, "WS_Top", (1.45, 0.64, 0.06), (0, 0, 0.46), "MAT_Timber", bevel=0.008)
    for sx in (-0.64, 0.64):
        for sy in (-0.24, 0.24):
            add_box(sub, f"WS_Leg_{sx}_{sy}", (0.05, 0.05, 0.46), (sx, sy, 0.23), "MAT_DarkMetal")
    for mx in (-0.30, 0.22):
        add_box(sub, f"WS_MonFrame_{mx}", (0.42, 0.03, 0.28), (mx, 0.15, 0.68), "MAT_DarkMetal", bevel=0.005)
        add_box(sub, f"WS_MonScreen_{mx}", (0.38, 0.035, 0.23), (mx, 0.145, 0.68), "MAT_WarmGlass")
        add_box(sub, f"WS_MonStand_{mx}", (0.06, 0.06, 0.10), (mx, 0.16, 0.52), "MAT_DarkMetal")
    # Oscilloscope / power unit + stool
    add_box(sub, "WS_PSU", (0.24, 0.20, 0.14), (0.52, -0.05, 0.56), "MAT_BrushedSteel", bevel=0.005)
    add_cyl(sub, "WS_Stool", 0.14, 0.14, 0.04, 12, (0, -0.45, 0.30), "MAT_DarkMetal")
    add_cyl(sub, "WS_StoolLeg", 0.03, 0.05, 0.28, 8, (0, -0.45, 0.14), "MAT_BrushedSteel")


def build_equipment_rack(col):
    sub = ensure_collection("ASSET_EquipmentRack", col)
    add_box(sub, "Rack_Chassis", (0.52, 0.50, 1.02), (0, 0, 0.51), "MAT_DarkMetal", bevel=0.01)
    for idx, (z, mat) in enumerate([(0.82, "MAT_AccentGold"), (0.64, "MAT_BrushedSteel"), (0.46, "MAT_AccentBlue"), (0.28, "MAT_BrushedSteel")]):
        add_box(sub, f"Rack_Unit_{idx}", (0.44, 0.52, 0.12), (0, -0.01, z), mat)


def build_storage_cabinet(col):
    sub = ensure_collection("ASSET_StorageCabinet", col)
    add_box(sub, "Cab_Body", (0.85, 0.44, 0.96), (0, 0, 0.48), "MAT_ConcreteMid", bevel=0.01)
    add_box(sub, "Cab_DoorL", (0.39, 0.03, 0.84), (-0.20, -0.22, 0.48), "MAT_BrushedSteel")
    add_box(sub, "Cab_DoorR", (0.39, 0.03, 0.84), (0.20, -0.22, 0.48), "MAT_BrushedSteel")
    # Stacked Pelican drone cases beside cabinet
    add_box(sub, "Case_Bottom", (0.52, 0.38, 0.22), (0.76, 0, 0.11), "MAT_AccentRed", bevel=0.015)
    add_box(sub, "Case_Top", (0.44, 0.32, 0.18), (0.76, 0, 0.31), "MAT_DarkMetal", bevel=0.012)


def build_rover_ugv(col):
    sub = ensure_collection("ASSET_Rover_UGV", col)
    add_box(sub, "UGV_Chassis", (0.72, 0.48, 0.18), (0, 0, 0.18), "MAT_AccentGold", bevel=0.02)
    add_box(sub, "UGV_Deck", (0.54, 0.38, 0.09), (0, 0, 0.31), "MAT_DarkMetal", bevel=0.01)
    add_cyl(sub, "UGV_Mast", 0.03, 0.025, 0.22, 8, (0.15, 0, 0.45), "MAT_BrushedSteel")
    add_cyl(sub, "UGV_LiDAR", 0.08, 0.08, 0.08, 14, (0.15, 0, 0.58), "MAT_BrushedSteel")
    add_cyl(sub, "UGV_LiDARLens", 0.065, 0.065, 0.025, 14, (0.15, 0, 0.63), "MAT_AccentBlue")
    for x in (-0.25, 0.0, 0.25):
        for y in (-0.26, 0.26):
            add_cyl(sub, f"UGV_Wheel_{x}_{y}", 0.105, 0.105, 0.07, 14, (x, y, 0.105), "MAT_DarkMetal", rot=(math.pi / 2, 0, 0))


def build_calibration_target(col):
    sub = ensure_collection("ASSET_CalibrationTarget", col)
    add_cyl(sub, "Cal_Stand", 0.04, 0.025, 0.76, 8, (0, 0, 0.38), "MAT_DarkMetal")
    add_box(sub, "Cal_Frame", (0.56, 0.04, 0.44), (0, 0, 0.70), "MAT_BrushedSteel", bevel=0.008)
    add_box(sub, "Cal_Board", (0.50, 0.05, 0.38), (0, -0.005, 0.70), "MAT_Checkerboard")


def build_drone_test_cage(col):
    sub = ensure_collection("ASSET_DroneTestCage", col)
    w, d, h = 3.2, 2.6, 2.0
    add_box(sub, "Cage_Pad", (w + 0.18, d + 0.18, 0.08), (0, 0, 0.04), "MAT_ConcreteMid", bevel=0.015)
    add_box(sub, "Cage_Floor", (w - 0.16, d - 0.16, 0.02), (0, 0, 0.09), "MAT_ConcreteDark")
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_cyl(sub, f"Cage_Post_{sx}_{sy}", 0.045, 0.045, h, 8, (sx * (w / 2 - 0.06), sy * (d / 2 - 0.06), h / 2 + 0.08), "MAT_DarkMetal")
    for z in (h * 0.52 + 0.08, h + 0.08):
        for sy in (-1, 1):
            add_box(sub, f"Cage_BeamX_{z}_{sy}", (w, 0.05, 0.05), (0, sy * (d / 2 - 0.06), z), "MAT_DarkMetal")
        for sx in (-1, 1):
            add_box(sub, f"Cage_BeamY_{z}_{sx}", (0.05, d, 0.05), (sx * (w / 2 - 0.06), 0, z), "MAT_DarkMetal")
    for sy in (-1, 1):
        add_box(sub, f"Cage_NetY_{sy}", (w - 0.14, 0.02, h - 0.1), (0, sy * (d / 2 - 0.06), h / 2 + 0.08), "MAT_SafetyNet")
    for sx in (-1, 1):
        add_box(sub, f"Cage_NetX_{sx}", (0.02, d - 0.14, h - 0.1), (sx * (w / 2 - 0.06), 0, h / 2 + 0.08), "MAT_SafetyNet")


def build_grass_tuft(col):
    sub = ensure_collection("ASSET_GrassTuft", col)
    for idx, (ang, x) in enumerate(((-0.28, -0.04), (0.0, 0.0), (0.30, 0.04))):
        add_box(sub, f"Tuft_{idx}", (0.025, 0.025, 0.14), (x, 0, 0.06), "MAT_LeafOak", rot=(0, ang, 0.2 * idx))


def build_pebble_cluster(col):
    sub = ensure_collection("ASSET_PebbleCluster", col)
    for idx, (x, y, z, r) in enumerate(((0, 0, 0.06, 0.10), (0.14, 0.06, 0.04, 0.07), (-0.11, 0.09, 0.05, 0.08))):
        add_sphere(sub, f"Pebble_{idx}", r, (x, y, z), "MAT_Rock", scale=(1.2, 0.9, 0.65))


def build_potted_plant(col):
    sub = ensure_collection("ASSET_PottedPlant", col)
    add_cyl(sub, "Pot_Body", 0.09, 0.12, 0.20, 10, (0, 0, 0.10), "MAT_TerracottaPot")
    add_sphere(sub, "Pot_Bush", 0.14, (0, 0, 0.26), "MAT_LeafOak", scale=(1.0, 1.0, 0.85))


def build_wooden_pier(col):
    sub = ensure_collection("ASSET_WoodenPier", col)
    # Timber deck extending in -Y over water
    for i in range(6):
        add_box(sub, f"Pier_Plank_{i}", (1.15, 0.24, 0.05), (0, -0.15 - i * 0.27, 0.02), "MAT_Timber", bevel=0.006)
    for sx in (-0.48, 0.48):
        for sy in (-0.3, -1.45):
            add_cyl(sub, f"Pier_Pile_{sx}_{sy}", 0.05, 0.05, 0.72, 8, (sx, sy, -0.22), "MAT_Trunk")
    add_box(sub, "Pier_Sign", (0.55, 0.04, 0.18), (0, -0.10, 0.36), "MAT_AccentBlue", bevel=0.005)
    for sx in (-0.22, 0.22):
        add_cyl(sub, f"Pier_Post_{sx}", 0.025, 0.025, 0.34, 8, (sx, -0.10, 0.18), "MAT_DarkMetal")


def build_balustrade_seg(col):
    sub = ensure_collection("ASSET_Balustrade", col)
    add_box(sub, "Bal_Base", (1.2, 0.12, 0.06), (0, 0, 0.03), "MAT_Sandstone", bevel=0.008)
    add_box(sub, "Bal_Top", (1.2, 0.14, 0.06), (0, 0, 0.34), "MAT_Sandstone", bevel=0.008)
    for x in (-0.54, -0.18, 0.18, 0.54):
        add_box(sub, f"Bal_Post_{x}", (0.08, 0.10, 0.32), (x, 0, 0.18), "MAT_Curb", bevel=0.006)


def build_asset_library():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    load_materials()
    root = ensure_collection("Assets")

    build_streetlight(root)
    build_bench(root)
    build_tree(root, "ASSET_Tree_Oak", "oak")
    build_tree(root, "ASSET_Tree_Pine", "pine")
    build_tree(root, "ASSET_Tree_Autumn", "autumn")
    build_tree(root, "ASSET_Tree_Blossom", "blossom")
    build_vehicle(root, "ASSET_Car_Navy", False, "MAT_CarNavy")
    build_vehicle(root, "ASSET_Car_Red", False, "MAT_CarRed")
    build_vehicle(root, "ASSET_Van_Cream", True, "MAT_CarCream")
    build_quadrotor(root)
    build_hvac(root)
    build_solar_array(root)
    build_bus_stop(root)
    build_bollard(root)
    build_planter(root)
    build_bush(root)
    build_workstation(root)
    build_equipment_rack(root)
    build_storage_cabinet(root)
    build_rover_ugv(root)
    build_calibration_target(root)
    build_drone_test_cage(root)
    build_grass_tuft(root)
    build_pebble_cluster(root)
    build_potted_plant(root)
    build_wooden_pier(root)
    build_balustrade_seg(root)

    out_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "asset_library.blend"))
    bpy.ops.wm.save_as_mainfile(filepath=out_path)
    print(f"Saved asset library to {out_path}")


if __name__ == "__main__":
    build_asset_library()
