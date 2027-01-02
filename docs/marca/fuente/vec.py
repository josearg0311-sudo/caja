# símbolo vectorial para tamaños mínimos (16-48 px) y silueta de una tinta
import math
def C(cx,cy,ro,ri,a0=36,a1=324,sx=1):
    p=lambda r,a:f'{cx+sx*r*math.cos(math.radians(a)):.2f} {cy-r*math.sin(math.radians(a)):.2f}'
    return f'M{p(ro,a0)}A{ro*sx:.2f} {ro} 0 1 0 {p(ro,a1)}L{p(ri,a1)}A{ri*sx:.2f} {ri} 0 1 1 {p(ri,a0)}Z'
G='''<defs><linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0f4a35"/><stop offset="1" stop-color="#08281c"/></linearGradient><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f7f6f2"/><stop offset=".55" stop-color="#c4c5c1"/><stop offset="1" stop-color="#e6e5e0"/></linearGradient><linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f3d792"/><stop offset="1" stop-color="#cf9f48"/></linearGradient></defs>'''
fav=lambda det:f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><title>CAJA</title>{G}<rect width="64" height="64" rx="14" fill="url(#v)"/><rect x="7" y="6" width="52" height="52" rx="8" fill="url(#o)"/><path d="M10 12.500 45 8.700Q49 8.300 49 12V52Q49 55.700 45 55.300L10 51.500Q6 51 6 47V17Q6 13 10 12.500Z" fill="#0b3626"/>{'<path d="M1.500 17h5v11h-5zM1.500 36h5v11h-5z" fill="url(#o)"/>' if det else ''}<path d="{C(28,32,18.5,9.5 if det else 9)}" fill="url(#a)"/>{'<circle cx="28" cy="32" r="4.300" fill="url(#o)"/>' if det else ''}</svg>'''
open('kit/caja-simbolo.svg','w').write(fav(True)); open('kit/caja-simbolo-16.svg','w').write(fav(False))
m=f'<path fill-rule="evenodd" d="M13 9 45 4.600Q50 4 50 9V55Q50 60 45 59.400L13 55Q8 54.500 8 49V15Q8 9.500 13 9ZM{C(30,32,18.5,8.6)[1:]}"/><path d="M2 17h4v11H2zM2 36h4v11H2zM53.500 9H57Q62 9 62 14V50Q62 55 57 55H53.500z"/>'
for n,c in (('blanco','#fff'),('verde','#0c3a29')): open(f'kit/caja-una-tinta-{n}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="{c}"><title>CAJA</title>{m}</svg>')
