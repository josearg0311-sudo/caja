# python caja.py <A|B|C|D> <px> <muestras> <salida.png>   Propuestas de logo de CAJA. x derecha, y arriba, z hacia quien mira.
import bpy, sys, math
from mathutils import Vector, Euler
op, px, spp, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
pi, rad = math.pi, math.radians
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; col = sc.collection

def mat(n, c, metal=0, r=.4, aniso=0, coat=0, emit=0, ec=None, bump=0, tan=False):
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'); I = b.inputs
    I['Base Color'].default_value = (*c, 1); I['Metallic'].default_value = metal; I['Roughness'].default_value = r
    if coat: I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = .12
    if emit: I['Emission Color'].default_value = (*(ec or c), 1); I['Emission Strength'].default_value = emit
    if aniso:
        I['Anisotropic'].default_value = aniso
        if tan: g = t.nodes.new('ShaderNodeTangent'); g.direction_type = 'RADIAL'; g.axis = 'Z'; t.links.new(g.outputs[0], I['Tangent'])
    if bump:   # cepillado circular: ruido muy fino a lo largo del radio
        tc = t.nodes.new('ShaderNodeTexCoord'); ln = t.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'; sp = t.nodes.new('ShaderNodeSeparateXYZ'); cb = t.nodes.new('ShaderNodeCombineXYZ'); no = t.nodes.new('ShaderNodeTexNoise'); mr = t.nodes.new('ShaderNodeMapRange')
        t.links.new(tc.outputs['Object'], sp.inputs[0]); t.links.new(sp.outputs[0], cb.inputs[0]); t.links.new(sp.outputs[1], cb.inputs[1]); t.links.new(cb.outputs[0], ln.inputs[0]); t.links.new(ln.outputs['Value'], no.inputs['Vector'])
        no.inputs['Scale'].default_value = 95; no.inputs['Detail'].default_value = 6; mr.inputs['To Min'].default_value = r - bump; mr.inputs['To Max'].default_value = r + bump
        t.links.new(no.outputs[0], mr.inputs['Value']); t.links.new(mr.outputs[0], I['Roughness'])
    return m
VERDE = mat('verde', (.005, .066, .040), .25, .52, coat=.12); HONDO = mat('hondo', (.003, .045, .027), .4, .42, coat=.3); CANTO = mat('canto', (.007, .084, .051), .5, .33, coat=.45)
ACERO = mat('acero', (.72, .72, .70), 1, .27, .75, bump=.07, tan=True); ACEROL = mat('acero liso', (.62, .62, .60), 1, .2); ORO = mat('oro', (.93, .62, .24), 1, .2); OROS = mat('oro satinado', (.88, .58, .22), 1, .36); CREMA = mat('crema', (.92, .86, .70), 0, .4, emit=.28)

def rr(w, h, r, n=14): return [(sx * (w / 2 - r) + r * math.cos(a), sy * (h / 2 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 3 * pi / 2)) for a in [a0 + pi / 2 * i / n for i in range(n + 1)]]
def circ(r, n=128): return [(r * math.cos(2 * pi * i / n), r * math.sin(2 * pi * i / n)) for i in range(n)]
def arcoC(ro, ri, a0, a1, n=120): return [(ro * math.cos(a), ro * math.sin(a)) for a in [a0 + (a1 - a0) * i / n for i in range(n + 1)]] + [(ri * math.cos(a), ri * math.sin(a)) for a in [a1 + (a0 - a1) * i / n for i in range(n + 1)]]
def forma(ps, z0, z1, m, bev=.02, par=None, loc=(0, 0), seg=4):
    "contornos 2D (el primero es el borde, los demás agujeros) entre z0 y z1"
    c = bpy.data.curves.new('f', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = max((z1 - z0) / 2 - bev, 1e-4); c.bevel_depth = bev; c.bevel_resolution = seg; c.offset = -bev
    for p in ps:
        s = c.splines.new('POLY'); s.points.add(len(p) - 1); s.use_cyclic_u = True
        for q, v in zip(s.points, p): q.co = (*v, 0, 1)
    o = bpy.data.objects.new('f', c); col.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); return pon(me, m, (*loc, (z0 + z1) / 2), par)
def pon(me, m, loc, par, rot=(0, 0, 0), ang=32):
    o = bpy.data.objects.new('o', me); col.objects.link(o); me.materials.clear(); me.materials.append(m); o.location = loc; o.rotation_euler = rot; o.parent = par
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=rad(ang)); return o
def cil(r, h, m, loc, rot=(0, 0, 0), par=None, bev=.02, n=64):
    import bmesh; b = bmesh.new(); pr = [(0, -h / 2)] + [(r - bev + bev * math.sin(a), -h / 2 + bev - bev * math.cos(a)) for a in [pi / 2 * i / 5 for i in range(6)]] + [(r - bev + bev * math.cos(a), h / 2 - bev + bev * math.sin(a)) for a in [pi / 2 * i / 5 for i in range(6)]] + [(0, h / 2)]
    vs = [b.verts.new((x, 0, z)) for x, z in pr]; es = [b.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(b, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=2 * pi, steps=n, use_duplicate=False); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); bmesh.ops.recalc_face_normals(b, faces=b.faces)
    me = bpy.data.meshes.new('c'); b.to_mesh(me); b.free(); return pon(me, m, loc, par, rot)
def esf(r, m, loc, par=None, ap=.6):
    import bmesh; b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=40, v_segments=24, radius=r); me = bpy.data.meshes.new('e'); b.to_mesh(me); b.free(); o = pon(me, m, loc, par, ang=180); o.scale = (1, 1, ap); return o
def vacio(loc, par=None, rot=(0, 0, 0)): o = bpy.data.objects.new('v', None); col.objects.link(o); o.location = loc; o.rotation_euler = rot; o.parent = par; return o

def emblema(p, z, k=1, a0=34, a1=322, sx=1, ri=.435, simple=False):
    "la C de acero con filo dorado, la rueda de combinación y las barras"
    e = vacio((0, 0, z), p); e.scale = (k * sx, k, k)
    forma([arcoC(.755, ri, rad(a0 - 1.6), rad(a1 + 1.6))], 0, .075, ORO, .014, e); forma([arcoC(.735, ri + .02, rad(a0), rad(a1))], .03, .135, ACERO, .018, e, seg=5)
    import os; gi = float(os.environ.get('GIRO', 0))
    for a in (90 - gi, 210 - gi, 330 - gi):   # los tres brazos de la rueda
        d = Vector((math.cos(rad(a)), math.sin(rad(a)), 0)); q = d.to_track_quat('Z', 'Y').to_euler(); cil(.046, .30, ORO, (*(d * .33).xy, .125), q, e, .012); cil(.062, .11, OROS, (*(d * .43).xy, .125), q, e, .02)
    if simple: cil(.235, .16, ORO, (0, 0, .12), par=e, bev=.045, n=96); return e
    cil(.265, .11, ACEROL, (0, 0, .10), par=e, bev=.02, n=96); forma([circ(.262), circ(.205)], .13, .20, ACERO, .012, e)
    for i in range(40):        # marcas de la combinación
        a = 2 * pi * i / 40; g = i % 5 == 0; o = forma([rr(.008 if not g else .012, .026 if not g else .040, .003, 2)], 0, .006, HONDO, .001, e); o.location = (.234 * math.cos(a), .234 * math.sin(a), .2005); o.rotation_euler = (0, 0, a - pi / 2)
    forma([circ(.2)], .10, .166, HONDO, .006, e)
    for x, h in ((-.088, .095), (0, .155), (.088, .225)): forma([rr(.062, h, .010, 4)], .160, .190, CREMA, .007, e, (x, -.108 + h / 2))
    return e
def escudo(p, loc, k=1, rot=(0, 0, 0)):
    e = vacio(loc, p, rot); e.scale = (k,) * 3
    def s(f):
        n = 26; d = []
        for i in range(n + 1): t = i / n; d.append((.365 * (1 - t ** 2.1) ** .86, .27 - .74 * t))
        top = [(0, .44), (.06, .405), (.13, .375), (.21, .352), (.29, .338), (.35, .332), (.364, .318)]; L = top + d[0:] ; L = L[:-1] + [(0, -.475)]; L = L + [(-x, y) for x, y in reversed(L[1:-1])]; return [(x * f, (y + .01) * f - .01) for x, y in L][::-1]
    forma([s(1), s(.80)], 0, .13, ORO, .026, e, seg=5); forma([s(.83)], .0, .075, VERDE, .01, e)
    w = .036; P = [(-.165, -.01), (-.05, -.135), (.17, .125)]; a = Vector(P[0]); b = Vector(P[1]); c = Vector(P[2]); n1 = (b - a).normalized().orthogonal(); n2 = (c - b).normalized().orthogonal(); m = (n1 + n2).normalized(); m = m / m.dot(n1)
    forma([[tuple(a + n1 * w), tuple(b + m * w), tuple(c + n2 * w), tuple(c - n2 * w), tuple(b - m * w), tuple(a - n1 * w)]], .07, .125, CREMA, .010, e); return e
def bisagras(piv, ys, k=1):
    for y in ys:
        cil(.112 * k, .42 * k, ORO, (piv[0], y, piv[1]), (pi / 2, 0, 0), bev=.022); forma([rr(.17 * k, .34 * k, .03)], .0, .05, OROS, .012, None, (piv[0] - .10 * k, y))
        for d in (-1, 1): cil(.124 * k, .055 * k, OROS, (piv[0], y + d * .2 * k, piv[1]), (pi / 2, 0, 0), bev=.016)
def fondo(w, f):   # dorado con centro claro y bordes profundos
    m = mat('fondo', (.5, .28, .06), 0, .6, emit=1); t = m.node_tree; b = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'); tc = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); g = t.nodes.new('ShaderNodeTexGradient'); g.gradient_type = 'SPHERICAL'; c = t.nodes.new('ShaderNodeValToRGB')
    mp.inputs['Scale'].default_value = (1.25 / w,) * 3; mp.inputs['Location'].default_value = (-.18, -.02, 0); e = c.color_ramp.elements; e[0].color = (.42, .23, .05, 1); e[1].color = (.98, .76, .36, 1); x = e.new(.45); x.color = (.74, .44, .105, 1)
    t.links.new(tc.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], c.inputs[0]); t.links.new(c.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.15; return m
def luzdentro(w, prof, fuerza, redondo=False):
    f = circ(w / 2) if redondo else rr(w, w, .10); forma([f], -prof - .02, -prof, fondo(w, fuerza), .001)
    l = bpy.data.lights.new('d', 'AREA'); l.energy = 7 * fuerza; l.color = (1, .78, .42); l.size = w * .7; o = bpy.data.objects.new('d', l); col.objects.link(o); o.location = (0, 0, -prof + .08); o.rotation_euler = (pi, 0, 0); o.visible_camera = False; o.visible_glossy = False
def area(loc, hacia, tam, e, c=(1, 1, 1), tam2=None):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = e; l.color = c; l.size = tam
    if tam2: l.shape = 'RECTANGLE'; l.size_y = tam2
    o = bpy.data.objects.new('a', l); col.objects.link(o); o.location = loc; o.rotation_euler = mira(loc, hacia)
def mira(loc, hacia):
    from mathutils import Matrix; z = (Vector(loc) - Vector(hacia)).normalized(); x = Vector((0, 1, 0)).cross(z).normalized(); return Matrix((x, z.cross(x), z)).transposed().to_euler()
def camara(loc, hacia, lente):
    c = bpy.data.cameras.new('c'); c.lens = lente; o = bpy.data.objects.new('c', c); col.objects.link(o); o.location = loc; o.rotation_euler = mira(loc, hacia); sc.camera = o

def puerta(ang, W=2.0, g=.22, k=1, cerrojos=(-.55, 0, .55), esc=None, rem=True, rc=.060, **em):
    "puerta cuadrada con giro real sobre la bisagra izquierda"
    piv = vacio((-W / 2 - .13, 0, .15), rot=(0, -rad(ang), 0)); p = vacio((W / 2 + .13, 0, -.13), piv)
    forma([rr(W, W, .20)], 0, g, CANTO, .035, p, seg=6); forma([rr(W - .09, W - .09, .17), rr(W - .28, W - .28, .11)], g - .02, g + .055, CANTO, .022, p, seg=5); forma([rr(W - .27, W - .27, .10)], g - .05, g + .008, VERDE, .004, p)
    forma([rr(W - .20, W - .20, .12)], -.10, .02, OROS, .02, p)   # contrapuerta
    for x in (-1, 1):
        for y in (-1, 1):
            if not rem: continue
            esf(.058, ORO, (x * (W / 2 - .235), y * (W / 2 - .235), g + .012), p)
    for y in cerrojos: cil(rc, .24, ACEROL, (W / 2 + .03, y, .07), (0, pi / 2, 0), p, .014)
    emblema(p, g + .008, k, **em); return p
def cuerpo(W=2.0, M=2.62, prof=1.0, rad_=.34):
    forma([rr(M, M, rad_), rr(W + .05, W + .05, .21)], -prof, 0, CANTO, .04, seg=6); forma([rr(W + .17, W + .17, .25), rr(W + .05, W + .05, .21)], -.05, .022, ORO, .010); forma([rr(W + .06, W + .06, .2), rr(W - .06, W - .06, .16)], -prof, -.13, OROS, .01); forma([rr(M, M, rad_)], -prof - .06, -prof + .0, HONDO, .01)

LUZ = dict(izq=170, arr=620, der=210, aba=150, fre=120)
if op == 'A':     # rendija: el marco llena el ícono y la luz dibuja el canto de la puerta
    cuerpo(M=2.9, rad_=.5); puerta(15); bisagras((-1.13, .15), (.50, -.50)); luzdentro(1.96, .5, 7); escudo(None, (.93, -.83, .80), .96); camara((.5, .15, 11.5), (.0, .0, .1), 139)
elif op == 'B':   # media apertura: se ven el interior y los cerrojos
    cuerpo(); puerta(37, cerrojos=(-.28, .16, .60)); bisagras((-1.13, .15), (.50, -.50)); luzdentro(1.96, .8, 4); escudo(None, (1.00, -1.00, .22), .95); LUZ.update(izq=45, arr=420, der=260); camara((.9, .5, 10.6), (-.06, -.06, .25), 117)
elif op in 'PIS':   # definitiva: P principal, I ícono de aplicación (placa hasta los bordes), S simplificada
    sim = op == 'S'; cuerpo(M=2.62 if op != 'I' else 9, rad_=.36)
    puerta(37, k=1.16 if sim else 1.10, cerrojos=(-.10, .55) if sim else (-.28, .16, .60), rem=not sim, rc=.085 if sim else .060, sx=1.10, ri=.385 if sim else .405, simple=sim)
    bisagras((-1.13, .15), (.50, -.50), 1.22 if sim else 1); luzdentro(1.96, .8, 2.6)
    escudo(None, (.93, -.80, .30) if op == 'I' else (.97, -.93, .30), 1.12 if sim else .80 if op == 'I' else .92); LUZ.update(izq=42, arr=400, der=170, fre=70)
    if op == 'I': nb = next(x for x in CANTO.node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs; PL = mat('placa', (.006, .074, .045), .2, .62); col.objects[0].data.materials[0] = PL
    camara((.35, .45, 10.6), (-.03, -.05, .25), dict(P=120, I=94, S=120)[op])
elif op == 'C':   # caja completa en tres cuartos, la luz sale hacia el piso
    cuerpo(prof=1.7, M=2.62); puerta(13); bisagras((-1.13, .15), (.50, -.50)); luzdentro(1.96, .35, 16); escudo(None, (1.10, -.985, .95), .93, (rad(-10), rad(18), 0)); LUZ.update(izq=90, arr=480); area((6, 3.5, -3.5), (1, 0, -1), 2.5, 900, (.80, 1, .92), 5)
    for x in (-.95, .95):
        for z in (-.35, -1.4): cil(.15, .16, OROS, (x, -1.36, z), (pi / 2, 0, 0), bev=.03)
    per = [(14, -1.43)] + [(-3.2 - 4 * math.sin(a), 2.57 - 4 * math.cos(a)) for a in [pi / 2 * i / 24 for i in range(25)]] + [(-7.2, 16)]; me = bpy.data.meshes.new('p'); n = len(per)
    me.from_pydata([(x, y, z) for x in (-30, 30) for z, y in per], [], [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]); pon(me, mat('piso', (.004, .046, .029), .25, .24), (0, 0, 0), None, ang=180); camara((5.6, 4.0, 8.4), (.18, -.20, -.45), 96)
else:             # puerta redonda: halo de luz alrededor de toda la puerta
    M = 2.7; forma([rr(M, M, .5), circ(1.17)], -1, 0, CANTO, .04, seg=6); forma([circ(1.25), circ(1.16)], -.05, .03, ORO, .012); forma([circ(1.175), circ(1.09)], -1, -.16, OROS, .01); forma([rr(M, M, .5)], -1.06, -1, HONDO, .01)
    piv = vacio((-1.14, 0, .30), rot=(0, -rad(22), 0)); p = vacio((1.14, 0, -.14), piv); g = .26
    forma([circ(1.02)], 0, g, CANTO, .04, p, seg=6); forma([circ(.985), circ(.865)], g - .02, g + .06, ACERO, .02, p, seg=5); forma([circ(.87)], g - .05, g + .008, VERDE, .004, p); forma([circ(.90)], -.12, .02, OROS, .02, p)
    for i in range(12): a = 2 * pi * (i + .5) / 12; esf(.036, ORO, (.925 * math.cos(a), .925 * math.sin(a), g + .056), p)
    for a in (-50, -25, 0, 25, 50): d = Vector((math.cos(rad(a)), math.sin(rad(a)), 0)); cil(.06, .22, ACEROL, (*(d * 1.04).xy, .12), d.to_track_quat('Z', 'Y').to_euler(), p, .014)
    emblema(p, g + .008, 1.03); bisagras((-1.14, .30), (.25, -.25), .98); luzdentro(2.24, .5, 9, True); escudo(None, (.98, -.95, .70), .90); camara((.35, .2, 11.5), (.0, -.03, .1), 126)

if op not in 'CPSI': me = bpy.data.meshes.new('f'); me.from_pydata([(-30, -30, -1.0), (30, -30, -1.0), (30, 30, -1.0), (-30, 30, -1.0)], [], [(0, 1, 2, 3)]); pon(me, mat('tela', (.003, .038, .024), .2, .5), (0, 0, -.06), None)
area((-4.5, 5, 6.5), (0, 0, 0), 4.2, LUZ['arr'], (1, .98, .94)); area((5.5, 2.2, 6), (0, 0, 0), 2.2, LUZ['der'], (.94, .98, 1), 6); area((0, -5.5, 5), (0, 0, 0), 5, LUZ['aba'], (1, .90, .72)); area((-6.5, -.5, 2.5), (0, 0, 0), 1.4, LUZ['izq'], (1, 1, 1), 6); area((.6, 1.2, 12.8), (0, 0, 0), 2.6, LUZ['fre'])
import os
if os.environ.get('SEGURA'):   # solo la bóveda, sin la placa, para medir la zona segura
    sc.render.film_transparent = True; col.objects[0].hide_render = True
    for o in col.objects:
        if o.type == 'MESH' and o.data.materials and o.data.materials[0].name in ('tela', 'hondo') and o.parent is None: o.hide_render = True
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); bg.inputs[0].default_value = (.085, .095, .085, 1); bg.inputs[1].default_value = .8
sc.render.film_transparent = op in 'PS' or bool(os.environ.get('SEGURA')); sc.render.image_settings.color_mode = 'RGBA'; sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = spp; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 8; cy.sample_clamp_indirect = 6; cy.use_adaptive_sampling = True
sc.render.resolution_x = sc.render.resolution_y = px; sc.render.resolution_percentage = 100; sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.exposure = -.25
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '8'; sc.render.filepath = out; bpy.ops.render.render(write_still=True)
