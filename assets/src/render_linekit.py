"""Sunlit test renders of the exported GLBs (reads public/models, never the generator scenes).
Blender -b --factory-startup -P assets/src/render_linekit.py -- shots.json [out_dir]
shots.json: [{"out": "a.png", "models": ["track"], "place": [["node", x,y,z, ry, sy]], "cam": [x,y,z], "at": [x,y,z], "lens": 35,
              "sun": [elev, azim], "ground": y|null, "res": [w,h], "spp": 64, "ao": 0..1}]   coordinates are glTF (Y up)."""
import bpy, json, math, os, sys
from mathutils import Matrix, Vector
a = sys.argv[sys.argv.index('--') + 1:]
HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, '..', '..', 'public', 'models')
OUT = a[1] if len(a) > 1 else '.'
shots = json.load(open(a[0]))
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
try:
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'METAL'; p.refresh_devices()
    for d in p.devices: d.use = True
    S.cycles.device = 'GPU'
except Exception as e:
    print('cpu', e)
S.render.engine = 'CYCLES'
S.cycles.use_denoising = True
S.view_settings.view_transform = 'AgX'
S.view_settings.look = 'AgX - Medium High Contrast'
lib = bpy.data.scenes.new('lib')
nodes = {}


def load(m):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, m + '.glb'))
    for o in set(bpy.data.objects) - before:
        for c in list(o.users_collection): c.objects.unlink(o)
        nodes[o.name] = o
    for mat in bpy.data.materials:
        if mat.get('ao_done') or not mat.node_tree: continue
        mat['ao_done'] = 1
        nt = mat.node_tree
        b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not b: continue
        i = b.inputs['Base Color']
        while i.is_linked:                      # the importer already multiplies by the vertex colour
            n = i.links[0].from_node
            if not any(k.type == 'RGBA' for k in n.inputs): i = None; break    # pure white base colour
            i = next((k for k in n.inputs if k.type == 'RGBA' and not k.is_linked and min(k.default_value[:3]) < .9999 and k.enabled), None) or next(k for k in n.inputs if k.type == 'RGBA')
        col = i.default_value[:] if i else (1, 1, 1, 1)
        for l in list(b.inputs['Base Color'].links): nt.links.remove(l)
        at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Color'
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.name = 'AOMIX'
        mx.inputs[6].default_value = col
        nt.links.new(at.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])


def B(v): return Vector((v[0], -v[2], v[1]))


def inst(src, parent, M):
    o = src.copy()
    S.collection.objects.link(o); made.append(o)
    o.parent = parent
    if parent is None: o.matrix_world = M @ src.matrix_basis
    else: o.matrix_parent_inverse = src.matrix_parent_inverse
    for c in src.children: inst(c, o, None)
    return o


w = bpy.data.worlds.new('w'); S.world = w
try: w.use_nodes = True
except Exception: pass
nt = w.node_tree
bg = next((n for n in nt.nodes if n.type == 'BACKGROUND'), None) or nt.nodes.new('ShaderNodeBackground')
sky = nt.nodes.new('ShaderNodeTexGradient'); cr = nt.nodes.new('ShaderNodeValToRGB'); tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
mp.inputs['Rotation'].default_value = (0, math.radians(90), 0)
nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], sky.inputs[0]); nt.links.new(sky.outputs[0], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0])
cr.color_ramp.elements[0].color = (.62, .70, .78, 1); cr.color_ramp.elements[1].color = (.13, .28, .58, 1)
cr.color_ramp.elements[1].position = .6
bg.inputs[1].default_value = .75
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); S.collection.objects.link(sun)
sun.data.energy = 4.2; sun.data.angle = .009; sun.data.color = (1, .93, .82)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam
cam.data.clip_end = 5000
gm = bpy.data.materials.new('ground'); gm.use_nodes = True
gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.30, .235, .16, 1)
gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .95
bpy.ops.mesh.primitive_plane_add(size=6000); G = bpy.context.object; G.data.materials.append(gm)
made = []
for s in shots:
    for m in s['models']:
        if m not in globals().setdefault('_l', set()):
            _l.add(m); load(m)
    for o in made: bpy.data.objects.remove(o)
    made.clear()
    for q in s['place']:
        n, x, y, z = q[:4]
        ry, sy = (list(q[4:]) + [0, 1][len(q) - 4:])[:2]
        inst(nodes[n], None, Matrix.Translation(B((x, y, z))) @ Matrix.Rotation(math.radians(ry), 4, 'Z') @ Matrix.Diagonal((1, 1, sy, 1)))
    for m in bpy.data.materials:
        if m.node_tree and 'AOMIX' in m.node_tree.nodes: m.node_tree.nodes['AOMIX'].inputs[0].default_value = s.get('ao', .6)
    G.hide_render = s.get('ground', 0) is None
    G.location = (0, 0, s.get('ground') or 0)
    el, az = s.get('sun', [38, 40])
    d = Vector((math.sin(math.radians(az)) * math.cos(math.radians(el)), -math.cos(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el))))
    sun.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    c, t = B(s['cam']), B(s['at'])
    cam.location = c; cam.rotation_euler = (t - c).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = s.get('lens', 35)
    S.render.resolution_x, S.render.resolution_y = s.get('res', [1280, 720])
    S.cycles.samples = s.get('spp', 48)
    S.view_settings.exposure = s.get('exp', 0)
    S.render.filepath = os.path.abspath(os.path.join(OUT, s['out']))
    bpy.ops.render.render(write_still=True)
    print('RENDER', s['out'], flush=True)
