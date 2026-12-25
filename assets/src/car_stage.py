"""LINE 508 - generates public/models/car_stage.glb: the stage, coach 7 of the party train. Somebody sings, the others sit close by, and there is a floor to dance on.

Run:  blender -b -P assets/src/car_stage.py [-- --draft] [--out /path/x.glb]

From the front (z in metres):
   11.9          doorway to the dining car
   10.4 -  8.6   +X a gramophone and records, -X a lemonade cart
    6.6 -  1.4   the dance floor of coloured tiles under a mirror ball, benches along both windows
   -1.0 - -5.6   +X the stage: half a circle of dark boards, level with the floor so that everybody can walk on; footlights, a curtain round the window
                 (the country runs by behind the singer), microphone, harmonium, tabla.  -X the listeners: a mattress with bolsters, round cushions before it
   -7.2 - -9.4   the green room: +X a mirror with bulbs, -X the costumes
  -11.9          doorway to the garden lounge, puppets on strings beside it
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
from carparts import *
LOOK = dict(stage_l=[0x8a5636, .35], velvet=[0xb21f45, .06], velvet_d=[0x8d1638, .06], stage_a=[0x5a3524, .35], stage_b=[0x643c29, .35], stage_c=[0x502e20, .35], gold=[0xf0b23a, .4], plum=[0x4a2f7d, .06], lilac=[0xa98ad6, .05], sheet=[0xfff4e2, 0], mirror=[0xdfeaf2, .9], mir_a=[0xc9d6e6, .9], mir_b=[0xf4f8ff, .9], mir_c=[0x9fb0d0, .9],
    tile_p=[0xe8569a, .35, .10], tile_y=[0xf7b733, .35, .10], tile_t=[0x36a99c, .35, .10], tile_v=[0x8a62c9, .35, .10], grout=[0x2c1d4a, .2], skin_d=[0xd9b48a, .05], wood_h=[0x9a5426, .3], grille=[0x3a3350, .05], cone=[0x6d6490, .1], lemon=[0xf6dc3c, .1], glass_g=[0x7fc79a, .6], bulb_p=[0xff8fc0, 0, 2.2], bulb_t=[0x7fe8da, 0, 2.0],
    fur=[0xe9dcc6, 0], fur_d=[0xc58b52, 0], night_a=[0x33246a, 0], night_b=[0x3d2c7a, 0], moon=[0xfff0c4, 0, .25], hill_a=[0x5a3f9c, 0], hill_b=[0x2a1c57, 0], arc_a=[0xf7c04a, 0], arc_b=[0xee7f4b, 0], arc_c=[0xe0588f, 0], arc_d=[0x9a62c4, 0], cane=[0xe0a95c, .05], rug_pl=[0x5b3a92, 0], rug_pk=[0xd9518a, 0])
CX, CZ, SA, SB = 2.30, -3.30, 1.74, 2.20                                    # the stage: centre at the window, depth, half its length
edge = lambda a, k=1.: (CX - SA*k*cos(a), CZ + SB*k*sin(a))

def aim(p, q, c, d): p.merge(q, T4(c, Q.facing(unit(V3(*d)))))              # a thing built along +z looks towards d
def cloth(p, x, y0, y1, za, zb, m=7, tie=.40, k0=.34, k1=.50, mat='velvet', depth=.045):
    """A curtain drawn aside: hangs from za to zb, is held at the height tie on the side of za. Its front looks to -x."""
    H = [y1, y1 - .25, (y1 + tie)/2 + .15, (y1 + tie)/2 - .15, tie + .22, tie + .06, tie - .06, (tie + y0)/2, y0]; W = [1, .97, .84, .68, k0 + .08, k0, k0, (k0 + k1)/2 + .04, k1]; V = []; n = 2*m + 1
    for y, w in zip(H, W):
        for j in range(n): u = j/(n - 1); V.append((x - .02 - depth*(1 if j % 2 else -.35)*(.5 + .5*w), F + y, za + (zb - za)*w*u))
    q = Part(); q.poly(V, [[i*n + j, i*n + j + 1, (i + 1)*n + j + 1, (i + 1)*n + j] for i in range(len(H) - 1) for j in range(n - 1)], mat, 100, flip=zb > za); p.merge(q)
    w = abs(zb - za)*k0; cush(p, (x - .035, F + tie, za + (zb - za)*k0/2), (.13, .07, w + .05), 'gold', .02); return q
def stage(p, d):
    # boards that run from the window to the edge
    n = 22; zs = [CZ + SB - 2*SB*i/n for i in range(n + 1)]; xe = lambda z: CX - SA*math.sqrt(max(0, 1 - ((z - CZ)/SB)**2))
    for i in range(n):
        za, zb = zs[i], zs[i + 1]; A = [(xe(za), F + .006, za), (xe((za + zb)/2), F + .006, (za + zb)/2), (xe(zb), F + .006, zb)]
        for u0, u1 in ((0, .5), (.5, 1)): L_ = [tuple(V3(*a)*(1 - u) + V3(HW, a[1], a[2])*u) for u in (u0, u1) for a in (A if u == u0 else A[::-1])]; L_ = [v for k, v in enumerate(L_) if np.linalg.norm(V3(*v) - L_[k - 1]) > .012]; flat(d, L_, ('stage_a', 'stage_b', 'stage_c')[(i*2) % 3])
    # the edge of brass and the lights in it
    m = 14; A = np.radians(np.linspace(-54, 54, m + 1)); ring_ = lambda k, y: [(edge(a, k)[0], F + y, edge(a, k)[1]) for a in A]
    strip(p, ring_(1.0, 0), ring_(1.0, .085), 'gold', 40); strip(p, ring_(1.0, .085), ring_(.955, .085), 'gold', 40); strip(p, ring_(.955, .085), ring_(.955, 0), 'wood_d', 40)
    for a in (A[0], A[-1]): x, z = edge(a, .977); lathe(p, [(0, .07), (.12, .07), (.15, .05), (.16, 0)], (x, F, z), 'Y', 'gold', 9, 50)
    for i in range(m):
        a = (A[i] + A[i + 1])/2; x, z = edge(a, .977); x0, z0 = edge(A[i], .977); x1, z1 = edge(A[i + 1], .977); block(min(x0, x1) - .045, min(z0, z1) - .02, max(x0, x1) + .045, max(z0, z1) + .02)
        if i % 2 == 0 or i == m - 1: continue
    for i in range(0, m + 1, 2):
        if i in (0, m): continue
        x, z = edge(A[i], .977); bead(p, (x, F + .105, z), .042, 'bulb', 7, 4); lamp((x + .10, F + .22, z), (.6, .8, 0), .22)
    for e in (1, -1): x, z = edge(e*math.radians(54), .977); block(x - .08, z - .08, x + .08, z + .08)
    # curtain: two halves beside the window, a pelmet in scallops above
    top = vault(2.08) - F - .03
    for e in (1, -1): cloth(p, 2.18, .02, top - .1, CZ + e*2.22, CZ + e*.50, 8); block(2.09, CZ + e*1.05, HW, CZ + e*2.26)
    x, n = 1.98, 9; y1 = vault(x) - .02; w = 4.62/n
    for i in range(n):
        z0 = CZ + 2.31 - w*i; arc_ = [(z0 - w/2 + w/2*cos(t), y1 - .24 - .17*sin(t)) for t in np.linspace(0, PI, 7)]
        for s in (-1, 1): P = [(x + .004*s, y1, z0), (x + .004*s, y1, z0 - w)] + [(x + .004*s, y, z) for z, y in arc_[::-1]]; q = Part(); q.poly(P, [list(range(len(P)))], ('velvet', 'velvet_d')[i % 2], 10, flip=s > 0); p.merge(q)
        for s in (-1, 1): A_, B_ = [(x + .007*s, y, z) for z, y in arc_], [(x + .007*s, y + .035, z) for z, y in arc_]; strip(p, A_, B_, 'gold', 60, s < 0)
    cush(p, (x, y1 - .02, CZ), (.05, .05, 4.66), 'gold', .012)
    for i in range(13): bead(p, (x - .035, y1 - .055, CZ + 2.16 - .36*i), .030, 'bulb', 6, 3)
    for z in (-1.9, -3.3, -4.7): lamp((x - .10, y1 - .12, z), (-.5, -.8, 0), .5)
    # microphone
    c = at(.80, 0, CZ); lathe(p, [(0, .11), (.018, .105), (.030, .03), (.034, .012)], c, 'Y', 'ink', 14, 50); rod(p, c + [0, .03, 0], c + [0, .74, 0], .011, 'steel', 7); lathe(p, [(.38, .016), (.45, .016)], c, 'Y', 'gold', 7, 60)
    q = Part(); ell(q, (0, .055, 0), (.050, .075, .050), 'steel', nu=10, nv=7); lathe(q, [(.035, .054), (.062, .054)], (0, 0, 0), 'Y', 'gold', 10, 50); lathe(q, [(-.05, .018), (0, .034)], (0, 0, 0), 'Y', 'ink', 8, 50); p.merge(q, T4(c + [0, .77, 0], rz(-14))); block(.69, CZ - .11, .91, CZ + .11)
    tube(d, [tuple(V3(v[0], F + .009, v[1])) for v in ((1.0, -3.36), (1.15, -3.62), (1.05, -3.95), (1.30, -4.02), (1.62, -3.78), (2.05, -3.9))], .006, 'ink', 3, caps=False)
    guitar(p, 2.02, -5.72); disc(d, (1.18, F + .0085, CZ), .46, 'stage_l', 26)
    harmonium(p, 1.06, -4.30, -70); round_(p, 1.45, -4.42, 'plum', 'gold', .18, .17, (1.86, -4.42), 'stage')
    tabla(p, 1.07, -2.30); round_(p, 1.45, -2.22, 'plum', 'gold', .18, .17, (1.86, -2.22), 'stage')
    # spotlights on a bar
    y = F + 2.66; rod(p, (.62, y, -1.25), (.62, y, -5.35), .020, 'ink', 7); [hang(p, .62, z, y, 'ink', .010) for z in (-1.35, -3.3, -5.25)]
    for z, m_ in ((-1.6, 'bulb_p'), (-2.7, 'lamp'), (-3.9, 'lamp'), (-5.0, 'bulb_t')):
        c, t = V3(.62, y - .17, z), V3(1.35, F + .5, CZ + (z - CZ)*.3); dd = unit(t - c); q = Part(); lathe(q, [(-.15, 0), (-.15, .06), (-.10, .085), (.13, .095)], (0, 0, 0), 'Z', 'ink', 11, 50); lathe(q, [(.13, .095), (.13, .108), (.10, .108)], (0, 0, 0), 'Z', 'gold', 11, 40); disc(q, (0, 0, .10), .092, m_, 11, 0, rx(90)); aim(p, q, c, dd); rod(p, c + [0, .06, 0], c + [0, .18, 0], .012, 'steel', 5); lamp(c + dd*.16, dd, 1.5)
    for z, e in ((-.52, 1), (-6.08, -1)): amp(p, 2.00, z)
    c = at(2.0, .98, -6.08); paws(p, c + [.02, .0, .03], 2.2, .88, cat=True)
def round_(p, x, z, m, m2, h, r, front, kind):
    c = at(x, 0, z); lathe(p, [(0, r*.86), (h*.35, r), (h*.75, r*.97), (h - .004, r*.70), (h, 0)], c, 'Y', m, 14, 70); lathe(p, [(h*.42, r*1.02), (h*.62, r*1.01)], c, 'Y', m2, 14, 60); bead(p, c + [0, h, 0], .022, m2, 6, 3); seat(x, z, math.atan2(.9 - x, CZ - z) if kind == 'stage' else HP, h, 'cushion', front); block(x - r, z - r, x + r, z + r)
def harmonium(p, x, z, yaw):
    q = Part(); cush(q, (0, .10, 0), (.52, .20, .26), 'wood_h', .014, .02); bx(q, (0, .206, .045), (.44, .012, .13), 'sheet')
    for i in range(10):
        if i % 7 not in (2, 6): bx(q, (-.185 + i*.0415, .221, .015), (.020, .014, .070), 'ink')
    for i in range(4): bx(q, (0, .24 + .0, -.135 - i*.016), (.46 - .01*i, .17, .008), 'velvet' if i % 2 else 'gold')
    for i in range(4): bead(q, (-.15 + i*.1, .10, .135), .014, 'gold', 6, 3)
    p.merge(q, T4(at(x, 0, z), ry(yaw))); block(x - .19, z - .27, x + .19, z + .27)
def guitar(p, x, z):
    """On its stand beside the curtain."""
    q = Part()
    for k, (z_, r_) in enumerate(((.052, 1.), (-.052, 1.))):
        L_ = [(r_*a_*(.185 if b_ < .22 else .145)*1., b_) for a_, b_ in ((0, 0), (.70, .025), (1, .12), (.92, .22), (.80, .27), (.98, .36), (.80, .45), (.35, .485), (0, .49))]; O = L_ + [(-a_, b_) for a_, b_ in L_[-2:0:-1]]; V = [(a_, b_, z_) for a_, b_ in O]; n = len(O)
        q.raw(V + [(0, .22, z_)], [(0, 0, 1 if z_ > 0 else -1)]*(n + 1), [(i, (i + 1) % n, n) if z_ > 0 else ((i + 1) % n, i, n) for i in range(n)], 'arc_a' if z_ > 0 else 'wood_h')
    strip(q, [(a_, b_, -.052) for a_, b_ in O], [(a_, b_, .052) for a_, b_ in O], 'wood_h', 50, False, True); disc(q, (0, .30, .055), .055, 'ink', 12, 0, rx(90)); bx(q, (0, .13, .060), (.15, .025, .014), 'wood_d'); bx(q, (0, .63, .055), (.046, .52, .022), 'wood_d', faces='xXyYZz'); bx(q, (0, .94, .050), (.075, .13, .020), 'wood_h')
    for i in range(3): bx(q, (-.012 + .012*i, .52, .0685), (.003, .78, .002), 'steel', faces='Z')
    p.merge(q, T4(at(x, .10, z), ry(-90) @ rx(-13))); [rod(p, at(x - .13, 0, z + s_*.13), at(x + .06, .42, z), .010, 'ink', 5) for s_ in (1, -1)]; rod(p, at(x + .20, 0, z), at(x + .06, .42, z), .010, 'ink', 5); block(x - .20, z - .20, HW, z + .20)
def drum(p, c, r, h, mat, low=.8, tilt=0.):
    """Tabla: a skin with its dark eye, straps down the side, a ring of cloth below."""
    q = Part(); lathe(q, [(0, r*.55), (h*.35, r*1.06), (h*.8, r*1.04), (h*.94, r)], (0, 0, 0), 'Y', mat, 13, 60); lathe(q, [(h*.90, r*1.05), (h, r*1.03), (h*1.01, r*.88)], (0, 0, 0), 'Y', 'wood_h', 13, 50); disc(q, (0, h*1.005, 0), r*.90, 'skin_d', 13); disc(q, (r*.08, h*1.005 + .003, 0), r*.42, 'ink', 11)
    for i in range(9): a = 2*PI*i/9; rod(q, (r*1.09*cos(a), h*.90, r*1.09*sin(a)), (r*1.07*cos(a), h*.22, r*1.07*sin(a)), .006, 'sheet', 3)
    lathe(p, [(0, r*.95), (.03, r*1.08), (.06, r*.95), (.065, r*.7)], c, 'Y', 'rug_pk', 12, 60); p.merge(q, T4(V3(*c) + [0, .03, 0], rz(tilt)))
def tabla(p, x, z):
    drum(p, at(x + .02, 0, z + .14), .125, .20, 'brass', tilt=6); drum(p, at(x, 0, z - .135), .095, .23, 'wood_h', tilt=6); block(x - .16, z - .27, x + .17, z + .29)
def amp(p, x, z):
    cush(p, at(x, .32, z), (.50, .64, .52), 'grille', .02, .03); cush(p, at(x, .81, z), (.46, .34, .48), 'grille', .02, .03); block(x - .27, z - .27, HW, z + .27); R = rz(90)
    for y, r, X in ((.33, .19, .252), (.81, .12, .232)):
        q = Part(); lathe(q, [(.012, r*1.12), (.016, r*.98), (-.05, r*.35), (-.03, r*.18), (-.012, 0)], (0, 0, 0), 'Y', 'cone', 16, 40); lathe(q, [(0, r*1.13), (.014, r*1.13), (.018, r*.99)], (0, 0, 0), 'Y', 'gold', 16, 40); p.merge(q, T4(at(x - X, y, z), R))
def listeners(p, d):
    rugrect(d, -2.26, -5.86, -.64, -.74, [(.10, 'arc_a'), (.16, 'rug_pl'), (.05, 'rug_c'), (.16, 'rug_pk'), (.05, 'rug_c'), (0, 'rug_pl')]); fringe(d, -2.26, -.64, -.74, 1); fringe(d, -2.26, -.64, -5.93, 1); [diamonds(d, -2.2, -.70, z, 8, .05, ('arc_a', 'rug_c')) for z in (-1.13, -5.47)]
    zs = [-1.72 - 1.05*i for i in range(4)]; zc = sum(zs)/4; cush(p, at(-1.965, .055, zc), (.68, .11, 4.30), 'wood', .02, .05); cush(p, at(-1.965, .185, zc), (.64, .15, 4.22), 'sheet', .05, .08); block(-HW, zc - 2.16, -1.62, zc + 2.16)
    for i, z in enumerate(zs): seat(-1.89, z, HP, .26, 'sofa', (-1.40, z))
    def bolster(z, L_, m): lathe(p, [(-L_/2, 0), (-L_/2, .07), (-L_/2 + .03, .115), (L_/2 - .03, .115), (L_/2, .07), (L_/2, 0)], at(-2.15, .375, z), 'Z', m, 12, 50); [lathe(p, [(z_ - .015, .119), (z_ + .015, .119)], at(-2.15, .375, z), 'Z', 'gold', 12, 60) for z_ in (-L_/2 + .10, L_/2 - .10)]
    for i, z in enumerate(zs): bolster(z, .86, ('saffron', 'rug_pk', 'teal', 'velvet')[i])
    for i, z in enumerate((zc + 1.05, zc - 1.05)): cush(p, at(-2.02, .36, z), (.12, .26, .30), ('tile_t', 'arc_a')[i], .05, .08, rz(16) @ rx(8))
    for i in range(5): z = zc + 2.10 - 1.05*i; round_(p, -1.10, z, ('rug_pk', 'teal', 'saffron', 'velvet', 'plum')[i], 'arc_a' if i != 2 else 'rug_c', .20, .20, (-.64, z), 'floor')
    for z in (-.34, -6.22): tray(p, -1.98, z)
def tray(p, x, z):
    """A stool with something to drink, and a brass lamp."""
    c = at(x, 0, z); lathe(p, [(0, .17), (.03, .17), (.06, .05), (.30, .05), (.34, .20)], c, 'Y', 'wood_h', 12, 45); lathe(p, [(.34, .22), (.37, .23), (.38, .215), (.365, .20), (.365, 0)], c, 'Y', 'brass', 14, 50); table(x, z, F + .37, .18); block(x - .23, z - .23, x + .23, z + .23)
    for i in range(3): a = i*2.1 + z; glass(p, c + [.10*cos(a), .365, .10*sin(a)], .09, .035)
def dance(p, d):
    x0, x1, z0, z1 = -1.50, 1.50, 6.50, 1.40; quad(d, (x0 - .10, F + .005, z1 - .10), (0, 0, z0 - z1 + .2), (x1 - x0 + .2, 0, 0), 'gold', 6, 4); quad(d, (x0 - .05, F + .007, z1 - .05), (0, 0, z0 - z1 + .1), (x1 - x0 + .1, 0, 0), 'grout', 6, 4); w, h = (x1 - x0)/5, (z0 - z1)/8; cols = ('tile_p', 'tile_y', 'tile_t', 'tile_v')
    for i in range(5):
        for j in range(8): k = (abs(i - 2) + min(j, 7 - j)) % 4; quad(d, (x0 + w*i + .02, F + .0095, z1 + h*j + .02), (0, 0, h - .04), (w - .04, 0, 0), cols[k])
    for s in (1, -1):                                                        # benches along the windows
        zs = [2.05 + 1.27*i for i in range(4)]; zc = sum(zs)/4; cush(p, at(s*2.0, .10, zc), (.54, .20, 5.02), 'plum', .02, .05); cush(p, at(s*2.0, .205, zc), (.58, .02, 5.06), 'gold', .006, .05); block(s*1.68, zc - 2.54, s*HW, zc + 2.54)
        for i, z in enumerate(zs): cush(p, at(s*1.99, .26, z), (.54, .10, 1.23), ('velvet', 'rug_pk')[i % 2], .04, .08); seat(s*1.95, z, -s*HP, .31, 'bench', (s*1.42, z)); cush(p, at(s*2.20, .46, z + .30), (.13, .28, .34), ('arc_a', 'teal', 'lilac', 'saffron')[(i + (s < 0)) % 4], .05, .08, rz(-s*12))
    # the mirror ball
    c, r = V3(0, F + 2.52, 3.95), .27; nu, nv = 16, 9; rn = np.random.default_rng(5); pt = lambda i, j: c + r*V3(cos(-HP*.94 + PI*.94*j/nv)*cos(2*PI*i/nu), sin(-HP*.94 + PI*.94*j/nv), cos(-HP*.94 + PI*.94*j/nv)*sin(2*PI*i/nu))
    for i in range(nu):
        for j in range(nv):
            V = [pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)]; nn = unit(sum(V)/4 - c); p.raw(V, [nn]*4, [(0, 1, 2), (0, 2, 3)], ('mir_a', 'mir_b', 'mir_c')[rn.integers(3)])
    lathe(p, [(r*.97, .07), (r*1.16, .06), (r*1.2, 0)], c, 'Y', 'gold', 10, 50); hang(p, 0, 3.95, c[1] + r*1.15, 'ink', .010)
    # strings of light from side to side
    y = vault(2.02) - .07; Z = [8.1, 5.9, 4.9, 2.2]
    for i, (a, b) in enumerate(zip(Z[:-1], Z[1:])): s = 1 if i % 2 else -1; bulbs(p, (s*2.02, y, a), (-s*2.02, y, b), .30, 14, .036, 4, .55, ('bulb', 'bulb_p', 'bulb', 'bulb_t'))
def gramophone(p):
    c = at(2.0, 0, 9.75); cush(p, c + [0, .25, 0], (.52, .50, .74), 'wood_h', .02, .04); block(1.60, 8.42, HW, 10.16)
    for s in (1, -1): bx(p, c + [-.264, .26, s*.17], (.012, .36, .30), 'velvet', faces='xyYzZ'); bead(p, c + [-.28, .26, s*.05], .018, 'gold', 6, 3)
    cush(p, c + [0, .565, 0], (.44, .13, .46), 'wood', .02, .03); disc(p, c + [-.03, .640, 0], .185, 'ink', 20); disc(p, c + [-.03, .643, 0], .065, 'rug_pk', 12); bead(p, c + [-.03, .645, 0], .010, 'steel', 5, 3)
    a, dd = c + [.16, .70, -.16], unit(V3(-.62, .50, .30)); tube(p, curve([c + [.17, .62, -.17], c + [.21, .82, -.20], c + [.17, .98, -.16], c + [.09, 1.03, -.12]], 8), [.018, .020, .024, .028, .032, .036, .040, .044, .048][:9], 'gold', 8, caps=False); q = Part()
    prof = [(0, .046), (.10, .070), (.20, .115), (.28, .19), (.33, .29), (.335, .32)]; lathe(q, prof, (0, 0, 0), 'Z', 'gold', 12, 60); lathe(q, [(z_ + .004, r_*.97) for z_, r_ in prof[::-1]], (0, 0, 0), 'Z', 'arc_b', 12, 60); aim(p, q, c + [.10, 1.03, -.125], dd)
    rod(p, c + [.02, .66, .17], c + [.12, .72, -.10], .008, 'steel', 5)
    for k, z in enumerate((8.95,)):                                          # a crate of records
        e = at(2.0, 0, z); [bx(p, e + [0, .13 + .0, s*.30], (.44, .26, .025), 'cane') for s in (1, -1)]; [bx(p, e + [s*.21, .13, 0], (.025, .24, .60), 'cane') for s in (1, -1)]
        for i in range(12): bx(p, e + [.0, .20 + .012*(i*5 % 4), -.255 + i*.046], (.36, .34, .022), ('velvet', 'teal', 'arc_a', 'lilac', 'rug_c', 'rug_pk', 'plum')[i % 7], rx(-8), faces='xXYzZ')
def cart(p):
    """Lemonade: a cart on two wheels under a striped cloth."""
    c = at(-1.98, 0, 9.45); cush(p, c + [0, .37, 0], (.56, .42, 1.20), 'teal', .02, .04); cush(p, c + [0, .60, 0], (.66, .05, 1.30), 'top', .02, .05); block(-HW, 8.78, -1.62, 10.12); x = .295
    for s in (1, -1):
        q = Part(); lathe(q, [(-.02, 0), (-.02, .20), (.02, .20), (.022, .16), (.022, 0)], (0, 0, 0), 'X', 'arc_a', 14, 40); lathe(q, [(.024, .13), (.026, .11), (.024, .05), (.035, .04), (.035, 0)], (0, 0, 0), 'X', 'velvet', 14, 40); p.merge(q, T4(c + [x + .01, .20, s*.33])); lathe(p, [(0, .03), (.18, .03)], c + [-.2, 0, s*.45], 'Y', 'wood_d', 6, 40)
        rod(p, c + [.20, .62, s*.60], c + [.20, 1.62, s*.60], .016, 'gold', 6); rod(p, c + [-.24, .62, s*.60], c + [-.24, 1.80, s*.60], .016, 'gold', 6)
    for j in range(4): petal(p, c + [x - .010, .40, -.45 + .30*j], .012, .085, .022, 7, 'arc_a', .001, 0, rz(-90))
    n = 8; w = 1.40/n
    for i in range(n):                                                      # the cloth and its scallops
        z0 = -.70 + w*i; m = ('sheet', 'rug_pk')[i % 2]; A = [(-.28, 1.83), (.02, 1.74), (.30, 1.60)]
        for (xa, ya), (xb, yb) in zip(A[:-1], A[1:]):
            for up in (1, -1): V = [c + [xa, ya, z0], c + [xa, ya, z0 + w], c + [xb, yb, z0 + w], c + [xb, yb, z0]]; nn = unit(np.cross(V[1] - V[0], V[2] - V[0])); nn = nn*np.sign(nn[1])*up; p.raw([v + nn*.003 for v in V], [nn]*4, [(0, 1, 2), (0, 2, 3)] if np.cross(V[1] - V[0], V[2] - V[0]) @ nn > 0 else [(0, 2, 1), (0, 3, 2)], m)
        for s in (1, -1): P = [c + [.30 + .003*s, 1.60, z0], c + [.30 + .003*s, 1.60, z0 + w]] + [c + [.30 + .003*s, 1.53 - .06*sin(t), z0 + w/2 + w/2*cos(t)] for t in np.linspace(0, PI, 6)]; q = Part(); q.poly(P, [list(range(len(P)))], m, 10, flip=s < 0); p.merge(q)
    t = .625; pot(p, c + [-.08, t, .38], .17, 'terracotta', 'brass'); bowl(p, c + [.10, t, .02], .13, .08, 'cane', 'lemon', 10, .02); [bead(p, c + [.10 + x_, t + .10, z_ + .02], .042, 'lemon', 7, 4) for x_, z_ in ((.05, .03), (-.05, .04), (0, -.05), (.0, .01))]
    for i in range(6): e = c + [-.16 + .11*(i % 2), t, -.18 - .12*(i//2)]; m = ('glass_g', 'lilac', 'arc_a')[i % 3]; lathe(p, [(0, .036), (.12, .036), (.17, .014), (.21, .016), (.212, 0)], e, 'Y', m, 7, 50)
    for i in range(3): glass(p, c + [.17, t, -.20 - .12*i], .10, .038)
def greenroom(p, d):
    # the mirror with bulbs, in front of the pillar between two windows
    zc = -8.25; c = at(2.02, 0, zc); cush(p, c + [0, .47, 0], (.50, .06, 1.66), 'top', .02, .06); cush(p, c + [.02, .37, 0], (.44, .15, 1.58), 'rug_pk', .015, .03); block(1.74, zc - .85, HW, zc + .85); table(2.0, zc, F + .50, .22)
    for s in (1, -1): cush(p, c + [.02, .15, s*.62], (.42, .30, .32), 'rug_pk', .015, .03); [bx(p, c + [-.194, y_, s*.62], (.010, .11, .26), 'lilac', faces='xyYzZ') for y_ in (.09, .22)]; [bead(p, c + [-.205, y_, s*.62], .016, 'gold', 6, 3) for y_ in (.09, .22)]
    q = Part(); lp = [(x_, y_ + .60) for x_, y_ in rrect(1.12, 1.02, .22, 4)]; sm = [(x_*.84, (y_ - .60)*.83 + .60) for x_, y_ in lp]; Z = lambda P_, z_: [(x_, y_, z_) for x_, y_ in P_]; strip(q, Z(sm, .03), Z(lp, .03), 'gold', 30, True, True); strip(q, Z(lp, .03), Z(lp, -.03), 'gold', 30, True, True); q.poly(Z(sm, .026), [list(range(len(sm)))], 'mirror', 10); q.poly(Z(lp, -.03), [list(range(len(lp)))[::-1]], 'wood_h', 10)
    for x_, y_ in [(sx*.515, y_) for sx in (1, -1) for y_ in (.32, .60, .88)] + [(x_, 1.065) for x_ in (-.27, 0, .27)]: bead(q, (x_, y_, .055), .036, 'bulb', 6, 4)
    p.merge(q, T4(c + [.10, .50, 0], ry(-90))); [lamp(c + [-.10, .5 + y_, z_], (-1, 0, 0), .5) for y_, z_ in ((.6, .4), (.6, -.4), (1.0, 0))]
    for i, (z, m) in enumerate(((.62, 'velvet'), (.50, 'teal'), (-.55, 'arc_a'), (-.68, 'lilac'))): spicejar(p, c + [-.08 + .07*(i % 2), .50, z], .035, .08 + .03*(i % 2), m, 'gold', 7)
    lathe(p, [(0, .06), (.07, .075), (.14, .05), (.16, .065)], c + [.02, .50, -.36], 'Y', 'brass', 9, 50); [bead(p, c + [.02 + .05*cos(i*1.3)*(i > 0), .70 + .03*(i == 0), -.36 + .05*sin(i*1.3)*(i > 0)], .042, ('pink', 'saffron', 'yellow')[i % 3], 6, 4) for i in range(5)]
    for i, z in enumerate((zc + .42, zc - .42)): e = at(1.36, 0, z); lathe(p, [(0, .16), (.025, .16), (.05, .045), (.18, .035), (.19, .09)], e, 'Y', 'gold', 10, 45); lathe(p, [(.18, 0), (.18, .15), (.21, .19), (.26, .185), (.29, .13), (.29, 0)], e, 'Y', ('plum', 'velvet')[i], 14, 60); seat(1.36, z, HP, .29, 'stool', (.86, z)); block(1.17, z - .19, 1.55, z + .19)
    # costumes on a rail
    x, z0, z1, y = -1.96, -7.05, -9.35, 1.40; block(-HW, z1 - .10, -1.60, z0 + .10); rod(p, at(x, y, z0), at(x, y, z1), .018, 'gold', 8)
    for z in (z0 - .02, z1 + .02): rod(p, at(x, .05, z), at(x, y, z), .018, 'gold', 7); cush(p, at(x, .04, z), (.52, .06, .07), 'gold', .02); bead(p, at(x, y, z), .034, 'gold', 7, 5)
    G_ = [('velvet', 'gold', 1.0), ('sheet', 'teal', .92), ('arc_a', 'velvet', .8), ('teal', 'arc_a', 1.0), ('rug_pk', 'sheet', .72), ('plum', 'gold', 1.0), ('arc_b', 'sheet', .88), ('lilac', 'velvet', .8)]
    for i, (m, m2, k) in enumerate(G_): kurta(p, at(x, y, z0 - .22 - i*.265), m, m2, k, (-1)**i*5)
    # a trunk of hats
    c = at(-1.95, 0, -10.30); cush(p, c + [0, .20, 0], (.56, .40, .92), 'teal', .03, .05); [cush(p, c + [0, .205, s*.28], (.58, .42, .06), 'gold', .012) for s in (1, -1)]; block(-HW, -10.79, -1.65, -9.81)
    e = c + [.02, .405, .20]; lathe(p, [(0, .21), (.012, .215), (.02, .13), (.13, .115), (.15, .06), (.15, 0)], e, 'Y', 'cane', 14, 50); lathe(p, [(.024, .136), (.055, .131)], e, 'Y', 'velvet', 14, 60)
    e = c + [-.02, .405, -.22]; lathe(p, [(0, .18), (.012, .185), (.018, .115), (.20, .125), (.205, 0)], e, 'Y', 'ink', 14, 50); lathe(p, [(.02, .118), (.06, .119)], e, 'Y', 'rug_pk', 14, 60)
    L.plant(p, 2.0, -10.75, .95, 'plum', 2); L.plant(p, 2.0, 11.30, .85, 'arc_a', 5); L.plant(p, -2.0, 11.30, .85, 'arc_a', 1)
def kurta(p, c, m, m2, k, yaw):
    """A long shirt on its hanger, flat, a hand thick."""
    l = .98*k; q = Part(); half = [(.05, -.05), (.17, -.09), (.27, -.42), (.20, -.45), (.145, -.25), (.15, -.5), (.20, -l)]; loop = half + [(-x_, y_) for x_, y_ in half[::-1]]; n = len(loop)
    q.poly([(x_, y_, .028) for x_, y_ in loop] + [(x_, y_, -.028) for x_, y_ in loop], [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)], m, 40)
    for e in (1, -1):                                                       # front and back: the body, two sleeves
        for A in ([(.05, -.05), (.145, -.078), (.145, -.25), (.15, -.5), (.20, -l), (-.20, -l), (-.15, -.5), (-.145, -.25), (-.145, -.078), (-.05, -.05)], [(.145, -.078), (.17, -.09), (.27, -.42), (.20, -.45), (.145, -.25)], [(-.145, -.078), (-.17, -.09), (-.27, -.42), (-.20, -.45), (-.145, -.25)]):
            V = [(x_, y_, .028*e) for x_, y_ in A]
            for a, b, c_ in ([(0, 1, 2), (0, 2, 7), (0, 7, 8), (0, 8, 9), (2, 3, 6), (2, 6, 7), (3, 4, 5), (3, 5, 6)] if len(A) == 10 else [(0, 1, 2), (0, 2, 3), (0, 3, 4)]): t = [V[a], V[b], V[c_]]; z_ = np.cross(V3(*t[1]) - t[0], V3(*t[2]) - t[0])[2]; q.raw(t, [(0, 0, e)]*3, [(0, 1, 2) if z_*e > 0 else (0, 2, 1)], m)
    for s in (1, -1): R_ = np.diag([s, 1, s]); t = Part(); quad(t, (-.012, -.42, .031), (.024, 0, 0), (0, .36, 0), m2); quad(t, (-.198, -l + .012, .031), (.396, 0, 0), (0, .045, 0), m2); q.merge(t, T4((0, 0, 0), R_))
    tube(q, [(0, -.06, 0), (0, -.01, 0), (.02, .02, 0), (0, .035, 0)], .006, 'steel', 4, caps=False); p.merge(q, T4(c - V3(0, .02, 0), ry(yaw)))
def puppet(q, x, y, m, m2, man, a=0.):
    """A string puppet of painted wood and cloth, no legs, a wide skirt."""
    t = Part(); lathe(t, [(-.40, .150), (-.36, .140), (-.14, .050), (-.02, .058), (.0, .03)], (0, 0, 0), 'Y', m, 11, 60); lathe(t, [(-.405, .156), (-.35, .143)], (0, 0, 0), 'Y', m2, 11, 60); lathe(t, [(-.155, .060), (-.125, .058)], (0, 0, 0), 'Y', m2, 11, 60); ell(t, (0, .055, 0), (.055, .068, .055), 'skin_d', nu=9, nv=6)
    for s in (1, -1): bead(t, (s*.021, .060, -.052), .011, 'ink', 5, 3); tube(t, [(s*.05, -.03, 0), (s*.13, -.02, -.03), (s*.17, .06, -.04)], .018, m, 5); bead(t, (s*.175, .075, -.04), .022, 'skin_d', 5, 3); rod(t, (s*.175, .09, -.04), (s*.12, .40, 0), .003, 'ink', 3)
    bx(t, (0, .030, -.056), (.030, .008, .006), 'velvet')
    if man: lathe(t, [(.07, .062), (.09, .080), (.12, .070), (.14, .02), (.145, 0)], (0, 0, 0), 'Y', m2, 10, 60); bx(t, (0, .042, -.056), (.055, .010, .008), 'ink')
    else: ell(t, (0, .068, .014), (.068, .076, .062), m2, nu=10, nv=6, v0=-.4); bead(t, (0, .10, -.058), .010, 'gold', 5, 3)
    rod(t, (0, .13, 0), (0, .40, 0), .003, 'ink', 3); bx(t, (0, .405, 0), (.30, .022, .026), 'wood_h'); rod(t, (0, .41, 0), (0, .55, 0), .004, 'ink', 3); q.merge(t, T4((x, y, -.20), rz(a)))
def ends(p, d):
    doorway(p, 1); doorway(p, -1)
    m = Mural(d, 1); m.fill('arc_a', 1); c = (0, F + 1.15)                     # sound that spreads from the door
    for i, (r0, r1, k) in enumerate(((1.06, 1.30, 'arc_c'), (1.42, 1.66, 'arc_b'), (1.78, 2.02, 'arc_c'), (2.14, 2.42, 'arc_d'))):
        A = np.linspace(-.35, PI + .35, 34)
        for a, b in zip(A[:-1], A[1:]): m.shape([(c[0] + r*cos(t), c[1] + r*sin(t)) for r, t in ((r0, a), (r0, b), (r1, b), (r1, a))], k, 2)
    for x, y, s, k in ((1.05, 1.30, .8, 'velvet'), (-1.13, 1.50, .8, 'plum'), (1.80, .98, .9, 'plum'), (-1.92, 1.05, .8, 'velvet'), (1.93, 1.80, .7, 'velvet'), (-1.70, 1.88, .8, 'plum')): note(m, x, F + y, s, k, 4)
    m = Mural(d, -1); m.fill('night_a', 1); m.ball(1.28, F + 2.06, .33, 'moon', 2, 26); r = np.random.default_rng(8)       # night over the hills
    for x, y in ((-1.9, 1.75), (-1.55, 2.25), (-1.05, 1.95), (-.85, 2.72), (-.3, 2.98), (.35, 3.02), (.9, 2.75), (1.75, 1.7), (1.9, 2.25), (-1.25, 1.45), (.95, 1.5), (-1.98, 1.28), (1.45, 2.55), (-1.35, 2.62)): s = r.uniform(.030, .058); m.shape([(x, F + y - s*1.5), (x + s*.38, F + y - s*.0), (x, F + y + s*1.5), (x - s*.38, F + y)], 'moon', 2); m.shape([(x - s*1.2, F + y), (x, F + y - s*.34), (x + s*1.2, F + y), (x, F + y + s*.34)], 'moon', 3)
    m.hills(lambda x: F + 1.08 + .16*sin(x*2.1 + .4), 'hill_a', 4); m.hills(lambda x: F + .86 + .10*sin(x*3.1 + 2), 'hill_b', 5)
    q = Part(); [puppet(q, x, F + 1.36 + dy, a, b, man, t) for x, dy, a, b, man, t in ((1.12, 0, 'velvet', 'arc_a', 0, 5), (1.66, .05, 'teal', 'rug_pk', 1, -6), (-1.12, .04, 'arc_a', 'velvet', 1, -5), (-1.66, 0, 'rug_pk', 'teal', 0, 6))]
    for s in (1, -1): bx(q, (s*1.39, F + 1.925, -.20), (.98, .035, .035), 'gold'); [bx(q, (s*1.39 + e*.44, F + 1.925, -.10), (.03, .03, .20), 'gold') for e in (1, -1)]; block(s*.90, -11.9, s*1.92, -11.52)
    p.merge(q, endmat(-1))
def note(m, x, y, s, k, l):
    m.ball(x, y, .075*s, k, l, 10); m.shape([(x + .050*s, y), (x + .075*s, y), (x + .075*s, y + .30*s), (x + .050*s, y + .30*s)], k, l); m.shape([(x + .050*s, y + .30*s), (x + .050*s, y + .23*s), (x + .16*s, y + .16*s), (x + .16*s, y + .22*s)], k, l)
def main():
    start('stage', **LOOK); p, f, d, g = Part(), Part(), Part(), Part(); room(p, g); ends(p, d); L.route(p)
    runner(d, 11.55, 6.75); runner(d, 1.15, -11.55); n = 0
    for fn, a in ((stage, (f, d)), (listeners, (f, d)), (dance, (f, d)), (gramophone, (f,)), (cart, (f,)), (greenroom, (f, d))): fn(*a); m = sum(len(t) for t in f.T); print(f'  {fn.__name__}: {m - n} triangles'); n = m
    signboard(f, 'OPEN MIC', -.45, 1.55)
    for z in (-6.9, -8.9): pendant(f, 0, 3.86, z, .20, 'velvet', 1.3)
    pendant(f, 0, 3.86, 9.3, .22, 'plum', 1.4)
    finish(p, f, d, g, spots=dict(stage=[1.18, CZ, -HP], dance=[0, 3.95, 0], arrive=[0, 9.4, PI], pantry=[-1.30, 8.4, -HP*.5], counter=[-1.30, 9.45, -HP], tt=[.86, -9.7, HP], rear=[0, -11.25, 0], driver=[0, 11.25, PI]), home=[8, 9, 12, 13, 14, 15, 0, 4])
main()
