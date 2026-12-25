"""LINE 508 - generates public/models/coach.glb: the inside of one standard coach, where a party of people sits together.

Run:  blender -b -P assets/src/coach.py [-- --draft] [--out /path/x.glb] [--blend /path/x.blend]
then: node tools/squeeze.mjs coach

Authored in car_mid coordinates like assets/src/train.py: metres, Y up from the rail, +Z forward, +X to the left of travel,
z = 12.25 - s with s measured from the front end of the 24.5 m body. The side walls are the body surface of train.py moved 0.12 m
inwards, so every window and door of the outer shell has its opening here too.

The plan (s in metres), by the art lead (see the design notes of 24 Dec 2026); the dimensions are estimates, the B28's are unpublished:
  0.30- 1.95  vestibule A: outer doors at 1.12, grab rails, route strip over each door
  1.95- 5.05  service lobby: +X refreshment counter (our invention: no pantry has been announced for the B28) with urn, cups, display
              fridge, trolley in its bay; -X toilet door, basin niche, luggage stand
  5.05        partition with a sliding glass door
  5.05-18.85  saloon: 14 rows 3+2 at 0.985 m; rows 7 and 8 form the party bay: row 7 is turned to face row 8, with a fold table
 18.85-22.70  service R: +X the ticket examiner's desk and crew locker; -X floor luggage racks, water point
 22.70-24.20  vestibule B: outer doors at 23.38

One material for everything solid. uv.x picks an entry of the palette (names in the root node's extras; the looks live in
src/party/coach3d.js). The vertex colour is not a colour but three baked light terms (g and b are stored as square roots):
  r = crevice occlusion, g = daylight that arrives through the windows (direct sky plus two bounces), b = light of the ceiling lamps
      (direct plus two bounces).
seat_std, seat_std_lod, pawn_*, prop_* are sources for instancing and stand at the origin; where they go is in the root's "plan".
Empties: pl_<name> are places for flat pictures painted at run time (local x right, y up, z to the viewer; scale = width, height),
spot_* are standing places, cam_* are view points (extras yaw, pitch, fov; yaw is clockwise from forward, seen from above).
"""
import bpy, sys, os, math, json, time
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import train as K
from train import Part, Shell, unit, box, lathe, cyl, tube, loft, rrect, C, MID, rot, T4
ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = K.opt('--out', os.path.join(ROOT, 'public/models/coach.glb')); DRAFT = '--draft' in K.ARGV
HP = math.pi/2; sin, cos, rad = math.sin, math.cos, math.radians

# ------------------------------------------------------------------ the plan
FLOOR, LINER = 1.25, .12
Z = lambda s: 12.25 - s
S0, S1 = .30, 24.20
S_LOB, S_SAL, S_SVC = (1.95, 5.05), (5.05, 18.85), (18.85, 22.70)
PITCH, ROWS, HIP0 = .985, 14, 5.67
XS = (1.205, .730, .255, -.730, -1.205)
WIN_S = [5.95 + 1.97*i for i in range(7)]; WIN_SMALL = 4.30; DOORS = (1.12, 23.38); WY = 2.355
BAY_A, BAY_B = 11.30, HIP0 + PITCH*7                 # hip points of the two bay rows: A faces backwards, B forwards
TABLE_Z, TABLE_Y, TABLE_D = (Z(BAY_A) + Z(BAY_B))/2, FLOOR + .72, .44
AISLE = -.2375
def seat_list():
    out = []
    for i in range(ROWS):
        s, f = (BAY_A, -1) if i == 6 else (HIP0 + PITCH*i, 1)
        out += [(x, Z(s), f, i) for x in XS]
    return out
SEATS = seat_list()
BAY = [(1.205, Z(BAY_B), 1), (1.205, Z(BAY_A), -1), (.730, Z(BAY_B), 1), (.730, Z(BAY_A), -1), (.255, Z(BAY_B), 1), (.255, Z(BAY_A), -1), (-.730, Z(BAY_B), 1), (-.730, Z(BAY_A), -1)]
HEAD_SEATED, HEAD_STANDING = (0, 1.19, -.118), (0, 1.60, .0)

_T = np.linspace(-HP, HP, 6001); _P = MID.pos(5., _T, np.full(len(_T), -LINER))
def wx(y, t=0.): return float(np.interp(y, _P[:, 1], _P[:, 0])) - t      # the lining's x at height y, t metres into the room
def liner_th(y): return float(np.interp(y, _P[:, 1], _T))
YT = 2.915; XT = wx(YT)                                                  # where the lining ends and the rack and cove begin

# ------------------------------------------------------------------ small builders
def div(L, step): return max(1, int(round(abs(L)/step)))
def quad(p, o, u, v, mat, nu=1, nv=1, flip=False):
    """Flat grid o + a*u + b*v with normal u x v."""
    o, u, v = (np.asarray(k, float) for k in (o, u, v)); n = unit(np.cross(u, v)) * (-1 if flip else 1)
    V = [o + u*i/nu + v*j/nv for j in range(nv + 1) for i in range(nu + 1)]; T = []
    for j in range(nv):
        for i in range(nu):
            a = j*(nu + 1) + i; b, c, d = a + 1, a + nu + 2, a + nu + 1
            T += [(a, c, b), (a, d, c)] if flip else [(a, b, c), (a, c, d)]
    p.raw(V, [n]*len(V), T, mat)
def pbox(p, lo, hi, mat, faces='xXyYzZ', step=.45, mats=None):
    """Plain box with outward faces (x = the face looking to -X, X = to +X ...), divided for the light bake."""
    lo, hi = np.minimum(lo, hi).astype(float), np.maximum(lo, hi).astype(float); d = hi - lo
    for f in faces:
        ax = 'xyz'.index(f.lower()); pos = f.isupper(); a1, a2 = (ax + 1) % 3, (ax + 2) % 3
        o = lo.copy(); u = np.zeros(3); v = np.zeros(3); u[a1] = d[a1]; v[a2] = d[a2]
        if pos: o[ax] = hi[ax]
        quad(p, o, u, v, (mats or {}).get(f, mat), div(d[a1], step), div(d[a2], step), flip=not pos)
def bx(p, c, size, mat, R=None, faces='xXyYzZ'):
    """Plain box by centre and size: 12 triangles."""
    c = np.asarray(c, float); h = np.asarray(size, float)/2
    if R is None: pbox(p, c - h, c + h, mat, faces, 99)
    else: q = Part(); pbox(q, -h, h, mat, faces, 99); p.merge(q, T4(c, R))
def zsteps(z0, z1, step): n = div(z0 - z1, step); return [z0 + (z1 - z0)*i/n for i in range(n + 1)]
def extrude(p, pts, zs, mat, ang=30, sides=(1, -1)):
    """Polyline in (x, y) swept along z (falling); the surface looks to the left of the polyline's direction. Both sides of the car."""
    m = len(pts)
    for sg in sides:
        V = [(sg*x, y, z) for z in zs for x, y in pts]
        p.poly(V, [[i*m + j, i*m + j + 1, (i + 1)*m + j + 1, (i + 1)*m + j] for i in range(len(zs) - 1) for j in range(m - 1)], mat, ang, flip=sg < 0)
def ribbon(p, sg, zc, w, y0, y1, t, mat, n=6):
    """A strip lying on the side wall lining, t proud of it."""
    ys = np.linspace(y0, y1, n + 1); za, zb = zc + w/2, zc - w/2; V = []
    for y in ys: x = wx(y); V += [(sg*(x - t), y, za), (sg*(x - t), y, zb), (sg*x, y, za), (sg*x, y, zb)]
    F = []
    for k in range(n): a = 4*k; b = a + 4; F += [[a, b, b + 1, a + 1], [a + 2, b + 2, b, a], [a + 1, b + 1, b + 3, a + 3]]
    a = 4*n; F += [[a, a + 2, a + 3, a + 1], [0, 1, 3, 2]]
    p.poly(V, F, mat, 25, flip=sg < 0)
def oloft(p, loops, mat, ang=50, cap=True):
    """loft() that finds out which way is out."""
    a, b = np.asarray(loops[0], float), np.asarray(loops[1], float); n = np.cross(a[1] - a[0], b[0] - a[0]); c = (a.mean(0) + b.mean(0))/2
    loft(p, loops, mat, ang, cap, flip=bool(n @ (a[0] - c) < 0))
def ell(p, c, rad_, mat, R=np.eye(3), nu=16, nv=10, v0=-HP, v1=HP):
    V, N, T = [], [], []; rad_ = np.asarray(rad_, float)
    for i in range(nv + 1):
        a = v0 + (v1 - v0)*i/nv
        for j in range(nu): b = 2*math.pi*j/nu; d = np.array([cos(a)*cos(b), sin(a), cos(a)*sin(b)]); V.append(np.asarray(c, float) + R @ (d*rad_)); N.append(R @ unit(d/rad_))
    for i in range(nv):
        for j in range(nu): a, b, e, f = i*nu + j, i*nu + (j + 1) % nu, (i + 1)*nu + (j + 1) % nu, (i + 1)*nu + j; T += [(a, f, e), (a, e, b)]
    p.raw(V, N, T, mat)
def curve(pts, n=16):
    P = np.asarray(pts, float); P = np.vstack([2*P[0] - P[1], P, 2*P[-1] - P[-2]]); out = []; m = len(P) - 3
    for k in range(n + 1):
        u = min(k/n*m, m - 1e-9); i = int(u); t = u - i; a, b, c, d = P[i:i + 4]; out.append(.5*(2*b + (c - a)*t + (2*a - 5*b + 4*c - d)*t*t + (3*b - a - 3*c + d)*t**3))
    return np.array(out)
def ring(c, w, d, n=10): return [(c[0] + w/2*cos(a), c[1], c[2] + d/2*sin(a)) for a in np.linspace(0, 2*math.pi, n, endpoint=False)]
def rx(d): return rot('X', d)
def ry(d): return rot('Y', d)
def rz(d): return rot('Z', d)
def facing(n, up=(0, 1, 0)):
    """Columns right, up, towards the viewer, for a flat thing that looks along n."""
    n = unit(n); u = np.asarray(up, float); r = unit(np.cross(u, n)); return np.stack([r, np.cross(n, r), n], 1)

NODES, PLACES, MARKS, LAMPS = [], [], [], []
def node(name, part, kind='static', c=(0, 0, 0), R=np.eye(3), parent=None):
    """part is given in car coordinates; (c, R) is the node's own frame."""
    NODES.append(dict(name=name, part=part, kind=kind, c=np.asarray(c, float), R=np.asarray(R, float), parent=parent))
def place(name, c, n, w, h): PLACES.append((name, np.asarray(c, float), facing(n), w, h))
def mark(name, c, **extra): MARKS.append((name, np.asarray(c, float), extra))
def lamp(c, n, power=1.): LAMPS.append((np.asarray(c, float), unit(n), power))

# ------------------------------------------------------------------ luggage and small things
def suitcase(p, c, size, mat, R=None):
    box(p, c, size, mat, min(size)*.22, R); R_ = np.eye(3) if R is None else R; h = np.asarray(size, float)/2
    bx(p, np.asarray(c, float) + R_ @ [0, h[1] + .012, 0], (size[0]*.35, .024, .03), 'rubber', R)
    bx(p, np.asarray(c, float) + R_ @ [0, 0, h[2] + .002], (size[0]*.9, size[1]*.06, .004), 'rubber', R)
def duffel(p, c, L, r, mat, axis='Z'):
    lathe(p, [(-L/2, 0), (-L/2 + .02, r*.72), (-L/2 + .07, r), (L/2 - .07, r), (L/2 - .02, r*.72), (L/2, 0)], c, axis, mat, 10, 50)
    c = np.asarray(c, float); s = (.03, .012, L*.5) if axis == 'Z' else (L*.5, .012, .03); bx(p, c + [0, r + .004, 0], s, 'rubber')
def backpack(p, c, size, mat, R=None):
    box(p, c, size, mat, min(size)*.3, R); R_ = np.eye(3) if R is None else R
    box(p, np.asarray(c, float) + R_ @ [0, -size[1]*.12, size[2]/2], (size[0]*.7, size[1]*.5, .05), mat, .02, R)
def bottle(p, c, mat, h=.16, r=.028):
    lathe(p, [(0, 0), (0, r), (h*.62, r), (h*.78, r*.42), (h*.94, r*.42), (h, 0)], c, 'Y', mat, 6, 50)
def tumbler(p, c, h=.075, r=.03, seg=8, mat='steel', fill='chai'):
    lathe(p, [(0, 0), (0, r*.82), (h, r), (h, r - .003), (h*.78, r - .005)], c, 'Y', mat, seg, 40)
    lathe(p, [(h*.78, r - .005), (h*.78, 0)], c, 'Y', fill or mat, seg, 40)

# ------------------------------------------------------------------ side walls: the body surface moved inwards, with real openings
def walls(p, g):
    sh = Shell(MID); h = .86
    def win(sc, w, r):
        def fn(sh, border):
            q = [sh.loop(rrect(w - 2*e, h - 2*e, max(r - e*.5, .03), 3, sc, WY), d) for e, d in ((0, 0), (.012, .012), (.030, .082), (.050, .086))]
            sh.zipper(border, q[0], None, 'body'); sh.ring(q[0], q[1], 'reveal', True); sh.ring(q[1], q[2], 'reveal', True); sh.ring(q[2], q[3], 'gasket'); sh.cap(q[3], 'glass')
        return (sc - w/2 - .06, sc + w/2 + .06, WY - h/2 - .06, WY + h/2 + .06, fn)
    H = [win(s, 1.56, .12) for s in WIN_S] + [win(WIN_SMALL, .58, .14)] + [win(s, .42, .12) for s in DOORS]
    need = [S0, S1, *S_LOB, *S_SVC] + [x for q in H for x in q[:2]] + [d + k for d in DOORS for k in (-.46, .46)]
    S = K.lines(np.arange(S0, S1, .45), need, .17)
    TH = sorted([liner_th(FLOOR), liner_th(1.43), liner_th(1.68), float(MID.theta(H[0][2])), float(MID.theta(H[0][3])), liner_th(YT)])
    sh.grid(S, TH, H)
    for d in DOORS: sh.region(lambda s, t, P, d=d: np.abs(s - d) - .46, ['body'], 'door', hi=0.)
    sh.v = [(a, b, c - LINER) for a, b, c in sh.v]
    gl = Shell(MID); gl.v = list(sh.v); k = [i for i, t in enumerate(sh.tag) if t == 'glass']; gl.f, gl.tag, gl.wall = [sh.f[i] for i in k], ['glass']*len(k), [False]*len(k); sh.drop('glass')
    sh.emit(p, {'body': 'wall', 'reveal': 'wall', 'gasket': 'rubber', 'door': 'door'}, inward=True); gl.emit(g, {'glass': 'glass'}, inward=True)
def window_rects():
    """(z0, z1, y0, y1) of every opening in the side walls, for the bake and for the shader."""
    return [(Z(s) - w/2, Z(s) + w/2, WY - .40, WY + .40) for s, w in [(s, 1.50) for s in WIN_S] + [(WIN_SMALL, .52)] + [(s, .36) for s in DOORS]]

def floor(p):
    XL = [-1.56, -1.44, -.97, -.50, AISLE, .03, .49, .97, 1.44, 1.56]
    S = K.lines(np.concatenate([np.arange(S0, S_SAL[0], .40), np.arange(S_SAL[0], S_SAL[1], PITCH/2), np.arange(S_SAL[1], S1, .40)]), [S0, S1, *S_LOB, *S_SVC], .12)
    V = [(x, FLOOR, Z(s)) for s in S for x in XL]; n = len(XL); F = {}                    # one shared grid; the export keeps only the corners a material uses
    for i in range(len(S) - 1):
        sm = (S[i] + S[i + 1])/2
        for j in range(n - 1):
            xm = (XL[j] + XL[j + 1])/2; m = 'deck' if not S_SAL[0] < sm < S_SAL[1] else 'carpet' if -.50 < xm < .03 else 'floor'
            F.setdefault(m, []).append([(i + 1)*n + j, i*n + j, i*n + j + 1, (i + 1)*n + j + 1])
    for m, f in F.items(): p.poly(V, f, m, 10)

COVE = [(XT, YT), (1.462, 3.02), (1.41, 3.115), (1.32, 3.205), (1.19, 3.270), (1.04, 3.300), (1.03, 3.332)]
CEIL = [(.88, 3.352), (.868, 3.318), (.62, 3.362), (.34, 3.388), (.27, 3.392)]
def ceiling(p):
    za, zb = Z(S_LOB[0]), Z(S_SVC[1]); zs = zsteps(za, zb, PITCH)
    extrude(p, COVE, zs, 'ceiling', 40); extrude(p, [(1.03, 3.332), (.88, 3.352)], zs, 'lamp', 10); extrude(p, CEIL, zs, 'ceiling', 40)
    extrude(p, [(.27, 3.392), (.215, 3.395)], zs, 'grille', 10); extrude(p, [(.215, 3.395), (0, 3.40)], zs, 'ceiling', 10)
    for z in np.arange(zb + .16, za, .33):
        for sg in (1, -1): lamp((sg*.955, 3.335, z), (-sg*.13, -1, 0), 1.)

# ------------------------------------------------------------------ the seat (local: hip point on the floor at the origin, facing +Z)
SEAT_W = .455
def sect(c, w, t, r, tilt=0., n=3):
    q = rrect(w, t, min(r, t*.48), n); return [(c[0] + a, c[1] - b*sin(tilt), c[2] - b*cos(tilt)) for a, b in q]
BACK = ((.37, -.125, .09, .86), (.46, -.140, .125, .97), (.62, -.168, .125, 1.0), (.82, -.215, .110, .99), (.98, -.255, .118, .97), (1.10, -.277, .135, .93), (1.185, -.292, .115, .82), (1.215, -.300, .060, .66))
def seat_part(lod=False):
    p = Part(); w = SEAT_W; T = rx(-12.6)
    back_z = lambda h: -.186 - .207*(h - .37)                 # the rear face of the back at height h
    if lod:
        box(p, (0, .378, .10), (w, .15, .48), 'seat', .03)
        oloft(p, [sect((0, h, dz), w*f, d, .05, .22, 1) for h, dz, d, f in (BACK[0], BACK[2], BACK[5], BACK[7])], 'seat', 55)
        bx(p, (0, 1.105, -.277 + .072), (w*.68, .23, .006), 'cloth', T); bx(p, (0, 1.224, -.300), (w*.52, .008, .07), 'cloth', T)
        bx(p, (0, .64, back_z(.64) - .006), (w*.9, .56, .016), 'seat_shell', T)
        for sx in (1, -1): bx(p, (sx*.2375, .60, .05), (.046, .09, .38), 'armrest')
        bx(p, (0, .15, .06), (.14, .30, .32), 'seat_shell'); return p
    oloft(p, [sect((0, h, zc), w*f, d, .09, 0, 2) for h, f, d, zc in ((.300, .88, .40, .10), (.335, .98, .47, .10), (.400, 1.0, .49, .105), (.438, .97, .47, .105), (.452, .84, .38, .10))], 'seat', 50)
    oloft(p, [sect((0, h, dz), w*f, d, .05, .22, 3) for h, dz, d, f in BACK], 'seat', 55)
    oloft(p, [sect((0, h, dz), w*f, d, .05, .22, 2) for h, dz, d, f in ((.985, -.256, .127, .70), (1.10, -.277, .144, .69), (1.188, -.292, .124, .60), (1.221, -.300, .068, .50))], 'cloth', 55)
    bx(p, (0, .992, -.256 + .068), (w*.705, .014, .005), 'accent', T)                                   # hem of the head cloth
    box(p, (0, .64, back_z(.64) - .004), (w*.92, .58, .022), 'seat_shell', .010, T)                     # hard back shell
    box(p, (0, .715, back_z(.715) - .018), (w*.80, .235, .014), 'tray', .006, T); bx(p, (0, .843, back_z(.843) - .016), (.05, .018, .012), 'steel', T)
    bx(p, (0, .475, back_z(.475) - .020), (w*.74, .15, .020), 'net', T); bx(p, (.03, .545, back_z(.545) - .020), (w*.44, .05, .008), 'paper', T)
    for sx in (1, -1):
        box(p, (sx*.2375, .625, .06), (.046, .042, .36), 'armrest', .013); bx(p, (sx*.2375, .51, -.04), (.034, .20, .10), 'seat_shell')
    bx(p, (0, .16, .06), (.12, .28, .34), 'seat_shell'); cyl(p, (0, .016, .06), .17, .032, 'Y', 'steel_dark', 10, .006)
    return p

# ------------------------------------------------------------------ people: faceless pawns (seat-local for the seated one, feet at the origin for the standing one)
def arm(p, sx, pts, hand, turn=0.):
    """One smooth sleeve from inside the shoulder over a bent elbow to the cuff, then a hand with a thumb on its inner side. pts: shoulder, upper arm, elbow, forearm, wrist."""
    C = curve([(sx*x, y, z) for x, y, z in pts], 12); R = np.interp(np.linspace(0, 1, len(C)), [0, .16, .5, .62, .96, 1], [.050, .056, .046, .045, .037, .039]); tube(p, list(C), list(R), 'cloth_p', 8)
    h = np.array((sx*hand[0], hand[1], hand[2])); d = unit(h - C[-1]); side = unit(np.cross((0, 1., 0), d)); up = np.cross(d, side); F = np.stack([side, up, d], 1)
    ell(p, h, (.034, .022, .052), 'skin_p', F, nu=8, nv=6); ell(p, h - side*np.sign(side[0]*sx)*.030 - d*.008 + up*.004, (.012, .012, .030), 'skin_p', F, nu=6, nv=4)
def pawn_seated():
    p = Part()
    oloft(p, [ring((0, y, zc), w, d) for y, zc, w, d in ((.455, .00, .30, .22), (.50, -.015, .35, .25), (.60, -.03, .36, .25), (.74, -.05, .34, .23), (.88, -.08, .37, .22), (.98, -.105, .385, .20), (1.03, -.112, .30, .17), (1.065, -.116, .13, .12), (1.09, -.118, .11, .10))], 'cloth_p', 60)
    for sx in (1, -1):
        arm(p, sx, [(.135, .975, -.108), (.200, .925, -.095), (.232, .735, -.035), (.190, .640, .110), (.130, .618, .215)], (.112, .612, .262))
        tube(p, [(sx*.095, .535, -.02), (sx*.10, .548, .20), (sx*.10, .545, .40), (sx*.10, .50, .455), (sx*.10, .30, .47), (sx*.10, .09, .465)], [.078, .074, .066, .062, .052, .046], 'trouser_p', 7)
        box(p, (sx*.10, .04, .51), (.085, .075, .21), 'shoe_p', .025)
    return p
STAND = ((.90, .0, .33, .23), (1.02, .0, .32, .215), (1.20, .0, .355, .22), (1.34, .0, .385, .205), (1.41, .0, .30, .17), (1.445, .0, .13, .12), (1.47, .0, .11, .10))
def pawn_standing():
    p = Part()
    oloft(p, [ring((0, y, zc), w, d) for y, zc, w, d in ((.70, 0, .20, .15), (.735, 0, .29, .205), (.80, 0, .315, .225), (.90, 0, .33, .23))], 'trouser_p', 60)
    oloft(p, [ring((0, y, zc), w, d) for y, zc, w, d in STAND], 'cloth_p', 60)
    for sx in (1, -1):
        arm(p, sx, [(.135, 1.350, -.002), (.202, 1.300, .0), (.240, 1.115, .010), (.200, 1.055, .140), (.142, 1.072, .235)], (.118, 1.085, .275))
        tube(p, [(sx*.078, .80, .0), (sx*.084, .62, .004), (sx*.088, .44, .006), (sx*.090, .24, -.004), (sx*.092, .07, -.006)], [.082, .076, .064, .056, .054], 'trouser_p', 8)
        box(p, (sx*.094, .038, .040), (.088, .075, .235), 'shoe_p', .025)
    return p
def pawn_head():
    p = Part(); ell(p, (0, 0, 0), (.110, .118, .114), 'skin_p', nu=12, nv=8); return p
def props():
    out = {}
    q = Part()                                                # driver: peaked cap, about the head's centre
    lathe(q, [(.040, .113), (.078, .116), (.100, .138), (.128, .140), (.140, .118), (.146, 0)], (0, 0, -.004), 'Y', 'cap_navy', 12, 50); lathe(q, [(.040, .1155), (.066, .1175)], (0, 0, -.004), 'Y', 'gold', 12, 50)
    ell(q, (0, .046, .092), (.092, .009, .070), 'cap_navy', rx(8), nu=8, nv=4); ell(q, (0, .088, .112), (.016, .020, .008), 'gold', nu=6, nv=4); out['prop_cap_driver'] = q
    q = Part()                                                # ticket examiner: a tall flat-topped cap with a saffron band
    lathe(q, [(.038, .114), (.070, .112), (.135, .104), (.142, .096), (.142, 0)], (0, 0, -.004), 'Y', 'cap_black', 12, 50); lathe(q, [(.040, .1165), (.064, .1150)], (0, 0, -.004), 'Y', 'accent', 12, 50)
    ell(q, (0, .042, .094), (.080, .008, .050), 'cap_black', rx(14), nu=8, nv=4); ell(q, (0, .100, .109), (.014, .014, .006), 'gold', nu=6, nv=4); out['prop_cap_tt'] = q
    q = Part(); R = rx(-52); c = np.array([0, 1.135, .315])   # clipboard, held in both hands (standing pawn's frame)
    box(q, c, (.21, .29, .012), 'wood', .004, R); bx(q, c + R @ [0, -.012, .008], (.18, .24, .004), 'paper', R); bx(q, c + R @ [0, .125, .010], (.08, .03, .012), 'steel', R)
    for i in range(3): bx(q, c + R @ [-.02, .06 - i*.055, .0105], (.11, .008, .001), 'ink', R)
    out['prop_clipboard'] = q
    q = Part(); n = 9; A = np.linspace(rad(8), rad(172), n); V = []   # pantry: an apron over the front of the standing torso
    rows_ = [(.66, .0, .29, .215), (.80, .0, .315, .225)] + list(STAND[:4])
    for i, (y, zc, w, d) in enumerate(rows_):
        k = .62 if i == len(rows_) - 1 else 1.; V += [((w/2 + .008)*cos(a)*k, y, zc + (d/2 + .008)*sin(a)) for a in A]
    q.poly(V, [[i*n + j, i*n + j + 1, (i + 1)*n + j + 1, (i + 1)*n + j] for i in range(len(rows_) - 1) for j in range(n - 1)], 'apron', 60)
    bx(q, (0, .97, .121), (.15, .10, .006), 'accent'); tube(q, curve([(-.10, 1.34, .095), (-.07, 1.43, .03), (0, 1.445, -.06), (.07, 1.43, .03), (.10, 1.34, .095)], 8), .008, 'apron', 4, caps=False); out['prop_apron'] = q
    q = Part(); c = np.array([0, 1.135, .36])                 # a tray with two glasses of chai and a plate
    box(q, c, (.36, .014, .25), 'steel_dark', .005); bx(q, c + [0, .010, 0], (.33, .004, .22), 'steel')
    for x, z in ((-.10, .04), (-.02, -.05)): tumbler(q, c + [x, .012, z], seg=8)
    lathe(q, [(0, 0), (0, .05), (.008, .062), (.010, .058), (.004, .048), (.004, 0)], c + [.09, .012, .02], 'Y', 'paper', 10, 40)
    for a in (0, 2.1, 4.2): lathe(q, [(0, .026), (.045, 0)], c + [.09 + .022*cos(a), .016, .02 + .022*sin(a)], 'Y', 'samosa', 4, 80)
    out['prop_tray'] = q
    q = Part(); tumbler(q, (0, 0, 0), seg=12); out['prop_chai'] = q
    q = Part(); bx(q, (0, 0, 0), (.058, .120, .002), 'paper'); bx(q, (0, .038, 0), (.058, .016, .0028), 'accent'); bx(q, (.006, -.022, 0), (.026, .026, .0028), 'ink'); bx(q, (0, .005, 0), (.040, .004, .0026), 'ink'); out['prop_ticket'] = q
    q = Part(); ell(q, (0, .055, 0), (.045, .062, .030), 'skin_p', nu=8, nv=5); tube(q, [(0, -.10, 0), (0, .0, 0)], [.040, .036], 'cloth_p', 6); out['prop_hand'] = q
    return out

# ------------------------------------------------------------------ the saloon's fittings
def saloon(p):
    z0, z1 = Z(S_SAL[0]) - .03, Z(S_SAL[1]) + .03; zc, L = (z0 + z1)/2, z0 - z1; zs = zsteps(z0, z1, PITCH)
    # luggage rack: wood underside and nose, a rail, a line of light, a pod with reading lamp over every row
    extrude(p, [(wx(2.893) + .004, 2.893), (1.00, 2.872), (.962, 2.878), (.946, 2.897)], zs, 'wood', 60); extrude(p, [(.946, 2.897), (.946, 2.940)], zs, 'wood', 10)
    extrude(p, [(.946, 2.940), (.958, 2.951), (1.00, 2.953), (XT + .012, 2.945)], zs, 'rack_top', 60)
    extrude(p, [(1.452, FLOOR), (1.452, 1.405), (1.468, 1.425), (wx(1.43) + .004, 1.43)], zs, 'kick', 30)        # heater duct along the wall
    for sg in (1, -1):
        cyl(p, (sg*.948, 3.004, zc), .011, L, 'Z', 'steel', 8); bx(p, (sg*1.36, 2.8835, zc), (.035, .006, L - .2), 'lamp2')
        for z in np.arange(z1 + .02, z0, 1.97): bx(p, (sg*.948, 2.975, z), (.012, .06, .03), 'steel')
        for x, z, f, i in SEATS[::5]:
            zr = z - f*.10; bx(p, (sg*1.13, 2.8725, zr), (.24, .012, .11), 'pod', faces='xXyzZ')
        for s in WIN_S[:-1]: bx(p, (sg*wx(2.62, .014), 2.62, Z(s + .985)), (.028, .05, .02), 'steel')         # coat hooks on the pillars
    for s in WIN_S[:-1]: extrude(p, [(x, y - .0015) for x, y in CEIL[1:]] + [(0, 3.3985)], [Z(s + .985) + .004, Z(s + .985) - .004], 'seam', 60)   # joints of the ceiling panels
    for s in (7.0, 11.86, 16.8): cyl(p, (0, 3.396, Z(s)), .07, .012, 'Y', 'grille', 12, .003)                  # loudspeakers
    # blinds, drawn part of the way on a few windows (never at the party bay)
    for sg, i, f in ((1, 1, .35), (1, 5, .62), (-1, 0, .25), (-1, 4, .80), (-1, 6, .42)):
        z = Z(WIN_S[i]); x = sg*(wx(WY) + .06); yb = WY + .40 - f*.80
        quad(p, (x, yb, z - .75), (0, 0, 1.50), (0, WY + .42 - yb, 0), 'blind', 3, 2, flip=sg < 0); bx(p, (sg*(wx(WY) + .052), yb, z), (.014, .022, 1.48), 'steel')
    # bags on the racks
    y = 2.953
    duffel(p, (1.22, y + .12, 5.95), .58, .12, 'navy'); backpack(p, (1.22, y + .16, 4.05), (.30, .32, .42), 'bag_red', ry(8)); suitcase(p, (1.23, y + .11, 2.25), (.40, .22, .56), 'bag_grey')
    duffel(p, (1.20, y + .13, .62), .62, .13, 'bag_olive'); backpack(p, (1.22, y + .15, .02), (.30, .30, .40), 'bag_tan', ry(-12)); suitcase(p, (1.23, y + .12, -1.75), (.38, .24, .55), 'bag_red')
    box(p, (1.23, y + .10, -3.95), (.36, .20, .46), 'carton', .012); bx(p, (1.23, y + .201, -3.95), (.05, .003, .46), 'gloss'); duffel(p, (1.21, y + .12, -5.30), .55, .12, 'navy')
    suitcase(p, (-1.23, y + .11, 6.15), (.40, .22, .56), 'navy'); duffel(p, (-1.21, y + .12, 3.05), .60, .12, 'bag_red'); backpack(p, (-1.22, y + .15, .45), (.30, .30, .40), 'navy', ry(10))
    backpack(p, (-1.22, y + .16, -2.70), (.32, .32, .44), 'bag_olive'); suitcase(p, (-1.23, y + .11, -5.60), (.40, .22, .58), 'bag_tan')
    # the party bay's table legs and wall brackets (the tops are a node of their own)
    for xa, xb, xl in ((.08, 1.53, .34), (-1.53, -.56, -.80)):
        cyl(p, (xl, FLOOR + .35, TABLE_Z), .028, .70, 'Y', 'steel', 10); cyl(p, (xl, FLOOR + .01, TABLE_Z), .10, .02, 'Y', 'steel_dark', 12, .005)
        s = 1 if xa > 0 else -1; bx(p, (s*1.46, TABLE_Y - .075, TABLE_Z), (.14, .09, .30), 'steel_dark')
def table_part():
    p = Part(); t = .028
    for xa, xb in ((.08, 1.53), (-1.53, -.56)):
        xc, w = (xa + xb)/2, xb - xa
        box(p, (xc, TABLE_Y - t/2, TABLE_Z), (w, t, .20), 'table', .008)
        for sg in (1, -1): box(p, (xc, TABLE_Y - t/2, TABLE_Z + sg*.1625), (w, t, .115), 'table', .008); bx(p, (xc, TABLE_Y - t - .004, TABLE_Z + sg*.1025), (w - .1, .008, .016), 'steel')
    return p

def partition(p, gd, zc, sal, name):
    """Wall across the car with the sliding glass door. sal = -1: the saloon lies on the -Z side."""
    lo, hi = zc - .03, zc + .03; fs, fo = ('z', 'Z') if sal < 0 else ('Z', 'z'); m = {fs: 'wood', fo: 'wall'}; x0, x1 = AISLE - .4275, AISLE + .4275; top = FLOOR + 1.97
    pbox(p, (x1, FLOOR, lo), (1.56, 3.42, hi), 'wall', 'zZx', .4, {**m, 'x': 'steel'}); pbox(p, (-1.56, FLOOR, lo), (x0, 3.42, hi), 'wall', 'zZX', .4, {**m, 'X': 'steel'}); pbox(p, (x0, top, lo), (x1, 3.42, hi), 'wall', 'zZy', .4, {**m, 'y': 'steel'})
    zf = zc + sal*.03                                                # the saloon's face
    for x in (x0 - .02, x1 + .02): bx(p, (x, FLOOR + .985, zf + sal*.008), (.04, 1.97, .016), 'steel')
    bx(p, (AISLE, top + .02, zf + sal*.008), (.935, .04, .016), 'steel')
    bx(p, (AISLE, top + .125, zf + sal*.016), (.86, .15, .032), 'gloss'); place(f'pl_info_{name}', (AISLE, top + .125, zf + sal*.0335), (0, 0, sal), .78, .108)
    bx(p, (1.05, FLOOR + 1.02, zf + sal*.012), (.34, .46, .024), 'seat_shell'); bx(p, (1.05, FLOOR + 1.13, zf + sal*.026), (.10, .10, .006), 'ext_red'); bx(p, (1.05, FLOOR + .90, zf + sal*.026), (.24, .03, .006), 'steel')   # emergency cupboard
    bx(p, (-1.10, FLOOR + 1.40, zf + sal*.012), (.16, .24, .024), 'steel'); cyl(p, (-1.10, FLOOR + 1.36, zf + sal*.027), .022, .008, 'Z', 'ext_red', 10, .002); bx(p, (-1.10, FLOOR + 1.47, zf + sal*.025), (.10, .05, .004), 'grille')        # intercom
    if name == 'f': place('pl_coachno', (.80, FLOOR + 1.62, zf + sal*.004), (0, 0, sal), .26, .26)
    # the door leaf: steel rails, a handle, a frosted band across the glass
    d = Part(); g = Part(); w, h = .875, 1.955; c = np.array([AISLE, FLOOR, zc])
    quad(g, c + [-w/2, .05, 0], (w, 0, 0), (0, h - .10, 0), 'glass')
    for y in (.025, h - .025): box(d, c + [0, y, 0], (w, .05, .026), 'steel', .006)
    for x in (-w/2 + .014, w/2 - .014): bx(d, c + [x, h/2, 0], (.028, h - .1, .024), 'steel')
    for s in (1, -1): bx(d, c + [-w/2 + .075, 1.05, s*.022], (.022, .42, .020), 'steel'); bx(d, c + [0, 1.42, s*.0035], (w - .06, .09, .001), 'frost'); bx(d, c + [0, 1.355, s*.004], (w - .06, .008, .001), 'accent')
    node(f'anim_door_saloon_{name}', d, 'static', c); node(f'anim_door_saloon_{name}_glass', g, 'glass', c, parent=f'anim_door_saloon_{name}')

def vestibule(p, za, zb, zd, e, name):
    """za: where it meets the car's rooms, zb: the end wall, zd: the outer doors, e = +1 at the front end."""
    lo, hi = min(za, zb), max(za, zb); zm = (za + zb)/2; fin = 'z' if e > 0 else 'Z'      # the face that looks into the car
    pbox(p, (-1.56, 3.22, lo), (1.56, 3.42, hi), 'ceiling', 'y' + fin, .4)
    extrude(p, [(XT, YT), (1.468, 3.0), (1.445, 3.10), (1.43, 3.225)], zsteps(hi, lo, .5), 'wall', 40)
    for x in (.6, -.6): cyl(p, (x, 3.216, zm), .09, .012, 'Y', 'lamp', 12, .003); lamp((x, 3.205, zm), (0, -1, 0), 2.2)
    cyl(p, (0, 3.216, zm + e*.25), .065, .010, 'Y', 'grille', 12, .003)
    # end wall with the gangway door
    a, b = zb, zb + e*.05; top = FLOOR + 1.97
    pbox(p, (.42, FLOOR, a), (1.56, 3.22, b), 'wall', fin + 'x', .4); pbox(p, (-1.56, FLOOR, a), (-.42, 3.22, b), 'wall', fin + 'X', .4); pbox(p, (-.42, top, a), (.42, 3.22, b), 'wall', fin + 'y', .4)
    bx(p, (0, FLOOR + .985, zb + e*.040), (.84, 1.97, .012), 'door_g'); bx(p, (0, FLOOR + 1.45, zb + e*.032), (.26, .80, .006), 'smoke'); bx(p, (-.33, FLOOR + 1.05, zb + e*.026), (.03, .22, .03), 'steel')
    for x in (.435, -.435): bx(p, (x, FLOOR + .985, zb - e*.006), (.03, 1.97, .012), 'steel')
    bx(p, (0, top + .015, zb - e*.006), (.90, .03, .012), 'steel'); bx(p, (0, top + .10, zb - e*.014), (.34, .10, .028), 'gloss'); bx(p, (0, top + .10, zb - e*.0295), (.30, .068, .004), 'led_green')
    for sg in (1, -1):
        for dz in (-.46, .46): ribbon(p, sg, zd + dz, .022, FLOOR, 2.905, .006, 'rubber')
        ribbon(p, sg, zd, .86, FLOOR + .02, FLOOR + .24, .004, 'steel', 1); ribbon(p, sg, zd, .86, FLOOR + .27, FLOOR + .31, .004, 'yellow', 1)
        bx(p, (sg*wx(2.30, .006), 2.30, zd - e*.34), (.012, .16, .06), 'steel_dark')
        for dz in (-.62, .62): tube(p, curve([(sg*wx(2.0), 2.0, zd + dz), (sg*wx(2.04, .062), 2.04, zd + dz), (sg*wx(2.45, .066), 2.45, zd + dz), (sg*wx(2.82, .062), 2.82, zd + dz), (sg*wx(2.86), 2.86, zd + dz)], 6), .015, 'steel', 6)
        zq = zd - e*.74; bx(p, (sg*wx(2.35, .012), 2.35, zq), (.024, .12, .07), 'gloss'); cyl(p, (sg*wx(2.37, .026), 2.37, zq), .018, .006, 'X', 'led_green', 10, .001)
        bx(p, (sg*wx(2.62, .016), 2.62, zd + e*.72), (.032, .13, .10), 'ext_red')
        bx(p, (sg*wx(2.862, .015), 2.862, zd), (.030, .105, .86), 'gloss'); place(f'pl_route_{name}' + ('' if sg > 0 else '2'), (sg*wx(2.862, .0305), 2.862, zd), (-sg, 0, 0), .80, .085)
        bx(p, (sg*1.37, FLOOR + .003, zd), (.30, .006, .90), 'yellow')
        mark(f'spot_vestibule_{(1 if e > 0 else 3) + (0 if sg > 0 else 1)}', (sg*.95, FLOOR, zd - e*.05), yaw=sg*HP)
    if e > 0: bx(p, (1.0, FLOOR + .95, zb - e*.008), (.30, .18, .016), 'steel'); bx(p, (1.0, FLOOR + 1.0, zb - e*.017), (.22, .04, .004), 'gloss')        # litter flap
    else:
        c = np.array([-1.0, FLOOR + .62, zb - e*.085]); lathe(p, [(-.20, 0), (-.20, .055), (-.185, .062), (.13, .062), (.165, .04), (.175, .02), (.175, 0)], c, 'Y', 'ext_red', 12)
        cyl(p, c + [0, .195, 0], .014, .04, 'Y', 'steel', 8); bx(p, c + [0, .22, .03], (.02, .014, .09), 'rubber'); bx(p, c + [0, 0, e*.06], (.14, .05, .03), 'steel_dark')

def lobby(p, g):
    za, zb = Z(S_LOB[0]), Z(S_LOB[1]) + .03                   # 10.30 down to the partition's face at 7.23
    # ---- -X: toilet module with its door, a basin niche, a luggage stand under the small window
    xm = -.62; pbox(p, (-1.56, FLOOR, 8.80), (xm, 3.42, za), 'wall', 'XZz', .4); cyl(p, (xm, FLOOR + .5, za), .018, 1.0, 'Y', 'steel', 8)
    c = np.array([xm, FLOOR, 9.55]); box(p, c + [.007, .985, 0], (.014, 1.95, .66), 'door_wc', .004); bx(p, c + [.016, .12, 0], (.004, .20, .60), 'steel'); bx(p, c + [.016, .50, 0], (.004, .14, .40), 'grille')
    bx(p, c + [.03, 1.02, -.25], (.03, .03, .12), 'steel'); cyl(p, c + [.018, 1.12, -.26], .016, .008, 'X', 'led_green', 10, .001); bx(p, c + [.016, 1.55, 0], (.004, .12, .12), 'sign_blue')
    pbox(p, (-1.56, FLOOR, 8.25), (xm, 3.42, 8.29), 'wall', 'XZz', .4)                                  # the niche's far wall
    pbox(p, (-1.56, FLOOR, 8.29), (-1.25, 3.42, 8.80), 'wall', 'X', .3); pbox(p, (-1.25, 3.0, 8.29), (xm, 3.42, 8.80), 'wall', 'yX', .3)
    pbox(p, (-1.25, FLOOR, 8.29), (xm - .04, FLOOR + .86, 8.80), 'cabinet', 'XY', .3, {'Y': 'counter'})
    lathe(p, [(.006, .155), (.006, .14), (-.05, .11), (-.07, .04), (-.07, 0)], (-.95, FLOOR + .86, 8.545), 'Y', 'steel', 12, 60); lathe(p, [(0, .17), (.008, .165), (.008, .15)], (-.95, FLOOR + .86, 8.545), 'Y', 'steel', 12, 60)
    tube(p, curve([(-1.17, FLOOR + .86, 8.545), (-1.17, FLOOR + 1.02, 8.545), (-1.12, FLOOR + 1.06, 8.545), (-1.05, FLOOR + 1.02, 8.545)], 8), .012, 'steel', 6)
    bx(p, (-1.245, FLOOR + 1.42, 8.545), (.008, .62, .42), 'mirror'); bx(p, (-1.235, FLOOR + 1.20, 8.72), (.04, .12, .06), 'steel'); bx(p, (-1.23, 2.94, 8.545), (.03, .03, .40), 'lamp2'); lamp((-1.15, 2.92, 8.545), (.5, -1, 0), .5)
    for x in (-.72, -1.50):
        for z in (7.30, 8.20): cyl(p, (x, FLOOR + .775, z), .016, 1.55, 'Y', 'steel', 6)
    for y in (.12, .80, 1.50): bx(p, (-1.11, FLOOR + y, 7.75), (.80, .018, .92), 'steel_dark'); cyl(p, (-.72, FLOOR + y + .06, 7.75), .011, .90, 'Z', 'steel', 6)
    suitcase(p, (-1.12, FLOOR + .13 + .31, 7.56), (.44, .62, .26), 'navy'); suitcase(p, (-1.12, FLOOR + .13 + .27, 7.92), (.40, .54, .25), 'bag_red'); duffel(p, (-1.10, FLOOR + .81 + .14, 7.62), .62, .14, 'bag_olive', 'X'); backpack(p, (-1.14, FLOOR + .81 + .21, 8.0), (.34, .42, .22), 'bag_grey')
    # ---- +X: refreshment counter. Staff stand between the counter and the back unit
    pbox(p, (1.29, FLOOR, 8.30), (1.56, FLOOR + .90, 9.90), 'cabinet', 'xYZz', .4, {'Y': 'counter'}); pbox(p, (1.29, FLOOR, 7.50), (1.56, FLOOR + .66, 8.30), 'cabinet', 'xYz', .4, {'Y': 'counter'}); pbox(p, (.83, FLOOR, zb), (1.56, FLOOR + .66, 7.50), 'cabinet', 'Y', .4, {'Y': 'counter'})
    for z in (8.70, 9.10, 9.50): bx(p, (1.288, FLOOR + .45, z), (.004, .86, .008), 'seam'); bx(p, (1.282, FLOOR + .74, z + .05), (.014, .012, .09), 'steel')
    yc = FLOOR + .90                                          # things on the back unit
    c = np.array([1.42, yc + .14, 9.58]); box(p, c, (.24, .28, .44), 'steel_dark', .012); bx(p, c + [-.122, 0, .04], (.004, .22, .30), 'gloss'); bx(p, c + [-.126, 0, -.17], (.012, .20, .02), 'steel')
    for i, m in enumerate(('tin_red', 'tin_green', 'gold')): cyl(p, (1.44, yc + .065, 9.18 - i*.11), .045, .13, 'Y', m, 8, .005)
    for z in (8.78, 8.68): lathe(p, [(0, .030), (.16, .040), (.16, 0)], (1.42, yc, z), 'Y', 'paper', 8, 50)
    box(p, (1.43, yc + .09, 8.46), (.20, .18, .24), 'carton', .008)
    pbox(p, (1.33, 2.72, 8.45), (1.56, 2.745, 9.85), 'cabinet', 'xyYZz', .5)
    for z, s_, m in ((9.66, (.16, .14, .22), 'carton'), (9.36, (.18, .11, .26), 'carton'), (9.06, (.14, .16, .16), 'tin_red')): box(p, (1.45, 2.745 + s_[1]/2, z), s_, m, .008)
    for i in range(4): bottle(p, (1.44, 2.745, 8.84 - i*.085), 'bottle_o' if i % 2 else 'bottle_w')
    box(p, (1.42, FLOOR + .66 + .10, 7.80), (.22, .20, .34), 'carton', .008); box(p, (1.42, FLOOR + .66 + .08, 7.42), (.22, .16, .28), 'bag_grey', .008)
    # the counter: wood front with a recessed plinth, a light top that hangs over, the trolley's bay at the saloon end
    x0, x1, ya, yb = .25, .83, FLOOR + 1.01, FLOOR + 1.05
    box(p, ((x0 + x1)/2 - .01, (ya + yb)/2, (zb + 9.90)/2 + .01), (x1 - x0 + .06, yb - ya, 9.90 - zb + .02), 'counter', .012)
    pbox(p, (x0, FLOOR + .10, 8.30), (x1, ya, 9.90), 'wood', 'xXZ', .4, {'X': 'cabinet'}); pbox(p, (x0 + .04, FLOOR, 8.30), (x1, FLOOR + .10, 9.90), 'kick', 'xZ', .5)
    bx(p, (x0 - .003, ya - .07, 9.10), (.006, .022, 1.60), 'accent'); pbox(p, (x0, FLOOR, 8.27), (x1, ya, 8.30), 'cabinet', 'xz', .5); pbox(p, (x1 - .03, FLOOR, zb), (x1, ya, 8.27), 'cabinet', 'xX', .5)
    pbox(p, (.85, FLOOR + .12, 10.25), (1.29, FLOOR + .97, 10.28), 'wood', 'xXYZz', .4); cyl(p, (1.29, FLOOR + .55, 10.265), .018, 1.0, 'Y', 'steel', 8); bx(p, (1.07, FLOOR + .80, 10.283), (.16, .05, .004), 'sign_blue')
    pbox(p, (1.29, FLOOR, 9.90), (1.56, 3.0, 10.30), 'wall', 'xZz', .4)                                 # a stub wall closes the back unit towards the vestibule
    # display fridge
    a, b = np.array([.30, yb, 9.20]), np.array([.74, yb + .58, 9.80]); m = (a + b)/2
    pbox(p, a, (b[0], a[1] + .06, b[2]), 'steel_dark', 'xXZzY', 9); pbox(p, (a[0], b[1] - .05, a[2]), b, 'steel_dark', 'xXZzyY', 9); pbox(p, (b[0] - .012, a[1] + .06, a[2]), (b[0], b[1] - .05, b[2]), 'steel', 'xX', 9)
    for x in (a[0] + .008, b[0] - .008):
        for z in (a[2] + .008, b[2] - .008): bx(p, (x, m[1], z), (.016, .47, .016), 'steel')
    for y in (.235, .41): bx(p, (m[0], a[1] + y, m[2]), (.40, .008, .56), 'steel')
    bx(p, (a[0] + .04, b[1] - .056, m[2]), (.03, .012, .52), 'lamp2')
    for i in range(5): bottle(p, (m[0] - .05 + (i % 2)*.09, a[1] + .239, a[2] + .08 + i*.105), 'bottle_o' if i < 3 else 'bottle_w', .15)
    for i in range(4): bottle(p, (m[0] - .08 + (i % 2)*.10, a[1] + .06, a[2] + .09 + i*.13), 'bottle_w' if i < 2 else 'bottle_o', .16)
    for i in range(3): box(p, (m[0] + .01, a[1] + .414 + .03, a[2] + .12 + i*.18), (.20, .06, .13), 'carton' if i != 1 else 'paper', .006)
    pbox(g, (a[0] + .002, a[1] + .06, a[2] + .002), (b[0] - .012, b[1] - .05, b[2] - .002), 'glass', 'xZz', 9)
    # urn, cups, steel glasses on a tray, a plate of samosas, the till
    c = np.array([.56, yb, 8.82]); lathe(p, [(0, 0), (0, .12), (.03, .125), (.035, .115), (.34, .115), (.355, .10), (.375, .045), (.385, .04), (.39, .016), (.41, .022), (.425, .012), (.428, 0)], c, 'Y', 'steel', 14, 50)
    tube(p, [c + [-.11, .085, 0], c + [-.165, .085, 0], c + [-.17, .05, 0]], .011, 'steel_dark', 6); bx(p, c + [-.116, .20, 0], (.006, .16, .02), 'gloss')
    for z in (8.56, 8.47): lathe(p, [(0, .030), (.19, .041), (.19, 0)], (.47, yb, z), 'Y', 'paper', 8, 50)
    box(p, (.64, yb + .006, 8.50), (.20, .012, .26), 'steel_dark', .004)
    for i in range(6): tumbler(p, (.60 + (i % 2)*.08, yb + .012, 8.42 + (i//2)*.08), seg=6, fill=None)
    c = np.array([.50, yb, 8.20]); lathe(p, [(0, 0), (0, .09), (.010, .115), (.013, .11), (.006, .085), (.006, 0)], c, 'Y', 'paper', 12, 40)
    for a_ in (0, 2.1, 4.2): lathe(p, [(.006, .034), (.062, 0)], c + [.036*cos(a_), 0, .036*sin(a_)], 'Y', 'samosa', 4, 80)
    c = np.array([.42, yb, 9.03]); bx(p, c + [0, .03, 0], (.05, .06, .05), 'steel_dark'); box(p, c + [-.01, .085, 0], (.012, .11, .16), 'gloss', .004, rz(-28)); box(p, (.66, yb + .04, 8.02), (.12, .08, .12), 'steel', .006)
    # menu board hanging over the counter
    c = np.array([.50, 3.02, 8.75]); box(p, c, (.03, .36, .96), 'gloss', .006); place('pl_menu', c + [-.0155, 0, 0], (-1, 0, 0), .92, .32)
    for z in (-.36, .36): cyl(p, c + [0, .26, z], .008, .18, 'Y', 'steel', 6)
    mark('spot_pantry_staff', (1.06, FLOOR, 8.95), yaw=HP); mark('cam_pantry', (1.08, FLOOR + 1.58, 9.42), yaw=2.20, pitch=-.20, fov=68)
def trolley_part():
    p = Part(); c = np.array([.47, FLOOR, 7.88])
    box(p, c + [0, .53, 0], (.30, .84, .70), 'steel', .012)
    for i in range(3): bx(p, c + [-.152, .27 + i*.27, 0], (.004, .24, .64), 'trolley'); bx(p, c + [-.158, .36 + i*.27, 0], (.012, .014, .30), 'steel_dark')
    for x in (-.11, .11):
        for z in (-.28, .28): cyl(p, c + [x, .05, z], .045, .03, 'X', 'rubber', 8, .006)
    return p, c

def service(p):
    za, zb = Z(S_SVC[0]) - .03, Z(S_SVC[1])                   # -6.63 down to -10.45
    # ---- +X: the ticket examiner's desk, pigeonholes, a crew locker
    y = FLOOR + .74; z0, z1 = -7.00, -8.35
    box(p, (1.265, y - .0175, (z0 + z1)/2), (.60, .035, z0 - z1), 'counter', .010); pbox(p, (.99, FLOOR, z0 - .03), (1.56, y - .035, z0), 'cabinet', 'xZz', .4); pbox(p, (1.02, FLOOR, z1), (1.56, y - .035, z1 + .45), 'cabinet', 'xZ', .4)
    for i in range(3): bx(p, (1.018, FLOOR + .13 + i*.22, z1 + .225), (.004, .008, .41), 'seam'); bx(p, (1.012, FLOOR + .24 + i*.22, z1 + .225), (.012, .012, .12), 'steel')
    cyl(p, (.74, FLOOR + .50, -7.52), .16, .06, 'Y', 'seat', 12, .02); cyl(p, (.74, FLOOR + .24, -7.52), .025, .47, 'Y', 'steel', 8); cyl(p, (.74, FLOOR + .012, -7.52), .17, .024, 'Y', 'steel_dark', 12, .006)   # stool
    c = np.array([1.34, y, -7.42]); bx(p, c + [0, .05, 0], (.05, .10, .05), 'steel_dark'); box(p, c + [-.02, .12, 0], (.014, .17, .25), 'gloss', .004, rz(-24))                   # ticket terminal
    box(p, (1.20, y + .016, -7.80), (.21, .032, .30), 'navy', .005, ry(12)); bx(p, (1.20, y + .034, -7.80), (.18, .004, .27), 'paper', ry(12))                                    # ledger
    box(p, (1.12, y + .011, -7.13), (.10, .022, .07), 'ink', .004); lathe(p, [(0, 0), (0, .024), (.018, .024), (.022, .012), (.05, .010), (.062, .018), (.075, .016), (.08, 0)], (1.22, y, -7.14), 'Y', 'wood', 8, 50)   # ink pad and stamp
    lathe(p, [(0, 0), (0, .04), (.17, .04), (.19, .032), (.21, .034), (.235, .028), (.24, 0)], (1.44, y, -8.20), 'Y', 'steel', 10, 50); tumbler(p, (1.33, y, -8.12), seg=8)       # flask and a glass
    tube(p, curve([(1.50, y, -7.05), (1.50, y + .30, -7.05), (1.46, y + .40, -7.10), (1.36, y + .42, -7.16)], 8), .009, 'steel_dark', 6); bx(p, (1.33, y + .412, -7.18), (.09, .02, .06), 'lamp2'); lamp((1.33, y + .40, -7.18), (0, -1, 0), .25)
    bx(p, (wx(2.3, .02), 2.30, -8.22), (.04, .20, .06), 'gloss')                                                                                                                 # handset
    a, b = np.array([1.34, 2.38, -8.15]), np.array([wx(2.8), 2.82, -7.20]); pbox(p, a, (b[0], a[1] + .015, b[2]), 'wood', 'xyYZz', 9); pbox(p, (a[0], b[1] - .015, a[2]), b, 'wood', 'xyYZz', 9); bx(p, ((a[0] + b[0])/2, 2.60, (a[2] + b[2])/2), (b[0] - a[0], .012, b[2] - a[2]), 'wood')
    for z in np.linspace(a[2], b[2], 5): bx(p, ((a[0] + b[0])/2, 2.60, z), (b[0] - a[0], .44, .012), 'wood')
    for i, (m, hgt) in enumerate((('navy', .17), ('ext_red', .15), ('carton', .18), ('navy', .14), ('paper', .16), ('bag_olive', .17))): bx(p, (1.42, 2.395 + hgt/2 + (i % 2)*.22, -8.05 + (i//2)*.24 + (i % 2)*.05), (.14, hgt, .035 + .01*(i % 3)), m)
    pbox(p, (1.02, FLOOR, -10.40), (1.56, 3.42, -8.75), 'cabinet', 'xZz', .4)
    for z in (-9.575,): bx(p, (1.018, FLOOR + 1.0, z), (.004, 1.9, .008), 'seam')
    for z in (-9.50, -9.65): bx(p, (1.010, FLOOR + 1.0, z), (.016, .14, .016), 'steel')
    bx(p, (1.017, FLOOR + .22, -9.16), (.004, .16, .50), 'grille'); bx(p, (1.017, FLOOR + 1.62, -9.99), (.004, .10, .22), 'sign_blue')
    # ---- -X: floor luggage racks, then a service wall with the water point
    for x in (-.74, -1.50):
        for z in (-6.76, -7.68, -8.58): cyl(p, (x, FLOOR + .76, z), .016, 1.52, 'Y', 'steel', 6)
    for h in (.10, .78, 1.46): bx(p, (-1.12, FLOOR + h, -7.67), (.80, .018, 1.84), 'steel_dark'); cyl(p, (-.74, FLOOR + h + .06, -7.67), .011, 1.82, 'Z', 'steel', 6)
    f = FLOOR + .11
    suitcase(p, (-1.13, f + .33, -6.96), (.46, .66, .28), 'bag_grey'); suitcase(p, (-1.13, f + .30, -7.32), (.44, .60, .26), 'bag_tan'); suitcase(p, (-1.13, f + .32, -7.90), (.46, .64, .28), 'bag_red'); suitcase(p, (-1.13, f + .27, -8.30), (.40, .54, .24), 'navy')
    f = FLOOR + .79
    duffel(p, (-1.12, f + .15, -7.02), .64, .15, 'navy', 'X'); backpack(p, (-1.16, f + .22, -7.50), (.36, .44, .24), 'bag_olive'); suitcase(p, (-1.13, f + .26, -8.00), (.42, .52, .25), 'bag_grey'); box(p, (-1.12, f + .14, -8.38), (.44, .28, .30), 'carton', .010)
    duffel(p, (-1.12, FLOOR + 1.47 + .13, -7.40), .58, .13, 'bag_red', 'X'); backpack(p, (-1.16, FLOOR + 1.47 + .19, -8.15), (.34, .38, .22), 'bag_tan')
    xm = -1.00; pbox(p, (-1.56, FLOOR, -10.40), (xm, 3.42, -8.72), 'wall', 'XZz', .4)
    pbox(p, (-1.30, FLOOR + .75, -9.30), (xm + .004, FLOOR + 1.50, -8.82), 'steel', 'xXyYzZ', 9); bx(p, (xm + .006, FLOOR + 1.12, -9.06), (.004, .66, .40), 'gloss')                   # the water point: a dark niche face, a tap, a drip tray
    tube(p, [(xm, FLOOR + 1.30, -9.06), (xm + .07, FLOOR + 1.30, -9.06), (xm + .075, FLOOR + 1.24, -9.06)], .010, 'steel', 6); box(p, (xm + .06, FLOOR + .80, -9.06), (.12, .02, .26), 'steel_dark', .006); bx(p, (xm + .06, FLOOR + .812, -9.06), (.09, .003, .22), 'grille')
    cyl(p, (xm + .05, FLOOR + 1.20, -8.90), .034, .28, 'Y', 'paper', 8, .004); bx(p, (xm + .004, FLOOR + 1.62, -9.06), (.004, .10, .30), 'sign_blue'); cyl(p, (xm + .008, FLOOR + 1.38, -9.20), .014, .008, 'X', 'bottle_w', 8, .001)
    for z in (-9.42, -9.90): bx(p, (xm + .002, FLOOR + 1.0, z), (.004, 1.9, .008), 'seam')
    bx(p, (xm + .003, FLOOR + .25, -9.66), (.004, .18, .36), 'grille'); bx(p, (xm + .003, FLOOR + 1.55, -9.66), (.004, .12, .12), 'yellow'); bx(p, (xm + .012, FLOOR + 1.05, -9.48), (.02, .12, .02), 'steel'); bx(p, (xm + .012, FLOOR + 1.05, -10.20), (.02, .12, .02), 'steel')
    mark('spot_examiner_1', (AISLE - .02, FLOOR, TABLE_Z - .02), yaw=-HP); mark('spot_examiner_2', (.74, FLOOR, -7.52), yaw=-HP); mark('spot_examiner_3', (AISLE, FLOOR, -5.4), yaw=0)

def cameras():
    e = FLOOR + 1.18
    mark('cam_window', (1.13, e, Z(HIP0 + PITCH*2) - .10), yaw=-1.22, pitch=-.04, fov=58); mark('cam_window_r', (-1.13, e, Z(HIP0 + PITCH*4) - .10), yaw=1.22, pitch=-.04, fov=58)
    mark('cam_bay', (-.62, FLOOR + 1.78, Z(BAY_B) - .95), yaw=-.86, pitch=-.36, fov=64); mark('cam_aisle', (AISLE - .02, FLOOR + 1.58, TABLE_Z - .02), yaw=-1.50, pitch=-.30, fov=74)
    mark('cam_vestibule', (-.30, FLOOR + 1.55, 10.9), yaw=2.6, pitch=-.08, fov=66); mark('cam_saloon', (AISLE, FLOOR + 1.60, 6.7), yaw=math.pi, pitch=-.12, fov=62)

# ------------------------------------------------------------------ the light bake
ALBEDO = dict(ceiling=.78, wall=.70, door=.68, door_wc=.5, wood=.34, rack_top=.4, floor=.12, deck=.10, carpet=.08, kick=.2, seat=.10, cloth=.7, seat_shell=.3, armrest=.05, table=.6, counter=.6, cabinet=.45, blind=.6, tray=.4, apron=.7)
def hemi(n): i = np.arange(n) + .5; r = np.sqrt(i/n); f = i*math.pi*(3 - math.sqrt(5)); return np.stack([r*np.cos(f), r*np.sin(f), np.sqrt(1 - r*r)], 1)
NR = 20 if DRAFT else 144; RAO = .35; WINS = window_rects()
def cast(V, N, bvh, own=None):
    """Hemisphere of rays from every vertex: index of the triangle hit (-1 nothing, -2 the thing itself) and the distance."""
    L = hemi(NR); a = np.where(np.abs(N[:, 1:2]) < .9, [[0, 1., 0]], [[1., 0, 0]]); X = unit(np.cross(a, N)); Y = np.cross(N, X); O = V + N*.002
    D = np.einsum('rk,vkc->vrc', L, np.stack([X, Y, N], 1)); idx = np.full((len(V), NR), -1, np.int32); dist = np.full((len(V), NR), 1e3, np.float32)
    for k in range(len(V)):
        o = Vector(O[k]); ii, dd = [], []
        for d in D[k].tolist():
            h = bvh.ray_cast(o, d); i, t = (h[2], h[3]) if h[0] is not None else (-1, 1e3)
            if own is not None:
                g = own.ray_cast(o, d)
                if g[0] is not None and g[3] < t: i, t = -2, g[3]
            ii.append(i); dd.append(t)
        idx[k] = ii; dist[k] = dd
    # a ray that meets nothing must leave through a window, or it has slipped through a gap in the model
    free = idx == -1; t = (np.sign(D[..., 0])*1.63 - O[:, None, 0])/np.where(np.abs(D[..., 0]) < 1e-6, 1e-6, D[..., 0]); y = O[:, None, 1] + t*D[..., 1]; z = O[:, None, 2] + t*D[..., 2]; ok = np.zeros(free.shape, bool)
    for z0, z1, y0, y1 in WINS: ok |= (z > z0 - .06) & (z < z1 + .06) & (y > y0 - .06) & (y < y1 + .06)
    sky = free & ok; w = .45 + .55*np.clip(D[..., 1]*2.2 + .35, 0, 1)                       # the sky is brighter than the ground
    near = (dist < RAO) & (idx != -1); occ = np.where(near, (1 - np.minimum(dist, RAO)/RAO)**.6, 0).mean(1)
    return dict(idx=idx, ao=1 - occ, g0=(sky*w).mean(1), leak=float((free & ~ok).mean()), O=O)
def lamps_direct(O, N, bvh, own=None):
    LP = np.array([l[0] for l in LAMPS]); LN = np.array([l[1] for l in LAMPS]); LW = np.array([l[2] for l in LAMPS]); out = np.zeros(len(O))
    for k in range(len(O)):
        e = LP - O[k]; sel = np.abs(e[:, 2]) < 3.3
        if not sel.any(): continue
        e = e[sel]; q = np.linalg.norm(e, axis=1); e /= q[:, None]; cv = e @ N[k]; cl = -(e*LN[sel]).sum(1); w = LW[sel]*np.maximum(cv, 0)*np.maximum(cl, 0)/(q*q + .10); o = Vector(O[k]); b = 0.
        for j in np.nonzero(w > 1e-4)[0]:
            d = e[j].tolist(); r = float(q[j]) - .03
            if bvh.ray_cast(o, d, r)[0] is None and (own is None or own.ray_cast(o, d, r)[0] is None): b += w[j]
        out[k] = b
    return out
def xf(V, N, x, z, f, y=FLOOR): s = np.array([f, 1, f]); return V*s + [x, y, z], N*s
def bake():
    t0 = time.time(); stat = [n for n in NODES if n['kind'] == 'static']; seat = next(n for n in NODES if n['kind'] == 'seat')
    BV, BT, BM, at = [], [], [], [0]
    def add(V, T, M, nm):
        BV.append(V); BT.append(T + at[0]); BM.append(np.array([ALBEDO.get(k, .35) for k in nm])[M]); at[0] += len(V); return at[0] - len(V)
    for n in stat: n['arr'] = n['part'].arrays(); n['at'] = add(n['arr'][0], n['arr'][2], n['arr'][3], n['part'].names)
    sv, sn, st, sm = seat['arr'] = seat['part'].arrays(); seat_at = [add(xf(sv, sn, x, z, f)[0], st, sm, seat['part'].names) for x, z, f, i in SEATS]
    BV, BT, RHO = np.concatenate(BV), np.concatenate(BT), np.concatenate(BM)
    bvh = BVHTree.FromPolygons([tuple(v) for v in BV], [tuple(t) for t in BT.tolist()], all_triangles=True); print(f'bake: {len(BV)} vertices, {len(BT)} triangles in the scene, {len(LAMPS)} lamp points, {NR} rays', flush=True)
    G = [np.zeros(len(BV)) for _ in range(3)]; B = [np.zeros(len(BV)) for _ in range(3)]; jobs = []
    def job(name, V, N, own=None, reps=1):
        r = cast(V, N, bvh, own); r['b0'] = lamps_direct(r['O'], N, bvh, own); r.update(name=name, reps=reps, n=len(V)//reps); jobs.append(r); print(f'  {name:22s} {len(V):6d} points, leak {r["leak"]*100:.2f} %  {time.time() - t0:.0f} s', flush=True); return r
    for n in stat: n['job'] = job(n['name'], n['arr'][0], n['arr'][1])
    # the seat: the mean of the five places across a row in the middle of the car
    P = [xf(sv, sn, x, Z(HIP0 + PITCH*3), 1) for x in XS]; seat['job'] = job('seat_std', np.concatenate([a for a, b in P]), np.concatenate([b for a, b in P]), reps=5)
    def own_bvh(parts):
        V = np.concatenate([v for v, t in parts]); o = np.cumsum([0] + [len(v) for v, t in parts[:-1]]); T = np.concatenate([t + k for (v, t), k in zip(parts, o)]); return BVHTree.FromPolygons([tuple(v) for v in V], [tuple(t) for t in T.tolist()], all_triangles=True)
    by = {n['name']: n for n in NODES}
    for n in NODES:
        if n['kind'] in ('pawn', 'head', 'prop', 'seat_lod'): n['arr'] = n['part'].arrays()
    def people(name, where, group, off=(0, 0, 0)):
        """Bake one part of a figure at several places, together with the other parts that stand with it."""
        n = by[name]; v, nn, t, m = n['arr']; n['jobs'] = []
        for (x, z, f, y) in where:
            own = own_bvh([(xf(by[k]['arr'][0] + np.asarray(o, float), by[k]['arr'][1], x, z, f, y)[0], by[k]['arr'][2]) for k, o in group])
            V, N = xf(v + np.asarray(off, float), nn, x, z, f, y); n['jobs'].append(job(name, V, N, own))
    seats3 = [(x, z, f, FLOOR) for x, z, f in BAY[0:6:2]]; stand = [(AISLE, TABLE_Z, 1, FLOOR)]; sit = [('pawn_seated', (0, 0, 0)), ('pawn_head', HEAD_SEATED)]
    people('pawn_seated', seats3, sit); people('pawn_head', seats3, sit, HEAD_SEATED)
    people('pawn_standing', stand, [('pawn_standing', (0, 0, 0)), ('pawn_head', HEAD_STANDING)])
    for k in ('prop_cap_driver', 'prop_cap_tt'): people(k, stand, [('pawn_standing', (0, 0, 0)), ('pawn_head', HEAD_STANDING), (k, HEAD_STANDING)], HEAD_STANDING)
    for k in ('prop_clipboard', 'prop_apron', 'prop_tray'): people(k, stand, [('pawn_standing', (0, 0, 0)), (k, (0, 0, 0))])
    for k in ('prop_chai', 'prop_ticket', 'prop_hand'): people(k, [(.73, TABLE_Z, 1, TABLE_Y + .2)], [(k, (0, 0, 0))])
    pl = job('places', np.array([c + R[:, 2]*.012 for _, c, R, w, h in PLACES]), np.array([R[:, 2] for _, c, R, w, h in PLACES]))
    # ---- direct terms on every vertex of the scene, then two bounces gathered over the same rays
    def spread(A, key, k):
        for n in stat: A[n['at']:n['at'] + len(n['arr'][0])] = n['job'][key][k]
        s = seat['job'][key][k].reshape(5, -1).mean(0)
        for a in seat_at: A[a:a + len(sv)] = s
    for r in jobs: r['g'] = [r['g0']]; r['b'] = [r['b0']]
    spread(G[0], 'g', 0); spread(B[0], 'b', 0)
    for k in (1, 2):
        for A, key in ((G, 'g'), (B, 'b')):
            F = A[k - 1][BT].mean(1)*RHO
            for r in jobs: r[key].append(np.where(r['idx'] >= 0, F[np.maximum(r['idx'], 0)], 0).mean(1))
            spread(A[k], key, k)
    for r in jobs: r['G'] = sum(r['g']); r['Bq'] = sum(r['b'])
    sj = seat['job']; up = np.tile(sn[:, 1] > .8, 5); gain_b = .36/np.median(sj['Bq'][up]); gain_g = 2.4        # one scale for the lamps: the tops of the seats in the middle of the car sit at about a third
    print(f'bake: seat tops  daylight {np.median(sj["G"][up]):.3f} (direct {np.median(sj["g0"][up]):.3f})  lamps {np.median(sj["Bq"][up]):.3f} (direct {np.median(sj["b0"][up]):.3f}) -> lamp gain {gain_b:.3f}')
    def colour(rs):
        ao = np.mean([r['ao'] for r in rs], 0); g = np.mean([r['G'] for r in rs], 0)*gain_g; b = np.mean([r['Bq'] for r in rs], 0)*gain_b
        return np.stack([np.clip(ao, 0, 1), np.sqrt(np.clip(g, 0, 1)), np.sqrt(np.clip(b, 0, 1))], 1)
    def split(r): n = r['n']; return [{k: v[i*n:(i + 1)*n] for k, v in r.items() if k in ('ao', 'G', 'Bq')} for i in range(r['reps'])]
    for n in stat: n['col'] = colour([n['job']])
    seat['col'] = colour(split(seat['job']))
    lodn = by['seat_std_lod']; lv, ln = lodn['arr'][:2]                                                # the simple seat takes its light from the nearest point of the full one
    d = ((lv[:, None] - sv[None])**2).sum(-1) + (1 - ln @ sn.T)*.02; lodn['col'] = seat['col'][d.argmin(1)]
    for n in NODES:
        if 'jobs' in n: n['col'] = colour(n['jobs'])
    pc = colour([pl]); print(f'bake: done in {time.time() - t0:.0f} s; shell lit by day {stat[0]["col"][:, 1].mean():.2f}, by lamp {stat[0]["col"][:, 2].mean():.2f}')
    return {q[0]: pc[i]**[1, 2, 2] for i, q in enumerate(PLACES)}

# ------------------------------------------------------------------ build and export
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); p, g = Part(), Part()
    walls(p, g); floor(p); ceiling(p); saloon(p)
    partition(p, g, Z(S_SAL[0]), -1, 'f'); partition(p, g, Z(S_SAL[1]), 1, 'r')
    vestibule(p, Z(S_LOB[0]), Z(S0), Z(DOORS[0]), 1, 'f'); vestibule(p, Z(S_SVC[1]), Z(S1), Z(DOORS[1]), -1, 'r'); lobby(p, g); service(p); cameras()
    NODES.insert(0, dict(name='coach_shell', part=p, kind='static', c=np.zeros(3), R=np.eye(3), parent=None)); node('coach_glass', g, 'glass')
    tr, c = trolley_part(); node('anim_trolley', tr, 'static', c); node('anim_table_bay', table_part(), 'static', (0, TABLE_Y, TABLE_Z))
    node('seat_std', seat_part(), 'seat'); node('seat_std_lod', seat_part(True), 'seat_lod')
    node('pawn_seated', pawn_seated(), 'pawn'); node('pawn_standing', pawn_standing(), 'pawn'); node('pawn_head', pawn_head(), 'head')
    for k, q in props().items(): node(k, q, 'prop')
    pcol = bake()
    names = sorted({m for n in NODES for m in n['part'].names}); mat = bpy.data.materials.new('coach'); mat.use_backface_culling = True; gmat = bpy.data.materials.new('glass_coach'); gmat.use_backface_culling = False; objs = {}; tot = [0, 0]
    root = bpy.data.objects.new('coach', None); bpy.context.collection.objects.link(root); root['palette'] = ','.join(names)
    root['plan'] = json.dumps(dict(floor=FLOOR, pitch=PITCH, z0=Z(HIP0), xs=XS, rows=ROWS, seats=[[x, round(z, 4), f, i + 1] for x, z, f, i in SEATS], bay=[[x, round(z, 4), f] for x, z, f in BAY],
        head_seated=HEAD_SEATED, head_standing=HEAD_STANDING, table=[TABLE_Y, round(TABLE_Z, 4), TABLE_D], aisle=AISLE, windows=[[round(v, 4) for v in w] for w in WINS], glass_x=round(wx(WY) + .086, 4),
        rowlabel=dict(x=.9455, y=2.9185, w=.15, h=.036), lamp=[.955, 3.34], partitions=[Z(S_SAL[0]), Z(S_SAL[1])]), separators=(',', ':'))
    def matrix(c, R, s=(1, 1, 1)): B = np.eye(4); B[:3, :3] = C @ (R*np.asarray(s)) @ C.T; B[:3, 3] = C @ c; return Matrix(B.tolist())
    for n in NODES:
        name, q, c, R = n['name'], n['part'], n['c'], n['R']; v, nn, t, m = n['arr'] if 'arr' in n else q.arrays(); col = n.get('col'); im = np.array([names.index(x) for x in q.names])[m]
        if col is None: col = np.ones((len(v), 3))
        ci = t.ravel(); cm = np.repeat(im, 3)                                                           # weld: one vertex per place, direction and material; its light is the mean of the corners that meet there
        uq, first, inv = np.unique(np.concatenate([np.round(v[ci]/1e-4), np.round(nn[ci]*400), cm[:, None]], 1).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = np.asarray(inv).ravel()
        cs = np.zeros((len(uq), 3)); np.add.at(cs, inv, col[ci]); mi = cm[first]; t = inv.reshape(-1, 3); v, nn, col = v[ci[first]], nn[ci[first]], cs/np.bincount(inv, minlength=len(uq))[:, None]
        lv, ln = (v - c) @ R, nn @ R; me = bpy.data.meshes.new('geo_' + name); me.from_pydata((lv @ C.T).tolist(), [], t.tolist()); me.update(); me.materials.append(gmat if n['kind'] == 'glass' else mat); me.polygons.foreach_set('use_smooth', np.ones(len(t), bool)); me.normals_split_custom_set_from_vertices((ln @ C.T).tolist())
        ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); k = np.ones((len(v), 4), np.float32); k[:, :3] = col; ca.data.foreach_set('color', k.ravel()); me.color_attributes.active_color = ca
        uv = me.uv_layers.new(name='UVMap'); li = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', li); U = np.zeros((len(li), 2), np.float32); U[:, 0] = (mi[li] + .5)/len(names); U[:, 1] = .5; uv.data.foreach_set('uv', U.ravel())
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); objs[name] = o; o.matrix_world = matrix(c, R); tot[0] += len(t); tot[1] += len(v); n['tris'] = len(t)
        print(f'{name:28s} tris {len(t):6d} verts {len(v):6d}  ao {col[:, 0].mean():.2f} day {col[:, 1].mean():.2f} lamp {col[:, 2].mean():.2f}')
    for name, c, R, w, h in PLACES: o = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(o); objs[name] = o; o.matrix_world = matrix(c, R, (w, h, 1)); o['bake'] = [round(float(x), 3) for x in pcol[name]]
    for name, c, extra in MARKS:
        o = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(o); objs[name] = o; o.matrix_world = matrix(c, np.eye(3))
        for k, x in extra.items(): o[k] = float(x)
    bpy.context.view_layer.update()
    for name, par in [(n['name'], n['parent']) for n in NODES] + [(q[0], None) for q in PLACES] + [(q[0], None) for q in MARKS]:
        o = objs[name]; w = o.matrix_world.copy(); o.parent = objs[par] if par else root; o.matrix_parent_inverse = Matrix(); o.matrix_basis = (objs[par].matrix_world.inverted() if par else Matrix()) @ w; bpy.context.view_layer.update()
    b = K.opt('--blend')
    if b: bpy.ops.wm.save_as_mainfile(filepath=b)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_texcoords=True, export_normals=True, export_extras=True, export_tangents=False, export_animations=False, export_cameras=False, export_lights=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
    seat_t = next(n for n in NODES if n['name'] == 'seat_std')['tris']
    print(f'GLB {OUT} {os.path.getsize(OUT)/1e3:.0f} KB before tools/squeeze.mjs; unique triangles {tot[0]}, vertices {tot[1]}; drawn with {len(SEATS)} full seats {tot[0] + (len(SEATS) - 1)*seat_t}; palette {len(names)}: {names}')
if __name__ == '__main__': main()
