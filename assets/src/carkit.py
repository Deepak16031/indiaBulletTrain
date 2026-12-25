"""LINE 508 - what all coaches of the party train share: floor, walls, vault and windows (from lounge.py), end walls with a doorway and
sliding doors or with a big window, the name board with the coach's number, wall pictures, baking, tests and export.

A coach is a script car_<id>.py beside this file:

    from carkit import *
    start('library', wood=[0x8a5a33, .15])                # which coach; name = [colour, shine, glow] changes the looks of a material
    room(p, g)                                              # floor, side walls with windows, vault, arches (p: solid, g: glass)
    doorway(p, 1); doorway(p, -1)                           # end walls with an open doorway, sliding doors, name board and display
    endwindow(p, g, 1, (-2., .95, F + .55, F + 2.45), door=(1.55, .41, 1.75))    # or, at the ends of the train, a big window
    ... seat(), table(), block(), cush(), lathe(), text() ... as in lounge.py ...
    finish(p, f, d, g, spots=dict(arrive=[0, 9, PI]))       # bakes, tests, writes public/models/car_<id>.glb and squeezes it

Run:  blender -b -P assets/src/car_<id>.py [-- --draft] [--out /path/x.glb]     then: node tools/cars-check.mjs <id>
Coordinates as in lounge.py: metres, +Z to the front, +X left, floor 1.25. e = 1 is the front end, e = -1 the rear end. at(x, y, z) counts y from the floor.
Doors: nodes door_front_l, door_front_r, door_rear_l, door_rear_r, closed at rest, origin 0. _l stands on +x and opens towards +x by 0.62 m, _r mirrored.
They run in a pocket inside the end wall (|z| 11.90 to 11.98). Each door has the colour of the coach behind it: that shows the way.
"""
import subprocess
import lounge as L
from lounge import *
from lounge import Q, K, cyl, text, np, bpy, math, os, sys, json, time, Matrix, Vector, BVHTree
# id, name, the colour one knows the coach by (dado, runner, number)
COACHES = [('front', 'Front lounge', 0xe8742c), ('library', 'Reading room', 0x2a5b43), ('seats', 'Window seats', 0x1b8fa3), ('games', 'Games room', 0xc43c6c), ('adda', 'Adda', 0x274a7c), ('dining', 'Dining car', 0xd29a1c), ('stage', 'Stage', 0x5e3d94), ('tail', 'Garden lounge', 0x5f9e45)]
DW, DH, SLIDE = .60, 2.10, .62                                            # half width and height of the doorway, way of a door leaf
LOOKS = L.LOOKS; ID = [0, 'front', 'Front lounge']; VIEW = []; SEATS, TABLES, BLOCKS, PLANTS = L.SEATS, L.TABLES, L.BLOCKS, L.PLANTS
def tone(c, k):
    """A colour k times as light (k < 1 darker), or mixed with white for k > 1."""
    q = [(c >> s) & 255 for s in (16, 8, 0)]; q = [v*k if k <= 1 else v + (255 - v)*(k - 1) for v in q]; return sum(int(min(255, max(0, round(v)))) << s for v, s in zip(q, (16, 8, 0)))
def start(id, **looks):
    i = next(k for k, c in enumerate(COACHES) if c[0] == id); ID[:] = [i, id, COACHES[i][1]]; c = COACHES[i][2]; bpy.ops.wm.read_factory_settings(use_empty=True)
    LOOKS.update(id=[c, .12], panel=[c, .12], runner=[tone(c, .52), 0], sleeper=[tone(c, .80), 0], runner_e=[0xf0a32c, 0], door_f=[COACHES[max(i - 1, 0)][2], .12], door_r=[COACHES[min(i + 1, 7)][2], .12], bare=[0x6d7178, .1]); LOOKS.update(looks); return i

def room(p, g):
    """The shell of lounge.py, plus the four corners of the side walls: there those faces look outwards, so that one sees out through them."""
    L.room(p, g)
    for a, b in ((Z1, 11.55), (-11.55, Z0)):
        for s in (1, -1): quad(p, (s*(HW - .001), F, a), (0, 0, b - a), (0, SPRING - F, 0), 'wall', 1, 6, s > 0)

# ------------------------------------------------------------------ end walls
_t = sorted([0, .12, .24, .42, .62, math.acos(SKY_X[1]/HW), (math.acos(SKY_X[1]/HW) + math.acos(SKY_X[0]/HW))/2, math.acos(SKY_X[0]/HW), 1.3, 1.44, HP])      # the vault's own corners, so that no slit is left
_VX, _VY = [HW*cos(t) for t in _t][::-1], [SPRING + (CEIL - SPRING)*sin(t) for t in _t][::-1]
vtop = lambda x: float(np.interp(abs(x), _VX, _VY))
def endmat(e): return T4((0, 0, Z1)) if e > 0 else T4((0, 0, Z0), ry(180))
"""End walls are drawn for the front one, seen from inside: x as in the coach, y height, z = 0 the wall, negative z into the room. The rear one is turned by 180 degrees: there local x is -x of the coach."""
def endgrid(q, holes, wall='wall'):
    """The wall itself without the holes [(x0, x1, y0, y1)]."""
    xs = sorted({round(v, 4) for v in [s*x for x in _VX for s in (1, -1)] + [v for h in holes for v in h[:2]]}); xs = [x for i, x in enumerate(xs) if not i or x - xs[i - 1] > 1e-3]
    xs = [a + (b - a)*k/m for a, b in zip(xs[:-1], xs[1:]) for m in [max(1, round((b - a)/.24))] for k in range(m)] + xs[-1:]
    base = sorted({round(v, 4) for v in [F, F + .3, F + .6, F + .65, F + .95, F + 1.25, F + 1.55, F + 1.8, F + 2.05, SPRING] + [v for h in holes for v in h[2:] if v < SPRING]}); hi = [h[3] for h in holes if h[3] >= SPRING]
    for x0, x1 in zip(xs[:-1], xs[1:]):
        y0, y1 = vtop(x0), vtop(x1); xm = (x0 + x1)/2; up = [v for v in hi if v < min(y0, y1) - .01 and any(h[3] == v and h[0] < xm < h[1] for h in holes)]
        fill = lambda y: base + up + [(base + up)[-1] + (y - (base + up)[-1])*k/3 for k in (1, 2, 3)]; L0, L1 = fill(y0), fill(y1)
        for j in range(len(L0) - 1):
            ym = (L0[j] + L0[j + 1])/2
            if any(h[0] < xm < h[1] and h[2] < ym < h[3] for h in holes): continue
            q.raw([(x0, L0[j], 0), (x1, L1[j], 0), (x1, L1[j + 1], 0), (x0, L0[j + 1], 0)], [(0, 0, -1)]*4, [(0, 2, 1), (0, 3, 2)], 'panel' if ym < F + .6 else 'sill' if ym < F + .65 else wall)
def arch(w, h, z, r=.20): return [(w, F, z), (w, F + h - r, z)] + [(w - r + r*cos(a), F + h - r + r*sin(a), z) for a in np.linspace(0, HP, 6)[1:]] + [(-(w - r + r*cos(a)), F + h - r + r*sin(a), z) for a in np.linspace(HP, 0, 6)] + [(-w, F, z)]
def strip(q, A, B, mat, ang=40, flip=False, close=False):
    """A band between two lines with equal point counts."""
    n = len(A); m = n if close else n - 1; q.poly(list(A) + list(B), [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(m)], mat, ang, flip)
def ringed(q, loop, corners, z, mat, back=False, low=None):
    """A flat face in the plane z with a rounded hole: loop as from rrect (same number of points for each corner), corners in the same order."""
    n, k = len(loop), len(loop)//4; O = [corners[i//k] for i in range(n)]; V = [(x, y, z) for x, y in loop] + [(x, y, z) for x, y in O]; T, B = [], []; yl = min(c[1] for c in corners)
    for i in range(n):
        j = (i + 1) % n
        for t in ((i, j, n + j), (i, n + j, n + i)):
            a, b, c = (np.array(V[s]) for s in t); nz = np.cross(b - a, c - a)[2]
            if abs(nz) > 1e-9: (B if low and all(O[s % n][1] == yl for s in t) else T).append(t if (nz > 0) == back else t[::-1])
    for T, m in ((T, mat), (B, low)):
        if T: u = sorted({i for t in T for i in t}); q.raw([V[i] for i in u], [(0, 0, 1 if back else -1)]*len(u), [[u.index(i) for i in t] for t in T], m)      # only the corners in use: merge() counts from the first
def leaf_door(sx, mat):
    """One door leaf in the wall's own frame, on the side sx."""
    q = Part(); x0, x1, y0, y1, za, zb = .003, DW + .045, F + .012, F + DH + .03, .024, .056; xc, yc, w, h = .305, F + 1.20, .33, .92; lp = rrect(w, h, .13, 3, xc, yc)
    ya, yb = yc - h/2 - .10, yc + h/2 + .10
    def corner(x, y): return (x1 if x > xc else x0, yb if y > yc else ya)
    k = len(lp)//4; cs = [corner(*np.mean(lp[i*k:(i + 1)*k], 0)) for i in range(4)]
    for z, bk in ((za, False), (zb, True)): ringed(q, lp, cs, z, mat, bk); [quad(q, (x0, a, z), (x1 - x0, 0, 0), (0, b - a, 0), mat, 2, n, not bk) for a, b, n in ((y0, ya, 3), (yb, y1, 1))]
    big = rrect(w + .07, h + .07, .16, 3, xc, yc)
    for z, bk in ((za - .004, False), (zb + .004, True)): strip(q, [(x, y, z) for x, y in lp], [(x, y, z) for x, y in big], 'brass', 20, bk, True)
    strip(q, [(x, y, zb + .004) for x, y in lp], [(x, y, za - .004) for x, y in lp], 'brass', 60, False, True)
    quad(q, (x0, y0, zb), (0, 0, za - zb), (0, y1 - y0, 0), 'rubber', 1, 3, True)                                             # the edge where the leaves meet
    for z, s in ((za, -1), (zb, 1)): bx(q, ((x0 + x1)/2, F + .16, z + s*.003), (x1 - x0 - .06, .20, .006), 'brass', faces='xXyY' + ('z' if s < 0 else 'Z')); bx(q, (.075, F + 1.18, z + s*.008), (.03, .30, .016), 'brass', faces='xXyY' + ('z' if s < 0 else 'Z'))
    if sx > 0: return q
    m = Part(); m.merge(q, L.MX); return m
def nameboard(q, y=None, x=0., k=1.):
    """Yellow station board with the coach's name, its number on a round plate. In the wall's own frame."""
    y = y or F + 2.46; s = ID[2].upper(); R = Q.facing((0, 0, -1)); t = Part(); tw = text(t, s, (0, 0, 0), R, .20*k, 'ink'); r = .235*k; w = tw + .30*k + r*1.5; h = .36*k; box(q, (x, y, -.045), (w, h, .06), 'yellow', .02)
    cx = x + w/2 - r*.55; t2 = Part(); text(t2, s, (cx - r - .10*k - tw/2, y, -.0785), R, .20*k, 'ink'); q.merge(t2)            # facing the wall one reads towards -x
    for rr, z, m in ((r, -.092, 'cream'), (r*.86, -.0945, 'id')): disc(q, (cx, y, z), rr, m, 28, 0, rx(-90))
    A = np.linspace(0, 2*PI, 28, endpoint=False); strip(q, [(cx + r*cos(a), y + r*sin(a), -.092) for a in A], [(cx + r*cos(a), y + r*sin(a), -.01) for a in A], 'cream', 60, True, True); text(q, str(ID[0] + 1), (cx, y, -.0975), R, .27*k, 'cream'); return w
def display(p, e, x=0., y=None, w=1.10, h=.158):
    """The place of the electric sign; the site writes on it."""
    y = y or F + 2.80; q = Part(); box(q, (x, y, -.045), (w + .10, h + .07, .07), 'ink', .02); p.merge(q, endmat(e)); place('pl_info_' + ('f' if e > 0 else 'r'), (x*e, y, e*(Z1 - .083)), (0, 0, -e), w, h)
def route(p, z=0., s=1):
    """The strip with the stations over a window; one in a coach. s: side."""
    L_ = 2.90; y, x = 3.675, HW*math.sqrt(1 - ((3.675 - SPRING)/(CEIL - SPRING))**2); c = np.array([s*(x - .045), y, z]); box(p, c, (.05, .23, L_ + .08), 'ink', .02); place('pl_route', c + [-s*.0265, 0, 0], (-s, 0, 0), L_, .19)
def picture(p, e, xc, yc, w, h, shapes, label='', frame='rib'):
    """A framed picture on an end wall, xc and yc (from the floor) its middle in the wall's own frame. shapes: [(convex points -1..1, material)], drawn one over the other and cut at the frame."""
    q = Part(); lh = .15 if label else 0; r = [(xc - w/2, F + yc - h/2), (xc + w/2, F + yc - h/2), (xc + w/2, F + yc + h/2), (xc - w/2, F + yc + h/2)]; box(q, (xc, F + yc, -.02), (w + .09, h + .09, .05), frame, .015); bx(q, (xc, F + yc, -.047), (w, h, .004), 'paper', faces='z'); a = [(x, y + lh if i < 2 else y) for i, (x, y) in enumerate(r)]
    for k, (pts, m) in enumerate(shapes):
        P = Mural.cut([(xc - u*w/2, F + yc + lh/2 + v*(h - lh)/2) for u, v in pts], a)                                  # u to the right as one looks at it
        if len(P) < 3: continue
        ar = sum(P[i][0]*P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0]*P[i][1] for i in range(len(P))); P = P if ar < 0 else P[::-1]; o = Part(); o.raw([(x, y, -.0515 - .0018*k) for x, y in P], [(0, 0, -1)]*len(P), [(0, i, i + 1) for i in range(1, len(P) - 1)], m); q.merge(o)
    if label: text(q, label, (xc, F + yc - h/2 + lh/2, -.0515), Q.facing((0, 0, -1)), .075, 'ink')
    p.merge(q, endmat(e))
def round_(x, y, r, n=16, k=1.): return [(x + r*cos(a), y + r*k*sin(a)) for a in np.linspace(0, 2*PI, n, endpoint=False)]
DOORS_ = {}
def doorway(p, e, wall='wall', board=True):
    """An end wall with the doorway (clear: 1.2 m by 2.1 m), its sliding doors, the name board and the display."""
    q = Part(); endgrid(q, [(-DW, DW, F, F + DH)], wall); a, b = arch(DW, DH, -.05), arch(DW + .11, DH + .11, -.05, .30); strip(q, a, b, 'sill', 20); flat_ = lambda A, z: [(x, y, z) for x, y, _ in A]
    strip(q, b, flat_(b, 0), 'sill', 40); strip(q, flat_(a, .08), a, 'rib', 40)
    c = [(x*1.0 + (.75 if x > 0 else -.75)*1.0, y + (.55 if y > F + .1 else 0), .08) for x, y, _ in a]; strip(q, flat_(a, .08), c, 'bare', 20, True)                        # the outside of the wall, seen from the gangway
    quad(q, (-DW, F, .08), (2*DW, 0, 0), (0, 0, -.08), 'brass', 3, 1)                                                          # sill plate
    if board: nameboard(q)
    p.merge(q, endmat(e))
    if board: display(p, e)
    for s in (1, -1): m = Part(); m.merge(leaf_door(s, 'door_f' if e > 0 else 'door_r'), endmat(e)); sx = s*e; DOORS_[f'door_{"front" if e > 0 else "rear"}_{"l" if sx > 0 else "r"}'] = m
def endwindow(p, g, e, view, door=None, wall='wall', r=.30, mat='door_f'):
    """An end wall with a big window onto the track. view = (x0, x1, y0, y1) in coach coordinates; door = (x, half width, height) of a closed door beside it."""
    x0, x1, y0, y1 = view; vx = (x0, x1) if e > 0 else (-x1, -x0); q, gl = Part(), Part(); M = .13; endgrid(q, [(vx[0] - M, vx[1] + M, y0 - M, y1 + M)], wall); xc, yc, w, h = sum(vx)/2, (y0 + y1)/2, x1 - x0, y1 - y0
    sub = lambda P: [tuple(np.array(P[i]) + (np.array(P[(i + 1) % len(P)]) - P[i])*k/m) for i in range(len(P)) for m in [max(1, round(math.dist(P[i], P[(i + 1) % len(P)])/.4))] for k in range(m)]
    lp = rrect(w, h, r, 5, xc, yc); k = len(lp)//4; cs = [(vx[1] + M if a > xc else vx[0] - M, y1 + M if b > yc else y0 - M) for a, b in [np.mean(lp[i*k:(i + 1)*k], 0) for i in range(4)]]; ringed(q, lp, cs, 0, wall, low='panel' if y0 < F + .6 else None)
    lp, big = sub(lp), None; big = [((x - xc)*(w + .30)/w + xc, (y - yc)*(h + .30)/h + yc) for x, y in lp]; z_ = lambda P, z: [(x, y, z) for x, y in P]
    strip(q, z_(lp, -.05), z_(big, -.05), 'rib', 20, False, True); strip(q, z_(big, -.05), z_(big, 0), 'rib', 30, False, True); strip(q, z_(lp, .16), z_(lp, -.05), 'reveal', 60, False, True); gl.poly(z_(lp, .16), [list(range(len(lp)))], 'glass', 10)
    if door:
        dx, dw, dh = door; dx *= e
        for w_, h_, z, m in ((dw + .09, dh + .09, -.05, 'sill'), (dw, dh, -.07, mat)):
            A = [np.array(v) + [dx, 0, 0] for v in arch(w_, h_, z, .22)]; B = [v*[1, 1, 0] for v in A]; q.poly(A, [list(range(len(A)))], m, 10, flip=True); strip(q, A, B, m, 40, True)
        yy = F + dh*.66; disc(q, (dx, yy, -.074), .21, 'brass', 24, .16, rx(-90)); disc(q, (dx, yy, -.072), .165, 'ink', 24, 0, rx(-90)); box(q, (dx - dw*.72, F + dh*.44, -.10), (.045, .22, .05), 'brass', .015); box(q, (dx, F + .16, -.074), (dw*1.55, .18, .012), 'brass', .004)
    p.merge(q, endmat(e)); g.merge(gl, endmat(e)); VIEW[:] = [dict(x0=x0, x1=x1, y0=y0, y1=y1, z=e*Z1)]
class Mural:
    """Flat pictures on an end wall, cut at the vault, the dado and the holes: m = Mural(p, e, holes); m.shape([(x, y) ...] convex, material, layer). x runs as in endmat: at the rear wall the picture is not mirrored for the eye."""
    def __init__(s, p, e, holes=((-DW - .11, DW + .11, F, F + DH + .11),), y0=F + .65):
        s.p, s.M = p, endmat(e); xs = sorted({-HW, HW, *[v for h in holes for v in h[:2]]}); s.parts = []; top = [(x, y) for x, y in zip(_VX, _VY)]; top = [(-x, y) for x, y in top[::-1]] + top[1:]; dome = [(-HW, y0), (HW, y0)] + top[::-1]
        for a, b in zip(xs[:-1], xs[1:]):
            m = (a + b)/2; h = [q for q in holes if q[0] < m < q[1]]; ys = [y0] + [v for q in sorted(h, key=lambda q: q[2]) for v in q[2:4]] + [CEIL + .1]
            for lo, hi in zip(ys[::2], ys[1::2]):
                if hi - lo > .02: s.parts.append(s.cut(dome, [(a, lo), (b, lo), (b, hi), (a, hi)]))
    @staticmethod
    def cut(P, C_):
        """Convex polygon P cut by the convex polygon C_."""
        C_ = [np.array(c, float) for c in C_]; ar = sum(C_[i][0]*C_[(i + 1) % len(C_)][1] - C_[(i + 1) % len(C_)][0]*C_[i][1] for i in range(len(C_))); C_ = C_ if ar > 0 else C_[::-1]; P = [np.array(v, float) for v in P]
        for i in range(len(C_)):
            a, d = C_[i], C_[(i + 1) % len(C_)] - C_[i]
            if np.abs(d).max() < 1e-9: continue
            f = [d[0]*(v[1] - a[1]) - d[1]*(v[0] - a[0]) for v in P]; out = []
            for j in range(len(P)):
                k = (j + 1) % len(P)
                if f[j] >= -1e-12: out.append(P[j])
                if (f[j] > 1e-12 and f[k] < -1e-12) or (f[j] < -1e-12 and f[k] > 1e-12): out.append(P[j] + (P[k] - P[j])*f[j]/(f[j] - f[k]))
            P = out
            if len(P) < 3: return []
        return P
    def shape(s, pts, mat, k=1):
        for c in s.parts:
            P = s.cut(pts, c) if c else []
            if len(P) < 3: continue
            ar = sum(P[i][0]*P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0]*P[i][1] for i in range(len(P)))
            if abs(ar) < 1e-5: continue
            P = P if ar < 0 else P[::-1]; q = Part(); q.raw([(x, y, -.003*k) for x, y in P], [(0, 0, -1)]*len(P), [(0, i, i + 1) for i in range(1, len(P) - 1)], mat); s.p.merge(q, s.M)
    def fill(s, mat, k=1, step=.45):
        """The whole wall in one colour, divided for the light."""
        for x in np.arange(-HW, HW, step):
            for y in np.arange(F + .65, CEIL, step): s.shape([(x, y), (x + step, y), (x + step, y + step), (x, y + step)], mat, k)
    def hills(s, h, mat, k):
        xs = np.linspace(-HW, HW, 41)
        for a, b in zip(xs[:-1], xs[1:]): s.shape([(a, F + .65), (b, F + .65), (b, h(b)), (a, h(a))], mat, k)
    def ball(s, x, y, r, mat, k, n=20): s.shape([(x + r*cos(a), y + r*sin(a)) for a in np.linspace(0, 2*PI, n, endpoint=False)], mat, k)

# ------------------------------------------------------------------ furniture that several coaches need
def tally(p, was=[{}]):
    """Prints how many triangles each material has gained since the last call: where does the size go?"""
    now = {}
    for m, t in zip(p.M, p.T): now[p.names[m[0]]] = now.get(p.names[m[0]], 0) + len(t)
    d = sorted(((v - was[0].get(k, 0), k) for k, v in now.items()), reverse=True); was[0] = now; print('  tally', sum(v for v, _ in d), ', '.join(f'{k} {v}' for v, k in d[:12] if v))
def put(p, q, x, z, yaw=0., y=0.):
    """A piece built round the origin (y from the floor, looking to +z) goes to its place; yaw in degrees, as ry of a seat."""
    p.merge(q, T4(at(x, y, z), ry(yaw)))
def turned(x, z, yaw, dx, dz): a = math.radians(yaw); return x + dx*cos(a) + dz*sin(a), z - dx*sin(a) + dz*cos(a)
def rblock(x, z, w, d, yaw=0.): a = math.radians(yaw); u, v = (abs(w*cos(a)) + abs(d*sin(a)))/2, (abs(w*sin(a)) + abs(d*cos(a)))/2; block(max(x - u, -HW), z - v, min(x + u, HW), z + v)
def potplant(p, x, y, z, s=.6, pot='terracotta', seed=0, n=7):
    """A plant that stands on something: no block of its own. y from the floor."""
    c = at(x, y, z); lathe(p, [(0, .14*s), (.24*s, .20*s), (.28*s, .21*s), (.28*s, .17*s)], c, 'Y', pot, 10, 50); disc(p, c + [0, .25*s, 0], .18*s, 'wood_d', 10)
    for i in range(n): t = i/n; leaf(p, c + [0, .24*s, 0], seed + i*2.4, s*(.80 - .30*t), .19*s, .45 + .95*t, 'leaf' if i % 2 else 'leaf_l')
def pendant(p, x, z, y=2.35, mat='brass', r=.20, pw=1.6):
    """A hanging lamp, its rim y above the floor."""
    c = at(x, y, z); lathe(p, [(0, r), (.05, r*.95), (.13, r*.55), (.17, r*.18), (.19, 0)], c, 'Y', mat, 16, 50); lathe(p, [(.012, 0), (.012, r*.92)], c, 'Y', 'lamp', 16, 50); lathe(p, [(.05, r*.95), (0, r), (.012, r*.92)], c, 'Y', mat, 16, 50); h = vault(x) - c[1] - .19; cyl(p, (x, c[1] + .19 + h/2, z), .008, h, 'Y', 'ink', 6); lamp(c - [0, .02, 0], (0, -1, 0), pw)
def openbook(p, c, yaw=0., s=1.):
    """A book that lies open; c is a point of the table (absolute)."""
    q = Part(); bx(q, (0, .004, 0), (.30*s, .008, .20*s), 'bk_red')
    for e in (1, -1):
        V = [(0, .012, -.09*s), (e*.07*s, .024, -.09*s), (e*.14*s, .012, -.09*s)]; V += [(x, y, -z) for x, y, z in V]; q.poly(V, [[0, 3, 4, 1], [1, 4, 5, 2]], 'paper', 60, flip=e < 0)
        for k in range(3): flat(q, [(e*.025*s, .0215, (-.05 + k*.045)*s), (e*.062*s, .0262, (-.05 + k*.045)*s), (e*.062*s, .0262, (-.038 + k*.045)*s), (e*.025*s, .0215, (-.038 + k*.045)*s)], 'pencil')
    p.merge(q, T4(c, ry(yaw)))
LOOKS.update(bk_red=[0x9c3527, .1], pencil=[0xb9ae98, 0])

# ------------------------------------------------------------------ bake, tests, export
def lum(c): q = [((c >> s) & 255)/255 for s in (16, 8, 0)]; q = [v/12.92 if v < .04 else ((v + .055)/1.055)**2.4 for v in q]; return .25*q[0] + .65*q[1] + .10*q[2]
def holes_test(glass, n=700, m=160):
    """From places in the room: does a line of sight leave it other than through glass or the doors? Faces turned away are not drawn, so they stop nothing."""
    P = [x for x in Q.NODES if x['kind'] == 'static']; V, T, k = [], [], 0
    for x in P: v, _, t, _ = x['arr']; V.append(v); T.append(t + k); k += len(v)
    b = BVHTree.FromPolygons([tuple(v) for v in np.concatenate(V)], [tuple(t) for t in np.concatenate(T).tolist()], all_triangles=True); gv, _, gt, _ = glass.arrays(); gb = BVHTree.FromPolygons([tuple(v) for v in gv], [tuple(t) for t in gt.tolist()], all_triangles=True)
    r = np.random.default_rng(4); bad = {}; tot = 0
    for _ in range(n):
        o = np.array([r.uniform(-2, 2), F + r.uniform(.6, 2.75), r.uniform(-11.5, 11.5)])
        for d in unit(r.normal(size=(m, 3))):
            tot += 1; a = Vector(o); D = Vector(d); out, seen = True, None
            for _ in range(60):
                h = b.ray_cast(a, D)
                if h[0] is None: break
                if h[1].dot(D) < 0: out = False; break
                a = h[0] + D*2e-4; seen = h[0]
            if not out or gb.ray_cast(Vector(o), D)[0] is not None: continue
            t = (np.sign(d[2])*Z1 - o[2])/d[2]; c = o + d*t
            if abs(c[0]) < DW and F < c[1] < F + DH + .02: continue
            q = min([(HW*np.sign(d[0]) - o[0])/d[0], (F - o[1])/d[1] if d[1] < 0 else 9e9, t])
            if seen is not None and seen[1] > 4.2 and SKY_X[0] - .05 < abs(seen[0]) < SKY_X[1] + .05: continue       # the edge of a skylight: one sees the sky a little earlier
            w = o + d*q if seen is None else np.array(seen); bad.setdefault((*np.round(w, 1), seen is not None), []).append(1)
    s = sum(map(len, bad.values())); print(f'holes: {s} of {tot} lines of sight leave the room', '' if not s else 'near ' + ', '.join(f'{tuple(float(v) for v in k)}: {len(v)}' for k, v in sorted(bad.items(), key=lambda q: -len(q[1]))[:8])); return s
def flicker_test():
    """Faces of different colours that lie in one plane, one over the other, less than 1.5 mm apart."""
    V, T, N, M, k = [], [], [], [], 0
    for x in Q.NODES:
        if x['kind'] == 'static': v, n, t, m = x['arr']; V.append(v); T.append(t + k); M += [x['part'].names[i] for i in m]; k += len(v)
    V, T = np.concatenate(V), np.concatenate(T); A, B, C_ = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; N = np.cross(B - A, C_ - A); ar = np.linalg.norm(N, axis=1)/2; N = unit(N); b = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(t) for t in T.tolist()], all_triangles=True); r = np.random.default_rng(2); bad = {}
    for i in np.nonzero(ar > 1e-4)[0]:
        for _ in range(1 + int(min(6, ar[i]*40))):
            u, w = r.random(2); u, w = (1 - u, 1 - w) if u + w > 1 else (u, w); u, w = .02 + .94*u, .02 + .94*w; c = A[i] + (B[i] - A[i])*u*.97 + (C_[i] - A[i])*w*.97
            for loc, nn, j, dist in b.find_nearest_range(Vector(c), .0015):
                if j != i and M[j] != M[i] and nn.dot(Vector(N[i])) > .999 and (Vector(c) - loc).length - abs((Vector(c) - loc).dot(nn)) < 1e-5: bad.setdefault((*sorted((M[i], M[j])), *[float(q) for q in np.round(c, 1)]), []).append(1)
    print(f'flicker: {len(bad)} places', '' if not bad else ', '.join(f'{a} on {b} at {q}' for (a, b), q in {k[:2]: k[2:] for k in bad}.items())); return len(bad)
def finish(p, f, d, g, spots, home=None, extra=None):
    """p shell, f furniture, d flat things on the floor (they get light but throw no shadow), g glass."""
    i, id, name = ID; L.SPOTS.clear(); L.SPOTS.update(spots); used = {n for q in (p, f, d, g, *DOORS_.values()) for n in q.names}
    for k in used: L.ALBEDO[k] = min(.80, .04 + .80*lum(LOOKS.get(k, [0x888888])[0]))
    count = lambda q: sum(len(t) for t in q.T); print(f'{id}: shell {count(p)}, furniture {count(f)}, decals {count(d)}, doors {sum(map(count, DOORS_.values()))} triangles, {len(SEATS)} seats')
    node('coach_shell', p); node('coach_furniture', f)
    for k, q in DOORS_.items(): node(k, q)
    if not d.T: disc(d, (0, F + .002, 0), .01, 'brass', 3)
    node('decals', d); node('coach_glass', g, 'glass'); pcol, bvh = L.bake()
    for n in Q.NODES:
        if 'col' in n: n['col'][:, 1:] = np.minimum(1, np.sqrt(n['col'][:, 1:]**2 + .035))                                  # nowhere quite black: a little light gets behind everything
    holes_test(g); flicker_test()
    names = sorted(used | {'glass'}); looks = {k: LOOKS.get(k, [0xbfd0d0, .5]) for k in names}; mat = bpy.data.materials.new('coach'); mat.use_backface_culling = True; gmat = bpy.data.materials.new('glass_coach'); gmat.use_backface_culling = False
    root = bpy.data.objects.new('coach', None); bpy.context.collection.objects.link(root); root['palette'] = ','.join(names); root['looks'] = json.dumps(looks, separators=(',', ':'))
    plan = dict(id=id, name=name, number=i + 1, floor=F, hw=HW, z0=Z0, z1=Z1, ceil=CEIL, seats=SEATS, home=home if home is not None else list(range(min(8, len(SEATS)))), tables=TABLES, blocks=BLOCKS, spots=spots, windows=[[round(z - WW/2, 3), round(z + WW/2, 3), WY0, WY1] for z in WINZ], glass_x=GX, skylights=dict(x=SKY_X, w=SKY_W, y=round(vault(1.22), 3)), doors=dict(front='door_front_l' in DOORS_, rear='door_rear_l' in DOORS_), **(dict(view=VIEW[0]) if VIEW else {}), **(extra or {}))
    root['plan'] = json.dumps(plan, separators=(',', ':'))
    def matrix(c, R, s=(1, 1, 1)): B = np.eye(4); B[:3, :3] = C @ (R*np.asarray(s)) @ C.T; B[:3, 3] = C @ c; return Matrix(B.tolist())
    tot = 0; dn = Q.NODES.pop([n['name'] for n in Q.NODES].index('decals'))
    for n in Q.NODES:
        q = n['part']; v, nn, t, m = n['arr'] if 'arr' in n else q.arrays(); col = n.get('col'); col = np.ones((len(v), 3)) if col is None else col; im = np.array([names.index(x) for x in q.names])[m]
        if n['name'] == 'coach_shell': a = dn['arr']; t = np.concatenate([t, a[2] + len(v)]); v, nn, col = np.concatenate([v, a[0]]), np.concatenate([nn, a[1]]), np.concatenate([col, dn['col']]); im = np.concatenate([im, np.array([names.index(x) for x in dn['part'].names])[a[3]]])
        ci, cm = t.ravel(), np.repeat(im, 3); uq, first, inv = np.unique(np.concatenate([np.round(v[ci]/1e-4), np.round(nn[ci]*400), cm[:, None]], 1).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = np.asarray(inv).ravel()
        cs = np.zeros((len(uq), 3)); np.add.at(cs, inv, col[ci]); mi = cm[first]; t = inv.reshape(-1, 3); v, nn, col = v[ci[first]], nn[ci[first]], cs/np.bincount(inv, minlength=len(uq))[:, None]
        me = bpy.data.meshes.new('geo_' + n['name']); me.from_pydata((v @ C.T).tolist(), [], t.tolist()); me.update(); me.materials.append(gmat if n['kind'] == 'glass' else mat); me.polygons.foreach_set('use_smooth', np.ones(len(t), bool)); me.normals_split_custom_set_from_vertices((nn @ C.T).tolist())
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); k = np.ones((len(v), 4), np.float32); k[:, :3] = np.minimum(1, np.round(col*256)*256/65535);      # 256 steps that leave the low byte empty: a fifth less file
        ca.data.foreach_set('color', k.ravel()); me.color_attributes.active_color = ca
        uv = me.uv_layers.new(name='UVMap'); li = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', li); U = np.zeros((len(li), 2), np.float32); U[:, 0] = (mi[li] + .5)/len(names); U[:, 1] = .5; uv.data.foreach_set('uv', U.ravel())
        o = bpy.data.objects.new(n['name'], me); bpy.context.collection.objects.link(o); o.parent = root; tot += len(t); print(f'{n["name"]:18s} tris {len(t):6d} verts {len(v):6d}  ao {col[:, 0].mean():.2f} day {col[:, 1].mean():.2f} lamp {col[:, 2].mean():.2f}')
    for nm, c, R, w, h in PLACES: o = bpy.data.objects.new(nm, None); bpy.context.collection.objects.link(o); o.parent = root; o.matrix_basis = matrix(c, R, (w, h, 1)); o['bake'] = [round(float(x), 3) for x in pcol[nm]]
    out = K.opt('--out', os.path.join(Q.ROOT, f'public/models/car_{id}.glb'))
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=False, export_texcoords=True, export_normals=True, export_extras=True, export_tangents=False, export_animations=False, export_cameras=False, export_lights=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
    print(f'GLB {out} {os.path.getsize(out)/1e3:.0f} KB, {tot} triangles, palette {len(names)}')
    if '--out' not in K.ARGV: subprocess.run(['node', os.path.join(Q.ROOT, 'tools/squeeze.mjs'), f'car_{id}'], cwd=Q.ROOT); print('squeezed:', os.path.getsize(out)//1000, 'KB')
