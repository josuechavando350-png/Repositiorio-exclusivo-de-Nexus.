# Construye la sala del estudio en Blender con las mismas medidas que el recorrido 3D y hornea la luz
# (directa + rebotes) de los focos en mapas de luz. Coordenadas: x, y arriba, z como three.js;
# en Blender (x, -z, y).
import bpy, bmesh, math, json, sys, os
from mathutils import Vector
OUT = '/home/claude/e3d/bake/'
TEST = '--prueba' in sys.argv
H, A, RC, R = 5.4, 8.0, 3.0, 20.0
STRAIGHT = 2*(A-RC); ARC = math.pi/2*RC; SIDE = STRAIGHT+ARC; L = 4*SIDE
SIDES = [((-A+RC,-A),(1,0),(A-RC,-A+RC),-math.pi/2),((A,-A+RC),(0,1),(A-RC,A-RC),0),
         ((A-RC,A),(-1,0),(-A+RC,A-RC),math.pi/2),((-A,A-RC),(0,-1),(-A+RC,-A+RC),math.pi)]
def path(s):
    s%=L; i=int(s//SIDE); u=s-i*SIDE; st,dr,c,a0=SIDES[i]
    if u<=STRAIGHT: return (st[0]+dr[0]*u, st[1]+dr[1]*u, dr[0], dr[1])
    th=a0+(u-STRAIGHT)/RC
    return (c[0]+RC*math.cos(th), c[1]+RC*math.sin(th), -math.sin(th), math.cos(th))
PIEZAS = {
 "paginas-web": dict(m=0.0058, ped=(242,887,578,880), fondo=1.6, prof=1.2, box=(250,1043,56,578)),
 "experiencias-3d": dict(m=0.0056, ped=(758,1415,662,885), fondo=2.4, prof=2.0, box=(752,1419,62,662)),
 "campanas": dict(m=0.00608, ped=(227,854,618,858), fondo=2.2, prof=1.1, box=(244,861,122,618)),
 "chatbots": dict(m=0.00645, ped=(456,1206,603,835), fondo=1.3, prof=1.0, box=(463,1199,132,603)),
}
P = [("inicio",0.0),("paginas-web",STRAIGHT),("experiencias-3d",SIDE+STRAIGHT/2),("campanas",2*SIDE+STRAIGHT/2),("chatbots",3*SIDE+STRAIGHT/2)]
def B(v): return Vector((v[0], -v[2], v[1]))

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 24 if TEST else 48
sc.cycles.max_bounces = 4
sc.cycles.diffuse_bounces = 3
sc.cycles.glossy_bounces = 1
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0,0,0,1)

def mat(name, rgb, rough=0.7, alpha_img=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    if alpha_img:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(alpha_img)
        m.node_tree.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m
lin = lambda c: tuple(((x/255)**2.2) for x in c)
M_WALL = mat('muro', lin((40,35,31)))     # madera oscura
M_CONC = mat('concreto', lin((70,64,59)))
M_FLOOR = mat('piso', lin((80,73,68)), 0.35)
M_CEIL = mat('techo', lin((40,36,31)))
M_PED = mat('marmol', lin((34,31,29)), 0.3)
M_LOGO = mat('logo', lin((40,38,36)), 0.4)

def mesh(name, faces_world, uvs=None, m=None, closed=False, toward=None):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    for k, f in enumerate(faces_world):
        vs = [bm.verts.new(B(p)) for p in f]
        face = bm.faces.new(vs)
        if uvs:
            for loop, uv in zip(face.loops, uvs[k]): loop[uvl].uv = uv
    bm.normal_update()
    if closed:  # caja: cada cara hacia afuera de su centro
        cen = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
        for f in bm.faces:
            if f.normal.dot(f.calc_center_median() - cen) < 0: f.normal_flip()
    if toward is not None:
        t = B(toward)
        for f in bm.faces:
            if f.normal.dot(t - f.calc_center_median()) < 0: f.normal_flip()
    bm.normal_update()
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    if m: ob.data.materials.append(m)
    return ob

def rot(x, z, th):  # rotación de three.js alrededor de y
    return (x*math.cos(th) + z*math.sin(th), -x*math.sin(th) + z*math.cos(th))
def box(name, cx, cy, cz, w, h, dpt, th, origin, m):
    # caja en coordenadas locales de una parada; caras con el orden de vértices hacia afuera
    hx, hy, hz = w/2, h/2, dpt/2
    corners = {}
    for sx in (-1,1):
        for sy in (-1,1):
            for sz in (-1,1):
                lx, ly, lz = cx+sx*hx, cy+sy*hy, cz+sz*hz
                wx, wz = rot(lx, lz, th)
                corners[(sx,sy,sz)] = (origin[0]+wx, ly, origin[1]+wz)
    F = [[(1,-1,-1),(1,1,-1),(1,1,1),(1,-1,1)], [(-1,-1,1),(-1,1,1),(-1,1,-1),(-1,-1,-1)],
         [(-1,1,-1),(-1,1,1),(1,1,1),(1,1,-1)], [(-1,-1,-1),(1,-1,-1),(1,-1,1),(-1,-1,1)],
         [(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)], [(1,-1,-1),(-1,-1,-1),(-1,1,-1),(1,1,-1)]]
    # en Blender el eje y se invierte: el orden visto desde afuera cambia de sentido
    ob = mesh(name, [[corners[c] for c in reversed(f)] for f in F], m=m, closed=True)
    return ob

objs = {}
# piso y techo
objs['piso'] = mesh('piso', [[(-R,0,R),(R,0,R),(R,0,-R),(-R,0,-R)]], [[(0,0),(1,0),(1,1),(0,1)]], M_FLOOR, toward=(0, H/2, 0))
objs['techo'] = mesh('techo', [[(-R,H,-R),(R,H,-R),(R,H,R),(-R,H,R)]], [[(0,1),(1,1),(1,0),(0,0)]], M_CEIL, toward=(0, H/2, 0))
# muros: u a lo largo (izquierda a derecha visto desde la sala), v hacia arriba
walls = {
 'muro_n': [(-R,0,-R),(R,0,-R),(R,H,-R),(-R,H,-R)],
 'muro_e': [(R,0,-R),(R,0,R),(R,H,R),(R,H,-R)],
 'muro_s': [(R,0,R),(-R,0,R),(-R,H,R),(R,H,R)],
 'muro_o': [(-R,0,R),(-R,0,-R),(-R,H,-R),(-R,H,R)],
}
for n, q in walls.items():
    objs[n] = mesh(n, [list(reversed(q))], [list(reversed([(0,0),(1,0),(1,1),(0,1)]))], M_WALL, toward=(0, H/2, 0))

estaciones = {}
for slug, s in P:
    x, z, tx, tz = path(s); fx, fz = tz, -tx
    wall = (x + fx*(R-A), z + fz*(R-A)); th = math.atan2(-fx, -fz)
    estaciones[slug] = dict(wall=wall, th=th)
    if slug == 'inicio':
        w = H*1075/620
        q = []
        for lx, ly in ((-w/2,0),(w/2,0),(w/2,H),(-w/2,H)):
            wx, wz = rot(lx, 0.03, th); q.append((wall[0]+wx, ly, wall[1]+wz))
        objs['logo'] = mesh('logo', [list(reversed(q))], [list(reversed([(0,0),(1,0),(1,1),(0,1)]))], M_LOGO, toward=(0, H/2, 0))
        continue
    k = PIEZAS[slug]
    objs['panel_'+slug] = box('panel_'+slug, 0, H/2, 0.2, 10, H, 0.35, th, wall, M_CONC)
    px0,px1,py0,py1 = k['ped']; pw=(px1-px0)*k['m']; ph=(py1-py0)*k['m']; pd=k['fondo']; zc=1.4+pd/2
    objs['pedestal_'+slug] = box('pedestal_'+slug, 0, ph/2, zc, pw, ph, pd, th, wall, M_PED)
    # la escultura en relieve: solo para que proyecte su sombra
    x0,x1,y0,y1 = k['box']; cw=(x1-x0)*k['m']; ch=(y1-y0)*k['m']; cx=((x0+x1)/2-(px0+px1)/2)*k['m']
    img = f'/home/claude/e3d/tex/{slug}-pieza.webp'; dep = bpy.data.images.load(f'/home/claude/e3d/tex/{slug}-pieza-prof.webp')
    dw, dh = dep.size; dpx = list(dep.pixels)
    def dd(u, v):
        i = min(dw-1, int(u*(dw-1))); j = min(dh-1, int(v*(dh-1)))
        return dpx[(j*dw+i)*4]
    nx, ny = 90, max(2, int(90*ch/cw))
    me = bpy.data.meshes.new('pieza_'+slug); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    grid = []
    for j in range(ny+1):
        row = []
        for i in range(nx+1):
            u, v = i/nx, j/ny
            lx = cx + (u-0.5)*cw; ly = ph + v*ch; lz = zc - k['prof']*0.35 + (dd(u, v) - 0.45)*k['prof']
            wx, wz = rot(lx, lz, th)
            row.append((bm.verts.new(B((wall[0]+wx, ly, wall[1]+wz))), (u, v)))
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            q = [grid[j][i], grid[j][i+1], grid[j+1][i+1], grid[j+1][i]]
            f = bm.faces.new([a for a, _ in reversed(q)])
            for loop, (_, uv) in zip(f.loops, reversed(q)): loop[uvl].uv = uv
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('pieza_'+slug, me); sc.collection.objects.link(ob)
    ob.data.materials.append(mat('m_'+slug, (0.05,0.05,0.05), 0.6, img))

# focos: lavamuros cada 3 m a 0.9 m de cada muro, una rejilla tenue al centro y uno sobre cada pieza
def spot(pos, energy, size, blend, aim=None, color=(1.0, 0.86, 0.70)):
    l = bpy.data.lights.new('f', 'SPOT'); l.energy = energy; l.spot_size = math.radians(size); l.spot_blend = blend
    l.shadow_soft_size = 0.05; l.color = color
    o = bpy.data.objects.new('f', l); sc.collection.objects.link(o); o.location = B(pos)
    if aim is not None:
        d = (B(aim) - B(pos)).normalized(); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return o
focos = []
for k in range(-6, 7):
    a = 1.5 + 3*k
    if abs(a) > R-0.6: continue
    for p in ((a, H-0.04, -R+0.9), (R-0.9, H-0.04, a), (a, H-0.04, R-0.9), (-R+0.9, H-0.04, a)):
        spot(p, 260, 84, 0.85); focos.append(p)
# luz de relleno suave al centro: paneles grandes en el techo (sin manchas en rejilla)
for gx in (-10, 0, 10):
    for gz in (-10, 0, 10):
        l = bpy.data.lights.new('a', 'AREA'); l.shape = 'SQUARE'; l.size = 6.0; l.energy = 110; l.color = (1.0, 0.88, 0.74)
        o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = B((gx, H-0.05, gz))
for slug, e in estaciones.items():
    if slug == 'inicio': continue
    wall, th = e['wall'], e['th']
    for side in (-1.6, 1.6):
        lx, lz = rot(side, 6.2, th); aim = rot(0, 1.8, th)
        spot((wall[0]+lx, H-0.04, wall[1]+lz), 420, 40, 0.6, aim=(wall[0]+aim[0], 1.6, wall[1]+aim[1]))
json.dump(dict(focos=focos), open(OUT+'focos.json', 'w'))

# vista de prueba desde la parada del busto
if TEST:
    x, z, tx, tz = path(3*SIDE+STRAIGHT/2); fx, fz = tz, -tx
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam)
    cam.location = B((x, 1.45, z)); cam.rotation_euler = (B((x+fx, 1.45, z+fz)) - cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(37.5); cam.data.shift_y = -0.08
    sc.camera = cam; sc.render.resolution_x, sc.render.resolution_y = 640, 360
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = 0
    sc.render.filepath = OUT + 'prueba.png'; bpy.ops.render.render(write_still=True)
    sys.exit(0)

# hornear: luz que llega (sin el color del material), por objeto
sc.cycles.bake_type = 'DIFFUSE'
sc.render.bake.use_pass_direct = True; sc.render.bake.use_pass_indirect = True; sc.render.bake.use_pass_color = False
sc.render.bake.margin = 6
sizes = {'piso': (1024,1024), 'techo': (256,256), 'logo': (512,256)}
for n in ('muro_n','muro_e','muro_s','muro_o'): sizes[n] = (1536, 208)
for n in objs:
    if n.startswith('panel_'): sizes[n] = (1024, 512)
    if n.startswith('pedestal_'): sizes[n] = (512, 512)
only = [a for a in sys.argv if a.startswith('--solo=')]
names = only[0][7:].split(',') if only else [n for n in objs if n not in ('techo', 'logo')]
for n in names:
    ob = objs[n]
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    if n.startswith('panel_') or n.startswith('pedestal_'):
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02); bpy.ops.object.mode_set(mode='OBJECT')
    w, h = sizes[n]
    img = bpy.data.images.new('lm_'+n, w, h, float_buffer=True)
    m = ob.data.materials[0].copy(); ob.data.materials[0] = m
    t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; m.node_tree.nodes.active = t
    bpy.ops.object.bake(type='DIFFUSE')
    img.filepath_raw = OUT + f'{n}.exr'; img.file_format = 'OPEN_EXR'; img.save()
    print('horneado', n, flush=True)
# la geometría con sus UV de luz para three.js
if '--sin-glb' in sys.argv: sys.exit(0)
for o in list(sc.objects):
    if o.type != 'MESH' or o.name.startswith('pieza_') or o.name == 'logo': o.select_set(False)
    else: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT + 'sala.glb', use_selection=True, export_materials='NONE', export_normals=True, export_texcoords=True)
print('listo', flush=True)
