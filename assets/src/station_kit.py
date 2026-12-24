"""LINE 508 station kit: mesh builder, shared station parts, AO bake, empties and GLB export.

All geometry is authored in the *contract frame*: metres, +X right-hand of the model, +Y up, +Z = increasing
chainage, y = 0 at rail top. `to_blender` turns it into Blender's Z-up frame, and the glTF exporter turns it back.
A part is one mesh datablock; every placement of a part is a linked duplicate, so the GLB stores it once.
"""
import bpy, math, os, json
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
C = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))      # blender -> contract
CI = C.inverted()
V = Vector

# ---------------------------------------------------------------- shared dimensions
LEN, MOD, NMOD, FR = 415.0, 41.5, 10, 10.375      # platform length, module, modules, frame pitch
GROUND, GF, CONC, DECK, PLAT = -16.0, -15.85, -8.0, -0.75, 1.25
PE, PB = 9.02, 17.0                                # platform edge / platform back (|x|)
FRAMES = [(-1.5 + i) * FR for i in range(4)]
CORE_P = (12.0, 16.3, -3.0, 8.0)                   # platform slab opening in type A (x0,x1,z0,z1)
CORE_G = (9.0, 13.3, -2.5, 6.8)                    # concourse slab opening in type B
LAYOUT = 'CABABBABAC'

# name: colour, roughness, metallic, alpha, emission strength
MATS = {
    'concrete': ((.56, .55, .52), .85, 0, 1, 0), 'concrete_dark': ((.115, .118, .125), .9, 0, 1, 0),
    'steel': ((.55, .57, .6), .38, .85, 1, 0), 'steel_painted_blue': ((.05, .16, .42), .4, .1, 1, 0),
    'steel_painted_yellow': ((.86, .5, .05), .42, .1, 1, 0), 'steel_painted_red': ((.5, .075, .035), .42, .1, 1, 0),
    'glass': ((.32, .47, .55), .06, 0, .32, 0), 'glass_dark': ((.03, .07, .11), .06, .3, 1, 0),
    'roof_white': ((.82, .82, .8), .5, 0, 1, 0), 'roof_metal': ((.55, .575, .6), .36, .6, 1, 0),
    'floor': ((.47, .43, .37), .42, 0, 1, 0), 'platform_edge': ((.72, .72, .7), .7, 0, 1, 0),
    'sign_yellow': ((.95, .68, .02), .5, 0, 1, 0), 'sign_blue': ((.02, .12, .45), .5, 0, 1, 0),
    'light_warm': ((1, .72, .42), .5, 0, 1, 5), 'light_cool': ((.82, .92, 1), .5, 0, 1, 5),
    'light_red': ((1, .05, .03), .5, 0, 1, 4), 'rubber': ((.02, .02, .022), .7, 0, 1, 0),
    'train_white': ((.85, .85, .85), .3, 0, 1, 0), 'train_green': ((.05, .3, .2), .3, 0, 1, 0),
    'train_grey': ((.3, .31, .33), .35, .2, 1, 0), 'soil': ((.2, .13, .08), .95, 0, 1, 0),
    'foliage': ((.075, .15, .04), .85, 0, 1, 0), 'wood': ((.34, .17, .07), .6, 0, 1, 0),
    'accent': ((.06, .24, .6), .18, .35, 1, 0),
}
NO_OCCLUDE = {'glass', 'light_warm', 'light_cool', 'light_red'}


def lerp(a, b, t): return a + (b - a) * t
def clamp(x, a=0., b=1.): return max(a, min(b, x))
def smooth(t): t = clamp(t); return t * t * (3 - 2 * t)
def frange(a, b, step):
    n = max(1, int(math.ceil((b - a) / step - 1e-6)))
    return [a + (b - a) * i / n for i in range(n + 1)]


# ---------------------------------------------------------------- mesh builder
class MB:
    def __init__(self): self.v, self.f, self.m, self.s = [], [], [], []

    def add(self, pts):
        i = len(self.v); self.v += [tuple(p) for p in pts]; return i

    def idx(self, ids, mat, sm=False): self.f.append(tuple(ids)); self.m.append(mat); self.s.append(sm)

    def face(self, pts, mat, sm=False):
        i = self.add(pts); self.idx(range(i, i + len(pts)), mat, sm)

    def face_to(self, pts, mat, toward):
        """Face whose normal is turned to agree with direction `toward`."""
        n = newell(pts)
        self.face(pts if n.dot(V(toward)) >= 0 else pts[::-1], mat)

    def box(self, x0, x1, y0, y1, z0, z1, mat, skip='', top=None, bot=None):
        i = self.add([(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)])
        for k, q in (('w', (0, 4, 6, 2)), ('e', (1, 3, 7, 5)), ('b', (0, 1, 5, 4)),
                     ('t', (2, 6, 7, 3)), ('n', (0, 2, 3, 1)), ('s', (4, 5, 7, 6))):
            if k not in skip:
                self.idx([i + a for a in q], top if (k == 't' and top) else bot if (k == 'b' and bot) else mat)

    def cbox(self, x0, x1, y0, y1, z0, z1, c, mat, skip=''):
        """Box with all twelve edges chamfered (44 tris)."""
        lo, hi = V((x0, y0, z0)), V((x1, y1, z1)); ctr = (lo + hi) / 2
        def p(sx, sy, sz, ax):
            q = V((hi.x if sx else lo.x, hi.y if sy else lo.y, hi.z if sz else lo.z))
            for k, s in enumerate((sx, sy, sz)):
                if k != ax: q[k] += -c if s else c
            return q
        def out(pts):
            n = newell(pts); m = sum(pts, V()) / len(pts) - ctr
            m = V((m.x / (x1 - x0), m.y / (y1 - y0), m.z / (z1 - z0)))
            self.face(pts if n.dot(m) > 0 else pts[::-1], mat)
        names = 'wbn', 'ets'
        for ax in range(3):
            for s in (0, 1):
                if names[s][ax] in skip: continue
                o = [k for k in range(3) if k != ax]; r = []
                for a, b in ((0, 0), (1, 0), (1, 1), (0, 1)):
                    t = [0, 0, 0]; t[ax] = s; t[o[0]] = a; t[o[1]] = b; r.append(p(*t, ax))
                out(r)
        for ax in range(3):
            o = [k for k in range(3) if k != ax]
            for a in (0, 1):
                for b in (0, 1):
                    r = []
                    for e, face_ax in ((0, o[0]), (0, o[1]), (1, o[1]), (1, o[0])):
                        t = [0, 0, 0]; t[ax] = e; t[o[0]] = a; t[o[1]] = b; r.append(p(*t, face_ax))
                    out(r)
        for a in (0, 1):
            for b in (0, 1):
                for d in (0, 1): out([p(a, b, d, k) for k in range(3)])

    def extrude(self, pts, vec, mat, cap0=True, cap1=True, sm=False, capmat=None, closed=True):
        pts = [V(p) for p in pts]; vec = V(vec)
        if newell(pts).dot(vec) < 0: pts = pts[::-1]
        n = len(pts); i = self.add(pts); j = self.add([p + vec for p in pts])
        for k in range(n if closed else n - 1):
            l = (k + 1) % n; self.idx((i + k, i + l, j + l, j + k), mat, sm)
        if cap0: self.idx([i + k for k in range(n)][::-1], capmat or mat)
        if cap1: self.idx([j + k for k in range(n)], capmat or mat)

    def column(self, x, z, y0, y1, w, d=None, c=.12, mat='concrete', caps=False):
        d = d or w; a, b = w / 2, d / 2
        pl = [(a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c), (-a + c, -b), (a - c, -b)]
        self.extrude([(x + p, y0, z + q) for p, q in pl], (0, y1 - y0, 0), mat, caps, caps)

    def beam(self, p, q, w, h, mat, up=(0, 1, 0), caps=False, sides=4, sm=False):
        p, q = V(p), V(q); t = (q - p)
        if t.length < 1e-4: return
        t.normalize(); u = V(up)
        if abs(u.dot(t)) > .98: u = V((1, 0, 0)) if abs(t.x) < .9 else V((0, 0, 1))
        r = t.cross(u).normalized(); u = r.cross(t)
        if sides == 4: prof = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
        else: prof = [(w / 2 * math.cos(6.28319 * k / sides + .5), h / 2 * math.sin(6.28319 * k / sides + .5)) for k in range(sides)]
        self.extrude([p + r * a + u * b for a, b in prof], q - p, mat, caps, caps, sm)

    def ridge(self, p, q, w, h, mat, out):
        """Open-backed V-section strut: two lit faces standing off a surface along `out` (4 tris)."""
        p, q, o = V(p), V(q), V(out); t = (q - p).normalized(); r = t.cross(o).normalized() * w / 2; o = o.normalized() * h
        for s in (-1, 1): self.face_to([p + r * s, q + r * s, q + o, p + o], mat, o * .2 + r * s)

    def tube(self, path, r, n, mat, caps=True, radii=None, sm=True):
        """Round tube along a polyline."""
        path = [V(p) for p in path]; rings = []; ref = V((0, 1, 0))
        for k, p in enumerate(path):
            t = (path[min(k + 1, len(path) - 1)] - path[max(k - 1, 0)]).normalized()
            if abs(t.dot(ref)) > .95: ref = V((1, 0, 0)) if abs(t.x) < .9 else V((0, 0, 1))
            a = t.cross(ref).normalized(); b = t.cross(a); rr = radii[k] if radii else r
            rings.append(self.add([p + (a * math.cos(w) + b * math.sin(w)) * rr for w in [6.283185 * j / n for j in range(n)]]))
        for a, b in zip(rings, rings[1:]):
            for j in range(n):
                l = (j + 1) % n; self.idx((a + j, a + l, b + l, b + j), mat, sm)
        if caps:
            self.idx([rings[0] + j for j in range(n)][::-1], mat); self.idx([rings[-1] + j for j in range(n)], mat)

    def grid(self, fn, nu, nv, mat, sm=True, flip=False, thick=0, matfn=None, back=None, rim=True):
        """Surface fn(u,v)->point for u,v in 0..1. Normal = dP/du x dP/dv (or flipped). thick>0 adds a back face."""
        P = [[V(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
        a = self.add([p for r in P for p in r]); w = nv + 1
        def quad(o, i, j, fl, mt):
            q = (o + i * w + j, o + (i + 1) * w + j, o + (i + 1) * w + j + 1, o + i * w + j + 1)
            self.idx(q[::-1] if fl else q, mt, sm)
        for i in range(nu):
            for j in range(nv): quad(a, i, j, flip, matfn(i, j) if matfn else mat)
        if thick:
            Q = []
            for i in range(nu + 1):
                for j in range(nv + 1):
                    du = P[min(i + 1, nu)][j] - P[max(i - 1, 0)][j]; dv = P[i][min(j + 1, nv)] - P[i][max(j - 1, 0)]
                    n = du.cross(dv)
                    n = n.normalized() if n.length > 1e-9 else V((0, 1, 0))
                    Q.append(P[i][j] + n * (thick if flip else -thick))
            b = self.add(Q)
            for i in range(nu):
                for j in range(nv): quad(b, i, j, not flip, back or (matfn(i, j) if matfn else mat))
            if rim:
                ring = [(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)]
                for k, (i, j) in enumerate(ring):
                    i2, j2 = ring[(k + 1) % len(ring)]; s, t = i * w + j, i2 * w + j2
                    q = (a + s, b + s, b + t, a + t); self.idx(q[::-1] if flip else q, mat)

    def slab(self, xs, zs, y0, y1, top, bot, side='concrete', holes=(), step=6., faces='tbs'):
        """Horizontal slab over rectangles, with rectangular holes, subdivided for vertex AO."""
        hx = [h for q in holes for h in q[:2]]; hz = [h for q in holes for h in q[2:]]
        def cuts(a, b, extra):
            c = sorted({a, b, *[e for e in extra if a < e < b]}); out = [c[0]]
            for p, q in zip(c, c[1:]): out += frange(p, q, step)[1:]
            return out
        X, Z = cuts(*xs, hx), cuts(*zs, hz)
        def solid(i, j):
            if not (0 <= i < len(X) - 1 and 0 <= j < len(Z) - 1): return False
            cx, cz = (X[i] + X[i + 1]) / 2, (Z[j] + Z[j + 1]) / 2
            return not any(h[0] < cx < h[1] and h[2] < cz < h[3] for h in holes)
        nx = len(X); T = self.add([(x, y1, z) for z in Z for x in X]); B = self.add([(x, y0, z) for z in Z for x in X])
        for j in range(len(Z) - 1):
            for i in range(nx - 1):
                if not solid(i, j): continue
                a, b, c, d = j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i
                if 't' in faces: self.idx((T + a, T + d, T + c, T + b), top)
                if 'b' in faces: self.idx((B + a, B + b, B + c, B + d), bot)
                if 's' in faces:
                    for (di, dj), (p, q) in (((-1, 0), (d, a)), ((1, 0), (b, c)), ((0, -1), (a, b)), ((0, 1), (c, d))):
                        if not solid(i + di, j + dj): self.idx((T + p, T + q, B + q, B + p), side)

    def merge(self, o, mat4=None):
        i = len(self.v)
        self.v += [tuple(mat4 @ V(p)) for p in o.v] if mat4 else o.v
        self.f += [tuple(a + i for a in f) for f in o.f]; self.m += o.m; self.s += o.s
        return self

    def tris(self): return sum(len(f) - 2 for f in self.f)

    def mesh(self, name, angle=35):
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x, -z, y) for x, y, z in self.v], [], self.f)
        used = list(dict.fromkeys(self.m))
        for n in used: me.materials.append(material(n))
        me.polygons.foreach_set('material_index', [used.index(n) for n in self.m])
        me.polygons.foreach_set('use_smooth', self.s)
        import bmesh
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bm.to_mesh(me); bm.free()
        if any(self.s): me.set_sharp_from_angle(angle=math.radians(angle))
        me.update(); return me


def newell(p):
    n = V((0, 0, 0)); p = [V(a) for a in p]
    for a, b in zip(p, p[1:] + p[:1]): n += V(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    return n


def clip(poly, side):
    """Sutherland-Hodgman against one implicit function side(p)>=0 (2D points)."""
    out = []
    for a, b in zip(poly, poly[1:] + poly[:1]):
        da, db = side(a), side(b)
        if da >= 0: out.append(a)
        if (da >= 0) != (db >= 0):
            t = da / (da - db); out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def clip_seg(a, b, side):
    da, db = side(a), side(b)
    if da < 0 and db < 0: return None
    if da >= 0 and db >= 0: return a, b
    t = da / (da - db); m = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    return (a, m) if da >= 0 else (m, b)


def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    col, r, met, al, em = MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = r
    b.inputs['Metallic'].default_value = met; b.inputs['Alpha'].default_value = al
    if em: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = em
    if al < 1 and hasattr(m, 'surface_render_method'): m.surface_render_method = 'BLENDED'
    m.use_backface_culling = name not in ('glass', 'glass_dark', 'accent')
    return m


# ---------------------------------------------------------------- scene assembly
class Station:
    """Collects parts, placements and empties, then bakes, checks and exports one station."""
    def __init__(self, sid):
        for d in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
            for x in list(d): d.remove(x)
        self.id = sid; self.col = bpy.context.scene.collection; self.reps = {}
        self.lod0, self.lod1 = self._node('lod0'), self._node('lod1')
        self.report = {}

    def _node(self, name, parent=None, mat=None):
        o = bpy.data.objects.new(name, None); self.col.objects.link(o)
        if parent: o.parent = parent
        if mat: o.matrix_local = CI @ mat @ C
        o.empty_display_size = 1; return o

    def place(self, name, mb, at=((0, 0, 0, 0),), rep=0, lod=None, group=None, angle=35):
        """Place a part at (x, y, z, turn about +Y in degrees). `rep` = placement whose surroundings give the AO."""
        me = mb.mesh(name, angle) if isinstance(mb, MB) else mb
        parent = lod or self.lod0
        if group:
            g = bpy.data.objects.get(group) or self._node(group, parent); parent = g
        for i, (x, y, z, a) in enumerate(at):
            o = bpy.data.objects.new(name if len(at) == 1 else f'{name}_{i:02d}', me); self.col.objects.link(o)
            o.parent = parent
            o.matrix_local = CI @ (Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(a), 4, 'Y')) @ C
            if i == rep: self.reps[me.name] = o
        self.report[name] = (mb.tris() if isinstance(mb, MB) else 0, len(at))
        return me

    def empty(self, name, pos, facing=None, **extra):
        """Empty at pos. facing = direction its local +Z looks along (glTF frame), local +Y is up."""
        m = Matrix.Translation(pos)
        if facing is not None:
            f = V(facing).normalized(); r = V((0, 1, 0)).cross(f).normalized(); u = f.cross(r)
            m = m @ Matrix((r, u, f)).transposed().to_4x4()
        o = self._node(name, None, m)
        for k, v in extra.items(): o[k] = v
        return o

    def camera(self, name, pos, target, fov=50):
        """A glTF/three camera looks along local -Z, so the empty's +Z points away from the target."""
        return self.empty(name, pos, V(pos) - V(target), fov=fov, target=list(map(float, target)))

    # ---- AO
    def bake(self, rays=48, dist=9., ground=GROUND):
        bpy.context.view_layer.update()
        for lod, r in ((self.lod0, rays), (self.lod1, rays)):
            objs = [o for o in lod.children_recursive if o.type == 'MESH']
            if not objs: continue
            vs, ts, n = [], [], 0
            for o in objs:
                me = o.data; me.calc_loop_triangles()
                co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
                M = np.array(o.matrix_world); co = co @ M[:3, :3].T + M[:3, 3]
                t = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('vertices', t)
                mi = np.empty(len(me.loop_triangles), 'i4'); me.loop_triangles.foreach_get('material_index', mi)
                ok = np.array([m.name not in NO_OCCLUDE for m in me.materials])[mi]
                vs.append(co); ts.append(t.reshape(-1, 3)[ok] + n); n += len(co)
            if ground is not None:
                g = 700; vs.append(np.array([(-g, -g, ground - .02), (g, -g, ground - .02), (g, g, ground - .02), (-g, g, ground - .02)])); ts.append(np.array([(0, 1, 2), (0, 2, 3)]) + n)
            tree = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(ts).tolist(), all_triangles=True)
            ga = math.pi * (3 - 5 ** .5); dirs = []
            for k in range(r):
                u = (k + .5) / r; s = math.sqrt(u); dirs.append((s * math.cos(ga * k), s * math.sin(ga * k), math.sqrt(1 - u)))
            for me in {o.data for o in objs}:
                o = self.reps[me.name]; M = o.matrix_world; R = M.to_3x3()
                nl = len(me.loops); val = np.ones(nl, 'f4'); cache = {}
                cn = me.corner_normals; verts = me.vertices
                for p in me.polygons:
                    c = p.center
                    for li in p.loop_indices:
                        co = verts[me.loops[li].vertex_index].co; nn = V(cn[li].vector)
                        d = c - co; L = d.length
                        q = co + d * (min(.35, .12 * L) / max(L, 1e-6))
                        key = (round(q.x, 2), round(q.y, 2), round(q.z, 2), round(nn.x, 1), round(nn.y, 1), round(nn.z, 1))
                        a = cache.get(key)
                        if a is None:
                            N = (R @ nn).normalized(); T = N.orthogonal().normalized(); Bt = N.cross(T); org = M @ q + N * .04; occ = 0.
                            for x, y, z in dirs:
                                h = tree.ray_cast(org, T * x + Bt * y + N * z, dist)[3]
                                if h is not None: occ += 1 - h / dist
                            a = cache[key] = max(.12, 1 - .92 * occ / r)
                        val[li] = a
                at = me.color_attributes.new('ao', 'BYTE_COLOR', 'CORNER')
                buf = np.ones((nl, 4), 'f4'); buf[:, 0] = buf[:, 1] = buf[:, 2] = val
                at.data.foreach_set('color', buf.ravel()); me.color_attributes.active_color = at
                me.color_attributes.render_color_index = me.color_attributes.active_color_index

    def tris(self, lod):
        n = 0
        for o in lod.children_recursive:
            if o.type == 'MESH': o.data.calc_loop_triangles(); n += len(o.data.loop_triangles)
        return n

    def export(self, out=None):
        out = out or os.path.join(ROOT, 'public', 'models', f'station_{self.id}.glb')
        t0, t1 = self.tris(self.lod0), self.tris(self.lod1)
        bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=False, export_extras=True,
                                  export_vertex_color='ACTIVE', export_texcoords=False, export_animations=False,
                                  export_cameras=False, export_lights=False, export_skins=False, export_morph=False)
        for k, (t, n) in sorted(self.report.items(), key=lambda x: -x[1][0] * x[1][1]): print(f'   {k:22s} {t:6d} x{n:<3d} = {t * n}')
        print(f'STATION {self.id}: lod0 {t0} tris, lod1 {t1} tris, {os.path.getsize(out) / 1e6:.2f} MB -> {out}')
        assert t0 <= 90000 and t1 <= 4000 and os.path.getsize(out) < 5e6, 'over budget'


# ---------------------------------------------------------------- shared parts
def stairs(mb, x0, x1, y0, y1, z0, z1, n, mat='floor'):
    """Flight rising from (y0,z0) to (y1,z1)."""
    dy, dz = (y1 - y0) / n, (z1 - z0) / n; s = 1 if dz > 0 else -1
    for i in range(n):
        y, z = y0 + dy * i, z0 + dz * i
        mb.face_to([(x0, y, z), (x1, y, z), (x1, y + dy, z), (x0, y + dy, z)], mat, (0, 0, -s))
        mb.face_to([(x0, y + dy, z), (x1, y + dy, z), (x1, y + dy, z + dz), (x0, y + dy, z + dz)], mat, (0, 1, 0))
    for x, d in ((x0, -.07), (x1, .07)):
        mb.extrude([(x, y0, z0), (x, y0 + .35, z0), (x, y1 + .35, z1), (x, y1 - .5, z1), (x, y0, z0 + (z1 - z0) * .06)], (d, 0, 0), 'roof_white')
    mb.face_to([(x0, y0, z0 + (z1 - z0) * .06), (x1, y0, z0 + (z1 - z0) * .06), (x1, y1 - .5, z1), (x0, y1 - .5, z1)], 'concrete', (0, -1, 0))


def escalator(mb, x0, x1, y0, y1, z0, z1):
    s = 1 if z1 > z0 else -1; A, B = V((0, y0, z0)), V((0, y1, z1))
    path = [(y0, z0 - 1.4 * s), (y0, z0), (y1, z1), (y1, z1 + 1.4 * s)]
    prof = [(p[0] - 1.0 if i in (1, 2) else p[0] - .5, p[1]) for i, p in enumerate(path)][::-1] + [(a + .12, b) for a, b in path]
    mb.extrude([(x0, a, b) for a, b in prof], (x1 - x0, 0, 0), 'steel')
    stepn = 14; dy, dz = (y1 - y0) / stepn, (z1 - z0) / stepn
    for i in range(stepn):
        y, z = y0 + .14 + dy * i, z0 + dz * i
        mb.face_to([(x0 + .2, y + dy, z), (x1 - .2, y + dy, z), (x1 - .2, y + dy, z + dz), (x0 + .2, y + dy, z + dz)], 'train_grey', (0, 1, 0))
        mb.face_to([(x0 + .2, y, z), (x1 - .2, y, z), (x1 - .2, y + dy, z), (x0 + .2, y + dy, z)], 'rubber', (0, 0, -s))
    for x in (x0 + .1, x1 - .1):
        for a, b in zip(path, path[1:]):
            for d in (1,): mb.face_to([(x, a[0] + .12, a[1]), (x, b[0] + .12, b[1]), (x, b[0] + 1., b[1]), (x, a[0] + 1., a[1])], 'glass', (d, 0, 0))
            mb.beam((x, a[0] + 1.02, a[1]), (x, b[0] + 1.02, b[1]), .09, .07, 'rubber')


def balustrade(mb, pts, y, h=1.1, post=2.6):
    """Glass balustrade along a plan polyline [(x,z)...]."""
    for a, b in zip(pts, pts[1:]):
        p, q = V((a[0], y, a[1])), V((b[0], y, b[1])); n = (q - p).cross(V((0, 1, 0)))
        for d in (1,): mb.face_to([p + V((0, .08, 0)), q + V((0, .08, 0)), q + V((0, h, 0)), p + V((0, h, 0))], 'glass', n * d)
        mb.beam(p + V((0, h, 0)), q + V((0, h, 0)), .07, .05, 'steel')
        for t in frange(0, (q - p).length, post): r = p.lerp(q, t / (q - p).length); mb.beam(r, r + V((0, h, 0)), .05, .05, 'steel')


def lift(mb, x, z, y0, y1, w=2.3):
    a = w / 2
    mb.box(x - a, x + a, y0, PLAT - .4, z - a, z + a, 'roof_white', 'bt')
    for sx in (-1, 1):
        for sz in (-1, 1): mb.box(*sorted((x + sx * a, x + sx * (a - .14))), PLAT - .4, y1, *sorted((z + sz * a, z + sz * (a - .14))), 'steel', 'bt')
    mb.box(x - a + .05, x + a - .05, PLAT, y1 - .1, z - a + .05, z + a - .05, 'glass', 'bt')
    mb.box(x - a - .12, x + a + .12, y1 - .12, y1 + .18, z - a - .12, z + a + .12, 'roof_white')
    mb.face([(x - .6, PLAT, z - a - .02), (x - .6, PLAT + 2.2, z - a - .02), (x + .6, PLAT + 2.2, z - a - .02), (x + .6, PLAT, z - a - .02)], 'steel')
    mb.box(x - .7, x + .7, PLAT + 2.35, PLAT + 2.6, z - a - .1, z - a, 'light_cool', 's')


def track(length=MOD):
    mb = MB(); h = length / 2
    for x in (-7.25, -2.25, 2.25, 7.25):
        mb.extrude([(x - 1.3, DECK, -h), (x + 1.3, DECK, -h), (x + 1.2, -.24, -h), (x - 1.2, -.24, -h)], (0, 0, length), 'concrete', False, False)
        for s in (-.7525, .7525):
            c = x + s
            mb.box(c - .075, c + .075, -.24, -.15, -h, h, 'rubber', 'btns')
            mb.box(c - .036, c + .036, -.16, 0, -h, h, 'steel', 'bns')
        for z in frange(-h + 2.6, h - 2.6, 5.2): mb.box(x - .3, x + .3, -.24, -.225, z - 2.2, z + 2.2, 'concrete_dark', 'bnswe')
    return mb


def structure(kind, ceiling=None):
    """One 41.5 m module: ground floor, concourse, rail deck, platforms. kind A=platform cores, B=ground cores, C=plain."""
    mb = MB(); h = MOD / 2; z = (-h, h)
    hp = [CORE_P, (-CORE_P[1], -CORE_P[0], *CORE_P[2:])] if kind == 'A' else []
    hg = [CORE_G, (-CORE_G[1], -CORE_G[0], *CORE_G[2:])] if kind == 'B' else []
    mb.slab((-21.4, 21.4), z, GROUND - .3, GF, 'floor', 'concrete', faces='t', step=8.6)
    mb.slab((-21.4, 21.4), z, CONC - .6, CONC, 'floor', 'concrete', holes=hg, step=8.6)
    mb.slab((-21.4, 21.4), z, DECK - .85, DECK, 'concrete_dark', 'concrete', holes=hp, step=8.3, faces='ts')
    for fz in FRAMES:
        cutp = kind == 'A' and CORE_P[2] < fz < CORE_P[3]; cutg = kind == 'B' and CORE_G[2] < fz < CORE_G[3]
        for s in (-1, 1):
            for x in (6.4, 17.6): mb.column(s * x, fz, GF, DECK - .85, 1.25, 1.25, .16)
            for y0, y1, cut, core in ((CONC - 1.35, CONC - .6, cutg, CORE_G),):      # rail-deck beams sit above the ceiling
                spans = [(0, core[0] - .1), (core[1] + .1, 21.3)] if cut else [(0, 21.3)]
                for a, b in spans: mb.box(*sorted((s * a, s * b)), y0, y1, fz - .5, fz + .5, 'concrete', 't')
    # platforms
    for s in (-1, 1):
        X = lambda a, b: tuple(sorted((s * a, s * b)))
        mb.slab(X(PE + .6, PB), z, PLAT - .3, PLAT, 'floor', 'concrete', holes=[q for q in hp if q[0] * s > 0], step=5.2, faces='ts')
        mb.box(*X(PE, PE + .6), PLAT - .3, PLAT, *z, 'platform_edge', 'ns')
        mb.box(*X(PE + .55, PE + .75), DECK, PLAT - .3, *z, 'concrete_dark', 'btns')
        mb.box(*X(10.35, 10.7), PLAT, PLAT + .012, *z, 'steel_painted_yellow', 'bns')
        # platform back wall: solid dado, glass above, rail
        mb.box(*X(PB, PB + .16), DECK, PLAT + 1.05, *z, 'roof_white', 'bns')
        for d in (.03,): mb.face_to([(s * (PB + .05 + d), PLAT + 1.05, -h), (s * (PB + .05 + d), PLAT + 1.05, h), (s * (PB + .05 + d), PLAT + 2.7, h), (s * (PB + .05 + d), PLAT + 2.7, -h)], 'glass', (s * (1 if d else -1), 0, 0))
        mb.box(*X(PB, PB + .16), PLAT + 2.7, PLAT + 2.84, *z, 'steel', 'ns')
        for pz in frange(-h + FR / 4, h - FR / 4, FR / 2): mb.box(*X(PB - .02, PB + .12), PLAT + 1.05, PLAT + 2.7, pz - .05, pz + .05, 'steel', 'tbe' if s > 0 else 'tbw')
        for pz in (-10.4, 10.4):
            mb.box(*X(PB - .1, PB), PLAT + .75, PLAT + 2.45, pz - 1.35, pz + 1.35, 'steel', 'e' if s > 0 else 'w'); mb.face_to([(s * (PB - .11), PLAT + .85, pz - 1.25), (s * (PB - .11), PLAT + .85, pz + 1.25), (s * (PB - .11), PLAT + 2.35, pz + 1.25), (s * (PB - .11), PLAT + 2.35, pz - 1.25)], 'light_warm' if kind == 'B' else 'sign_blue', (-s, 0, 0))
        if kind == 'A':
            x0, x1 = 12.15, 14.0
            sx = lambda a, b: tuple(sorted((s * a, s * b)))
            stairs(mb, *sx(x0, x1), CONC, PLAT, -8, 8, 36)
            escalator(mb, *sx(14.15, 15.15), CONC, PLAT, -8, 7.4); escalator(mb, *sx(15.2, 16.2), CONC, PLAT, -8, 7.4)
            a, b, c, d = CORE_P; balustrade(mb, [(s * a, d), (s * a, c), (s * b, c), (s * b, d)], PLAT)
            lift(mb, s * 14.6, 13.4, GF, PLAT + 2.9)
            mb.box(*sx(12, 16.3), CONC, CONC + 2.7, 15.6, 15.9, 'glass_dark', 'b')
        if kind == 'B':
            sx = lambda a, b: tuple(sorted((s * a, s * b)))
            stairs(mb, *sx(9.1, 10.9), GF, CONC, -6.8, 6.8, 30)
            escalator(mb, *sx(11.05, 12.1), GF, CONC, -6.8, 6.3); escalator(mb, *sx(12.15, 13.2), GF, CONC, -6.8, 6.3)
            a, b, c, d = CORE_G; balustrade(mb, [(s * a, d), (s * a, c), (s * b, c), (s * b, d)], CONC)
            for gz in frange(-15.5, -9.5, .95): mb.box(*sx(7.6, 9.4), CONC, CONC + 1., gz - .12, gz + .12, 'train_grey', 'b')
        if kind == 'C':
            for zz in (-13, 0, 13):
                mb.box(*X(13.6, 16.4), CONC, CONC + 3.1, zz - 4.2, zz + 4.2, 'roof_white', 'b')
                mb.box(*X(13.45, 13.6), CONC + .5, CONC + 2.3, zz - 3.8, zz + 3.8, 'light_warm', '')
                mb.box(*X(13.45, 13.6), CONC + 2.4, CONC + 3., zz - 3.8, zz + 3.8, 'sign_blue', '')
    (ceiling or flat_ceiling)(mb, hp, h)
    # ground floor and concourse light strips
    for s in (-1, 1):
        for x in (3.2, 12, 19.6): mb.box(s * x - .09, s * x + .09, CONC - 1.46, CONC - 1.36, -h + .5, h - .5, 'light_warm', 'tns')
        if kind != 'A':
            for x in (10.6, 14.8): pass
    return mb


def flat_ceiling(mb, holes, h, y=-2.75):
    mb.slab((-20.8, 20.8), (-h, h), y, y + .1, 'roof_white', 'roof_white', 'roof_white', holes=holes, step=8, faces='bs')
    for s in (-1, 1):
        for x in (3, 9.4, 19.4): mb.box(s * x - .14, s * x + .14, y - .05, y + .02, -h + .4, h - .4, 'light_warm', 'tns')


def diamond_ceiling(mb, holes, h, y=-2.7, n=10, m=10, alt=('wood', 'concrete')):
    """Faceted pyramids as in Surat's concourse, with light strips along the diagonals."""
    X = [lerp(-20.8, 20.8, i / n) for i in range(n + 1)]; Z = [lerp(-h, h, i / m) for i in range(m + 1)]
    for i in range(n):
        for j in range(m):
            a, b, c, d = X[i], X[i + 1], Z[j], Z[j + 1]
            if any(a < q[1] and b > q[0] and c < q[3] and d > q[2] for q in holes): continue
            ap = (lerp(a, b, .5), y + .75, lerp(c, d, .5)); cr = [(a, y, c), (b, y, c), (b, y, d), (a, y, d)]
            for k in range(4): mb.face([cr[k], cr[(k + 1) % 4], ap], alt[0] if (i + j) % 3 == 0 else alt[1])
        if i in (1, 4, 6, 9):
            for j in range(0, m, 2): mb.face_to([(X[i] - .06, y - .02, Z[j]), (X[i] + .06, y - .02, Z[j]), (X[i] + .06, y - .02, Z[j + 1]), (X[i] - .06, y - .02, Z[j + 1])], 'light_warm', (0, -1, 0))


def gates():
    """50 m of half-height platform screen: two 25 m cars, door openings 2 m wide."""
    mb = MB(); x0, x1 = PE + .28, PE + .46; e = []
    for c in (-12.5, 12.5): e += [c - 9.6, c + 9.6]
    cur = -25.
    for d in e + [26.]:
        a, b = cur, d - 1. if d < 25 else 25.
        mb.box(x0, x1, PLAT, PLAT + .5, a, b, 'roof_white', 'b'); mb.box(x0 + .06, x1 - .06, PLAT + .5, PLAT + 1.2, a + .05, b - .05, 'glass', 'bt')
        mb.box(x0, x1, PLAT + 1.2, PLAT + 1.3, a, b, 'steel', '')
        if d < 25:
            for p in (d - 1.35, d + 1.0): mb.box(x0 - .06, x1 + .08, PLAT, PLAT + 1.38, p, p + .35, 'roof_white', 'b'); mb.box(x1 + .08, x1 + .1, PLAT + 1.1, PLAT + 1.25, p + .06, p + .29, 'light_cool', 'wtbns')
        cur = d + 1.
    return mb


def seats():
    mb = MB()
    mb.box(-.06, .06, .34, .42, -1.7, 1.7, 'steel', '')
    for z in (-1.2, 1.2): mb.box(-.3, .3, 0, .05, z - .05, z + .05, 'steel', 'b'); mb.box(-.05, .05, .05, .34, z - .05, z + .05, 'steel', 'tb')
    for i in range(6):
        z = -1.45 + i * .58
        for s in (-1, 1):
            a, b, c, d = (s * .56, .47), (s * .13, .43), (s * .05, .88), (s * .13, .36); z0, z1 = z - .24, z + .24
            mb.face_to([(*a, z0), (*a, z1), (*b, z1), (*b, z0)], 'steel_painted_blue', (0, 1, 0)); mb.face_to([(*b, z0), (*b, z1), (*c, z1), (*c, z0)], 'steel_painted_blue', (s, .2, 0))
            mb.face_to([(*a, z0), (*a, z1), (*d, z1), (*d, z0)], 'steel_painted_blue', (s * .2, -1, 0))
            for zz, k in ((z0, -1), (z1, 1)): mb.face_to([(*a, zz), (*b, zz), (*d, zz)], 'steel_painted_blue', (0, 0, k))
    return mb


def name_board(w=3.6, h=1.15, y=2.0):
    """Indian Railways style name board: yellow faces, black frame, two posts. Faces look along +Z and -Z."""
    mb = MB()
    for s in (-1, 1):
        mb.box(s * w / 2 - .05, s * w / 2 + .05, 0, y + h + .1, -.05, .05, 'steel', 'b')
    mb.box(-w / 2 + .05, w / 2 - .05, y, y + h, -.04, .04, 'rubber', '')
    for s in (-1, 1): mb.face_to([(-w / 2 + .12, y + .06, s * .055), (w / 2 - .12, y + .06, s * .055), (w / 2 - .12, y + h - .06, s * .055), (-w / 2 + .12, y + h - .06, s * .055)], 'sign_yellow', (0, 0, s))
    return mb


def hang_sign():
    """Suspended platform-number / wayfinding box."""
    mb = MB()
    mb.cbox(-1.5, 1.5, 0, .5, -.11, .11, .03, 'sign_blue')
    for x in (-1.1, 1.1): mb.beam((x, .5, 0), (x, 2.6, 0), .04, .04, 'steel')
    for s in (-1, 1): mb.face_to([(.55, .08, s * .115), (1.4, .08, s * .115), (1.4, .42, s * .115), (.55, .42, s * .115)], 'light_cool', (0, 0, s))
    return mb


PHI = (1 + 5 ** .5) / 2
ICO_V = [V(p).normalized() for p in ((-1, PHI, 0), (1, PHI, 0), (-1, -PHI, 0), (1, -PHI, 0), (0, -1, PHI), (0, 1, PHI), (0, -1, -PHI), (0, 1, -PHI), (PHI, 0, -1), (PHI, 0, 1), (-PHI, 0, -1), (-PHI, 0, 1))]
ICO_F = ((0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1))
def clump(mb, c, r, rng, mat='foliage', squash=.72):
    """Irregular leaf mass: jittered icosahedron, 20 tris."""
    R = Matrix.Rotation(rng.uniform(0, 6), 3, 'Y') @ Matrix.Rotation(rng.uniform(0, 6), 3, 'X'); P = [R @ v for v in ICO_V]
    i = mb.add([(c[0] + v.x * r * k, c[1] + v.y * r * k * squash, c[2] + v.z * r * k) for v, k in zip(P, rng.uniform(.82, 1.2, 12))])
    for f in ICO_F: mb.idx([i + a for a in f], mat, True)


def tree(mb, x, z, y=GF, h=7., seed=0, crown=7):
    """Broad-crowned shade tree (neem / rain tree habit) built from overlapping leaf masses on a dome."""
    rng = np.random.default_rng(seed); k = rng.uniform(.82, 1.18) * h / 7
    mb.tube([(x, y - .1, z), (x + .12 * k, y + 1.9 * k, z), (x, y + 3.4 * k, z + .1)], .16, 5, 'wood', False, [.22 * k, .15 * k, .12 * k])
    for a in (0.6, 2.7, 4.8): mb.beam((x + .08 * k, y + 1.8 * k, z), (x + 1.6 * k * math.cos(a), y + 3.9 * k, z + 1.6 * k * math.sin(a)), .12 * k, .12 * k, 'wood', sides=3)
    for i in range(crown):
        t = i / (crown - 1); a = i * 2.39996 + seed; r = 2.15 * k * math.sqrt(t); hh = 5.25 - 1.0 * t + rng.uniform(-.2, .25)
        clump(mb, (x + r * math.cos(a), y + hh * k, z + r * math.sin(a)), rng.uniform(1.45, 1.85) * k, rng)


def palm(mb, x, z, y=GF, h=8., seed=0):
    rng = np.random.default_rng(seed); h *= rng.uniform(.85, 1.15)
    mb.tube([(x, y - .1, z), (x + .12, y + h * .5, z), (x, y + h, z)], .2, 6, 'wood', False, [.26, .17, .15])
    for i in range(9):
        a = 6.283 * i / 9 + rng.uniform(0, .4); c, s = math.cos(a), math.sin(a); P = [(0, .1), (1.3, .75), (2.5, .35), (3.2, -.75)]; W = [.12, .5, .42, .03]
        L = [(x + r * c - w * s, y + h + d - .25 * (w > .2), z + r * s + w * c) for (r, d), w in zip(P, W)]; M = [(x + r * c, y + h + d, z + r * s) for r, d in P]
        R = [(x + r * c + w * s, y + h + d - .25 * (w > .2), z + r * s - w * c) for (r, d), w in zip(P, W)]
        for k in range(3):
            for q in ((L[k], L[k + 1], M[k + 1], M[k]), (M[k], M[k + 1], R[k + 1], R[k])):
                mb.face_to(list(q), 'foliage', (0, 1, 0)); mb.face_to(list(q), 'foliage', (0, -1, 0))


def car(mb, x, z, turn=0, mat='train_grey', y=GF, kind='car'):
    o = MB()
    if kind == 'car':
        o.extrude([(-.86, .3, -2.1), (-.86, .78, -2.15), (-.86, .9, -1.1), (-.86, .95, 1.2), (-.86, .86, 2.1), (-.86, .3, 2.1)], (1.72, 0, 0), mat)
        b = [(-.8, .9, -1.2), (.8, .9, -1.2), (.8, .93, 1.7), (-.8, .93, 1.7)]; t = [(-.64, 1.42, -.45), (.64, 1.42, -.45), (.64, 1.42, .95), (-.64, 1.42, .95)]
        for k in range(4): o.face_to([b[k], b[(k + 1) % 4], t[(k + 1) % 4], t[k]], 'glass_dark', V(b[k]) + V(b[(k + 1) % 4]) - V((0, 1.8, 0)))
        o.face_to(t, mat, (0, 1, 0)); wh = (-1.3, 1.3); hw = .74; wr = .32
    elif kind == 'auto':       # three-wheeler
        o.extrude([(-.62, .35, -1.2), (-.62, .95, -1.25), (-.62, 1.0, 1.2), (-.62, .35, 1.2)], (1.24, 0, 0), 'steel_painted_yellow')
        o.extrude([(-.62, 1., 1.15), (-.62, 1.62, .95), (-.62, 1.66, -.55), (-.62, 1.0, -1.05)], (1.24, 0, 0), 'rubber'); wh = (-.95, .8); hw = .5; wr = .22
    else:                      # bus
        o.cbox(-1.25, 1.25, .4, 3.05, -5.6, 5.6, .12, mat); o.box(-1.28, 1.28, 1.45, 2.4, -5.3, 5.3, 'glass_dark', 'tb'); o.box(-1.1, 1.1, 1.3, 2.6, -5.63, 5.63, 'glass_dark', 'tbwe'); wh = (-3.6, 3.4); hw = 1.05; wr = .48
    for wz in wh:
        for s in (-1, 1):
            o.extrude([(s * hw - .12, wr + wr * math.cos(a), wz + wr * math.sin(a)) for a in [6.283 * k / 6 for k in range(6)]], (.24, 0, 0), 'rubber', s < 0, s > 0)
    mb.merge(o, Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Y'))


def lamp(mb, x, z, y=GF, h=8.5, arms=(1, -1)):
    mb.tube([(x, y, z), (x, y + h, z)], .09, 6, 'steel', False, [.12, .06])
    for a in arms:
        mb.beam((x, y + h - .05, z), (x + a * 1.7, y + h + .25, z), .07, .07, 'steel')
        mb.box(min(x + a * 1.1, x + a * 2.1), max(x + a * 1.1, x + a * 2.1), y + h + .2, y + h + .28, z - .16, z + .16, 'steel', ''); mb.box(min(x + a * 1.2, x + a * 2.), max(x + a * 1.2, x + a * 2.), y + h + .17, y + h + .2, z - .12, z + .12, 'light_warm', 't')


def forecourt(spec):
    """Plaza, drop-off road, planting and parking for one side (+X). spec: depth of plaza, trees, palms, seed."""
    mb = MB(); L = 225.; px = spec.get('plaza', 41.); rng = np.random.default_rng(spec.get('seed', 1)); r0, r1 = px, px + 11; g1 = r1 + 9; p1 = g1 + 19
    y = GF
    mb.slab((21.4, px), (-L, L), GROUND - .3, y, 'floor', 'concrete', step=9, faces='ts')
    mb.slab((px, r1), (-L, L), GROUND - .3, y - .12, 'concrete_dark', 'concrete', step=22, faces='ts')
    ent = spec.get('entrance', 0.)
    # paving bands give the plaza scale
    for z in frange(-L + 9, L - 9, 9): mb.box(21.6, px - .5, y, y + .006, z - .45, z + .45, 'concrete_dark' if round(z) % 2 else 'concrete', 'bwens')
    for x in frange(26, px - 4, 6): mb.box(x - .3, x + .3, y, y + .009, -L + 9, L - 9, 'concrete', 'bwens')
    mb.box(px - .35, px, y - .12, y + .03, -L, L, 'platform_edge', 'b')
    # lane marks and crossing
    for z in frange(-L + 4, L - 8, 9): mb.box(px + 5.4, px + 5.55, y - .12, y - .112, z, z + 4, 'roof_white', 'bwens')
    for i in range(9): mb.box(px + .6 + i * 1.15, px + 1.2 + i * 1.15, y - .12, y - .108, ent - 3, ent + 3, 'roof_white', 'bwens')
    # green island and car park
    mb.slab((r1, g1), (-L, L), GROUND - .3, y + .05, 'foliage', 'concrete', 'platform_edge', step=24, holes=[(r1, g1, ent - 4, ent + 4)], faces='ts')
    mb.slab((r1, g1), (ent - 4, ent + 4), GROUND - .3, y - .02, 'floor', 'concrete', step=24, faces='t')
    mb.slab((g1, p1), (-L, L), GROUND - .3, y - .12, 'concrete_dark', 'concrete', step=24, faces='ts')
    for z in frange(-L + 6, L - 6, 2.7):
        if abs(z - ent) > 7: mb.box(g1 + .3, g1 + 5.2, y - .12, y - .112, z - .05, z + .05, 'roof_white', 'bwens'); mb.box(p1 - 5.2, p1 - .3, y - .12, y - .112, z - .05, z + .05, 'roof_white', 'bwens')
    cols = ('train_white', 'train_grey', 'steel_painted_red', 'steel_painted_blue', 'train_white', 'steel', 'rubber')
    slots = [z + 1.35 for z in frange(-L + 6, L - 6, 2.7)[:-1] if 9 < abs(z + 1.35 - ent) < 130]
    for z in rng.choice(slots, min(spec.get('cars', 18), len(slots)), replace=False): car(mb, g1 + 2.8 if rng.random() < .6 else p1 - 2.8, z, 90 if rng.random() < .5 else -90, cols[rng.integers(len(cols))], y - .12)
    for i in range(spec.get('autos', 5)): car(mb, px + 2., ent - 14 - i * 3.6, 0, kind='auto', y=y - .12)
    if spec.get('bus', True): car(mb, px + 2.2, ent + 26, 180, 'train_white', y - .12, 'bus'); car(mb, px + 8.2, ent - 62, 0, 'steel_painted_blue', y - .12, 'bus')
    n = spec.get('trees', 14)
    for i in range(n):
        z = lerp(-L + 8, L - 8, (i + .5) / n) + rng.uniform(-3, 3)
        if abs(z - ent) < 8: z += 14
        (palm if spec.get('palms') and i % 2 else tree)(mb, (r1 + g1) / 2 + rng.uniform(-2, 2), z, y, spec.get('tree_h', 7.), seed=i + 11)
    # hedges and planters on the plaza edge
    for i in range(spec.get('planters', 10)):
        z = lerp(-L + 20, L - 20, (i + .5) / spec.get('planters', 10))
        if abs(z - ent) < 16: continue
        mb.box(px - 6.2, px - 3.8, y, y + .5, z - 5, z + 5, 'concrete', 'b'); mb.cbox(px - 6., px - 4., y + .45, y + 1.15, z - 4.8, z + 4.8, .25, 'foliage', 'b')
    lamps = [z for z in frange(-L + 25, L - 25, 40)]
    for z in lamps: lamp(mb, r1 + 1.2, z, y)
    return mb, [(r1 + 1.2, y + 8.4, z) for z in lamps]


def ground_front(mb, x=19.4, y1=-9.4, entrance=0., ent_w=22., solid=lambda i: i % 5 == 3, L=LEN):
    """Glazed ground floor between frame columns on the +X side, seen under the facade; recessed entrance doors."""
    n = int(round(L / FR)); y0 = GF
    for i in range(n):
        a, b = -L / 2 + i * FR + .7, -L / 2 + (i + 1) * FR - .7; c = (a + b) / 2
        if abs(c - entrance) < ent_w / 2: continue
        if solid(i): mb.box(x - .15, x, y0, y1, a, b, 'roof_white', 'btw'); continue
        mb.face([(x - .1, y0 + .2, b), (x - .1, y0 + .2, a), (x - .1, y1, a), (x - .1, y1, b)], 'glass')
        mb.box(x - .15, x + .02, y0, y0 + .22, a, b, 'steel', 'bw'); mb.box(x - .15, x + .02, y0 + 2.7, y0 + 2.85, a, b, 'steel', 'w')
        for m in frange(a, b, 3.1): mb.box(x - .15, x + .03, y0, y1, m - .05, m + .05, 'steel', 'tbw')


# ---------------------------------------------------------------- roof helpers
def truss(mb, z, xs, ylo, yhi, mat='steel', w=.16, web=3.4, half=False):
    """Transverse roof truss at z following ylo(x), yhi(x)."""
    X = frange(xs[0], xs[1], web)
    for a, b in zip(X, X[1:]):
        mb.beam((a, ylo(a), z), (b, ylo(b), z), w, w * 1.4, mat)
        m = (a + b) / 2; mb.beam((a, yhi(a), z), (m, ylo(m), z), w * .6, w * .6, mat, sides=3); mb.beam((m, ylo(m), z), (b, yhi(b), z), w * .6, w * .6, mat, sides=3)


def roof_skin(mb, prof, h, top='roof_metal', under='roof_white', t=.22, rib=2.6, zdiv=4, fascia=True):
    """Extruded roof from a transverse profile [(x,y)...] ordered left to right, with standing-seam ribs."""
    Z = frange(-h, h, 2 * h / zdiv)
    for a, b in zip(prof, prof[1:]):
        for c, d in zip(Z, Z[1:]):
            mb.face([(a[0], a[1], c), (a[0], a[1], d), (b[0], b[1], d), (b[0], b[1], c)], top)
            mb.face([(a[0], a[1] - t, c), (b[0], b[1] - t, c), (b[0], b[1] - t, d), (a[0], a[1] - t, d)], under)
        if rib and abs(b[0] - a[0]) > .6:
            for z in frange(-h + rib / 2, h - rib / 2, rib):
                i = mb.add([(a[0], a[1], z - .05), (a[0], a[1] + .09, z - .02), (a[0], a[1] + .09, z + .02), (a[0], a[1], z + .05), (b[0], b[1], z - .05), (b[0], b[1] + .09, z - .02), (b[0], b[1] + .09, z + .02), (b[0], b[1], z + .05)])
                for k in range(3): mb.idx((i + k, i + k + 1, i + k + 5, i + k + 4), top)


def platform_lights(mb, h, y=5.4, xs=(11.2, 15.2), hang=None):
    for s in (-1, 1):
        for x in xs:
            mb.box(s * x - .13, s * x + .13, y, y + .14, -h, h, 'steel', 'bns'); mb.box(s * x - .1, s * x + .1, y - .03, y, -h, h, 'light_cool', 'tns')
            if hang:
                for z in FRAMES: mb.beam((s * x, y + .1, z), (s * x, hang(x), z), .05, .05, 'steel', sides=3)


def roof_columns(mb, ytop, x=17.75, r=.24, y0=DECK, mat='roof_white', branch=0.):
    """Round steel columns behind the platforms, optionally with a two-way branch at the head."""
    for s in (-1, 1):
        for z in FRAMES:
            yt = ytop(x); mb.tube([(s * x, y0, z), (s * x, yt - branch, z)], r, 8, mat, False)
            if branch:
                for d in (-1, 1): mb.beam((s * x, yt - branch - .1, z), (s * (x + d * branch * 1.3), ytop(x + d * branch * 1.3), z), .22, .22, mat, sides=6, sm=True)


def roof_end(prof, d=1.0, x0=None):
    """Rake fascia closing the roof at each end; prof = top profile left to right."""
    mb = MB()
    for a, b in zip(prof, prof[1:]):
        if abs(b[0] - a[0]) < .1: continue
        lo = [(a[0], a[1] - d, 0), (b[0], b[1] - d, 0), (b[0], b[1] + .12, 0), (a[0], a[1] + .12, 0)]; mb.extrude(lo, (0, 0, .35), 'roof_white')
    return mb


def end_wall():
    """Closes the building end at z = 0 looking along +Z (placed at both ends)."""
    mb = MB()
    mb.box(-21.4, 21.4, GROUND - .3, DECK - .85, -.3, 0, 'roof_white', 'tn')
    for x in frange(-19, 19, 4.75)[:-1]: mb.box(x + .5, x + 4.25, CONC + .6, -3.4, 0, .06, 'glass_dark', 'n')
    for y in (-11.6, CONC - .3): mb.box(-21.45, 21.45, y, y + .18, 0, .1, 'steel', 'n')
    for s in (-1, 1):
        X = lambda a, b: tuple(sorted((s * a, s * b)))
        mb.box(*X(PE, PB + .16), PLAT, PLAT + 1.2, -.1, 0, 'steel', 'b'); mb.box(*X(PE, PB + .16), DECK, PLAT, -.1, 0, 'concrete', 'btn')
        mb.box(*X(17, 21.4), DECK - .2, PLAT + 1.6, -.2, 0, 'roof_white', 'b')
    # deck stub carrying all four tracks out of the building
    return mb


def common(st, design):
    """Everything the elevated stations share."""
    h = MOD / 2; ZC = [(i - (NMOD - 1) / 2) * MOD for i in range(NMOD)]
    for k in 'ABC':
        at = [(0, 0, z, 0) for z, t in zip(ZC, LAYOUT) if t == k]
        st.place(f'structure_{k.lower()}', structure(k, design.ceiling), at, rep=len(at) // 2 if k != 'C' else 0, group='structure')
    st.place('track_bay', track(), [(0, 0, z, 0) for z in ZC], rep=4, group='track')
    r = MB(); design.roof(r, h); st.place('roof_bay', r, [(0, 0, z, 0) for z in ZC], rep=4, group='roof', angle=design.sharp)
    gz = [(-175 + 50 * i) for i in range(8)]
    st.place('platform_gates', gates(), [(0, 0, z, 0) for z in gz] + [(0, 0, z, 180) for z in gz], rep=4, group='platform')
    cores = [z for z, t in zip(ZC, LAYOUT) if t == 'A']; plain = [z for z, t in zip(ZC, LAYOUT) if t != 'A']
    at = [(s * 14.9, PLAT, z + d, 0) for s in (1, -1) for z in plain for d in ((-9.5, 9.5) if abs(z) < 150 else (0,))]
    st.place('seats', seats(), at, rep=8, group='platform')
    bz = [ZC[0] + 4, ZC[2], ZC[4] + 8, ZC[5] - 8, ZC[7], ZC[9] - 4]; at = [(s * 13.6, PLAT, z, 0) for s in (1, -1) for z in bz]
    st.place('name_board', name_board(), at, rep=2, group='platform')
    for i, (x, y, z, _) in enumerate(at):
        for s, t in ((1, 'a'), (-1, 'b')): st.empty(f'sign_board_{i:02d}{t}', (x, y + 2.575, z + s * .07), (0, 0, s), w=3.36, h=1.03, kind='name')
    hz = [z + d for z in cores for d in (-10.5,)] + [z for z in plain[2:-2]]; at = [(s * 11.6, PLAT + 2.75, z, 0) for s in (1, -1) for z in hz]
    st.place('hang_sign', hang_sign(), at, rep=3, group='platform')
    for i, (x, y, z, _) in enumerate(at):
        for s, t in ((1, 'a'), (-1, 'b')): st.empty(f'sign_way_{i:02d}{t}', (x - s * .45, y + .25, z + s * .13), (0, 0, s), w=1.8, h=.36, kind='wayfinding')
    st.place('end_wall', end_wall(), [(0, 0, LEN / 2 + .3, 0), (0, 0, -LEN / 2 - .3, 180)], group='structure')
    if design.rake: st.place('roof_end', roof_end(design.rake()), [(0, 0, LEN / 2, 0), (0, 0, -LEN / 2, 180)], group='roof')
    design.sides(st); lamps = design.site(st)
    for i, z in enumerate(frange(-LEN / 2 + 10.375, LEN / 2 - 10.375, 20.75)):
        for s, t in ((1, 'e'), (-1, 'w')): st.empty(f'light_platform_{t}{i:02d}', (s * 13.2, 5.3, z), kind='platform')
    for i, z in enumerate(ZC): st.empty(f'light_concourse_{i:02d}', (0, -3.2, z), kind='concourse')
    for i, (x, y, z) in enumerate(lamps):
        if abs(z) < 170: st.empty(f'light_street_e{i:02d}', (x + design.court.get('shift', 0), y, z), kind='street'); st.empty(f'light_street_w{i:02d}', (-x, y, -z), kind='street')
    for k, (p, w, hh) in enumerate(design.names):
        st.empty(f'sign_facade_e{k}', p, (1, 0, 0), w=w, h=hh, kind='facade'); design.twofold and st.empty(f'sign_facade_w{k}', (-p[0], p[1], -p[2]), (-1, 0, 0), w=w, h=hh, kind='facade')
    st.camera('cam_hero', *design.hero); st.camera('cam_platform', *design.platcam)
    l1 = MB(); design.lod1(l1); st.place('lod1_mass', l1, lod=st.lod1)


def lod1_common(mb, roof, wall='roof_white', x=21.4, ztop=3., L=LEN, sides=(-1, 1)):
    """Massing box, dark ground floor, light band and extruded roof profile."""
    h = L / 2
    for z0, z1 in zip(frange(-h, h, 52), frange(-h, h, 52)[1:]):
        for s in (-1, 1): mb.face_to([(s * 19.4, GROUND, z0), (s * 19.4, GROUND, z1), (s * 19.4, -9.4, z1), (s * 19.4, -9.4, z0)], 'glass_dark', (s, 0, 0))
    mb.box(-x, x, -10, DECK, -h, h, wall, ''); mb.box(-x, x, GROUND, -10, -h - .2, -h, wall, 'tb'); mb.box(-x, x, GROUND, -10, h, h + .2, wall, 'tb')
    for s in (-1, 1):
        X = lambda a, b: tuple(sorted((s * a, s * b)))
        mb.box(*X(PE, PB), DECK, PLAT, -h, h, 'floor', 'b'); mb.box(*X(17, 17.2), PLAT, 4, -h, h, 'glass_dark', 'b')
        mb.box(*X(11, 15.4), 5.35, 5.4, -h, h, 'light_cool', 'twens'); mb.box(*X(20., 21.45), -9.75, -9.6, -h, h, 'light_warm', 'b')
        for z in frange(-h + 5, h - 5, 41): mb.box(*X(17.5, 18), DECK, 7, z - .25, z + .25, wall, 'tb')
        for t in (2.25, 7.25): mb.box(s * t - 1.2, s * t + 1.2, DECK, -.24, -h, h, 'concrete', 'b')
        if s not in sides: continue
        mb.slab(X(21.4, 41), (-225, 225), GROUND - .3, GF, 'floor', 'concrete', step=60, faces='t'); mb.slab(X(41, 52), (-225, 225), GROUND - .3, GF - .1, 'concrete_dark', 'concrete', step=60, faces='t')
        mb.slab(X(52, 61), (-225, 225), GROUND - .3, GF + .05, 'foliage', 'concrete', step=60, faces='t'); mb.slab(X(61, 80), (-225, 225), GROUND - .3, GF - .1, 'concrete_dark', 'concrete', step=60, faces='t')
    if roof:
        for a, b in zip(roof, roof[1:]):
            mb.face([(a[0], a[1], -h), (a[0], a[1], h), (b[0], b[1], h), (b[0], b[1], -h)], 'roof_metal')
            mb.face([(a[0], a[1] - .5, -h), (b[0], b[1] - .5, -h), (b[0], b[1] - .5, h), (a[0], a[1] - .5, h)], 'roof_white')
        for a in (roof[0], roof[-1]): mb.box(a[0] - .1, a[0] + .1, a[1] - 1., a[1] + .1, -h, h, 'roof_white')
