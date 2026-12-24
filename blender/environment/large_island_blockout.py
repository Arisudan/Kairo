"""Procedural KAIRO large-island blockout for Blender 4.2+.

Run:
  blender -b --python blender/environment/large_island_blockout.py -- --output /tmp/kairo_large_island_blockout.glb

All coordinates are metres. Prototype only; not connected to the runtime.
"""
from __future__ import annotations
import argparse, math, os, sys
import bpy
from mathutils import Vector

COLLECTION = "KAIRO_Large_Island_Blockout"
COLORS = {
    "ocean": (0.035, 0.16, 0.21, 1), "sand": (0.78, 0.68, 0.50, 1),
    "rock": (0.34, 0.32, 0.28, 1), "grass": (0.28, 0.43, 0.23, 1),
    "highland": (0.20, 0.34, 0.20, 1), "road": (0.15, 0.17, 0.18, 1),
    "civic": (0.76, 0.61, 0.39, 1), "residential": (0.80, 0.72, 0.57, 1),
    "research": (0.26, 0.48, 0.51, 1), "harbour": (0.55, 0.40, 0.29, 1),
    "industrial": (0.48, 0.48, 0.43, 1), "innovation": (0.43, 0.56, 0.49, 1),
    "airport": (0.59, 0.62, 0.58, 1), "park": (0.38, 0.56, 0.31, 1),
    "water": (0.08, 0.30, 0.36, 1), "white": (0.91, 0.87, 0.77, 1),
}
MATERIALS = {}
DISTRICTS = [
    ("Civic_Core", "civic", 0, 0, 46, 38, "Town Hall, market square, civic services and transit"),
    ("North_Residential", "residential", -28, 53, 68, 46, "Homes, school, clinic, pocket parks and local shops"),
    ("East_Residential", "residential", 70, 22, 64, 48, "Mixed homes, apartments, sports ground and retail"),
    ("Research_Robotics", "research", -78, 20, 58, 48, "Robotics, mapping, computer vision and sensor labs"),
    ("Harbour_Marina", "harbour", 66, -58, 64, 44, "Passenger terminal, fishing quay, freight and marina"),
    ("Industrial_Logistics", "industrial", -76, -61, 64, 48, "Warehouse, sawmill, workshops and materials yard"),
    ("Innovation_Campus", "innovation", 0, -62, 52, 40, "Maker spaces, electronics studios and learning campus"),
    ("Coastal_Airport_Future", "airport", 84, 66, 54, 30, "Future regional airfield, hangars and perimeter access"),
    ("Central_Green_Lake", "park", -8, 94, 74, 30, "Hill park, freshwater pond, trails and lookout"),
]

def material(key):
    if key not in MATERIALS:
        m = bpy.data.materials.new("MAT_KAIRO_" + key)
        m.diffuse_color = COLORS[key]
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = COLORS[key]
        bsdf.inputs["Roughness"].default_value = 0.86 if key != "water" else 0.3
        MATERIALS[key] = m
    return MATERIALS[key]

def add_cube(name, loc, dims, key, col, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for c in list(obj.users_collection): c.objects.unlink(obj)
    col.objects.link(obj)
    obj.data.materials.append(material(key))
    if bevel:
        mod = obj.modifiers.new("Soft_Edge", "BEVEL")
        mod.width, mod.segments = bevel, 2
    return obj

def coast_radius(a):
    wave = 1 + .055*math.sin(3*a+.5) + .035*math.sin(5*a-1.2) + .022*math.cos(8*a+.8)
    wave -= .12*math.exp(-((a-2.65)/.28)**2)
    wave -= .10*math.exp(-((a+.55)/.30)**2)
    return wave

def inside(x, z):
    a = math.atan2(z/126, x/154)
    r = math.sqrt((x/154)**2 + (z/126)**2)
    return r < coast_radius(a)

def height_at(x, z):
    ridge = 2.7*math.exp(-((x+22)/68)**2 - ((z-73)/34)**2)
    hill = 1.5*math.exp(-((x-72)/38)**2 - ((z+8)/46)**2)
    return max(.25, .55 + ridge + hill + .32*math.sin(x*.045)*math.cos(z*.038))

def build_terrain(col):
    step = 4.0
    xs = [-176+i*step for i in range(89)]
    zs = [-148+i*step for i in range(75)]
    verts, faces, shore, lookup = [], [], [], {}
    for iz,z in enumerate(zs):
        for ix,x in enumerate(xs):
            if inside(x,z):
                lookup[ix,iz] = len(verts)
                verts.append((x,height_at(x,z),z))
    for iz in range(len(zs)-1):
        for ix in range(len(xs)-1):
            keys = [(ix,iz),(ix+1,iz),(ix+1,iz+1),(ix,iz+1)]
            if all(k in lookup for k in keys):
                faces.append(tuple(lookup[k] for k in keys))
                cx,cz = (xs[ix]+xs[ix+1])/2,(zs[iz]+zs[iz+1])/2
                a = math.atan2(cz/126,cx/154)
                r = math.sqrt((cx/154)**2+(cz/126)**2)
                shore.append(r > coast_radius(a)-.10)
    mesh = bpy.data.meshes.new("MainIslandTerrain_Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material("grass"))
    mesh.materials.append(material("sand"))
    mesh.update()
    obj = bpy.data.objects.new("ENV_MainIsland_Terrain_340x280m", mesh)
    col.objects.link(obj)
    for poly,is_shore in zip(mesh.polygons,shore):
        poly.use_smooth = True
        if is_shore: poly.material_index = 1
    obj["design_dimensions_m"] = "approximately 340 x 280 including headlands"
    obj["grid_spacing_m"] = step
    # A sampled perimeter wall creates a natural cliff edge instead of a rectangular plinth.
    rim_verts, rim_faces = [], []
    samples = 160
    for i in range(samples):
        a = 2*pi*i/samples
        r = coast_radius(a)
        x, z = 154*r*math.cos(a), 126*r*math.sin(a)
        rim_verts.extend([(x,height_at(x,z),z),(x,-1.15,z)])
    for i in range(samples):
        j = (i+1) % samples
        rim_faces.append((2*i,2*j,2*j+1,2*i+1))
    rim_mesh = bpy.data.meshes.new("IslandCoastCliff_Mesh")
    rim_mesh.from_pydata(rim_verts, [], rim_faces)
    rim_mesh.materials.append(material("rock"))
    rim_mesh.update()
    rim_obj = bpy.data.objects.new("ENV_Island_Coastal_Cliff_Rim", rim_mesh)
    col.objects.link(rim_obj)
    for i,(x,z,w,d,rot) in enumerate([
        (-122,-8,14,32,.12),(95,-65,18,12,-.30),(20,-108,38,8,.05),(-70,92,30,8,-.12)
    ]):
        beach = add_cube(f"ENV_Beach_Sand_{i+1}",(x,.72,z),(w,.12,d),"sand",col,.18)
        beach.rotation_euler.y = rot

def add_road(name, points, width, col, key="road"):
    curve = bpy.data.curves.new(name+"_Curve","CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 1
    curve.bevel_depth = width*.5
    curve.bevel_resolution = 2
    spline = curve.splines.new("POLY")
    spline.points.add(len(points)-1)
    for p,(x,z) in zip(spline.points,points):
        p.co = (x,height_at(x,z)+.22,z,1)
    obj = bpy.data.objects.new(name,curve)
    col.objects.link(obj)
    obj.data.materials.append(material(key))
    return obj

def build_roads(col):
    roads = [
      ("ROAD_Coastal_Ring_12m",[(-112,-60),(-92,-82),(-62,-108),(0,-112),(64,-100),(100,-65),(125,-20),(125,20),(100,70),(55,95),(0,104),(-55,90),(-100,50),(-125,5),(-112,-55)],12),
      ("ROAD_Civic_EastWest_10m",[(-118,0),(-80,0),(-44,0),(0,0),(42,2),(82,18),(118,44)],10),
      ("ROAD_West_NorthSouth_8m",[(-76,94),(-72,58),(-70,20),(-50,-20),(-48,-62),(-38,-100)],8),
      ("ROAD_East_NorthSouth_8m",[(96,88),(88,55),(82,20),(78,-20),(80,-62),(78,-90)],8),
      ("ROAD_Innovation_Spine_8m",[(0,102),(0,66),(0,32),(0,0),(0,-30),(0,-62),(12,-102)],8),
      ("ROAD_North_Local_7m",[(-58,48),(-20,46),(12,44),(40,48)],7),
      ("ROAD_West_Local_7m",[(-106,28),(-82,40),(-52,36),(-36,18)],7),
      ("ROAD_East_Local_7m",[(42,42),(72,52),(104,42),(120,20)],7),
      ("ROAD_Industrial_Local_7m",[(-110,-45),(-78,-50),(-48,-48),(-22,-52)],7),
      ("ROAD_Harbour_Local_7m",[(34,-42),(58,-42),(82,-46),(96,-60)],7),
      ("ROAD_South_Local_7m",[(-36,-82),(-10,-88),(18,-84),(42,-76)],7),
    ]
    for name,pts,width in roads: add_road(name,pts,width,col)

def build_zones(col):
    for i,(name,key,x,z,w,d,purpose) in enumerate(DISTRICTS,1):
        pad = add_cube(f"ZONE_{i:02d}_{name}",(x,height_at(x,z)+.16,z),(w,.22,d),key,col,.8)
        pad["district"],pad["purpose"],pad["dimensions_m"] = name,purpose,f"{w} x {d}"
        for j,(dx,dz) in enumerate([(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)],1):
            add_cube(f"ZONE_{i:02d}_Corner_{j}",(x+dx,height_at(x+dx,z+dz)+.9,z+dz),(.45,1.8,.45),"white",col,.08)

def build_waterfront(col):
    add_cube("HARB_Basin_Water",(66,height_at(66,-78)+.40,-78),(42,.12,20),"water",col,.4)
    for i,x in enumerate((50,66,82),1):
        add_cube(f"HARB_Pier_{i}",(x,height_at(x,-72)+.70,-72),(4,.55,22),"harbour",col,.12)
    add_road("HARB_Breakwater_Walk",[(48,-94),(64,-104),(86,-104),(108,-92)],4,col,"rock")
    add_cube("PARK_Lake_Indicative",(-8,height_at(-8,94)+.40,94),(28,.08,12),"water",col,.5)
    add_road("PROMENADE_Civic_Waterfront",[(-28,-18),(-8,-23),(14,-22),(38,-16)],5,col,"sand")

def review_setup(scene):
    review = bpy.data.collections.new("KAIRO_Review_Only")
    scene.collection.children.link(review)
    bpy.ops.object.camera_add(location=(250,290,250))
    cam = bpy.context.object
    cam.name = "CAM_Large_Island_Overview"
    cam.rotation_euler = (Vector((0,0,0))-cam.location).to_track_quat("-Z","Y").to_euler()
    cam.data.type,cam.data.ortho_scale = "ORTHO",390
    for c in list(cam.users_collection): c.objects.unlink(cam)
    review.objects.link(cam)
    scene.camera = cam
    bpy.ops.object.light_add(type="AREA",location=(0,170,20))
    light = bpy.context.object
    light.name = "LIGHT_Large_Island_Review"
    light.data.energy,light.data.shape,light.data.size = 18000,"DISK",150
    for c in list(light.users_collection): c.objects.unlink(light)
    review.objects.link(light)
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x,scene.render.resolution_y = 1600,1200
    scene.render.resolution_percentage = 75
    scene.view_settings.view_transform = "AgX"

def create_scene(output_path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.world = bpy.data.worlds.new("KAIRO_Island_Review_World")
    scene.world.color = (.04,.11,.15)
    col = bpy.data.collections.new(COLLECTION)
    scene.collection.children.link(col)
    add_cube("ENV_Ocean_Plane_440x380m",(0,-1.25,0),(440,.3,380),"ocean",col)
    build_terrain(col)
    build_roads(col)
    build_zones(col)
    build_waterfront(col)
    review_setup(scene)
    bpy.ops.object.select_all(action="DESELECT")
    exports = [o for o in col.objects if o.type in {"MESH","CURVE"}]
    for obj in exports: obj.select_set(True)
    bpy.context.view_layer.objects.active = exports[0]
    os.makedirs(os.path.dirname(os.path.abspath(output_path)),exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(output_path),export_format="GLB",
        use_selection=True,export_apply=True,export_yup=True,export_materials="EXPORT")
    print(f"KAIRO island blockout: {output_path}; objects={len(exports)}; districts={len(DISTRICTS)}")

def parse_args():
    argv = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--output",default=os.path.join(os.getcwd(),"kairo_large_island_blockout.glb"))
    return parser.parse_args(argv)

if __name__ == "__main__":
    create_scene(parse_args().output)
