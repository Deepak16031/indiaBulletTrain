"""linekit: shared hard-surface toolkit for track.py, machines.py and props.py (LINE 508).

Everything is authored directly in glTF space: metres, +X east/left, +Y up, +Z forward.
Conversion to Blender's Z-up space happens once, in `Kit.obj`; the exporter converts back.

A `Geo` collects primitives. Each primitive is its own welded island, so bevels are analytic chamfers
and face-area weighted normals turn them into edges that catch light without extra geometry.
"""
import bpy, json, math, os, random, struct, time
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
MODELS = os.path.join(ROOT, 'public', 'models')

# name: (sRGB hex, metallic, roughness, alpha, emission)
MATS = {
    'concrete': ('b9b5ab', 0, .85), 'concrete_dark': ('7d7a73', 0, .9),
    'steel': ('9aa0a4', .75, .42), 'steel_painted_blue': ('1f5a9e', .1, .42),
    'steel_painted_yellow': ('e8a917', .1, .42), 'steel_painted_red': ('b52a20', .1, .42),
    'glass': ('a9c6cf', 0, .08, .32), 'glass_dark': ('1b2529', .2, .1),
    'roof_white': ('e6e7e4', 0, .5), 'roof_metal': ('8d9599', .5, .45), 'floor': ('a8a39a', 0, .6),
    'sign_yellow': ('f2c21a', 0, .5), 'sign_blue': ('174a8c', 0, .5),
    'light_warm': ('ffdca8', 0, .5, 1, 4), 'light_cool': ('dcebff', 0, .5, 1, 4), 'light_red': ('ff2a1a', 0, .5, 1, 4),
    'rubber': ('1d1d1e', 0, .85), 'soil': ('7a5a3e', 0, .95), 'foliage': ('4f7031', 0, .8), 'wood': ('6f5238', 0, .8),
    'accent': ('d9d7cf', .0, .5),
}


def lin(c):
    return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4


def rgb(h):
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))


def material(key):
    """`accent#d04020` or `foliage#6b7f2a` gives a contract material with its own base colour.
    The part after # is removed from the exported name (glTF allows repeated names)."""
    m = bpy.data.materials.get(key)
    if m:
        return m
    base, _, tint = key.partition('#')
    d = MATS[base]
    m = bpy.data.materials.new(key)
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    col = rgb(tint or d[0])
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Metallic'].default_value = d[1]
    b.inputs['Roughness'].default_value = d[2]
    if len(d) > 3 and d[3] < 1:
        b.inputs['Alpha'].default_value = d[3]
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            pass
    if len(d) > 4:
        b.inputs['Emission Color'].default_value = (*col, 1)
        b.inputs['Emission Strength'].default_value = d[4]
    m.use_backface_culling = base not in ('foliage', 'glass')
    m.diffuse_color = (*col, 1)
    return m


def V(*a):
    return Vector(a[0]) if len(a) == 1 else Vector(a)


class Geo:
    def __init__(self):
        self.v, self.f, self.m, self.no, self.stack = [], [], [], {}, [Matrix()]
        self.floor = None      # y of a ground plane for AO
        self.mark = {}         # face -> fixed AO value

    # ---- transform stack -------------------------------------------------
    def at(self, *t, ry=0, rx=0, rz=0, s=None, mx=False):
        M = Matrix.Translation(V(*t)) @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ \
            Matrix.Rotation(math.radians(rx), 4, 'X') @ Matrix.Rotation(math.radians(rz), 4, 'Z')
        if s is not None:
            s = (s, s, s) if isinstance(s, (int, float)) else s
            M = M @ Matrix.Diagonal((*s, 1))
        if mx:
            M = M @ Matrix.Diagonal((-1, 1, 1, 1))
        return _Push(self, M)

    # ---- raw add ---------------------------------------------------------
    def add(self, verts, faces, mat, orient=False, normals=None, ao=None):
        M = self.stack[-1]
        verts = [V(p) for p in verts]
        seen, two = set(), []
        for f in faces:                         # two-sided sheets: the back face gets its own vertices
            k = frozenset(f)
            if k in seen:
                o = len(verts)
                verts += [verts[i].copy() for i in f]
                f = tuple(range(o, o + len(f)))
            seen.add(k)
            two.append(f)
        faces = two
        if orient:
            c = sum(verts, Vector()) / len(verts)
            vol = 0
            for f in faces:
                a = verts[f[0]] - c
                for i in range(1, len(f) - 1):
                    vol += a.dot((verts[f[i]] - c).cross(verts[f[i + 1]] - c))
            if vol < 0:
                faces = [tuple(reversed(f)) for f in faces]
        flip = M.determinant() < 0
        o = len(self.v)
        self.v += [M @ p for p in verts]
        for i, f in enumerate(faces):
            g = tuple(o + k for k in (reversed(f) if flip else f))
            if normals is not None:
                n = normals[i]
                n = [n] * len(f) if isinstance(n, Vector) else n
                R = M.to_3x3()
                self.no[len(self.f)] = [(R @ k).normalized() for k in (reversed(n) if flip else n)]
            if ao is not None:
                self.mark[len(self.f)] = ao
            self.f.append(g)
            self.m.append(mat if isinstance(mat, str) else mat[i])

    def join(self, g):
        o, fo, M = len(self.v), len(self.f), self.stack[-1]
        flip = M.determinant() < 0
        self.v += [M @ p for p in g.v]
        R = M.to_3x3()
        for i, f in enumerate(g.f):
            self.f.append(tuple(o + k for k in (reversed(f) if flip else f)))
            if i in g.no:
                n = [(R @ k).normalized() for k in g.no[i]]
                self.no[fo + i] = n[::-1] if flip else n
            if i in g.mark:
                self.mark[fo + i] = g.mark[i]
        self.m += g.m

    # ---- primitives ------------------------------------------------------
    def box(self, c, s, mat, b=0, skip='', R=None):
        """Box centred at c with size s. b = chamfer. skip: faces to leave out, e.g. '-y+z' (plain boxes only)."""
        c, h = V(c), V(s) / 2
        X, Y, Z = (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))) if R is None else R
        P = lambda x, y, z: c + X * x + Y * y + Z * z
        if b <= 0:
            v = [P(sx * h.x, sy * h.y, sz * h.z) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
            fs = {'-x': (0, 1, 3, 2), '+x': (4, 6, 7, 5), '-y': (0, 4, 5, 1), '+y': (2, 3, 7, 6), '-z': (0, 2, 6, 4), '+z': (1, 5, 7, 3)}
            self.add(v, [f for k, f in fs.items() if k not in skip], mat)
            return
        b = min(b, min(h) * .9)
        v, idx = [], {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    for a in range(3):
                        e = [h.x - b, h.y - b, h.z - b]
                        e[a] += b
                        idx[(sx, sy, sz, a)] = len(v)
                        v.append(P(sx * e[0], sy * e[1], sz * e[2]))
        f = []
        S = (-1, 1)
        for a in range(3):
            o1, o2 = (a + 1) % 3, (a + 2) % 3
            for s0 in S:
                def k(p, q, ax=a):
                    t = [0, 0, 0]; t[a] = s0; t[o1] = p; t[o2] = q
                    return idx[(*t, ax)]
                q = [k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)]
                f.append(q if s0 > 0 else q[::-1])
        for a in range(3):                      # 12 edges along axis a
            o1, o2 = (a + 1) % 3, (a + 2) % 3
            for p in S:
                for q in S:
                    def k(e, ax):
                        t = [0, 0, 0]; t[a] = e; t[o1] = p; t[o2] = q
                        return idx[(*t, ax)]
                    w = [k(-1, o1), k(1, o1), k(1, o2), k(-1, o2)]
                    f.append(w[::-1] if p * q > 0 else w)
        for sx in S:
            for sy in S:
                for sz in S:
                    w = [idx[(sx, sy, sz, i)] for i in range(3)]
                    f.append(w if sx * sy * sz > 0 else w[::-1])
        self.add(v, [tuple(x) for x in f], mat)

    @staticmethod
    def frame(d, up=(0, 1, 0)):
        d = d.normalized()
        up = V(up)
        if abs(d.dot(up)) > .995:
            up = Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))
        x = up.cross(d).normalized()
        return x, d.cross(x), d

    def beam(self, p, q, w, h, mat, b=0, up=(0, 1, 0), caps=True, ext=0):
        p, q = V(p), V(q)
        R = self.frame(q - p, up)
        L = (q - p).length + 2 * ext
        self.box((p + q) / 2, (w, h, L), mat, b, '' if caps else '-z+z', R)

    def extr(self, prof, p, q, mat, up=(0, 1, 0), caps=(True, True), holes=(), closed=True, side_mats=None, cap_mat=None):
        """Extrude a 2D profile (x, y) from p to q. Profile x = up x dir, y = up. Holes make a hollow section."""
        p, q = V(p), V(q)
        X, Y, Z = self.frame(q - p, up)
        loops = [list(prof)] + [list(h) for h in holes]

        def area(l):
            return sum(l[i][0] * l[(i + 1) % len(l)][1] - l[(i + 1) % len(l)][0] * l[i][1] for i in range(len(l)))
        if closed:
            loops = [l if (area(l) > 0) == (i == 0) else l[::-1] for i, l in enumerate(loops)]
        v, f, ms = [], [], []
        for l in loops:
            o, n = len(v), len(l)
            v += [p + X * a + Y * b for a, b in l] + [q + X * a + Y * b for a, b in l]
            for i in range(n if closed else n - 1):
                j = (i + 1) % n
                f.append((o + i, o + j, o + n + j, o + n + i))
                ms.append(side_mats[i] if side_mats and l is loops[0] else mat)
        if closed and any(caps):
            tri = tessellate_polygon([[Vector((a, b, 0)) for a, b in l] for l in loops])
            flat, base = [], []
            o = 0
            for l in loops:
                for i in range(len(l)):
                    base.append((o + i, o + len(l) + i)); flat.append(l[i])
                o += 2 * len(l)
            cv = {}
            for end, on in enumerate(caps):
                if not on:
                    continue
                for t in tri:
                    a, b, c = (flat[k] for k in t)
                    ccw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
                    if abs(ccw) < 1e-9:
                        continue
                    t = t if ccw > 0 else t[::-1]
                    t = t if end else t[::-1]
                    f.append(tuple(base[k][end] for k in t)); ms.append(cap_mat or mat)
        self.add(v, f, ms)

    def hbeam(self, p, q, w, h, mat, tf=.04, tw=.03, up=(0, 1, 0), caps=False):
        a, c, t, u = w / 2, h / 2, tw / 2, h / 2 - tf
        self.extr([(-a, -c), (a, -c), (a, -u), (t, -u), (t, u), (a, u), (a, c), (-a, c), (-a, u), (-t, u), (-t, -u), (-a, -u)],
                  p, q, mat, up, (caps, caps))

    def cyl(self, p, q, r0, mat, n=12, r1=None, caps=(True, True), b=0):
        p, q = V(p), V(q)
        r1 = r0 if r1 is None else r1
        prof = [(r0, 0), (r1, (q - p).length)]
        L = prof[1][1]
        if b:
            prof = [(r0 - b, 0), (r0, b), (r1, L - b), (r1 - b, L)]
        self.lathe(prof, p, q - p, mat, n, caps)

    def lathe(self, prof, o, d, mat, n=24, caps=(False, False), arc=(0, 360), mats=None, flip=False):
        """Revolve (radius, height) points around axis d at o. Outward for increasing height."""
        X, Y, Z = self.frame(V(d))
        o = V(o)
        full = abs(arc[1] - arc[0]) >= 359.9
        k = n if full else n + 1
        A = [math.radians(arc[0] + (arc[1] - arc[0]) * i / n) for i in range(k)]
        v, f, ms = [], [], []
        for r, h in prof:
            v += [o + Z * h + (X * math.cos(a) + Y * math.sin(a)) * r for a in A]
        for j in range(len(prof) - 1):
            for i in range(n):
                i2 = (i + 1) % k
                q = [j * k + i, j * k + i2, (j + 1) * k + i2, (j + 1) * k + i]
                if prof[j][0] < 1e-6:
                    q = [q[0], q[2], q[3]]
                elif prof[j + 1][0] < 1e-6:
                    q = [q[0], q[1], q[2]]
                f.append(tuple(q)); ms.append(mats[j] if mats else mat)
        if full and caps[0]:
            f.append(tuple(range(k))[::-1]); ms.append(mats[0] if mats else mat)
        if full and caps[1]:
            f.append(tuple((len(prof) - 1) * k + i for i in range(k))); ms.append(mats[-1] if mats else mat)
        if flip:
            f = [t[::-1] for t in f]
        self.add(v, f, ms)

    def tube(self, pts, r, mat, n=6, caps=False):
        """Round tube through points with mitred joints."""
        pts = [V(p) for p in pts]
        rs = r if isinstance(r, (list, tuple)) else [r] * len(pts)
        v, f = [], []
        X = None
        for i, p in enumerate(pts):
            d = ((pts[min(i + 1, len(pts) - 1)] - p).normalized() + (p - pts[max(i - 1, 0)]).normalized()).normalized()
            if X is None:
                X = self.frame(d)[0]
            X = (X - d * X.dot(d)).normalized()
            Y = d.cross(X)
            v += [p + (X * math.cos(2 * math.pi * k / n) + Y * math.sin(2 * math.pi * k / n)) * rs[i] for k in range(n)]
        for i in range(len(pts) - 1):
            for k in range(n):
                a, b = i * n + k, i * n + (k + 1) % n
                f.append((a, b, b + n, a + n))
        if caps:
            f += [tuple(range(n))[::-1], tuple((len(pts) - 1) * n + k for k in range(n))]
        self.add(v, f, mat)

    def poly(self, pts, t, mat, n=None):
        """Flat convex plate through 3D points with thickness t (centred)."""
        pts = [V(p) for p in pts]
        nn = V(n) if n else (pts[1] - pts[0]).cross(pts[2] - pts[0])
        nn = nn.normalized() * t / 2
        k = len(pts)
        self.add([p + nn for p in pts] + [p - nn for p in pts],
                 [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, k + i, k + (i + 1) % k, (i + 1) % k) for i in range(k)], mat, orient=True)

    def loft(self, secs, mat, caps=(False, False), closed=True, mats=None):
        """Skin equal-length point loops. Loops run counter-clockwise seen from the end of the loft."""
        n = len(secs[0])
        f, ms = [], []
        for j in range(len(secs) - 1):
            for i in range(n if closed else n - 1):
                a, b = j * n + i, j * n + (i + 1) % n
                f.append((a, b, b + n, a + n)); ms.append(mats[j] if mats else mat)
        if caps[0]:
            f.append(tuple(range(n))[::-1]); ms.append(mat)
        if caps[1]:
            f.append(tuple((len(secs) - 1) * n + k for k in range(n))); ms.append(mat)
        self.add([p for s in secs for p in s], f, ms)

    # ---- assemblies ------------------------------------------------------
    def rail(self, pts, mat='steel_painted_yellow', h=1.05, step=2.0, r=.024, rails=(1.0, .55), n=4, toe=False):
        """Handrail along a polyline of foot points."""
        pts = [V(p) for p in pts]
        U = Vector((0, 1, 0))
        for i in range(len(pts) - 1):
            a, b = pts[i], pts[i + 1]
            k = max(1, round((b - a).length / step))
            for j in range(k + (i == len(pts) - 2)):
                p = a.lerp(b, j / k)
                self.beam(p, p + U * h, r * 2, r * 2, mat, caps=False)
            for q in rails:
                self.beam(a + U * h * q, b + U * h * q, r * 2, r * 2, mat, caps=False)
            if toe:
                self.beam(a + U * .07, b + U * .07, .015, .14, mat, caps=False)

    def ladder(self, p, q, mat='steel', w=.45, up=(0, 0, 1), step=.33, cage=False, r=.02, hoop=1.5):
        p, q = V(p), V(q)
        X, Y, Z = self.frame(q - p, up)
        for s in (-1, 1):
            self.beam(p + X * s * w / 2, q + X * s * w / 2, r * 2, r * 3, mat, up=up, caps=False)
        n = int((q - p).length / step)
        for i in range(1, n + 1):
            c = p + Z * i * step
            self.box(c, (w, r * 1.5, r * 1.5), mat, R=(X, Y, Z), skip='-x+x')
        if cage:
            for i in range(int(((q - p).length - 2.2) / hoop) + 1):
                c = p + Z * (2.2 + i * hoop)
                pts = [c + X * (w * .8 * math.cos(a)) + Y * (.75 * math.sin(a)) for a in [math.pi * k / 4 for k in range(5)]]
                for a, b in zip(pts, pts[1:]):
                    self.beam(a, b, .05, .015, mat, up=Z, caps=False)
            for k in (1, 2, 3):
                a = math.pi * k / 4
                o = X * (w * .8 * math.cos(a)) + Y * (.75 * math.sin(a))
                self.beam(p + Z * 2.2 + o, q + o, .03, .012, mat, up=o, caps=False)

    def stairs(self, p, q, mat='steel', w=.8, n=None, rail='steel_painted_yellow', side=(1, 0, 0), treads=True):
        p, q, s = V(p), V(q), V(side).normalized()
        n = n or max(2, round(abs(q.y - p.y) / .22))
        for k in (-1, 1):
            self.beam(p + s * k * w / 2, q + s * k * w / 2, .04, .22, mat, caps=False)
            if rail:
                self.rail([p + s * k * w / 2, q + s * k * w / 2], rail, step=1.6)
        d = q - p
        f = Vector((d.x, 0, d.z)).normalized()
        if treads:
            for i in range(1, n):
                c = p.lerp(q, i / n)
                self.box(c, (w, .035, .26), mat, R=(s, Vector((0, 1, 0)), s.cross(Vector((0, 1, 0)))), skip='-x+x')

    def bolts(self, c, n_dir, u, nu, nv, du, dv, r=.03, h=.03, mat='steel', seg=6):
        """Grid of hex bolt heads on a plane with normal n_dir."""
        c, N, U = V(c), V(n_dir).normalized(), V(u).normalized()
        W = N.cross(U)
        for i in range(nu):
            for j in range(nv):
                p = c + U * (i - (nu - 1) / 2) * du + W * (j - (nv - 1) / 2) * dv
                self.lathe([(r, 0), (r, h)], p, N, mat, seg, (False, True))

    def ring_bolts(self, c, d, R, n, r=.05, h=.05, mat='steel', seg=6):
        X, Y, Z = self.frame(V(d))
        for i in range(n):
            a = 2 * math.pi * i / n
            self.lathe([(r, 0), (r, h)], V(c) + (X * math.cos(a) + Y * math.sin(a)) * R, Z, mat, seg, (False, True))

    def wheel(self, c, R, w, side=1, n=14, axis=(1, 0, 0), hub='steel', tyre='rubber', simple=False, rim=.58, lite=False):
        """Tyre with sidewall, tread shoulder and dished hub. Detailed face points to side*axis."""
        d = V(axis) * side
        c = V(c) - d * w / 2
        s = R * .07
        prof = [(R * .5, 0), (R - s, 0), (R, s), (R, w - s), (R - s, w), (R * rim, w)]
        if lite:                                # outer face and tread only
            if simple:
                self.lathe([(R, 0), (R, w)], c, d, tyre, n, (False, True))
            else:
                self.lathe([(R, 0), (R, w - s), (R - s, w), (R * rim, w), (R * .3, w - R * .22), (0, w - R * .12)], c, d, tyre, n,
                           mats=[tyre] * 3 + [hub] * 2)
            return
        if simple:
            self.lathe(prof[1:5], c, d, tyre, n, (True, True))
            return
        prof += [(R * rim * .92, w - R * .12), (R * .24, w - R * .2), (R * .2, w - R * .04), (0, w - R * .04)]
        self.lathe(prof, c, d, tyre, n, mats=[tyre] * 5 + [hub] * 4)

    def tris(self):
        return sum(len(f) - 2 for f in self.f)

    def bounds(self):
        a = np.array(self.v)
        return a.min(0), a.max(0)


class _Push:
    def __init__(self, g, M):
        self.g, self.M = g, M

    def __enter__(self):
        self.g.stack.append(self.g.stack[-1] @ self.M)
        return self.g

    def __exit__(self, *a):
        self.g.stack.pop()


# ---------------------------------------------------------------- ambient occlusion
_rng = np.random.default_rng(5)


def _hemi(n):
    i = np.arange(n) + .5
    r = np.sqrt(i / n)
    a = i * 2.399963
    return [Vector((x, y, z)) for x, y, z in zip(r * np.cos(a), r * np.sin(a), np.sqrt(1 - i / n))]


HEMI = _hemi(40)


def bake(geo, normals, occ, dist, floor, lo=.22):
    """Ray-cast AO for every (vertex, normal) pair. Returns {(vertex, normal key): value}."""
    vs, fs = [], []
    for g in occ:
        o = len(vs)
        vs += g.v
        fs += [tuple(k + o for k in f) for f in g.f]
    if floor is not None:
        o = len(vs)
        vs += [Vector((x, floor, z)) for x, z in ((-900, -900), (-900, 900), (900, 900), (900, -900))]
        fs.append((o, o + 1, o + 2, o + 3))
    tree = BVHTree.FromPolygons(vs, fs)
    acc = {}
    for fi, f in enumerate(geo.f):
        c = sum((geo.v[k] for k in f), Vector()) / len(f)
        for k, n in zip(f, normals[fi]):
            key = (k, round(n.x, 2), round(n.y, 2), round(n.z, 2))
            e = acc.setdefault(key, [n, Vector(), 0, fi in geo.no])
            e[1] += c; e[2] += 1
    out = {}
    for key, (n, cs, cnt, soft) in acc.items():
        p, c = geo.v[key[0]], cs / cnt
        X, Y, Z = Geo.frame(n)
        dirs = [X * h.x + Y * h.y + Z * h.z for h in HEMI]
        span = (c - p).length
        val = 0
        for t in (min(.12, .06 / max(span, 1e-6)), .3, .6, .95):
            o = p.lerp(c, t) + n * (.004 + .0004 * span)
            tot = back = 0
            for d in dirs:
                hit, hn, _, L = tree.ray_cast(o, d, dist)
                if hit is not None:
                    tot += 1 - (L / dist) ** .7
                    if hn.dot(d) > 1e-3 and L < 1.5:
                        back += 1
            val = 1 - tot / len(dirs)
            if soft or back < len(dirs) * .3:
                break
        out[key] = lo + (1 - lo) * max(0, min(1, val * 1.04))
    return out


# ---------------------------------------------------------------- objects and export
class Kit:
    def __init__(self, name):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.name, self.geo, self.rows, self.t0 = name, {}, [], time.time()

    def obj(self, name, geo, parent=None, loc=(0, 0, 0), scale=(1, 1, 1), ao=4.0, occ=(), floor=None, sharp=58, extras=None, lo=.22):
        """Create a node. geo is in the node's local space. occ: extra (Geo) occluders in the same space."""
        me = bpy.data.meshes.new(name)
        me.from_pydata([(p.x, -p.z, p.y) for p in geo.v], [], geo.f)
        keys = sorted(set(geo.m))
        for k in keys:
            me.materials.append(material(k))
        me.polygons.foreach_set('material_index', [keys.index(m) for m in geo.m])
        me.polygons.foreach_set('use_smooth', [True] * len(geo.f))
        me.update()
        if me.validate(verbose=False):
            print('!! invalid geometry fixed in', name)
        assert len(me.polygons) == len(geo.f), name
        me.set_sharp_from_angle(angle=math.radians(sharp))
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        md = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
        md.mode, md.weight, md.keep_sharp = 'FACE_AREA', 60, True
        dg = bpy.context.evaluated_depsgraph_get()
        me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        ob.modifiers.clear()
        ob.data = me2
        bpy.data.meshes.remove(me)
        me2.name = name
        cn = np.empty(len(me2.loops) * 3, 'f')
        me2.corner_normals.foreach_get('vector', cn)
        cn = cn.reshape(-1, 3)
        if geo.no:
            for fi, ns in geo.no.items():
                s = me2.polygons[fi].loop_start
                for j, n in enumerate(ns):
                    cn[s + j] = (n.x, -n.z, n.y)
            me2.normals_split_custom_set([tuple(c) for c in cn])
        normals = []
        for p in me2.polygons:
            normals.append([Vector((c[0], c[2], -c[1])) for c in cn[p.loop_start:p.loop_start + p.loop_total]])
        vals = bake(geo, normals, [geo, *occ], ao, floor if floor is not None else geo.floor, lo) if ao else {}
        at = me2.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER')
        buf = np.ones(len(me2.loops) * 4, 'f')
        for fi, f in enumerate(geo.f):
            s = me2.polygons[fi].loop_start
            for j, k in enumerate(f):
                n = normals[fi][j]
                a = vals.get((k, round(n.x, 2), round(n.y, 2), round(n.z, 2)), 1)
                a *= geo.mark.get(fi, 1)
                buf[(s + j) * 4:(s + j) * 4 + 3] = a
        at.data.foreach_set('color', buf)
        me2.color_attributes.active_color = at
        me2.color_attributes.render_color_index = 0
        self._place(ob, parent, loc, scale, extras)
        self.geo[name] = geo
        lo_, hi = geo.bounds()
        d = (hi - lo_) * np.array(scale)
        self.rows.append((name, geo.tris(), *(round(float(x), 2) for x in d)))
        print(f'{name:28s} tris {geo.tris():6d}  size {d[0]:7.2f} {d[1]:7.2f} {d[2]:7.2f}  y {lo_[1]:.2f}..{hi[1]:.2f}  z {lo_[2]:.2f}..{hi[2]:.2f}  t={time.time() - self.t0:.0f}s', flush=True)
        return ob

    def _place(self, ob, parent, loc, scale, extras):
        ob.location = (loc[0], -loc[2], loc[1])
        ob.scale = (scale[0], scale[2], scale[1])
        if parent:
            ob.parent = bpy.data.objects[parent] if isinstance(parent, str) else parent
        for k, v in (extras or {}).items():
            ob[k] = v

    def twin(self, name, src, parent=None, loc=(0, 0, 0), scale=(1, 1, 1), extras=None):
        """Second node that shares the mesh of an existing one."""
        a = bpy.data.objects[src]
        ob = bpy.data.objects.new(name, a.data)
        bpy.context.scene.collection.objects.link(ob)
        self._place(ob, parent, loc, scale, extras)
        row = next(r for r in self.rows if r[0] == src)
        self.rows.append((name, *row[1:]))
        return ob

    def empty(self, name, parent=None, loc=(0, 0, 0), extras=None):
        ob = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(ob)
        self._place(ob, parent, loc, (1, 1, 1), extras)
        return ob

    def export(self, limit=5e6):
        path = os.path.join(MODELS, self.name + '.glb')
        os.makedirs(MODELS, exist_ok=True)
        tmp = os.path.join(bpy.app.tempdir, self.name + '_raw.glb')
        bpy.ops.export_scene.gltf(filepath=tmp, export_format='GLB', export_yup=True, export_apply=False, export_extras=True,
                                  export_texcoords=False, export_normals=True, export_tangents=False, export_animations=False,
                                  export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_cameras=False, export_lights=False)
        n = compact(tmp, path + '.tmp')
        os.replace(path + '.tmp', path)
        print(f'EXPORT {path}  {n / 1e6:.2f} MB  total tris {sum(r[1] for r in self.rows)}')
        assert n <= limit, 'GLB over budget'


def compact(src, dst):
    """Rewrite the GLB: contract material names, 8-bit vertex colours, tightest index type."""
    d = open(src, 'rb').read()
    jl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + jl])
    bin_ = d[28 + jl:]
    CT = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
    NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

    def read(i):
        a = j['accessors'][i]
        bv = j['bufferViews'][a['bufferView']]
        o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        assert 'byteStride' not in bv
        return np.frombuffer(bin_, '<' + CT[a['componentType']], a['count'] * NC[a['type']], o).reshape(a['count'], -1)
    colours, indices = set(), set()
    for m in j['meshes']:
        for p in m['primitives']:
            colours.add(p['attributes']['COLOR_0'])
            indices.add(p['indices'])
    out, views = bytearray(), []
    for i, a in enumerate(j['accessors']):
        x = read(i)
        if i in colours:
            mx = {5126: 1, 5123: 65535, 5121: 255}[a['componentType']]
            y = np.clip(np.round(x[:, :3].astype('f8') / mx * 255), 0, 255).astype('u1')
            x = np.concatenate([y, np.full((len(y), 1), 255, 'u1')], 1)
            a.update(componentType=5121, normalized=True, type='VEC4'); a.pop('min', 0); a.pop('max', 0)
        elif i in indices:
            t = 'u2' if x.max() < 65535 else 'u4'
            x = x.astype(t); a['componentType'] = 5123 if t == 'u2' else 5125
        while len(out) % 4:
            out.append(0)
        raw = x.tobytes()
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(raw), 'target': 34963 if i in indices else 34962})
        a['bufferView'] = i; a.pop('byteOffset', 0)
        out += raw
    while len(out) % 4:
        out.append(0)
    j['bufferViews'], j['buffers'] = views, [{'byteLength': len(out)}]
    for m in j.get('materials', []):
        m['name'] = m['name'].split('#')[0]
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(out)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(out), b'BIN\0') + out)
    return total


def truck_chassis(g, L, axles, col, w=2.45, cabl=1.75, lite=False):
    """Cab-over truck, nose at +z = L/2."""
    DK, ST, GD, RB = 'accent#33373a', 'steel', 'glass_dark', 'rubber'
    zf = L / 2
    for s in (-1, 1):
        g.box((s * .42, .95, -.3), (.1, .26, L - .9), DK)
        for z, dual in axles:
            g.wheel((s * (w / 2 - .17), .5, z), .5, .3, s, 11 if lite else 14, lite=lite)
            if dual:
                g.wheel((s * (w / 2 - .52), .5, z), .5, .3, -s, 10 if lite else 12, simple=True, lite=lite)
            g.box((s * (w / 2 - .18), 1.1, z), (.42, .06, 1.25), DK, b=0 if lite else .02)
            g.box((s * (w / 2 - .18), .95, z - .62), (.42, .32, .05), RB)
        g.box((s * .95, .75, (axles[0][0] + axles[1][0]) / 2), (.55, .55, 1.0), DK if s > 0 else ST, b=0 if lite else .05)
    for z, _ in axles:
        g.cyl((-w / 2 + .3, .5, z), (w / 2 - .3, .5, z), .09, DK, 6, caps=(False, False))
    zc = zf - cabl
    side = [(zf - .05, .62), (zf, 1.0), (zf - .02, 1.75), (zf - .22, 2.72), (zf - .5, 2.86), (zc + .08, 2.86), (zc, 2.75), (zc, .62)]
    v = [(s * w / 2 * (.97 if y > 2.2 else 1), y, z) for s in (-1, 1) for z, y in side]
    m = len(side)
    f = [(i, i + m, (i + 1) % m + m, (i + 1) % m) for i in range(m)]
    g.add(v, f + [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))], col, orient=True)
    y0, y1 = 1.82, 2.6
    lz = lambda y: zf - .02 - .2 * (y - 1.75) / .97
    g.add([(-w * .44, y0, lz(y0) + .012), (w * .44, y0, lz(y0) + .012), (w * .43, y1, lz(y1) + .012), (-w * .43, y1, lz(y1) + .012)], [(0, 1, 2, 3)], GD)
    for s in (-1, 1):
        x = s * (w / 2 + .006)
        q = [(x, y0 - .05, zc + .45), (x, y0 - .05, zf - .22), (x * .985, y1, zf - .38), (x * .985, y1, zc + .45)]
        g.add(q, [(3, 2, 1, 0)] if s > 0 else [(0, 1, 2, 3)], GD)
        g.box((s * (w / 2 + .01), 1.55, zc + .3), (.02, .05, .16), DK)
        g.box((s * .85, .92, zf + .0), (.36, .2, .06), 'light_warm', b=0 if lite else .02)
        g.beam((s * w / 2, 2.45, zf - .2), (s * (w / 2 + .28), 2.4, zf + .05), .04, .04, DK)
        g.box((s * (w / 2 + .28), 2.1, zf + .06), (.2, .5, .08), DK, b=0 if lite else .03)
        g.box((s * (w / 2 - .15), .55, zf - .95), (.35, .06, .5), ST)
        g.box((s * .9, .8, -L / 2 + .12), (.3, .14, .05), 'light_red')
    g.box((0, .62, zf - .02), (w * .98, .34, .22), DK, b=.05)
    g.box((0, 1.33, zf + .005), (w * .72, .42, .03), DK, b=.01)
    for k in range(3):
        g.box((0, 1.22 + .11 * k, zf + .026), (w * .68, .035, .02), ST)
    g.box((0, 2.86, zf - .3), (w * .9, .1, .3), col, b=.03)
    return zc


def seeded(s):
    return random.Random(s)
