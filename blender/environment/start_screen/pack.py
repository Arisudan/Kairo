"""Renders -> public/entry. Usage: python pack.py WORK_DIR OUT_DIR"""
import sys, os; from PIL import Image
J,OUT=sys.argv[1:3];
def save(im,name,q,**k): im.save(f'{OUT}/{name}',quality=q,method=6,**k); print(name,im.size,os.path.getsize(f'{OUT}/{name}')//1024,'KB')
if os.path.exists(J+'/plate.png'):
    im=Image.open(J+'/plate.png').convert('RGB')
    for w,q in ((1280,76),(1920,73),(2560,72)): save(im.resize((w,w*9//16),Image.LANCZOS),f'bay-{w}.webp',q)
if os.path.exists(J+'/fg.png'):
    im=Image.open(J+'/fg.png').convert('RGBA')
    for w,q in ((1280,74),(1920,72),(2560,66)): save(im.resize((w,w*9//16),Image.LANCZOS),f'ledge-{w}.webp',q,alpha_quality=80)
for src,name in (('ex','explorer-male'),('exf','explorer-female')):
    if os.path.exists(f'{J}/{src}.png'): c=Image.open(f'{J}/{src}.png').convert('RGBA'); c.thumbnail((560,1260),Image.LANCZOS); save(c,name+'.webp',84,alpha_quality=90)
if os.path.exists(J+'/drone.png'): c=Image.open(J+'/drone.png').convert('RGBA'); c.thumbnail((400,240),Image.LANCZOS); save(c,'drone.webp',84,alpha_quality=90)
# The idle: 24 frames of one slow breath, four seconds, as animated AVIF with transparency
import glob
for src,name in (('ex','explorer-male'),('exf','explorer-female')):
    fs=sorted(glob.glob(f'{J}/{src}-[0-9][0-9].png'))
    if len(fs)<24: continue
    ims=[Image.open(f).convert('RGBA') for f in fs]; p=f'{OUT}/{name}-idle.avif'; ims[0].save(p,save_all=True,append_images=ims[1:],duration=165,loop=0,quality=58,speed=4); print(p,ims[0].size,os.path.getsize(p)//1024,'KB')
