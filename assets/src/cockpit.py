"""LINE 508 - generates public/models/cockpit.glb: the driver's cab and the things people left in it.

Run:  Blender -b --factory-startup -P assets/src/cockpit.py [-- --draft] [--out /path/x.glb]

Authored in car_lead coordinates (metres, Y up, +Z forward, right-hand side = -X), like the train itself.
An own design in the manner of a modern high-speed cab: no maker's marks, and no published drawing behind it.

One material for everything. uv.x picks an entry of the palette (names in the root node's extras; the looks live in
src/world/cockpit_mat.js). The vertex colour is not a colour but three baked light terms:
  r = crevice occlusion (short range), g = share of the hemisphere that sees out through the windows, b = light from the two ceiling lamps.
The window openings are the same formulas here (ws_field, side_field) and in the shader, which traces sun and reflections through them.
Empties pl_<name> are places for flat pictures: local x right, y up, z to the viewer; scale = width, height.
"""
import bpy, sys, os, math
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import train as K
from train import Part, Shell, unit, box, lathe, cyl, tube, loft, rrect, C
ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = K.opt('--out', os.path.join(ROOT, 'public/models/cockpit.glb')); DRAFT = '--draft' in K.ARGV
HP = math.pi/2; sin, cos, rad = math.sin, math.cos, math.radians
EYE = np.array([0, 2.66, 8.73]); FLOOR = 1.50; ZC = 8.48          # the driver's eye; the shell is an ellipse in plan about (0, ZC)
LAMPS = [np.array([.42, 3.36, 9.02]), np.array([-.42, 3.36, 9.02])]

# ------------------------------------------------------------------ shell surface: s = height, th = pi/2 at the front centre, -pi/2 at the back
def half_w(y): return 1.40 - .17*np.maximum(np.asarray(y, float) - 2.3, 0)
def half_f(y): return 2.15 - 1.10*np.maximum(np.asarray(y, float) - 2.3, 0)
class CabSurf(K.MidSurf):
    tip = False
    def _p(self, s, th):
        s, th = np.broadcast_arrays(np.asarray(s, float), np.asarray(th, float)); t = HP - th; w, f = half_w(s), half_f(s); c, n = np.cos(t), np.sin(t)
        k = np.where(c < 0, 1/np.maximum(np.maximum(np.abs(c), np.abs(n)), .1)**.8, 1.)       # the back is a rounded box
        return np.stack([w*n*k, s, ZC + np.where(c < 0, 1.12, f)*c*k], -1)
    def normal(self, s, th):
        s, th = np.broadcast_arrays(np.asarray(s, float), np.asarray(th, float)); h = 1e-3
        return unit(np.cross(self._p(s + h, th) - self._p(s - h, th), self._p(s, th + h) - self._p(s, th - h)))
def ws_field(y, t):
    v = (y - 2.845)/.425; return (np.abs(t/(rad(44.) - rad(4.)*v))**9 + np.abs(v)**9)**(1/9) - 1
def side_field(y, t):
    v = (y - 2.80)/.36; return (np.abs((t - rad(79.) + rad(1.5)*v)/rad(23.))**7 + np.abs(v)**7)**(1/7) - 1

# ------------------------------------------------------------------ frames and local solids
def frame(az, lean=0.):
    """Columns: right, up, towards the driver, for a face at azimuth az (degrees, right positive) leaning back by lean."""
    a, e = rad(az), rad(lean); X = np.array([-cos(a), 0, -sin(a)]); Z0 = np.array([sin(a), 0, -cos(a)]); Y0 = np.array([0, 1., 0])
    return np.stack([X, cos(e)*Y0 - sin(e)*Z0, cos(e)*Z0 + sin(e)*Y0], 1)
def at(az, r, y): a = rad(az); return np.array([-.95*r*sin(a), y, EYE[2] + r*cos(a)])
def M4(c, R=np.eye(3)): m = np.eye(4); m[:3, :3] = R; m[:3, 3] = c; return m
def rx(d): return K.rot('X', d)
def ry(d): return K.rot('Y', d)
def rz(d): return K.rot('Z', d)
def slab(p, w, h, d, r, mat, c=(0, 0, 0), bev=.002, n=5, back=True):
    """Rounded plate in the x/y plane, its front face at z = c.z + d/2, with a soft front edge."""
    q = lambda e, z: [(c[0] + x, c[1] + y, c[2] + z) for x, y in rrect(w - 2*e, h - 2*e, max(r - e, .0004), n)]
    loft(p, [q(0 if not back else bev, -d/2), q(0, -d/2 + bev), q(0, d/2 - bev), q(bev*.3, d/2 - bev*.3), q(bev, d/2)], mat, 40)
def ell(p, c, rad_, mat, R=np.eye(3), nu=16, nv=10, v0=-HP, v1=HP):
    V, N, T = [], [], []; rad_ = np.asarray(rad_, float)
    for i in range(nv + 1):
        a = v0 + (v1 - v0)*i/nv
        for j in range(nu): b = 2*math.pi*j/nu; d = np.array([cos(a)*cos(b), sin(a), cos(a)*sin(b)]); V.append(np.asarray(c, float) + R @ (d*rad_)); N.append(R @ unit(d/rad_))
    for i in range(nv):
        for j in range(nu): a, b, e, f = i*nu + j, i*nu + (j+1) % nu, (i+1)*nu + (j+1) % nu, (i+1)*nu + j; T += [(a, f, e), (a, e, b)]
    p.raw(V, N, T, mat)
def curve(pts, n=16):
    P = np.asarray(pts, float); P = np.vstack([2*P[0] - P[1], P, 2*P[-1] - P[-2]]); out = []; m = len(P) - 3
    for k in range(n + 1):
        u = min(k/n*m, m - 1e-9); i = int(u); t = u - i; a, b, c, d = P[i:i+4]; out.append(.5*(2*b + (c - a)*t + (2*a - 5*b + 4*c - d)*t*t + (3*b - a - 3*c + d)*t**3))
    return np.array(out)
def sweep(p, fn, A, mat, ang=35, flip=False):
    """Grid of points fn(a) -> list, over parameters A."""
    V = [q for a in A for q in fn(a)]; m = len(V)//len(A); p.poly(V, [[i*m + j, (i+1)*m + j, (i+1)*m + j + 1, i*m + j + 1] for i in range(len(A)-1) for j in range(m-1)], mat, ang, flip)

NODES, PLACES = [], []
def node(name, part, c=(0, 0, 0), R=np.eye(3), parent=None, solid=True):
    """part is in the node's own frame (R, c)."""
    w = Part(); w.merge(part, M4(np.asarray(c, float), R)); NODES.append((name, w, np.asarray(c, float), R, parent, solid))
def place(name, c, R, w, h, parent=None): PLACES.append((name, np.asarray(c, float), R, w, h, parent))

# ------------------------------------------------------------------ the desk: a profile swept round the driver
def deskY(r): return 2.212 + (r - .47)*.19
FACE0, FACE1 = np.array([.853, 2.305]), np.array([.948, 2.470]); FMID = (FACE0 + FACE1)/2; LEAN = math.degrees(math.atan2(FACE1[0] - FACE0[0], FACE1[1] - FACE0[1]))
def shell(p):
    sf = CabSurf(); sh = Shell(sf); ys = np.unique(np.concatenate([np.linspace(FLOOR, 2.36, 7), np.linspace(2.36, 3.34, 26), [3.40]])); sh.grid(ys, np.linspace(-HP, HP, 78))
    F = lambda fn: (lambda s, t, P: fn(s, HP - t))
    sh.region(F(ws_field), ['body'], 'gasket', hi=.055); sh.region(F(side_field), ['body'], 'gasket', hi=.075)
    sh.region(F(ws_field), ['gasket'], 'ws', hi=0.); sh.region(F(side_field), ['gasket'], 'cw', hi=0.)
    sh.region(lambda s, t, P: s - 2.33, ['body'], 'dado', hi=0.)
    for t in ('ws', 'cw'): sh.sink(t, .045, 'gasket')
    g = Shell(sf); g.v, g.f, g.tag, g.wall = list(sh.v), [f for f, t in zip(sh.f, sh.tag) if t in ('ws', 'cw')], [t for t in sh.tag if t in ('ws', 'cw')], [False]*sum(t in ('ws', 'cw') for t in sh.tag)
    for t in ('ws', 'cw'): sh.drop(t)
    sh.emit(p, {'body': 'shell', 'dado': 'shell_dark', 'gasket': 'rubber'}, inward=True)
    G = Part(); g.emit(G, {'ws': 'shell', 'cw': 'shell'}, inward=True); node('glass', G, solid=False)
    # ceiling, floor
    A = np.linspace(0, 2*math.pi, 73); ring = lambda k, y: (lambda a: 0)
    def top(a):
        q = sf.pos(3.40, HP - abs(a if a <= math.pi else a - 2*math.pi)); q = q*[1 if a <= math.pi else -1, 1, 1]; c = np.array([0, 3.52, ZC - .05]); return [q + (c - q)*[k, h, k] for k, h in ((0, 0), (.03, .30), (.08, .52), (.20, .74), (.5, .94), (.98, 1.))]
    sweep(p, top, A, 'shell', 40, flip=True)
    p.poly([(-1.5, FLOOR, 7.2), (1.5, FLOOR, 7.2), (1.5, FLOOR, 10.7), (-1.5, FLOOR, 10.7)], [[0, 1, 2, 3]], 'rubber', flip=True)
def desk(p):
    A = np.linspace(-98, 98, 57)
    pr = [(.60, 1.50), (.56, 1.80), (.50, 2.12), (.462, 2.166)], [(.462, 2.166), (.452, 2.178), (.452, 2.196), (.462, 2.207), (.478, 2.2135)], [(r, deskY(r)) for r in (.478, .55, .62, .69, .76, .815)], [(.815, deskY(.815)), (.838, 2.286), (.850, 2.297), tuple(FACE0)], [tuple(FACE0), tuple(FACE0*.67 + FACE1*.33), tuple(FACE0*.33 + FACE1*.67), tuple(FACE1)], [tuple(FACE1), (.930, 2.468), (.916, 2.474), (.910, 2.485), (.915, 2.496), (.930, 2.5030), (.950, 2.5055)]
    for q, m in zip(pr, ('shell_dark', 'soft', 'desk', 'desk', 'face', 'soft')): sweep(p, lambda a: [at(a, r, y) for r, y in q], A, m, 40)
    sf = CabSurf()
    def cowl(a):                                 # from the hood out to the foot of the glass
        i = at(a, .950, 2.5055); t = math.atan2(-i[0]*1.55 if abs(a) < 90 else -i[0]*1.55, (i[2] - ZC)); o = sf.pos(2.405, HP - abs(t))*[1 if t < 0 else -1, 1, 1]
        return [i + (o - i)*[k, h, k] for k, h in ((0, 0), (.12, .01), (.3, .06), (.5, .2), (.7, .44), (.86, .72), (1.02, 1.03))]
    sweep(p, cowl, A, 'cowl', 50)
    for sg in (-1, 1):                           # ends of the desk
        a = sg*98; pts = [at(a, r, y) for q in pr for r, y in q]; o = cowl(a); pts += o[1:] + [np.array([o[-1][0], 1.5, o[-1][2]])]; pts = np.array(pts); c = np.array([pts[:, 0].mean(), 2.0, pts[:, 2].mean()]); n = len(pts)
        p.poly(np.vstack([pts, c]), [[n, i, i + 1] for i in range(n - 1)] + [[n, n-1, 0]], 'shell_dark', 5, flip=sg > 0)
    sweep(p, lambda a: [at(a, .4845, deskY(.4845) + .0006), at(a, .4885, deskY(.4885) + .0006)], A, 'trim', 40)
    # a line of light under the hood, dim by day
    sweep(p, lambda a: [at(a, .9265, 2.4672), at(a, .9185, 2.4712)], np.linspace(-74, 74, 41), 'glow', 40)

def screen(p, name, az, w, h, dy=0.):
    R = frame(az, LEAN); c = at(az, FMID[0], FMID[1]) + R @ [0, dy, .004]; q = Part()
    slab(q, w + .022, h + .022, .016, .012, 'gloss', bev=.003, n=6); slab(q, w + .030, h + .030, .008, .015, 'steel_dark', c=(0, 0, -.006), bev=.002, n=6)
    p.merge(q, M4(c, R)); place('pl_' + name, c + R @ [0, 0, .0086], R, w, h)
def buttons(p):
    """Rows of push buttons, rotary switches and lamps on the outer desk; all the same few parts."""
    def key(az, r, w, d, mat, h=.010, tilt=0):
        q = Part(); slab(q, w + .006, d + .006, .006, .004, 'gloss', bev=.001, n=2); slab(q, w, d, h, .003, mat, c=(0, 0, .004), bev=.0016, n=2); p.merge(q, M4(at(az, r, deskY(r) + .001), frame(az, 0) @ rx(-90 + 10.8)))
    for sg in (-1, 1):
        for i in range(5):
            for j, r in enumerate((.60, .645, .69)):
                a = sg*(43 + i*4.6); lit = {(-1, 1, 0): 'led_green', (-1, 3, 1): 'led_amber', (1, 0, 0): 'led_green', (1, 2, 2): 'led_red', (1, 4, 1): 'led_amber'}.get((sg, i, j)); key(a, r, .030, .024, lit or ('key' if (i + j) % 4 else 'key_light'))
    for a in (-16.6, 16.6):                      # small columns between the displays
        R = frame(a, LEAN); c = at(a, FMID[0], FMID[1]); q = Part()
        for i, m in enumerate(('led_green', 'led_amber', 'key') if a < 0 else ('key', 'led_white', 'led_red')): cyl(q, (0, .045 - i*.042, .003), .0125, .012, 'Z', 'steel_dark', 20, .002); lathe(q, [(.008, .0105), (.0125, .0098), (.0145, .006), (.015, 0)], (0, .045 - i*.042, 0), 'Z', m, 20)
        p.merge(q, M4(c, R))
    # pressure gauges on the left, a radio handset on the right
    for i, a in enumerate((-41.5, -50.5, -59.5)):
        q = Part(); lathe(q, [(-.004, .046), (.014, .046), (.018, .043), (.018, .039), (.010, .037)], (0, 0, 0), 'Z', 'steel', 32); lathe(q, [(.0098, .038), (.0098, 0)], (0, 0, 0), 'Z', 'gloss', 24); c = at(a, FMID[0], FMID[1]); R = frame(a, LEAN); p.merge(q, M4(c, R)); place(f'pl_gauge{i}', c + R @ [0, 0, .0105], R, .072, .072)
        n = Part(); box(n, (0, .011, 0), (.0022, .032, .0014), 'trim', .0005); cyl(n, (0, 0, 0), .0045, .004, 'Z', 'steel_dark', 12, .001); node(f'gauge{i}', n, c + R @ [0, 0, .0125], R)
    q = Part(); R = frame(73, 0) @ rx(-80); slab(q, .062, .21, .018, .012, 'gloss', bev=.003); tube(q, curve([(0, -.085, .030), (0, -.04, .040), (0, .04, .040), (0, .085, .030)]), .0125, 'soft', 12); ell(q, (0, .083, .026), (.024, .026, .017), 'soft'); ell(q, (0, -.083, .026), (.024, .026, .017), 'soft')
    tube(q, [(.022*cos(t) - .045, -.095 - t*.0032, .012 + .010*sin(t)*0 + .010*(1 + sin(t))) for t in np.linspace(0, 40, 160)][:120], .0024, 'rubber', 5); p.merge(q, M4(at(73, .70, deskY(.70) + .010), R))
def lever(p, name, az, r, mat):
    R = frame(az, 0); c = at(az, r, deskY(r)); q = Part(); S = R @ rx(-90 + 10.8)
    slab(q, .088, .165, .012, .014, 'gloss', bev=.003); slab(q, .020, .125, .004, .009, 'rubber', c=(-.018, 0, .0055), bev=.001); p.merge(q, M4(c, S)); place('pl_' + name, c + S @ [.018, 0, .0066], S, .042, .132)
    n = Part(); tube(n, [(-.018, .03, 0), (-.018, .072, 0), (-.012, .096, 0), (0, .104, 0)], [.0078, .0072, .0072, .0072], 'steel', 12); cyl(n, (0, .108, 0), .0165, .112, 'X', 'soft', 24, .008); cyl(n, (0, .108, 0), .0170, .010, 'X', mat, 24, .002); lathe(n, [(.054, .0166), (.060, .0140), (.0625, 0)], (0, .108, 0), 'X', mat, 24); lathe(n, [(-.0625, 0), (-.060, .0140), (-.054, .0166)], (0, .108, 0), 'X', 'steel', 24)
    node('anim_' + name, n, c + R @ [0, -.010, 0], R)
def fittings(p):
    # header: a padded panel over the glass with two lamps, switches and the folded sun visor
    sf = CabSurf(); A = np.linspace(-34, 34, 21)
    def hdr(a): o = sf.pos(3.292, HP - rad(abs(a)), -.02)*[1 if a > 0 else -1, 1, 1]; b = np.array([0, 0, -1.]); return [o, o + [0, -.012, -.022], o + [0, -.008, -.050], o + [0, .012, -.066], o + [0, .070, -.110], o + [0, .128, -.170]]
    sweep(p, hdr, A, 'face', 45, flip=True)
    for sg in (1, -1):
        a = sg*17; c = hdr(a)[4] + np.array([0, .012, -.030]); q = Part(); R = frame(-a*.9, -52); slab(q, .32, .115, .010, .018, 'soft', bev=.004); slab(q, .33, .012, .018, .005, 'steel', c=(0, .060, 0)); slab(q, .05, .012, .004, .003, 'trim', c=(0, -.040, .006), bev=.001); p.merge(q, M4(c + [0, -.040, -.020], R))
    for L in LAMPS: lathe(p, [(.07, .062), (.0, .062), (-.008, .058), (-.008, .050), (.012, .044)], L + [0, .055, 0], 'Y', 'steel', 28); lathe(p, [(.012, .046), (.006, .030), (.004, 0)], L + [0, .055, 0], 'Y', 'lamp', 24, flip_ok=True) if False else ell(p, L + [0, .062, 0], (.044, .010, .044), 'lamp', nv=6)
    q = Part(); slab(q, .30, .13, .03, .02, 'soft', bev=.005)
    for i in range(5): slab(q, .032, .020, .012, .004, 'led_green' if i == 1 else 'key', c=(-.104 + i*.052, .018, .016), bev=.002, n=2); cyl(q, (-.104 + i*.052, -.030, .018), .009, .012, 'Z', 'steel_dark', 14)
    p.merge(q, M4((0, 3.47, 8.80), frame(0, 0) @ rx(82)))
    # grab rails on the pillars, seat, pedals, back wall
    for sg in (1, -1):
        g = curve([sf.pos(y, HP - rad(t), -.03 - .045*b)*[sg, 1, 1] for y, t, b in ((2.52, 53, 0), (2.56, 52.6, 1), (2.75, 51, 1), (3.0, 48.5, 1), (3.08, 47.6, 1), (3.12, 47.2, 0))], 22); tube(p, g, .012, 'steel', 12)
    s = Part(); y0 = FLOOR; box(s, (0, y0 + .40, EYE[2] - .02), (.50, .10, .50), 'fabric', .045); box(s, (0, y0 + .33, EYE[2] - .04), (.44, .06, .44), 'soft', .02); cyl(s, (0, y0 + .15, EYE[2] - .05), .06, .3, 'Y', 'steel_dark', 20)
    for sg in (1, -1): box(s, (sg*.17, y0 + .455, EYE[2] + .02), (.10, .045, .42), 'fabric', .022); box(s, (sg*.31, y0 + .62, EYE[2] + .02), (.075, .045, .34), 'soft', .02); box(s, (sg*.31, y0 + .50, EYE[2] - .08), (.04, .22, .07), 'steel_dark', .01)
    p.merge(s)
    for x in (-.14, .14): q = Part(); slab(q, .11, .20, .022, .012, 'steel_dark', bev=.004); [box(q, (0, -.07 + i*.035, .012), (.09, .008, .006), 'rubber', .002) for i in range(5)]; p.merge(q, M4((x, 1.62, 9.27), frame(0, 48)))
    z = ZC - 1.09; B = np.stack([[1., 0, 0], [0, 1., 0], [0, 0, 1.]], 1)
    q = Part(); slab(q, .74, 1.86, .05, .05, 'shell_dark', c=(0, 0, 0), bev=.008); slab(q, .32, .62, .012, .05, 'gloss', c=(0, .36, .027), bev=.003); box(q, (.29, -.10, .045), (.028, .17, .03), 'steel', .010); slab(q, .60, .30, .01, .02, 'soft', c=(0, -.62, .026)); p.merge(q, M4((-.40, 2.46, z), B))
    q = Part(); lathe(q, [(-.17, 0), (-.17, .050), (-.155, .058), (.12, .058), (.150, .040), (.158, .020), (.158, 0)], (0, 0, 0), 'Y', 'ext_red', 24); cyl(q, (0, .175, 0), .014, .04, 'Y', 'steel', 12); box(q, (0, .20, .03), (.02, .014, .09), 'rubber', .004); tube(q, curve([(0, .18, 0), (.05, .17, .03), (.066, .05, .03), (.062, -.06, .02)]), .007, 'rubber', 8); box(q, (0, -.02, -.052), (.10, .04, .03), 'steel_dark', .004); p.merge(q, M4((.56, 2.05, z + .06), B))
    q = Part(); slab(q, .40, .46, .06, .04, 'fabric', bev=.015); p.merge(q, M4((.62, 2.62, z + .02), B))

# ------------------------------------------------------------------ easter eggs, each in its own frame
def eggs(p):
    d = lambda az, r, up=0.: at(az, r, deskY(r) + up)
    TOP = rx(-90 + 10.8)                         # lying on the desk
    # 1 the comment section: a tablet on a home-made arm
    R = frame(7.3, 24); c = at(7.3, .872, 2.366); q = Part(); slab(q, .206, .252, .0085, .016, 'gloss', bev=.0022, n=7); slab(q, .2085, .2545, .0050, .017, 'steel', c=(0, 0, -.0022), bev=.0018, n=7); box(q, (0, .127, -.002), (.030, .002, .004), 'steel_dark', .0006)
    for s in (-1, 1): box(q, (s*.066, -.128, .002), (.026, .010, .020), 'trim', .003); box(q, (s*.1055, .03, .001), (.007, .045, .018), 'trim', .003)
    node('egg_tablet', q, c, R); place('pl_tablet', c + R @ [0, 0, .0047], R, .188, .234, 'egg_tablet'); a = Part(); tube(a, [c + R @ [0, -.02, -.004], c + R @ [0, -.02, -.05]], .011, 'steel_dark', 12); cyl(a, c + R @ [0, -.02, -.012], .022, .012, 'Z', 'rubber', 20); p.merge(a)
    # 2 nimbu-mirchi: seven chillies and a lemon on a thread
    hook = CabSurf().pos(3.292, HP - rad(6.5), -.055)*[1, 1, 1]; q = Part(); L = -.30; tube(q, [(0, 0, 0), (0, L*.5, 0), (0, L - .235, 0)], .0011, 'thread', 5); rng = np.random.default_rng(5)
    for i in range(7):
        y = L - .010 - i*.0165; a = rad(i*151 + 20); D = np.array([cos(a), 0, sin(a)*.8]); l = .043 + .010*rng.random(); pts = curve([np.array([0, y, 0]) - D*l*.62 + [0, .006, 0], np.array([0, y, 0]) - D*l*.1 + [0, .004, 0], np.array([0, y - .002, 0]) + D*l*.55, np.array([0, y - .016, 0]) + D*l*1.18], 12)
        tube(q, pts, np.interp(np.linspace(0, 1, 13), [0, .08, .3, .65, .9, 1], [.0040, .0062, .0068, .0052, .0026, .0006]), 'chilli', 9); tube(q, [pts[0] - D*.013 + [0, .007, 0], pts[0] - D*.005 + [0, .001, 0], pts[0] + D*.0015], [.0014, .0018, .0050], 'stem', 7)
    y = L - .010 - 7*.0165 - .030; lathe(q, [(.0315, 0), (.0305, .0045), (.0265, .0085), (.0215, .0165), (.010, .0240), (0, .0258), (-.010, .0240), (-.0215, .0165), (-.0265, .0085), (-.0300, .0050), (-.0325, .0030), (-.0335, 0)][::-1], (0, y, 0), 'Y', 'lemon', 22, 75); ell(q, (0, y - .046, 0), (.0085, .0085, .0085), 'coal', nu=10, nv=7)
    node('egg_nimbu', q, hook, frame(-9, 0)); tube(p, [hook + [0, .03, 0], hook + [0, 0, -.006], hook + [0, -.004, .004], hook + [0, .006, .008]], .002, 'steel', 6)
    # 3 cutting chai
    c = d(1.1, .722, .001); q = Part(); lathe(q, [(0, 0), (0, .044), (.003, .0465), (.0055, .0455), (.0045, .038), (.0040, 0)], (0, 0, 0), 'Y', 'steel', 32); Rf = lambda y: .0205 + .0095*(y/.088)
    def glass(p_, inner):
        n = 48; ys = [.0045, .007, .012, .030, .050, .056, .062, .088] if not inner else [.088, .062, .040, .016]
        V = [((Rf(y) - (.0022 if inner else 0))*(1 + (0 if inner else .022*cos(12*t)*(1 if .008 < y < .054 else 0)))*cos(t), y, (Rf(y) - (.0022 if inner else 0))*(1 + (0 if inner else .022*cos(12*t)*(1 if .008 < y < .054 else 0)))*sin(t)) for y in ys for t in np.linspace(0, 2*math.pi, n, endpoint=False)]
        p_.poly(V, [[i*n + j, (i+1)*n + j, (i+1)*n + (j+1) % n, i*n + (j+1) % n] for i in range(len(ys)-1) for j in range(n)], 'shell', 50)
    T = Part(); lathe(T, [(.0125, 0), (.0125, Rf(.012) - .0030), (.016, Rf(.016) - .0026), (.070, Rf(.070) - .0026)], (0, 0, 0), 'Y', 'chai', 32); q.merge(T); node('egg_chai', q, c, frame(-1.2, 0))
    t = Part(); r = Rf(.070) - .0024; lathe(t, [(0, r), (.0006, r*.93), (.0002, r*.86)], (0, 0, 0), 'Y', 'chai_foam', 32, 60); lathe(t, [(.0002, r*.86), (0, 0)], (0, 0, 0), 'Y', 'chai', 32, 60); node('chai_top', t, c + [0, .070, 0], frame(-1.2, 0), 'egg_chai'); g = Part(); glass(g, False); glass(g, True); node('chai_glass', g, c, frame(-1.2, 0), 'egg_chai', solid=False)
    # 4 horn
    R = frame(-8.6, 0) @ TOP; c = d(-8.6, .708, .005); q = Part(); slab(q, .150, .098, .010, .012, 'steel_dark', bev=.002); [cyl(q, (sx*.066, sy*.040, .0055), .0035, .003, 'Z', 'steel', 10, .001) for sx in (1, -1) for sy in (1, -1)]; lathe(q, [(.004, .0305), (.012, .0300), (.0135, .0275), (.010, .0255)], (.034, 0, 0), 'Z', 'steel', 32); node('egg_horn', q, c, R); place('pl_horn', c + R @ [0, 0, .0054], R, .144, .092, 'egg_horn')
    b = Part(); lathe(b, [(0, .0245), (.012, .0245), (.0175, .0225), (.0215, .0165), (.0235, .008), (.024, 0)], (0, 0, 0), 'Z', 'horn_red', 32, 60); node('horn_btn', b, c + R @ [.034, 0, .004], R, 'egg_horn')
    # 5 buffering, not cancelled
    R = frame(-7.4, 52); c = d(-7.4, .812, .016); q = Part(); slab(q, .208, .040, .012, .006, 'gloss', bev=.002, n=4); slab(q, .194, .0125, .002, .003, 'key', c=(0, -.0100, .0062), bev=.0006, n=3); node('egg_buffer', q, c, R); place('pl_buffer', c + R @ [0, .0075, .0063], R, .194, .019, 'egg_buffer'); b = Part(); box(b, (.5, 0, 0), (1, .0085, .0018), 'bar', .0006); node('buf_bar', b, c + R @ [-.095, -.0100, .0078], R, 'egg_buffer')
    # 6 boarding pass
    R = frame(11.6, 0) @ TOP @ rz(-9); c = d(11.6, .705, .0035); q = Part(); slab(q, .158, .070, .0012, .005, 'paper', bev=.0003, n=3); node('egg_pass', q, c, R); place('pl_pass', c + R @ [0, 0, .00075], R, .156, .068, 'egg_pass'); place('pl_pass_back', c - R @ [0, 0, .00075], R @ ry(180), .156, .068, 'egg_pass')
    # 7 the guard: a nodding elephant
    c = at(-21.5, 1.10, 2.498); R = frame(-21.5, 0) @ ry(-14); q = Part(); lathe(q, [(0, 0), (0, .046), (.004, .049), (.010, .047), (.012, .040), (.012, 0)], (0, 0, 0), 'Y', 'wood', 32)
    for sx in (1, -1): cyl(q, (sx*.021, .027, .016), .0115, .032, 'Y', 'ele', 16, .004); cyl(q, (sx*.021, .027, -.018), .0115, .032, 'Y', 'ele', 16, .004); [ell(q, (sx*.021 + (k-1)*.0055, .0145, .0270), (.0030, .0030, .0018), 'tusk', nu=8, nv=5) for k in range(3)]
    ell(q, (0, .056, 0), (.034, .029, .036), 'ele', nu=22, nv=14); ell(q, (0, .0575, -.003), (.0355, .0290, .0275), 'cloth', nu=22, nv=8, v0=.12); ell(q, (0, .0585, -.003), (.0362, .0050, .0280), 'gold', nu=22, nv=4); tube(q, curve([(0, .06, -.034), (.004, .052, -.043), (0, .040, -.046)]), [.002]*17, 'ele', 6); node('egg_guard', q, c, R)
    h = Part(); ell(h, (0, .024, .004), (.0315, .0300, .0290), 'ele', nu=24, nv=16)
    for sx in (1, -1): ell(h, (sx*.040, .026, -.004), (.0245, .0270, .0045), 'ele', ry(sx*24) @ rz(sx*-12), nu=20, nv=10); ell(h, (sx*.0405, .0255, -.0020), (.0170, .0195, .0040), 'ele_pink', ry(sx*24) @ rz(sx*-12), nu=18, nv=8); ell(h, (sx*.0125, .030, .0305), (.0036, .0044, .0024), 'gloss', nu=10, nv=8); ell(h, (sx*.0118, .0315, .0325), (.0010, .0010, .0008), 'tusk', nu=6, nv=4); tube(h, curve([(sx*.013, .010, .026), (sx*.015, .003, .034), (sx*.0145, .003, .041)]), np.linspace(.0036, .0010, 17), 'tusk', 8)
    tube(h, curve([(0, .020, .026), (0, .010, .038), (0, -.006, .043), (0, -.016, .049), (0, -.013, .058), (0, -.004, .060)], 24), np.linspace(.0115, .0050, 25), 'ele', 12)
    lathe(h, [(.0455, .0262), (.0500, .0262), (.0520, .0268), (.0660, .0320), (.0690, .0300), (.0715, .0180), (.0720, 0)], (0, 0, 0), 'Y', 'navy', 28, 45); lathe(h, [(.0452, .0268), (.0515, .0270)], (0, 0, 0), 'Y', 'gold', 28)
    V = [(k*sin(t), .0462 - .0075*e, .003 + k*cos(t)) for e, k in ((0, .0245), (.55, .0350), (1., .0395), (1.12, .0395), (.7, .0350), (.15, .0245)) for t in np.linspace(-1.05, 1.05, 15)]; h.poly(V, [[i*15 + j, i*15 + j + 1, (i+1)*15 + j + 1, (i+1)*15 + j] for i in range(5) for j in range(14)], 'gloss', 50, flip=False); lathe(h, [(0, .0058), (.0018, .0050), (.0022, 0)], (0, .0600, .0300), 'Z', 'gold', 12); node('guard_head', h, c + R @ [0, .083, .020], R, 'egg_guard')
    # 8 no cattle
    c = at(21.5, 1.13, 2.498); R = frame(21.5, 0) @ ry(6); q = Part(); lathe(q, [(0, 0), (0, .036), (.004, .038), (.007, .034), (.010, .006), (.024, .0045)], (0, 0, 0), 'Y', 'steel_dark', 28); node('egg_cattle', q, c, R); s = Part(); slab(s, .108, .128, .0035, .010, 'steel', bev=.0008); node('cattle_sign', s, c + R @ [0, .024 + .064, 0], R, 'egg_cattle'); place('pl_cattle', c + R @ [0, .088, .0019], R, .106, .126, 'cattle_sign'); place('pl_cattle_back', c + R @ [0, .088, -.0019], R @ ry(180), .106, .126, 'cattle_sign')
    # 9 cricket ball in a brass ring
    c = at(31.5, 1.10, 2.494); R = frame(31.5, 0); q = Part(); lathe(q, [(0, 0), (0, .031), (.004, .033), (.014, .0275), (.016, .0245), (.013, .0225), (.006, .024)], (0, 0, 0), 'Y', 'gold', 32); node('egg_ball', q, c, R); b = Part(); ell(b, (0, 0, 0), (.036,)*3, 'ball', nu=32, nv=20)
    S = rz(38) @ rx(20); lathe_ = Part(); lathe(lathe_, [(-.0022, .0358), (-.0012, .0369), (.0012, .0369), (.0022, .0358)], (0, 0, 0), 'Y', 'ball', 48, 60)
    for k in (-.0058, -.0034, .0034, .0058):
        for i in range(46): a = 2*math.pi*(i + (.5 if k > 0 else 0))/46; r = math.sqrt(.0363**2 - k*k); e = np.array([cos(a), 0, sin(a)]); f = np.array([-sin(a), 0, cos(a)]); o = e*(r + .0002) + [0, k, 0]; u = np.array([0, .0007, 0]); lathe_.raw([o - f*.0015, o + u, o + f*.0015, o - u], [e]*4, [(0, 1, 2), (0, 2, 3)], 'thread')
    b.merge(lathe_, M4((0, 0, 0), S)); node('ball', b, c + [0, .0425, 0], R, 'egg_ball')
    # 10 in case of hunger
    c = at(42.5, 1.10, 2.512); R = frame(42.5, 0); w, h, e = .165, .205, .070; q = Part(); y = h/2 + .012
    slab(q, w, h, .006, .008, 'ext_red', c=(0, y, -e/2)); [box(q, (s*(w/2 - .004), y, 0), (.008, h - .004, e), 'ext_red', .002) for s in (1, -1)]; [box(q, (0, y + s*(h/2 - .004), 0), (w, .008, e), 'ext_red', .002) for s in (1, -1)]; box(q, (0, y - .046, .004), (w - .014, .005, e - .012), 'steel', .001); box(q, (0, y + h/2 - .010, .010), (w - .05, .004, .012), 'lamp', .001); box(q, (0, .007, 0), (w*.8, .014, .05), 'steel_dark', .003)
    node('egg_samosa', q, c, R); place('pl_samosa', c + R @ [0, y - .0735, e/2 - .002], R, w - .016, .050, 'egg_samosa'); f = Part(); box(f, (0, 0, -.001), (w - .014, .052, .003), 'steel_dark', .0006); node('samosa_plate', f, c + R @ [0, y - .0735, e/2 - .0045], R, 'egg_samosa'); g = Part(); slab(g, w - .018, .133, .002, .003, 'shell', bev=.0005); node('samosa_glass', g, c + R @ [0, y + .0265, e/2 - .004], R, 'egg_samosa', solid=False)
    s = Part(); n = 30
    def loop(k, yy, off): return [((k*(.041*sin(t) + .0065*sin(-2*t))), yy, off + k*(.033*cos(t) + .0055*cos(2*t))) for t in np.linspace(0, 2*math.pi, n, endpoint=False)]
    loft(s, [loop(k, y_, o) for k, y_, o in ((.80, .000, 0), (.96, .004, 0), (1.0, .011, 0), (.95, .022, -.0005), (.82, .036, -.001), (.64, .049, -.0015), (.42, .061, -.002), (.20, .070, -.002), (.05, .0735, -.002))], 'samosa', 80); tube(s, curve([(.034, .006, .017), (.026, .030, .019), (.012, .056, .011), (0, .073, 0)]), np.linspace(.0042, .0020, 17), 'samosa', 7); tube(s, curve([(-.034, .006, .017), (0, .0045, .0275), (.034, .006, .017)]), [.0030]*17, 'samosa', 7); node('samosa', s, c + R @ [0, y - .0435, 0], R @ ry(16), 'egg_samosa')
    m = Part(); cyl(m, (0, -.045, 0), .0042, .085, 'Y', 'wood', 12); cyl(m, (0, 0, 0), .0085, .034, 'X', 'steel', 16, .002); node('hammer', m, c + R @ [w/2 + .012, y + .050, .010], R @ ry(90), 'egg_samosa')
    # 11 binoculars, for those who watch from afar
    c = at(-42, 1.08, 2.486); R = frame(-42, 0) @ ry(158); q = Part()
    for sx in (1, -1): lathe(q, [(-.062, 0), (-.060, .0150), (-.052, .0165), (-.050, .0140), (-.030, .0150), (-.024, .0215), (.026, .0235), (.050, .0270), (.062, .0275), (.064, .0255), (.060, .0225)], (sx*.034, .0285, 0), 'Z', 'soft', 28); lathe(q, [(.0590, .0230), (.0575, 0)], (sx*.034, .0285, 0), 'Z', 'lens', 24); lathe(q, [(.0455, .0268), (.0485, .0272)], (sx*.034, .0285, 0), 'Z', 'gold', 28); lathe(q, [(-.0605, .0120), (-.0610, 0)][::-1], (sx*.034, .0285, 0), 'Z', 'gloss', 20)
    for z_ in (-.020, .022): box(q, (0, .036, z_), (.040, .012, .016), 'steel_dark', .004)
    cyl(q, (0, .038, 0), .0072, .050, 'Z', 'steel', 18); node('egg_binoc', q, c, R); s = Part(); tube(s, curve([c + R @ [.058, .03, -.01], c + R @ [.085, .012, .02], c + R @ [.070, .003, .085], c + R @ [0, .003, .105], c + R @ [-.070, .003, .080], c + R @ [-.085, .012, .02], c + R @ [-.058, .03, -.01]], 30), .0032, 'cloth', 7); p.merge(s)
    # 12 hidden: the presentation everybody talks about, in a socket behind the driver's left shoulder, above the back wall panel
    c = np.array([.86, 3.16, ZC - .985]); B = np.stack([[-1., 0, 0], [0, 1., 0], [0, 0, 1.]], 1) @ np.diag([-1., 1, 1]); q = Part(); slab(q, .12, .075, .012, .008, 'gloss', c=(0, 0, -.006)); slab(q, .020, .009, .004, .001, 'steel', c=(0, .012, .001), bev=.0005, n=1); p.merge(q, M4(c, B)); s = Part(); box(s, (0, 0, .006), (.0130, .0055, .014), 'steel', .0008); slab(s, .022, .058, .010, .004, 'trim', c=(0, -.026, .018), bev=.0018); cyl(s, (0, -.048, .0232), .0022, .002, 'Z', 'led_blink', 10, .0005)
    node('egg_deck', s, c + [0, .012, .002], B); place('pl_deck', c + [0, .012 - .022, .002 + .0232], B, .020, .040, 'egg_deck')

# ------------------------------------------------------------------ bake and export
def hemi(n): i = np.arange(n) + .5; r = np.sqrt(i/n); f = i*math.pi*(3 - math.sqrt(5)); return np.stack([r*np.cos(f), r*np.sin(f), np.sqrt(1 - r*r)], 1)
def bake(V, N, bvh):
    n = 24 if DRAFT else 220; L = hemi(n); a = np.where(np.abs(N[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]]); X = unit(np.cross(a, N)); Y = np.cross(N, X); O = V + N*.0012; out = np.ones((len(V), 3)); J = [np.array([.03*cos(t), 0, .03*sin(t)]) for t in np.linspace(0, 6.28, 5)[:4]]
    for k in range(len(V)):
        o = Vector(O[k]); ao = sky = 0.
        for d in (L @ np.stack([X[k], Y[k], N[k]])).tolist():
            h = bvh.ray_cast(o, d)
            if h[0] is None: sky += 1.
            elif h[3] < .22: ao += (1 - h[3]/.22)**.6
        b = 0.
        for lp in LAMPS:
            for j in J:
                e = lp + j - O[k]; q = float(np.linalg.norm(e)); e /= q; c = float(e @ N[k])
                if c > 0 and bvh.ray_cast(o, e, q - .02)[0] is None: b += c*min(1.4, .55/(q*q))*(.35 + .65*max(0., e[1]))/len(J)/len(LAMPS)
        out[k] = 1 - ao/n, sky/n, min(1., b)
    return out
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); p = Part(); shell(p); desk(p)
    screen(p, 'main', -7.4, .200, .158); screen(p, 'line', -28.5, .262, .158); screen(p, 'next', 28.5, .262, .158)
    lever(p, 'power', -26, .665, 'led_blue'); lever(p, 'brake', 26, .665, 'horn_red'); buttons(p); fittings(p); eggs(p)
    NODES.insert(0, ('cab', p, np.zeros(3), np.eye(3), None, True))
    V, T, n = [], [], 0
    for name, q, c, R, par, solid in NODES:
        if not solid: continue
        v, _, t, _ = q.arrays(); V.append(v); T.append(t + n); n += len(v)
    bvh = BVHTree.FromPolygons([tuple(v) for v in np.concatenate(V)], [tuple(t) for t in np.concatenate(T).tolist()], all_triangles=True)
    names = sorted({m for _, q, *_ in NODES for m in q.names}); mat = bpy.data.materials.new('cab'); mat.use_backface_culling = True; objs = {}; tot = [0, 0]
    root = bpy.data.objects.new('cockpit', None); bpy.context.collection.objects.link(root); root['palette'] = ','.join(names); root['eye'] = ','.join(map(str, EYE))
    def matrix(c, R, s=(1, 1, 1)): B = np.eye(4); B[:3, :3] = C @ (R*np.asarray(s)) @ C.T; B[:3, 3] = C @ c; return Matrix(B.tolist())
    for name, q, c, R, par, solid in NODES:
        v, nn, t, m = q.arrays(); im = np.array([names.index(x) for x in q.names])[m]                     # one vertex per corner and material
        key = np.unique(np.stack([t.ravel(), np.repeat(im, 3)], 1), axis=0, return_inverse=True); vi, mi = key[0][:, 0], key[0][:, 1]; t = key[1].reshape(-1, 3); v, nn = v[vi], nn[vi]; col = bake(v, nn, bvh)
        lv, ln = (v - c) @ R, nn @ R; me = bpy.data.meshes.new('geo_' + name); me.from_pydata((lv @ C.T).tolist(), [], t.tolist()); me.update(); me.materials.append(mat); me.polygons.foreach_set('use_smooth', np.ones(len(t), bool)); me.normals_split_custom_set_from_vertices((ln @ C.T).tolist())
        ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); k = np.ones((len(v), 4), np.float32); k[:, :3] = col; ca.data.foreach_set('color', k.ravel()); me.color_attributes.active_color = ca
        uv = me.uv_layers.new(name='UVMap'); li = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', li); U = np.zeros((len(li), 2), np.float32); U[:, 0] = (mi[li] + .5)/len(names); U[:, 1] = .5; uv.data.foreach_set('uv', U.ravel())
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); objs[name] = o; o.matrix_world = matrix(c, R); tot[0] += len(t); tot[1] += len(v); print(f'{name:16s} tris {len(t):6d} verts {len(v):6d}  sky {col[:, 1].mean():.2f} lamp {col[:, 2].mean():.2f}')
    q = NODES[0][1]; tests = {'desk': (0, 1, 0), 'cowl': (0, 1, 0), 'soft': (0, .5, -1)}
    for V, N, T, M in zip(q.V, q.N, q.T, q.M):
        m = q.names[M[0]]; t = T - T.min(); g = np.cross(V[t[:, 1]] - V[t[:, 0]], V[t[:, 2]] - V[t[:, 0]]).sum(0)
        if m in tests and len(V) > 300: print('orient', m, np.round(g, 3), np.round(N.mean(0), 2))
        if m.startswith('shell') and len(V) > 300: c0 = np.array([0, 2.6, 8.4]); print('orient', m, 'towards inside', round(float(((c0 - V)*N).sum(1).mean()), 2), len(V))
    for name, c, R, w, h, par in PLACES: o = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(o); objs[name] = o; o.matrix_world = matrix(c, R, (w, h, 1))
    bpy.context.view_layer.update()
    for name, par in [(n[0], n[4]) for n in NODES] + [(q[0], q[5]) for q in PLACES]: o = objs[name]; w = o.matrix_world.copy(); o.parent = objs[par] if par else root; o.matrix_parent_inverse = Matrix(); o.matrix_basis = (objs[par].matrix_world.inverted() if par else Matrix()) @ w; bpy.context.view_layer.update()
    b = K.opt('--blend')
    if b: bpy.ops.wm.save_as_mainfile(filepath=b)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_texcoords=True, export_normals=True, export_extras=True, export_tangents=False, export_animations=False, export_cameras=False, export_lights=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True)
    print('GLB', OUT, os.path.getsize(OUT)/1e6, 'MB; tris, verts', tot, 'palette', names)
if __name__ == '__main__': main()
