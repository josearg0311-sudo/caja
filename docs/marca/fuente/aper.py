# imágenes de la apertura: bóveda fija + tira de 12 cuadros de la rueda (giro de 120°, sin salto al repetirse)
import sys,io,base64; from PIL import Image,ImageChops
sys.argv=['x']; src=open('kit.py').read().split("P=centra(")[0]; exec(src)
F=[luz(Image.open(f'giro/{k}.png').convert('RGBA')) for k in range(12)]; b=F[0].getchannel('A').point(lambda v:255*(v>8)).getbbox(); F=[f.crop(b) for f in F]; w,h=F[0].size
u=None
for f in F[1:]:
    d=ImageChops.difference(f.convert('RGB'),F[0].convert('RGB')).convert('L').point(lambda v:255*(v>14)).getbbox(); u=d if u is None else (min(u[0],d[0]),min(u[1],d[1]),max(u[2],d[2]),max(u[3],d[3]))
print('tamaño',w,h,'rueda',u); rw,rh=u[2]-u[0],u[3]-u[1]; T=Image.new('RGB',(rw*12,rh))
for k,f in enumerate(F): T.paste(f.crop(u).convert('RGB'),(k*rw,0))
F[0].save('ap-base.webp',quality=84,method=6,alpha_quality=90); T.save('ap-rueda.webp',quality=52,method=6); T.save('ap-rueda.png')
import os,json; print(os.path.getsize('ap-base.webp'),os.path.getsize('ap-rueda.webp'))
json.dump(dict(w=w,h=h,l=100*u[0]/w,t=100*u[1]/h,rw=100*rw/w,rh=100*rh/h),open('ap.json','w'))
