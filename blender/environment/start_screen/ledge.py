"""The near layers of the start screen: the ledge and its planting, the Explorer, and the drone.

The Explorer is the game's own model in its own idle clip. mode is fg (the ledge, with the Explorer's
shadow on it), ex (the Explorer alone) or drone; the camera, sun and sky are those of bay.py.
"""
import bpy, sys, math, os, time, json, random
import numpy as np
from mathutils import Vector, Matrix, Euler
A=sys.argv[sys.argv.index('--')+1:]; J=A[0]; O=json.loads(A[1]); opt=lambda k,d:O.get(k,d); t0=time.time()
random.seed(7); rng=np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.shading_system=True
lin=lambda h: tuple((c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4) for c in ((h>>16&255)/255,(h>>8&255)/255,(h&255)/255))
AZ=math.radians(70); F=np.array([math.sin(AZ),math.cos(AZ),0]); R=np.array([math.cos(AZ),-math.sin(AZ),0]); U=np.array([0,0,1.])
def W(x,y,z): return x*R+y*F+z*U                                    # right, forward, up from the camera's feet
def Wa(p): p=np.asarray(p,float); return p[...,0:1]*R+p[...,1:2]*F+p[...,2:3]*U
EX,EY=-1.62,4.55                                                      # where the Explorer stands
# ---------- noise
perm=rng.random((256,256,3)); perm=perm*2-1; perm/=np.linalg.norm(perm,axis=-1,keepdims=True)
def n2(x,y,s=0):
    xi,yi=np.floor(x).astype(int),np.floor(y).astype(int); fx,fy=x-xi,y-yi; q=lambda t:t*t*t*(t*(t*6-15)+10)
    g=lambda a,b:(lambda v:v[...,0]*(fx-a)+v[...,1]*(fy-b))(perm[(xi+a+s*31)&255,(yi+b+s*17)&255]); u,v=q(fx),q(fy)
    return ((g(0,0)*(1-u)+g(1,0)*u)*(1-v)+(g(0,1)*(1-u)+g(1,1)*u)*v)*1.6
def fbm(x,y,o=5,s=0): return sum(n2(x*2.03**i,y*2.03**i,s+i)*.5**i for i in range(o))
def n3(p,s=0): return (n2(p[:,0]+p[:,2]*.37+s,p[:,1]+p[:,2]*.61,s)+n2(p[:,1]-p[:,0]*.29,p[:,2]+s*2.1,s+3)+n2(p[:,2]+p[:,1]*.43,p[:,0],s+5))/1.9
def fbm3(p,o=5,s=0): return sum(n3(p*2.07**i,s+i)*.5**i for i in range(o))
# ---------- materials
def node_mat(name): m=bpy.data.materials.new(name); m.use_nodes=True; return m,m.node_tree,m.node_tree.nodes['Principled BSDF'],m.node_tree.links.new
def ramp(nt,stops):
    r=nt.nodes.new('ShaderNodeValToRGB'); e=r.color_ramp.elements
    while len(e)<len(stops): e.new(.5)
    for el,(p,c) in zip(e,stops): el.position=p; el.color=(*lin(c),1)
    return r
def rock():
    m,nt,b,L=node_mat('rock'); g=nt.nodes.new('ShaderNodeNewGeometry')
    def noise(s,d=8,r=.62): n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=s; n.inputs['Detail'].default_value=d; n.inputs['Roughness'].default_value=r; L(g.outputs['Position'],n.inputs['Vector']); return n
    a,f=noise(1.7),noise(16,10,.72); c=ramp(nt,[(.30,0x3d3833),(.47,0x6b635a),(.60,0x978b7c),(.76,0xb7aa98)]); mi=nt.nodes.new('ShaderNodeMath'); mi.operation='ADD'; k=nt.nodes.new('ShaderNodeMath'); k.operation='MULTIPLY_ADD'; k.inputs[1].default_value=.55; k.inputs[2].default_value=-.27
    L(f.outputs['Fac'],k.inputs[0]); L(a.outputs['Fac'],mi.inputs[0]); L(k.outputs[0],mi.inputs[1]); L(mi.outputs[0],c.inputs['Fac'])
    v=nt.nodes.new('ShaderNodeTexVoronoi'); v.feature='DISTANCE_TO_EDGE'; v.inputs['Scale'].default_value=2.6; wp=nt.nodes.new('ShaderNodeVectorMath'); wp.operation='MULTIPLY_ADD'; wp.inputs[1].default_value=(.5,.5,.5); L(a.outputs['Color'],wp.inputs[0]); L(g.outputs['Position'],wp.inputs[2]); L(wp.outputs[0],v.inputs['Vector'])
    cr=nt.nodes.new('ShaderNodeMapRange'); cr.inputs['From Max'].default_value=.035; L(v.outputs['Distance'],cr.inputs['Value']); dk=nt.nodes.new('ShaderNodeMix'); dk.data_type='RGBA'; dk.inputs[6].default_value=(*lin(0x2c231d),1); L(cr.outputs['Result'],dk.inputs['Factor']); L(c.outputs['Color'],dk.inputs[7])
    sp=nt.nodes.new('ShaderNodeSeparateXYZ'); L(g.outputs['Normal'],sp.inputs[0]); mo=noise(3.2,6); ma=nt.nodes.new('ShaderNodeMath'); ma.operation='MULTIPLY'; L(sp.outputs['Z'],ma.inputs[0]); L(mo.outputs['Fac'],ma.inputs[1]); mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value=.55; mr.inputs['From Max'].default_value=.68; mr.inputs['To Max'].default_value=.75; L(ma.outputs[0],mr.inputs['Value'])
    gm=nt.nodes.new('ShaderNodeMix'); gm.data_type='RGBA'; L(mr.outputs['Result'],gm.inputs['Factor']); L(dk.outputs[2],gm.inputs[6]); gm.inputs[7].default_value=(*lin(0x5e6132),1); L(gm.outputs[2],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.88
    b1=nt.nodes.new('ShaderNodeBump'); b1.inputs['Distance'].default_value=.045; L(f.outputs['Fac'],b1.inputs['Height']); b2=nt.nodes.new('ShaderNodeBump'); b2.inputs['Distance'].default_value=.03; L(cr.outputs['Result'],b2.inputs['Height']); L(b1.outputs['Normal'],b2.inputs['Normal']); L(b2.outputs['Normal'],b.inputs['Normal']); return m
ROCK=rock()
def leafmat(name,stops,trans,rough=.42):
    m,nt,b,L=node_mat(name); at=nt.nodes.new('ShaderNodeAttribute'); at.attribute_name='tint'; c=ramp(nt,stops); L(at.outputs['Fac'],c.inputs['Fac']); L(c.outputs['Color'],b.inputs['Base Color']); b.inputs['Roughness'].default_value=rough; b.inputs['Specular IOR Level'].default_value=.35
    t=nt.nodes.new('ShaderNodeBsdfTranslucent'); h=nt.nodes.new('ShaderNodeHueSaturation'); h.inputs['Value'].default_value=1.5; h.inputs['Saturation'].default_value=1.15; L(c.outputs['Color'],h.inputs['Color']); L(h.outputs['Color'],t.inputs['Color']); mx=nt.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value=trans; L(b.outputs[0],mx.inputs[1]); L(t.outputs[0],mx.inputs[2]); L(mx.outputs[0],nt.nodes['Material Output'].inputs['Surface']); return m
GRASS=leafmat('grass',[(0,0x2f431a),(.45,0x566d26),(.8,0x8a8c3a),(1,0xb8a658)],.45,.5); LEAF=leafmat('leaf',[(0,0x1c3114),(.5,0x37521f),(.85,0x667a2c),(1,0x9a8a35)],.40); TREE=leafmat('treeleaf',[(0,0x23340f),(.5,0x46591c),(.8,0x8a7a26),(1,0xb87a24)],.45); PETAL=leafmat('petal',[(0,0xa81e14),(.6,0xd8391c),(1,0xf0702a)],.40,.5)
def flat(name,c,rough=.5,metal=0,glow=0):
    m,nt,b,L=node_mat(name); b.inputs['Base Color'].default_value=(*lin(c),1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if glow: b.inputs['Emission Color'].default_value=(*lin(c),1); b.inputs['Emission Strength'].default_value=glow
    return m
def mesh(name,v,f,mat,smooth=True,tint=None):
    v=np.asarray(v,np.float32); f=np.asarray(f,np.int32); me=bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co',v.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index',f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(0,f.size,f.shape[1])); me.polygons.foreach_set('use_smooth',np.full(len(f),smooth)); me.update(); me.materials.append(mat)
    if tint is not None: me.attributes.new('tint','FLOAT','POINT').data.foreach_set('value',np.asarray(tint,np.float32))
    o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); return o
# ---------- the ledge
def edge(x): return np.interp(x,[-6,-3.2,-1.9,-1.2,-.5,.2,1,2,3.4,6],[8.2,6.7,5.7,5.25,4.65,4.2,3.9,3.9,4.15,4.9])
def ground(x,y):
    far=edge(x)+.35*fbm(x*1.1,y*.4,3,9); over=np.maximum(y-far,0); h=.16*fbm(x*.9,y*.9,4)+.05*np.abs(fbm(x*3.1,y*3.1,4,4)); h+=np.interp(x,[-6,-3,-1.6,-.5,.3,1,2,3,6],[.55,.22,0,-.10,-.26,-.34,-.28,-.14,.08])
    d=np.hypot((x-EX)/.62,(y-EY)/.5); k=np.clip(1.6-d,0,1); k=k*k*(3-2*k); h=h*(1-k)+(.012*fbm(x*6,y*6,4,2))*k
    return h-over**1.25*1.7-.35*np.clip(over*3,0,1)**2
gx,gy=np.meshgrid(np.linspace(-6,6,760),np.linspace(1.6,9.5,520)); gz=ground(gx,gy); N,M=gx.shape[1],gx.shape[0]; i=np.arange(M-1)[:,None]*N+np.arange(N-1)[None]
mesh('ledge',Wa(np.stack([gx,gy,gz],-1).reshape(-1,3)),np.stack([i,i+1,i+N+1,i+N],-1).reshape(-1,4),ROCK)
import bmesh
def boulder(x,y,z,s,seed,squash=.7,sub=6):
    bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1); p=np.array([v.co for v in bm.verts]); f=np.array([[v.index for v in q.verts] for q in bm.faces]); bm.free(); r=np.random.default_rng(seed)
    p=p*(1+.16*fbm3(p*1.2,3,seed))[:,None]
    for _ in range(18):
        n=r.normal(size=3); n/=np.linalg.norm(n); d=r.uniform(.66,.92); e=p@n-d; p-=n*(np.maximum(e,0)*.93)[:,None]
    p*=(1+.030*fbm3(p*4.5,5,seed+2)-.03*np.abs(fbm3(p*2.4,3,seed+7)))[:,None]; a=r.uniform(0,6.3); c,sn=math.cos(a),math.sin(a); p=p@np.array([[c,-sn,0],[sn,c,0],[0,0,1]]); p*=np.array([s,s*r.uniform(.8,1.1),s*squash]); mesh('boulder',Wa(p+np.array([x,y,z])),f,ROCK)
for b in [(-1.62,4.45,-.40,.98,3,.42),(-.62,4.35,-.22,.52,5,.62),(.02,3.95,-.50,.46,14,.66),(-2.75,4.75,-.08,.62,8,.62),(-3.5,5.7,.12,.8,11,.75),(-2.1,3.45,-.40,.62,17,.5),(-.9,3.55,-.46,.60,30,.52),(.78,3.75,-.70,.42,33,.7),(1.75,3.8,-.66,.42,25,.7),(3.0,4.0,-.48,.52,21,.7),(-1.5,5.5,-.30,.66,27,.6)]: boulder(*b)
# ---------- grass
def blades(px,py,h,name,lean=.45,width=.0055):
    n=len(px); K=5; a=rng.uniform(0,2*np.pi,n); ln=rng.uniform(.15,1,n)*lean; dx,dy=np.cos(a),np.sin(a); base=np.stack([px,py,ground(px,py)-.02],-1); side=np.stack([-dy,dx,np.zeros(n)],-1); V=[]
    for k in range(K+1):
        t=k/K; c=base+np.stack([dx*ln*h*t*t,dy*ln*h*t*t,h*t*(1-.35*ln*t)],-1); w=(width*(1-t**1.7)+.0004)*rng.uniform(.9,1.1,n)
        V+= [c-side*w[:,None],c+side*w[:,None]]
    V=np.stack(V,1).reshape(-1,3); s=2*(K+1); q=np.array([[2*k,2*k+1,2*k+3,2*k+2] for k in range(K)]); f=(np.arange(n)[:,None,None]*s+q[None]).reshape(-1,4); ti=np.repeat(rng.beta(2,2,n),s)*.7+np.tile(np.repeat(np.linspace(0,.35,K+1),2),n); mesh(name,Wa(V),f,GRASS,True,ti)
def scatter(n,x0,x1,y0,y1,keep): x,y=rng.uniform(x0,x1,n),rng.uniform(y0,y1,n); k=keep(x,y); return x[k],y[k]
clump=lambda x,y,t:(fbm(x*1.9,y*1.9,3,21)>t)&(np.hypot((x-EX)/.62,(y-EY)/.40)>1.05)&(y<edge(x)+.22)
x,y=scatter(80000,-5,5.5,2.4,8,lambda x,y:clump(x,y,.10)); blades(x,y,rng.uniform(.07,.22,len(x)),'turf')
x,y=scatter(26000,-5,5.5,2.6,8,lambda x,y:clump(x,y,.16)&(np.abs(y-edge(x))<.6)); blades(x,y,rng.uniform(.22,.50,len(x)),'tall',.6,.0045)
x,y=scatter(15000,.2,5.5,3.1,5.3,lambda x,y:clump(x,y,-.12)); blades(x,y,rng.uniform(.14,.40,len(x)),'right',.6)
# ---------- leaves
def leaves(c,d,size,mat,name,wide=.42,tint=None,droop=.25):
    c,d=np.asarray(c),np.asarray(d); n=len(c); d=d/np.linalg.norm(d,axis=1,keepdims=True); up=rng.normal(size=(n,3))*.45+np.array([0,0,1]); s=np.cross(d,up); s/=np.linalg.norm(s,axis=1,keepdims=True)+1e-9; nn=np.cross(s,d); size=np.broadcast_to(size,(n,))[:,None]; V=[]
    prof=[(0,.06),(.22,.72),(.5,1),(.78,.62),(1,.02)]
    for t,w in prof:
        m=c+d*size*t-nn*size*droop*t*t; e=s*size*wide*.5*w; V+=[m-e+nn*size*.07*w,m,m+e+nn*size*.07*w]
    V=np.stack(V,1).reshape(-1,3); q=[[3*k+j,3*k+j+1,3*k+j+4,3*k+j+3] for k in range(4) for j in(0,1)]; f=(np.arange(n)[:,None,None]*15+np.array(q)[None]).reshape(-1,4); ti=np.repeat(rng.beta(2,2.4,n) if tint is None else tint,15); return mesh(name,Wa(V),f,mat,True,ti)
def shrub(x,y,r,h,n,size,flowers=0,mat=LEAF):
    z=float(ground(np.array([x]),np.array([y]))[0]); u=rng.normal(size=(n,3)); u/=np.linalg.norm(u,axis=1,keepdims=True); u[:,2]=np.abs(u[:,2]); k=1+.32*fbm3(u*1.8+x*3,3,2); rad=rng.uniform(.45,1,n)**.5*k; c=np.stack([x+u[:,0]*r*rad,y+u[:,1]*r*rad,z+u[:,2]*h*rad],-1); d=u*np.array([1,1,.8])+rng.normal(size=(n,3))*.5+np.array([0,0,.35]); leaves(c,d,rng.uniform(.6,1.2,n)*size,mat,'shrub',tint=np.clip(rng.beta(2,3,n)*.8+.3*(rad-.6),0,1))
    st=rng.integers(0,n,n//14); V=[];f=[]
    for a in st: b=np.array([x,y,z]); e=c[a]; m=(b+e)/2+np.array([0,0,.05]); i0=len(V); w=np.array([.004,0,0]); V+=[b-w,b+w,m-w*.7,m+w*.7,e-w*.3,e+w*.3]; f+=[[i0,i0+1,i0+3,i0+2],[i0+2,i0+3,i0+5,i0+4]]
    mesh('stems',Wa(V),f,TWIG)
    if flowers:
        a=rng.choice(np.where((rad>.80)&(u[:,2]>.1))[0],flowers); cc=np.repeat(c[a]+u[a]*.03,26,0)+rng.normal(size=(flowers*26,3))*.026; dd=np.repeat(u[a],26,0)*.5+rng.normal(size=(flowers*26,3)); leaves(cc,dd,rng.uniform(.026,.046,len(cc)),PETAL,'petals',.62,droop=.1)
TWIG=flat('twig',0x4a3626,.9)
for a in [(-3.05,5.6,.62,.62,2600,.085,34),(-2.75,6.5,.7,.75,2600,.09,20),(-3.9,6.2,.7,.9,2400,.09,30),(-1.75,2.95,.36,.40,1700,.065,30),(-2.25,3.3,.42,.50,1900,.07,34),(-.62,4.72,.28,.26,1100,.065,0),(.25,3.45,.26,.24,900,.055,0),(1.25,3.95,.42,.62,2300,.075,0),(1.75,4.0,.44,.86,3000,.08,10),(2.3,4.0,.5,.80,3000,.085,26),(3.1,4.3,.56,.56,2700,.085,0),(3.0,3.8,.42,.42,1900,.08,16)]: shrub(*a)
# ---------- the overhanging tree
BARK,nt,b,L=node_mat('bark'); g=nt.nodes.new('ShaderNodeNewGeometry'); n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=14; n.inputs['Detail'].default_value=9; n.inputs['Distortion'].default_value=1.2; L(g.outputs['Position'],n.inputs['Vector']); c=ramp(nt,[(.35,0x2a1d15),(.65,0x6e5340)]); L(n.outputs['Fac'],c.inputs['Fac']); L(c.outputs['Color'],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.92; bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Distance'].default_value=.03; L(n.outputs['Fac'],bu.inputs['Height']); L(bu.outputs['Normal'],b.inputs['Normal'])
TV,TF,tips=[],[],[]
def tube(pts,r0,r1,seg=9):
    pts=np.array(pts); m=len(pts); i0=len(TV)
    for k,p in enumerate(pts):
        d=pts[min(k+1,m-1)]-pts[max(k-1,0)]; d/=np.linalg.norm(d); s=np.cross(d,[.31,.2,.93]); s/=np.linalg.norm(s); t=np.cross(d,s); r=r0+(r1-r0)*k/(m-1)
        for q in range(seg): a=2*math.pi*q/seg; TV.append(p+(s*math.cos(a)+t*math.sin(a))*r*(1+.12*math.sin(3*a+k)))
    TF.extend([i0+k*seg+q,i0+k*seg+(q+1)%seg,i0+(k+1)*seg+(q+1)%seg,i0+(k+1)*seg+q] for k in range(m-1) for q in range(seg))
def grow(p,d,length,r,depth):
    p=np.array(p,float); d=np.array(d,float); d/=np.linalg.norm(d); m=7; pts=[p]
    for k in range(m): d=d+rng.normal(size=3)*.16+np.array([.04,0,-.02 if depth>1 else .0]); d/=np.linalg.norm(d); pts.append(pts[-1]+d*length/m)
    tube(pts,r,r*.5,9 if depth<2 else 5)
    tips.extend((q,d) for q in pts[2 if depth>=3 else 4:])
    if depth>=3: return
    for k in range(4 if depth<2 else 5): j=rng.integers(2,m+1); e=d+rng.normal(size=3)*np.array([.75,.6,.55]); e[2]=max(e[2],-.12); grow(pts[j],e,length*rng.uniform(.38,.58),r*.5,depth+1)
    grow(pts[-1],d,length*.6,r*.5,depth+1)
trunk=[(-3.85,5.0,-.6),(-3.72,5.0,.4),(-3.52,5.02,1.2),(-3.30,5.05,1.8),(-3.15,5.05,2.3),(-3.05,5.0,2.9),(-3.0,5.0,3.5)]; tube(trunk,.21,.11,14)
for at,d,l in [((-3.2,5.05,2.25),(1,.05,.42),1.3),((-3.1,5.02,2.5),(1,-.1,.28),1.7),((-3.05,5.0,2.8),(1,.15,.05),1.9),((-3.45,5.0,1.45),(.35,-.2,.45),.45),((-3.05,5,2.9),(-.5,.1,.5),1.2),((-3.06,5.0,2.62),(1,.0,.02),1.9),((-3.12,5.02,2.4),(1,.12,.10),1.6),((-3.1,5.0,2.9),(.9,-.3,.05),1.5)]: grow(at,d,l,.05,1)
TV_=np.array(TV); TF_=np.array(TF); low=(TV_[:,2]<np.interp(TV_[:,0],[-3.3,-2.35,-1.95,-1.3,-.6,.1],[1.0,1.74,2.03,2.15,2.17,2.30])+.03)&(TV_[:,0]>-3.05); TF_=TF_[~low[TF_].any(1)]; mesh('tree',Wa(TV_),TF_,BARK)
C=[];D=[]
for p,d in tips:
    for _ in range(opt('leafy',15)): C.append(p+rng.normal(size=3)*.022); D.append(d*.5+rng.normal(size=3)*np.array([.8,.7,.6])+np.array([.1,0,-.15]))
C=np.array(C); D=np.array(D); keep=C[:,2]>np.interp(C[:,0],[-3.2,-2.35,-1.95,-1.3,-.6,.1],[1.45,1.74,2.03,2.15,2.17,2.30]); C,D=C[keep],D[keep]; leaves(C,D,rng.uniform(.075,.13,len(C)),TREE,'foliage',.46)
print('tips',len(tips),'leaves',len(C))
scenery=[o for o in sc.objects if o.type=='MESH']
# ---------- the Explorer: the game's own model, in its own idle clip
bpy.ops.import_scene.gltf(filepath=J+'/'+opt('who','male')+'.glb'); who=[o for o in bpy.context.selected_objects]; arm=[o for o in who if o.type=='ARMATURE'][0]
for o in who:
    if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
who=[o for o in sc.objects if o not in scenery]; [bpy.data.objects.remove(o) for o in who if o.name.startswith('Icosphere')]; who=[o for o in sc.objects if o not in scenery]; root=bpy.data.objects.new('root',None); sc.collection.objects.link(root)
for o in who:
    if o.parent is None: o.parent=root
clip=[a for a in bpy.data.actions if a.name.startswith('Player_'+opt('clip','Idle')+'_')][0]; arm.animation_data_create()
for tr in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(tr)
for pb in arm.pose.bones: pb.matrix_basis.identity()
arm.animation_data.action=clip
def turn(names,axis,deg):
    # A small extra turn about a world axis, on top of the clip
    for n in names:
        pb=arm.pose.bones.get(n)
        if not pb: print('no bone',n); continue
        bpy.context.view_layer.update(); q=(arm.matrix_world.to_3x3().normalized().inverted()@Vector(axis)).normalized(); M=pb.matrix.copy(); t=M.to_translation(); pb.matrix=Matrix.Translation(t)@Matrix.Rotation(math.radians(deg),4,q)@Matrix.Translation(-t)@M
f0,f1=clip.frame_range
def pose(ph):
    for pb in arm.pose.bones: pb.matrix_basis.identity()
    fr=f0+(f1-f0)*ph; arm.animation_data.action=clip; sc.frame_set(int(fr),subframe=fr-int(fr)); kept=[(q,q.matrix_basis.copy()) for q in arm.pose.bones]; arm.animation_data.action=None   # or the render would replay the clip over what follows
    for q,m in kept: q.matrix_basis=m
    bpy.context.view_layer.update(); b_=math.sin(2*math.pi*ph)
    for S,k in (('L',1),('R',-1)):
        turn(['DEF-upper_arm.'+S],(0,1,0),k*(opt('arm',9)+.5*b_)); turn(['DEF-forearm.'+S],(1,0,0),opt('elbow',30)); turn(['DEF-thigh.'+S],(0,1,0),k*opt('leg',4)); turn(['DEF-foot.'+S],(0,1,0),-k*opt('leg',4))
    # The face bones have no parent, so the head turns as one group about the neck.
    bpy.context.view_layer.update(); neck=arm.pose.bones['DEF-spine.006']; t=(arm.matrix_world@neck.head); g=[neck]+[q for q in arm.pose.bones if q.parent is None and (arm.matrix_world@q.head).z>t.z-.01 and not any(w in q.name for w in('shoulder','arm','breast','spine'))]
    I=arm.matrix_world.inverted(); T=Matrix.Translation(t)@Matrix.Rotation(math.radians(opt('head',-15)+2.5*math.sin(2*math.pi*ph+.8)),4,'Z')@Matrix.Rotation(math.radians(.8*b_),4,'X')@Matrix.Translation(-t); new=[(q,I@T@arm.matrix_world@q.matrix.copy()) for q in g]
    for q,m in new: q.matrix=m
    bpy.context.view_layer.update()
pose(opt('phase',0.0))
root.location=W(EX,EY,0); dg=bpy.context.evaluated_depsgraph_get(); H_=[]
for o in who:
    if o.type=='MESH': e=o.evaluated_get(dg); q=np.empty(len(e.data.vertices)*3,np.float32); e.data.vertices.foreach_get('co',q); q=q.reshape(-1,3)@np.array(e.matrix_world)[:3,:3].T+np.array(e.matrix_world)[:3,3]; H_+=[q[:,2].min(),q[:,2].max()]
print('height',round(max(H_)-min(H_),3)); root.scale=[opt('tall',1.80)/(max(H_)-min(H_))]*3; root.rotation_euler=(0,0,math.radians(opt('yaw',96))); bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get(); lo=1e9
for o in who:
    if o.type=='MESH': e=o.evaluated_get(dg); q=np.empty(len(e.data.vertices)*3,np.float32); e.data.vertices.foreach_get('co',q); q=q.reshape(-1,3)@np.array(e.matrix_world)[:3,:3].T+np.array(e.matrix_world)[:3,3]; lo=min(lo,q[:,2].min()); print(o.name,q.min(0).round(2),q.max(0).round(2))
hit=max((sc.ray_cast(dg,Vector(W(EX+a,EY+b,2)),Vector((0,0,-1)))[1].z for a in(-.12,0,.12) for b in(-.08,.06)),default=0) if False else opt('foot',None)
for o in who: o.hide_viewport=True
bpy.context.view_layer.update(); dg2=bpy.context.evaluated_depsgraph_get(); hits=[sc.ray_cast(dg2,Vector(W(EX+a,EY+b,2.2)),Vector((0,0,-1)))[1].z for a in(-.16,-.08,0,.08,.16) for b in(-.1,0,.1)]; print('rock',[round(h,3) for h in hits])
for o in who: o.hide_viewport=False
root.location.z+=sorted(hits)[len(hits)//2]-lo-.006
# folds in the cloth, which a game-size mesh leaves out
for m in bpy.data.materials:
    if any(k in m.name for k in('Jacket','Trousers','Shirt')):
        nt=m.node_tree; b=next(q for q in nt.nodes if q.type=='BSDF_PRINCIPLED'); g=nt.nodes.new('ShaderNodeNewGeometry'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1,1,.55); n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=13; n.inputs['Detail'].default_value=3; n.inputs['Distortion'].default_value=1.6; w=nt.nodes.new('ShaderNodeTexNoise'); w.inputs['Scale'].default_value=420; b1=nt.nodes.new('ShaderNodeBump'); b1.inputs['Distance'].default_value=.009; b2=nt.nodes.new('ShaderNodeBump'); b2.inputs['Distance'].default_value=.0012
        L=nt.links.new; L(g.outputs['Position'],mp.inputs['Vector']); L(mp.outputs['Vector'],n.inputs['Vector']); L(g.outputs['Position'],w.inputs['Vector']); L(n.outputs['Fac'],b1.inputs['Height']); L(w.outputs['Fac'],b2.inputs['Height']); L(b1.outputs['Normal'],b2.inputs['Normal']); L(b2.outputs['Normal'],b.inputs['Normal'])
# ---------- the drone
def drone():
    e=bpy.data.objects.new('drone',None); sc.collection.objects.link(e); body=flat('dbody',0x2b2e33,.38,.35); lite=flat('dlite',0x8d9298,.32,.5); org=flat('dorange',0xe8791c,.4); led=flat('dled',0xff7a1a,.4,0,14); lens=flat('dlens',0x05070a,.05,.2)
    def add(fn,mat,loc=(0,0,0),rot=(0,0,0),sc3=(1,1,1),bev=0,**k):
        bm=bmesh.new(); fn(bm,**k)
        if bev: bmesh.ops.bevel(bm,geom=list(bm.edges),offset=bev,segments=4,affect='EDGES',profile=.5)
        me=bpy.data.meshes.new('d'); bm.to_mesh(me); bm.free(); me.materials.append(mat); [setattr(p,'use_smooth',True) for p in me.polygons]; o=bpy.data.objects.new('d',me); sc.collection.objects.link(o); o.parent=e; o.location=loc; o.rotation_euler=rot; o.scale=sc3; return o
    box=lambda bm,s=(1,1,1):(bmesh.ops.create_cube(bm,size=1),bmesh.ops.scale(bm,vec=s,verts=list(bm.verts))); cyl=lambda bm,r=1,r2=None,h=1,seg=28:bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=h); ball=lambda bm,r=1:bmesh.ops.create_uvsphere(bm,u_segments=28,v_segments=16,radius=r)
    add(box,body,s=(.17,.11,.055),bev=.022); add(box,lite,(-.004,0,.028),s=(.12,.075,.022),bev=.010); add(box,org,(.02,0,.041),s=(.055,.012,.005),bev=.002); add(box,org,(.088,0,.004),s=(.006,.06,.008),bev=.002)
    for sx in(1,-1):
        for sy in(1,-1):
            a=math.atan2(sy*.15,sx*.155); r=.215; add(box,body,(math.cos(a)*r*.55,math.sin(a)*r*.55,.012),(0,-.06,a),s=(r*.95,.022,.016),bev=.006); mx,my=math.cos(a)*r,math.sin(a)*r; add(cyl,lite,(mx,my,.026),r=.017,r2=.014,h=.034); add(cyl,body,(mx,my,.047),r=.007,h=.012); add(ball,led,(mx,my,.002),r=.0085)
            pr=opt('prop',.35)
            for k in range(2): add(box,body,(mx,my,.052),(0,.05,pr+sx+k*math.pi),s=(.001,.001,.001)) 
            m,nt,b,L=node_mat('blur'); b.inputs['Base Color'].default_value=(.03,.03,.035,1); b.inputs['Alpha'].default_value=.17; add(cyl,m,(mx,my,.054),r=.105,h=.0012,seg=48)
            for k in range(3): add(box,body,(mx,my,.054),(0,0,pr*3+sx*1.1+sy+k*.10),s=(.205,.011-.002*k,.002),bev=.0006)
        add(cyl,body,(0,sx*.052,-.052),(0,math.pi/2,0),r=.004,h=.15,seg=10)
        for q in(-.045,.045): add(cyl,body,(q,sx*.046,-.036),(sx*-.35,0,0),r=.0035,h=.045,seg=10)
    add(ball,body,(.055,0,-.040),r=.024); add(cyl,lens,(.078,0,-.042),(0,math.pi/2,0),r=.012,h=.014); add(cyl,lite,(.072,0,-.042),(0,math.pi/2,0),r=.0155,h=.010); return e
dr=drone(); dr.location=W(*opt('drone',[-1.24,5.0,1.87])); dr.scale=[opt('dscale',1.15)]*3; dr.rotation_euler=(.06,-.05,math.radians(opt('dyaw',-20)))
dron=[o for o in sc.objects if o.parent==dr]
# ---------- light: the same sky and sun as the city behind
az,el=[math.radians(v) for v in opt('sun',[62,5.6])]; w=bpy.data.worlds.new('sky'); sc.world=w; w.use_nodes=True; nt=w.node_tree; L=nt.links.new; bg=nt.nodes['Background']; s=nt.nodes.new('ShaderNodeScript'); s.mode='INTERNAL'; tx=bpy.data.texts.new('sky.osl')
tx.write('''shader sky(output point UV = 0, output float Dim = 1) { vector d = -normalize(I); float az = atan2(d[0], d[1]), el = asin(clamp(d[2], -1, 1)); UV = point(az / M_2PI + 0.5, clamp(abs(el) / (M_PI / 3), 0.002, 0.998), 0); Dim = el < 0 ? 0.35 : 1; }'''); s.script=tx; s.update()
im=nt.nodes.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(J+'/sky.png'); im.image.colorspace_settings.name='Non-Color'; gm=nt.nodes.new('ShaderNodeGamma'); gm.inputs['Gamma'].default_value=2.2; sv=nt.nodes.new('ShaderNodeVectorMath'); sv.operation='SCALE'; mu=nt.nodes.new('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=2.5; L(s.outputs['Dim'],mu.inputs[0]); L(mu.outputs[0],sv.inputs['Scale']); L(s.outputs['UV'],im.inputs['Vector']); L(im.outputs['Color'],gm.inputs['Color']); L(gm.outputs['Color'],sv.inputs['Vector']); L(sv.outputs['Vector'],bg.inputs['Color']); bg.inputs['Strength'].default_value=opt('fill',1.4)
def sun(name,az,el,color,power,size): d=Vector((math.sin(az)*math.cos(el),math.cos(az)*math.cos(el),math.sin(el))); l=bpy.data.lights.new(name,'SUN'); l.color=lin(color); l.energy=power; l.angle=math.radians(size); o=bpy.data.objects.new(name,l); sc.collection.objects.link(o); o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
sun('sun',az,math.radians(9),0xff9a4c,opt('sunI',8),1.0); sun('rim',math.radians(20),math.radians(24),0xffa868,opt('rim',3.2),12); sun('fill',math.radians(285),math.radians(35),0xffd2ae,opt('front',2.1),50)
# ---------- camera and passes
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; pit=math.radians(6); pos=Vector(W(0,0,1.45)); co.location=pos; d=Vector(F*math.cos(pit)-U*math.sin(pit)); co.rotation_euler=(-d).to_track_quat('Z','Y').to_euler(); cam.sensor_fit='HORIZONTAL'; cam.angle_x=math.radians(58); cam.clip_start=.05; cam.dof.use_dof=False
mode=opt('mode','all')
def only(show):
    for o in sc.objects:
        if o.type=='MESH': o.visible_camera=o in show
if mode=='fg': only(scenery)
if mode=='ex': only(who)
if mode=='drone':
    only(dron); [setattr(o,'hide_render',True) for o in scenery+[q for q in who if q.type=='MESH']]
r=sc.render; cy=sc.cycles; cy.samples=opt('spp',32); cy.use_adaptive_sampling=True; cy.adaptive_threshold=opt('noise',.03); cy.use_denoising=True; cy.max_bounces=6; cy.transparent_max_bounces=12; cy.sample_clamp_indirect=4; r.film_transparent=True; r.threads_mode='FIXED'; r.threads=opt('threads',7)
r.resolution_x,r.resolution_y=opt('size',[960,540]); r.resolution_percentage=100
if opt('border',0): r.use_border=True; r.use_crop_to_border=True; r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=opt('border',0)
r.image_settings.file_format='OPEN_EXR'; r.image_settings.color_mode='RGBA'; r.image_settings.color_depth='16'; r.filepath=J+'/exr/'+opt('tag','fg')+'.exr'
n=opt('loop',0)
if n:
    r.use_persistent_data=True   # the ledge stays loaded between frames
    root_=(root.location.copy(),root.rotation_euler.copy(),root.scale.copy())
    for i in range(*opt('part',[0,n])):
        root.location=(0,0,0); root.rotation_euler=(0,0,0); root.scale=(1,1,1); pose(i/n); root.location,root.rotation_euler,root.scale=root_; bpy.context.view_layer.update(); r.filepath=f"{J}/exr/{opt('tag','ex')}-{i:02d}.exr"; bpy.ops.render.render(write_still=True); print('frame',i,round(time.time()-t0),flush=True)
    print('looped',round(time.time()-t0)); sys.exit()
print('ready',round(time.time()-t0),flush=True); bpy.ops.render.render(write_still=True); print('rendered',round(time.time()-t0),flush=True)
