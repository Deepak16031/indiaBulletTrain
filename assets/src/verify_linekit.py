"""Re-import each GLB and check it: Blender -b --factory-startup -P verify_linekit.py -- [track machines props]
Prints one row per node (tris, size, bounds in glTF axes) and flags: missing AO, unknown materials, NaN, visible backfaces."""
import bpy, sys, json, os, random, struct, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models')
OK = set('concrete concrete_dark steel steel_painted_blue steel_painted_yellow steel_painted_red glass glass_dark roof_white roof_metal floor platform_edge sign_yellow sign_blue light_warm light_cool light_red rubber soil foliage wood accent'.split())
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['track', 'machines', 'props']
random.seed(1)
for name in args:
    path = os.path.join(ROOT, name + '.glb')
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    J = json.loads(raw[20:20 + n])
    mats = [m['name'] for m in J['materials']]
    bad = sorted({m for m in mats if m not in OK and not m.startswith('train_')})
    noao = [m['name'] for m in J['meshes'] for p in m['primitives'] if 'COLOR_0' not in p['attributes']]
    nonrm = [m['name'] for m in J['meshes'] for p in m['primitives'] if 'NORMAL' not in p['attributes']]
    tot = sum(J['accessors'][p['indices']]['count'] // 3 for nd in J['nodes'] if 'mesh' in nd for p in J['meshes'][nd['mesh']]['primitives'])
    print(f'## {name}.glb {len(raw) / 1e6:.2f} MB nodes {len(J["nodes"])} tris {tot} materials {sorted(set(mats))} unknown {bad} textures {len(J.get("textures", []))} noAO {noao} noNormal {nonrm} ext {J.get("extensionsUsed")}')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in sorted(bpy.data.objects, key=lambda o: o.name):
        if o.type != 'MESH':
            print(f'   empty {o.name:24s} parent {o.parent.name if o.parent else "-"} at {tuple(round(k, 2) for k in (o.location.x, o.location.z, -o.location.y))}')
            continue
        me = o.data
        me.calc_loop_triangles()
        vs = [Vector((v.co.x, v.co.z, -v.co.y)) for v in me.vertices]
        nan = any(not math.isfinite(k) for v in vs for k in v)
        mn, mx = [min(v[i] for v in vs) for i in range(3)], [max(v[i] for v in vs) for i in range(3)]
        T = [tuple(t.vertices) for t in me.loop_triangles]
        mt = [me.materials[t.material_index].name.split('.')[0] for t in me.loop_triangles]
        nr, two = [], {}
        for t in T:
            a, b, c = (vs[i] for i in t)
            nr.append((b - a).cross(c - a).normalized())
            two.setdefault(frozenset(tuple(round(k, 4) for k in vs[i]) for i in t), []).append(1)
        dbl = [len(two[frozenset(tuple(round(k, 4) for k in vs[i]) for i in t)]) > 1 for t in T]
        bvh = BVHTree.FromPolygons(vs, T)
        C = (Vector(mn) + Vector(mx)) / 2
        R = (Vector(mx) - Vector(mn)).length
        hits, back, where = 0, 0, {}
        for _ in range(6000):
            d = Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 1))).normalized()
            d.y = abs(d.y)                              # seen from above: open undersides do not count
            tgt = Vector(random.uniform(mn[i], mx[i]) for i in range(3))
            h = bvh.ray_cast(tgt + d * R * 2, -d)
            if h[0] is None:
                continue
            hits += 1
            if nr[h[2]].dot(d) < -1e-3 and not dbl[h[2]] and mt[h[2]] not in ('foliage', 'glass'):
                back += 1
                k = (mt[h[2]], *(round(c, 0) for c in h[0]), 'n', *(round(c, 1) for c in nr[h[2]]))
                where[k] = where.get(k, 0) + 1
        pc = 100 * back / max(1, hits)
        top = sorted(where.items(), key=lambda kv: -kv[1])[:3] if pc > .3 else ''
        sz = [mx[i] - mn[i] for i in range(3)]
        print(f'{o.name:26s} {len(T):6d}  {sz[0]:7.2f} x {sz[1]:7.2f} x {sz[2]:7.2f}  y {mn[1]:.2f}..{mx[1]:.2f}  z {mn[2]:.2f}..{mx[2]:.2f}  parent {o.parent.name if o.parent else "-"} back {pc:.1f}% {top} {"NAN" if nan else ""}')
