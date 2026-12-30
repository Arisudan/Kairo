"""The same film curve for the near layers, with transparency: develop_layers.py -- WORK_DIR EXPOSURE LOOK TAG..."""
import bpy,sys; import numpy as np
A=sys.argv[sys.argv.index('--')+1:]; J,ev,look=A[:3]; sc=bpy.context.scene; sc.view_settings.view_transform='AgX'; sc.view_settings.look=look; sc.view_settings.exposure=float(ev); sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
for f in A[3:]:
    im=bpy.data.images.load(f'{J}/exr/{f}.exr'); w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(-1,4); al=np.clip(a[:,3:],1e-4,1); c=a[:,:3]/al; l=(c@np.array([.2126,.7152,.0722]))[:,None]; c=np.clip(l+(c-l)*1.22,0,40)*np.where(a[:,3:]>.002,1,0)
    o=bpy.data.images.new('o',w,h,alpha=True,float_buffer=True); o.alpha_mode='STRAIGHT'; o.colorspace_settings.name='Linear Rec.709'; o.pixels.foreach_set(np.concatenate([c,a[:,3:]],1).astype(np.float32).ravel()); o.update(); o.save_render(f'{J}/{f}.png',scene=sc)
