"""LINE 508 - generates public/models/lounge.glb: the "adda coach", the inside of the party train. Wide, bright and made to be seen from above and behind.

Run:  blender -b -P assets/src/lounge.py [-- --draft] [--out /path/x.glb]
then: node tools/squeeze.mjs lounge

Same coordinates and the same scheme as assets/src/coach.py (metres, +Z to the front, +X left, floor at 1.25): one palette material, uv.x = palette
entry, vertex colour r = crevices, g = daylight (square root), b = lamps (square root). It is a room of our invention, 4.6 m wide where the real train has
3.4 m: nobody sees the outside from within. The looks of the palette and the plan (seats, tables, footprints, places to stand) are in the root's extras.

From the front (z in metres):
   11.9          the doorway to the coach in front, a signal that shows green
   11.4 -  8.0   Chai Point: stall on +X, two standing tables on -X
    7.6 - -1.3   +X three booths, -X a window counter with four stools, then a long sofa with a low table
   -1.8 - -7.6   the adda: a round rug with dancers in the manner of a Warli circle (our own drawing), low sofas, poufs, string lights, lanterns
   -7.8 - -11.4  -X luggage shelf and the ticket examiner's desk, +X a carrom table, books, a water pot
  -11.9          the doorway to the coach behind
Both doorways are open holes, 1.2 m wide and 2.1 m high; two leaves close each (door_front_l, door_front_r, door_rear_l, door_rear_r: l is the +X one). They
stand just outside the end wall and slide apart behind it, each by 0.62 m along x.
A runner with a railway track woven into it leads from door to door; the rug is its turntable. All models are our own; no outside assets.
"""
import sys, os, math, json, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import bpy, numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
import coach as Q
from coach import K, Part, unit, box, lathe, cyl, tube, loft, rrect, C, T4, quad, pbox, bx, ell, curve, extrude, zsteps, rx, ry, rz, place, lamp, NODES, PLACES, node, suitcase, duffel, backpack
OUT = K.opt('--out', os.path.join(Q.ROOT, 'public/models/lounge.glb')); DRAFT = '--draft' in K.ARGV
PI, HP, sin, cos = math.pi, math.pi/2, math.sin, math.cos

# ------------------------------------------------------------------ the plan
F, HW, Z0, Z1, SPRING, CEIL = 1.25, 2.30, -11.9, 11.9, 3.55, 4.45
WINZ = [9.9 - 3.3*i for i in range(7)]; WW, WY0, WY1, GX = 2.85, F + .75, F + 2.25, 2.40
RIBS = [8.25 - 3.3*i for i in range(6)]
SKY_X, SKY_W = (.98, 1.46), 2.50
BOOTHS, BP = (6.05, 3.15, .25), 2.9
ADDA = (0., -4.7); RUG = 1.62
vault = lambda x: SPRING + (CEIL - SPRING)*math.sqrt(max(0, 1 - (x/HW)**2))
SEATS, TABLES, BLOCKS, PLANTS = [], [], [], []
def seat(x, z, r, h, kind, front): SEATS.append(dict(x=round(x, 3), z=round(z, 3), ry=round(r, 4), h=h, kind=kind, front=[round(front[0], 3), round(front[1], 3)]))
def table(x, z, y, r): TABLES.append(dict(x=x, z=round(z, 3), y=round(y, 3), r=r))
def block(x0, z0, x1, z1): BLOCKS.append([round(v, 3) for v in (min(x0, x1), min(z0, z1), max(x0, x1), max(z0, z1))])
SPOTS = dict(tt=[-2.02, -10.70, HP], pantry=[1.76, 9.40, -HP], counter=[.62, 9.40, HP], driver=[0, 11.25, PI], rear=[0, -11.25, 0], dance=[ADDA[0], ADDA[1], 0], arrive=[0, 1.8, PI])

# name: [colour, shine, glow, kind], read as LOOKS in src/party/coach3d.js
LOOKS = dict(
    wall=[0xf6e9cd, .05], vault=[0xfaf4e6, .03], panel=[0x274a7c, .12], sill=[0xf2b632, .15], rib=[0xc98d52, .15], reveal=[0xe9dcc0, .05],
    plank_a=[0xd9a56c, .12], plank_b=[0xd4a066, .12], plank_c=[0xdeae77, .12], runner=[0x19345f, 0], runner_e=[0xf0a32c, 0], rail=[0xf5e8cb, 0], sleeper=[0x2b4f85, 0],
    wood=[0xb9783f, .15], wood_d=[0x7d4d28, .1], cream=[0xfaf0dc, .15], top=[0xfff6e2, .3], blue=[0x3465a4, .05], blue_d=[0x1f3c69, .08], saffron=[0xf07f23, .05], yellow=[0xf9bd2e, .05], coral=[0xe0533d, .05],
    teal=[0x2f9a8f, .05], pink=[0xe0508a, .05], terracotta=[0xb9502f, .05], leaf=[0x3f8f4a, .1], leaf_l=[0x6cb552, .1], ink=[0x1b2233, .1], id=[0x274a7c, .12], paper=[0xfaf5e8, 0], board=[0x16263f, .1],
    steel=[0xc6cbd0, .7], brass=[0xe0ac42, .6], glass_c=[0xcfe4ea, .6], chai=[0xb8743c, .3], samosa=[0xd9973f, .05], rubber=[0x24272c, .1], red=[0xd23a2c, .2], trunk=[0x2f6b58, .25],
    mural_sky=[0xffe3ad, 0], mural_ray=[0xffc25e, 0], mural_far=[0x5b8fc4, 0], mural_night=[0x2c4f8a, 0], mural_hill=[0x2f6f86, 0], lamp=[0xffe9c2, 0, 2.6], bulb=[0xffd98a, 0, 3.2], kandil_o=[0xff8a2a, 0, .9], kandil_p=[0xf0508c, 0, .8], kandil_y=[0xffc53a, 0, 1.0], green=[0x37e07c, 0, 2.2], warli=[0xfff3dc, 0], rug_r=[0xb8452c, 0], rug_b=[0x24406e, 0], rug_y=[0xf7b733, 0], rug_c=[0xfbeed3, 0], rug_o=[0xee7f28, 0])

# ------------------------------------------------------------------ small builders
MX = T4((0, 0, 0), np.diag([-1., 1, 1]))
def cush(p, c, size, mat, r=.06, rc=None, R=None, n=2, k=2):
    """A soft block: rounded in plan and along its top edge; the underside is left out, nobody sees it."""
    w, h, d = size; k = 1 if r <= .025 else k; r = min(r, h*.49, w*.45, d*.45); rc = max(rc or r*1.3, r*1.02); lv = []
    for i in range(k + 1): a = HP*i/k; lv.append((-h/2 + r*(1 - cos(a)), r*(1 - sin(a))))
    lv = [(-h/2, 0)] + [(-y, e) for y, e in lv[::-1]]; L = []
    for y, e in lv: L.append([(x, y, -z) for x, z in rrect(w - 2*e, d - 2*e, max(rc - e, .004), n)])
    m = len(L[0]); q = Part(); q.poly(np.concatenate(L), [[i*m + j, i*m + (j + 1) % m, (i + 1)*m + (j + 1) % m, (i + 1)*m + j] for i in range(len(L) - 1) for j in range(m)] + [[(len(L) - 1)*m + j for j in range(m)]], mat, 62); p.merge(q, T4(c, R))
def cyl(p, c, r, L, axis, mat, seg=12, bev=.01):
    """Upright: a foot nobody sees is left out; a thin rod has no ends."""
    b = min(bev, r*.4, L*.4)
    if axis != 'Y': return K.cyl(p, c, r, L, axis, mat, seg, bev)
    lathe(p, [(-L/2, r), (L/2, r)] if L > 8*r else [(-L/2, r), (L/2 - b, r), (L/2, r - b), (L/2, 0)], c, axis, mat, seg, 60)
def at(*c): return np.asarray(c, float) + [0, F, 0]
def text(p, s, c, R, h, mat):
    """Letters as flat triangles, h high, centred on c; R: right, up, towards the reader."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.resolution_u = 2; o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o); me.calc_loop_triangles()
    V = np.array([v.co for v in me.vertices]); T = np.array([t.vertices for t in me.loop_triangles]); bpy.data.objects.remove(o); lo, hi = V.min(0), V.max(0); k = h/(hi[1] - lo[1]); V = (V - (lo + hi)/2)*k; V[:, 2] = 0
    a = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])[:, 2]; T[a < 0] = T[a < 0][:, ::-1]; p.raw(V @ R.T + np.asarray(c, float), [R[:, 2]]*len(V), T, mat); return (hi[0] - lo[0])*k
def disc(p, c, r, mat, n=24, r0=0., R=None, rings=1):
    """Flat ring that looks up (or along R's y)."""
    A = np.linspace(0, 2*PI, n, endpoint=False); V, T = [], []; rr = np.linspace(r0, r, rings + 1)
    for q in rr: V += [(q*cos(a), 0, q*sin(a)) for a in A]
    if r0 == 0: V = [(0, 0, 0)] + V[n:]; T = [(0, 1 + (j + 1) % n, 1 + j) for j in range(n)]
    for i in range(rings if r0 else rings - 1):
        for j in range(n): a, b = i*n + j, i*n + (j + 1) % n; o = 0 if r0 else 1; T += [(a + o, b + o, b + n + o), (a + o, b + n + o, a + n + o)]
    q = Part(); q.raw(V, [(0, 1, 0)]*len(V), T, mat); p.merge(q, T4(c, R))
def flat(p, pts, mat):
    """Convex polygon in the horizontal plane, looking up. pts: (x, y, z)."""
    P = np.asarray(pts, float); n = np.cross(P[1] - P[0], P[2] - P[0]); P = P if n[1] > 0 else P[::-1]; p.raw(P, [(0, 1, 0)]*len(P), [(0, i, i + 1) for i in range(1, len(P) - 1)], mat)
def bead(p, c, r, mat, n=6, v=4): ell(p, c, (r, r, r), mat, nu=n, nv=v)
def garland(p, a, b, sag, n, r=.05, mats=('saffron', 'yellow')):
    a, b = np.asarray(a, float), np.asarray(b, float)
    for i in range(n): t = i/(n - 1); bead(p, a + (b - a)*t - [0, sag*4*t*(1 - t), 0], r, mats[i % len(mats)], 5, 3)
def glass(p, c, h=.10, r=.040): lathe(p, [(0, r*.78), (h, r), (h*.86, r*.86)], c, 'Y', 'glass_c', 7, 85); disc(p, np.asarray(c, float) + [0, h*.8, 0], r*.9, 'chai', 7)
def samosa(p, c, r=.05, a=0.):
    V = [(r*cos(a + t), 0, r*sin(a + t)) for t in (0, 2.09, 4.19)] + [(0, r*1.5, 0)]; q = Part(); q.poly(V, [(1, 0, 3), (2, 1, 3), (0, 2, 3)], 'samosa', 75); p.merge(q, T4(c))
def plate(p, c, n=3, r=.12):
    lathe(p, [(0, r*.7), (.022, r), (.010, r*.7), (.010, 0)], c, 'Y', 'steel', 11, 85)
    for i in range(n): samosa(p, np.asarray(c, float) + [r*.42*cos(i*2.1), .012, r*.42*sin(i*2.1)], .048, i)
def leaf(p, c, yaw, L, w, lean, mat):
    """A broad leaf that bends outwards, seen from both sides."""
    n = 4; V = []
    for i in range(n + 1): t = i/n; q = w*sin(PI*min(1, .12 + t*.88))**.8; a = lean*t; x, y = L*t*sin(a), L*t*cos(a*.8); V += [(x, y, -q/2), (x + .02*(1 - t), y - q*.18, 0), (x, y, q/2)]
    Fc = []
    for i in range(n): a = 3*i; Fc += [[a, a + 1, a + 4, a + 3], [a + 1, a + 2, a + 5, a + 4]]
    q = Part(); q.poly(V, Fc, mat, 80); q.poly(V, Fc, mat, 80, flip=True); M = T4(c, ry(math.degrees(yaw))); q = [(v @ M[:3, :3].T + M[:3, 3], nn @ M[:3, :3].T, t, m) for v, nn, t, m in [q.arrays()]][0]; q[0][:, 0] = np.clip(q[0][:, 0], -2.24, 2.24); q[0][:, 2] = np.clip(q[0][:, 2], -11.8, 11.8); p.raw(q[0], q[1], q[2], mat)
def plant(p, x, z, s=1., pot='terracotta', seed=0):
    c = at(x, 0, z); lathe(p, [(0, .15*s), (.26*s, .21*s), (.31*s, .22*s), (.31*s, .19*s), (.27*s, .18*s)], c, 'Y', pot, 12, 50); lathe(p, [(.27*s, .19*s), (.27*s, 0)], c, 'Y', 'wood_d', 12, 50)
    for i in range(10): t = i/10; leaf(p, c + [0, .25*s, 0], seed + i*2.4, s*(.92 - .42*t), .20*s, .35 + .95*t, 'leaf' if i % 2 else 'leaf_l')
    block(x - .2*s, z - .2*s, x + .2*s, z + .2*s); PLANTS.append((x, z, .95*s))

# ------------------------------------------------------------------ the room
def side(p, g):
    """The +X wall; the other one is its mirror image."""
    hw, hh, yc = WW/2, (WY1 - WY0)/2, (WY0 + WY1)/2; r = .16; na = 4
    def edge(a, b, st): m = max(1, round(abs(b - a)/st)); return [a + (b - a)*i/m for i in range(m + 1)]
    for zc in WINZ:
        # one bay: rings from the opening to the bay's rectangle. u runs along -z (to the right as seen from inside), v up
        U0, V0, V1 = 1.65, F - yc, SPRING - yc; inn, out = [], []
        for (sx, sy, a0) in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)):
            vy = V0 if sy < 0 else V1
            for i in range(na + 1):
                a = math.radians(a0 + 90*i/na); u, v = sx*(hw - r) + r*cos(a), sy*(hh - r) + r*sin(a); inn.append((u, v)); k = i/(na/2); hor = (sx*sy < 0)
                if hor: o = (sx*((hw - r) + (U0 - hw + r)*min(1, k)), vy if k <= 1 else vy + (sy*(hh - r) - vy)*(k - 1))        # from the horizontal edge round to the upright one
                else: o = (sx*U0 if k <= 1 else sx*(U0 + (hw - r - U0)*(k - 1)), sy*(hh - r) + (vy - sy*(hh - r))*min(1, k))
                out.append(o)
        # subdivide the straight runs
        I, O = [], []
        for j in range(len(inn)):
            a, b, c, d = inn[j], inn[(j + 1) % len(inn)], out[j], out[(j + 1) % len(inn)]; m = max(1, round(math.dist(a, b)/.48))
            for i in range(m): t = i/m; I.append((a[0] + (b[0] - a[0])*t, a[1] + (b[1] - a[1])*t)); O.append((c[0] + (d[0] - c[0])*t, c[1] + (d[1] - c[1])*t))
        n = len(I); I, O = np.array(I), np.array(O); W = lambda q, x: [(x, yc + v, zc - u) for u, v in q]
        rings = [I, I + (O - I)*.4, O]; V = sum([W(q, HW) for q in rings], []); Fc = []
        by = {}
        for i in range(2):
            for j in range(n): by.setdefault('wall', []).append([i*n + j, i*n + (j + 1) % n, (i + 1)*n + (j + 1) % n, (i + 1)*n + j])
        for m, f in by.items(): p.poly(V, f, m, 20, flip=False)
        p.poly(W(I, HW - .035) + W(I, GX), [[j, n + j, n + (j + 1) % n, (j + 1) % n] for j in range(n)], 'reveal', 50)
        # a proud frame round the window, in wood
        e = lambda k: I*np.array([(hw + k)/hw, (hh + k)/hh]); q0, q1 = W(e(.05), HW - .035), W(I, HW - .035); q2 = W(e(.05), HW)
        p.poly(q1 + q0, [[j, (j + 1) % n, n + (j + 1) % n, n + j] for j in range(n)], 'rib', 20); p.poly(q0 + q2, [[j, (j + 1) % n, n + (j + 1) % n, n + j] for j in range(n)], 'rib', 20)
        G = W(I, GX); g.poly(G, [list(range(n))], 'glass', 10)
    for a, b in ((Z1, 11.55), (-11.55, Z0)): quad(p, (HW, F, a), (0, 0, b - a), (0, SPRING - F, 0), 'wall', 1, 6)
    # the blue dado under the windows with a yellow line
    zs = zsteps(Z1, Z0, .8); extrude(p, [(HW - .03, F), (HW - .03, F + .30), (HW - .03, F + .60)], zs, 'panel', 20, (1,)); extrude(p, [(HW - .03, F + .60), (HW - .045, F + .605), (HW - .045, F + .645), (HW, F + .65)], zs, 'sill', 20, (1,)); extrude(p, [(HW - .05, F), (HW - .05, F + .07), (HW - .03, F + .08)], zs, 'wood', 20, (1,))
    # the vault with its strip of skylights
    ts = sorted([0, .12, .24, .42, .62, math.acos(SKY_X[1]/HW), (math.acos(SKY_X[1]/HW) + math.acos(SKY_X[0]/HW))/2, math.acos(SKY_X[0]/HW), 1.3, 1.44, HP]); P = [(HW*cos(t), SPRING + (CEIL - SPRING)*sin(t)) for t in ts]; i0 = ts.index(math.acos(SKY_X[1]/HW))
    zs = sorted({round(v, 4) for v in [Z0, Z1, *RIBS] + [z + s*SKY_W/2 for z in WINZ for s in (-1, 1)] + [z + s*.42 for z in WINZ for s in (-1, 1)]}, reverse=True); N = [unit((-(CEIL - SPRING)*cos(t), -HW*sin(t), 0)) for t in ts]; m = len(ts)
    V = [(x, y, z) for z in zs for x, y in P]; NN = [N[j] for z in zs for j in range(m)]; T = {'vault': [], 'lamp': []}
    for i in range(len(zs) - 1):
        zm = (zs[i] + zs[i + 1])/2; op = any(abs(zm - z) < SKY_W/2 for z in WINZ)
        for j in range(m - 1):
            if op and j in (i0, i0 + 1): continue
            a = i*m + j; T['vault'] += [(a, a + 1, a + m + 1), (a, a + m + 1, a + m)]
    p.raw(V, NN, T['vault'], 'vault')
    for z in WINZ:
        a, b = P[i0], P[i0 + 2]; za, zb = z + SKY_W/2, z - SKY_W/2; up = .10; A = [(*a, za), (*b, za), (*b, zb), (*a, zb)]; B = [(x, y + up, w) for x, y, w in A]
        p.poly(A + B, [[i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i][::-1] for i in range(4)], 'reveal', 20); g.poly(B, [[0, 1, 2, 3]], 'glass', 10)
    # a line of light under the vault, behind a wooden ledge
    q = lambda t, d=0.: (HW*cos(t) + N0(t)[0]*d, SPRING + (CEIL - SPRING)*sin(t) + N0(t)[1]*d); N0 = lambda t: unit((-(CEIL - SPRING)*cos(t), -HW*sin(t), 0)); zs = zsteps(Z1, Z0, 1.65)
    extrude(p, [q(.300), q(.300, .05), q(.325, .055), q(.350, .05)], zs, 'rib', 20, (1,)); extrude(p, [q(.350, .05), q(.385, .012)], zs, 'lamp', 20, (1,))
def room(p, g):
    a, b = Part(), Part(); side(a, b); p.merge(a); p.merge(a, MX); g.merge(b); g.merge(b, MX)
    for z in np.arange(Z0 + .4, Z1, .75):
        for s in (1, -1): lamp((s*2.02, 3.86, z), (-s*.5, -1, 0), 1.)
    # wooden arches between the windows
    for z in RIBS:
        w = .10; pts = [(HW, F, )] ; prof = [(HW, y) for y in (F + .65, F + 1.1, F + 1.6, F + 2.0, SPRING)] + [(HW*cos(t), SPRING + (CEIL - SPRING)*sin(t)) for t in (.2, .4, .65, .95, 1.25, HP)]; prof += [(-x, y) for x, y in prof[-2::-1]]
        ins = []
        for i, (x, y) in enumerate(prof): a, b = np.array(prof[max(i - 1, 0)]), np.array(prof[min(i + 1, len(prof) - 1)]); d = unit(b - a); ins.append((x - d[1]*.055, y + d[0]*.055))
        n = len(prof); V = [(x, y, z + w) for x, y in ins] + [(x, y, z - w) for x, y in ins] + [(x, y, z + w) for x, y in prof] + [(x, y, z - w) for x, y in prof]; Fc = []
        for i in range(n - 1): Fc += [[i, i + 1, n + i + 1, n + i], [2*n + i, 2*n + i + 1, i + 1, i], [n + i, n + i + 1, 3*n + i + 1, 3*n + i]]
        p.poly(V, Fc, 'rib', 30)
    # floor boards
    nx, nz = 16, 44; xs = np.linspace(-HW, HW, nx + 1); zs = np.linspace(Z1, Z0, nz + 1); V = [(x, F, z) for z in zs for x in xs]; by = {}; rng = np.random.default_rng(5)
    for i in range(nx):
        o = int(rng.integers(0, 5)); m = 'plank_a'
        for j in range(nz):
            if (j + o) % 5 == 0 or j == 0: m = ('plank_a', 'plank_b', 'plank_c')[int(rng.integers(0, 3))]
            a = j*(nx + 1) + i; by.setdefault(m, []).append([a + nx + 1, a + nx + 2, a + 1, a])
    for m, f in by.items(): p.poly(V, f, m, 10, flip=True)
def mural(q, day):
    """Front: the sun comes up behind the cab door, over the Ghats. Rear: a night with a moon. Flat shapes on the wall, u = x, seen along +z."""
    b = F + .65; xs = np.linspace(-HW, HW, 41); top = lambda x: vault(min(abs(x), HW*.9999))
    def shape(pts, m, k):                                                  # whatever covers the doorway is cut away: left of it, right of it, above it
        cut = lambda P, a, b, c: [q for (x0, y0), (x1, y1) in zip(P, P[1:] + P[:1]) for d0, d1 in [(a*x0 + b*y0 - c, a*x1 + b*y1 - c)] for q in ([(x0, y0)] if d0 >= 0 else []) + ([(x0 + (x1 - x0)*d0/(d0 - d1), y0 + (y1 - y0)*d0/(d0 - d1))] if d0*d1 < 0 else [])]
        P = [(float(x), float(y)) for x, y in pts]; y1 = F + DH + .44; mid = cut(cut(P, 1, 0, -DW), -1, 0, -DW); sides = [cut(P, -1, 0, DW), cut(P, 1, 0, DW)]       # a seam at y1 gives the light a row of corners above the display
        for Q_ in [cut(mid, 0, 1, F + DH), *sides]:
            for q_ in (cut(Q_, 0, 1, y1), cut(Q_, 0, -1, -y1)):
                if len(q_) > 2: flat_(q_, m, k)
    def flat_(pts, m, k): P = np.array([(x, y, -.003*k) for x, y in pts]); n = np.cross(P[1] - P[0], P[2] - P[0])[2]; P = P if n < 0 else P[::-1]; q.raw(P, [(0, 0, -1)]*len(P), [(0, i, i + 1) for i in range(1, len(P) - 1)], m)
    def hills(h, m, k):
        for x0, x1 in zip(xs[:-1], xs[1:]): shape([(x0, b), (x1, b), (x1, max(b + .01, min(top(x1), h(x1)))), (x0, max(b + .01, min(top(x0), h(x0))))], m, k)
    if day:
        for x0, x1 in zip(xs[:-1], xs[1:]): shape([(x0, b), (x1, b), (x1, top(x1)), (x0, top(x0))], 'mural_sky', 1)
        c = np.array([0, b + .10]); n = 13
        for i in range(n):                                                 # rays up to the vault
            a0, a1 = PI*(i + .22)/n, PI*(i + .78)/n; P = []
            for a, r in ((a0, 1.18), (a1, 1.18), (a1, 9), (a0, 9)):
                d = np.array([cos(a), sin(a)]); t = r
                if r > 2: t = next(t for t in np.arange(1.2, 4, .01) if abs(d[0]*t) > HW - .02 or c[1] + d[1]*t > top(d[0]*t) - .02)
                P.append(c + d*t)
            shape(P, 'mural_ray', 2)
        shape([c + 1.08*np.array([cos(a), sin(a)]) for a in np.linspace(0, PI, 25)], 'yellow', 2)
        hills(lambda x: b + .34 + .20*sin(x*2.1 + 1) + .10*sin(x*5.3), 'mural_far', 3); hills(lambda x: b + .16 + .12*sin(x*3.1 + 3) + .05*sin(x*7.1), 'teal', 4)
    else:
        for x0, x1 in zip(xs[:-1], xs[1:]): shape([(x0, b), (x1, b), (x1, top(x1)), (x0, top(x0))], 'mural_night', 1)
        a = np.linspace(-1.9, 1.9, 13); m = np.array([-1.30, F + 1.95]); O = [m + .24*np.array([cos(t), sin(t)]) for t in a]; I = [m + np.array([.02 + .20*cos(t)*.35, .235*sin(t)*.99]) for t in a]
        for i in range(12): shape([O[i], O[i + 1], I[i + 1], I[i]], 'rug_y', 2)
        rng = np.random.default_rng(8)
        for i in range(34):
            x, y = rng.uniform(-2.15, 2.15), rng.uniform(F + 1.25, CEIL - .1); s = rng.uniform(.02, .045)
            if y > top(x) - .08 or abs(x) < .75 and y < F + 2.35 or .7 < x < 2.0 and y < F + 1.85 or math.hypot(x + 1.3, y - F - 1.95) < .34: continue
            shape([(x - s, y), (x, y - s*.35), (x + s, y), (x, y + s*.35)], 'cream', 2); shape([(x, y - s), (x + s*.35, y), (x, y + s), (x - s*.35, y)], 'cream', 2)
        hills(lambda x: b + .30 + .18*sin(x*1.9 + 2) + .08*sin(x*5.9), 'mural_hill', 3)
DW, DH = .60, 2.10                                                       # half the width and the height of the doorway
def arch(w, h, z, r=.26, n=6): return [(w, F, z), (w, F + h - r, z)] + [(w - r + r*cos(a), F + h - r + r*sin(a), z) for a in np.linspace(0, HP, n)[1:]] + [(-(w - r + r*cos(a)), F + h - r + r*sin(a), z) for a in np.linspace(HP, 0, n)] + [(-w, F, z)]
def doorway(q):
    """The frame round the opening and its threshold, in the frame of the front wall (z = 0 is the wall, the room lies at -z)."""
    a, b, c, d, e = arch(DW, DH, .08, .05), arch(DW, DH, -.045, .05), arch(DW + .02, DH + .02, -.06, .07), arch(DW + .085, DH + .085, -.06, .14), arch(DW + .10, DH + .10, 0, .15); n = len(a)
    q.poly(a + b + c + d + e, [[k*n + i, k*n + i + 1, (k + 1)*n + i + 1, (k + 1)*n + i] for k in range(4) for i in range(n - 1)], 'sill', 40, flip=False)
    o = [(x + (.75 if x > 0 else -.75), y + (.55 if y > F + .1 else 0), z) for x, y, z in a]; q.poly(a + o, [[i, i + 1, n + i + 1, n + i] for i in range(n - 1)], 'wall', 20, flip=True)       # the outside of the wall, seen from the gangway; the leaves run between the two
    quad(q, (-DW, F + .001, .08), (2*DW, 0, 0), (0, 0, -.14), 'brass', 3, 1)
def leaf_door(q, s, col, pane='glass_c'):
    """One sliding leaf; s = 1: at x 0 .. 0.62, s = -1: its mirror image. A round window is shared by the pair, and both faces are finished."""
    w, z0, z1 = DW + .02, .024, .062; h = Part(); y0, y1 = F - .01, F + DH + .02; R, yc = .33, F + 1.30
    for z, e in ((z0, -1), (z1, 1)):
        a = Part(); A = np.linspace(-HP, HP, 15); C_ = [(R*cos(t), yc + R*sin(t)) for t in A]; O = [(0, y0), (w*.5, y0)] + [(w, y0 + (y1 - y0)*k/10) for k in range(11)] + [(w*.5, y1), (0, y1)]; B_ = [((a_[0] + b_[0])/2, (a_[1] + b_[1])/2) for a_, b_ in zip(C_, O)]      # the face runs round half a window
        a.poly([(x, y, z) for L_ in (C_, B_, O) for x, y in L_], [[k*15 + i, k*15 + i + 1, k*15 + 16 + i, k*15 + 15 + i] for k in (0, 1) for i in range(14)], col, 5, flip=e > 0)
        a.poly([(0, yc, z - e*.008)] + [(x, y, z - e*.008) for x, y in C_], [[0, i + 1, i + 2] for i in range(14)], pane, 5, flip=e < 0)
        for k, m in ((.02, .10), (-.09, -.045)): a.poly([(u, yc + v, z - e*.006) for u, v in ((.04, s*e*.04 + k), (.04, s*e*.04 + m), (.17, s*e*.17 + m), (.17, s*e*.17 + k))], [[0, 1, 2, 3]], 'cream', 5, flip=e > 0)       # the shine on the glass
        r = lambda k, d: [((R + k)*cos(t), yc + (R + k)*sin(t), z + e*d) for t in A]; a.poly(r(-.012, -.008) + r(-.006, .010) + r(.040, .010) + r(.046, 0), [[k*15 + i, k*15 + i + 1, (k + 1)*15 + i + 1, (k + 1)*15 + i] for k in range(3) for i in range(14)], 'brass', 40, flip=e > 0)
        bx(a, (w/2 + .01, F + .15, z + e*.004), (w - .08, .20, .008), 'brass', faces='xXyY' + ('Z' if e > 0 else 'z')); box(a, (.075, F + .72, z + e*.006), (.05, .30, .014), 'brass', .005)
        for i in range(5): x = .10 + i*.105; a.poly([(x - .040, F + .42, z + e*.002), (x, F + .36, z + e*.002), (x + .040, F + .42, z + e*.002), (x, F + .48, z + e*.002)], [[0, 1, 2, 3]], 'yellow' if i % 2 else 'cream', 5, flip=e < 0)
        h.merge(a)
    for x, f in ((0, True), (w, False)): h.poly([(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)], [[0, 1, 2, 3]], 'rubber' if x == 0 else col, 5, flip=not f)
    q.merge(h, None if s > 0 else MX)
LEAVES = []
def leaf_light():
    """The leaves touch each other and stand in the frame's shadow, so rays from their few corners say nothing: they take the light of the wall beside them, a little less near the frame."""
    v, nn, t, m = next(n for n in NODES if n['name'] == 'coach_shell')['arr']; col = next(n for n in NODES if n['name'] == 'coach_shell')['col']
    out = np.abs(v[:, 2]) > Z1 + .07; col[out] = [.8, .42, .72]                # what one sees from the gangway only
    for n in NODES:
        if not n['name'].startswith('door_'): continue
        e = 1 if 'front' in n['name'] else -1; w = (np.abs(v[:, 2] - e*Z1) < .001) & (np.abs(nn[:, 2] + e) < .01) & (np.abs(np.abs(v[:, 0]) - 1.1) < .35) & (v[:, 1] < F + 2.3); fit = [np.polyfit(v[w, 1], col[w, k], 1) for k in (1, 2)]
        p, q = n['arr'][:2]; x, y = np.abs(p[:, 0]), p[:, 1]; near = np.minimum(np.maximum(DW - x, 0), np.minimum(np.maximum(F + DH - y, 0), np.maximum(y - F, 0) + .05)); ao = 1 - .42*np.exp(-near/.10); inn = q[:, 2]*e < .3
        n['col'] = np.stack([ao, np.where(inn, np.polyval(fit[0], y), .42), np.where(inn, np.polyval(fit[1], y), .72)], 1)*np.stack([np.ones_like(ao), .55 + .45*ao, .55 + .45*ao], 1)
def ends(p, D):
    """The two end walls, each with a door in the middle and a display above it."""
    for e, nm in ((1, 'f'), (-1, 'r')):
        q = Part(); xs = np.concatenate([np.linspace(-HW, -DW, 6), np.linspace(-DW, DW, 5)[1:-1], np.linspace(DW, HW, 6)])                 # built for the front wall seen from inside: u = x, normal -z; the rear one is turned by 180 degrees
        ys = [F, F + .3, F + .6, F + .65, F + 1.1, F + 1.5, F + 1.8, F + DH, F + DH + .44]
        for x0, x1 in zip(xs[:-1], xs[1:]):
            y0, y1 = vault(x0), vault(x1); L0, L1 = ys + [(ys[-1] + y0)/2, y0], ys + [(ys[-1] + y1)/2, y1]
            for j in range(len(L0) - 1):
                if abs(x0 + x1)/2 > DW or j >= 7: q.raw([(x0, L0[j], 0), (x1, L1[j], 0), (x1, L1[j + 1], 0), (x0, L0[j + 1], 0)], [(0, 0, -1)]*4, [(0, 2, 1), (0, 3, 2)], 'panel' if j < 2 else 'sill' if j == 2 else 'wall')
        mu = Part(); mural(mu, e > 0); M = T4((0, 0, Z1)) if e > 0 else T4((0, 0, Z0), ry(180)); D.merge(mu, M)
        # an open doorway in a yellow frame; its two leaves are nodes of their own
        doorway(q); yd = F + DH + .27
        for s, k in ((1, 'l'), (-1, 'r')): a = Part(); leaf_door(a, s*e, 'blue' if e > 0 else 'coral'); b = Part(); b.merge(a, M); LEAVES.append((f'door_{"front" if e > 0 else "rear"}_{k}', b))
        box(q, (0, yd, -.05), (1.02, .22, .09), 'ink', .025)
        for sx in (-1, 1): box(q, (sx*.60, yd, -.05), (.10, .22, .07), 'sill', .02)
        import carkit; carkit.ID[:] = [4, 'adda', 'Adda']; carkit.nameboard(q, F + 2.73, 0, .9)                                    # number and name as in the other coaches
        p.merge(q, M); place(f'pl_info_{nm}', (0, yd, e*(11.9 - .098)), (0, 0, -e), .90, .13)
        g = Part(); garland(g, (-.755, F + DH + .16, -.10), (.755, F + DH + .16, -.10), .10, 18, .052)
        for sx in (-1, 1): garland(g, (sx*.755, F + DH + .14, -.10), (sx*.755, F + 1.55, -.10), 0, 7, .044, ('yellow', 'saffron'))
        p.merge(g, M)
    # front: a colour light signal, green; and a round picture of the hills
    c = at(-1.05, 1.30, Z1 - .08); box(p, c, (.22, .62, .12), 'ink', .05); cyl(p, c - [0, .55, 0], .03, 1.1, 'Y', 'steel', 8)
    for i, m in enumerate(('red', 'sill', 'green')): disc(p, c + [0, .19 - i*.19, -.063], .068, m if i == 2 else 'terracotta' if i == 0 else 'brass', 14, 0, rx(-90))
    # rear: a pin board with photographs and small notes
    c = at(1.35, 1.40, Z0 + .04); box(p, c, (1.10, .72, .05), 'rib', .02); bx(p, c + [0, 0, .026], (1.0, .62, .006), 'cream')
    for i, (x, y, w, h, m) in enumerate(((-.34, .13, .22, .17, 'teal'), (-.06, .15, .18, .22, 'yellow'), (.26, .12, .26, .18, 'coral'), (-.30, -.14, .18, .2, 'pink'), (0, -.13, .26, .17, 'blue'), (.32, -.14, .17, .22, 'saffron'))):
        R = rz((-1)**i*(3 + i)); bx(p, c + [x, y, .032], (w, h, .004), 'paper', R); bx(p, c + [x, y + .012, .035], (w*.84, h*.70, .003), m, R); bead(p, c + [x, y + h*.45, .04], .014, 'red', 6, 3)

# ------------------------------------------------------------------ on the floor: the runner with a track, the round rug
def runner(p, z0, z1):
    n = max(1, round((z0 - z1)/.5)); y = F + .008; quad(p, (-.52, y, z1), (0, 0, z0 - z1), (1.04, 0, 0), 'runner', n, 4)
    for s in (1, -1): quad(p, (s*.52 - .03, y + .004, z1), (0, 0, z0 - z1), (.06, 0, 0), 'runner_e', n, 1)
    m = int((z0 - z1)/.42); o = (z0 - z1 - m*.42)/2
    for i in range(m): zc = z1 + o + .21 + i*.42; quad(p, (-.40, y + .004, zc - .065), (0, 0, .13), (.80, 0, 0), 'sleeper', 1, 2)
    for s in (1, -1): quad(p, (s*.26 - .03, y + .008, z1), (0, 0, z0 - z1), (.06, 0, 0), 'rail', n, 1)
def warli(p, c, a, s, y, k):
    """One dancer of the circle: two triangles, a round head, bent legs, arms that reach the neighbours. Feet towards the rim, drawn flat."""
    out = np.array([cos(a), 0, sin(a)]); c = np.array([c[0], 0, c[1]]) + out*1.335; tan = np.array([-sin(a), 0, cos(a)]); P = lambda u, v: tuple(c - out*v*s + tan*u*s + [0, y, 0])
    def line(a_, b_, w=.062): a_, b_ = np.array(a_), np.array(b_); d = unit(b_ - a_); q = np.array([-d[1], d[0]])*w/2; flat(p, [P(*(a_ + q)), P(*(b_ + q)), P(*(b_ - q)), P(*(a_ - q))], 'warli')
    flat(p, [P(-.20, .86), P(.20, .86), P(0, .52)], 'warli'); flat(p, [P(-.15, .24), P(.15, .24), P(0, .58)], 'warli')
    h = [P(.11*cos(t) + .02*k, 1.04 + .115*sin(t)) for t in np.linspace(0, 2*PI, 8, endpoint=False)]; flat(p, h, 'warli')
    for q in (1, -1): line((q*.10, .26), (q*.17 + .05*k, .12)); line((q*.17 + .05*k, .12), (q*.12 - .02*k, -.05)); line((q*.18, .84), (q*.36, .64)); line((q*.36, .64), (q*.52, .80 if k*q > 0 else .80))
def rug(p):
    x, z = ADDA; y = F + .010; L = .004
    disc(p, (x, y, z), RUG, 'rug_y', 60, 1.55); disc(p, (x, y, z), 1.55, 'rug_b', 60, 1.42); disc(p, (x, y, z), 1.42, 'rug_c', 60, 1.38); disc(p, (x, y, z), 1.38, 'rug_r', 60, .80, rings=2); disc(p, (x, y, z), .80, 'rug_c', 60, .76); disc(p, (x, y, z), .76, 'rug_b', 40, 0, rings=2)
    for i in range(72): a = 2*PI*(i + .5)/72; c = np.array([x + 1.485*cos(a), y + L, z + 1.485*sin(a)]); r = .034; e, t = np.array([cos(a), 0, sin(a)]), np.array([-sin(a), 0, cos(a)]); flat(p, [c + e*r*1.3, c + t*r, c - e*r*1.3, c - t*r], 'rug_y' if i % 2 else 'rug_c')
    n = 15
    for i in range(n): warli(p, ADDA, 2*PI*i/n, .47, y + L, 1 if i % 2 else -1)
    # what the dancers' feet stand off from: the turning centre with its lotus. (feet are drawn at the rim side of the band)
    def petals(n, r0, r1, w, m, k, off=0.):
        for i in range(n):
            a = 2*PI*(i + off)/n; e, t = np.array([cos(a), 0, sin(a)]), np.array([-sin(a), 0, cos(a)]); o = np.array([x, y + L*k, z]); q = [(r0, 0), (r0 + (r1 - r0)*.35, .8), (r0 + (r1 - r0)*.6, 1), (r0 + (r1 - r0)*.85, .5), (r1, 0)]
            flat(p, [o + e*d + t*s*w for d, s in q] + [o + e*d - t*s*w for d, s in q[-2:0:-1]], m)
    petals(16, .30, .73, .066, 'rug_y', 1); petals(16, .36, .66, .034, 'rug_o', 2); petals(16, .60, .72, .022, 'rug_c', 1, .5); petals(8, .06, .42, .085, 'rug_c', 3, .5); petals(8, .06, .36, .055, 'rug_r', 4, .5); petals(8, .04, .26, .045, 'rug_y', 5); disc(p, (x, y + L*6, z), .075, 'rug_o', 14)

# ------------------------------------------------------------------ furniture
def booths(p):
    for b, zc in enumerate(BOOTHS):
        for s in (1, -1):
            z = lambda d: zc + s*d; col = ('blue', 'saffron', 'blue')[b]; bk = ('blue', 'saffron', 'blue')[b]
            cush(p, at(1.665, .06, z(.90)), (1.20, .12, .50), 'wood', .02)
            for i, x in enumerate((1.32, 1.96)):
                cush(p, at(x, .175, z(.90)), (.63, .17, .64), col, .07, .10); cush(p, at(x, .40, z(1.25)), (.63, .38, .20), bk, .08, .09, rx(s*5)); seat(x, z(.90), PI if s > 0 else 0, .26, 'booth', (.70, z(.90)))
            cush(p, at(2.06, .37, z(1.10)), (.28, .24, .11), 'yellow' if col != 'yellow' else 'coral', .06, .08, rx(s*14) @ rz(s*9))
            block(1.02, z(.58), HW, z(1.53))
        table(1.68, zc, F + .42, .42); cush(p, at(1.68, .385, zc), (1.16, .07, .66), 'top', .03, .16, n=3); cush(p, at(1.68, .335, zc), (1.10, .04, .60), 'wood', .015, .14, n=3); lathe(p, [(0, .24), (.03, .24), (.06, .10), (.30, .08), (.33, .16)], at(1.72, 0, zc), 'Y', 'wood_d', 12, 45); block(1.10, zc - .33, 2.26, zc + .33)
        # on the table, close to the window
        t = F + .42; glass(p, (2.02, t, zc - .15)); glass(p, (1.46, t, zc + .18))
        if b == 0: plate(p, (1.80, t, zc + .10), 3)
        if b == 1:
            for i in range(5): box(p, (1.62 + i*.035, t + .004 + i*.002, zc - .10 + .012*i*i*.4), (.075, .004, .11), 'paper' if i % 2 else 'cream', .001, ry(28 - i*14))
            plate(p, (2.05, t, zc + .15), 3)
        if b == 2: cush(p, (1.92, t + .02, zc + .12), (.20, .04, .27), 'coral', .008, .012, ry(12)); cush(p, (1.92, t + .055, zc + .12), (.19, .03, .25), 'teal', .008, .012, ry(-6))
        lantern(p, (2.16, t, zc + .02), .9)
        # a hanging lamp
        c = np.array([1.62, 3.66, zc]); lathe(p, [(0, .20), (.05, .19), (.13, .11), (.17, .035), (.19, 0)], c, 'Y', 'brass', 16, 50); lathe(p, [(.012, 0), (.012, .185)], c, 'Y', 'lamp', 16, 50); lathe(p, [(.05, .19), (0, .20), (.012, .185)], c, 'Y', 'brass', 16, 50); cyl(p, (1.62, (c[1] + .19 + vault(1.62))/2, zc), .008, vault(1.62) - c[1] - .19, 'Y', 'ink', 6); lamp(c - [0, .02, 0], (0, -1, 0), 1.6)
    for i in range(4):                                                   # wooden walls between the booths, a round end towards the aisle
        z = BOOTHS[0] + BP/2 - i*BP; cush(p, at(1.655, .30, z), (1.27, .60, .15), 'wood', .05, .07, n=3)
def window_side(p):
    x = -2.10; cush(p, at(x, .52, 5.30), (.40, .06, 4.50), 'top', .025, .10); cush(p, at(x - .02, .475, 5.30), (.34, .04, 4.42), 'wood', .012)
    for z in (3.35, 5.30, 7.25): cush(p, at(-2.16, .24, z), (.20, .46, .07), 'wood_d', .02)
    block(-HW, 3.05, -1.90, 7.55); table(-2.08, 5.875, F + .55, .18)
    for i, z in enumerate((7.02, 5.88, 4.74, 3.60)):
        c = at(-1.56, 0, z); lathe(p, [(0, .18), (.025, .18), (.05, .05), (.20, .038), (.21, .10)], c, 'Y', 'brass', 10, 45); lathe(p, [(.20, .0), (.20, .16), (.23, .19), (.27, .185), (.30, .13), (.30, 0)], c, 'Y', ('yellow', 'coral', 'yellow', 'coral')[i], 16, 60)
        seat(-1.56, z, -HP, .30, 'stool', (-.92, z)); block(-1.76, z - .2, -1.36, z + .2)
    t = F + .55; glass(p, (-2.05, t, 6.80)); glass(p, (-2.10, t, 5.65)); plate(p, (-2.06, t, 5.30)); glass(p, (-2.05, t, 3.82))
    lantern(p, (-2.12, t, 7.30), .9); lantern(p, (-2.12, t, 3.35), .9)
    # a toy of the train itself, and field glasses
    for i, m in enumerate(('cream', 'cream', 'cream')): cush(p, (-2.10, t + .055, 4.62 - i*.185), (.075, .085, .175), m, .022, .025); bx(p, (-2.10, t + .045, 4.62 - i*.185), (.078, .016, .15), 'saffron'); bx(p, (-2.10, t + .07, 4.62 - i*.185), (.078, .018, .12), 'ink')
    ell(p, (-2.10, t + .048, 4.72), (.037, .040, .13), 'saffron', nu=10, nv=6); bx(p, (-2.10, t + .006, 4.43), (.03, .01, .62), 'steel')
    for s in (1, -1): cyl(p, (-2.08 + s*.032, t + .035, 6.25), .03, .13, 'Z', 'ink', 8, .01)
    # the long sofa
    zc = .60; cush(p, at(-1.90, .06, zc), (.72, .12, 3.12), 'wood', .02); cush(p, at(-2.18, .31, zc), (.20, .56, 3.16), 'coral', .08, .09, n=3)
    for s in (1, -1): cush(p, at(-1.90, .21, zc + s*1.56), (.74, .40, .19), 'coral', .08, .09, n=3)
    for i in range(4): z = zc + 1.08 - .72*i; cush(p, at(-1.81, .175, z), (.60, .17, .71), 'coral', .07, .10); seat(-1.80, z, HP, .26, 'sofa', (-.72 if i in (1, 2) else -.95, z + (.36 if i == 1 else -.36 if i == 2 else 0)))
    for z, m, a in ((1.90, 'yellow', 10), (1.32, 'blue', -8), (-.12, 'cream', 8), (-.70, 'yellow', -10)): cush(p, at(-2.03, .37, z), (.11, .25, .30), m, .06, .09, rx(a) @ rz(-12))
    block(-HW, zc - 1.66, -1.53, zc + 1.66); c = at(-1.19, 0, zc); lathe(p, [(0, 0), (0, .13), (.02, .13), (.04, .035), (.25, .03), (.255, .12)], c, 'Y', 'brass', 12, 45); cyl(p, c + [0, .275, 0], .22, .035, 'Y', 'top', 20, .012); block(-1.41, zc - .22, -.97, zc + .22); table(-1.19, zc, F + .292, .22)
    glass(p, c + [-.06, .292, .08]); box(p, c + [.04, .297, -.07], (.17, .01, .22), 'paper', .002, ry(20)); box(p, c + [.04, .304, -.07], (.13, .004, .04), 'blue', .001, ry(20))
    plant(p, -2.02, 2.62, .8, 'yellow', 1)
def lantern(p, c, s=1., m='kandil_y', pw=.35):
    c = np.asarray(c, float); lathe(p, [(0, .058*s), (.02*s, .058*s), (.025*s, .04*s)], c, 'Y', 'brass', 8, 85); lathe(p, [(.025*s, .040*s), (.075*s, .056*s), (.125*s, .040*s)], c, 'Y', m, 8, 60); lathe(p, [(.125*s, .046*s), (.15*s, .03*s), (.165*s, .008*s), (.18*s, 0)], c, 'Y', 'brass', 8, 85); lamp(c + [0, .30*s, 0], (0, -1, 0), pw)
def pouf(p, x, z, m, m2): c = at(x, 0, z); lathe(p, [(0, .20), (.03, .245), (.11, .262)], c, 'Y', m, 16, 60); lathe(p, [(.11, .262), (.14, .262)], c, 'Y', m2, 16, 60); lathe(p, [(.14, .262), (.21, .240), (.25, .17), (.26, .03), (.26, 0)], c, 'Y', m, 16, 60); lathe(p, [(.26, .03), (.27, .02), (.272, 0)], c, 'Y', m2, 8, 60)
def adda(p):
    face = lambda x, z: math.atan2(ADDA[0] - x, ADDA[1] - z)
    def divan(s, zs, col, pil):
        n = len(zs); zc, L = sum(zs)/n, abs(zs[0] - zs[1])*n; cush(p, at(s*1.92, .06, zc), (.70, .12, L + .40), 'wood', .03, .06)
        for z in zs: cush(p, at(s*1.90, .18, z), (.72, .16, L/n - .01), col, .07, .11); seat(s*1.84, z, -s*HP, .26, 'sofa', (s*1.22, z))
        for i, z in enumerate(zs): cush(p, at(s*2.15, .40, z), (.17, .36, L/n - .10), pil[i % len(pil)], .08, .13, rz(-s*10))
        for e in (1, -1): c = at(s*1.88, .33, zc + e*(L/2 + .08)); lathe(p, [(-.27, 0), (-.27, .05), (-.24, .09), (.24, .09), (.27, .05), (.27, 0)], c, 'X', pil[-1], 12, 50)
        block(s*1.54, zc - L/2 - .21, s*HW, zc + L/2 + .21)
    divan(1, (-2.75, -3.60, -4.45), 'teal', ('yellow', 'coral', 'yellow', 'pink')); divan(-1, (-4.85, -5.70, -6.55), 'blue', ('saffron', 'yellow', 'saffron', 'coral'))
    for x, z, m, m2 in ((1.74, -5.62, 'saffron', 'cream'), (1.68, -6.50, 'pink', 'yellow'), (-1.68, -2.45, 'yellow', 'coral'), (-1.76, -3.30, 'teal', 'cream')):
        pouf(p, x, z, m, m2); d = unit(np.array([ADDA[0] - x, ADDA[1] - z])); seat(x, z, face(x, z), .26, 'sofa', (x + d[0]*.55, z + d[1]*.55)); block(x - .25, z - .25, x + .25, z + .25)
    plant(p, 1.98, -7.30, 1.15, 'terracotta', 2)
    c = at(-1.92, .17, -3.90); lathe(p, [(-.25, 0), (-.25, .125), (-.22, .14), (0, .17), (.22, .14), (.25, .125), (.25, 0)], c, 'Z', 'wood', 14, 50)       # a dholak waits for its player
    for s in (1, -1): lathe(p, [(s*.255 - .02*0, .118), (s*.256, 0)], c, 'Z', 'cream', 14, 50); lathe(p, [(s*.21, .146), (s*.235, .143)] if s > 0 else [(-.235, .143), (-.21, .146)], c, 'Z', 'red', 14, 50)
    block(-2.1, -4.17, -1.74, -3.63)
    for x, z, s in ((1.98, -1.90, 1.5), (-1.98, -1.90, 1.5), (-1.99, -7.32, 1.5)): lantern(p, at(x, 0, z), s*1.25, 'kandil_o', .7); block(x - .1, z - .1, x + .1, z + .1)
    # lights on strings between the arches, paper lanterns
    H = lambda s, z: np.array([s*2.02, vault(2.02) - .06, z]); A = RIBS[2:]                              # 1.65, -1.65, -4.95, -8.25
    for a, b, sag in ((H(1, -1.65), H(-1, -4.95), .22), (H(-1, -1.65), H(1, -4.95), .22), (H(1, -4.95), H(-1, -8.25), .22), (H(-1, -4.95), H(1, -8.25), .22), *[(np.array([s_*2.19, 3.60, a_]), np.array([s_*2.19, 3.60, a_ - 1.65]), .12) for s_ in (1, -1) for a_ in (-1.65, -3.30, -4.95, -6.60)]):
        n = 10 if sag > .15 else 6; f = lambda t: a + (b - a)*t + [0, (0 if sag < .15 else .34*sin(PI*t)) - sag*4*t*(1 - t)*(.5 if sag > .15 else 1.2), 0]; tube(p, [f(i/8) for i in range(9)], .006, 'ink', 3, caps=False)
        for i in range(n): c = f((i + .5)/n) - [0, .035, 0]; bead(p, c, .034, 'bulb', *((6, 3) if sag > .15 else (8, 3))); (lamp(c - [0, .05, 0], (0, -1, 0), .5) if i % 3 == 1 else None)
    for x, z, m, s, dy in ((0, -3.30, 'kandil_o', 1.0, 0), (.95, -4.95, 'kandil_p', .8, .03), (-.95, -4.95, 'kandil_y', .8, .03), (0, -6.60, 'kandil_o', 1.0, 0)):
        c = np.array([x, 3.90 + dy, z]); lathe(p, [(-.15*s, .07*s), (-.13*s, .10*s), (0, .175*s), (.13*s, .10*s), (.15*s, .07*s)], c, 'Y', m, 8, 20); lathe(p, [(-.155*s, 0), (-.15*s, .078*s), (-.13*s, .082*s)], c, 'Y', 'brass', 8, 20); lathe(p, [(.13*s, .082*s), (.15*s, .078*s), (.17*s, 0)], c, 'Y', 'brass', 8, 20)
        for i in range(8): a = 2*PI*(i + .5)/8; r = .078*s; bx(p, c + [r*cos(a), -.23*s, r*sin(a)], (.022, .15*s, .006), 'paper' if i % 2 else 'pink', ry(-math.degrees(a) + 90))
        cyl(p, (x, (c[1] + .16*s + vault(x))/2, z), .006, vault(x) - c[1] - .16*s, 'Y', 'ink', 6); lamp(c - [0, .2, 0], (0, -1, 0), .8)
def signs(p):
    """Yellow station boards, black letters on both sides: where am I, and where is the chai?"""
    for s, z, w in (('ADDA', -1.65, 1.15), ('CHAI POINT', 8.25, 1.85)):
        y = 3.88; box(p, (0, y, z), (w, .30, .05), 'yellow', .02)
        for e in (1, -1): R = Q.facing((0, 0, e)); text(p, s, (0, y, z + e*.0265), R, .18, 'ink')
        for x in (-w*.38, w*.38): cyl(p, (x, (y + .15 + vault(x))/2, z), .012, vault(x) - y - .15, 'Y', 'ink', 6)
def chai(p):
    x0, x1, z0, z1, h = 1.04, 1.46, 8.55, 10.95, .58; zc, L = (z0 + z1)/2, z1 - z0
    pbox(p, (x0, F + .06, z0), (x1, F + h, z1), 'blue', 'xXzZ', .3); pbox(p, (x0 + .04, F, z0 + .04), (x1, F + .06, z1 - .04), 'wood_d', 'xzZ', .5); cush(p, at((x0 + x1)/2 - .02, h + .025, zc), (x1 - x0 + .12, .07, L + .10), 'top', .03, .09, n=3); block(x0 - .08, z0 - .06, x1 + .06, z1 + .06)
    n = 8                                                               # painted front, as on a lorry: sunflowers and a border
    for i in range(n):
        z = z0 + L*(i + .5)/n; m = ('yellow', 'saffron')[i % 2]
        for k in range(9): a = 2*PI*k/9; q = lambda d, t: (x0 - .004, F + .325 + d*sin(a) + t*cos(a), z + d*cos(a) - t*sin(a)); p.raw([q(.03, 0), q(.075, .026), q(.112, 0), q(.075, -.026)], [(-1, 0, 0)]*4, [(0, 2, 1), (0, 3, 2)], m)
        disc(p, (x0 - .008, F + .325, z), .042, 'cream', 10, 0, rz(90))
        for y in (.12, .525): V = [(x0 - .004, F + y - .04, z - L/n*.45), (x0 - .004, F + y + .045, z), (x0 - .004, F + y - .04, z + L/n*.45)]; p.raw(V, [(-1, 0, 0)]*3, [(0, 2, 1)], 'cream' if i % 2 else 'coral')
    # low shelf under the window, with tins
    pbox(p, (2.06, F, z0), (HW, F + .66, z1), 'wood', 'xzZ', .4); cush(p, at(2.17, .68, zc), (.28, .05, L + .04), 'top', .02); block(2.05, z0, HW, z1)
    for i, m in enumerate(('red', 'yellow', 'teal', 'coral', 'blue')): z = 9.05 + i*.17; cyl(p, at(2.18, .79, z), .068, .17, 'Y', m, 10, .012); lathe(p, [(0, .06), (.02, .055), (.022, 0)], at(2.18, .872, z), 'Y', 'brass', 10, 50)
    for i in range(5): glass(p, at(2.14 + (i % 2)*.09, .705, 10.05 + i*.10))
    # posts, a striped awning with a scalloped hem, the menu on top
    for z in (z0, z1): cyl(p, (x0 - .02, F + 1.0, z), .028, 1.90 + .0, 'Y', 'wood', 10); 
    n = 8; za, zb = 11.08, 8.42; w = (za - zb)/n; A = [(2.24, 3.42), (1.75, 3.24), (1.30, 3.10), (.92, 3.02)]
    for i in range(n):
        m = 'saffron' if i % 2 else 'cream'; a, b = za - i*w, za - (i + 1)*w; V = [(x, y, z) for x, y in A for z in (a, b)]; Fc = [[2*k, 2*k + 1, 2*k + 3, 2*k + 2] for k in range(3)]; p.poly(V, Fc, m, 40); p.poly([(x, y - .012, z) for x, y, z in V], Fc, m, 40, flip=True)
        c = (a + b)/2; r = w/2; hem = [(.92, 3.02, a), (.915, 2.95, a)] + [(.912, 2.95 - r*.75*sin(t), c + r*cos(t)) for t in np.linspace(0, PI, 7)[1:-1]] + [(.915, 2.95, b), (.92, 3.02, b)]; p.poly(hem, [list(range(len(hem)))], m, 80, flip=True); p.poly([(x + .008, y, z) for x, y, z in hem], [list(range(len(hem)))], m, 80)
    c = np.array([1.52, 3.36, 8.36]); box(p, c, (1.16, .62, .05), 'board', .03)
    for e in (1, -1): box(p, c + [0, e*.30, 0], (1.20, .04, .07), 'rib', .012); box(p, c + [e*.585, 0, 0], (.04, .62, .07), 'rib', .012)
    place('pl_menu', c + [0, 0, -.0275], (0, 0, -1), 1.10, .54); lamp((1.35, 2.95, 9.1), (0, -1, 0), .9); lamp((1.35, 2.95, 10.4), (0, -1, 0), .9)
    for z in (9.1, 10.4): bead(p, (1.35, 3.0, z), .05, 'bulb', 8, 5)
    # what is on the counter: urn, kettle on its stove, glasses, samosas, a jar
    t = F + h + .06; c = np.array([1.24, t, 10.63]); lathe(p, [(0, .15), (.04, .16), (.05, .145), (.36, .145), (.39, .12), (.42, .05), (.44, .05), (.455, .02), (.48, .028), (.50, 0)], c, 'Y', 'brass', 14, 50); tube(p, [c + [-.14, .09, 0], c + [-.21, .09, 0], c + [-.22, .05, 0]], .016, 'steel', 6); lathe(p, [(.20, .147), (.24, .147)], c, 'Y', 'red', 14, 50)
    c = np.array([1.24, t, 10.18]); cush(p, c + [0, .03, 0], (.28, .06, .30), 'ink', .015); q = c + [0, .06, 0]; lathe(p, [(0, 0), (0, .12), (.05, .135), (.12, .115), (.17, .06), (.18, .05), (.19, .015), (.215, .02), (.22, 0)], q, 'Y', 'steel', 16, 50); tube(p, curve([q + [0, .06, -.11], q + [0, .09, -.18], q + [0, .16, -.21]], 5), [.028, .024, .02, .017, .015, .014], 'steel', 5); tube(p, curve([q + [0, .13, -.09], q + [0, .25, -.07], q + [0, .27, .03], q + [0, .13, .10]], 8), .012, 'ink', 6)
    box(p, (1.22, t + .01, 9.80), (.30, .02, .42), 'steel', .008)
    for i in range(6): glass(p, (1.15 + (i % 2)*.13, t + .02, 9.67 + (i//2)*.13), .12, .046)
    c = np.array([1.22, t, 8.99]); lathe(p, [(0, 0), (0, .17), (.03, .21), (.022, .19), (.015, 0)], c, 'Y', 'steel', 16, 40)
    for r, y, n_ in ((.115, .018, 6), (.055, .075, 3), (0, .13, 1)):
        for i in range(n_): samosa(p, c + [r*cos(2*PI*i/n_), y, r*sin(2*PI*i/n_)], .062, i*1.3)
    c = np.array([1.24, t, 8.68]); cyl(p, c + [0, .09, 0], .075, .18, 'Y', 'samosa', 12, .02); cyl(p, c + [0, .195, 0], .07, .035, 'Y', 'red', 12, .01)
    # two standing tables across the aisle
    for z in (10.55, 9.05):
        c = at(-1.68, 0, z); lathe(p, [(0, .24), (.03, .24), (.06, .05), (.52, .04), (.54, .16)], c, 'Y', 'wood_d', 12, 45); cyl(p, c + [0, .565, 0], .31, .05, 'Y', 'top', 18, .02); block(-1.99, z - .31, -1.37, z + .31); table(-1.68, z, F + .59, .31); glass(p, c + [.10, .59, .12]); glass(p, c + [-.12, .59, -.08])
    plate(p, at(-1.62, .59, 10.47)); plant(p, -1.98, 11.55, .85, 'coral', 0)
def rear(p):
    # luggage shelf: a steel trunk, a bedding roll, bags
    z0, z1 = -8.00, -9.85; zc, L = (z0 + z1)/2, z0 - z1; block(-HW, z0, -1.60, z1)
    for y in (.10, .70): cush(p, at(-1.94, y, zc), (.66, .05, L), 'wood', .015)
    for z in (z0 - .04, zc, z1 + .04): cush(p, at(-1.94, .36, z), (.64, .70, .06), 'wood', .015)
    c = at(-1.92, .30, -8.45); box(p, c, (.50, .32, .70), 'trunk', .03); 
    for z in (-.2, .2): bx(p, c + [0, 0, z], (.51, .33, .04), 'steel')
    bx(p, c + [.255, .05, 0], (.02, .08, .07), 'brass'); suitcase(p, at(-1.92, .32, -9.18), (.26, .38, .26), 'coral'); suitcase(p, at(-1.92, .30, -9.55), (.40, .34, .24), 'blue')
    c = at(-1.92, .87, -8.40); lathe(p, [(-.30, 0), (-.30, .10), (-.27, .145), (.27, .145), (.30, .10), (.30, 0)], c, 'Z', 'teal', 14, 50)
    for z in (-.15, .15): lathe(p, [(z - .025, .15), (z + .025, .15)], c, 'Z', 'wood_d', 14, 50)
    backpack(p, at(-1.90, .95, -9.02), (.32, .42, .30), 'yellow', ry(80)); suitcase(p, at(-1.92, .87, -9.50), (.42, .28, .50), 'pink')
    # the ticket examiner's desk
    c = at(-1.50, 0, -10.72); cush(p, c + [0, .47, 0], (.52, .06, 1.10), 'top', .025, .07); cush(p, c + [.17, .22, 0], (.06, .44, 1.0), 'blue_d', .02); 
    for s in (1, -1): cush(p, c + [0, .22, s*.48], (.40, .44, .06), 'blue_d', .02)
    bx(p, c + [.202, .28, 0], (.006, .16, .62), 'yellow'); text(p, 'TICKETS', c + [.2065, .28, 0], Q.facing((1, 0, 0)), .085, 'ink'); block(-1.76, -11.27, -1.24, -10.17); t = .50
    box(p, c + [-.05, t + .02, .05], (.24, .04, .34), 'coral', .008, ry(6)); bx(p, c + [-.05, t + .042, .05], (.21, .006, .31), 'paper', ry(6)); cyl(p, c + [.08, t + .02, -.22], .045, .04, 'Y', 'ink', 10); lathe(p, [(0, .035), (.03, .035), (.05, .016), (.09, .02), (.11, 0)], c + [.08, t + .04, -.22], 'Y', 'wood', 8, 50)
    q = c + [-.10, t, .42]; cyl(p, q + [0, .01, 0], .06, .02, 'Y', 'brass', 12); tube(p, curve([q, q + [0, .20, 0], q + [.05, .27, -.05]], 6), .010, 'brass', 6); lathe(p, [(-.03, .085), (.03, .05), (.05, 0)], q + [.06, .27, -.06], 'Y', 'yellow', 12, 85); lathe(p, [(-.026, 0), (-.026, .08)], q + [.06, .27, -.06], 'Y', 'lamp', 12, 50); lamp(q + [.06, .23, -.06], (0, -1, 0), .35)
    # carrom
    x, z = 1.52, -9.45; c = at(x, 0, z); cush(p, c + [0, .385, 0], (.80, .07, .80), 'wood_d', .02, .04); bx(p, c + [0, .422, 0], (.68, .006, .68), 'cream'); y = .427
    for sx in (1, -1):
        for sz in (1, -1): disc(p, c + [sx*.30, y, sz*.30], .036, 'ink', 10); cush(p, c + [sx*.28, .18, sz*.28], (.07, .36, .07), 'wood', .015)
        for a in (0, 1): bx(p, c + ([0, y, sx*.235] if a else [sx*.235, y, 0]), (.40, .002, .012) if a else (.012, .002, .40), 'red')
    disc(p, c + [0, y, 0], .085, 'red', 20, .075)
    for i, (u, v) in enumerate(((0, 0), (.05, .02), (-.02, .055), (-.05, -.02), (.02, -.055), (.16, .10), (-.18, .14), (.12, -.17), (-.09, -.13))): cyl(p, c + [u, y + .008, v], .022, .016, 'Y', 'red' if i == 0 else 'ink' if i % 2 else 'saffron', 10, .003)
    block(x - .4, z - .4, x + .4, z + .4); table(x, z, F + .427, .38)
    for dz, m, m2 in ((.78, 'teal', 'yellow'), (-.78, 'coral', 'cream')): pouf(p, x, z + dz, m, m2); seat(x, z + dz, PI if dz > 0 else 0, .26, 'stool', (x - .62, z + dz)); block(x - .25, z + dz - .25, x + .25, z + dz + .25)
    # books under the window, a clay water pot on its stand
    cush(p, at(2.10, .34, -11.10), (.36, .68, 1.10), 'wood', .02); bx(p, at(1.918, .35, -11.10), (.006, .54, 1.0), 'wood_d'); block(1.90, -11.67, HW, -10.53); rng = np.random.default_rng(3); cols = ('red', 'yellow', 'teal', 'blue', 'cream', 'pink', 'saffron')
    for y in (.09, .36):
        z = -10.63
        while z > -11.54: w = float(rng.uniform(.035, .07)); hh = float(rng.uniform(.17, .23)); bx(p, at(1.93, y + hh/2, z - w/2), (.05, hh, w*.92), cols[int(rng.integers(0, 7))], faces='xyYzZ'); z -= w
        bx(p, at(1.925, y - .012, -11.10), (.03, .022, 1.02), 'wood')
    c = at(2.02, 0, -8.02); cush(p, c + [0, .20, 0], (.36, .40, .36), 'wood', .03, .06); lathe(p, [(0, 0), (0, .08), (.06, .15), (.15, .175), (.24, .13), (.28, .075), (.31, .085), (.32, .06)], c + [0, .40, 0], 'Y', 'terracotta', 16, 60); lathe(p, [(.315, .095), (.33, .095), (.345, .02), (.37, .02), (.375, 0)], c + [0, .40, 0], 'Y', 'brass', 12, 50); block(1.84, -8.20, 2.20, -7.84)
def route(p):
    z, L = 0., 2.90; y, x = 3.675, HW*math.sqrt(1 - ((3.675 - SPRING)/(CEIL - SPRING))**2); n = unit((-1, -.12, 0)); c = np.array([x - .045, y, z]); box(p, c, (.05, .23, L + .08), 'ink', .02); place('pl_route', c + [-.0265, 0, 0], (-1, 0, 0), L, .19)

# ------------------------------------------------------------------ light
NR = 24 if DRAFT else 160; RAO = .40
ALBEDO = dict(vault=.80, wall=.72, reveal=.7, cream=.7, top=.75, panel=.12, sill=.45, rib=.32, plank_a=.36, plank_b=.33, plank_c=.42, runner=.08, wood=.25, wood_d=.1, lamp=.6)
def cast(V, N, bvh):
    L = Q.hemi(NR); a = np.where(np.abs(N[:, 1:2]) < .9, [[0, 1., 0]], [[1., 0, 0]]); X = unit(np.cross(a, N)); Y = np.cross(N, X); O = V + N*.003; D = np.einsum('rk,vkc->vrc', L, np.stack([X, Y, N], 1)); idx = np.full((len(V), NR), -1, np.int32); dist = np.full((len(V), NR), 1e3, np.float32)
    for k in range(len(V)):
        o = Vector(O[k])
        for j, d in enumerate(D[k].tolist()):
            h = bvh.ray_cast(o, d)
            if h[0] is not None: idx[k, j] = h[2]; dist[k, j] = h[3]
    sky = idx == -1; w = .42 + .58*np.clip(D[..., 1]*2.2 + .35, 0, 1); near = (dist < RAO) & ~sky; occ = np.where(near, (1 - np.minimum(dist, RAO)/RAO)**.6, 0).mean(1)
    # a ray that meets nothing must leave through a window or a skylight
    dx = np.where(np.abs(D[..., 0]) < 1e-6, 1e-6, D[..., 0]); t = (np.sign(dx)*HW - O[:, None, 0])/dx; y = O[:, None, 1] + t*D[..., 1]; z = O[:, None, 2] + t*D[..., 2]; ok = np.zeros(sky.shape, bool)
    for zc in WINZ: ok |= (abs(z - zc) < WW/2 + .02) & (y > WY0 - .02) & (y < WY1 + .02)
    dy = np.where(np.abs(D[..., 1]) < 1e-6, 1e-6, D[..., 1]); t = (4.34 - O[:, None, 1])/dy; x = np.abs(O[:, None, 0] + t*D[..., 0]); ok |= (t > -.2) & (x > SKY_X[0] - .3) & (x < SKY_X[1] + .3)
    return dict(idx=idx, ao=1 - occ, g0=(sky*w).mean(1), O=O, leak=float((sky & ~ok).mean()))
def bake():
    t0 = time.time(); S = [n for n in NODES if n['kind'] == 'static']; BV, BT, RHO, k = [], [], [], 0
    for n in S: n['arr'] = v, nn, t, m = n['part'].arrays(); n['at'] = k; BV.append(v); BT.append(t + k); RHO.append(np.array([ALBEDO.get(q, .3) for q in n['part'].names])[m]); k += len(v)
    nt = sum(len(t) for t in BT[:-1]); BV, BT, RHO = map(np.concatenate, (BV, BT, RHO)); NV = np.concatenate([n['arr'][1] for n in S]); bvh = BVHTree.FromPolygons([tuple(v) for v in BV], [tuple(t) for t in BT[:nt].tolist()], all_triangles=True)      # the decals come last and cast nothing
    P = np.array([c + R[:, 2]*.012 for _, c, R, w, h in PLACES]).reshape(-1, 3); PN = np.array([R[:, 2] for _, c, R, w, h in PLACES]).reshape(-1, 3); r = cast(np.concatenate([BV, P]), np.concatenate([NV, PN]), bvh); print(f'bake: {len(BV)} vertices, {len(BT)} triangles, {len(Q.LAMPS)} lamps, leak {r["leak"]*100:.2f} %, {time.time() - t0:.0f} s', flush=True)
    b0 = Q.lamps_direct(r['O'], np.concatenate([NV, PN]), bvh); tot = []
    for a in (r['g0'], b0):
        s, cur = a.copy(), a
        for _ in range(3): cur = np.where(r['idx'] >= 0, (cur[BT].mean(1)*RHO)[np.maximum(r['idx'], 0)], 0).mean(1); s = s + cur
        tot.append(s)
    G, B = tot; fl = (np.abs(BV[:, 1] - F) < .001) & (NV[:, 1] > .9); gg, gb = .52/np.median(G[:len(BV)][fl]), .58/np.median(B[:len(BV)][fl]); print(f'bake: floor daylight {np.median(G[:len(BV)][fl]):.3f} -> gain {gg:.2f}, lamps {np.median(B[:len(BV)][fl]):.3f} -> gain {gb:.3f}; {time.time() - t0:.0f} s')
    soft = lambda v: np.where(v < .7, v, .7 + .3*(1 - np.exp(-(v - .7)/.3))); col = np.stack([np.clip(r['ao'], 0, 1), np.sqrt(soft(G*gg)), np.sqrt(soft(B*gb))], 1)
    for n in S: n['col'] = col[n['at']:n['at'] + len(n['arr'][0])]
    pc = col[len(BV):]; return {q[0]: pc[i]**[1, 2, 2] for i, q in enumerate(PLACES)}, bvh

# ------------------------------------------------------------------ does the plan agree with the model?
def check(bvh):
    bad = []; down = lambda x, z, y=2.7: (lambda h: h[0].y - F if h[0] is not None else None)(bvh.ray_cast(Vector((x, y, z)), Vector((0, -1, 0))))
    inside = lambda x, z, m=0.: any(a - m < x < c + m and b - m < z < d + m for a, b, c, d in BLOCKS)
    for i, s in enumerate(SEATS):
        h = down(s['x'], s['z'], F + 1.2)
        if abs(h - s['h']) > .035: bad.append(f'seat {i}: top at {h:.3f}, plan says {s["h"]}')
        h = down(*s['front'], F + 1.2)
        if h > .05 or inside(*s['front']): bad.append(f'seat {i}: front {s["front"]} is not free ({h:.2f})')
    for t in TABLES:
        h = max(down(t['x'] + a*t['r']*.9, t['z'] + b*t['r']*.9, F + 1.3) for a, b in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)))
        if h < t['y'] - F - .01 or h > t['y'] - F + .16: bad.append(f'table {t}: {h:.3f}')
    n = 0
    for x in np.arange(-2.2, 2.21, .05):                                  # a walker is about 1.4 m tall: whatever is lower than that and higher than a carpet must lie in a block, and the aisle is free
        for z in np.arange(-11.75, 11.76, .05):
            h = down(x, z, F + 1.42)
            if h is None or any(math.hypot(x - a, z - b) < c for a, b, c in PLANTS) and h > .2 and abs(x) > .95: continue        # leaves give way
            if h > .06 and not inside(x, z, .03) and abs(z) < 11.75: n += 1; bad.append(f'({x:.2f}, {z:.2f}) is {h:.2f} high but not in a block') if n < 9 else None
            if abs(x) < .95 and (h > .06 or inside(x, z)): n += 1; bad.append(f'aisle blocked at ({x:.2f}, {z:.2f}) {h:.2f}') if n < 9 else None
    for k, (x, z, r) in SPOTS.items():
        if down(x, z, F + 1.42) > .05 or inside(x, z, .15): bad.append(f'spot {k} is not free')
    print(f'check: {len(SEATS)} seats, {len(TABLES)} tables, {len(BLOCKS)} blocks:', 'all agree with the model' if not bad else '\n  ' + '\n  '.join(bad)); return not bad

# ------------------------------------------------------------------ build and export
def corners(p):
    """The last hand's breadth of the side walls beside the end walls: room() draws it facing outwards, so one saw out there. (carkit.room() does the same for the other coaches.)"""
    for a, b in ((Z1, 11.55), (-11.55, Z0)):
        for s in (1, -1): quad(p, (s*(HW - .001), F, a), (0, 0, b - a), (0, SPRING - F, 0), 'wall', 1, 6, s > 0)
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); p, f, g, d = Part(), Part(), Part(), Part(); room(p, g); corners(p); print('room', sum(len(t) for t in p.T)); count = lambda: sum(len(t) for q in (p, f, d) for t in q.T); was = count()
    for q, fn in ((p, lambda q: (ends(q, d), route(q))), (d, lambda q: (runner(q, 11.55, ADDA[1] + RUG + .02), runner(q, ADDA[1] - RUG - .02, -11.55), rug(q))), (f, booths), (f, window_side), (f, adda), (f, signs), (f, chai), (f, rear)): fn(q); print(f'  {getattr(fn, "__name__", "")}: {count() - was} triangles'); was = count()
    node('coach_shell', p); node('coach_furniture', f); [node(k, q) for k, q in LEAVES]; node('decals', d); node('coach_glass', g, 'glass'); pcol, bvh = bake(); leaf_light(); check(bvh)
    export(dict(floor=F, hw=HW, z0=Z0, z1=Z1, ceil=CEIL, seats=SEATS, home=[4, 5, 6, 7, 8, 9, 10, 11], tables=TABLES, blocks=BLOCKS, spots=SPOTS, doors=dict(front=True, rear=True), windows=[[round(z - WW/2, 3), round(z + WW/2, 3), WY0, WY1] for z in WINZ], glass_x=GX, skylights=dict(x=SKY_X, w=SKY_W, y=round(vault(1.22), 3))), pcol)
def export(plan, pcol, out=None, name='lounge'):
    out = out or OUT
    names = sorted({m for n in NODES if n['kind'] == 'static' for m in n['part'].names} | {'glass'}); looks = {k: LOOKS.get(k, [0xbfd0d0, .5]) for k in names}; mat = bpy.data.materials.new(name); mat.use_backface_culling = True; gmat = bpy.data.materials.new('glass_' + name); gmat.use_backface_culling = False
    root = bpy.data.objects.new('coach', None); bpy.context.collection.objects.link(root); root['palette'] = ','.join(names); root['looks'] = json.dumps(looks, separators=(',', ':'))
    root['plan'] = json.dumps(plan, separators=(',', ':'))
    def matrix(c, R, s=(1, 1, 1)): B = np.eye(4); B[:3, :3] = C @ (R*np.asarray(s)) @ C.T; B[:3, 3] = C @ c; return Matrix(B.tolist())
    tot = 0; lo, hi = np.full(3, 9.), np.full(3, -9.)
    dn = NODES.pop([n['name'] for n in NODES].index('decals'))
    for n in NODES:
        q = n['part']; v, nn, t, m = n['arr'] if 'arr' in n else q.arrays(); col = n.get('col'); col = np.ones((len(v), 3)) if col is None else col; im = np.array([names.index(x) for x in q.names])[m]
        if n['name'] == 'coach_shell': a = dn['arr']; t = np.concatenate([t, a[2] + len(v)]); v, nn, col = np.concatenate([v, a[0]]), np.concatenate([nn, a[1]]), np.concatenate([col, dn['col']]); im = np.concatenate([im, np.array([names.index(x) for x in dn['part'].names])[a[3]]])
        ci, cm = t.ravel(), np.repeat(im, 3)
        uq, first, inv = np.unique(np.concatenate([np.round(v[ci]/1e-4), np.round(nn[ci]*400), cm[:, None]], 1).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = np.asarray(inv).ravel()
        cs = np.zeros((len(uq), 3)); np.add.at(cs, inv, col[ci]); mi = cm[first]; t = inv.reshape(-1, 3); v, nn, col = v[ci[first]], nn[ci[first]], cs/np.bincount(inv, minlength=len(uq))[:, None]; lo, hi = np.minimum(lo, v.min(0)), np.maximum(hi, v.max(0))
        me = bpy.data.meshes.new('geo_' + n['name']); me.from_pydata((v @ C.T).tolist(), [], t.tolist()); me.update(); me.materials.append(gmat if n['kind'] == 'glass' else mat); me.polygons.foreach_set('use_smooth', np.ones(len(t), bool)); me.normals_split_custom_set_from_vertices((nn @ C.T).tolist())
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); k = np.ones((len(v), 4), np.float32); k[:, :3] = np.minimum(1, np.round(col*256)*256/65535); ca.data.foreach_set('color', k.ravel()); me.color_attributes.active_color = ca
        # (256 steps of light that leave the low byte empty: a smaller file)
        uv = me.uv_layers.new(name='UVMap'); li = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', li); U = np.zeros((len(li), 2), np.float32); U[:, 0] = (mi[li] + .5)/len(names); U[:, 1] = .5; uv.data.foreach_set('uv', U.ravel())
        o = bpy.data.objects.new(n['name'], me); bpy.context.collection.objects.link(o); o.parent = root; tot += len(t); print(f'{n["name"]:18s} tris {len(t):6d} verts {len(v):6d}  ao {col[:, 0].mean():.2f} day {col[:, 1].mean():.2f} lamp {col[:, 2].mean():.2f}')
    for nm, c, R, w, h in PLACES: o = bpy.data.objects.new(nm, None); bpy.context.collection.objects.link(o); o.parent = root; o.matrix_basis = matrix(c, R, (w, h, 1)); o['bake'] = [round(float(x), 3) for x in pcol[nm]]
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=False, export_texcoords=True, export_normals=True, export_extras=True, export_tangents=False, export_animations=False, export_cameras=False, export_lights=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
    print(f'GLB {out} {os.path.getsize(out)/1e3:.0f} KB, {tot} triangles, extent {np.round(lo, 2)} {np.round(hi, 2)}, palette {len(names)}')
if __name__ == '__main__': main()
