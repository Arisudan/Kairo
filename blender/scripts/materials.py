"""Create shared PBR materials and textures in blender/materials.blend."""
import os
import struct
import zlib
import bpy


def write_png(path: str, width: int, height: int, rgb_bytes: bytes):
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + rgb_bytes[y * width * 3 : (y + 1) * width * 3] for y in range(height))
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 6))
        + chunk(b"IEND", b"")
    )
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)


def generate_textures(tex_dir: str) -> dict[str, str]:
    paths = {}

    # 1. Running-bond brick texture (256x256)
    w, h = 256, 256
    buf = bytearray(w * h * 3)
    rows, cols = 16, 8
    rh, cw = h // rows, w // cols
    for y in range(h):
        r = y // rh
        ry = y % rh
        off = (r % 2) * (cw // 2)
        for x in range(w):
            c = ((x + off) % w) // cw
            cx = (x + off) % cw
            is_mortar = ry < 2 or cx < 2
            if is_mortar:
                rgb = (198, 188, 174)
            else:
                jit = (((r * 17 + c * 31) % 9) - 4) * 4
                rgb = (max(0, min(255, 162 + jit)), max(0, min(255, 78 + jit // 2)), max(0, min(255, 58 + jit // 2)))
            i = (y * w + x) * 3
            buf[i : i + 3] = bytes(rgb)
    p = os.path.join(tex_dir, "brick_red.png")
    write_png(p, w, h, bytes(buf))
    paths["brick"] = p

    # 2. Stone plaza tile texture (256x256)
    buf = bytearray(w * h * 3)
    step = 32
    for y in range(h):
        ty, ry = y // step, y % step
        for x in range(w):
            tx, rx = x // step, x % step
            if rx < 2 or ry < 2:
                rgb = (204, 194, 178)
            else:
                jit = (((tx * 7 + ty * 13) % 7) - 3) * 2
                rgb = (232 + jit, 223 + jit, 207 + jit)
            i = (y * w + x) * 3
            buf[i : i + 3] = bytes(rgb)
    p = os.path.join(tex_dir, "stone_plaza.png")
    write_png(p, w, h, bytes(buf))
    paths["plaza"] = p

    # 3. Checkerboard calibration target (128x128)
    cw, ch = 128, 128
    cbuf = bytearray(cw * ch * 3)
    for y in range(ch):
        for x in range(cw):
            is_dark = ((x // 32) + (y // 32)) % 2 == 0
            rgb = (28, 32, 38) if is_dark else (244, 240, 232)
            i = (y * cw + x) * 3
            cbuf[i : i + 3] = bytes(rgb)
    cp = os.path.join(tex_dir, "checkerboard.png")
    write_png(cp, cw, ch, bytes(cbuf))
    paths["checker"] = cp

    return paths


def make_pbr_material(
    name: str,
    base_color: tuple,
    roughness: float = 0.8,
    metallic: float = 0.0,
    emission: tuple | None = None,
    emission_strength: float = 0.0,
    image_path: str | None = None,
    uv_scale: float = 1.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_fake_user = True
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic

    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if image_path is not None:
        img = bpy.data.images.load(image_path, check_existing=True)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
        nt.links.new(tc.outputs["UV"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    return mat


def build_materials():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    tex_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "textures"))
    tex = generate_textures(tex_dir)

    make_pbr_material("MAT_StonePlaza", (0.88, 0.84, 0.77), roughness=0.86, image_path=tex["plaza"], uv_scale=2.2)
    make_pbr_material("MAT_Sidewalk", (0.91, 0.87, 0.80), roughness=0.85)
    make_pbr_material("MAT_Curb", (0.76, 0.72, 0.66), roughness=0.84)
    make_pbr_material("MAT_EarthBase", (0.68, 0.62, 0.54), roughness=0.92)
    make_pbr_material("MAT_Asphalt", (0.16, 0.17, 0.20), roughness=0.90)
    make_pbr_material("MAT_RoadWhite", (0.94, 0.92, 0.88), roughness=0.72)
    make_pbr_material("MAT_RoadYellow", (0.90, 0.68, 0.20), roughness=0.70)
    make_pbr_material("MAT_Grass", (0.39, 0.54, 0.25), roughness=0.90)

    make_pbr_material("MAT_ConcreteLight", (0.89, 0.86, 0.80), roughness=0.82)
    make_pbr_material("MAT_ConcreteMid", (0.75, 0.71, 0.65), roughness=0.84)
    make_pbr_material("MAT_CreviceAO", (0.48, 0.44, 0.39), roughness=0.92)
    make_pbr_material("MAT_TerracottaPot", (0.72, 0.36, 0.24), roughness=0.78)
    make_pbr_material("MAT_Rock", (0.58, 0.56, 0.52), roughness=0.88)
    make_pbr_material("MAT_ConcreteDark", (0.28, 0.30, 0.34), roughness=0.82)
    make_pbr_material("MAT_MetalRoof", (0.36, 0.40, 0.46), roughness=0.45, metallic=0.55)
    make_pbr_material("MAT_Checkerboard", (0.9, 0.9, 0.9), roughness=0.60, image_path=tex["checker"], uv_scale=1.0)
    make_pbr_material("MAT_SafetyNet", (0.82, 0.88, 0.92), roughness=0.85)
    net_mat = bpy.data.materials["MAT_SafetyNet"]
    net_bsdf = net_mat.node_tree.nodes.get("Principled BSDF")
    if "Alpha" in net_bsdf.inputs:
        net_bsdf.inputs["Alpha"].default_value = 0.16
    net_mat.blend_method = "BLEND" if hasattr(net_mat, "blend_method") else "HASHED"
    make_pbr_material("MAT_Sandstone", (0.84, 0.77, 0.66), roughness=0.84)
    make_pbr_material("MAT_BrickRed", (0.63, 0.30, 0.22), roughness=0.86, image_path=tex["brick"], uv_scale=0.8)
    make_pbr_material("MAT_SlateRoof", (0.18, 0.20, 0.25), roughness=0.62, metallic=0.15)
    make_pbr_material("MAT_Timber", (0.50, 0.33, 0.19), roughness=0.78)
    make_pbr_material("MAT_DarkMetal", (0.11, 0.12, 0.15), roughness=0.40, metallic=0.72)
    make_pbr_material("MAT_BrushedSteel", (0.62, 0.65, 0.70), roughness=0.32, metallic=0.82)

    make_pbr_material("MAT_Glass", (0.42, 0.64, 0.74), roughness=0.08, metallic=0.12)
    make_pbr_material("MAT_WarmGlass", (0.95, 0.80, 0.45), roughness=0.22, emission=(0.98, 0.76, 0.36), emission_strength=0.65)
    make_pbr_material("MAT_AccentBlue", (0.17, 0.37, 0.52), roughness=0.48)
    make_pbr_material("MAT_AccentGold", (0.82, 0.58, 0.16), roughness=0.38, metallic=0.35)
    make_pbr_material("MAT_AccentRed", (0.72, 0.21, 0.14), roughness=0.45)

    make_pbr_material("MAT_Trunk", (0.36, 0.24, 0.15), roughness=0.90)
    make_pbr_material("MAT_LeafOak", (0.29, 0.46, 0.20), roughness=0.85)
    make_pbr_material("MAT_LeafPine", (0.17, 0.32, 0.18), roughness=0.86)
    make_pbr_material("MAT_LeafAutumn", (0.82, 0.45, 0.14), roughness=0.82)
    make_pbr_material("MAT_LeafBlossom", (0.89, 0.58, 0.65), roughness=0.82)

    make_pbr_material("MAT_CarNavy", (0.16, 0.30, 0.45), roughness=0.28, metallic=0.35)
    make_pbr_material("MAT_CarCream", (0.89, 0.86, 0.79), roughness=0.32, metallic=0.15)
    make_pbr_material("MAT_CarRed", (0.72, 0.20, 0.15), roughness=0.28, metallic=0.35)

    out_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "materials.blend"))
    bpy.ops.wm.save_as_mainfile(filepath=out_path)
    print(f"Saved {len(bpy.data.materials)} materials to {out_path}")


if __name__ == "__main__":
    build_materials()
