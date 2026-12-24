"""LINE 508 - generates public/models/train.glb: the BEML B28, India's first high-speed trainset.

Run:  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P assets/src/train.py
      options after "--":  --only car_lead,car_mid   --no-ao   --out /path/x.glb   --blend /path/x.blend

Everything is authored in glTF space (metres, Y up, +Z forward, y=0 rail top) and converted once, in emit().

What is known and what is estimated
  Layout: BEML procurement specification FPIIC/TD/066 (14.10.2025), DT-car side view and plan: nose, windscreen, doors,
  window rhythm, 2+3 seating, bogie positions.  Total length 202 m / 8 cars (NHSRCL, 1 Nov 2026) = 2 x 26 m + 6 x 25 m.
  Livery: first painted coach, Ministry of Railways factory video, 26 Nov 2026; nose livery and lamps: Rail Bhawan render, May 2026.
  ESTIMATED (never published): width 3.35 m, roof 3.58 m, shroud top 3.98 m, all nose sections, mid-car window positions,
  pantograph type and place.  No logos, no lettering.

How the body is made
  A car shell is an analytic surface P(s, th): s = distance behind the nose tip, th = polar angle of the half
  section about (0, yc(s)).  The radius is a smooth maximum of superellipses: hood (coupler hatch), canopy, body, roof shroud.
  Normals come from the analytic surface, never from the mesh, so highlights stay clean on any topology.
  Livery, windscreen, lamps and seams are level curves cut exactly into the mesh; windows and doors are loop patches.
"""
import bpy, sys, os, math
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def opt(name, default=None):
    return ARGV[ARGV.index(name) + 1] if name in ARGV else default
OUT = opt('--out', os.path.join(ROOT, 'public/models/train.glb'))
ONLY = set(opt('--only', '').split(',')) - {''}
DO_AO = '--no-ao' not in ARGV
HP = math.pi / 2

# ------------------------------------------------------------------ materials
# name: (base colour linear rgb, metallic, roughness, emission strength, clearcoat, alpha)
MATS = {
    'train_green': ((0.863, 0.130, 0.006), 0.10, 0.24, 0, 1.0, 1),   # saffron, sRGB #EF6510 (name kept from the contract)
    'train_white': ((0.761, 0.665, 0.491), 0.0, 0.26, 0, 1.0, 1),  # warm cream, #E2D5BA
    'train_stripe': ((0.913, 0.153, 0.004), 0.0, 0.26, 0, 1.0, 1),  # #F56D0A
    'train_grey': ((0.23, 0.245, 0.255), 0.35, 0.45, 0, 0, 1),
    'rubber': ((0.012, 0.012, 0.013), 0.0, 0.62, 0, 0, 1),
    'glass_dark': ((0.006, 0.008, 0.010), 0.0, 0.05, 0, 1.0, 1),
    'glass': ((0.75, 0.85, 0.85), 0.0, 0.03, 0, 0, 0.12),
    'steel': ((0.50, 0.50, 0.50), 1.0, 0.32, 0, 0, 1),
    'light_warm': ((1.0, 0.80, 0.55), 0.0, 0.4, 6.0, 0, 1),
    'light_red': ((1.0, 0.03, 0.02), 0.0, 0.4, 4.0, 0, 1),
    'light_cool': ((0.55, 0.80, 1.0), 0.0, 0.4, 1.6, 0, 1),
    'floor': ((0.115, 0.085, 0.066), 0.0, 0.50, 0, 0, 1),
    'wood': ((0.36, 0.20, 0.095), 0.0, 0.42, 0, 0, 1),
    'accent': ((0.0075, 0.0075, 0.0085), 0.0, 0.16, 0, 1.0, 1),     # gloss black window belt, #171718
    'accent.001': ((0.225, 0.165, 0.108), 0.0, 0.88, 0, 0, 1),      # seat fabric; the engine keeps GLB colours for accent*
    'roof_white': ((0.80, 0.775, 0.72), 0.0, 0.55, 0, 0, 1),
    'glass_cab': ((0.006, 0.008, 0.010), 0.0, 0.05, 0, 1.0, 1),     # windscreen, cab side glass, lamp lenses: never lit from inside
    'light_head': ((1.0, 0.93, 0.80), 0.0, 0.4, 6.0, 0, 1),         # projectors: white at the leading end, dark at the trailing end (the engine decides)
    'light_tail': ((1.0, 0.03, 0.02), 0.0, 0.4, 4.0, 0, 1),         # marker strip and marker lamp: white in front, red behind
    'train_roof': ((0.115, 0.120, 0.125), 0.1, 0.72, 0, 0, 1),      # anti-slip walkway and roof equipment, #5E6062
}
def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    col, metal, rough, emis, coat, alpha = MATS[name]
    m = bpy.data.materials.new(name)
    if m.node_tree is None: m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if coat:
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = 0.04
    if emis:
        b.inputs['Emission Color'].default_value = (*col, 1)
        b.inputs['Emission Strength'].default_value = emis
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: pass
    m.use_backface_culling = True            # -> glTF doubleSided: false
    m.diffuse_color = (*col, 1)
    return m

# ------------------------------------------------------------------ mesh collector
def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)

class Part:
    """Triangles with explicit vertex normals, grouped by material, for one named node."""
    def __init__(self):
        self.V, self.N, self.T, self.M, self.K, self.n = [], [], [], [], [], 0
        self.names = []; self.col = None
    def raw(self, V, N, T, mat, col=None):
        """col: (r, g, b) tints the baked light, the engine multiplies it into the material colour.
        (r, g, b, 1) is data for the engine's shaders: only r takes the baked light (see the vertex colours of glass in src/world/train.js)."""
        V = np.asarray(V, float).reshape(-1, 3); N = np.asarray(N, float).reshape(-1, 3)
        T = np.asarray(T, int).reshape(-1, 3)
        if not len(T): return
        if mat not in self.names: self.names.append(mat)
        col = self.col if col is None else col; K = np.ones((len(V), 4)); K[:, 3] = 0
        if col is not None: col = np.asarray(col, float); K[:, :col.shape[-1]] = col
        self.V.append(V); self.N.append(N); self.T.append(T + self.n); self.K.append(K)
        self.M.append(np.full(len(T), self.names.index(mat))); self.n += len(V)
    def poly(self, V, F, mat, ang=38, flip=False):
        """Faces with normals smoothed across edges flatter than ang degrees."""
        V = np.asarray(V, float)
        T, fid, FN = [], [], []
        for f in F:
            f = list(f)[::-1] if flip else list(f)
            p = V[f]; nn = np.zeros(3)
            for i in range(1, len(f) - 1): nn += np.cross(p[i] - p[0], p[i + 1] - p[0])
            FN.append(nn)
            for i in range(1, len(f) - 1): T.append((f[0], f[i], f[i + 1])); fid.append(len(FN) - 1)
        FN = np.array(FN); FU = unit(FN)
        inc = {}
        for i, t in enumerate(T):
            for v in t: inc.setdefault(v, set()).add(fid[i])
        c = math.cos(math.radians(ang)); VV, NN, TT = [], [], []
        for i, t in enumerate(T):
            for v in t:
                fs = [g for g in inc[v] if FU[g] @ FU[fid[i]] >= c - 1e-9]
                NN.append(FN[fs].sum(0)); VV.append(V[v]); TT.append(len(TT))
        self.raw(VV, unit(NN), np.array(TT).reshape(-1, 3), mat)
    def merge(self, o, M=None):
        for V, N, T, mi, K in zip(o.V, o.N, o.T, o.M, o.K):
            base = T.min(); T = T - T.min()
            if M is not None:
                R = M[:3, :3]; V = V @ R.T + M[:3, 3]; N = unit(N @ np.linalg.inv(R))
                if np.linalg.det(R) < 0: T = T[:, ::-1]
            self.raw(V, N, T, o.names[mi[0]], K)
    def arrays(self):
        V = np.concatenate(self.V); N = np.concatenate(self.N); T = np.concatenate(self.T); M = np.concatenate(self.M); K = np.concatenate(self.K)
        a = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1)
        keep = a > 1e-9; T, M = T[keep], M[keep]
        key = np.round(np.hstack([V * 2e4, N * 400, K * 250])).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        T = inv.reshape(-1)[T]; V, N, K = V[first], N[first], K[first]
        bad = (T[:, 0] == T[:, 1]) | (T[:, 1] == T[:, 2]) | (T[:, 0] == T[:, 2]); T, M = T[~bad], M[~bad]
        used = np.unique(T); re = np.zeros(len(V), int); re[used] = np.arange(len(used))
        self.colours = K[used]                    # per vertex (r, g, b, data flag), in the order of the vertices returned
        return V[used], N[used], re[T], M

# ------------------------------------------------------------------ simple solids
def T4(t=(0, 0, 0), R=None):
    M = np.eye(4); M[:3, 3] = t
    if R is not None: M[:3, :3] = R
    return M
def rot(axis, deg):
    return np.array(Matrix.Rotation(math.radians(deg), 3, axis))
def box(p, c, size, mat, bev=0.01, R=None):
    """Chamfered box; the big faces own the normals so the chamfers shade as soft radii."""
    h = np.asarray(size, float) / 2; b = min(bev, h.min() * 0.49)
    V, N, idx = [], [], {}
    for ax in range(3):
        for sg in (-1, 1):
            for u in (-1, 1):
                for w in (-1, 1):
                    q = np.zeros(3); a1, a2 = (ax + 1) % 3, (ax + 2) % 3
                    q[ax] = sg * h[ax]; q[a1] = u * (h[a1] - b); q[a2] = w * (h[a2] - b)
                    n = np.zeros(3); n[ax] = sg
                    key = [0, 0, 0]; key[ax] = sg; key[a1] = u; key[a2] = w
                    idx[(ax, *key)] = len(V); V.append(q); N.append(n)
    F = []
    for ax in range(3):
        a1, a2 = (ax + 1) % 3, (ax + 2) % 3
        for sg in (-1, 1):
            k = lambda u, w: idx[(ax, *[sg if i == ax else (u if i == a1 else w) for i in range(3)])]
            F.append([k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)])
        for u in (-1, 1):
            for w in (-1, 1):        # edge along ax between faces a1 and a2
                g = lambda a, s: idx[(a, *[s if i == ax else (u if i == a1 else w) for i in range(3)])]
                F.append([g(a1, -1), g(a1, 1), g(a2, 1), g(a2, -1)])
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (-1, 1): F.append([idx[(a, x, y, z)] for a in range(3)])
    V = np.array(V); N = np.array(N); T = []
    for f in F:
        n = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])
        if n @ V[f].mean(0) < 0: f = f[::-1]
        for i in range(1, len(f) - 1): T.append((f[0], f[i], f[i + 1]))
    if R is not None: V, N = V @ R.T, N @ R.T
    p.raw(V + np.asarray(c, float), N, T, mat)
def lathe(p, prof, c, axis, mat, seg=24, ang=38, close=False):
    """prof: [(axial, radius)] revolved about axis ('X','Y','Z') through c."""
    ax = 'XYZ'.index(axis); e = np.eye(3)[ax]; u = np.eye(3)[(ax + 1) % 3]; w = np.eye(3)[(ax + 2) % 3]
    V = [np.asarray(c, float) + e * a + (u * math.cos(t) + w * math.sin(t)) * r
         for a, r in prof for t in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
    F = [[i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j]
         for i in range(len(prof) - 1) for j in range(seg)]
    p.poly(V, F, mat, ang)
def cyl(p, c, r, L, axis, mat, seg=20, bev=0.006):
    b = min(bev, r * .4, L * .4)
    lathe(p, [(-L/2, 0), (-L/2, r - b), (-L/2 + b, r), (L/2 - b, r), (L/2, r - b), (L/2, 0)], c, axis, mat, seg)
def tube(p, pts, r, mat, seg=8, caps=True):
    pts = np.asarray(pts, float); n = len(pts); r = np.broadcast_to(r, n)
    tan = unit(np.gradient(pts, axis=0)); ref = np.array([0, 1, 0.]) if abs(tan[0][1]) < .9 else np.array([1., 0, 0])
    V, N = [], []
    for i in range(n):
        a = unit(np.cross(ref, tan[i])); b = np.cross(tan[i], a); ref = b
        for t in np.linspace(0, 2 * math.pi, seg, endpoint=False):
            d = a * math.cos(t) + b * math.sin(t); V.append(pts[i] + d * r[i]); N.append(d)
    T = []
    for i in range(n - 1):
        for j in range(seg):
            a, b, c, d = i*seg+j, i*seg+(j+1) % seg, (i+1)*seg+(j+1) % seg, (i+1)*seg+j
            T += [(a, b, c), (a, c, d)]
    p.raw(V, N, T, mat)
    if caps:
        for i, sg in ((0, -1), (n - 1, 1)):
            ring = V[i*seg:(i+1)*seg]
            p.raw(ring, [tan[i] * sg] * seg, [(0, j, j+1) if sg > 0 else (0, j+1, j) for j in range(1, seg-1)], mat)
def loft(p, loops, mat, ang=50, cap=True, flip=False):
    """Closed loops with equal point counts."""
    m = len(loops[0]); V = np.concatenate([np.asarray(l, float) for l in loops])
    F = [[i*m+j, i*m+(j+1) % m, (i+1)*m+(j+1) % m, (i+1)*m+j] for i in range(len(loops)-1) for j in range(m)]
    if cap:
        F.append(list(range(m))[::-1]); o = (len(loops)-1)*m; F.append([o+j for j in range(m)])
    p.poly(V, F, mat, ang, flip)

# ------------------------------------------------------------------ analytic car surface
def table(knots, sigma, hi=30.0, lo=-3.0, dx=0.01):
    """Knots -> monotone interpolation -> Gaussian smoothing: C-infinity curves without overshoot."""
    k = np.array(knots, float); g = np.arange(lo, hi, dx)
    x, y = k[:, 0], k[:, 1]; h = np.diff(x); d = np.diff(y) / h
    m = np.zeros(len(x)); m[0], m[-1] = d[0] if len(d) else 0, 0
    for i in range(1, len(x) - 1):
        if d[i-1] * d[i] > 0:
            w1, w2 = 2*h[i] + h[i-1], h[i] + 2*h[i-1]; m[i] = (w1 + w2) / (w1/d[i-1] + w2/d[i])
    i = np.clip(np.searchsorted(x, g, side='right') - 1, 0, len(h) - 1); t = np.clip((g - x[i]) / h[i], 0, 1)
    v = ((1+2*t)*(1-t)**2)*y[i] + t*(1-t)**2*h[i]*m[i] + t*t*(3-2*t)*y[i+1] + t*t*(t-1)*h[i]*m[i+1]
    v = np.where(g < x[0], y[0] + (g - x[0]) * m[0], v)
    r = int(4 * sigma / dx); ker = np.exp(-0.5 * (np.arange(-r, r+1) * dx / sigma) ** 2); ker /= ker.sum()
    v = np.convolve(np.pad(v, r, mode='edge'), ker, 'valid'); dv = np.gradient(v, dx)
    def f(s):
        s = np.asarray(s, float); q = np.clip((s - lo) / dx, 0, len(v) - 1.001); j = q.astype(int); t = q - j
        return ((1+2*t)*(1-t)**2)*v[j] + t*(1-t)**2*dx*dv[j] + t*t*(3-2*t)*v[j+1] + t*t*(t-1)*dx*dv[j+1]
    return f

def superr(c, sn, a, bu, nu, bd, nd):
    """Polar radius of a superellipse with separate upper / lower halves."""
    b = np.where(sn >= 0, bu, bd); n = np.where(sn >= 0, nu, nd)
    return (np.abs(c / a) ** n + np.abs(sn / b) ** n) ** (-1 / n)

# constant section: 3.35 m wide, roof 3.58, belly 0.30; the roof shroud (HVAC fairing) reaches 3.98
YC, AW, TOP, BOT, NU, ND = 1.80, 1.675, 3.58, 0.30, 4.0, 4.2
SHA, SHT, SHN = 1.57, 3.98, 2.9
def ss(x): x = np.clip(x, 0, 1); return x*x*x*(x*(6*x - 15) + 10)
class MidSurf:
    z0 = 12.25; tip = False
    ramps = ((1.75, 2.75), (21.75, 22.75))        # the shroud stops short of the car ends
    def shroud(self, s):
        (a, b), (c, d) = self.ramps; return ss((s - a)/(b - a)) * ss((d - s)/(d - c))
    def roof(self, s, c, sn, base):
        h = SHT - YC - .62*(1 - self.shroud(s)); r = superr(c, sn, SHA - .10*(1 - self.shroud(s)), h, SHN, .5, 2); k = .045; m = np.maximum(base, r)
        up = ss((sn - .25) / .35)                 # the walls below the cantrail are untouched
        return base + up * (m + k*np.log(np.exp((base - m)/k) + np.exp((r - m)/k)) - base - k*np.log1p(np.exp(-9.)))
    def radius(self, s, th):
        c, sn = np.cos(th), np.sin(th); return self.roof(np.asarray(s, float), c, sn, superr(c, sn, AW, TOP - YC, NU, YC - BOT, ND))
    def yc(self, s): return np.full(np.shape(s), YC)
    def pos(self, s, th, d=0.0):
        s, th = np.broadcast_arrays(np.asarray(s, float), np.asarray(th, float))
        P = self._p(s, th)
        return P + self.normal(s, th) * np.asarray(d, float)[..., None] if np.any(d) else P
    def _p(self, s, th):
        r = self.radius(s, th)
        return np.stack([r * np.cos(th), self.yc(s) + r * np.sin(th), self.z0 - s], -1)
    def normal(self, s, th):
        s, th = np.broadcast_arrays(np.asarray(s, float), np.asarray(th, float))
        h = np.minimum(1.5e-3, np.maximum(s, 1e-6) * 0.2) if self.tip else 1.5e-3; k = 1e-4
        n = np.cross(self._p(s + h, th) - self._p(s - h, th), self._p(s, th + k) - self._p(s, th - k))
        if self.tip: n = np.where((s < 1e-5)[..., None], np.array([0, 0, 1.0]), n)
        return unit(n)
    def theta(self, y):                          # inverse on the constant section
        t = np.linspace(-HP, HP, 20001); yy = YC + superr(np.cos(t), np.sin(t), AW, TOP-YC, NU, YC-BOT, ND) * np.sin(t)
        return np.interp(y, yy, t)
class PantoSurf(MidSurf):
    ramps = ((1.75, 2.75), (15.6, 16.8))          # longer low roof at the rear: well for the pantograph

class LeadSurf(MidSurf):
    z0 = 13.0; tip = True
    S = 0.16
    ramps = ((8.2, 9.4), (22.75, 23.75))            # the roof fairing begins behind the cab
    yc_ = staticmethod(table([(0, 1.02), (.8, 1.08), (2, 1.28), (3.5, 1.52), (5, 1.70), (6.3, YC)], .3))
    hood_a = staticmethod(table([(0, .80), (1, .89), (2, .99), (4, 1.0)], S))
    hood_t = staticmethod(table([(0, 1.47), (.8, 1.59), (2, 1.80), (4, 2.0)], S))
    hood_b = staticmethod(table([(0, .46), (1, .37), (2, .30), (5, .30)], S))
    can_a = staticmethod(table([(.4, .50), (1.4, .74), (2.4, .94), (3.4, 1.10), (4.4, 1.27), (5.6, 1.45), (7, 1.55)], S))
    can_t = staticmethod(table([(.1, 1.05), (.4, 1.33), (.8, 1.60), (1.6, 2.04), (2.35, 2.42), (3.4, 2.96), (4.3, 3.34), (5.2, 3.53), (6.0, 3.575), (7.0, TOP)], S))
    body_a = staticmethod(table([(.1, .24), (.5, .60), (1.0, .90), (1.7, 1.26), (2.6, 1.53), (3.8, 1.635), (5.0, 1.658), (7.0, 1.664)], S))
    body_t = staticmethod(table([(.1, 1.27), (.8, 1.53), (1.7, 1.82), (2.6, 2.12), (3.6, 2.50), (4.8, 3.02), (6.0, 3.46), (6.9, TOP)], S))
    body_b = staticmethod(table([(.1, .76), (.5, .56), (1.0, .42), (1.8, .32), (2.6, BOT)], .2))
    w_can = staticmethod(table([(4.8, 1), (6.8, 0)], .2))
    LT = 1.55
    def yc(self, s): return self.yc_(s)
    def radius(self, s, th):
        s, th = np.broadcast_arrays(np.asarray(s, float), np.asarray(th, float))
        c, sn, yc = np.cos(th), np.sin(th), self.yc_(s)
        t = np.clip(s / self.LT, 0, 1); tip = np.sqrt(np.maximum(1 - (1 - t) ** 3, 1e-14))
        k = (.075 + .055*np.exp(-((s - 1.0)/.8)**2)) * np.clip(s / .9, 0.02, 1)
        nu = 2.5 + (NU - 2.5) * ss((s - 3.5)/3.2); nd = 3.0 + (ND - 3.0) * ss((s - 1)/3)
        rh = superr(c, sn, self.hood_a(s) * tip, (self.hood_t(s) - yc) * tip, 2.4, (yc - self.hood_b(s)) * tip, 2.6)
        rc = superr(c, sn, self.can_a(s), np.maximum(self.can_t(s) - yc, .1), 2.7, .4, 2)
        rb = superr(c, sn, self.body_a(s), np.maximum(self.body_t(s) - yc, .1), nu, yc - self.body_b(s), nd)
        rs = superr(c, sn, SHA - .10, SHT - YC - .62, SHN, .5, 2)
        wc = np.clip(self.w_can(s), 0, 1); far = ss((s - .02) / .55) + 1e-30; blend = ss((s - 4.8) / 2.0) + 1e-30
        R = np.stack([rh, rc, rb, rs]); W = np.stack([np.broadcast_to(ss((5 - s)/2), s.shape) + 1e-30, wc * far + 1e-30, far, (1 - wc) * blend + 1e-30])
        R = R - np.stack([0*far, *[2.2*(1 - far)]*3])   # the inner forms cannot reach the tip
        m = R.max(0); nose = m + k * np.log((W * np.exp((R - m) / k)).sum(0))
        g = ss((s - 6.0) / 1.2)
        return nose * (1 - g) + g * self.roof(s, c, sn, superr(c, sn, AW, TOP - YC, NU, YC - BOT, ND))

MID, LEAD, PANTO = MidSurf(), LeadSurf(), PantoSurf()

# ------------------------------------------------------------------ shell mesh in parameter space
def rrect(w, h, r, n=4, cx=0., cy=0.):
    """Rounded rectangle, counter-clockwise, starting on the right side of the bottom edge."""
    r = min(r, w/2 - 1e-4, h/2 - 1e-4); out = []
    for sx, sy, a0 in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            out.append((cx + sx * (w/2 - r) + r * math.cos(a), cy + sy * (h/2 - r) + r * math.sin(a)))
    return np.array(out)

class Shell:
    """Half body (x >= 0). Vertices are (s, th, depth); faces are CCW in (s, th), which is outward."""
    def __init__(self, surf):
        self.surf = surf; self.v = []; self.f = []; self.tag = []; self.wall = []
    def vert(self, s, th, d=0.): self.v.append((s, th, d)); return len(self.v) - 1
    def face(self, idx, tag, wall=False): self.f.append(list(idx)); self.tag.append(tag); self.wall.append(wall)
    def grid(self, S, TH, holes=()):
        """holes: (s0, s1, y0, y1, builder); grid lines must exist on the hole borders."""
        S, TH = np.asarray(S), np.asarray(TH); n = len(TH); base = len(self.v)
        for s in S:
            for t in TH: self.v.append((s, t, 0.))
        skip = np.zeros((len(S), n), bool); borders = []
        for (s0, s1, y0, y1, fn) in holes:
            i0, i1 = [int(np.argmin(abs(S - x))) for x in (s0, s1)]
            j0, j1 = [int(np.argmin(abs(TH - self.surf.theta(y)))) for y in (y0, y1)]
            skip[i0:i1, j0:j1] = True; V = lambda i, j: base + i * n + j
            borders.append(([V(i, j0) for i in range(i0, i1)] + [V(i1, j) for j in range(j0, j1)] +
                            [V(i, j1) for i in range(i1, i0, -1)] + [V(i0, j) for j in range(j1, j0, -1)], fn))
        pole = self.surf.tip and S[0] <= 1e-6
        for i in range(len(S) - 1):
            for j in range(n - 1):
                if skip[i, j]: continue
                q = [base+i*n+j, base+(i+1)*n+j, base+(i+1)*n+j+1, base+i*n+j+1]
                self.face([q[0], q[1], q[2]] if pole and i == 0 else q, 'body')
        for b, fn in borders: fn(self, b)
    def loop(self, pts, d):                      # pts in (s, y) on the constant section
        th = self.surf.theta(pts[:, 1]); return [self.vert(s, t, d) for s, t in zip(pts[:, 0], th)]
    def zipper(self, A, B, c, tag):
        """Triangulate the ring between outer loop A and inner loop B: least total diagonal length without folds."""
        W = np.array([1, 1.7]); p = lambda L: np.array([self.v[i][:2] for i in L]) * W; pa, pb = p(A), p(B); n, m = len(A), len(B); best = None
        cr = lambda a, b, c: (b[..., 0]-a[..., 0])*(c[..., 1]-a[..., 1]) - (b[..., 1]-a[..., 1])*(c[..., 0]-a[..., 0])
        for k in np.argsort(((pb - pa[0])**2).sum(1))[:4]:
            PA, PB = pa[np.arange(n+1) % n], pb[(np.arange(m+1) + k) % m]; D = np.sqrt(((PA[:, None] - PB[None])**2).sum(-1))
            fa = np.where(cr(PA[:-1, None], PA[1:, None], PB[None]) < 1e-9, 1e3, 0.); fb = np.where(cr(PA[:, None], PB[None, 1:], PB[None, :-1]) < 1e-9, 1e3, 0.)
            C_ = np.full((n+1, m+1), 1e9); C_[0, 0] = 0; H = np.zeros((n+1, m+1), int)
            for i in range(n+1):
                for j in range(m+1):
                    if i and C_[i-1, j] + fa[i-1, j] + D[i, j] < C_[i, j]: C_[i, j] = C_[i-1, j] + fa[i-1, j] + D[i, j]; H[i, j] = 1
                    if j and C_[i, j-1] + fb[i, j-1] + D[i, j] < C_[i, j]: C_[i, j] = C_[i, j-1] + fb[i, j-1] + D[i, j]; H[i, j] = 2
            if best is None or C_[n, m] < best[0]: best = (C_[n, m], k, H)
        cost, k, H = best; i, j = n, m
        if cost > 1e3: print('  zipper: folded faces near s, th =', np.round(self.v[A[0]][:2], 2))
        while i or j:
            if H[i, j] == 1: self.face([A[i-1], A[i % n], B[(j+k) % m]], tag); i -= 1
            else: self.face([A[i % n], B[(j+k) % m], B[(j-1+k) % m]], tag); j -= 1
    def ring(self, A, B, tag, wall=False):
        for i in range(len(A)): k = (i+1) % len(A); self.face([A[i], A[k], B[k], B[i]], tag, wall)
    def cap(self, L, tag):
        n = len(L); a, b = 0, n - 1              # strip between the two halves of a symmetric loop
        L = L[n//4:] + L[:n//4]
        while b - a > 1:
            self.face([L[a], L[a+1], L[b]] if b - a == 2 else [L[a], L[a+1], L[b-1], L[b]], tag); a += 1; b -= 1
    # -- queries
    def P(self): return np.array(self.v, float)
    def cut(self, fn, tags, level=0.0):
        """Split faces with tag in tags along fn(s, th, pos) = level. Returns the ids on the > side."""
        v = self.P(); pos = self.surf.pos(v[:, 0], v[:, 1]); val = fn(v[:, 0], v[:, 1], pos) - level
        val[np.abs(val) < 1e-7] = 0; tags = set(tags); E = {}
        ids = [i for i, t in enumerate(self.tag) if t in tags and not self.wall[i]]
        for i in ids:
            f = self.f[i]
            for a, b in zip(f, f[1:] + f[:1]):
                if val[a] * val[b] < 0: E[(min(a, b), max(a, b))] = None
        if E:
            K = np.array(list(E)); A, B = v[K[:, 0]], v[K[:, 1]]; lo = np.zeros(len(K)); hi = np.ones(len(K)); vl, vh = val[K[:, 0]], val[K[:, 1]]
            for _ in range(7):                   # Illinois regula falsi on every edge at once
                t = np.clip(lo + (hi - lo) * vl / (vl - vh), lo, hi); q = A + (B - A) * t[:, None]
                w = fn(q[:, 0], q[:, 1], self.surf.pos(q[:, 0], q[:, 1])) - level
                sl = np.sign(w) == np.sign(vl)
                lo, vl, hi, vh = np.where(sl, t, lo), np.where(sl, w, vl/1.6), np.where(sl, hi, t), np.where(sl, vh/1.6, w)
            for (a, b), tt, qq in zip(E, t, q):
                E[(a, b)] = a if tt < .03 else b if tt > .97 else self.vert(*qq)
            for (a, b), e in list(E.items()):
                if e == a: val[a] = 0
                if e == b: val[b] = 0
        val = np.append(val, np.zeros(len(self.v) - len(val))); up = set()
        sel = set(ids)
        for i in range(len(self.f)):
            f = self.f[i]; g = []
            for a, b in zip(f, f[1:] + f[:1]):
                g.append(a); e = E.get((min(a, b), max(a, b)))
                if e is not None and e != a and e != b: g.append(e)
            self.f[i] = g
            if i not in sel: continue
            s = [np.sign(val[k]) for k in g]
            if 1 in s and -1 in s:
                pos_, neg_ = [k for k, q in zip(g, s) if q >= 0], [k for k, q in zip(g, s) if q <= 0]
                if len(neg_) > 2: self.f[i] = neg_
                if len(pos_) > 2:
                    if len(neg_) > 2: self.face(pos_, self.tag[i]); up.add(len(self.f) - 1)
                    else: self.f[i] = pos_; up.add(i)
            elif 1 in s: up.add(i)
        return up
    def region(self, fn, tags, new, lo=None, hi=None):
        """Faces with lo < fn < hi become tag new, with exact borders."""
        tags = set(tags); keep = None
        if lo is not None: keep = self.cut(fn, tags, lo)
        if hi is not None:
            over = self.cut(fn, tags, hi)
            if lo is not None: keep = self.cut(fn, tags, lo)
            else: keep = {i for i, t in enumerate(self.tag) if t in tags and not self.wall[i]}
            keep = keep - over
        for i in keep: self.tag[i] = new
    def drop(self, tag):
        k = [i for i, t in enumerate(self.tag) if t != tag]
        self.f, self.tag, self.wall = [self.f[i] for i in k], [self.tag[i] for i in k], [self.wall[i] for i in k]
    def sink(self, tag, d, wallmat):
        """Move a region to depth d and close the step with walls."""
        ids = [i for i, t in enumerate(self.tag) if t == tag and not self.wall[i]]; E = {}
        for i in ids:
            f = self.f[i]
            for a, b in zip(f, f[1:] + f[:1]): E[(a, b)] = 1
        new = {}
        def m(k):
            if k not in new: new[k] = self.vert(self.v[k][0], self.v[k][1], d)
            return new[k]
        for (a, b) in E:
            if (b, a) not in E:
                if abs(abs(self.v[a][1]) - HP) < 1e-6 and abs(abs(self.v[b][1]) - HP) < 1e-6: continue   # centreline
                self.face([a, b, m(b), m(a)], wallmat, True)
        for i in ids: self.f[i] = [m(k) for k in self.f[i]]
    # -- output
    def tris(self, f, v):
        if len(f) == 3: return [f]
        out, f = [], list(f); X = np.array([(v[k][0], v[k][1] * 1.5) for k in f])
        def q(a, b, c):
            u, w = b - a, c - a; ar = u[0]*w[1] - u[1]*w[0]
            return ar / (u @ u + w @ w + (c - b) @ (c - b) + 1e-15)
        X = list(X)
        while len(f) > 3:
            n = len(f)
            if n == 4:
                e = max((0, 1), key=lambda i: min(q(X[i], X[i+1], X[i+2]), q(X[i], X[i+2], X[(i+3) % 4])))
                out += [[f[e], f[e+1], f[e+2]], [f[e], f[e+2], f[(e+3) % 4]]]; return out
            i = max(range(n), key=lambda i: q(X[i-1], X[i], X[(i+1) % n])); out.append([f[i-1], f[i], f[(i+1) % n]]); del f[i], X[i]
        out.append(f); return out
    def emit(self, part, matmap, inward=False, mirror=True):
        v = self.P(); pos = self.surf.pos(v[:, 0], v[:, 1], v[:, 2]); nor = self.surf.normal(v[:, 0], v[:, 1])
        c = np.abs(np.abs(v[:, 1]) - HP) < 1e-9; pos[c, 0] = 0; nor[c, 0] = 0; nor = unit(nor)
        by = {}
        for f, t, w in zip(self.f, self.tag, self.wall): by.setdefault((matmap.get(t, t), w), []).append(f)
        for (mat, w), F in by.items():
            col = None
            if '|' in mat: mat, g, b = mat.split('|'); col = (1., float(g), float(b), 1.)
            if w:
                sub = Part(); sub.poly(pos, F, mat, 50); V, N, T = sub.V[0], sub.N[0], sub.T[0]
            else:
                T = np.array([t for f in F for t in self.tris(f, self.v)]); V, N = pos, nor
                u = np.unique(T); re = np.zeros(len(V), int); re[u] = np.arange(len(u)); V, N, T = V[u], N[u], re[T]
            if inward: N, T = -N, T[:, ::-1]
            part.raw(V, N, T, mat, col)
            if mirror: part.raw(V * [-1, 1, 1], N * [-1, 1, 1], T[:, ::-1], mat, col)

def lines(base, need, tol):
    """Merge required grid lines into a base set, dropping base lines that come too close."""
    need = np.unique(np.round(need, 6)); base = [b for b in base if np.min(np.abs(need - b)) > tol]
    return np.unique(np.concatenate([base, need]))
def theta_rows(n):
    """Rows spaced by arc length plus turning, so that corners get their share."""
    t = np.linspace(-HP, HP, 4001); P = MID.pos(0., t); ds = np.linalg.norm(np.diff(P, axis=0), axis=1)
    nn = MID.normal(1., t); dn = np.linalg.norm(np.diff(nn, axis=0), axis=1)
    c = np.concatenate([[0], np.cumsum(ds + 0.9 * dn)]); return np.interp(np.linspace(0, c[-1], n + 1), c, t)

# livery heights on the constant section
Y_SK, Y_LN, Y_ST, Y_BL, Y_TOP = .94, 1.515, 1.62, 1.79, 2.94

# ------------------------------------------------------------------ side features (hole builders)
WIN = dict(w=1.50, h=.80, r=.09, y=2.355)            # wide, two seat rows per window
# Vertex colours of glass_dark are data for the window shader (src/world/train.js); red stays the baked light.
#   green: which window. below .6 a saloon window (the value tells the windows apart), .75 a door, .88 the small service window, 1 (the LODs) a plain glow
#   blue:  where the windows stand along the car: fract(z of a window centre / WIN_PITCH). Two seat rows to a window: backs 0.08 m behind the centre and 0.985 m on
WIN_PITCH = 1.97; GLASS_DOOR, GLASS_SERVICE = 'glass_dark|0.75|0', 'glass_dark|0.88|0'
def glass_saloon(i, z): return f'glass_dark|{.06 + .48*((i*.618034 + .37) % 1):.4f}|{(z/WIN_PITCH) % 1:.4f}'
def window(sc, y, w, h, r, n=4, glass='glass_dark'):
    def fn(sh, border):
        # a chamfered reveal that catches the light, a rubber gasket, the pane 15 mm behind the skin
        L = [sh.loop(rrect(w - 2*e, h - 2*e, r - e*.8, n, sc, y), d) for e, d in ((0, 0), (.004, -.002), (.019, -.0135), (.036, -.015))]
        sh.zipper(border, L[0], (sc, MID.theta(y)), 'body'); sh.ring(L[0], L[1], 'body'); sh.ring(L[1], L[2], 'reveal', True)
        sh.ring(L[2], L[3], 'rubber'); sh.cap(L[3], glass)
    m = .045; return (sc - w/2 - m, sc + w/2 + m, y - h/2 - m, y + h/2 + m, fn)
def door(sc, w, y0=1.17, y1=3.12, win=(.36, .84, 2.35), r=.13):
    yc, h = (y0+y1)/2, y1-y0
    def fn(sh, border):
        def q(e, w=w, h=h, r=r):
            o = rrect(w-2*e, h-2*e, r-e*.8, 5, sc, yc); lv = np.array([Y_LN, Y_ST, Y_BL, 1.96, 2.14, 2.33, 2.53, 2.74, Y_TOP]); x = w/2 - e
            return np.concatenate([o[:6], [(sc + x, y) for y in lv], o[6:18], [(sc - x, y) for y in lv[::-1]], o[18:]])
        c = (sc, MID.theta(win[2]))
        A, B, C, D = sh.loop(q(0), 0), sh.loop(q(.002), -.014), sh.loop(q(.014), -.014), sh.loop(q(.017), -.004)
        sh.zipper(border, A, (sc, MID.theta(yc)), 'body'); sh.ring(A, B, 'rubber', True); sh.ring(B, C, 'rubber'); sh.ring(C, D, 'body', True)
        # an intermediate loop keeps the panel on the curved wall
        E_ = sh.loop(q(0, w-.12, h-.12, .09), -.004); sh.ring(D, E_, 'body')
        ww, wh, wy = win; L = [sh.loop(rrect(ww-2*e, wh-2*e, .10-e*.8, 4, sc, wy), d) for e, d in ((0, -.004), (.004, -.006), (.017, -.0165), (.032, -.018))]
        sh.zipper(E_, L[0], c, 'dpanel'); sh.ring(L[0], L[1], 'body'); sh.ring(L[1], L[2], 'reveal', True); sh.ring(L[2], L[3], 'rubber'); sh.cap(L[3], GLASS_DOOR)
    m = .05; return (sc - w/2 - m, sc + w/2 + m, y0 - m, y1 + m, fn)
def door_rows(sh):
    """Horizontal cuts through the door leaves, so that they follow the curved wall and shade like it."""
    for y in (1.96, 2.14, 2.33, 2.53, 2.74): sh.cut(lambda s, t, P, y=y: P[:, 1] - y, ['dpanel'])
    sh.tag = ['body' if t == 'dpanel' else t for t in sh.tag]
def recess(sc, w, y0, y1, r, depth, floor, n=3):
    yc, h = (y0+y1)/2, y1-y0
    def fn(sh, border):
        L = [sh.loop(rrect(w-2*e, h-2*e, r-e*.5, n, sc, yc), d) for e, d in ((0, 0), (.004, -.003), (.007, -depth))]
        sh.zipper(border, L[0], (sc, MID.theta(yc)), 'body'); sh.ring(L[0], L[1], 'body'); sh.ring(L[1], L[2], floor, True); sh.cap(L[2], floor)
    m = .03; return (sc - w/2 - m, sc + w/2 + m, y0 - m, y1 + m, fn)
LOUV = (.43, .80)
def louvre_slats(p, surf, sc, w):
    """Horizontal blades inside a skirt recess."""
    for y in np.linspace(LOUV[0] + .05, LOUV[1] - .05, 5):
        th = MID.theta(np.array([y - .021, y + .021])); s0, s1 = sc - w/2 + .012, sc + w/2 - .012
        a, b = MID.pos(.5, th[0], -.030)[:2], MID.pos(.5, th[1], -.006)[:2]; e = MID.pos(.5, th[1], -.030)[:2]
        for sg in (1, -1):
            V = [(sg*q[0], q[1], surf.z0 - s) for s in (s0, s1) for q in (a, b, e)]
            p.poly(V, [[0, 3, 4, 1], [1, 4, 5, 2]], 'train_grey', 10, flip=sg < 0)

def bogie_bay(p, surf, sb):
    """Dark well around a bogie: the walls start on the cut edge of the skirt, just inside the skin."""
    f = arch((sb,), SKIRT_UP); t = np.linspace(-HP, .3, 1500); S = np.linspace(sb - BAY - .115, sb + BAY + .115, 25); lo, hi = [], []
    for q in S:
        P = surf._p(np.full(1500, float(q)), t); y = max(float(f(q)), .335); i = int(np.argmax(P[:, 1] >= y)); x = P[i, 0] - .010; lo.append((x, y + .003, surf.z0 - q)); hi.append((x, 1.06, surf.z0 - q))
    n = len(S); V = lo + hi + [(-x, y, z) for x, y, z in lo] + [(-x, y, z) for x, y, z in hi]
    F = [[i, i+1, n+i+1, n+i] for i in range(n-1)] + [[2*n+i+1, 2*n+i, 3*n+i, 3*n+i+1] for i in range(n-1)] + [[n+i, n+i+1, 3*n+i+1, 3*n+i] for i in range(n-1)] + [[2*n, 0, n, 3*n], [n-1, 3*n-1, 4*n-1, 2*n-1]]
    p.poly(V, F, 'rubber', 10, flip=True)
BAY = 1.62
def arch(sbs, amount):
    """Height of the skirt edge: rises over the bogies."""
    def f(s):
        w = 0
        for sb in sbs: q = np.clip((BAY + .12 - np.abs(s - sb)) / .30, 0, 1); w = w + q*q*(3 - 2*q)
        return .20 + (amount - .20) * w
    return f

def gangway(p, surf, s0, sgn, TH):
    """All-round bellows from the body end (s0) out to the coupling plane, sgn = direction in s."""
    TH = np.asarray(TH); th = np.concatenate([TH, math.pi - TH[::-1][1:-1]]); m = len(th)
    prof = [(0, 0), (.004, -.006), (.004, -.055)] + [(.03 + i*.0275, -.055 if i % 2 else -.10) for i in range(8)] + [(.25, -.06), (.25, -.45)]
    base = MID.pos(0.5, np.where(th > HP, math.pi - th, th)); nn = MID.normal(.5, np.where(th > HP, math.pi - th, th))
    fl = np.where(th > HP, -1, 1)[:, None]; base = base * np.hstack([fl, fl*0+1, fl*0]); nn = nn * np.hstack([fl, fl*0+1, fl*0])
    loops = []
    for ds, d in prof:
        q = base + nn * d; q[:, 1] = np.maximum(q[:, 1], .302); q[:, 2] = surf.z0 - (s0 + sgn*ds); loops.append(q)
    loft(p, loops[:3], 'rubber', 30, cap=False, flip=sgn > 0); loft(p, loops[2:], 'rubber', 60, cap=False, flip=sgn > 0)
    o = loops[-1]
    p.poly(o, [[i, i+1, (m-1-i) % m, (m-i) % m] for i in range(0, m//2)], 'rubber', 10, flip=sgn > 0)
    z = surf.z0 - s0; p.col = (.55, .55, .57)     # under the bellows: half a drawbar with its pin housing, and jumper cables that sag to the next car
    tube(p, [(0, .50, z + sgn*.55), (0, .50, z - sgn*.25)], .075, 'train_grey', 8); pbox(p, (0, .50, z + sgn*.30), (.34, .26, .30), 'train_grey'); p.col = None
    for sx in (-.42, .42):
        tube(p, [(sx, .36, z + sgn*.30), (sx, .27, z + sgn*.05), (sx*.96, .215, z - sgn*.14), (sx*.94, .20, z - sgn*.25)], .024, 'rubber', 6, caps=False)

LIV = ('green', 'belt', 'stripe', 'line', 'white', 'skirt', 'belly')
MAP = {'green': 'train_green', 'belt': 'accent', 'stripe': 'train_stripe', 'line': 'accent', 'white': 'train_white', 'skirt': 'train_grey', 'belly': 'rubber',
       'seam': 'rubber', 'gasket': 'rubber', 'glassw': 'glass_dark', 'glassc': 'glass_cab', 'eye': 'glass_cab', 'duct': 'rubber', 'reveal': 'train_grey', 'walk': 'train_roof', 'grille': 'rubber'}
# (heights are defined above) livery on the constant section: skirt | cream | black line | saffron pinstripe | black belt | saffron
const = lambda v: (lambda s: np.asarray(s, float)*0 + v)
def livery(sh, ln=const(Y_LN), st=const(Y_ST), bl=const(Y_BL), top=const(Y_TOP), sk=const(Y_SK), gap=None, bly=const(.335)):
    F = [('green', top), ('belt', bl), ('stripe', st), ('line', ln), ('white', sk), ('skirt', bly)]
    if gap: F.insert(2, ('white', gap))
    for name, y in F: sh.region(lambda s, t, P, y=y: P[:, 1] - y(s), ['body'], name, lo=0.)
    for i, t in enumerate(sh.tag):
        if t != 'body': continue
        sh.tag[i] = 'belly'
        if sh.wall[i]:                           # panel edges take the colour of the wall at that height
            k = np.mean([sh.v[a][:2] for a in sh.f[i]], axis=0); y = sh.surf.pos(k[0], k[1])[1]
            sh.tag[i] = next((n for n, f in F if y > f(k[0])), 'belly')
def panel_seams(sh, xs, y0, y1, tags, w=.004):
    """Vertical hairline joints between body panels."""
    for x in xs:
        sh.region(lambda s, t, P: np.maximum(np.abs(s - x) - w, np.maximum(y0 - P[:, 1], P[:, 1] - y1)), tags, 'seam', hi=0.)
def shroud_ducts(sh, surf):
    """Dark air intake in each sloping end of the roof shroud."""
    for a, b in surf.ramps:
        if a < 0: continue
        m = (a + b)/2; f = lambda s, t, P: np.maximum(np.abs(P[:, 0]) - .50 + .3*np.abs(s - m)**2, np.abs(s - m) - .17)
        sh.region(f, ['green'], 'duct', hi=0.); sh.sink('duct', -.09, 'rubber')

# ------------------------------------------------------------------ what breaks up the skin: laid on the body, never cut into it
def ribbon(p, surf, S, TH, w, mat, d=.002, col=None, mirror=True):
    """A flat strip w wide that follows the body through the points (s, th), d above the skin: joints, gutters, trims, slats."""
    S, TH = np.broadcast_arrays(np.asarray(S, float), np.asarray(TH, float)); P = surf.pos(S, TH, np.full(S.shape, float(d))); N = surf.normal(S, TH)
    b = unit(np.cross(N, unit(np.gradient(P, axis=0)))); n = len(P); V = np.concatenate([P + b*w/2, P - b*w/2]); NN = np.concatenate([N, N])
    T = np.array([t for i in range(n - 1) for t in ((i, i+1, n+i+1), (i, n+i+1, n+i))])
    if np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]]) @ N[0] < 0: T = T[:, ::-1]
    p.raw(V, NN, T, mat, col)
    if mirror: p.raw(V*[-1, 1, 1], NN*[-1, 1, 1], T[:, ::-1], mat, col)
def th_x(surf, s, x):
    """Polar angle on the roof where the half width is x."""
    t = np.linspace(.35, HP, 1500); P = surf._p(np.full(1500, float(s)), t); return np.interp(x, P[::-1, 0], t[::-1])
def outline(p, surf, s0, s1, y0, y1, w=.005, mat='rubber', r=.03, d=.002, col=None):
    """The joint round a hatch on the side wall."""
    q = rrect(s1 - s0, y1 - y0, r, 2, (s0 + s1)/2, (y0 + y1)/2); q = np.concatenate([q, q[:1]]); ribbon(p, surf, q[:, 0], MID.theta(q[:, 1]), w, mat, d, col)
def patch(p, surf, s0, s1, y0, y1, mat, d=.002, col=None, n=2):
    """A small panel on the side wall."""
    y = np.linspace(y0, y1, n); ribbon(p, surf, np.full(n, (s0 + s1)/2), MID.theta(y), s1 - s0, mat, d, col)
GLASS_SIGN = lambda z: f'|0.66|{(z/WIN_PITCH) % 1:.4f}'
def door_kit(p, surf, sc, sign):
    """Rain gutter over a door, a grab handle let into the leaf, the step plate, and beside it the destination display (sign: which side of the door)."""
    q = np.array([(sc - .53, 2.975), (sc - .53, 3.10), (sc - .50, 3.165), (sc - .43, 3.19), (sc + .43, 3.19), (sc + .50, 3.165), (sc + .53, 3.10), (sc + .53, 2.975)])
    ribbon(p, surf, q[:, 0], MID.theta(q[:, 1]), .016, 'train_green', .006, (.55, .55, .55))
    for sg in (1, -1):
        x = float(surf.pos(sc, MID.theta(1.165))[0]); box(p, (sg*(x + .004), 1.150, surf.z0 - sc), (.05, .028, .94), 'steel', .008)               # step plate
        patch(p, surf, sc + .29, sc + .35, 1.93, 2.15, 'rubber', -.0025)                                                                          # handle pocket
    for sg in (1, -1):
        x = float(surf.pos(sc + .32, MID.theta(2.04))[0]); cyl(p, (sg*(x + .004), 2.04, surf.z0 - sc - .32), .008, .17, 'Y', 'steel', 6, .002)
    s0 = sc + sign*1.07; z = surf.z0 - s0                                                                                                         # display: 0.60 x 0.19 m of dark glass in a thin frame
    patch(p, surf, s0 - .318, s0 + .318, 2.507, 2.733, 'train_grey', .0015, (.30, .30, .30)); patch(p, surf, s0 - .30, s0 + .30, 2.525, 2.715, 'glass_dark', .003, (1., .66, (z/WIN_PITCH) % 1, 1.))
    outline(p, surf, sc - sign*.785 - .165, sc - sign*.785 + .165, 1.24, 1.50, .005)                                                                              # a service hatch low beside the door
def roof_kit(sh, surf, s0, s1, units):
    """Cut into the roof: an anti-slip walkway along the middle and the intake grilles of the air-conditioning units (units: their centres)."""
    for sc in units:
        f = lambda s, t, P, sc=sc: np.maximum(np.maximum(np.abs(s - sc) - 1.15, np.abs(np.abs(P[:, 0]) - .74) - .30), 3.3 - P[:, 1])
        sh.region(f, ['green'], 'grille', hi=0.)
    sh.sink('grille', -.035, 'rubber')
    sh.region(lambda s, t, P: np.maximum(np.maximum(np.abs(P[:, 0]) - .34, 3.3 - P[:, 1]), np.maximum(s0 - s, s - s1)), ['green'], 'walk', hi=0.)
def roof_trim(p, surf, units, hatches=(), pucks=(), fins=()):
    """Laid on the roof: slats over the intakes, hatch joints, aerials."""
    for sc in units:
        for a in np.arange(sc - 1.07, sc + 1.08, .153):
            x = np.linspace(.46, 1.02, 4); ribbon(p, surf, np.full(4, a), [th_x(surf, a, v) for v in x], .085, 'train_roof', -.006)
        for a in (sc - 1.19, sc + 1.19):                                                                                                         # the unit's cover: a joint across the roof at each end
            x = np.linspace(.36, 1.25, 6); ribbon(p, surf, np.full(6, a), [th_x(surf, a, v) for v in x], .006, 'rubber', .002)
    for a, b in hatches:                                                                                                                         # square hatches beside the walkway
        q = rrect(b - a, .46, .04, 2, (a + b)/2, .74); q = np.concatenate([q, q[:1]]); ribbon(p, surf, q[:, 0], [th_x(surf, u, v) for u, v in q], .006, 'rubber', .002)
    for a in pucks:                                                                                                                              # low radio domes
        y = float(surf.pos(a, HP)[1]); lathe(p, [(-.01, .0), (-.01, .15), (.035, .14), (.06, .09), (.068, 0)][::-1], (0, y, surf.z0 - a), 'Y', 'roof_white', 10, 50)
    for a in fins:                                                                                                                               # blade aerials
        y = float(surf.pos(a, HP)[1]) - .01; z = surf.z0 - a
        L = [[(x*k, y + h, z + c - b*u) for x, u in ((0, -1), (.022, -.2), (0, 1), (-.022, -.2))] for h, k, b, c in ((0, 1, .11, 0), (.10, .8, .085, -.02), (.19, .5, .05, -.05), (.215, .2, .02, -.065))]
        loft(p, L, 'train_grey', 40)

# ------------------------------------------------------------------ mid car
MID_WIN = [(4.30, .52)] + [(5.95 + i*1.97, 1.50) for i in range(7)]
MID_DOOR = (1.12, 23.38)
MID_BOG = (3.50, 21.00)
MID_LOUV = [(6.1, 1.2), (7.6, 1.2), (9.9, 1.7), (12.25, 1.7), (14.6, 1.7), (16.9, 1.2), (18.4, .9)]
def side_holes(wins, doors, louv, z0):
    return [window(s, WIN['y'], w, WIN['h'], WIN['r'] if w > 1 else .13, glass=glass_saloon(i, z0 - s) if w > 1 else GLASS_SERVICE) for i, (s, w) in enumerate(wins)] + [door(s, .92) for s in doors] + \
           [recess(s, w, *LOUV, .03, .034, 'train_grey') for s, w in louv]
def bay_lines(bogs): return [b + d for b in bogs for d in (-BAY-.12, -BAY+.03, -BAY+.18, BAY-.18, BAY-.03, BAY+.12)]
SKIRT_UP = .60
def build_mid(surf=MID, panto=False):
    p = Part(); sh = Shell(surf); H = side_holes(MID_WIN, MID_DOOR, MID_LOUV, surf.z0)
    r = [x for a, b in surf.ramps for x in np.linspace(a, b, 8)]
    need_s = [0, 24.5] + [x for h in H for x in h[:2]] + bay_lines(MID_BOG)
    need_t = [-HP, HP] + [float(MID.theta(y)) for h in H for y in h[2:4]]
    S = lines(np.linspace(0, 24.5, 15), list(need_s), .2); S = lines(S, r, .0); S = np.array([x for i, x in enumerate(S) if i == 0 or x - S[i-1] > 1e-4])
    TH = lines(theta_rows(28), need_t, .035); sh.grid(S, TH, H)
    door_rows(sh); f = arch(MID_BOG, SKIRT_UP); sh.region(lambda s, t, P: P[:, 1] - f(s), ['body'], 'bay', hi=0.); sh.sink('bay', -.05, 'rubber'); sh.drop('bay')
    livery(sh); shroud_ducts(sh, surf); units = (7.6, 17.3) if not panto else (7.6,); roof_kit(sh, surf, .35, 24.15, units)
    panel_seams(sh, (5.35, 8.75, 11.05, 13.45, 15.95, 19.1), .34, Y_SK, ['skirt'])
    sh.sink('seam', -.008, 'rubber')
    sh.emit(p, MAP)
    for s, w in MID_LOUV: louvre_slats(p, surf, s, w)
    for b in MID_BOG: bogie_bay(p, surf, b); bogie_cover(p, surf, b)
    for sc, sign in zip(MID_DOOR, (1, -1)): door_kit(p, surf, sc, sign)
    roof_trim(p, surf, units, hatches=((11.2, 11.9), (13.0, 13.7)) if not panto else ((11.2, 11.9),), pucks=(4.1,))
    S_ = np.linspace(.3, 24.2, 25); ribbon(p, surf, S_, np.full(25, float(MID.theta(3.045))), .014, 'train_green', .005, (.62, .62, .62))          # rain strip along the cantrail
    gangway(p, surf, 0, -1, TH); gangway(p, surf, 24.5, 1, TH)
    if panto: pantograph(p, surf.z0 - PANTO_S)
    return p

# ------------------------------------------------------------------ driving car
LEAD_BOG = (5.10, 22.40)
LEAD_DOOR = (8.10, 24.70)
LEAD_WIN = [(9.80, .52)] + [(11.30 + i*1.97, 1.50) for i in range(6)]
LEAD_LOUV = [(7.75, 1.2), (9.6, 1.5), (11.8, 1.7), (14.2, 1.7), (16.6, 1.7), (18.6, 1.2)]
T_ = lambda k, sg=.18: table(k, sg)
EC, EL = 2.04, 1.0                                 # lamp housing: centre and half length along s
def eye_mid(u): return 1.70 + .355*u - .045*u*u
def eye_half(u): return .108*np.maximum(1 - np.abs(u)**1.8, 0)**.9*(1 + .25*u)
_us = np.linspace(-1, 1, 14)                      # the pinstripe follows the upper lid of the lamp, then sweeps back to the wall
_lid = [(EC + EL*u, float(eye_mid(u) + eye_half(u)/1.35 + .016)) for u in _us]
y_mid = T_([(.7, 1.10)] + [q for q in _lid if q[0] < 2.82] + [(3.15, 2.015), (3.7, 1.905), (4.4, 1.765), (5.4, 1.665), (6.8, Y_ST)], .07)   # lower edge of the pinstripe
h_str = T_([(1.0, 0), (1.15, .0), (1.6, .020), (2.1, .034), (2.6, .056), (3.2, .092), (4.4, .140), (6.2, Y_BL - Y_ST)], .10)
h_lin = T_([(2.6, 0), (3.05, 0), (3.6, .055), (4.8, .095), (6.2, Y_ST - Y_LN)], .10)
_mask = T_([(1.9, 2.40), (2.3, 2.385), (2.65, 2.32), (3.0, 2.19), (3.3, 2.05), (3.7, 1.80)], .10)
y_bel = lambda s: np.maximum(np.where(np.asarray(s) < 3.9, _mask(s), 0), y_mid(s) + h_str(s))     # lower edge of the black mask
y_top = T_([(3.6, 4.9), (4.4, 4.25), (5.0, 3.80), (5.7, 3.35), (6.4, 3.05), (7.1, 2.95), (7.6, Y_TOP)], .16)
y_skt = T_([(1.6, -.4), (2.6, .18), (3.4, .58), (4.4, .86), (5.4, Y_SK)], .2)
y_bly = T_([(2.4, -.5), (3.1, .1), (3.7, .335)], .1)
def ws_field(s, t, P):
    """Windscreen: a rounded trapezoid seen in plan, its lower edge bowed forward. < 0 inside."""
    x = np.abs(P[:, 0]); w = np.maximum(.90 - .17*(s - 2.6)/1.5, .3); c = 3.22 + .30*(x/.9)**2
    return ((x/w)**4.5 + (np.abs(s - c)/.70)**4.5)**(1/4.5) - 1
def eye_field(s, t, P):
    """Lamp housing: a pointed almond that rises backwards; the pinstripe follows its upper lid."""
    u = (s - EC)/EL
    return np.where(np.abs(u) < 1, np.where(P[:, 1] > eye_mid(u), 1.35, 1.)*np.abs(P[:, 1] - eye_mid(u)) - eye_half(u), np.hypot((np.abs(u) - 1)*EL, P[:, 1] - eye_mid(np.clip(u, -1, 1)))) + np.where(P[:, 0] < .3, 1., 0.)
def cabwin_field(s, t, P):
    y = P[:, 1]; a = (y - 2.42)/.36; L = 4.86 + .17*a; h = .25 - .055*a
    return ((np.abs(s - L)/h)**5 + np.abs(a)**5)**.2 - 1
def hatch_field(s, t, P): return ((s/.60)**5 + (np.abs(P[:, 1] - 1.00)/.475)**5)**.2 - 1
def lead_stations(n):
    """Even spacing along the nose surface, not along the axis, so the tip is not starved or pinched."""
    s = np.concatenate([[0], np.geomspace(1e-5, 7.4, 6000)]); arc = 0
    for th in (HP*.999, 0.0, -.6): P = LEAD._p(s, np.full(len(s), th)); arc = arc + np.linalg.norm(np.diff(P, axis=0), axis=1)/3
    dens = 1 / np.interp(s[1:], [0, .5, 1.5, 4, 7.4], [.045, .055, .065, .075, .16])
    c = np.concatenate([[0], np.cumsum(arc * dens)]); return np.interp(np.linspace(0, c[-1], n + 1), c, s)
def build_lead():
    p = Part(); sh = Shell(LEAD); H = side_holes(LEAD_WIN, LEAD_DOOR, LEAD_LOUV[1:], LEAD.z0)
    need_s = [25.75] + [x for h in H for x in h[:2]] + bay_lines(LEAD_BOG[1:])
    need_t = [-HP, HP] + [float(MID.theta(y)) for h in H for y in h[2:4]]
    S = lines(np.concatenate([lead_stations(112), np.linspace(7.4, 25.75, 12)[1:]]), need_s, .10)
    S = lines(S, np.linspace(*LEAD.ramps[1], 8), .0); S = np.array([x for i, x in enumerate(S) if i == 0 or x - S[i-1] > 1e-6])
    TH = lines(theta_rows(62), need_t, .014); sh.grid(S, TH, H)
    door_rows(sh); f = arch(LEAD_BOG, SKIRT_UP); sh.region(lambda s, t, P: P[:, 1] - f(s), ['body'], 'bay', hi=0.); sh.sink('bay', -.05, 'rubber'); sh.drop('bay')
    livery(sh, lambda s: y_mid(s) - h_lin(s), y_mid, y_bel, y_top, lambda s: np.maximum(y_skt(s), y_bly(s)), lambda s: y_mid(s) + h_str(s), y_bly); shroud_ducts(sh, LEAD)
    units = (12.4, 19.6); roof_kit(sh, LEAD, 9.55, 25.4, units)
    G = ['belt', 'line', 'stripe', 'white']
    sh.region(ws_field, ['belt'], 'gasket', hi=0.); sh.region(ws_field, ['gasket'], 'glassc', hi=-.028)
    sh.region(cabwin_field, ['belt'], 'gasket', hi=0.); sh.region(cabwin_field, ['gasket'], 'glassc', hi=-.07)
    sh.region(eye_field, G, 'gasket', hi=0.); sh.region(eye_field, ['gasket'], 'eye', hi=-.012)
    sh.sink('gasket', -.008, 'rubber'); sh.sink('glassc', -.003, 'rubber'); sh.sink('eye', -.004, 'rubber')
    sh.region(hatch_field, ['white', 'skirt', 'belly'], 'seam', lo=-.005, hi=.005)
    sh.region(lambda s, t, P: np.maximum(P[:, 0] - .003, hatch_field(s, t, P)), ['white', 'skirt', 'belly'], 'seam', hi=-.003)
    panel_seams(sh, (6.55,), Y_SK, 4.2, ['green', 'belt', 'line', 'stripe', 'white']); panel_seams(sh, (3.05,), .75, 1.92, ['white'])
    panel_seams(sh, (8.75, 10.65, 13.0, 15.4, 17.75, 20.1), .34, Y_SK, ['skirt'])
    sh.sink('seam', -.005, 'rubber')
    sh.emit(p, MAP)
    for s, w in LEAD_LOUV[1:]: louvre_slats(p, LEAD, s, w)
    for b in LEAD_BOG: bogie_bay(p, LEAD, b); bogie_cover(p, LEAD, b)
    for sc, sign in zip(LEAD_DOOR, (1, -1)): door_kit(p, LEAD, sc, sign)
    roof_trim(p, LEAD, units, hatches=((15.6, 16.3),), pucks=(10.6,), fins=(7.25, 7.8)); deflector(p)
    S_ = np.linspace(7.9, 25.45, 19); ribbon(p, LEAD, S_, np.full(19, float(MID.theta(3.045))), .014, 'train_green', .005, (.62, .62, .62))
    gangway(p, LEAD, 25.75, 1, TH[::2] if len(TH) % 2 else np.append(TH[::2], TH[-1])); lamps(p); wipers(p)
    return p
def deflector(p):
    """Obstacle deflector: a dark plough under the nose, round in plan, that runs back to the cover of the first bogie."""
    s0, D, W = 1.30, 2.06, 1.33; A = np.radians(np.linspace(-90, 90, 25)); t = np.linspace(-HP, -.15, 600); top, bot = [], []
    for a in A:
        s = s0 + D*(1 - math.cos(a)); x = W*abs(math.sin(a)); P = LEAD._p(np.full(600, s), t); i = int(np.argmin(np.abs(P[:, 0] - x))) if x < P[:, 0].max() else int(np.argmax(P[:, 0]))
        y = max(float(P[i, 1]) + .03, .33); top.append((math.copysign(min(x, P[i, 0] + .01), a), y, LEAD.z0 - s)); bot.append((W*.94*math.sin(a), .165, LEAD.z0 - s - .07*math.cos(a)))
    n = len(A); mid = [((a[0] + b[0])/2*1.02, (a[1] + b[1])/2, (a[2] + b[2])/2 + .02*math.cos(q)) for a, b, q in zip(top, bot, A)]
    p.col = (.55, .55, .56); p.poly(top + mid + bot, [[i*n + j, i*n + j + 1, (i+1)*n + j + 1, (i+1)*n + j] for i in range(2) for j in range(n-1)], 'train_grey', 50, flip=True)
    p.col = None; p.poly(bot + [(x*.8, y + .04, z - .12) for x, y, z in bot], [[j, j+1, n+j+1, n+j] for j in range(n-1)], 'rubber', 50, flip=True)                 # a lip turned under
def nose_theta(s, y):
    """Polar angle on the nose at height y, upper half."""
    t = np.linspace(-.4, HP, 4000); P = LEAD._p(np.full(4000, float(s)), t); i = np.argmax(P[:, 1] >= y); return t[i]
def lamps(p):
    """LED projectors (light_head) and, as light_tail, the marker strip along the lower lid with a marker lamp, inside the almond housings.
    The engine lights them by the end of the train: projectors and a white strip in front, a red strip behind."""
    def disc(s0, dy, r, mat):
        t0 = nose_theta(s0, eye_mid((s0 - EC)/EL) + dy); C0, n = LEAD.pos(s0, t0), LEAD.normal(s0, t0)
        a = unit(np.cross([0, 1, 0], n)); b = np.cross(n, a)
        for sg in (1, -1):
            F = np.array([sg, 1, 1]); A = np.linspace(0, 2*math.pi, 20, endpoint=False); ring = lambda q, d: (C0 + n*d + np.outer(np.cos(A), a)*q + np.outer(np.sin(A), b)*q)*F
            L = [ring(r*1.28, -.02), ring(r*1.28, .003), ring(r*1.12, .009), ring(r*1.0, .001)]
            loft(p, L, 'steel', 40, cap=False, flip=sg < 0); p.poly(ring(r, .002), [list(range(20))], mat, 10, flip=sg < 0)
    disc(2.20, .022, .050, 'light_head'); disc(1.93, .018, .037, 'light_head'); disc(2.46, .026, .028, 'light_tail')
    for sg in (1, -1):                           # running light along the lower lid
        s = np.linspace(1.42, 2.66, 16); u = (s - EC)/EL; y = eye_mid(u) - eye_half(u)*.62
        q = np.array([LEAD.pos(a, nose_theta(a, b), np.array(.003)) for a, b in zip(s, y)])*[sg, 1, 1]; tube(p, q, .0055, 'light_tail', 6)
def on_nose(x, s, d=0.):
    """Point on the upper nose with lateral position x."""
    t = np.linspace(.2, HP, 3000); P = LEAD._p(np.full(3000, float(s)), t); i = np.argmin(np.abs(P[:, 0] - abs(x))); q = LEAD.pos(s, t[i], np.array(d)); q[0] *= 1 if x >= 0 else -1; return q
def wipers(p):
    for sg in (1, -1):
        arm = [on_nose(sg*(.12 + .28*a), 2.52 + .62*a, .035 - .012*a) for a in np.linspace(0, 1, 7)]; tube(p, arm, .010, 'rubber', 6)
        bl = [on_nose(sg*(.36 + .10*a), 2.72 + .92*a, .012) for a in np.linspace(0, 1, 9)]; tube(p, bl, .010, 'rubber', 6)
        cyl(p, arm[0] + [0, -.01, 0], .032, .05, 'Y', 'rubber', 12)


# ------------------------------------------------------------------ pantograph (low-noise single arm, contact height 5.0 m)
PANTO_S = 19.9
def ribbed(p, c, r, h, n=4):
    pr = [(0, 0), (0, r*.62)]
    for i in range(n): y = h*(i + .5)/n; pr += [(y - h*.36/n, r*.62), (y, r), (y + h*.12/n, r), (y + h*.36/n, r*.62)]
    lathe(p, pr + [(h, r*.62), (h, 0)], c, 'Y', 'train_grey', 8, 60)
def pantograph(p, z, lod=False):
    g, st, rb = 'train_grey', 'steel', 'rubber'; roof = 3.575; seg = 6 if lod else 12
    for sx in (-1, 1):                           # noise shields: thin lofted plates that stand on the cantrail
        L = []; nz = 9 if lod else 29
        for u in np.linspace(-1, 1, nz):
            zz = z + 3.0*u; h = .92*float(ss((1 - abs(u))/.34))**.8 + .01; y0 = 3.30; pts = []
            for y, t in ((0, .035), (h*.55, .034), (h - .02, .026), (h, .010)): pts.append((1.335 - .055*(y + .08*y*y) + t, y0 + .08 + y, zz))
            for y, t in ((h, .010), (h - .02, .026), (h*.55, .034), (0, .035)): pts.append((1.335 - .055*(y + .08*y*y) - t, y0 + .08 + y, zz))
            L.append([(sx*a, b, c) for a, b, c in pts])
        loft(p, L, 'train_green', 40, cap=False, flip=sx < 0)
    if not lod:
        for dx in (-.42, .42):
            for dz in (-.55, .55): ribbed(p, (dx, roof - .02, z + dz), .075, .27)
    for dx in (-.42, .42): box(p, (dx, 3.865, z), (.09, .07, 1.42), g, .012)
    for dz in (-.55, .55): box(p, (0, 3.865, z + dz), (.93, .06, .10), g, .012)
    A, K, H = np.array([0, 3.96, z + .42]), np.array([0, 4.40, z - .72]), np.array([0, 4.865, z + .34])
    cyl(p, A, .085, .42, 'X', g, seg); cyl(p, K, .062, .24, 'X', g, seg)
    tube(p, [A, A*.5 + K*.5, K], [.068, .062, .052], g, seg); tube(p, [K, K*.5 + H*.5, H], [.044, .038, .030], g, seg)
    if not lod:
        tube(p, [A + [0, -.05, -.30], K + [0, -.055, .10]], .016, st, 6); tube(p, [K + [.0, .07, .0], H + [0, -.03, -.10]], .010, st, 6)
        box(p, (0, 3.90, z + .10), (.20, .13, .55), g, .02); cyl(p, (.26, 3.93, z - .12), .05, .62, 'Z', st, 12)
        tube(p, [(.42, 3.80, z - .55), (.46, 3.70, z - .9), (.46, 3.64, z - 1.4), (.46, 3.61, z - 2.6)], .026, rb, 8)
    cyl(p, H, .035, .50, 'X', g, seg)
    for dz in (-.17, .17):
        c = H + [0, .083, dz]; box(p, c + [0, .035, 0], (1.20, .034, .052), st, .006); box(p, c + [0, .002, 0], (1.16, .034, .062), g, .008)
        for sx in (-1, 1):
            if not lod: box(p, H + [sx*.30, .045, dz/2], (.035, .05, abs(dz) + .05), g, .006)
            t = np.linspace(0, 1, 4 if lod else 9); tube(p, [(sx*(.58 + .38*a), c[1] + .034 - .30*a**2.1, c[2]*(1) + (-dz*.25)*a) for a in t], .017, g, 6)

# ------------------------------------------------------------------ bogie: wheelbase 2.5 m, gauge 1.435 m
# Covers on the car body hide all but the lowest 0.28 m, so the bogie is drawn for what can be seen: from the side a sliver of wheel,
# from low down and from the ends the frame, axles and motors.
WR, WB = .43, 2.5
def pbox(p, c, size, mat):
    """Plain box, 12 triangles, for parts seen only in passing."""
    h = np.asarray(size, float)/2; c = np.asarray(c, float)
    for ax in range(3):
        for sg in (-1, 1):
            a1, a2 = (ax + 1) % 3, (ax + 2) % 3; q = []
            for u, w in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                v = np.zeros(3); v[ax] = sg*h[ax]; v[a1] = u*h[a1]; v[a2] = w*h[a2]; q.append(c + v)
            n = np.zeros(3); n[ax] = sg; p.raw(q, [n]*4, [(0, 1, 2), (0, 2, 3)] if sg > 0 else [(0, 2, 1), (0, 3, 2)], mat)
DARK, TREAD, RIM = (.20, .20, .21), (1.25, 1.25, 1.27), (.42, .42, .44)       # tints of 'steel': a wheel is dark, its running surface polished
def wheel(sx, seg=24):
    """Origin on the axle; the tread touches the rail head, the flange runs inside the gauge. One material: the shades are vertex colours."""
    x0 = .680                                    # back-to-back 1.360
    prof = [(0, .0, DARK), (0, WR + .026, RIM), (.012, WR + .028, RIM), (.030, WR + .004, TREAD), (.132, WR - .003, TREAD), (.137, WR - .010, RIM), (.137, .368, RIM),
            (.100, .350, DARK), (.100, .335, RIM), (.108, .330, RIM), (.108, .215, RIM), (.100, .210, DARK), (.150, .175, DARK), (.150, .0, DARK)]
    A = np.linspace(0, 2*math.pi, seg + 1); p = Part()
    for (a0, r0, c0), (a1, r1, c1) in zip(prof, prof[1:]):          # one band at a time, so that each band owns its colours
        disc = c0 is RIM and c1 is RIM and r0 < .34 and r1 < .34 and abs(r0 - r1) > .05
        n = unit(np.array([(r0 - r1)*sx, a1 - a0]))*(1 if sx > 0 else 1); V, N, K, T = [], [], [], []
        for j in range(seg):
            k = 1.0 if not disc else (1.0 if (j*4//seg) % 2 else .60)          # the brake disc in four sectors: the turning shows
            for t in (A[j], A[j+1]):
                for a, r, c in ((a0, r0, c0), (a1, r1, c1)):
                    V.append((sx*(x0 + a), r*math.cos(t), r*math.sin(t))); N.append((n[0], n[1]*math.cos(t), n[1]*math.sin(t))); K.append(np.array(c)*k)
            o = 4*j; T += [(o, o+2, o+3), (o, o+3, o+1)] if sx > 0 else [(o, o+3, o+2), (o, o+1, o+3)]
        p.raw(V, N, T, 'steel', np.array(K))
    return p
def bogie():
    p = Part(); g = 'train_grey'; p.col = (.62, .62, .64)             # road dirt: nothing under the floor stays clean
    for sx in (-1, 1):
        L = []                                   # side beam: box section, dropped between the axles
        for z in (-1.60, -1.30, -.80, -.42, .42, .80, 1.30, 1.60):
            a = abs(z); q = ss((a - .42)/.5); y = .56 + .15*q; h = .115 - .025*q - .05*ss((a - 1.35)/.3); L.append([(sx*1.0 + b, y + c, z) for b, c in rrect(.20, 2*h, .035, 1)])
        loft(p, L, g, 40)
        for z in (-WB/2, WB/2):
            box(p, (sx*1.02, WR, z), (.26, .28, .36), g, .035); cyl(p, (sx*1.16, WR, z), .115, .04, 'X', g, 10)        # axle box and its cover
            pbox(p, (sx*1.02, .66, z), (.18, .16, .50), 'rubber')                                                    # primary springs, as one dark block
            pbox(p, (sx*.755, .60, z*.60), (.10, .16, .26), g)                                                       # caliper
        cyl(p, (sx*1.0, .78, 0), .26, .18, 'Y', 'rubber', 12)                                                        # air spring
    for z in (-.30, .30): tube(p, [(-1.0, .56, z), (1.0, .56, z)], .095, g, 8, caps=False)
    for z in (-WB/2, WB/2): tube(p, [(-.70, WR, z), (.70, WR, z)], .086, g, 8, caps=False)                           # axles
    pbox(p, (0, .60, 0), (.34, .24, .46), g)
    for sz in (-1, 1):                           # motors and gear cases
        box(p, (sz*.10, .50, sz*.66), (.56, .40, .40), g, .06); cyl(p, (-sz*.36, WR, sz*WB/2), .25, .14, 'X', g, 12)
        for sx in (-1, 1): box(p, (sx*.86, .13, sz*(WB/2 + .52)), (.06, .16, .05), g, .01)                           # guard irons ahead of the wheels
    p.col = None
    return p
def bogie_lod():
    """The same bogie for the middle distance: no wheel turns there."""
    p = Part(); g = 'train_grey'; p.col = (.62, .62, .64)
    for sx in (-1, 1):
        pbox(p, (sx*1.0, .62, 0), (.20, .20, 3.2), g)
        for z in (-WB/2, WB/2): pbox(p, (sx*1.02, WR, z), (.26, .28, .36), g)
    for z in (-WB/2, WB/2): tube(p, [(-.70, WR, z), (.70, WR, z)], .086, g, 6, caps=False)
    for sz in (-1, 1): pbox(p, (sz*.10, .50, sz*.66), (.56, .40, .40), g)
    p.col = None
    for sx in (-1, 1):
        for z in (-WB/2, WB/2):
            A = np.linspace(0, 2*math.pi, 12, endpoint=False); x0, x1 = sx*.68, sx*.817
            ring = lambda x, r: [(x, WR + r*math.cos(t), z + r*math.sin(t)) for t in A]
            for (xa, ra, ca), (xb, rb, cb) in ((((x0, 0, DARK), (x0, WR + .02, RIM))), ((x0, WR + .02, TREAD), (x1, WR, TREAD)), ((x1, WR, RIM), (x1, 0, DARK))):
                V = ring(xa, ra) + ring(xb, rb); F = [[j, (j+1) % 12, 12 + (j+1) % 12, 12 + j] for j in range(12)]
                q = Part(); q.poly(V, F, 'steel', 40, flip=sx < 0); p.raw(q.V[0], q.N[0], q.T[0], 'steel', TREAD if ca is TREAD else (.30, .30, .31))
    return p
def bogie_cover(p, surf, sb):
    """Removable side cover over a bogie: hangs from the skirt, 10 mm proud, and leaves 0.28 m of wheel in view."""
    S = np.linspace(sb - BAY + .02, sb + BAY - .02, 15); t = np.linspace(-HP, .3, 1500); top, y1 = [], .655
    for q in S:
        P = surf._p(np.full(1500, float(q)), t); i = int(np.argmax(P[:, 1] >= y1)); top.append((P[i, 0] + .010, y1, surf.z0 - q))
    top = np.array(top); n = len(S); e = np.abs(np.linspace(-1, 1, n)); lo_y = .285 + .10*ss((e - .86)/.14)                # the lower corners are cut back
    rows = [(0., 0.), (.33, -.012), (.70, -.040), (1., -.085)]                                                             # down the cover: fraction of height, lean inwards
    for sg in (1, -1):
        V = np.array([[sg*(x + dx), y1 + (ly - y1)*f, z] for f, dx in rows for (x, _, z), ly in zip(top, lo_y)]); m = len(rows)
        F = [[i*n + j, i*n + j + 1, (i+1)*n + j + 1, (i+1)*n + j] for i in range(m-1) for j in range(n-1)]
        p.col = (.82, .82, .82); p.poly(V, F, 'train_grey', 60, flip=sg > 0); p.col = None; p.poly(V - [sg*.012, 0, 0], F, 'rubber', 60, flip=sg < 0)             # skin, and its dark back
        lip = np.concatenate([V[(m-1)*n:], V[(m-1)*n:] - [sg*.045, -.012, 0]]); p.poly(lip, [[j, j+1, n+j+1, n+j] for j in range(n-1)], 'train_grey', 10, flip=sg > 0)
        for k in (4, 10):                        # two joints split it into three panels; quarter-turn locks along the top
            a, b = V[k], V[(m-1)*n + k]; q = [a + [sg*.002, 0, 0], V[n + k] + [sg*.002, 0, 0], V[2*n + k] + [sg*.002, 0, 0], b + [sg*.002, 0, 0]]
            for i in range(3): p.poly([q[i] + [0, 0, .004], q[i] - [0, 0, .004], q[i+1] - [0, 0, .004], q[i+1] + [0, 0, .004]], [[0, 1, 2, 3]], 'rubber', 10, flip=sg > 0)
        for k in (1, 3, 5, 7, 9, 11, 13):
            c = V[k] + [sg*.003, -.045, 0]; A = np.linspace(0, 2*math.pi, 6, endpoint=False); p.poly([c + [0, .016*math.cos(a), .016*math.sin(a)] for a in A], [list(range(6))], 'rubber', 10, flip=sg < 0)

# ------------------------------------------------------------------ driver's cab, in car_lead coordinates
EYE = (0.0, 2.72, 13.0 - 4.22); CAB_FLOOR = 1.50
def cab():
    p = Part(); z = lambda s: LEAD.z0 - s; sh = Shell(LEAD); D = -.055
    S = np.concatenate([np.linspace(2.15, 4.6, 34), np.linspace(4.8, 6.2, 8)]); TH = np.linspace(-.25, HP, 40); sh.grid(S, TH)
    sh.region(lambda s, t, P: P[:, 1] - CAB_FLOOR, ['body'], 'low', hi=0.); sh.drop('low')
    sh.region(ws_field, ['body'], 'frame', hi=.10); sh.region(cabwin_field, ['body'], 'frame', hi=.22)
    sh.region(ws_field, ['frame'], 'ws', hi=0.); sh.region(cabwin_field, ['frame'], 'cw', hi=0.)
    sh.region(lambda s, t, P: P[:, 1] - 2.10, ['body'], 'dado', hi=0.)
    sh.v = [(a, b, c + D) for a, b, c in sh.v]
    for t in ('ws', 'cw'): sh.sink(t, -.012, 'rubber'); sh.drop(t)
    sh.emit(p, {'body': 'roof_white', 'frame': 'rubber', 'dado': 'train_grey'}, inward=True)
    p.poly([(-1.6, CAB_FLOOR, z(2.1)), (1.6, CAB_FLOOR, z(2.1)), (1.6, CAB_FLOOR, z(6.2)), (-1.6, CAB_FLOOR, z(6.2))], [[0, 1, 2, 3]], 'rubber', flip=False)
    box(p, (0, 2.6, z(6.22)), (3.4, 2.4, .04), 'roof_white', .005); box(p, (-.55, 2.42, z(6.18)), (.72, 1.84, .05), 'train_grey', .02); box(p, (-.55, 2.75, z(6.15)), (.30, .62, .02), 'glass_dark', .008)
    # desk: a profile (radius, height) swept round the driver
    cz = z(4.32); pr = [(1.10, 1.5), (1.02, 1.98), (.70, 2.045), (.655, 2.075), (.650, 2.110), (.680, 2.135), (.985, 2.205), (1.035, 2.235), (1.125, 2.430), (1.150, 2.452), (1.200, 2.455), (1.42, 2.36), (1.55, 2.30)]
    A = np.radians(np.linspace(-78, 78, 37)); V = [(r*math.sin(a)*.90, y, cz + r*math.cos(a)) for a in A for r, y in pr]; m = len(pr)
    p.poly(V, [[i*m+j, (i+1)*m+j, (i+1)*m+j+1, i*m+j+1] for i in range(36) for j in range(m-1)], 'train_grey', 32, flip=True)
    tilt = math.degrees(math.atan2(.09, .195))
    def on(a, r, y): a = math.radians(a); return np.array([r*math.sin(a)*.90, y, cz + r*math.cos(a)])
    def frame(a, el): return rot('Y', a) @ rot('X', el)
    for a, w in ((-49, .28), (-24.5, .33), (0, .30), (24.5, .33), (49, .28)):               # displays sunk in the binnacle face
        R = frame(a, tilt); c = on(a, 1.083, 2.335); n = R @ np.array([0, 0, -1.])
        box(p, c + n*.004, (w, .205, .022), 'rubber', .006, R); box(p, c + n*.0125, (w - .035, .170, .008), 'glass_dark', .002, R)
        u, v = R @ np.array([-1., 0, 0]), R @ np.array([0, 1., 0]); q = c + n*.0170
        rng = np.random.default_rng(int(a) + 90)
        if a == 0:                               # speedometer
            t = np.radians(np.linspace(-215, 35, 33)); r0, r1 = .066, .072
            V = [q + u*math.cos(k)*r + v*(math.sin(k)*r + .006) for k in t for r in (r0, r1)]; p.poly(V, [[2*i, 2*i+1, 2*i+3, 2*i+2] for i in range(32)], 'light_cool', 10); p.poly(V, [[2*i, 2*i+1, 2*i+3, 2*i+2] for i in range(32)], 'light_cool', 10, flip=True)
            for k in np.radians(np.linspace(-215, 35, 11)): box(p, q + u*math.cos(k)*.056 + v*(math.sin(k)*.056 + .006), (.004, .004, .001), 'light_cool', .0005, R)
            box(p, q + u*.022 + v*.026, (.048, .0035, .001), 'light_warm', .0005, R @ rot('Z', -40))
        else:
            for i in range(5): L = (w - .10)*rng.uniform(.35, 1); box(p, q + v*(.055 - i*.026) - u*((w - .09) - L)/2, (L, .0045 if i else .009, .001), 'light_cool' if i != 3 else 'light_warm', .0004, R)
    R = lambda a: frame(a, -13)
    for a in list(range(-66, -28, 5)) + list(range(32, 70, 5)):                         # push buttons
        for r in (.90, .95):
            box(p, on(a, r, 2.195 + (r - .90)*.23), (.030, .016, .026), 'light_warm' if (a + int(r*100)) % 11 == 0 else 'rubber', .003, R(a))
    for a, col in ((-24, 'train_grey'), (24, 'train_grey')):                            # power/brake and reverser handles
        b = on(a, .82, 2.17); box(p, b, (.10, .025, .20), 'rubber', .008, R(a)); tube(p, [b, b + [0, .115, .030]], .010, 'steel', 8); cyl(p, b + [0, .125, .033], .021, .105, 'X', 'rubber', 14)
    box(p, on(0, .80, 2.172), (.30, .008, .21), 'roof_white', .003, R(0)); box(p, on(0, .80, 2.166), (.34, .010, .25), 'rubber', .003, R(0))    # timetable holder
    b = on(-60, .80, 2.17); box(p, b + [0, .02, 0], (.05, .04, .19), 'rubber', .012, R(-60))   # handset
    seat(p, 0, CAB_FLOOR, z(4.42), 'rubber', cover=False, k=1.12)
    t = np.linspace(-.25, HP, 24); q = [LEAD.pos(2.44, float(a), np.array(-.060)) for a in t]          # anti-glare bulkhead between desk and windscreen
    q = [(x, y, zz) for x, y, zz in q if y > CAB_FLOOR]; n = len(q); p.poly(q + [(-x, y, zz) for x, y, zz in q], [[i, i+1, n+i+1, n+i] for i in range(n-1)], 'rubber', 10, flip=True)
    for sg in (-1, 1): tube(p, [on_nose(sg*x, s, -.075) for x, s in ((1.02, 3.0), (1.05, 3.4), (1.0, 3.75))], .014, 'steel', 8)   # grab rails by the frame
    box(p, on_nose(0, 4.12, -.085), (1.3, .02, .16), 'train_grey', .008, rot('X', 25)); box(p, on_nose(0, 4.12, -.098), (1.1, .006, .03), 'light_warm', .002, rot('X', 25))
    return p

# ------------------------------------------------------------------ saloon, in car_mid coordinates
FLOOR, SAL = 1.17, (12.25 - 6.935, 12.25 - 16.785)
def seat(p, x, y, z, fabric='accent.001', cover=True, k=1.0):
    """One seat facing +Z; x is the seat centre, z the hip point."""
    w = .455*k; n = 2
    def sect(c, w, t, r, tilt=0):               # rounded rectangle in the x/z plane, tilted about x
        q = rrect(w, t, min(r, t*.48), n); return [(c[0] + a, c[1] - b*math.sin(tilt), c[2] - b*math.cos(tilt)) for a, b in q]
    L = [sect((x, y + h, z + .10 + .0*h), w*f, d, .09) for h, f, d in ((.300, .90, .40), (.335, 1.0, .47), (.400, 1.0, .49), (.435, .97, .47), (.448, .86, .40))]
    loft(p, L, fabric, 50)
    L = []                                       # back: hollow lumbar line, wings, head bolster
    for h, dz, d, f in ((.36, -.12, .09, .88), (.44, -.135, .125, .98), (.62, -.165, .125, 1.0), (.82, -.215, .110, .99), (.98, -.255, .115, .96), (1.10, -.275, .125, .90), (1.185, -.292, .110, .80), (1.215, -.300, .060, .66)):
        L.append(sect((x, y + h, z + dz), w*f, d, .05, .22))
    loft(p, L, fabric, 55)
    if cover:                                    # white head cloth, a skin 4 mm proud
        L = [sect((x, y + h, z + dz), w*f, d, .05, .22) for h, dz, d, f in ((.985, -.256, .124, .68), (1.10, -.275, .134, .66), (1.188, -.292, .119, .57), (1.221, -.300, .066, .50))]; loft(p, L, 'roof_white', 55, cap=True)
    box(p, (x, y + .62, z - .245), (w*.90, .56, .025), 'train_grey', .010, rot('X', -13)); box(p, (x, y + .66, z - .270), (w*.80, .22, .016), 'train_grey', .006, rot('X', -13))
    box(p, (x, y + .16, z + .06), (.10, .30, .30), 'train_grey', .02)
def saloon():
    p = Part(); z0, z1 = SAL; zc = (z0 + z1)/2; L = z0 - z1; sh = Shell(MID); s0, s1 = 12.25 - z0, 12.25 - z1; W = [w for w, d in MID_WIN[2:7]]
    def win(sc, w=1.56, h=.86):
        def fn(sh, border):
            q = [sh.loop(rrect(w - 2*e, h - 2*e, .12 - e*.5, 5, sc, WIN['y']), d) for e, d in ((0, 0), (.012, .012), (.030, .080), (.050, .085))]
            sh.zipper(border, q[0], None, 'body'); sh.ring(q[0], q[1], 'reveal', True); sh.ring(q[1], q[2], 'reveal', True); sh.ring(q[2], q[3], 'gasket'); sh.cap(q[3], 'glass')
        return (sc - w/2 - .06, sc + w/2 + .06, WIN['y'] - h/2 - .06, WIN['y'] + h/2 + .06, fn)
    H = [win(s) for s in W]; ys = [FLOOR, 1.30, 1.60, 1.78] + [y for y in H[0][2:4]] + [2.95]
    sh.grid(np.unique(np.round([s0, s1] + [x for h in H for x in h[:2]], 6)), [float(MID.theta(y)) for y in sorted(set(ys))], H)
    sh.region(lambda s, t, P: P[:, 1] - 1.30, ['body'], 'kick', hi=0.); sh.v = [(a, b, c - .12) for a, b, c in sh.v]
    sh.emit(p, {'body': 'roof_white', 'reveal': 'roof_white', 'gasket': 'rubber', 'kick': 'train_grey'}, inward=True)
    xw = float(MID.pos(5., MID.theta(2.95), np.array(-.12))[0])
    def extr(pts, mat, ang=30):                  # polyline in (x, y) swept along the car, both sides; the visible side is on the left of travel
        for sg in (1, -1):
            V = [(sg*x, y, z) for z in (z0, z1) for x, y in pts]; m = len(pts); p.poly(V, [[j, j+1, m+j+1, m+j] for j in range(m-1)], mat, ang, flip=sg < 0)
    arc = [(xw, 2.95), (1.43, 3.10), (1.33, 3.20), (1.18, 3.265), (1.00, 3.29)]; extr(arc, 'roof_white'); extr([(1.00, 3.29), (.985, 3.335), (.835, 3.350), (.82, 3.305)], 'light_warm'); extr([(.82, 3.305), (.60, 3.355), (.30, 3.385), (0, 3.395)], 'roof_white', 40)
    # luggage rack: shelf, rounded nose, glass lip, strip light below
    extr([(xw + .01, 2.905), (1.00, 2.875), (.965, 2.890), (.955, 2.915), (.965, 2.940)][::-1], 'roof_white', 80); extr([(xw + .01, 2.93), (.965, 2.940)], 'train_grey')
    extr([(1.02, 2.8755), (1.06, 2.8783)], 'light_warm') if False else None
    for sg in (1, -1):
        cyl(p, (sg*.955, 3.00, zc), .011, L, 'Z', 'steel', 8); box(p, (sg*1.34, 2.892, zc), (.045, .012, L - .1), 'light_warm', .003)
        for i in range(11): box(p, (sg*.955, 2.965, z0 - .02 - (L - .04)*i/10), (.012, .075, .03), 'steel', .003)
        for i in range(10): box(p, (sg*1.20, 2.882, z0 - .49 - i*.985), (.22, .012, .12), 'train_grey', .004); box(p, (sg*1.20, 2.8745, z0 - .49 - i*.985), (.035, .004, .035), 'light_warm', .001)
    p.poly([(-1.6, FLOOR, z1), (-1.6, FLOOR, z0), (1.6, FLOOR, z0), (1.6, FLOOR, z1)], [[0, 1, 2, 3]], 'floor'); 
    p.poly([(-.51, FLOOR + .004, z1), (-.51, FLOOR + .004, z0), (.015, FLOOR + .004, z0), (.015, FLOOR + .004, z1)], [[0, 1, 2, 3]], 'accent.001')
    X3, X2 = (1.205, .730, .255), (-1.205, -.730)
    rows = [z0 - .62 - i*.985 for i in range(10)]
    for z in rows:
        for x in X3 + X2: seat(p, x, FLOOR, z)
        for x in (1.442, .9675, .4925, .0175, -1.442, -.9675, -.4925):                  # arm rests
            box(p, (x, FLOOR + .60, z + .07), (.045, .045, .40), 'rubber', .014); box(p, (x, FLOOR + .42, z - .06), (.035, .34, .09), 'train_grey', .010)
    for ze, sg in ((z0, -1), (z1, 1)):           # end walls: timber panel, sliding glass door, display
        y0, y1 = FLOOR, 3.42
        for x, w in ((1.06, 1.24), (-1.06, 1.24)): box(p, (x, 2.3, ze - sg*.03), (w, 2.26, .06), 'wood', .008)
        box(p, (0, 3.24, ze - sg*.03), (.90, .42, .06), 'wood', .008); box(p, (0, 3.185, ze + sg*.006), (.80, .16, .02), 'glass_dark', .006); box(p, (-.10, 3.185, ze + sg*.0175), (.46, .035, .002), 'light_warm', .0005)
        box(p, (0, 2.09, ze - sg*.045), (.88, 1.86, .03), 'glass_dark', .005); box(p, (.36, 2.05, ze - sg*.02), (.03, .50, .03), 'steel', .010)
        for x in (-.43, .43): box(p, (x, 2.09, ze - sg*.02), (.05, 1.86, .07), 'steel', .010)
    return p, rows

# ------------------------------------------------------------------ levels of detail
def lod(surf, S, TH, wins, level, bogs, liv, lead):
    p = Part(); sh = Shell(surf); sh.grid(S, TH); L = surf.z0*2 - (.5 if not lead else .25)
    if level == 1:
        for sc, w in wins:
            f = lambda s, t, P: np.maximum(np.abs(s - sc)/(w/2), np.abs(P[:, 1] - WIN['y'])/(WIN['h']/2)) - 1
            sh.region(f, ['body'], 'glassw', hi=0.)
        f = arch(bogs, SKIRT_UP); sh.region(lambda s, t, P: P[:, 1] - f(s), ['body'], 'belly', hi=0.)
        livery(sh, *liv); sh.region(lambda s, t, P: np.maximum(np.maximum(np.abs(P[:, 0]) - .34, 3.3 - P[:, 1]), (9.55 - s) if lead else -1.), ['green'], 'walk', hi=0.)
        if lead:
            sh.region(ws_field, ['belt'], 'glassc', hi=0.); sh.region(cabwin_field, ['belt'], 'glassc', hi=0.); sh.region(eye_field, ['belt', 'line', 'stripe', 'white'], 'eye', hi=0.)
    else:                                        # whole faces take the colour under their centre
        F = dict(zip(('ln', 'st', 'bl', 'top', 'sk'), liv[:5])) if liv else {}
        for i, f in enumerate(sh.f):
            q = np.mean([sh.v[a][:2] for a in f], axis=0); y = float(surf.pos(q[0], q[1])[1]); g = lambda n, d: float(F[n](q[0])) if n in F else d
            sh.tag[i] = 'green' if y > g('top', Y_TOP) else 'belt' if y > g('bl', Y_BL) - .05 else 'white' if y > g('sk', Y_SK) - .1 else 'skirt'
    sh.emit(p, MAP)
    for s, sg in ([(S[-1], 1)] if lead else [(S[0], -1), (S[-1], 1)]):                  # flat dark ends out to the coupling plane
        th = np.concatenate([TH, math.pi - TH[::-1][1:-1]]) if level == 1 else np.concatenate([TH[1:-1:1], math.pi - TH[1:-1][::-1]]); m = len(th); z = surf.z0 - s - sg*.24
        fl = np.where(th > HP, -1, 1); b = MID.pos(.5, np.where(th > HP, math.pi - th, th)); b = np.stack([b[:, 0]*fl*.96, 1.9 + (b[:, 1] - 1.9)*.96, np.full(m, z)], 1)
        p.poly(b, [[i, i+1, (m-2-i) % m, (m-1-i) % m] for i in range(m//2 - 1)] if level == 2 else [[i, i+1, (m-1-i) % m, (m-i) % m] for i in range(0, m//2)], 'rubber', 10, flip=sg > 0)
        if level == 1:
            a = MID.pos(.5, np.where(th > HP, math.pi - th, th)); a = np.stack([a[:, 0]*fl*.96, 1.9 + (a[:, 1] - 1.9)*.96, np.full(m, surf.z0 - s)], 1)
            loft(p, [a, b], 'rubber', 40, cap=False, flip=sg > 0)
    return p
LEAD_LIV = (lambda s: y_mid(s) - h_lin(s), y_mid, y_bel, y_top, lambda s: np.maximum(y_skt(s), y_bly(s)), lambda s: y_mid(s) + h_str(s), y_bly)
def lods(kind, level):
    if kind == 'lead':
        S = np.concatenate([lead_stations(40), [8.2, 8.8, 9.4, 14.3, 20., 22.75, 23.25, 23.75, 25.75] if level == 1 else [23.2, 25.75]])
        if level == 2: S = np.array([0, .12, .7, 2.3, 4.3, 7.0, 8.2, 9.4, 22.75, 25.75])
        return lod(LEAD, S, theta_rows(22) if level == 1 else np.array([-HP, -.72, -.03, .62, HP]), LEAD_WIN, level, LEAD_BOG, LEAD_LIV, True)
    surf = PANTO if kind == 'panto' else MID; r = [x for a, b in surf.ramps for x in (a, (a+b)/2, b)]
    S = np.array(sorted([0, 24.5] + (r + [5.5, 8.5, 11.5, 14., 18.5] if level == 1 else [])))
    p = lod(surf, S, theta_rows(18) if level == 1 else np.array([-HP, -.72, -.03, .62, 1.05, HP]), MID_WIN, level, MID_BOG, (), False)
    if kind == 'panto' and level == 1: pantograph(p, surf.z0 - PANTO_S, lod=True)
    return p

# ------------------------------------------------------------------ emit to Blender
C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)       # glTF -> Blender
def ao(V, N, T, maxd=1.3, n=72):
    bvh = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(t) for t in T.tolist()], all_triangles=True)
    i = np.arange(n) + .5; r = np.sqrt(i / n); f = i * math.pi * (3 - math.sqrt(5)); L = np.stack([r*np.cos(f), r*np.sin(f), np.sqrt(1 - r*r)], 1)
    out = np.ones(len(V)); seen = {}
    a = np.where(np.abs(N[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]]); X = unit(np.cross(a, N)); Y = np.cross(N, X); O = V + N * .006
    for k in range(len(V)):
        key = (round(abs(V[k][0]), 4), round(V[k][1], 4), round(V[k][2], 4), round(abs(N[k][0]), 2), round(N[k][1], 2), round(N[k][2], 2))
        if key in seen: out[k] = seen[key]; continue
        D = L @ np.stack([X[k], Y[k], N[k]]); o = Vector(O[k]); occ = 0.
        for d in D.tolist():
            h = bvh.ray_cast(o, d, maxd)
            if h[0] is not None: occ += (1 - h[3]/maxd) ** .5
        out[k] = seen[key] = 1 - occ / n
    return np.clip(out, .04, 1)
REPORT = []
def emit(name, part, parent=None, loc=(0, 0, 0), aomax=1.3, floor=0.):
    V, N, T, M = part.arrays(); K = part.colours; A = ao(V, N, T, aomax) if DO_AO else np.ones(len(V)); A = floor + (1 - floor) * A
    k = np.sort(T, 1); _, u, cnt = np.unique(k, axis=0, return_index=True, return_counts=True)
    if len(u) < len(T):                          # two faces on the same three corners: a folded sliver, both go
        dup = {tuple(x) for x in k[u[cnt > 1]]}; bad = np.array([tuple(x) in dup for x in k]); print('  dropped', bad.sum(), 'folded slivers in', name); T, M = T[~bad], M[~bad]
    me = bpy.data.meshes.new('geo_' + name)          # geo_*: three.js names primitives after the mesh, and the engine spins every anim_wheel*
    me.from_pydata((V @ C.T).tolist(), [], T.tolist()); me.update()
    for m in part.names: me.materials.append(material(m))
    me.polygons.foreach_set('material_index', M.astype(np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(T), bool))
    me.normals_split_custom_set_from_vertices((N @ C.T).tolist())
    ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); col = np.ones((len(V), 4), np.float32); data = K[:, 3] > .5
    col[:, :3] = A[:, None] * K[:, :3]; col[data, 1:3] = K[data, 1:3]; col[data, 0] = A[data]    # grey wherever possible: equal channels pack to a third
    ca.data.foreach_set('color', col.ravel()); me.color_attributes.active_color = ca
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); ob.location = C @ np.array(loc, float)
    if parent: ob.parent = parent
    lo, hi = V.min(0), V.max(0); REPORT.append((name, len(T), len(V), hi - lo, lo, hi))
    print(f'{name:22s} tris {len(T):6d} verts {len(V):6d} size {np.round(hi-lo, 3)} min {np.round(lo, 3)} max {np.round(hi, 3)}')
    return ob
def empty(name, loc, parent=None, look=None):
    """look: view direction; local -Z of the exported node points along it (glTF camera convention)."""
    o = bpy.data.objects.new(name, None); o.empty_display_size = .2; bpy.context.collection.objects.link(o); M = np.eye(3)
    if look is not None:
        b = -unit(look); r = unit(np.cross([0, 1, 0], b)); M = np.stack([r, np.cross(b, r), b], 1)
    B = np.eye(4); B[:3, :3] = C @ M @ C.T; B[:3, 3] = C @ np.array(loc, float); o.matrix_world = Matrix(B.tolist())
    if parent: o.parent = parent
    return o
def want(n): return not ONLY or n in ONLY

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if want('car_lead'):
        o = emit('car_lead', build_lead())
        for t, y, z in (('f', 0, LEAD.z0 - LEAD_BOG[0]), ('r', 0, LEAD.z0 - LEAD_BOG[1])): empty(f'anim_bogie_lead_{t}', (0, y, z), o)
        for sg, t in ((1, 'l'), (-1, 'r')):
            for n, sl in (('head', 2.18), ('tail', 2.46)):
                q = LEAD.pos(sl, nose_theta(sl, eye_mid((sl - EC)/EL)), np.array(.05)); empty(f'light_{n}_{t}', q*[sg, 1, 1], o, look=(0, -.05, 1))
    for n, surf, k in (('car_mid', MID, 'mid'), ('car_mid_panto', PANTO, 'panto')):
        if want(n):
            o = emit(n, build_mid(surf, k == 'panto'))
            for t, sb in zip('fr', MID_BOG): empty(f'anim_bogie_{k}_{t}', (0, 0, surf.z0 - sb), o)
            if k == 'panto': empty('anim_panto_contact', (0, 5.0, surf.z0 - PANTO_S + .34), o)
    if want('bogie'):
        o = emit('bogie', bogie(), aomax=.6, floor=.15)
        for t, sx, sz in (('fl', 1, 1), ('fr', -1, 1), ('rl', 1, -1), ('rr', -1, -1)): emit(f'anim_wheel_{t}', wheel(sx), o, (0, WR, sz*WB/2), aomax=.35, floor=.5)
        emit('bogie_lod1', bogie_lod(), aomax=.6, floor=.3)
    if want('cab_interior'):
        o = emit('cab_interior', cab(), aomax=.9, floor=.12); empty('cam_cab', EYE, o, look=(0, -.045, 1))
    if want('saloon_interior'):
        q, rows = saloon(); o = emit('saloon_interior', q, aomax=.7, floor=.18); z = rows[5]
        empty('cam_window', (1.10, FLOOR + 1.19, z + .04), o, look=(.80, -.07, .60)); empty('cam_window_r', (-1.10, FLOOR + 1.19, z + .04), o, look=(-.80, -.07, .60))
    for lv in (1, 2):
        for k, n in (('lead', 'car_lead'), ('mid', 'car_mid'), ('panto', 'car_mid_panto')):
            if want(f'{n}_lod{lv}') or (ONLY and 'lods' in ONLY): emit(f'{n}_lod{lv}', lods(k, lv))
    b = opt('--blend')
    if b: bpy.ops.wm.save_as_mainfile(filepath=b)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_texcoords=False, export_normals=True,
                              export_tangents=False, export_animations=False, export_cameras=False, export_lights=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
    print('GLB', OUT, os.path.getsize(OUT) / 1e6, 'MB')
if __name__ == '__main__': main()
