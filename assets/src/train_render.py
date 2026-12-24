"""Beauty / review renders of the exported train.glb (never of the source scene).
Blender -b --factory-startup -P assets/src/train_render.py -- --glb F --out DIR --views a,b [--spp 64] [--w 1600] [--clay]"""
import bpy, sys, os, math, json, struct
from mathutils import Vector, Matrix
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def opt(n, d=None): return A[A.index(n) + 1] if n in A else d
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GLB = opt('--glb', ROOT + '/public/models/train.glb'); OUT = opt('--out', ROOT + '/assets/renders'); W = int(opt('--w', 1600)); SPP = int(opt('--spp', 64))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB); sc = bpy.context.scene; O = bpy.data.objects
g = lambda x, y, z: Vector((x, -z, y))                       # glTF -> Blender
_b = open(GLB, 'rb').read(); _j = json.loads(_b[20:20 + struct.unpack('<I', _b[12:16])[0]])
BASE = {m['name']: (*m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])[:3], 1) for m in _j['materials']}
for m in bpy.data.materials:                                 # the engine multiplies COLOR_0; do the same here
    nt = m.node_tree; b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b: continue
    inp = b.inputs['Base Color']
    for l in list(inp.links): nt.links.remove(l)
    col = BASE.get(m.name, tuple(inp.default_value))
    if '--clay' in A: col = (.55, .55, .55, 1); b.inputs['Metallic'].default_value = 0
    v = nt.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'; x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'
    x.inputs[0].default_value = 1; x.inputs[6].default_value = col; nt.links.new(v.outputs[0], x.inputs[7]); nt.links.new(x.outputs[2], inp)
    # single-sided like the engine: the camera looks straight through a back face
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); src = out.inputs[0].links[0].from_socket; ge, lp = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeLightPath')
    mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; nt.links.new(ge.outputs['Backfacing'], mu.inputs[0]); nt.links.new(lp.outputs['Is Camera Ray'], mu.inputs[1])
    tr, mx = nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeMixShader'); nt.links.new(mu.outputs[0], mx.inputs[0]); nt.links.new(src, mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])
def inst(src, name, z, flip=False, x=0.):
    """Copy a node with its children to chainage z."""
    def cp(o, par):
        n = o.copy(); n.hide_render = False; bpy.context.collection.objects.link(n); n.parent = par
        for c in o.children: cp(c, n)
        return n
    n = cp(O[src], None); n.matrix_world = Matrix.Translation(g(x, 0, z)) @ Matrix.Rotation(math.pi if flip else 0, 4, 'Z') @ O[src].matrix_world
    return n
SRC = [o for o in list(O)]
def show(names, on=True):
    for o in SRC:
        r = o
        while r.parent: r = r.parent
        o.hide_render = not (r.name in names) if on else True
def mat(name, col, rough, metal=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m
def slab(cx, cy, cz, sx, sy, sz, m):
    bpy.ops.mesh.primitive_cube_add(size=1, location=g(cx, cy, cz)); o = bpy.context.object; o.scale = (sx, sz, sy); o.data.materials.append(m); return o
def world():
    conc, rail, gr = mat('r_conc', (.23, .225, .21), .9), mat('r_rail', (.45, .43, .41), .3, 1.), mat('r_ground', (.075, .10, .035), 1.)
    slab(0, -.45, 0, 12.2, .3, 400, conc)
    for t in (0, -4.5):
        for sx in (-1, 1): slab(t + sx*.7535, -.08, 0, .07, .16, 400, rail)
        slab(t, -.24, 0, 2.4, .14, 400, conc)
    slab(0, -9, 0, 3000, .1, 3000, gr)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree
    sky = nt.nodes.new('ShaderNodeTexSky')
    for a, v in (('sun_elevation', math.radians(34)), ('sun_rotation', math.radians(float(opt('--sun', 62)))), ('sun_disc', False)):
        try: setattr(sky, a, v)
        except Exception as e: print(e)
    bg = nt.nodes['Background']; nt.links.new(sky.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = float(opt('--sky', .055))
    s = bpy.data.lights.new('sun', 'SUN'); s.energy = 4.2; s.angle = .012; s.color = (1, .93, .84); so = bpy.data.objects.new('sun', s); bpy.context.collection.objects.link(so)
    az = math.radians(float(opt('--sun', 62))); d = g(math.sin(az), .72, math.cos(az)); so.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
def go():
    try: bpy.ops.render.render(write_still=True)
    except RuntimeError as e:                                # shared GPU out of memory: finish on the CPU
        print('GPU failed, using cpu'); sc.cycles.device = 'CPU'; bpy.ops.render.render(write_still=True)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam); sc.camera = cam; cam.data.clip_start = .02; cam.data.clip_end = 5000
def shot(name, p, t, lens=35, h=None, ortho=None):
    cam.location = g(*p); cam.rotation_euler = (g(*t) - g(*p)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens
    cam.data.type = 'ORTHO' if ortho else 'PERSP'
    if ortho: cam.data.ortho_scale = ortho
    sc.render.resolution_x = W; sc.render.resolution_y = h or int(W * 9 / 16); sc.render.filepath = f'{OUT}/train_{name}.png'; go()
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True
P = bpy.context.preferences.addons['cycles'].preferences
try:
    P.compute_device_type = 'METAL'; P.get_devices()
    for d in P.devices: d.use = True
    sc.cycles.device = 'CPU' if '--cpu' in A else 'GPU'
except Exception as e: print('cpu', e)
sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.look = 'None'
have = lambda n: n in O
world(); show([], False)
LEADZ, PITCH = 0.0, 25.0
def rake(n=3, panto=1):
    """Lead + mids, lead centre at z=0; bogies placed on the anim_bogie_* empties."""
    out = [inst('car_lead', 'L', 0)]
    for i in range(n):
        src = 'car_mid_panto' if i == panto and have('car_mid_panto') else 'car_mid'
        out.append(inst(src, 'M', -13.0 - 12.5 - 25*i))
    if have('bogie'):
        for z in (7.9, -9.4): out.append(inst('bogie', 'B', z))
        for i in range(n):
            for d in (8.75, -8.75): out.append(inst('bogie', 'B', -25.5 - 25*i + d))
    return out
V = opt('--views', 'front34,side,nose,eye').split(',')
def hide(l):
    for o in l:
        o.hide_render = True; hide(o.children)
def one(src):
    return inst(src, 'X', 0)
if set(V) & {'front34', 'side', 'nose', 'eye', 'front', 'top', 'rear', 'under', 'screen', 'low', 'louv', 'dr', 'coup', 'door', 'panto', 'pantofar', 'bogieside', 'sideortho'}:
    R = rake()
    D = {'front34': ((7.2, 1.9, 24.5), (0.3, 1.55, 6.5), 38), 'side': ((17.0, 2.0, 3.0), (0, 1.75, 2.2), 24), 'nose': ((3.6, 1.75, 16.4), (0, 1.75, 11.0), 34),
         'eye': ((6.6, 1.65, 1.5), (0, 1.9, -6.0), 26), 'front': ((0.0, 1.9, 33), (0, 1.75, 0), 85), 'top': ((5.0, 9.0, 20), (0, 1.6, 6), 38),
         'rear': ((6, 2.0, -7), (0, 1.8, -13.5), 32), 'under': ((4.6, .25, 9.5), (0, .55, 5.5), 30), 'screen': ((3.6, 3.4, 14.2), (0, 2.6, 10.2), 40),
         'louv': ((4.4, 1.0, -26.5), (1.4, .7, -28.5), 34), 'dr': ((5.0, 2.2, -14.6), (1.6, 2.2, -14.2), 40), 'low': ((3.6, .7, 19.5), (0, 1.5, 9), 28), 'coup': ((4.8, 1.8, -11.5), (0.8, 1.8, -13.6), 30), 'door': ((4.6, 2.1, -1.6), (1.6, 2.1, -2.2), 32),
         'panto': ((5.6, 5.2, -44), (0, 4.0, -50.7), 38), 'pantofar': ((15, 3, -36), (0, 2.6, -50), 30), 'bogieside': ((4.5, .9, 9.2), (1, .6, 8.0), 34)}
    for v in V:
        if v == 'sideortho': shot(v, (40, 1.95, 7.5), (0, 1.95, 7.5), h=int(W*.36), ortho=13)
        elif v in D: shot(v, *D[v])
    hide(R)
for v in V:                                                  # interiors, seen from their own empties
    if v in ('cab', 'window', 'saloon'):
        cam.data.type = 'PERSP'; src = 'cab_interior' if v == 'cab' else 'saloon_interior'; R = [one(src)]
        if v == 'cab':
            for o in SRC: pass
        e = O['cam_cab' if v == 'cab' else 'cam_window']; M = e.matrix_world.copy()
        cam.matrix_world = M @ Matrix.Rotation(-HP if False else 0, 4, 'X') if False else M @ Matrix.Rotation(math.pi/2, 4, 'X')
        cam.data.lens = 18 if v == 'cab' else 20
        if v == 'saloon': cam.location = g(0, 2.75, -4.4); cam.rotation_euler = (g(0, 2.35, 4) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.view_settings.exposure = float(opt('--ixp', .6))
        sc.render.resolution_x = W; sc.render.resolution_y = int(W*9/16); sc.render.filepath = f'{OUT}/train_{v}.png'; go(); hide(R); sc.view_settings.exposure = 0
if 'bogie' in V:
    R = [one('bogie')]; shot('bogie', (3.2, 1.5, 3.4), (0, .45, 0), 45); hide(R)
if 'lods' in V:
    R = [inst(n, 'x', z) for n, z in (('car_lead_lod1', 0), ('car_mid_lod1', -25.5)) if have(n)]; shot('lod1', (7.2, 1.9, 24.5), (.3, 1.55, 6.5), 38); shot('lod1_side', (22, 2, -10), (0, 1.8, -12), 22); hide(R)
    R = [inst(n, 'x', z) for n, z in (('car_lead_lod2', 0), ('car_mid_lod2', -25.5)) if have(n)]; shot('lod2', (22, 2, 14), (0, 1.8, -2), 28); hide(R)
