"""Haze, bloom and the film curve for the far layer: develop_bay.py -- WORK_DIR TAG OUT EXPOSURE LOOK"""
import bpy,sys,json,math,glob
import numpy as np
J,tag,out,ev,look=sys.argv[sys.argv.index('--')+1:][:5]
def load(f,cs='Non-Color'):
    im=bpy.data.images.load(f); im.colorspace_settings.name=cs; w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); return a.reshape(h,w,4)
rgb=load(sorted(glob.glob(f'{J}/exr/{tag}-rgb-*.exr'))[-1])[...,:3]; z=load(sorted(glob.glob(f'{J}/exr/{tag}-z-*.exr'))[-1])[...,0]
sky=load(J+'/sky.png')[...,:3]**2.2*2.5; H,W,_=rgb.shape; cam=json.load(open(f'{J}/exr-cam-{tag}.json')); M=np.array(cam['m'])[:3,:3]; pos=np.array(cam['m'])[:3,3]
t=math.tan(cam['ax']/2); u=((np.arange(W)+.5)/W*2-1)*t; v=((np.arange(H)+.5)/H*2-1)*t*H/W; U,V=np.meshgrid(u,v); d=np.stack([U,V,-np.ones_like(U)],-1); dist=z*np.linalg.norm(d,axis=-1); d/=np.linalg.norm(d,axis=-1,keepdims=True); d=d@M.T
az=np.arctan2(d[...,0],d[...,1]); sw=sky.shape[1]
band=sky[int(sky.shape[0]*.012):int(sky.shape[0]*.05)].mean(0); k=np.hanning(sw//9); k/=k.sum(); band=np.stack([np.convolve(np.concatenate([band[:,c]]*3),k,'same')[sw:2*sw] for c in range(3)],-1)
band=band*.62+(band@np.array([.2126,.7152,.0722]))[:,None]*np.array([.30,.36,.52])
fog=band[np.clip(((az/(2*np.pi)+.5)*sw).astype(int),0,sw-1)]
hit=np.minimum(dist,60000); y=np.maximum(pos[2]+d[...,2]*hit,0); mid=np.maximum((pos[2]+y)/2,0)
dens=np.exp(-mid/900.); T=np.exp(-(np.maximum(hit-250,0)/17000.)*dens); T=np.where(dist>5e4,1-.55*np.exp(-np.abs(d[...,2])*45),T)[...,None]
c=rgb*T+fog*(1-T)*np.array([.80,.82,.92])
def blur(a,r):
    k=np.exp(-.5*(np.arange(-3*r,3*r+1)/r)**2); k/=k.sum(); f=lambda m:np.convolve(np.pad(m,3*r,'edge'),k,'valid'); return np.apply_along_axis(f,1,np.apply_along_axis(f,0,a))
# The panorama is coarser than the picture: smooth its grain. And soften the edge of the sun's path on the water.
k_=max(1,round(H/480)); isky=(dist>5e4)[...,None]; c=np.where(isky,blur(c,k_),c)
sea=((pos[2]+d[...,2]*dist)<.6)&(dist<5e4)&(dist>250); lum=np.maximum(c@np.array([.2126,.7152,.0722]),1e-6); soft=np.where(lum>.8,.8+.34*np.log1p(np.maximum(lum-.8,0)),lum)
lit=c*(soft/lum)[...,None]*np.array([1.12,.98,.72]); hi=np.clip((lum-.8)/1.2,0,1)[...,None]; w_=blur((sea[...,None]*hi).repeat(3,-1),round(H/130)); c=np.where(sea[...,None],c*(1-hi)+lit*hi,c)+w_*np.array([.30,.17,.07])
s=max(1,H//270); small=c[:H//s*s,:W//s*s].reshape(H//s,s,W//s,s,3).mean((1,3)); hot=np.maximum(small-1.1,0); hot=np.minimum(hot,6); g=sum(blur(hot,r) for r in (2,6,16))/3; g=np.repeat(np.repeat(g,s,0),s,1); g=np.pad(g,((0,H-g.shape[0]),(0,W-g.shape[1]),(0,0)),'edge')
c=c+g*.22
l=(c@np.array([.2126,.7152,.0722]))[...,None]; far=(dist>5e4)[...,None]; c=np.maximum(l+(c-l)*np.where(far,1.55,1.28),0)*np.where(far,.86,1)
im=bpy.data.images.new('o',W,H,alpha=False,float_buffer=True); im.colorspace_settings.name='Linear Rec.709'; im.pixels.foreach_set(np.concatenate([c,np.ones((H,W,1))],-1).astype(np.float32).ravel()); im.update()
sc=bpy.context.scene; sc.view_settings.view_transform='AgX'; sc.view_settings.look=look; sc.view_settings.exposure=float(ev); sc.render.image_settings.file_format='PNG'; im.save_render(out,scene=sc)
