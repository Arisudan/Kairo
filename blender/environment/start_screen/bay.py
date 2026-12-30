"""The far layer of the start screen: KAIRO's own city and airport at golden hour, seen from across the bay.

Input: world.blend (see render.sh). The city, marina and airport are the game's own scene; the hills behind
the airport, the trees on the station yard and the boats under way are set dressing for the picture.
"""
import bpy, sys, math, os, time, json
from mathutils import Vector
A=sys.argv[sys.argv.index('--')+1:]; J=A[0]; O=json.loads(A[1]) if len(A)>1 else {}
opt=lambda k,d: O.get(k,d)
t0=time.time(); HERE=os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.open_mainfile(filepath=J+'/world.blend'); sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.shading_system=True
P=lambda x,y,z: Vector((x,-z,y))
def lin(h): return tuple((c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4) for c in ((h>>16&255)/255,(h>>8&255)/255,(h&255)/255))
for o in list(sc.objects):
    if o.type in ('LIGHT','CAMERA'): bpy.data.objects.remove(o)
def under(o,name):
    while o:
        if o.name==name: return True
        o=o.parent
    return False
for o in list(sc.objects):
    if o.type!='MESH': continue
    if o.name in ('Mesh_10',) or under(o,'Mesh_11') : o.hide_render=True
    if max(o.dimensions)>3000: o.hide_render=True
# ---- the windows
mat=None
for o in sc.objects:
    if o.type=='MESH' and '_ASIZE' in o.data.attributes:
        if not mat:
            mat=bpy.data.materials.new('facade'); mat.use_nodes=True; nt=mat.node_tree; b=nt.nodes['Principled BSDF']
            s=nt.nodes.new('ShaderNodeScript'); s.mode='EXTERNAL'; s.filepath=HERE+'/facade.osl'; s.update()
            def at(n): a=nt.nodes.new('ShaderNodeAttribute'); a.attribute_name=n; return a
            u,sz,w,g,l=[at(n) for n in ('_AUV','_ASIZE','_AWALL','_AGLASS','_ALOOK')]
            L=nt.links.new
            L(u.outputs['Vector'],s.inputs['At']); L(sz.outputs['Color'],s.inputs['Size']); L(sz.outputs['Alpha'],s.inputs['OpenY']); L(w.outputs['Color'],s.inputs['Wall']); L(g.outputs['Color'],s.inputs['Glass']); L(l.outputs['Color'],s.inputs['Look']); L(l.outputs['Alpha'],s.inputs['Bars'])
            s.inputs['Night'].default_value=opt('night',0.75)
            L(s.outputs['Base'],b.inputs['Base Color']); L(s.outputs['Rough'],b.inputs['Roughness']); L(s.outputs['Metal'],b.inputs['Metallic']); L(s.outputs['Glow'],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=opt('glow',1.6)
        o.data.materials.clear(); o.data.materials.append(mat)
# ---- colours the export lost, and grass over the roof of the underground yard
def plain(name,c1,c2,rough=.9,bump=0,scale=1):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; L=nt.links.new; oi=nt.nodes.new('ShaderNodeObjectInfo'); g=nt.nodes.new('ShaderNodeNewGeometry')
    n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=6; L(g.outputs['Position'],n.inputs['Vector'])
    ad=nt.nodes.new('ShaderNodeMath'); ad.inputs[1].default_value=.55; ad.operation='MULTIPLY'; L(oi.outputs['Random'],ad.inputs[0]); a2=nt.nodes.new('ShaderNodeMath'); L(ad.outputs[0],a2.inputs[0]); L(n.outputs['Fac'],a2.inputs[1])
    mx=nt.nodes.new('ShaderNodeValToRGB'); mx.color_ramp.elements[0].position=.35; mx.color_ramp.elements[1].position=1.1 if False else 1; mx.color_ramp.elements[0].color=(*lin(c1),1); mx.color_ramp.elements[1].color=(*lin(c2),1); L(a2.outputs[0],mx.inputs['Fac']); L(mx.outputs['Color'],b.inputs['Base Color']); b.inputs['Roughness'].default_value=rough
    if bump: bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Distance'].default_value=bump; L(n.outputs['Fac'],bu.inputs['Height']); L(bu.outputs['Normal'],b.inputs['Normal'])
    return m
wood=plain('wood',0x2c4a22,0x6d7d33,bump=1.2,scale=1.3); grass=plain('grass',0x3c5a26,0x7c8a3e,scale=.12)
for o in sc.objects:
    if o.type=='MESH' and under(o,'Hills_Woods'): o.data.materials.clear(); o.data.materials.append(wood)
u=bpy.data.objects.get('Underground')
if u: u.data.materials.clear(); u.data.materials.append(grass)
# ---- the sea
def sea():
    me=bpy.data.meshes.new('sea'); R=60000; me.from_pydata([(-R,-R,-.35),(R,-R,-.35),(R,R,-.35),(-R,R,-.35)],[],[(0,1,2,3)]); o=bpy.data.objects.new('sea',me); sc.collection.objects.link(o)
    m=bpy.data.materials.new('sea'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; L=nt.links.new
    b.inputs['Base Color'].default_value=(.005,.036,.045,1); b.inputs['Roughness'].default_value=.05; b.inputs['IOR'].default_value=1.33
    g=nt.nodes.new('ShaderNodeNewGeometry'); prev=None; cam=nt.nodes.new('ShaderNodeCameraData')
    # Swell, waves and ripples; each fades out where it would be finer than a pixel.
    for scale,dist,strength in ((.03,900000,.30),(.16,2600,.30),(.62,800,.13),(2.3,260,.05)):
        mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,.5+scale); mp.inputs['Scale'].default_value=(scale,scale*2.1,scale)
        n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Detail'].default_value=4; n.inputs['Scale'].default_value=1; n.inputs['Distortion'].default_value=.4
        L(g.outputs['Position'],mp.inputs['Vector']); L(mp.outputs['Vector'],n.inputs['Vector'])
        r=nt.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value=dist*.35; r.inputs['From Max'].default_value=dist; r.inputs['To Min'].default_value=opt('chop',.8); r.inputs['To Max'].default_value=.12*opt('chop',.8)
        L(cam.outputs['View Distance'],r.inputs['Value'])
        bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Distance'].default_value=strength/ (scale*14); L(n.outputs['Fac'],bu.inputs['Height']); L(r.outputs['Result'],bu.inputs['Strength'])
        if prev: L(prev.outputs['Normal'],bu.inputs['Normal'])
        prev=bu
    L(prev.outputs['Normal'],b.inputs['Normal'])
    me.materials.append(m)
sea()
# ---- the sky, and the sun in it
az,el=[math.radians(v) for v in opt('sun',[36,6.5])]
w=bpy.data.worlds.new('sky'); sc.world=w; w.use_nodes=True; nt=w.node_tree; L=nt.links.new; bg=nt.nodes['Background']
s=nt.nodes.new('ShaderNodeScript'); s.mode='INTERNAL'
tx=bpy.data.texts.new('sky.osl'); tx.write('''shader sky(output point UV = 0, output float Dim = 1) {
  vector d = -normalize(I); float az = atan2(d[0], d[1]), el = asin(clamp(d[2], -1, 1));
  UV = point(az / M_2PI + 0.5, clamp(abs(el) / (M_PI / 3), 0.002, 0.998), 0); Dim = el < 0 ? 0.6 : 1;
}'''); s.script=tx; s.update()
im=nt.nodes.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(J+'/sky.png'); im.image.colorspace_settings.name='Non-Color'; im.interpolation='Cubic'
gm=nt.nodes.new('ShaderNodeGamma'); gm.inputs['Gamma'].default_value=2.2; sc2=nt.nodes.new('ShaderNodeVectorMath'); sc2.operation='SCALE'; sc2.inputs['Scale'].default_value=2.5*opt('skyI',1)
L(s.outputs['UV'],im.inputs['Vector']); L(im.outputs['Color'],gm.inputs['Color']); L(gm.outputs['Color'],sc2.inputs['Vector']); L(sc2.outputs['Vector'],bg.inputs['Color'])
# The camera sees the sky as painted; the world is lit by a little more of it.
lp=nt.nodes.new('ShaderNodeLightPath'); mx=nt.nodes.new('ShaderNodeMix'); mx.inputs['A'].default_value=opt('fill',1.5); mx.inputs['B'].default_value=1.0; L(lp.outputs['Is Camera Ray'],mx.inputs['Factor']); L(mx.outputs['Result'],bg.inputs['Strength'])
def sun(name,az,el,color,power,size):
    d=Vector((math.sin(az)*math.cos(el),math.cos(az)*math.cos(el),math.sin(el))); l=bpy.data.lights.new(name,'SUN'); l.color=lin(color); l.energy=power; l.angle=math.radians(size)
    o=bpy.data.objects.new(name,l); sc.collection.objects.link(o); o.rotation_euler=d.to_track_quat('Z','Y').to_euler(); return o
sun('sun',az,el,0xffa45c,opt('sunI',5.0),1.2)
if opt('key',2.2): sun('key',math.radians(opt('keyAz',-72)),math.radians(16),0xffb27a,opt('key',2.2),14)
# ---- the camera
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
pos,look=P(*opt('pos',[-430,62,-60])),P(*opt('look',[-60,14,-360])); co.location=pos; co.rotation_euler=(pos-look).to_track_quat('Z','Y').to_euler()
cam.sensor_fit='HORIZONTAL'; cam.angle_x=math.radians(opt('fov',58)); cam.clip_end=200000; cam.clip_start=.05
# Distant ranges behind the airport and the city: ridged noise, worn into valleys, forest below and rock above.
import numpy as np
def ranges():
    rng=np.random.default_rng(opt('mseed',11)); perm=rng.random((256,256))*2*np.pi
    def noise(x,y):
        xi,yi=np.floor(x).astype(int),np.floor(y).astype(int); fx,fy=x-xi,y-yi; s=lambda t:t*t*t*(t*(t*6-15)+10)
        def g(a,b): t=perm[(xi+a)&255,(yi+b)&255]; return np.cos(t)*(fx-a)+np.sin(t)*(fy-b)
        u,v=s(fx),s(fy); return ((g(0,0)*(1-u)+g(1,0)*u)*(1-v)+(g(0,1)*(1-u)+g(1,1)*u)*v)*1.5
    N=opt('mres',900); az=np.radians(np.linspace(-30,150,N)); d=np.geomspace(2600,26000,N//2); A,D=np.meshgrid(az,d); X=np.sin(A)*D; Y=np.cos(A)*D
    wx,wy=X/5200+.35*noise(X/3000+9,Y/3000),Y/5200+.35*noise(X/3000,Y/3000+5)
    h=np.zeros_like(X); amp,f,w=1.,1.,1.
    for i in range(9):
        r=1-np.abs(noise(wx*f+i*17.3,wy*f-i*9.1)); r=r*r*w; h+=r*amp; w=np.clip(r*1.5,0,1); amp*=.46; f*=2.07
    h=h/1.75-.42
    deg=np.degrees(A); side=np.interp(deg,[-30,5,30,44,58,80,110,150],[.30,.34,.30,.38,.72,1.0,1.05,.8])   # low by the sun, high to the right
    shore=np.clip((D-2700-500*noise(A*9,A*3+2))/2600,0,1)**.8; tall=np.interp(D,[2600,7000,14000,26000],[430,1150,2300,3300])
    Z=np.where(shore>0,h*side*shore*tall,-30)-6
    M=len(d); v=np.stack([X,Y,Z],-1).reshape(-1,3); i=np.arange(M-1)[:,None]*N+np.arange(N-1)[None]; f4=np.stack([i,i+1,i+N+1,i+N],-1).reshape(-1,4)
    me=bpy.data.meshes.new('ranges'); me.vertices.add(len(v)); me.vertices.foreach_set('co',v.ravel()); me.loops.add(f4.size); me.loops.foreach_set('vertex_index',f4.ravel()); me.polygons.add(len(f4)); me.polygons.foreach_set('loop_start',np.arange(0,f4.size,4)); me.polygons.foreach_set('use_smooth',np.ones(len(f4),bool)); me.update()
    o=bpy.data.objects.new('ranges',me); sc.collection.objects.link(o)
    m=bpy.data.materials.new('ranges'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; L=nt.links.new; b.inputs['Roughness'].default_value=.95; b.inputs['Specular IOR Level'].default_value=.1
    g=nt.nodes.new('ShaderNodeNewGeometry'); n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=.012; n.inputs['Detail'].default_value=9; n.inputs['Roughness'].default_value=.66; L(g.outputs['Position'],n.inputs['Vector'])
    fo=nt.nodes.new('ShaderNodeValToRGB'); fo.color_ramp.elements[0].position=.36; fo.color_ramp.elements[1].position=.66; fo.color_ramp.elements[0].color=(*lin(0x1d3019),1); fo.color_ramp.elements[1].color=(*lin(0x5a6434),1); L(n.outputs['Fac'],fo.inputs['Fac'])
    sp=nt.nodes.new('ShaderNodeSeparateXYZ'); L(g.outputs['Normal'],sp.inputs[0]); st=nt.nodes.new('ShaderNodeMapRange'); st.inputs['From Min'].default_value=.80; st.inputs['From Max'].default_value=.62; L(sp.outputs['Z'],st.inputs['Value'])
    mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; L(st.outputs['Result'],mx.inputs['Factor']); L(fo.outputs['Color'],mx.inputs[6]); mx.inputs[7].default_value=(*lin(0x6a5b4e),1); L(mx.outputs[2],b.inputs['Base Color'])
    bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Distance'].default_value=26; bu.inputs['Strength'].default_value=.8; L(n.outputs['Fac'],bu.inputs['Height']); L(bu.outputs['Normal'],b.inputs['Normal']); me.materials.append(m)
ranges()
# Planting on the yard roof, and boats out in the bay
import random
random.seed(4)
def ico(name,r,sub,mat,rough=.28):
    import bmesh; bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=r)
    from mathutils import noise
    for v in bm.verts: v.co*=1+rough*noise.noise(v.co*1.3+Vector((r*7,3,1)))+rough*.6*noise.noise(v.co*3.4)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    for f in me.polygons: f.use_smooth=True
    return me
crowns=[ico('crown%d'%i,1,3,wood) for i in range(5)]
def grove(x0,x1,z0,z1,n,lo=2.6,hi=5):
    for _ in range(n):
        x,z,r=random.uniform(x0,x1),random.uniform(z0,z1),random.uniform(lo,hi)*random.choice((.55,.8,1));
        if math.sin(x*.07)+math.sin(z*.23+x*.03)>.9: continue
        o=bpy.data.objects.new('grove',random.choice(crowns)); sc.collection.objects.link(o); o.location=P(x,r*.95,z); o.scale=(r,r,r*random.uniform(.8,1.15)); o.rotation_euler[2]=random.uniform(0,6)
U=bpy.data.objects.get('Underground')
if U:
    c=[U.matrix_world@Vector(v) for v in U.bound_box]; grove(min(v.x for v in c)+4,max(v.x for v in c)-4,-max(v.y for v in c)+4,-min(v.y for v in c)-4,420)
def flatmat(name,c,rough=.4):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*lin(c),1); b.inputs['Roughness'].default_value=rough; return m
white,sailm,dark=flatmat('hull',0xf2efe8,.25),flatmat('sail',0xfff6e6,.8),flatmat('glass',0x1b2730,.08)
def loft(name,rings,mat,close=True):
    n=len(rings[0]); v=[p for r in rings for p in r]; f=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(len(rings)-1) for j in range(n)]; f+= [tuple(range(n-1,-1,-1)),tuple((len(rings)-1)*n+j for j in range(n))]
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.materials.append(mat); me.update(); return me
def hull(L,B,H):
    R=[]
    for i in range(15):
        t=i/14; w=B/2*(1-max(0,(t-.45)/.55)**2.2)*(.86+.14*min(1,t*4)); top=H*(1+.35*t*t); x=(t-.5)*L
        R.append([(x,w,top),(x,w*.92,.2*H),(x,w*.45,-.3),(x,-w*.45,-.3),(x,-w*.92,.2*H),(x,-w,top)])
    return loft('hull',R,white)
def put(me,parent,loc=(0,0,0)): o=bpy.data.objects.new(me.name,me); sc.collection.objects.link(o); o.parent=parent; o.location=loc; return o
def sailboat(x,z,yaw,L=13):
    e=bpy.data.objects.new('boat',None); sc.collection.objects.link(e); e.location=P(x,-.3,z); e.rotation_euler=(.10,0,yaw); put(hull(L,L*.28,L*.09),e)
    def sail(ax,az,bx,bz,cx,cz,belly):
        n=10; v=[]; f=[]
        for i in range(n+1):
            for j in range(n+1):
                a,b=i/n,j/n; x0=ax+(bx-ax)*b; z0=az+(bz-az)*b; x1=cx+(x0-cx)*(1-a); z1=cz+(z0-cz)*(1-a); v.append((x1,belly*math.sin(math.pi*b)*(1-a)*(1+a),z1))
        for i in range(n):
            for j in range(n): k=i*(n+1)+j; f.append((k,k+1,k+n+2,k+n+1))
        me=bpy.data.meshes.new('sail'); me.from_pydata(v,[],f); me.materials.append(sailm); [setattr(q,'use_smooth',True) for q in me.polygons]; put(me,e)
    H=L*1.25; sail(L*.04,L*.18,-L*.42,L*.2,L*.03,H,L*.06); sail(L*.47,L*.14,L*.08,L*.16,L*.05,H*.86,L*.07)
    me=bpy.data.meshes.new('mast'); me.from_pydata([(L*.03+a*.07,b*.07,c) for c in (0,H*1.02) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))],[],[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]); me.materials.append(white); put(me,e)
def yacht(x,z,yaw,L=34,wake=True):
    e=bpy.data.objects.new('yacht',None); sc.collection.objects.link(e); e.location=P(x,-.3,z); e.rotation_euler=(0,0,yaw); put(hull(L,L*.23,L*.085),e)
    def deck(x0,x1,w,z0,z1,m,rake=.6): 
        r=[[(x0,s*w/2,z0) for s in(1,-1)]+[(x0+.3,-w/2,z1),(x0+.3,w/2,z1)],[(x1,s*w/2*.8,z0) for s in(1,-1)]+[(x1-(z1-z0)*rake*2,-w/2*.75,z1),(x1-(z1-z0)*rake*2,w/2*.75,z1)]]; put(loft('deck',r,m),e)
    k=L/34; z=L*.09
    for i,(a,b,w) in enumerate(((-13,8,6.2),(-10,5,5.4),(-6,1.5,4.2))): deck(a*k,b*k,w*k,z,z+1.1*k,dark); deck((a-1.2)*k,(b+.6)*k,(w+.5)*k,z+1.1*k,z+1.75*k,white,.3); z+=2.3*k
    if wake:
        m=bpy.data.materials.new('wake'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(.9,.92,.92,1); b.inputs['Roughness'].default_value=.9; g=nt.nodes.new('ShaderNodeNewGeometry'); n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=.35; n.inputs['Detail'].default_value=8; at=nt.nodes.new('ShaderNodeAttribute'); at.attribute_name='fade'; ma=nt.nodes.new('ShaderNodeMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=2.4; ma.inputs[2].default_value=-1.45; L_=nt.links.new; L_(g.outputs['Position'],n.inputs['Vector']); L_(n.outputs['Fac'],ma.inputs[0]); a=nt.nodes.new('ShaderNodeMath'); a.use_clamp=True; L_(ma.outputs[0],a.inputs[0]); L_(at.outputs['Fac'],a.inputs[1]); mu=nt.nodes.new('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.use_clamp=True; L_(a.outputs[0],mu.inputs[0]); L_(at.outputs['Fac'],mu.inputs[1]); L_(mu.outputs[0],b.inputs['Alpha'])
        v=[];f=[];fa=[]; n1=40
        for i in range(n1+1):
            t=i/n1; xx=L*.45-t*L*5.5; ww=L*.10+t*L*.62
            for s,q in ((-1,.15),(-.72,1),(-.3,.25),(0,.9*(1-t)),(.3,.25),(.72,1),(1,.15)): v.append((xx,s*ww,.05)); fa.append(q*(1-t)**1.2)
        for i in range(n1):
            for j in range(6): k0=i*7+j; f.append((k0,k0+1,k0+8,k0+7))
        me=bpy.data.meshes.new('wake'); me.from_pydata(v,[],f); me.attributes.new('fade','FLOAT','POINT').data.foreach_set('value',fa); me.materials.append(m); put(me,e)
for b in opt('sails',[]): sailboat(*b)
for b in opt('yachts',[]): yacht(*b)
r=sc.render; r.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.shading_system=True; cy.samples=opt('spp',24); cy.use_adaptive_sampling=True; cy.adaptive_threshold=opt('noise',.03); cy.use_denoising=True; cy.max_bounces=5; cy.sample_clamp_indirect=4; cy.sample_clamp_direct=0
r.resolution_x,r.resolution_y=opt('size',[960,540]); r.resolution_percentage=100; r.threads_mode='FIXED'; r.threads=opt('threads',7)
sc.view_settings.view_transform='AgX'; sc.view_settings.look=opt('grade','AgX - Medium High Contrast'); sc.view_settings.exposure=opt('ev',0)
vl=sc.view_layers[0]; vl.use_pass_z=True
sc.use_nodes=True; ct=sc.node_tree; ct.nodes.clear(); rl=ct.nodes.new('CompositorNodeRLayers'); fo=ct.nodes.new('CompositorNodeOutputFile'); fo.base_path=J+'/exr'; fo.format.file_format='OPEN_EXR'; fo.format.color_depth='32'; fo.file_slots.clear()
tag=opt('tag','plate')
for n,k in (('rgb','Image'),('z','Depth')): fo.file_slots.new(tag+'-'+n+'-'); ct.links.new(rl.outputs[k],fo.inputs[-1])
cm=ct.nodes.new('CompositorNodeComposite'); ct.links.new(rl.outputs['Image'],cm.inputs[0])
json.dump(dict(m=[list(v) for v in co.matrix_world],ax=cam.angle_x,shift=[cam.shift_x,cam.shift_y]),open(J+'/exr-cam-'+tag+'.json','w')) if os.path.isdir(J) else None
r.image_settings.file_format='PNG'; r.filepath=opt('out',J+'/plate.png'); r.use_persistent_data=False
print('ready',round(time.time()-t0),flush=True); bpy.ops.render.render(write_still=True); print('rendered',round(time.time()-t0),flush=True)
