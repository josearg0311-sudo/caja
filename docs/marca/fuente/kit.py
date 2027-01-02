from PIL import Image, ImageFilter, ImageChops, ImageDraw
K='kit/'; LZ=Image.LANCZOS; n=2048
def luz(i,k=(.13,.13)):   # resplandor contenido, solo dentro de la figura
    a=i.getchannel('A'); rgb=i.convert('RGB'); R,G,B=rgb.split(); w=i.width
    m=ImageChops.multiply(R.point(lambda v:max(0,min(255,(v-190)*4))),ImageChops.subtract(R,B).point(lambda v:max(0,min(255,(v-70)*3))))
    g=Image.composite(rgb,Image.new('RGB',i.size),m); h=Image.new('RGB',i.size)
    for f,q in zip((.010,.035),k): h=ImageChops.add(h,g.filter(ImageFilter.GaussianBlur(w*f)).point(lambda v,q=q:int(v*q)))
    o=ImageChops.screen(rgb,h).convert('RGBA'); o.putalpha(a); return o
def centra(i,lado,marg=.06):
    c=i.crop(i.getbbox()); w=int(lado*(1-2*marg)); c.thumbnail((w,w),LZ); o=Image.new('RGBA',(lado,lado)); o.alpha_composite(c,((lado-c.width)//2,(lado-c.height)//2)); return o
def oscuro(i):
    w=i.width; f=Image.new('RGB',(w,w),(7,26,17)); g=Image.radial_gradient('L').resize((int(w*1.5),)*2).point(lambda v:255-v).crop((int(w*.25),int(w*.2),int(w*1.25),int(w*1.2))).point(lambda v:int(v*.62)); f.paste((15,62,44),(0,0),g); f=f.convert('RGBA')
    s=Image.new('RGBA',(w,w)); s.paste((0,8,4,190),(0,int(w*.025)),i.getchannel('A').resize((w,w))); f.alpha_composite(s.filter(ImageFilter.GaussianBlur(w*.022))); f.alpha_composite(i); return f.convert('RGB')
def nit(i,px): o=i.resize((px,px),LZ); return o.filter(ImageFilter.UnsharpMask(.6,45,0)) if px<=192 else o
P=centra(luz(Image.open('k-P.png').convert('RGBA')),n); S=centra(luz(Image.open('k-S.png').convert('RGBA')),1024); I=luz(Image.open('k-I.png').convert('RGBA')).convert('RGB')
P.save(K+'caja-logo-transparente.png'); oscuro(P).save(K+'caja-logo-fondo-oscuro.png'); S.save(K+'caja-simplificado-transparente.png'); oscuro(S).save(K+'caja-simplificado-fondo-oscuro.png')
for px in (512,192): nit(I,px).save(f'{K}android-maskable-{px}.png')
m=int(n*.10); T=I.crop((m,m,n-m,n-m)).resize((1024,1024),LZ); T.save(K+'iphone-1024.png'); nit(T,180).save(K+'iphone-180.png')
k=Image.new('L',(2048,2048)); ImageDraw.Draw(k).rounded_rectangle((0,0,2047,2047),460,fill=255); k=k.resize((1024,1024),LZ)
for px in (512,192): r=nit(T,px).convert('RGBA'); r.putalpha(k.resize((px,px),LZ)); r.save(f'{K}android-icono-{px}.png')
