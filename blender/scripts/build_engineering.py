"""Build Gate 1: Engineering District into blender/engineering_district.blend."""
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


def add_window_row(col, prefix, ox, count, span, y, z, win_w, win_h, mat_glass="MAT_Glass", warm=False):
    step = span / count
    start = ox - span / 2 + step / 2
    y_dir = -1.0 if y < 0 else 1.0
    for i in range(count):
        x = start + i * step
        gmat = "MAT_WarmGlass" if (warm and i % 3 == 0) else mat_glass
        add_box(col, f"{prefix}_Frame_{i}", (win_w + 0.06, 0.06, win_h + 0.06), (x, y, z), "MAT_DarkMetal", bevel=0.005)
        add_box(col, f"{prefix}_Pane_{i}", (win_w - 0.02, 0.07, win_h - 0.02), (x, y + y_dir * 0.005, z), gmat)
        add_box(col, f"{prefix}_Sill_{i}", (win_w + 0.12, 0.11, 0.05), (x, y + y_dir * 0.03, z - win_h / 2 - 0.03), "MAT_Sandstone", bevel=0.008)
        add_box(col, f"{prefix}_Lintel_{i}", (win_w + 0.10, 0.09, 0.04), (x, y + y_dir * 0.02, z + win_h / 2 + 0.03), "MAT_ConcreteMid", bevel=0.006)
        add_box(col, f"{prefix}_Mullion_{i}", (0.03, 0.08, win_h), (x, y + y_dir * 0.01, z), "MAT_DarkMetal")


def place_asset(lib_path: str, asset_col_name: str, target_col, instance_name: str, loc, rot_z=0.0, scale=1.0):
    """Instantiate a reusable asset collection cleanly (linked object data)."""
    if asset_col_name not in bpy.data.collections:
        with bpy.data.libraries.load(lib_path, link=False) as (data_from, data_to):
            if asset_col_name in data_from.collections:
                data_to.collections = [asset_col_name]
    src_col = bpy.data.collections[asset_col_name]
    inst_col = ensure_collection(instance_name, target_col)
    for src_obj in src_col.objects:
        dup = src_obj.copy()
        # Keep mesh data shared (linked duplicate)
        inst_col.objects.link(dup)
        # Rotate & scale local offset around origin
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


def build_hq(col, lib_path: str, ox: float, oy: float, oz: float):
    sub = ensure_collection("ENG_HQ_Building", col)
    # Terraced stone podium + crevice AO contact band + grand entry steps
    add_box(sub, "HQ_ContactAO", (5.1, 4.1, 0.04), (ox, oy, oz + 0.02), "MAT_CreviceAO")
    add_box(sub, "HQ_Terrace1", (5.0, 4.0, 0.22), (ox, oy, oz + 0.11), "MAT_Sandstone", bevel=0.02)
    add_box(sub, "HQ_Terrace2", (4.4, 3.4, 0.18), (ox, oy + 0.1, oz + 0.30), "MAT_Curb", bevel=0.02)
    add_box(sub, "HQ_Step1", (2.1, 0.50, 0.10), (ox, oy - 2.20, oz + 0.05), "MAT_Sandstone", bevel=0.01)
    add_box(sub, "HQ_Step2", (2.1, 0.30, 0.18), (ox, oy - 2.02, oz + 0.09), "MAT_Sandstone", bevel=0.01)

    # Carved stone balustrades wrapping terrace edges
    for bx in (ox - 1.85, ox + 1.85):
        place_asset(lib_path, "ASSET_Balustrade", sub, f"HQ_BalF_{bx}", (bx, oy - 1.92, oz + 0.22))
    for by in (oy - 1.15, oy + 0.15):
        place_asset(lib_path, "ASSET_Balustrade", sub, f"HQ_BalL_{by}", (ox - 2.42, by, oz + 0.22), rot_z=math.pi / 2)

    # Entrance potted plants
    for px in (ox - 1.15, ox + 1.15):
        place_asset(lib_path, "ASSET_PottedPlant", sub, f"HQ_Pot_{px}", (px, oy - 2.05, oz + 0.22))

    # Recessed ground-floor lobby + warm cantilevered glass atrium
    add_box(sub, "HQ_LobbyCore", (4.0, 3.0, 1.02), (ox, oy + 0.1, oz + 0.88), "MAT_DarkMetal")
    add_box(sub, "HQ_LobbyGlassX", (4.06, 2.7, 0.84), (ox, oy + 0.1, oz + 0.86), "MAT_Glass")
    add_box(sub, "HQ_LobbyGlassY", (3.7, 3.06, 0.84), (ox, oy + 0.1, oz + 0.86), "MAT_Glass")
    # Cantilevered glass atrium projecting forward
    add_box(sub, "HQ_AtriumBox", (2.3, 1.1, 0.92), (ox, oy - 1.48, oz + 1.08), "MAT_Glass")
    add_box(sub, "HQ_AtriumGlow", (2.1, 0.9, 0.78), (ox, oy - 1.45, oz + 1.05), "MAT_WarmGlass")
    add_box(sub, "HQ_AtriumRoof", (2.5, 1.25, 0.12), (ox, oy - 1.50, oz + 1.58), "MAT_SlateRoof", bevel=0.015)
    add_box(sub, "HQ_AtriumTrim", (2.54, 1.29, 0.045), (ox, oy - 1.50, oz + 1.65), "MAT_AccentGold", bevel=0.008)

    for x in (-1.90, -0.65, 0.65, 1.90):
        for y in (-1.35, 1.55):
            add_box(sub, f"HQ_Col_{x}_{y}", (0.18, 0.18, 1.08), (ox + x, oy + y, oz + 0.90), "MAT_ConcreteLight", bevel=0.015)

    # Upper 3 floors
    add_box(sub, "HQ_MainTower", (3.9, 2.9, 2.30), (ox - 0.1, oy + 0.1, oz + 2.58), "MAT_ConcreteLight", bevel=0.025)
    for f in range(3):
        fz = oz + 1.88 + f * 0.72
        add_box(sub, f"HQ_Ribbon_{f}", (3.96, 2.96, 0.42), (ox - 0.1, oy + 0.1, fz), "MAT_Glass")
        for i in range(-4, 5):
            add_box(sub, f"HQ_FinF_{f}_{i}", (0.055, 0.13, 0.56), (ox - 0.1 + i * 0.41, oy - 1.42, fz), "MAT_ConcreteMid", bevel=0.006)
            add_box(sub, f"HQ_FinB_{f}_{i}", (0.055, 0.13, 0.56), (ox - 0.1 + i * 0.41, oy + 1.62, fz), "MAT_ConcreteMid", bevel=0.006)
        for sy in (-0.9, -0.25, 0.4, 1.05):
            add_box(sub, f"HQ_FinR_{f}_{sy}", (0.12, 0.055, 0.56), (ox + 1.88, oy + sy, fz), "MAT_ConcreteMid", bevel=0.006)
            add_box(sub, f"HQ_FinL_{f}_{sy}", (0.12, 0.055, 0.56), (ox - 2.08, oy + sy, fz), "MAT_ConcreteMid", bevel=0.006)

    # 3rd-floor balcony terrace
    add_box(sub, "HQ_BalconySlab", (0.75, 1.8, 0.10), (ox + 2.04, oy - 0.1, oz + 3.68), "MAT_ConcreteMid", bevel=0.015)
    add_box(sub, "HQ_BalconyRail", (0.04, 1.8, 0.28), (ox + 2.39, oy - 0.1, oz + 3.84), "MAT_DarkMetal")

    # Distinctive stepped observatory crown with overhanging slate eaves
    add_box(sub, "HQ_Penthouse", (2.5, 2.2, 0.85), (ox - 0.65, oy + 0.25, oz + 4.14), "MAT_ConcreteMid", bevel=0.02)
    add_box(sub, "HQ_PentGlass", (2.56, 2.26, 0.48), (ox - 0.65, oy + 0.25, oz + 4.16), "MAT_WarmGlass")
    add_box(sub, "HQ_EaveShadow", (2.82, 2.52, 0.06), (ox - 0.65, oy + 0.25, oz + 4.58), "MAT_CreviceAO")
    add_box(sub, "HQ_EaveRoof", (2.96, 2.66, 0.14), (ox - 0.65, oy + 0.25, oz + 4.66), "MAT_SlateRoof", bevel=0.02)
    add_box(sub, "HQ_Skylight", (1.1, 1.0, 0.24), (ox - 0.65, oy + 0.25, oz + 4.80), "MAT_Glass")
    add_box(sub, "HQ_SkylightFrame", (1.16, 1.06, 0.06), (ox - 0.65, oy + 0.25, oz + 4.92), "MAT_DarkMetal", bevel=0.008)

    place_asset(lib_path, "ASSET_SolarArray", sub, "HQ_Solar", (ox + 1.15, oy + 0.45, oz + 3.74), scale=0.85)
    place_asset(lib_path, "ASSET_HVAC", sub, "HQ_HVAC", (ox + 1.15, oy - 0.75, oz + 3.74), scale=0.80)


def build_corner_studio(col, lib_path: str, ox: float, oy: float, oz: float):
    sub = ensure_collection("ENG_Corner_Studio", col)
    w, d, h, r = 2.5, 2.1, 2.6, 0.55
    add_box(sub, "CS_Plinth", (w + 0.16, d + 0.16, 0.14), (ox, oy, oz + 0.07), "MAT_Curb", bevel=0.02)
    add_box(sub, "CS_CoreX", (w - r * 2, d, h), (ox, oy, oz + h / 2 + 0.14), "MAT_ConcreteLight")
    add_box(sub, "CS_CoreY", (w, d - r * 2, h), (ox, oy, oz + h / 2 + 0.14), "MAT_ConcreteLight")
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_cyl(sub, f"CS_Corner_{sx}_{sy}", r, r, h, 18, (ox + sx * (w / 2 - r), oy + sy * (d / 2 - r), oz + h / 2 + 0.14), "MAT_ConcreteLight")

    add_box(sub, "CS_StoreGlassX", (w - 0.3, d + 0.04, 0.76), (ox, oy, oz + 0.58), "MAT_Glass")
    add_box(sub, "CS_StoreGlassY", (w + 0.04, d - 0.3, 0.76), (ox, oy, oz + 0.58), "MAT_Glass")
    add_box(sub, "CS_Door", (0.46, 0.08, 0.72), (ox - 0.55, oy - d / 2 - 0.02, oz + 0.56), "MAT_DarkMetal")
    add_box(sub, "CS_Awning", (1.35, 0.44, 0.08), (ox + 0.25, oy - d / 2 - 0.18, oz + 1.04), "MAT_AccentBlue", bevel=0.01, rot=(-0.22, 0, 0))
    add_box(sub, "CS_SignBand", (1.4, 0.08, 0.20), (ox, oy - d / 2 - 0.04, oz + 1.16), "MAT_AccentBlue", bevel=0.01)

    for fz in (1.56, 2.20):
        add_window_row(sub, f"CS_WinF_{fz}", ox, 3, w - 0.5, oy - d / 2 - 0.01, oz + fz, 0.42, 0.36, warm=True)
        add_window_row(sub, f"CS_WinB_{fz}", ox, 3, w - 0.5, oy + d / 2 + 0.01, oz + fz, 0.42, 0.36, warm=False)

    add_box(sub, "CS_Parapet", (w - 0.15, d - 0.15, 0.16), (ox, oy, oz + h + 0.22), "MAT_ConcreteMid", bevel=0.02)
    add_box(sub, "CS_Stairwell", (0.85, 0.75, 0.48), (ox - 0.5, oy + 0.3, oz + h + 0.46), "MAT_ConcreteLight", bevel=0.015)
    place_asset(lib_path, "ASSET_HVAC", sub, "CS_HVAC", (ox + 0.55, oy - 0.25, oz + h + 0.24), scale=0.65)


def build_brick_workshop(col, ox: float, oy: float, oz: float):
    sub = ensure_collection("ENG_Brick_Workshop", col)
    w, d, floors, fh = 2.8, 2.2, 2, 0.78
    total_h = floors * fh + 0.25
    add_box(sub, "BW_Plinth", (w + 0.18, d + 0.18, 0.20), (ox, oy, oz + 0.10), "MAT_Sandstone", bevel=0.02)
    add_box(sub, "BW_Body", (w, d, total_h), (ox, oy, oz + total_h / 2 + 0.20), "MAT_BrickRed", bevel=0.02)
    add_box(sub, "BW_Cornice", (w + 0.14, d + 0.14, 0.14), (ox, oy, oz + total_h + 0.25), "MAT_Sandstone", bevel=0.02)

    for f in range(floors):
        fz = oz + 0.64 + f * fh
        add_window_row(sub, f"BW_WinF_{f}", ox, 4, w - 0.35, oy - d / 2 - 0.01, fz, 0.36, 0.42, warm=True)
        add_window_row(sub, f"BW_WinB_{f}", ox, 4, w - 0.35, oy + d / 2 + 0.01, fz, 0.36, 0.42, warm=False)

    add_box(sub, "BW_BalconySlab", (1.1, 0.28, 0.07), (ox, oy - d / 2 - 0.14, oz + 1.18), "MAT_Sandstone", bevel=0.01)
    add_box(sub, "BW_BalconyRail", (1.1, 0.04, 0.22), (ox, oy - d / 2 - 0.26, oz + 1.32), "MAT_DarkMetal")
    add_box(sub, "BW_Door", (0.58, 0.10, 0.66), (ox, oy - d / 2 - 0.02, oz + 0.53), "MAT_DarkMetal")
    add_box(sub, "BW_Canopy", (0.88, 0.38, 0.08), (ox, oy - d / 2 - 0.18, oz + 0.92), "MAT_SlateRoof", bevel=0.01)

    tank_z = oz + total_h + 0.32
    for lx in (-0.18, 0.18):
        for ly in (-0.18, 0.18):
            add_box(sub, f"BW_TankLeg_{lx}_{ly}", (0.06, 0.06, 0.34), (ox - 0.7 + lx, oy + 0.35 + ly, tank_z + 0.17), "MAT_DarkMetal")
    add_cyl(sub, "BW_TankDrum", 0.28, 0.28, 0.42, 16, (ox - 0.7, oy + 0.35, tank_z + 0.50), "MAT_Timber")
    add_cyl(sub, "BW_TankRoof", 0.31, 0.04, 0.14, 16, (ox - 0.7, oy + 0.35, tank_z + 0.78), "MAT_SlateRoof")
    add_box(sub, "BW_Skylight", (1.1, 0.7, 0.20), (ox + 0.5, oy - 0.1, oz + total_h + 0.40), "MAT_Glass")
    add_box(sub, "BW_SkylightFrame", (1.16, 0.76, 0.05), (ox + 0.5, oy - 0.1, oz + total_h + 0.50), "MAT_DarkMetal", bevel=0.008)


def setup_camera_and_lighting(col):
    # Isometric orthographic camera (45 deg azimuth, 35.264 deg elevation)
    cam_data = bpy.data.cameras.new("Camera_Iso")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 20.5
    cam_obj = bpy.data.objects.new("Camera_Iso", cam_data)
    cam_obj.location = (22.0, -22.0, 19.0)
    direction = (-cam_obj.location).normalized()
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    col.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj

    # Golden-hour key sun
    sun_data = bpy.data.lights.new("Sun_Key", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.90, 0.77)
    sun_data.angle = math.radians(2.5)
    sun_obj = bpy.data.objects.new("Sun_Key", sun_data)
    sun_obj.location = (16.0, -14.0, 24.0)
    sun_dir = (-sun_obj.location).normalized()
    sun_obj.rotation_euler = sun_dir.to_track_quat("-Z", "Y").to_euler()
    col.objects.link(sun_obj)

    # Soft sky world background
    world = bpy.data.worlds.new("World_Day")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.47, 0.67, 0.69, 1.0)
    bg.inputs["Strength"].default_value = 0.85


def add_marker_anchor(col, name: str, loc):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.5
    empty.location = loc
    col.objects.link(empty)
    return empty


def build_engineering_district():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    load_materials()
    lib_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "asset_library.blend"))

    root = ensure_collection("Engineering_District")

    # Ground base (x: -6.5 .. +6.5, flush on +X edge at x=6.5) + stepped waterfront embankment
    add_box(root, "ENG_EarthBase", (13.15, 12.3, 0.72), (-0.075, 0, -0.36), "MAT_EarthBase", bevel=0.04)
    add_box(root, "ENG_WaterStepF", (13.3, 0.35, 0.16), (-0.08, -6.18, -0.18), "MAT_CreviceAO", bevel=0.02)
    add_box(root, "ENG_WaterStepL", (0.35, 12.4, 0.16), (-6.68, 0, -0.18), "MAT_CreviceAO", bevel=0.02)
    add_box(root, "ENG_Curb", (13.0, 12.0, 0.14), (0, 0, 0.05), "MAT_Curb", bevel=0.02)
    add_box(root, "ENG_Plaza", (12.88, 11.76, 0.06), (0.06, 0, 0.12), "MAT_StonePlaza")

    # Waterfront ferry / observation pier on front-left shoreline
    place_asset(lib_path, "ASSET_WoodenPier", root, "ENG_Waterfront_Pier", (-3.2, -6.0, 0.08))

    # Perimeter avenues (front -Y extends flush to x=6.5 with no right-end crosswalk)
    build_road_strip(root, "ENG_Road_Front", 12.88, 1.9, (0.06, -4.65, 0.01), rot_z=0.0, crosswalk_start=True, crosswalk_end=False)
    build_road_strip(root, "ENG_Road_Right", 9.7, 1.9, (5.05, 1.0, 0.012), rot_z=math.pi / 2, crosswalk_start=True, crosswalk_end=True)

    # Contoured multi-tiered park hill with stone retaining edges, steps, spire & micro-detail
    add_box(root, "ENG_ParkRetain", (4.0, 3.4, 0.10), (-3.9, -1.4, 0.15), "MAT_Curb", bevel=0.02)
    add_box(root, "ENG_ParkLawn", (3.8, 3.2, 0.12), (-3.9, -1.4, 0.19), "MAT_Grass", bevel=0.03)
    add_box(root, "ENG_ParkHill2", (2.5, 2.1, 0.18), (-4.2, -1.1, 0.31), "MAT_Grass", bevel=0.04)
    for i in range(5):
        add_box(root, f"ENG_Stepping_{i}", (0.44, 0.34, 0.04), (-4.5 + i * 0.42, -2.5 + i * 0.34, 0.25 + (i // 2) * 0.08), "MAT_Sidewalk", bevel=0.008)

    # Landmark Hilltop Telemetry Spire (echoing Namsan Tower silhouette on contoured hill)
    add_cyl(root, "ENG_SpireBase", 0.38, 0.32, 0.22, 16, (-4.7, -0.7, 0.48), "MAT_Sandstone")
    add_cyl(root, "ENG_SpireShaft", 0.14, 0.09, 2.15, 14, (-4.7, -0.7, 1.62), "MAT_ConcreteLight")
    add_cyl(root, "ENG_SpireDeck", 0.32, 0.26, 0.28, 16, (-4.7, -0.7, 2.74), "MAT_ConcreteMid")
    add_cyl(root, "ENG_SpireGlass", 0.30, 0.30, 0.16, 16, (-4.7, -0.7, 2.86), "MAT_WarmGlass")
    add_cyl(root, "ENG_SpireAntenna", 0.03, 0.01, 0.85, 8, (-4.7, -0.7, 3.32), "MAT_AccentRed")

    # Grass tufts & pebbles on park hill
    for idx, (gx, gy, gz) in enumerate(((-3.2, -2.0, 0.25), (-3.8, -0.5, 0.40), (-4.9, -1.8, 0.40), (-2.6, -1.2, 0.25))):
        place_asset(lib_path, "ASSET_GrassTuft", root, f"ENG_Tuft_{idx}", (gx, gy, gz))
    for idx, (px, py, pz) in enumerate(((-4.2, -2.2, 0.25), (-5.2, -0.6, 0.40))):
        place_asset(lib_path, "ASSET_PebbleCluster", root, f"ENG_Pebble_{idx}", (px, py, pz))

    # Buildings
    build_hq(root, lib_path, -0.6, 2.5, 0.15)
    build_corner_studio(root, lib_path, 2.3, -1.6, 0.15)
    build_brick_workshop(root, -4.1, 2.6, 0.15)

    # Interactive Marker Anchors (updated for taller terraced HQ)
    add_marker_anchor(root, "MARKER_sweepsar", (-0.6, 2.5, 5.45))
    add_marker_anchor(root, "MARKER_walle", (2.3, -1.6, 3.35))

    # Trees
    for idx, (tx, ty, asset, sc) in enumerate([
        (-4.9, -0.4, "ASSET_Tree_Oak", 1.15),
        (-3.3, -2.4, "ASSET_Tree_Autumn", 1.05),
        (-5.1, -2.3, "ASSET_Tree_Pine", 0.95),
        (2.7, 3.8, "ASSET_Tree_Oak", 1.0),
        (3.3, 2.1, "ASSET_Tree_Blossom", 0.92),
        (-2.4, -2.8, "ASSET_Tree_Oak", 0.85),
    ]):
        place_asset(lib_path, asset, root, f"ENG_Tree_{idx}", (tx, ty, 0.15), scale=sc)

    # Streetlights & Benches
    for idx, lx in enumerate((-4.2, -1.2, 1.8)):
        place_asset(lib_path, "ASSET_Streetlight", root, f"ENG_SL_F_{idx}", (lx, -3.5, 0.15), rot_z=-math.pi / 2)
    for idx, ly in enumerate((3.2, 0.2)):
        place_asset(lib_path, "ASSET_Streetlight", root, f"ENG_SL_R_{idx}", (3.95, ly, 0.15), rot_z=0.0)
    for idx, bx in enumerate((-1.4, 0.2)):
        place_asset(lib_path, "ASSET_Bench", root, f"ENG_Bench_{idx}", (bx, -1.2, 0.15))

    # Vehicles & Hovering Quadrotor
    place_asset(lib_path, "ASSET_Car_Navy", root, "ENG_Car_1", (-2.5, -4.25, 0.17), rot_z=0.0)
    place_asset(lib_path, "ASSET_Van_Cream", root, "ENG_Van_1", (1.8, -5.05, 0.17), rot_z=math.pi)
    place_asset(lib_path, "ASSET_Car_Red", root, "ENG_Car_2", (4.65, 1.8, 0.17), rot_z=-math.pi / 2)
    place_asset(lib_path, "ASSET_Quadrotor", root, "ENG_Quadrotor", (-0.6, -1.6, 2.25), rot_z=0.4, scale=1.0)

    # (Markers already added above; keep only one set)

    setup_camera_and_lighting(root)

    out_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "engineering_district.blend"))
    bpy.ops.wm.save_as_mainfile(filepath=out_path)
    print(f"Saved Engineering District to {out_path}")


if __name__ == "__main__":
    build_engineering_district()
