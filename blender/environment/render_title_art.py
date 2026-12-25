"""Path-traced title-menu backgrounds (public/entry/menu-*.webp).

Input: world.glb, the running game's scene saved with three's GLTFExporter (static
mesh batching off), in the working directory, and world.blend made from it with
bpy.ops.import_scene.gltf. Needs Blender 5.x, or `pip install bpy` on Python 3.13.

    python render_title_art.py <out_dir> <scale 1> <samples 72> [shot ...]
"""
import bpy,sys,math,json
from mathutils import Vector
args=sys.argv[1:]; out, scale, samples = args[0], float(args[1]), int(args[2]); only=args[3:] 
def lin(h):
    h=h.lstrip('#'); return tuple(((int(h[i:i+2],16)/255)/12.92 if int(h[i:i+2],16)/255<=0.04045 else (((int(h[i:i+2],16)/255)+0.055)/1.055)**2.4) for i in (0,2,4))+(1.0,)
P=lambda p: Vector((p[0],-p[2],p[1]))
SHOTS={
 'continue':dict(pos=[-46,13,48],look=[4,5,-8],sky=['#f6d3a0','#f0a070','#7c7fb0','#23417a'],sun='#ffb066',sunI=4.2,sunDir=(-0.55,-0.75,0.36),amb=0.75,fov=40),
 'newgame':dict(pos=[78,9,36],look=[30,6,-6],sky=['#ffe0ac','#ff9d6e','#a9849f','#2f4a7c'],sun='#ff9a52',sunI=4.6,sunDir=(0.9,-0.25,0.2),amb=0.7,fov=40),
 'settings':dict(pos=[27,10,24],look=[-2,6,-6],sky=['#e8865f','#8a4f7e','#2e3568','#0b1234'],sun='#ff7a48',sunI=2.6,sunDir=(-0.8,-0.5,0.22),amb=1.1,fov=42,glow=2.0,ev=0.7),
 'about':dict(pos=[350,17,140],look=[381,5,103],sky=['#fff0c8','#cfe3dc','#6fb0d2','#24588f'],sun='#ffd28c',sunI=4.0,sunDir=(-0.5,-0.7,0.45),amb=0.9,fov=40),
}
for name,s in SHOTS.items():
  if only and name not in only: continue
  for mobile in (False,True):
    bpy.ops.wm.open_mainfile(filepath='world.blend')
    sc=bpy.context.scene
    for o in list(sc.objects):
        if o.type in ('LIGHT','CAMERA'): bpy.data.objects.remove(o)
    # Sea: glossy, rippled water in place of the game's flat textured plane.
    water=bpy.data.objects.get('Mesh_2')
    m=bpy.data.materials.new('sea'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=lin('#14505a'); b.inputs['Roughness'].default_value=0.08; b.inputs['IOR'].default_value=1.33
    tc=nt.nodes.new('ShaderNodeNewGeometry'); n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=0.35; n.inputs['Detail'].default_value=3
    bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=0.35; bu.inputs['Distance'].default_value=0.6
    nt.links.new(tc.outputs['Position'],n.inputs['Vector']); nt.links.new(n.outputs['Fac'],bu.inputs['Height']); nt.links.new(bu.outputs['Normal'],b.inputs['Normal'])
    water.data.materials.clear(); water.data.materials.append(m); water.scale*=5
    if s.get('glow'):
        # Lit windows at dusk: pale warm surfaces give off light.
        for mat in bpy.data.materials:
            if not mat.use_nodes: continue
            p=mat.node_tree.nodes.get('Principled BSDF')
            if not p or p.inputs['Base Color'].is_linked: continue
            r,g,bl,_=p.inputs['Base Color'].default_value
            used=[o for o in sc.objects if o.type=='MESH' and mat.name in o.data.materials]
            # Only small pieces: sand and pavements share these colours.
            if r>0.75 and 0.45<g<0.85 and bl<0.45 and all(max(o.dimensions)<8 for o in used):
                p.inputs['Emission Color'].default_value=(r,g*0.85,bl*0.6,1); p.inputs['Emission Strength'].default_value=s['glow']
    w=bpy.data.worlds.new('sky'); sc.world=w; w.use_nodes=True; nt=w.node_tree
    g=nt.nodes.new('ShaderNodeTexCoord'); sep=nt.nodes.new('ShaderNodeSeparateXYZ'); ramp=nt.nodes.new('ShaderNodeValToRGB'); bg=nt.nodes['Background']
    nt.links.new(g.outputs['Generated'],sep.inputs[0]); nt.links.new(sep.outputs['Z'],ramp.inputs['Fac'])
    els=ramp.color_ramp.elements
    els[0].position=0.0; els[0].color=lin(s['sky'][0]); els[1].position=0.06; els[1].color=lin(s['sky'][1])
    for pos,c in ((0.2,s['sky'][2]),(0.6,s['sky'][3])): e=els.new(pos); e.color=lin(c)
    nt.links.new(ramp.outputs['Color'],bg.inputs['Color']); bg.inputs['Strength'].default_value=s['amb']
    sun=bpy.data.lights.new('sun','SUN'); sun.color=lin(s['sun'])[:3]; sun.energy=s['sunI']; sun.angle=math.radians(1.5)
    so=bpy.data.objects.new('sun',sun); sc.collection.objects.link(so)
    so.rotation_euler=Vector(s['sunDir']).normalized().to_track_quat('Z','Y').to_euler()
    cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
    pos,look=P(s['pos']),P(s['look'])
    size=(750,1400) if mobile else (1600,900)
    cam.sensor_fit='VERTICAL'; cam.angle_y=math.radians(62 if mobile else s['fov']); cam.clip_end=20000
    co.location=pos; co.rotation_euler=(pos-look).to_track_quat('Z','Y').to_euler()
    cam.dof.use_dof=False
    if not mobile: cam.shift_x=-0.06
    sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.cycles.max_bounces=6
    sc.render.resolution_x, sc.render.resolution_y = int(size[0]*scale), int(size[1]*scale)
    sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=s.get('ev',0.25)
    sc.render.image_settings.file_format='WEBP'; sc.render.image_settings.quality=80
    sc.render.filepath=f"{out}/menu-{name}{'-mobile' if mobile else ''}.webp"
    bpy.ops.render.render(write_still=True)
    print('DONE',name,mobile,flush=True)
    if scale<1: break
