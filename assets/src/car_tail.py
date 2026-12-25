"""LINE 508 - generates public/models/car_tail.glb: the garden lounge, coach 8 and the last of the party train. A garden indoors, and at the end a window on the track that runs away.

Run:  blender -b -P assets/src/car_tail.py [-- --draft] [--out /path/x.glb]

From the front (z in metres):
   11.9          doorway to the stage, tall painted flowers beside it
   10.2 -  8.4   -X the potting bench, +X steps full of flower pots
    7.7 - -5.2   a lawn with stepping stones
    5.4 -  3.6   a mango tree with a round bench under it: six places, people look outwards, one walks round it on both sides
   -0.3 - -1.0   two swings on chains, facing the big window; the way goes between them
   -2.2 - -4.9   +X a bed of vegetables with a scarecrow, -X a bowl of floating flowers
   -6.6 - -10.7  long benches under both windows, a round rug, two cushions in front of the glass
  -11.9          the big window. No door
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
from carparts import *
LOOK = dict(grass_a=[0x86b84e, 0], grass_b=[0x7aad46, 0], grass_d=[0x568a35, 0], stone_a=[0xc9bfa8, .05], stone_b=[0xb5aa93, .05], soil=[0x5a3a26, 0], bark=[0x8a5c3a, 0], bark_d=[0x6f472c, 0], brick=[0xc7643c, .03], lime=[0xfbf3e0, .05], leaf_d=[0x2f7a40, .08], leaf_p=[0xe8488f, .03], leaf_q=[0xf57db0, .03], leaf_o=[0xf79a1f, .03], leaf_w=[0xfff6e6, .03], mango=[0xf6b32c, .15], mango_r=[0xe9803a, .15],
    glaze_b=[0x2f73b5, .45], berry=[0xd8344a, .25], brinjal=[0x5b3480, .4], can=[0x3f8fa3, .4], bronze=[0xb98436, .6], water=[0x9ed4d6, .8], parrot=[0x5cb531, .05], parrot_d=[0x2f8a3a, .05], cane=[0xe0a95c, .05], rope=[0xe9d3a3, 0], cu_a=[0xf3b62c, .03], cu_b=[0xe0588f, .03], cu_c=[0xfaf0dc, .03], cu_d=[0x2f8f83, .03], fur=[0xf0a24e, 0], fur_d=[0xcf7a2c, 0], sack=[0xd8b983, 0],
    m_sky=[0xffe7b0, 0], m_sun=[0xffc24a, 0], m_far=[0x9cc870, 0], m_near=[0x5f9e45, 0], m_stem=[0x2f7a40, 0], m_red=[0xe0533d, 0], m_pink=[0xe8609a, 0], m_white=[0xfff6e2, 0], rug_g=[0x4f8f3e, 0], rug_l=[0xbfd98a, 0])
RN = np.random.default_rng(11)
TREE = (0., 4.5)

def blob(p, c, r, mat, seed=0, nu=9, nv=5):
    """A clump of leaves: a rough ball with flat faces."""
    g = np.random.default_rng(seed); k = g.uniform(.86, 1.12, (nv + 1, nu)); c, r = V3(*c), V3(*r); V = []
    for i in range(nv + 1):
        for j in range(nu): a, b = -HP + PI*i/nv, 2*PI*(j + .5*(i % 2))/nu; V.append(c + r*k[i, j if 0 < i < nv else 0]*V3(cos(a)*cos(b), sin(a), cos(a)*sin(b)))
    if nu < 8: q = Part(); q.poly(V, [[i*nu + j, (i + 1)*nu + j, (i + 1)*nu + (j + 1) % nu, i*nu + (j + 1) % nu] for i in range(nv) for j in range(nu)], mat, 75); p.merge(q); return      # a small one: soft
    for i in range(nv):
        for j in range(nu):
            a, b, e, f = i*nu + j, i*nu + (j + 1) % nu, (i + 1)*nu + (j + 1) % nu, (i + 1)*nu + j
            for t in (((a, f, e), (a, e, b)) if i % 2 else ((a, f, b), (b, f, e))):
                P = [V[q] for q in t]; n = np.cross(P[1] - P[0], P[2] - P[0]); l = np.linalg.norm(n)
                if l < 1e-7: continue
                n = n/l; s = np.sign(n @ (sum(P)/3 - c)); p.raw(P, [n*s]*3, [(0, 1, 2) if s > 0 else (0, 2, 1)], mat)
def blade(p, c, yaw, L_, w, lean, mat):
    """A small leaf that bends outwards: like leaf() with a third of the corners."""
    e, s = V3(cos(yaw), 0, -sin(yaw)), V3(sin(yaw), 0, cos(yaw)); X = lambda t: V3(*c) + L_*t*(e*sin(lean*t) + V3(0, cos(lean*t*.8), 0)); V = [X(0), X(.45) - s*w/2, X(.5) + V3(0, -w*.12, 0), X(.45) + s*w/2, X(1)]
    for f in (False, True): q = Part(); q.poly([np.clip(v, [-2.24, -9, -11.8], [2.24, 9, 11.8]) for v in V], [[0, 1, 2], [0, 2, 3], [1, 4, 2], [2, 4, 3]], mat, 100, flip=f); p.merge(q)
def tufts(p, c, n, L_, w, mats=('leaf', 'leaf_l'), lean=.9, seed=0.):
    for i in range(n): t = i/max(1, n); (blade if L_ < .55 else leaf)(p, V3(*c), seed + i*2.4, L_*(1 - .3*t), w, lean*(.35 + t), mats[i % len(mats)])
def pottery(p, c, s, mat, band=None):
    lathe(p, [(0, .13*s), (.22*s, .19*s), (.23*s, .22*s), (.29*s, .22*s), (.29*s, .18*s), (.25*s, 0)], c, 'Y', mat, 9, 50)
    if band: lathe(p, [(.09*s, .162*s), (.14*s, .182*s)], c, 'Y', band, 9, 60)
def flowers(p, c, s, kind, seed=0):
    """What grows in a pot: c on top of the soil."""
    c = V3(*c)
    if kind in ('leaf_p', 'leaf_o', 'leaf_q', 'leaf_w'):
        blob(p, c + [0, .13*s, 0], (.21*s, .16*s, .21*s), 'leaf', int(abs(seed)), 7, 4)
        for i in range(8): a = i*2.4 + seed; h = .30 - .025*i; r = .04 + .022*i; bead(p, c + [r*s*cos(a), h*s, r*s*sin(a)], .050*s, kind, 5, 3)
    elif kind == 'tall': tufts(p, c, 8, .85*s, .16*s, seed=seed)
    elif kind == 'snake': [leaf(p, c + [.04*s*cos(i*2.4), 0, -.04*s*sin(i*2.4)], i*2.4, (.70 - .05*i)*s, .10*s, .12 + .05*i, ('leaf_d', 'leaf_l')[i % 2]) for i in range(6)]
    else: tufts(p, c, 7, .42*s, .17*s, ('leaf_l', 'leaf'), 1.2, seed)
def lawn(p, d):
    z0, z1 = 7.7045, -5.2045; clear_floor(p, z1, z0); n = 14; h = (z0 - z1)/n
    for i in range(n): quad(p, (-HW, F, z0 - h*(i + 1)), (0, 0, h), (2*HW, 0, 0), ('grass_a', 'grass_b')[i % 2], 2, 10)
    for z in (z0, z1):                                                       # a row of bricks closes the lawn
        for i in range(12): quad(d, (-HW + .02 + i*.3817, F + .005, z - .06), (0, 0, .12), (.355, 0, 0), ('brick', 'terracotta')[i % 2])
    P = [(0, 7.25), (.35, 6.65), (.95, 6.10), (1.34, 5.45), (1.48, 4.70), (1.42, 3.95), (1.08, 3.28), (.52, 2.72), (.05, 2.10), (-.06, 1.40), (.06, .70), (-.05, 0), (.05, -.70), (-.05, -1.40), (.06, -2.10), (-.05, -2.80), (.05, -3.50), (-.05, -4.20), (.03, -4.85)] + [(-.42, 6.70), (-1.0, 6.05), (-1.36, 5.35), (-1.47, 4.55), (-1.38, 3.80), (-1.02, 3.20), (-.48, 2.62)]
    for i, (x, z) in enumerate(P):
        g = np.random.default_rng(i); m = 9; r = [(.27 if i % 3 else .30)*g.uniform(.86, 1.10) for _ in range(m)]
        for k_, y_, m_ in ((1.10, .004, 'grass_d'), (1, .008, ('stone_a', 'stone_b')[i % 2])): flat(d, [(x + r[k]*k_*1.12*cos(2*PI*k/m), F + y_, z + r[k]*k_*.92*sin(2*PI*k/m) - (k_ > 1)*.012) for k in range(m)], m_)
    for i in range(54):                                                      # small flowers and tufts in the grass
        x, z = RN.uniform(-2.1, 2.1), RN.uniform(-5.0, 7.4)
        if any(math.hypot(x - a, z - b) < .36 for a, b in P) or math.hypot(x - TREE[0], z - TREE[1]) < 1.0 or -1.25 < z < -.05 and abs(x) > .6: continue
        if i % 3: a = RN.random()*6; d.raw([(x, F + .012, z)] + [(x + r*cos(a + PI*k/5), F + .010, z + r*sin(a + PI*k/5)) for k, r in enumerate((.050, .022)*5)], [(0, 1, 0)]*11, [(0, 1 + (k + 1) % 10, 1 + k) for k in range(10)], ('leaf_w', 'leaf_o', 'leaf_q')[i % 3])
        else: tufts(p, (x, F, z), 3, .085, .03, ('leaf', 'leaf_l'), .7, i)
    for s in (1, -1):                                                        # longer grass along the walls
        for i in range(84):
            z, h, e = 7.62 - i*.152, RN.uniform(.10, .27), RN.uniform(-.05, .05); V = [V3(s*2.225, F, z - .028), V3(s*2.225, F, z + .028), V3(s*(2.225 - h*.25), F + h, z + e)]; nn = unit(V3(-s, .35, 0)); p.raw(V, [nn]*3, [(0, 1, 2) if np.cross(V[1] - V[0], V[2] - V[0]) @ nn > 0 else (0, 2, 1)], ('leaf', 'leaf_l', 'leaf_d')[i % 3])
def tree(p, d):
    x, z = TREE; R = .84; c = at(x, 0, z)
    lathe(p, [(0, R - .03), (.24, R - .03), (.245, R + .01), (.29, R + .01), (.30, R - .02), (.30, .34)], c, 'Y', 'brick', 26, 40); lathe(p, [(.07, R - .026), (.19, R - .026)], c, 'Y', 'lime', 26, 60); disc(p, c + [0, .302, 0], R - .03, 'lime', 28, .34)
    for i in range(20): a = 2*PI*(i + .5)/20; e = V3(cos(a), 0, sin(a)); t = V3(-sin(a), 0, cos(a)); V = [c + e*(R - .012) + t*u + [0, y, 0] for u, y in ((-.07, .13), (0, .08), (.07, .13), (0, .18))]; p.raw(V, [e]*4, [(0, 1, 2), (0, 2, 3)] if np.cross(V[1] - V[0], V[2] - V[0]) @ e > 0 else [(0, 2, 1), (0, 3, 2)], ('m_red', 'glaze_b')[i % 2])
    lathe(p, [(.30, .34), (.34, .33), (.33, .28), (.30, 0)], c, 'Y', 'brick', 18, 40); disc(p, c + [0, .315, 0], .30, 'soil', 14)
    for i in range(12): a = i*.5236; tufts(p, c + [.25*cos(a), .31, .25*sin(a)], 2, .13, .035, seed=i)
    n = 9; zs = np.linspace(-R, R, n + 1)
    for a, b in zip(zs[:-1], zs[1:]): w = math.sqrt(max(0, (R + .012)**2 - (0 if a*b < 0 else min(abs(a), abs(b)))**2)); block(x - w, z + a, x + w, z + b)
    for i in range(6):
        a = PI/6 + i*PI/3; e = V3(cos(a), 0, sin(a)); r_ = math.atan2(e[0], e[2]); cush(p, at(x + .60*e[0], .330, z + .60*e[2]), (.42, .055, .36), ('cu_a', 'cu_b', 'cu_d')[i % 3], .025, .07, ry(math.degrees(r_))); seat(x + .60*e[0], z + .60*e[2], r_, .355, 'bench', (x + 1.18*e[0], z + 1.18*e[2]))
    # the tree
    T_ = curve([c + [0, .28, 0], c + [.05, .8, .03], c + [-.04, 1.4, .02], c + [.02, 2.05, -.03]], 9); tube(p, T_, list(np.interp(np.linspace(0, 1, len(T_)), [0, .15, .6, 1], [.215, .150, .120, .125])), 'bark', 9, caps=False)
    for i in range(5): a = i*1.257 + .3; e = V3(cos(a), 0, sin(a)); B = curve([c + [0, 1.80, 0], c + e*.25 + [0, 2.12, 0], c + e*.58 + [0, 2.42, 0]], 5); tube(p, B, list(np.linspace(.080, .035, len(B))), 'bark', 6, caps=False); r_ = curve([c + e*.10 + [0, .52, 0], c + e*.17 + [0, .38, 0], c + e*.27 + [0, .31, 0]], 4); tube(p, r_, list(np.linspace(.07, .03, len(r_))), 'bark', 5)
    for i in range(7): a = i*.8976; k = .66 if i % 2 else .72; blob(p, c + [k*cos(a), 2.50 + .07*(i % 3), k*sin(a)], (.46, .29, .46), ('leaf', 'leaf_d', 'leaf_l')[i % 3], i, 8, 4)
    blob(p, c + [0, 2.80, 0], (.68, .28, .68), 'leaf', 20, 11, 5); blob(p, c + [.05, 2.44, 0], (.52, .20, .52), 'leaf_d', 21, 10, 4)
    for i in range(11):                                                      # mangoes on their stalks
        a = i*2.4; k = .42 + .045*i; y = 2.18 - .07*(i % 3); e = c + [k*cos(a), y, k*sin(a)]; rod(p, e + [0, .05, 0], e + [0, .24, 0], .005, 'bark_d', 3); ell(p, e, (.048, .066, .048), ('mango', 'mango_r')[i % 3 == 0], R=rz(12), nu=8, nv=5)
    for i, a in enumerate((.9, 3.0, 5.1)): e = c + [.80*cos(a), 1.86, .80*sin(a)]; rod(p, e + [0, .16, 0], e + [0, .62, 0], .004, 'ink', 3); lantern(p, e, 1.05, ('kandil_y', 'kandil_o', 'kandil_p')[i], .7)
    parrot(p, c + [-.30, 2.02, .33], 2.2); parrot(p, c + [-.44, 2.04, .24], 2.9)
def parrot(p, c, yaw):
    q = Part(); ell(q, (0, .06, 0), (.036, .058, .040), 'parrot', R=rx(16), nu=8, nv=5); ell(q, (0, .125, .012), (.030, .030, .030), 'parrot', nu=8, nv=5); lathe(q, [(.092, .033), (.104, .033)], (0, 0, .008), 'Y', 'berry', 8, 60); ell(q, (0, .122, .046), (.009, .013, .012), 'berry', nu=5, nv=3); [bead(q, (s*.022, .132, .030), .006, 'ink', 4, 3) for s in (1, -1)]
    bx(q, (0, -.035, -.050), (.022, .16, .008), 'parrot_d', rx(16)); p.merge(q, T4(V3(*c), ry(math.degrees(yaw))))
def swing(p, s):
    """A plank on four chains, with a back of turned sticks."""
    x, z, h = s*1.38, -.65, .32; w = 1.22; cush(p, at(x, h - .045, z), (w, .07, .50), 'wood', .02, .05); block(x - w/2 - .03, z - .27, x + w/2 + .03, z + .32)
    for i, xx in enumerate((x - s*.30, x + s*.30)): cush(p, at(xx, h + .015, z - .02), (.54, .07, .44), ('cu_b', 'cu_a')[i], .03, .07); seat(xx, z - .02, PI, h + .05, 'bench', (xx, z - .56))
    zb = z + .24; rod(p, at(x - w/2 + .03, h + .42, zb + .03), at(x + w/2 - .03, h + .42, zb + .03), .024, 'wood', 7)
    for i in range(8): xx = x - w/2 + .09 + (w - .18)*i/7; lathe(p, [(0, .010), (.21, .024), (.43, .010)], at(xx, h - .02, zb - .02), 'Y', ('m_red', 'cu_a', 'cu_d')[i % 3], 6, 60)
    for sx in (1, -1):
        for zz in (z - .20, zb + .03):
            xx = x + sx*(w/2 - .03); y0 = F + (h if zz < z else h + .42); y1 = vault(xx) - .02; rod(p, (xx, y0, zz), (xx, y1, zz), .010, 'brass', 4); n = 5
            for k in range(n): bead(p, (xx, y0 + (y1 - y0)*(k + .5)/n, zz), .019, 'brass', 5, 3)
            lathe(p, [(-.035, .02), (-.03, .05), (0, .055)], (xx, y1 + .015, zz), 'Y', 'brass', 9, 50)
        rod(p, at(x + sx*(w/2 - .03), h + .20, z - .20), at(x + sx*(w/2 - .03), h + .20, zb), .016, 'wood', 6)
def bed(p):
    """Vegetables in a box of bricks, and somebody who keeps the parrots away."""
    x0, z0, z1 = 1.52, -2.15, -4.85; zc, L_ = (z0 + z1)/2, z0 - z1; block(x0 - .02, z1 - .03, HW, z0 + .03); t = F + .27
    cush(p, at(x0 + .05, .15, zc), (.12, .30, L_), 'brick', .02, .03); [cush(p, at((x0 + HW)/2 + .05, .15, z), (HW - x0 - .1, .30, .12), 'brick', .02, .03) for z in (z0 - .05, z1 + .05)]; quad(p, (x0 + .08, t, z1 + .05), (0, 0, L_ - .1), (HW - x0 - .08, 0, 0), 'soil', 6, 2)
    for i in range(7): bx(p, (x0 - .010, F + .15, z0 - .22 - i*.377), (.006, .10, .24), ('lime', 'cu_a')[i % 2], faces='xyYzZ')
    for i in range(8): e = V3(x0 + .23, t, z0 - .24 - i*.315); blob(p, e + [0, .06, 0], (.11, .09, .12), 'leaf', 40 + i, 6, 4); [bead(p, e + [.055*cos(a), .145, .065*sin(a)], .040, ('leaf_o', 'cu_a')[(i + j) % 2], 5, 3) for j, a in enumerate((.4, 2.4, 4.5))]
    for i in range(3):                                                       # tomatoes on sticks
        e = V3(2.02, t, z0 - .36 - i*.36); rod(p, e, e + [0, .72, 0], .010, 'cane', 5); blob(p, e + [0, .30, 0], (.13, .22, .13), 'leaf_l', 60 + i, 7, 4); [bead(p, e + [-.125*cos(a), y, .125*sin(a)], .038, 'berry', 7, 4) for a, y in ((0, .24), (.9, .40), (-.9, .36), (-.4, .13))]
    for i in range(3): e = V3(2.02, t, z1 + .34 + i*.34); tufts(p, e, 6, .34, .15, ('leaf_d', 'leaf'), 1.0, i); [ell(p, e + [-.10*cos(a), .13, .11*sin(a)], (.032, .062, .032), 'brinjal', nu=7, nv=5) for a in (.2, 1.6, -1.2)]
    e = V3(2.0, t, zc); rod(p, e, e + [0, .95, 0], .016, 'wood_d', 6); q = Part(); kurta(q, V3(0, .92, 0), 'cu_d', 'cu_a', .62, 0); ell(q, (0, .985, 0), (.095, .105, .090), 'sack', nu=10, nv=7)
    for sx in (1, -1): bead(q, (sx*.035, 1.00, .083), .012, 'ink', 6, 3); [rod(q, (sx*.22, .50, 0), (sx*(.24 + .03*k), .42, .02*k), .006, 'rope', 3) for k in (-1, 0, 1)]
    bx(q, (0, .955, .086), (.05, .008, .006), 'm_red'); lathe(q, [(0, 0), (0, .20), (.012, .20), (.03, .11), (.12, .095), (.135, 0)], (0, 1.055, 0), 'Y', 'cane', 14, 50); lathe(q, [(.038, .114), (.066, .109)], (0, 1.055, 0), 'Y', 'cu_b', 14, 60); p.merge(q, T4(e, ry(-90)))
    parrot(p, V3(1.99, t + 1.19, zc), -1.4)
def urli(p, d):
    """A wide bowl of water with flowers on it, reeds and a frog of clay beside it."""
    c = at(-1.62, 0, -3.35); lathe(p, [(0, .26), (.05, .27), (.12, .20), (.18, .22)], c, 'Y', 'stone_b', 14, 40); lathe(p, [(.17, .16), (.20, .32), (.30, .46), (.35, .50), (.365, .54), (.375, .53), (.35, .47)], c, 'Y', 'bronze', 22, 50); disc(p, c + [0, .335, 0], .48, 'water', 24); block(-2.17, -3.90, -1.08, -2.80)
    for r_, n, m, k in ((.40, 16, 'leaf_o', .038), (.30, 11, 'leaf_p', .038), (.20, 8, 'leaf_w', .036)): [bead(p, c + [r_*cos(2*PI*i/n), .345, r_*sin(2*PI*i/n)], k, m, 5, 3) for i in range(n)]
    petal(p, c + [0, .345, 0], 0, .13, .04, 8, 'leaf_q', .006); petal(p, c + [0, .345, 0], 0, .085, .03, 7, 'leaf_p', .020); bead(p, c + [0, .37, 0], .026, 'cu_a', 7, 4)
    for x, z, s, k, m in ((-2.02, -2.42, 1.15, 'tall', 'glaze_b'), (-2.02, -4.45, 1.05, 'snake', 'terracotta')): pottery(p, at(x, 0, z), s, m, 'lime'); flowers(p, at(x, .25*s, z), s, k, 1); LEAVES_.append((x, z, 1.1)); block(x - .25, z - .25, x + .25, z + .25)
    e = at(-1.45, 0, -4.35); ell(p, e + [0, .055, 0], (.085, .065, .10), 'parrot_d', nu=9, nv=5); [bead(p, e + [s*.040 + .01, .125, .04], .026, 'parrot', 7, 4) for s in (1, -1)]; [bead(p, e + [s*.042 + .02, .130, .060], .012, 'ink', 5, 3) for s in (1, -1)]; block(-1.56, -4.47, -1.34, -4.23)
def lounge_(p, d):
    """The last metres: sit along the windows and watch the track run away."""
    zs = [-7.1 - 1.02*i for i in range(4)]; zc = sum(zs)/4
    for s in (1, -1):
        cush(p, at(s*1.99, .11, zc), (.60, .22, 4.20), 'wood', .02, .05); block(s*1.66, zc - 2.12, s*HW, zc + 2.12)
        for i in range(7): petal(p, (s*1.686, F + .12, zc + 1.80 - i*.60), .012, .075, .026, 5, ('cu_a', 'lime')[i % 2], .004, 0, rz(s*90))
        for i, z in enumerate(zs):
            cush(p, at(s*1.96, .275, z), (.62, .12, 1.0), 'cu_c', .05, .09); seat(s*1.92, z, -s*HP, .33, 'sofa', (s*1.38, z)); cush(p, at(s*2.19, .50, z + .20), (.15, .32, .40), ('cu_b', 'cu_a', 'cu_d', 'm_red')[(i + (s < 0)*2) % 4], .06, .10, rz(-s*12))
            if i % 2 == (s > 0): cush(p, at(s*2.14, .46, z - .20), (.13, .24, .28), ('cu_a', 'cu_d')[i // 2], .05, .08, rz(-s*18) @ rx(6))
        c = at(s*1.98, 0, -6.02); lathe(p, [(0, .19), (.03, .20), (.05, .07), (.36, .06), (.40, .24)], c, 'Y', 'wood', 14, 45); lathe(p, [(.40, .27), (.42, .28), (.44, .27), (.44, 0)], c, 'Y', 'top', 18, 50); table(s*1.98, -6.02, F + .44, .22); block(s*1.70, -6.30, s*2.27, -5.74)
        if s > 0: L.plate(p, c + [-.08, .44, .10], 3, .11); glass(p, c + [-.12, .44, -.12]); glass(p, c + [.06, .44, -.17]); lantern(p, c + [.13, .44, .08], .9)
        else: lathe(p, [(0, .06), (.04, .10), (.11, .095), (.15, .05), (.17, .02), (.18, .02), (.185, 0)], c + [.02, .44, .06], 'Y', 'glaze_b', 12, 50); tube(p, curve([c + [.10, .50, .06], c + [.17, .54, .06], c + [.20, .60, .06]], 5), .014, 'glaze_b', 5); [glass(p, c + [.10 - .16*i, .44, -.14]) for i in range(2)]
    for a_, b_, m in ((1.22, 1.08, 'rug_g'), (1.08, .98, 'rug_l'), (.98, .74, 'cu_d'), (.74, 0, 'rug_l')): disc(d, (0, F + .006, -8.45), a_, m, 40, b_, None, 2 if b_ == 0 else 1)
    petal(d, (0, F, -8.45), .10, .70, .115, 12, 'rug_g', .0085); petal(d, (0, F, -8.45), .12, .46, .07, 12, 'cu_a', .0105, .5); disc(d, (0, F + .012, -8.45), .10, 'cu_b', 16)
    for i in range(20): a = 2*PI*i/20; flat(d, [(r_*cos(a + t), F + .0085, -8.45 + r_*sin(a + t)) for r_, t in ((.78, 0), (.86, -.07), (.94, 0), (.86, .07))], ('cu_a', 'cu_c')[i % 2])
    for x, m, m2 in ((.92, 'cu_b', 'cu_a'), (-.92, 'cu_a', 'm_red')):         # two round cushions right before the glass
        c = at(x, 0, -10.45); lathe(p, [(0, .20), (.08, .245), (.16, .235), (.215, .16), (.22, 0)], c, 'Y', m, 16, 70); lathe(p, [(.095, .249), (.135, .246)], c, 'Y', m2, 16, 60); bead(p, c + [0, .22, 0], .025, m2, 6, 3); seat(x, -10.45, PI, .22, 'cushion', (x*.42, -10.62)); block(x - .24, -10.69, x + .24, -10.21)
    for z in (-7.35, -9.55): pendant(p, 0, 3.90, z, .25, 'cane', 1.6, seg=14, tall=.6); lathe(p, [(.05, .254), (.085, .248)], (0, 3.90, z), 'Y', 'leaf', 14, 60)
    for s in (1, -1):
        for a, b in ((-5.0, -8.25), (-8.25, -11.4)): bulbs(p, (s*2.0, vault(2.0) - .10, a), (s*2.0, vault(2.0) - .10, b), .16, 9, .034, 4, .6, seg=(6, 4))
def potting(p):
    c = at(-2.0, 0, 9.35); cush(p, c + [0, .62, 0], (.60, .06, 1.62), 'wood', .02, .04); cush(p, c + [-.02, .16, 0], (.50, .04, 1.50), 'wood', .012, .03); block(-HW, 8.52, -1.68, 10.18); table(-2.0, 9.35, F + .65, .2)
    for sx in (.24, -.24): [bx(p, c + [sx, .30, sz*.74], (.06, .60, .06), 'wood_d', faces='xXzZ') for sz in (1, -1)]
    for i, (z, s, m) in enumerate(((.52, .80, 'terracotta'), (.10, .70, 'glaze_b'), (-.32, .85, 'terracotta'), (-.62, .55, 'lime'))): pottery(p, c + [0, .18, z], s, m); (pottery(p, c + [.0, .30, z], s*.92, m) if i % 2 == 0 else None)
    t = .65; bx(p, c + [-.05, t + .035, .42], (.36, .07, .56), 'cane', faces='xXyYzZ'); [tufts(p, c + [-.15 + .10*(i % 3), t + .07, .22 + .17*(i//3)], 3, .10, .045, ('leaf_l', 'leaf'), .8, i) for i in range(9)]
    pottery(p, c + [-.03, t, -.08], .62, 'terracotta', 'lime'); flowers(p, c + [-.03, t + .15, -.08], .75, 'leaf_p', 3); pottery(p, c + [-.05, t, -.62], .60, 'glaze_b'); flowers(p, c + [-.05, t + .15, -.62], .8, 'fern', 2)
    can(p, c + [.05, t, -.34], 1.0, 200); rod(p, c + [.18, t + .012, .02], c + [.20, t + .012, .16], .014, 'm_red', 5); bx(p, c + [.17, t + .010, -.05], (.05, .012, .11), 'steel', ry(8))
def can(p, c, k=1., yaw=0.):
    """A watering can."""
    q = Part(); lathe(q, [(0, .095), (.012, .10), (.15, .085), (.16, .092), (.165, .075), (.15, 0)], (0, 0, 0), 'Y', 'can', 12, 50); tube(q, [(.08, .04, 0), (.17, .12, 0), (.23, .20, 0)], [.022, .015, .013], 'can', 6, caps=False); w = Part(); lathe(w, [(0, .013), (.035, .038), (.040, 0)], (0, 0, 0), 'Y', 'brass', 9, 50); q.merge(w, T4((.225, .193, 0), rz(-42)))
    tube(q, curve([(-.07, .155, 0), (-.05, .26, 0), (.05, .26, 0), (.07, .155, 0)], 7), .009, 'can', 5, caps=False); tube(q, curve([(-.085, .13, 0), (-.16, .13, 0), (-.15, .04, 0), (-.095, .03, 0)], 6), .009, 'can', 5, caps=False); lathe(q, [(.06, .0985), (.085, .0955)], (0, 0, 0), 'Y', 'cu_a', 12, 60); p.merge(q, T4(V3(*c), ry(yaw) @ np.diag([k, k, k])))
def steps(p):
    """Three steps of flower pots."""
    x0 = 1.60; block(x0 - .02, 8.50, HW, 10.22); k = 0
    for i, (x, h) in enumerate(((1.72, .22), (1.95, .46), (2.17, .70))): cush(p, at(x, h - .02, 9.36), (.24, .04, 1.66), 'wood', .012, .02); [bx(p, at(x + .03, h/2 - .02, 9.36 + sz*.76), (.17, h - .04, .04), 'cane', faces='xXzZ') for sz in (1, -1)]
    for h, x, zs, S in ((.22, 1.72, (.60, .20, -.20, -.60), .52), (.46, 1.95, (.42, -.02, -.44), .58), (.70, 2.15, (.55, 0, -.55), .62)):
        for z in zs: m = ('terracotta', 'glaze_b', 'lime', 'terracotta', 'cu_a')[k % 5]; pottery(p, at(x, h, 9.36 + z), S, m, ('lime', 'cu_a', 'm_red', 'glaze_b', 'm_red')[k % 5]); flowers(p, at(x, h + .24*S, 9.36 + z), S*1.12, ('leaf_o', 'fern', 'leaf_p', 'fern', 'leaf_w', 'leaf_q', 'leaf_o', 'tall', 'leaf_p', 'fern', 'leaf_w')[k], k); k += 1
def foliage(p, o, nn, i, g, pink):
    """One leaf of a climber, every fourth is a flower. o: place, nn: where it looks."""
    u = unit(np.cross(nn, V3(*g.normal(size=3)))); w = np.cross(nn, u); L_ = g.uniform(.055, .10)
    if i % 4 == 0: [p.raw([o + nn*h_ + a_*.066, o + nn*(h_ - .008) + b_*.030, o + nn*h_ - a_*.066, o + nn*(h_ - .008) - b_*.030], [nn]*4, [(0, 1, 2), (0, 2, 3)] if np.cross(b_ - a_, -a_*2) @ nn > 0 else [(0, 2, 1), (0, 3, 2)], pink[i % 8 == 0]) for a_, b_, h_ in ((u, w, .020), (w, u, .025))]; return
    V = [o - u*L_, o + w*L_*.55 + nn*.02, o + u*L_, o - w*L_*.55 + nn*.02]; p.raw(V, [unit(nn + w*k) for k in (0, .5, 0, -.5)], [(0, 1, 2), (0, 2, 3)] if np.cross(V[1] - V[0], V[2] - V[0]) @ nn > 0 else [(0, 2, 1), (0, 3, 2)], ('leaf', 'leaf_l', 'leaf_d')[i % 3])
def hanging(p):
    """Baskets of ferns, and climbers on the arches."""
    for x, z, k in ((1.62, 7.15, 'leaf_q'), (-1.62, 7.15, 'fern'), (1.72, 1.65, 'fern'), (-1.72, 1.65, 'leaf_o'), (1.62, -5.35, 'leaf_p'), (-1.62, -5.35, 'fern')):
        c = V3(x, F + 1.98, z); lathe(p, [(-.13, 0), (-.12, .08), (-.05, .17), (0, .19), (.02, .185), (-.01, .15)], c, 'Y', 'cane', 11, 50); [rod(p, c + [.18*cos(a), .01, .18*sin(a)], c + [0, .42, 0], .005, 'rope', 3) for a in (.5, 2.6, 4.7)]; hang(p, x, z, c[1] + .40, 'rope', .006); flowers(p, c, .95, k, z); [blade(p, c + [.15*cos(a), 0, .15*sin(a)], -a, .34, .08, 1.9, ('leaf', 'leaf_l')[i % 2]) for i, a in enumerate(np.linspace(0, 2*PI, 6, endpoint=False))]
    for j, zr in enumerate(RIBS):
        g = np.random.default_rng(30 + j); pink = ('leaf_p', 'leaf_q') if j % 2 == 0 else ('leaf_o', 'leaf_w')
        for i in range(86):
            t = g.uniform(-.06, 1.06); a = PI*t
            if 0 <= t <= 1: x = 2.16*cos(a); y = vault(x) - .095; nn = unit(V3(-cos(a)*.75, -max(.15, sin(a)), 0))
            else: s = 1 if t < 0 else -1; x = s*2.195; y = SPRING - (abs(t - .5) - .5)*14 - .02; nn = V3(-s, 0, 0)
            foliage(p, V3(x, y, zr + g.uniform(-.17, .17)) + nn*g.uniform(0, .05), nn, i, g, pink)
def ends(p, d, g):
    doorway(p, 1); endwindow(p, g, -1, (-1.85, 1.85, F + .42, F + 2.42))
    m = Mural(d, 1); m.fill('m_sky', 1); m.ball(-1.42, F + 2.12, .34, 'm_sun', 2, 24); m.hills(lambda x: F + 1.12 + .14*sin(x*1.7 + .5), 'm_far', 3); m.hills(lambda x: F + .88 + .09*sin(x*2.6 + 2.), 'm_near', 4)
    for x, h, a, k, r_ in ((1.02, 1.85, .05, 'm_red', .20), (1.48, 2.25, -.04, 'm_pink', .25), (1.93, 1.62, .03, 'm_white', .19), (-1.05, 1.62, -.03, 'm_pink', .19), (-1.52, 1.50, .05, 'm_white', .19), (-1.95, 1.90, .02, 'm_red', .20)):
        y0, y1 = F + .65, F + h; n = 7; X = lambda t: x + a*sin(t*PI*1.5)
        for i in range(n): t0, t1 = i/n, (i + 1)/n; m.shape([(X(t0) - .018, y0 + (y1 - y0)*t0), (X(t0) + .018, y0 + (y1 - y0)*t0), (X(t1) + .018, y0 + (y1 - y0)*t1), (X(t1) - .018, y0 + (y1 - y0)*t1)], 'm_stem', 5)
        for i in range(1, 5):
            for s in (1, -1): t = i/6; m.shape([(X(t) + s*u, y0 + (y1 - y0)*t + v) for u, v in ((0, 0), (.09, .11), (.19, .13), (.13, .03))], 'm_stem', 5)
        for i in range(8): b = 2*PI*i/8; m.shape([(X(1) + (cos(b)*u - sin(b)*v)*r_, y1 + (sin(b)*u + cos(b)*v)*r_) for u, v in ((.2, 0), (.62, .27), (1, 0), (.62, -.27))], k, 6)
        m.ball(X(1), y1, r_*.36, 'm_sun' if k != 'm_white' else 'm_red', 7, 12)
    g_ = np.random.default_rng(77)                                            # a climber round the big window
    for i in range(130):
        t = g_.uniform(0, 1); s = 1 if g_.random() < .5 else -1; x, y = (s*(2.08 + g_.uniform(-.04, .10)), F + .75 + t*3.2) if t < .5 else (s*2.06*(2 - 2*t), F + 2.64 + g_.uniform(-.05, .14))
        if y < vtop(x) - .06: foliage(p, V3(x, y, Z0 + .065 + g_.uniform(0, .04)), V3(0, 0, 1), i, g_, ('leaf_p', 'leaf_q'))
def main():
    start('tail', **LOOK); p, f, d, g = Part(), Part(), Part(), Part(); room(p, g); ends(p, d, g); lawn(p, d); L.route(p); runner(d, 11.55, 7.95); n = 0
    for fn, a in ((tree, (f, d)), (swing, (f, 1)), (swing, (f, -1)), (bed, (f,)), (urli, (f, d)), (lounge_, (f, d)), (potting, (f,)), (steps, (f,)), (hanging, (f,))): fn(*a); m = sum(len(t) for t in f.T); print(f'  {fn.__name__}: {m - n} triangles'); n = m
    can(f, at(-1.95, 0, 2.35), 1.5, -30); block(-2.22, 2.12, -1.58, 2.60); paws(f, at(-1.95, .012, .62), .8, .95, cat=True); block(-2.22, .36, -1.66, .90)
    L.plant(f, 2.0, 11.25, .95, 'glaze_b', 4); L.plant(f, -2.0, 11.25, .95, 'terracotta', 1); L.plant(f, 2.02, 1.10, .9, 'terracotta', 3); L.plant(f, 2.08, -11.40, .62, 'terracotta', 3); L.plant(f, -2.08, -11.40, .62, 'glaze_b', 6)
    finish(p, f, d, g, spots=dict(arrive=[0, 9.4, PI], pantry=[1.30, 7.95, 0], counter=[-1.40, 9.35, -HP], dance=[0, -8.45, PI], tt=[1.25, 2.10, HP], rear=[0, -11.35, PI], driver=[0, 11.25, PI]), home=[10, 14, 11, 15, 0, 1, 6, 8])
main()
