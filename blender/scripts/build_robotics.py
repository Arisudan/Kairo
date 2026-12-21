"""Build Gate 2: Robotics & UAV District into blender/robotics_district.blend."""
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
                loop[uv_layer].uv = (v.x * 0.5, v.y * 0.5)
            elif abs(n.y) > 0.5:
                loop[uv_layer].uv = (v.x * 0.5, v.z * 0.5)
            else:
                loop[uv_layer].uv = (v.y * 0.5, v.z * 0.5)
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


def add_cyl(col, name, r1, r2, depth, segs, loc, mat_name, rot=(0.0, 0.0, 0.0)):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(get_mat(mat_name))
    col.objects.link(obj)
    return obj


def place_asset(lib_path: str, asset_col_name: str, target_col, instance_name: str, loc, rot_z=0.0, scale=1.0):
    if asset_col_name not in bpy.data.collections:
        with bpy.data.libraries.load(lib_path, link=False) as (data_from, data_to):
            if asset_col_name in data_from.collections:
                data_to.collections = [asset_col_name]
    src_col = bpy.data.collections[asset_col_name]
    inst_col = ensure_collection(instance_name, target_col)
    for src_obj in src_col.objects:
        dup = src_obj.copy()
        inst_col.objects.link(dup)
        cos_a, sin_a = math.cos(rot_z), math.sin(rot_z)
        ox, oy, oz = src_obj.location.x * scale, src_obj.location.y * scale, src_obj.location.z * scale
        rx = ox * cos_a - oy * sin_a
        ry = ox * sin_a + oy * cos_a
        dup.location = (loc[0] + rx, loc[1] + ry, loc[2] + oz)
        dup.rotation_euler = (src_obj.rotation_euler.x, src_obj.rotation_euler.y, src_obj.rotation_euler.z + rot_z)
        dup.scale = (src_obj.scale.x * scale, src_obj.scale.y * scale, src_obj.scale.z * scale)
    return inst_col


def build_road_strip(col, name, length, width, loc, rot_z=0.0, crosswalk_start=True, crosswalk_end=True):
    sub = ensure_collection(name, col)
    cos_a, sin_a = math.cos(rot_z), math.sin(rot_z)

    def xform(lx, ly, lz):
        return (loc[0] + lx * cos_a - ly * sin_a, loc[1] + lx * sin_a + ly * cos_a, loc[2] + lz)

    add_box(sub, f"{name}_Asphalt", (length, width, 0.04), xform(0, 0, 0.15), "MAT_Asphalt", rot=(0, 0, rot_z))
    dashes = int(length / 1.15)
    start = -length / 2 + 0.58
    for i in range(dashes):
        if (crosswalk_start and i == 0) or (crosswalk_end and i == dashes - 1):
            continue
        add_box(sub, f"{name}_Dash_{i}", (0.48, 0.08, 0.012), xform(start + i * 1.15, 0, 0.174), "MAT_RoadYellow", rot=(0, 0, rot_z))
    for side, enabled in ((-1, crosswalk_start), (1, crosswalk_end)):
        if not enabled:
            continue
        cx = side * (length / 2 - 0.62)
        stripes = int((width - 0.36) / 0.36)
        for s in range(stripes):
            cy = -width / 2 + 0.34 + s * 0.36
            add_box(sub, f"{name}_CW_{side}_{s}", (0.54, 0.18, 0.012), xform(cx, cy, 0.174), "MAT_RoadWhite", rot=(0, 0, rot_z))


def build_uav_hangar(col, lib_path: str, ox: float, oy: float, oz: float):
    sub = ensure_collection("ROB_UAV_Hangar", col)
    w, d = 4.6, 3.2

    add_box(sub, "Hangar_Plinth", (w + 0.28, d + 0.28, 0.16), (ox, oy, oz + 0.08), "MAT_ConcreteMid", bevel=0.02)
    add_box(sub, "Hangar_Floor", (w - 0.3, d - 0.2, 0.04), (ox, oy - 0.05, oz + 0.17), "MAT_ConcreteDark")

    # Side and back structural walls
    add_box(sub, "Hangar_WallL", (0.24, d, 1.65), (ox - w / 2 + 0.12, oy, oz + 0.98), "MAT_ConcreteLight", bevel=0.015)
    add_box(sub, "Hangar_WallR", (0.24, d, 1.65), (ox + w / 2 - 0.12, oy, oz + 0.98), "MAT_ConcreteLight", bevel=0.015)
    add_box(sub, "Hangar_WallB", (w, 0.24, 1.65), (ox, oy + d / 2 - 0.12, oz + 0.98), "MAT_ConcreteLight", bevel=0.015)

    # Clerestory side windows
    for sy in (-0.8, 0.0, 0.8):
        add_box(sub, f"Hangar_WinL_{sy}", (0.28, 0.52, 0.36), (ox - w / 2 + 0.12, oy + sy, oz + 1.28), "MAT_Glass")
        add_box(sub, f"Hangar_WinR_{sy}", (0.28, 0.52, 0.36), (ox + w / 2 - 0.12, oy + sy, oz + 1.28), "MAT_Glass")

    # Steel I-beam ribs & exterior structural buttresses
    for i in range(-3, 4):
        add_box(sub, f"Hangar_Rib_{i}", (0.10, d + 0.10, 1.72), (ox + i * 0.68, oy, oz + 1.00), "MAT_DarkMetal")
    for sx in (-1, 1):
        for sy in (-1.0, 0.0, 1.0):
            add_box(sub, f"Hangar_Buttress_{sx}_{sy}", (0.14, 0.16, 1.65), (ox + sx * (w / 2 + 0.06), oy + sy, oz + 0.98), "MAT_DarkMetal", bevel=0.01)

    # Gabled/trussed industrial roof with recessed clerestory windows & overhanging eaves
    slope_w = d / 2 + 0.35
    roof_l = add_box(sub, "Hangar_RoofL", (w + 0.36, slope_w, 0.10), (ox, oy + d / 4 + 0.06, oz + 2.15), "MAT_MetalRoof", bevel=0.015, rot=(-0.44, 0, 0))
    roof_r = add_box(sub, "Hangar_RoofR", (w + 0.36, slope_w, 0.10), (ox, oy - d / 4 - 0.06, oz + 2.15), "MAT_MetalRoof", bevel=0.015, rot=(0.44, 0, 0))
    add_box(sub, "Hangar_RidgeCap", (w + 0.38, 0.18, 0.10), (ox, oy, oz + 2.50), "MAT_DarkMetal", bevel=0.01)
    # Recessed gable clerestory glass & framing
    add_box(sub, "Hangar_GableWallL", (0.12, d - 0.25, 0.55), (ox - w / 2 + 0.10, oy, oz + 1.98), "MAT_Glass")
    add_box(sub, "Hangar_GableWallR", (0.12, d - 0.25, 0.55), (ox + w / 2 - 0.10, oy, oz + 1.98), "MAT_Glass")
    add_box(sub, "Hangar_EaveAO", (w + 0.20, d + 0.14, 0.05), (ox, oy, oz + 1.78), "MAT_CreviceAO")
    add_box(sub, "Hangar_BayHeader", (3.8, 0.16, 0.34), (ox, oy - d / 2 + 0.06, oz + 1.64), "MAT_SlateRoof", bevel=0.01)
    add_box(sub, "Hangar_HazardBar", (3.9, 0.18, 0.12), (ox, oy - d / 2 + 0.04, oz + 1.84), "MAT_AccentGold", bevel=0.008)
    # Interior overhead gantry beam & warm bay light strip
    add_box(sub, "Hangar_GantryBeam", (w - 0.5, 0.14, 0.14), (ox, oy - 0.2, oz + 1.55), "MAT_AccentGold")
    add_box(sub, "Hangar_BayLight", (2.6, 0.12, 0.06), (ox, oy + 0.4, oz + 1.68), "MAT_WarmGlass")

    # Interior equipment visible through open hangar bay
    place_asset(lib_path, "ASSET_Workstation", sub, "Hangar_Int_WS", (ox - 0.8, oy + 0.65, oz + 0.18))
    place_asset(lib_path, "ASSET_EquipmentRack", sub, "Hangar_Int_Rack", (ox + 1.1, oy + 0.75, oz + 0.18))
    place_asset(lib_path, "ASSET_StorageCabinet", sub, "Hangar_Int_Cab", (ox + 0.2, oy + 0.85, oz + 0.18))

    # Rooftop telemetry mast & HVAC
    add_cyl(sub, "Hangar_Mast", 0.055, 0.035, 1.45, 10, (ox - w / 2 + 0.35, oy + d / 2 - 0.35, oz + 2.50), "MAT_BrushedSteel")
    add_cyl(sub, "Hangar_Dish", 0.24, 0.05, 0.14, 14, (ox - w / 2 + 0.35, oy + d / 2 - 0.35, oz + 3.18), "MAT_ConcreteLight")
    place_asset(lib_path, "ASSET_HVAC", sub, "Hangar_HVAC", (ox + 1.1, oy + 0.3, oz + 2.52), scale=0.75)


def build_helipad(col, ox: float, oy: float, oz: float):
    sub = ensure_collection("ROB_Helipad", col)
    add_box(sub, "Pad_Base", (3.4, 3.4, 0.06), (ox, oy, oz + 0.03), "MAT_ConcreteDark", bevel=0.015)
    add_box(sub, "Pad_RimN", (3.0, 0.12, 0.02), (ox, oy + 1.46, oz + 0.065), "MAT_AccentGold")
    add_box(sub, "Pad_RimS", (3.0, 0.12, 0.02), (ox, oy - 1.46, oz + 0.065), "MAT_AccentGold")
    add_box(sub, "Pad_RimE", (0.12, 3.0, 0.02), (ox + 1.46, oy, oz + 0.065), "MAT_AccentGold")
    add_box(sub, "Pad_RimW", (0.12, 3.0, 0.02), (ox - 1.46, oy, oz + 0.065), "MAT_AccentGold")
    add_box(sub, "Pad_HL", (0.20, 1.3, 0.02), (ox - 0.45, oy, oz + 0.068), "MAT_RoadWhite")
    add_box(sub, "Pad_HR", (0.20, 1.3, 0.02), (ox + 0.45, oy, oz + 0.068), "MAT_RoadWhite")
    add_box(sub, "Pad_HBar", (1.10, 0.20, 0.02), (ox, oy, oz + 0.068), "MAT_RoadWhite")


def add_marker_anchor(col, name: str, loc):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.5
    empty.location = loc
    col.objects.link(empty)
    return empty


def setup_camera_and_lighting(col, cx: float):
    cam_data = bpy.data.cameras.new("Camera_Iso_Robotics")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 20.5
    cam_obj = bpy.data.objects.new("Camera_Iso_Robotics", cam_data)
    cam_obj.location = (cx + 22.0, -22.0, 19.0)
    direction = (bpy.data.objects["ROB_Plaza"].location - cam_obj.location).normalized()
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    col.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj

    sun_data = bpy.data.lights.new("Sun_Key", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.90, 0.77)
    sun_data.angle = math.radians(2.5)
    sun_obj = bpy.data.objects.new("Sun_Key", sun_data)
    sun_obj.location = (cx + 16.0, -14.0, 24.0)
    sun_dir = (bpy.data.objects["ROB_Plaza"].location - sun_obj.location).normalized()
    sun_obj.rotation_euler = sun_dir.to_track_quat("-Z", "Y").to_euler()
    col.objects.link(sun_obj)

    world = bpy.data.worlds.new("World_Day")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.47, 0.67, 0.69, 1.0)
    bg.inputs["Strength"].default_value = 0.85


def build_robotics_district():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    load_materials()
    lib_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "asset_library.blend"))

    # Positioned at cx = 13.0m so it connects flush to Engineering District (x: -6.5..+6.5)
    cx = 13.0
    root = ensure_collection("Robotics_District")

    # Ground base (x: 6.5 .. 19.5, flush on -X edge at x=6.5) + waterfront embankment & pier
    add_box(root, "ROB_EarthBase", (13.15, 12.3, 0.72), (cx + 0.075, 0, -0.36), "MAT_EarthBase", bevel=0.04)
    add_box(root, "ROB_WaterStepF", (13.3, 0.35, 0.16), (cx + 0.08, -6.18, -0.18), "MAT_CreviceAO", bevel=0.02)
    add_box(root, "ROB_WaterStepR", (0.35, 12.4, 0.16), (cx + 6.68, 0, -0.18), "MAT_CreviceAO", bevel=0.02)
    add_box(root, "ROB_Curb", (13.0, 12.0, 0.14), (cx, 0, 0.05), "MAT_Curb", bevel=0.02)
    add_box(root, "ROB_Plaza", (12.88, 11.76, 0.06), (cx - 0.06, 0, 0.12), "MAT_StonePlaza")

    place_asset(lib_path, "ASSET_WoodenPier", root, "ROB_Waterfront_Pier", (cx + 2.8, -6.0, 0.08))

    # Front boulevard connecting seamlessly to Engineering District (no left-end crosswalk)
    build_road_strip(root, "ROB_Road_Front", 12.88, 1.9, (cx - 0.06, -4.65, 0.01), rot_z=0.0, crosswalk_start=False, crosswalk_end=True)

    # Main UAV Hangar (north-east)
    build_uav_hangar(root, lib_path, cx + 1.8, 3.2, 0.15)

    # Helipad + large recognizable Drone 1.5
    build_helipad(root, cx - 2.6, -1.2, 0.15)
    place_asset(lib_path, "ASSET_Quadrotor", root, "ROB_Drone15", (cx - 2.6, -1.2, 0.22), rot_z=0.45, scale=1.55)

    # Safety-netted Drone Test Cage + hovering test quadrotor
    place_asset(lib_path, "ASSET_DroneTestCage", root, "ROB_TestCage", (cx + 2.8, -1.3, 0.15))
    place_asset(lib_path, "ASSET_Quadrotor", root, "ROB_CageQuadrotor", (cx + 2.8, -1.3, 1.05), rot_z=-0.3, scale=1.25)

    # Outdoor robotics engineering workstation + rack + storage (droneforge-toolkit)
    place_asset(lib_path, "ASSET_Workstation", root, "ROB_Toolkit_Bench", (cx - 3.0, 2.8, 0.15), rot_z=-0.35)
    place_asset(lib_path, "ASSET_EquipmentRack", root, "ROB_Toolkit_Rack", (cx - 4.4, 3.2, 0.15), rot_z=-0.35)
    place_asset(lib_path, "ASSET_StorageCabinet", root, "ROB_Toolkit_Storage", (cx - 2.2, 4.2, 0.15), rot_z=0.0)

    # Ground robotics testing yard (UGV rover + calibration target + contoured lawn + micro-detail)
    add_box(root, "ROB_TestLawn", (3.6, 2.8, 0.08), (cx - 0.1, 1.2, 0.16), "MAT_Grass", bevel=0.02)
    place_asset(lib_path, "ASSET_Rover_UGV", root, "ROB_Rover_1", (cx + 0.2, -1.8, 0.16), rot_z=0.4)
    place_asset(lib_path, "ASSET_CalibrationTarget", root, "ROB_CalTarget_1", (cx - 0.2, 0.8, 0.18), rot_z=-0.3)
    place_asset(lib_path, "ASSET_PottedPlant", root, "ROB_HangarPot_L", (cx - 0.4, 1.45, 0.15))
    place_asset(lib_path, "ASSET_PottedPlant", root, "ROB_HangarPot_R", (cx + 4.0, 1.45, 0.15))
    place_asset(lib_path, "ASSET_GrassTuft", root, "ROB_Tuft_1", (cx - 1.2, 1.8, 0.20))
    place_asset(lib_path, "ASSET_PebbleCluster", root, "ROB_Pebble_1", (cx + 1.0, 0.4, 0.20))

    # Telemetry van & service car
    place_asset(lib_path, "ASSET_Van_Cream", root, "ROB_GCS_Van", (cx + 5.0, 1.6, 0.17), rot_z=math.pi / 2)
    place_asset(lib_path, "ASSET_Car_Navy", root, "ROB_Road_Car", (cx - 1.5, -4.25, 0.17), rot_z=0.0)

    # Street furniture: Bus stop, bollards, streetlights, benches, planters, bushes, trees
    place_asset(lib_path, "ASSET_BusStop", root, "ROB_BusStop", (cx + 1.8, -3.35, 0.15), rot_z=0.0)
    for idx, bx in enumerate((-5.2, -4.5, -3.8)):
        place_asset(lib_path, "ASSET_Bollard", root, f"ROB_Bollard_{idx}", (cx + bx, -3.55, 0.15))
    for idx, lx in enumerate((-4.6, -1.2, 3.8)):
        place_asset(lib_path, "ASSET_Streetlight", root, f"ROB_SL_{idx}", (cx + lx, -3.5, 0.15), rot_z=-math.pi / 2)
    place_asset(lib_path, "ASSET_Bench", root, "ROB_Bench_1", (cx - 0.4, -3.3, 0.15))
    place_asset(lib_path, "ASSET_Planter", root, "ROB_Planter_1", (cx - 2.6, 1.2, 0.15))

    for idx, (tx, ty, asset, sc) in enumerate([
        (-5.2, 4.4, "ASSET_Tree_Pine", 1.1),
        (5.0, -2.5, "ASSET_Tree_Oak", 1.0),
        (5.2, 4.5, "ASSET_Tree_Pine", 0.95),
        (-5.0, 0.8, "ASSET_Tree_Autumn", 0.95),
        (0.5, 4.6, "ASSET_Tree_Blossom", 0.9),
        (-1.4, 2.2, "ASSET_Bush", 1.0),
        (4.6, -0.5, "ASSET_Bush", 1.0),
    ]):
        place_asset(lib_path, asset, root, f"ROB_Foliage_{idx}", (cx + tx, ty, 0.15), scale=sc)

    # Interactive Marker Anchors
    add_marker_anchor(root, "MARKER_drone15", (cx - 2.6, -1.2, 1.35))
    add_marker_anchor(root, "MARKER_toolkit", (cx - 3.0, 2.8, 1.45))

    setup_camera_and_lighting(root, cx)

    out_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "robotics_district.blend"))
    bpy.ops.wm.save_as_mainfile(filepath=out_path)
    print(f"Saved Robotics & UAV District to {out_path}")


if __name__ == "__main__":
    build_robotics_district()
