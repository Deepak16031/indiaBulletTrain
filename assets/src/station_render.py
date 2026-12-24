"""Re-import a shipped station GLB, verify it, and render cam_hero / cam_platform in low sun.
Blender -b --factory-startup -P assets/src/station_render.py -- <id> <outdir> [views=hero,platform] [w=1600] [spp=48] [verify]
Extra view syntax: name:px,py,pz,tx,ty,tz,fov in contract coordinates."""
import bpy, sys, os, math, json
sys.dont_write_bytecode = True
from mathutils import Matrix, Vector as V
A = sys.argv[sys.argv.index('--') + 1:]; sid, out = A[0], A[1]
opt = dict(a.split('=', 1) for a in A[2:] if '=' in a); views = opt.get('views', 'hero;platform').split(';')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
f = f'{ROOT}/public/models/station_{sid}.glb'; bpy.ops.import_scene.gltf(filepath=f)
D = bpy.data.objects; bpy.context.view_layer.update()
CON = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))

def verify():
    r = {'file_mb': round(os.path.getsize(f) / 1e6, 2)}; allow = set('concrete concrete_dark steel steel_painted_blue steel_painted_yellow steel_painted_red glass glass_dark roof_white roof_metal floor platform_edge sign_yellow sign_blue light_warm light_cool light_red train_white train_green train_stripe train_grey rubber soil foliage wood accent'.split())
    for l in ('lod0', 'lod1'):
        n = 0; lo = V((1e9,) * 3); hi = -lo; bad = []; draws = 0; ms = set()
        for o in D[l].children_recursive:
            if o.type != 'MESH': continue
            o.data.calc_loop_triangles(); n += len(o.data.loop_triangles); draws += len(o.data.materials); ms.add(o.data.name)
            if not o.data.color_attributes: bad.append(o.name)
            for m in o.data.materials:
                if m.name.split('.')[0] not in allow: bad.append(m.name)
            for c in o.bound_box:
                p = CON @ o.matrix_world @ V(c); lo = V(map(min, lo, p)); hi = V(map(max, hi, p))
        r[l] = dict(tris=n, draws=draws, meshes=len(ms), min=[round(a, 1) for a in lo], max=[round(a, 1) for a in hi], problems=bad)
    emp = {}
    for o in D:
        if o.type == 'EMPTY' and o.name[:4] in ('ligh', 'sign', 'cam_', 'anim'): emp[o.name.split('_')[0]] = emp.get(o.name.split('_')[0], 0) + 1
    r['empties'] = emp; r['cams'] = {n: [round(a, 1) for a in (CON @ D[n].matrix_world).translation] for n in ('cam_hero', 'cam_platform')}
    print('VERIFY', sid, json.dumps(r))
verify()
if 'verify' in A: sys.exit()

hide = D['lod1'] if opt.get('lod', '0') == '0' else D['lod0']
for o in hide.children_recursive: o.hide_render = True
import struct
raw = open(f, 'rb').read(); gj = json.loads(raw[20:20 + struct.unpack('<I', raw[12:16])[0]])
base = {m['name']: m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1]) for m in gj['materials']}
for m in bpy.data.materials:                       # multiply baked AO into the base colour, as the engine does
    if not m.node_tree: continue
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b: continue
    for l in list(b.inputs['Base Color'].links): m.node_tree.links.remove(l)
    a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = ''
    x = m.node_tree.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = float(opt.get('ao', .6))
    x.inputs[6].default_value = (*base.get(m.name, (1, 1, 1))[:3], 1); m.node_tree.links.new(a.outputs[0], x.inputs[7]); m.node_tree.links.new(x.outputs[2], b.inputs['Base Color'])
    if m.name.startswith('light_'): b.inputs['Emission Strength'].default_value = float(opt.get('glow', 6))
sc = bpy.context.scene; sc.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = True
    sc.cycles.device = 'GPU'
except Exception as e: print('cpu', e)
sc.cycles.samples = int(opt.get('spp', 48)); sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.cycles.transparent_max_bounces = 12
w = int(opt.get('w', 1600)); sc.render.resolution_x = w; sc.render.resolution_y = int(w * 9 / 16)
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(opt.get('ev', 0))
W = bpy.data.worlds.new('w'); sc.world = W; W.use_nodes = True; nt = W.node_tree; bg = nt.nodes['Background']
az, el = float(opt.get('az', 38)), math.radians(float(opt.get('el', 17)))      # az: degrees from +X toward -Z
sky = nt.nodes.new('ShaderNodeTexSky'); types = [e.identifier for e in sky.bl_rna.properties['sky_type'].enum_items]
sky.sky_type = next(t for t in ('MULTIPLE_SCATTERING', 'NISHITA', 'SINGLE_SCATTERING') if t in types); sky.sun_disc = False; sky.sun_elevation = el; sky.sun_rotation = math.radians(90 - az)
nt.links.new(sky.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = float(opt.get('sky', .22))
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = float(opt.get('sun', 4.2)); sun.angle = .01; sun.color = (1, .83, .62); so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
a = math.radians(az); d = V((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))); so.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
gy = float(opt.get('ground', -16.05))
g = bpy.data.meshes.new('g'); R = 4000; g.from_pydata([(-R, -R, gy), (R, -R, gy), (R, R, gy), (-R, R, gy)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', g); sc.collection.objects.link(go)
gm = bpy.data.materials.new('gm'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.13, .15, .06, 1); gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; g.materials.append(gm)
if sid == 'bkc': go.location.z = -9.2 - gy; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.2, .13, .08, 1)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.clip_end = 5000
for vw in views:
    n, _, spec = vw.partition(':')
    if spec:
        p = list(map(float, spec.split(','))); P, T = V(p[:3]), V(p[3:6]); fov = p[6] if len(p) > 6 else 50
        z = (P - T).normalized(); x = V((0, 1, 0)).cross(z).normalized() if abs(z.y) < .999 else V((1, 0, 0)); y = z.cross(x)
        co.matrix_world = CON.inverted() @ (Matrix.Translation(P) @ Matrix((x, y, z)).transposed().to_4x4())
    else:
        e = D['cam_' + n]; fov = e.get('fov', 50); co.matrix_world = e.matrix_world @ CON.inverted() if False else CON.inverted() @ (CON @ e.matrix_world @ CON.inverted())
    cam.angle = math.radians(fov); sc.view_settings.exposure = float(opt.get('ev', 0)) + (1.3 if n == 'platform' else 0); sc.render.filepath = f'{out}/{sid}_{n}.png'; bpy.ops.render.render(write_still=True)
    print('RENDER', sc.render.filepath)
