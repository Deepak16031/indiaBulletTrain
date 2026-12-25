"""LINE 508 - generates public/models/car_library.glb: the reading room, coach 2 of the party train. Green, walnut and brass; the calm coach.

Run:  blender -b -P assets/src/car_library.py [-- --draft] [--out /path/x.glb]

From the front (z in metres), +X | -X:
  11.9 -  11.6   end wall, books to the ceiling on both sides of the door
  11.0 -  8.4    two wing chairs under a lamp | the lending desk with stamp and lamp, a trolley of books
   8.25          bookcase (+X)
   7.9 -  1.8    a day bed for two, a globe, wing chairs that face each other | bookcase at 4.95; the long table with green lamps, a window bench and stools
   1.65          bookcase with the sleeping cat (+X) | -1.65 bookcase
   0.1 - -3.4    the chess table on its rug, a pouf for whoever knows better | -2 - -8: two sofas round a brass tray
  -4.95          bookcase (+X) | -8.25 bookcase
  -5.3 - -8.6    the baithak: a low platform with bolsters and a writing desk
The books, the cat and everything else are our own drawing; the labels on the shelves name kinds of books, no real titles.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
from carkit import *
start('library', wood=[0x8f5a34, .18], wood_d=[0x5a3622, .12], rib=[0x9a6238, .18], wall=[0xf3e4c4, .05], vault=[0xf7eedb, .03], plank_a=[0xb57c4c, .14], plank_b=[0xad7446, .14], plank_c=[0xbd8555, .14], back=[0x3d2519, .05], sofa=[0x3f7a5c, .05], sofa_d=[0x2f6149, .05], leather=[0xb4552d, .15], leather_d=[0x93431f, .15],
      b0=[0xa33a2b, .1], b1=[0xd79a35, .1], b2=[0x2f6e62, .1], b3=[0x34507e, .1], b4=[0xeadfc4, .05], b5=[0xc0673a, .1], b6=[0x6f3b56, .1], shade=[0xffd9a0, 0, 1.5], shade_g=[0x1f8a5a, .3, .55], felt=[0x2f7355, 0], sea=[0x3f8fa8, .25], land=[0xe0b45a, .1], ginger=[0xe08a3c, .05], ginger_d=[0xb9621f, .05], ivory=[0xf4e6c8, .3], ebony=[0x33241f, .3], rug_g=[0x2c5a47, 0], rug_t=[0xa8472c, 0], rug_s=[0xf3e2bd, 0], rug_m=[0xdc9a33, 0])
p, f, d, g = Part(), Part(), Part(), Part(); rng = np.random.default_rng(11); BK = ['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6']

# ------------------------------------------------------------------ books and shelves (local: looking to +z, x along the shelf)
def books(q, x0, x1, y, h, z, dep=.17, big=1.):
    """A row of books on a board at height y; h the clear height, z the plane of their backs. Only the part of a side that stands above the neighbour is drawn."""
    x = x0; last = ''; L_ = []
    while x < x1 - .04:
        r = rng.random()
        if r < .06 and x1 - x > .26:                                         # a small pile, lying
            yy = y; n = int(rng.integers(2, 4))
            for k in range(n): t = float(rng.uniform(.04, .055)); m = BK[int(rng.integers(0, 7))]; bx(q, (x + .115, yy + t/2, z - dep/2 - .01*k), (.205 - .015*k, t, dep*.9), m, faces='xXYZ' if k == n - 1 else 'xXZ'); yy += t
            L_.append((x, 0, 0, '')); x += .24; L_.append((x, 0, 0, '')); continue
        if r < .10 and x1 - x > .12: L_.append((x, 0, 0, '')); x += float(rng.uniform(.05, .10)); continue
        w = min(float(rng.uniform(.058, .112)*big), x1 - x); m = BK[int(rng.integers(0, 7))]; m = m if m != last else BK[(BK.index(m) + 3) % 7]; last = m; L_.append((x, w, h*float(rng.uniform(.62, .92)), m)); x += w
    for i, (x, w, hh, m) in enumerate(L_):
        if not m: continue
        a, b = (L_[i - 1][2] if i and L_[i - 1][3] else 0), (L_[i + 1][2] if i + 1 < len(L_) and L_[i + 1][3] else 0); xa, xb = x + .001, x + w - .001; quad(q, (xa, y, z), (xb - xa, 0, 0), (0, hh, 0), m); quad(q, (xa, y + hh, z), (xb - xa, 0, 0), (0, 0, -dep), m)
        if hh > a + .004: quad(q, (xa, y + a, z - dep), (0, 0, dep), (0, hh - a, 0), m)
        if hh > b + .004: quad(q, (xb, y + b, z), (0, 0, -dep), (0, hh - b, 0), m)
        if rng.random() < .4: quad(q, (xa, y + hh*.76 - .010, z + .0018), (xb - xa, 0, 0), (0, .020, 0), 'b1' if m != 'b1' else 'b0')
def shelf(w, h, rows, dep=.30, double=False, big=1.):
    """A bookcase; double: books on both sides."""
    q = Part(); t = .04; ih = (h - .10 - t)/rows
    for s in (1, -1): pbox(q, (s*(w/2 - t), 0, -dep/2), (s*w/2, h, dep/2), 'wood', ('xXzZ' if double else 'xXZ'), .45)
    cush(q, (0, h + .015, 0), (w + .05, .045, dep + .05), 'wood', .012); pbox(q, (-w/2 + t, 0, -dep/2 + .01), (w/2 - t, .08, dep/2 - .01), 'wood_d', 'zZ')
    for s in ((1, -1) if double else (1,)):
        a = Part(); zb = .012 if double else -dep/2 + .012; quad(a, (-w/2 + t, .08, zb), (w - 2*t, 0, 0), (0, h - .08, 0), 'back', 3, rows)
        for i in range(rows): y = .10 + ih*i; bx(a, (0, y - .012, (zb + dep/2 - .012)/2), (w - 2*t, .024, dep/2 - .012 - zb), 'wood', faces='yYZ'); books(a, -w/2 + t + .01, w/2 - t - .01, y, ih - .024, dep/2 - .035, min(.18, dep/2 - .035 - zb - .006), big)
        q.merge(a, T4((0, 0, 0), ry(0 if s > 0 else 180)))
    return q
def crosscase(sx, z, label):
    """A bookcase that stands across the room, from the wall to the walk; its end carries a small sign."""
    w = 1.32; put(f, shelf(w, 1.26, 3, .40, True), sx*(HW - .02 - w/2), z); x = sx*(HW - .02 - w); block(x - sx*.03, z - .23, sx*HW, z + .23)
    box(f, at(x - sx*.007, 1.02, z), (.016, .13, .34), 'brass', .004); text(f, label, at(x - sx*.0175, 1.02, z), Q.facing((-sx, 0, 0)), .062, 'ink')
def endcases(e):
    for s in (1, -1):
        w = 1.38; q = shelf(w, 2.18, 5, .27, False, 1.3); put(f, q, s*1.52, e*(Z1 - .14), 0 if e < 0 else 180); block(s*.82, e*11.60, s*2.22, e*Z1)

# ------------------------------------------------------------------ furniture
def wingchair(x, z, yaw, m='leather', m2='leather_d', pillow='b1', front=None):
    q = Part(); cush(q, (0, .185, .03), (.66, .16, .54), m, .06, .09); cush(q, (0, .52, -.27), (.76, .66, .15), m, .07, .12, rx(-8))
    for s in (1, -1): cush(q, (s*.40, .25, -.01), (.13, .34, .60), m2, .055, .07); cush(q, (s*.375, .62, -.17), (.09, .40, .22), m2, .04, .05, rx(-8), n=1, k=1); [bx(q, (s*.34, .04, zz), (.05, .08, .05), 'wood_d', faces='xXzZ') for zz in (.22, -.22)]
    if pillow: cush(q, (.08, .37, -.15), (.26, .24, .10), pillow, .05, .08, rx(-14) @ rz(10))
    put(f, q, x, z, yaw); rblock(x, z, .93, .74, yaw); fx, fz = front or turned(x, z, yaw, 0, .62); seat(*turned(x, z, yaw, 0, .04), math.radians(yaw), .265, 'sofa', (fx, fz))
def floorlamp(x, z, h=1.30, pw=2.2):
    c = at(x, 0, z); lathe(f, [(0, .14), (.02, .14), (.04, .03), (.05, .014)], c, 'Y', 'brass', 14, 45); cyl(f, c + [0, h/2, 0], .012, h, 'Y', 'brass', 6); lathe(f, [(h - .12, .19), (h + .14, .11)], c, 'Y', 'shade', 16, 60); lathe(f, [(h + .14, .10), (h - .12, .18)], c, 'Y', 'lamp', 16, 60); lamp(c + [0, h - .14, 0], (0, -1, 0), pw); lamp(c + [0, h + .20, 0], (0, 1, 0), pw*.4); block(x - .17, z - .17, x + .17, z + .17)
def sidetable(x, z, h=.36, r=.20, mat='wood'):
    c = at(x, 0, z); lathe(f, [(0, .13), (.025, .13), (.05, .035), (h - .04, .03), (h - .03, .10)], c, 'Y', 'wood_d', 10, 45); cyl(f, c + [0, h - .015, 0], r, .03, 'Y', mat, 18, .01); table(x, z, F + h, r); block(x - r, z - r, x + r, z + r); return c + [0, h, 0]
def pile(c, n, yaw=0.):
    y = 0
    for i in range(n): t = .035 + .008*(i % 2); bx(f, np.asarray(c, float) + [0, y + t/2, 0], (.20 - .012*i, t, .15 - .008*i), BK[(i*3 + int(abs(yaw))) % 7], ry(yaw + 17*(-1)**i), faces='xXYzZ'); y += t
    return y
def cat(p, c, yaw=0., s=1.):
    """Asleep, rolled up: body, haunch, head on the paws, the tail round it all."""
    q = Part(); ell(q, (0, .085, 0), (.185, .088, .135), 'ginger', nu=14, nv=8); ell(q, (-.085, .085, .02), (.105, .092, .115), 'ginger', nu=10, nv=6)
    h = np.array([.135, .085, .085]); ell(q, h, (.078, .066, .068), 'ginger', nu=12, nv=8); ell(q, h + [.012, -.018, .052], (.034, .024, .024), 'ivory', nu=8, nv=5); ell(q, h + [.014, -.006, .076], (.008, .006, .005), 'bk_red', nu=6, nv=4)
    for e in (1, -1):
        b = h + [e*.044, .040, -.004]; q.poly([b + [-.026, 0, .010], b + [.026, 0, .010], b + [0, 0, -.022], b + [e*.010, .056, 0]], [[0, 1, 3], [1, 2, 3], [2, 0, 3]], 'ginger_d', 20)
        tube(q, [h + [e*.018 + .012, .010, .064], h + [e*.030 + .012, .004, .061], h + [e*.042 + .010, .010, .055]], .0035, 'ebony', 4)                 # closed eyes
    tube(q, curve([(-.17, .05, -.04), (-.20, .035, .08), (-.09, .030, .165), (.06, .030, .165), (.11, .03, .15)], 10), [.034, .036, .035, .034, .033, .032, .031, .029, .026, .022, .014], 'ginger_d', 7)
    for x, r, h_ in ((-.14, .098, .080), (-.075, .125, .096), (-.01, .137, .092), (.055, .131, .086)): tube(q, [(x, .085 + h_*sin(a), r*cos(a)) for a in np.linspace(.35, 2.8, 7)], [.004, .010, .013, .014, .013, .010, .004], 'ginger_d', 4, caps=False)
    p.merge(q, T4(c, T4((0, 0, 0), ry(yaw))[:3, :3]*s))
def globe(x, z):
    c = at(x, .52, z); R = rz(20); lathe(f, [(-.52, .15), (-.49, .15), (-.46, .04), (-.27, .025), (-.24, .025)], c, 'Y', 'wood_d', 12, 45); ell(f, c, (.20, .20, .20), 'sea', nu=18, nv=12); r = np.random.default_rng(6)
    for lat, lon, s, k in ((25, 40, .085, 8), (5, 25, .07, 7), (48, 75, .10, 9), (30, 110, .06, 7), (-25, 135, .05, 7), (45, 250, .085, 8), (15, 268, .045, 6), (-15, 300, .07, 8), (55, 10, .05, 6), (-25, 30, .04, 6)):       # fancy continents: rounded patches of our own
        a, b = math.radians(lat), math.radians(lon); n = np.array([cos(a)*cos(b), sin(a), cos(a)*sin(b)]); u = unit(np.cross((0, 1, 0), n)); v = np.cross(n, u); rim = [n*.2035 + (u*cos(t)*float(r.uniform(.7, 1.15)) + v*sin(t)*float(r.uniform(.7, 1.2)))*s for t in np.linspace(0, 2*PI, k, endpoint=False)]
        V = [n*.2045] + [unit(q)*.2035 for q in rim]; T = [(0, 1 + (j + 1) % k, 1 + j) for j in range(k)]; T = [t if np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]]) @ n > 0 else t[::-1] for t in T]; f.raw([c + R @ q for q in V], [R @ unit(q) for q in V], T, 'land')
    tube(f, [c + R @ np.array([.225*cos(a), .225*sin(a), 0]) for a in np.linspace(-HP - .1, HP + .1, 13)], .009, 'brass', 5); block(x - .22, z - .22, x + .22, z + .22)
def desklamp(c, yaw=0., pw=.9):
    """The green glass lamp of every reading room."""
    q = Part(); lathe(q, [(0, .07), (.018, .07), (.03, .02)], (0, 0, 0), 'Y', 'brass', 12, 45); cyl(q, (0, .13, 0), .009, .22, 'Y', 'brass', 6); A = np.linspace(.15, PI - .15, 7); L_ = .15
    for m, r, fl in (('shade_g', .068, False), ('lamp', .062, True)): V = [(x, .235 + r*.8*sin(a), r*cos(a)) for x in (-L_, L_) for a in A]; q.poly(V, [[i, i + 1, 8 + i, 7 + i] for i in range(6)], m, 60, flip=not fl)
    for x in (-L_, L_): V = [(x, .235, 0)] + [(x, .235 + .068*.8*sin(a), .068*cos(a)) for a in A]; q.poly(V, [[0, i + 1, i + 2] for i in range(6)], 'shade_g', 20, flip=x > 0); q.poly(V, [[0, i + 1, i + 2] for i in range(6)], 'shade_g', 20, flip=x < 0)
    f.merge(q, T4(c, ry(yaw))); lamp(np.asarray(c, float) + [0, .22, 0], (0, -1, 0), pw)
def kilim(x0, x1, z0, z1):
    """A woven rug: border, field, a row of stepped lozenges, a fringe."""
    y = F + .012; k = .0035; r = lambda a, b, c, e, m, l: flat(d, [(a, y + l*k, c), (b, y + l*k, c), (b, y + l*k, e), (a, y + l*k, e)], m); nx, nz = 4, 8
    for i in range(nx):
        for j in range(nz): r(x0 + (x1 - x0)*i/nx, x0 + (x1 - x0)*(i + 1)/nx, z0 + (z1 - z0)*j/nz, z0 + (z1 - z0)*(j + 1)/nz, 'rug_g', 0)
    r(x0 + .07, x1 - .07, z0 + .07, z1 - .07, 'rug_m', 1); r(x0 + .10, x1 - .10, z0 + .10, z1 - .10, 'rug_t', 2); xc = (x0 + x1)/2; n = 3; L_ = (z1 - z0 - .3)/n
    for i in range(n):
        zc = z0 + .15 + L_*(i + .5)
        for s, m, l in ((1., 'rug_s', 3), (.80, 'rug_g', 4), (.52, 'rug_m', 5), (.26, 'rug_t', 6)): a, b = (x1 - x0)*.36*s, L_*.47*s; flat(d, [(xc - a, y + l*k, zc), (xc, y + l*k, zc - b), (xc + a, y + l*k, zc), (xc, y + l*k, zc + b)], m)
    for i in range(int((x1 - x0)/.09)):
        for z, s in ((z0, -1), (z1, 1)): xx = x0 + .045 + i*.09; flat(d, [(xx - .012, y, z), (xx + .012, y, z), (xx + .012, y, z + s*.06), (xx - .012, y, z + s*.06)], 'rug_s')
def chess(x, z):
    kilim(.62, 2.20, z - 1.45, z + 1.45); c = at(x, 0, z); lathe(f, [(0, .22), (.03, .22), (.06, .07), (.16, .045), (.28, .06), (.36, .05), (.38, .18)], c, 'Y', 'wood_d', 14, 45); cush(f, c + [0, .41, 0], (.78, .06, .78), 'wood', .02, .05); y = .443; s = .078; bx(f, c + [0, y, 0], (.66, .008, .66), 'ebony', faces='xXYzZ')
    bx(f, c + [0, y + .0045, 0], (8*s, .003, 8*s), 'ivory', faces='Y')
    for i in range(8):
        for j in range(i % 2, 8, 2): X, Z = (i - 3.5)*s, (j - 3.5)*s; flat(f, [c + [X + a*s/2, y + .0085, Z + b*s/2] for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 'leather_d')
    P = dict(p=[(0, .026), (.012, .024), (.02, .012), (.045, .010), (.05, .018), (.066, .015), (.075, 0)], r=[(0, .028), (.014, .026), (.022, .016), (.065, .015), (.07, .022), (.09, .022), (.09, 0)], b=[(0, .028), (.014, .026), (.022, .013), (.065, .011), (.085, .018), (.11, .006), (.118, 0)], q=[(0, .030), (.015, .028), (.025, .015), (.08, .013), (.09, .022), (.115, .026), (.112, .008), (.128, 0)], k=[(0, .030), (.015, .028), (.025, .016), (.09, .014), (.098, .024), (.122, .020), (.128, .006), (.15, .006), (.152, 0)])
    men = 'p04 p13 p24 p33 p55 p64 p74 r00 r50 b34 q42 k60'.split(), 'p03p p16 p25 p35 p56 p66 p76 r07 r47 b44 q36 k67'.split()
    for side, m in ((0, 'ivory'), (1, 'ebony')):
        for q in men[side]: X, Z = (int(q[1]) - 3.5)*s, (int(q[2]) - 3.5)*s; X, Z = (X, Z) if q != 'p03p' else (.36, .20); lathe(f, P[q[0]], c + [X, y + (.0085 if q != 'p03p' else 0), Z], 'Y', m, 6, 89)
    for X, Z, m in ((.36, -.28, 'ivory'), (.36, -.22, 'ivory'), (-.36, .24, 'ebony')): lathe(f, P['p'], c + [X, y - .003, Z], 'Y', m, 6, 89)
    glass(f, c + [-.35, y - .003, -.26]); block(x - .40, z - .40, x + .40, z + .40); table(x, z, F + .443, .38); wingchair(x, z + .98, 180, 'sofa', 'sofa_d', 'b1', (.78, z + .92)); wingchair(x, z - .98, 0, 'leather', 'leather_d', 'b4', (.78, z - .92))
    pouf(f, .93, z, 'rug_m', 'b0'); seat(.93, z, HP, .26, 'stool', (.45, z)); block(.68, z - .25, 1.18, z + .25); pendant(f, x, z, 2.42, 'shade_g', .24, 2.2)
pouf = L.pouf
def daybed(x, z, ln=2.3):
    s = 1 if x > 0 else -1; cush(f, at(x, .07, z), (.74, .14, ln), 'wood', .02, .05); cush(f, at(x, .20, z), (.72, .13, ln - .08), 'sofa', .05, .08)
    for e in (1, -1):
        cush(f, at(x, .30, z + e*(ln/2 + .02)), (.76, .54, .09), 'wood', .035, .05); cush(f, at(x + s*.05, .40, z + e*(ln/2 - .14)), (.52, .32, .13), ('b1' if e > 0 else 'b5'), .06, .09, rx(e*12)); cush(f, at(x - s*.17, .34, z + e*(ln/2 - .30)), (.24, .22, .10), 'b4', .05, .08, rx(e*18) @ rz(e*8))
        seat(x - s*.04, z + e*(ln/2 - .56), PI if e > 0 else 0, .265, 'sofa', (s*1.18, z + e*(ln/2 - .56)))
    block(x - .38, z - ln/2 - .06, s*HW, z + ln/2 + .06); openbook(f, at(x + s*.10, .268, z - .05), 70)
def longtable():
    """The long table: a bench at the window, stools on the walk side, two green lamps, open books."""
    zc, ln, x = 1.65, 2.70, -1.42; cush(f, at(x, .435, zc), (.56, .05, ln), 'wood', .02, .06); bx(f, at(x, .4615, zc), (.42, .004, ln - .16), 'felt', faces='xXYzZ')
    for e in (1, -1): cush(f, at(x, .21, zc + e*(ln/2 - .22)), (.44, .41, .07), 'wood_d', .015)
    cush(f, at(x, .10, zc), (.06, .06, ln - .5), 'wood_d', .015); block(x - .28, zc - ln/2, x + .28, zc + ln/2); table(x, zc + .7, F + .463, .26); table(x, zc - .7, F + .463, .26)
    cush(f, at(-2.06, .085, zc), (.42, .17, ln), 'wood', .02, .04); cush(f, at(-2.06, .22, zc), (.42, .10, ln - .02), 'leather', .045, .07); block(-HW, zc - ln/2 - .02, -1.82, zc + ln/2 + .02)
    for z in (zc - .92, zc, zc + .92):
        seat(-2.02, z, HP, .27, 'booth', (-2.02 + .30, zc + (ln/2 + .32)*(1 if z >= zc else -1))) if abs(z - zc) > .1 else None
        if z == zc: continue
        c = at(-.93, 0, z); lathe(f, [(0, .17), (.025, .17), (.05, .04), (.20, .035), (.21, .10)], c, 'Y', 'brass', 10, 45); lathe(f, [(.20, 0), (.20, .16), (.23, .185), (.265, .18), (.285, .13), (.285, 0)], c, 'Y', 'leather', 16, 60); seat(-.93, z, -HP, .285, 'stool', (-.45, z)); block(-1.12, z - .19, -.74, z + .19)
    t = F + .4635; desklamp((x, t, zc + .62), 90); desklamp((x, t, zc - .62), 90); openbook(f, (x + .10, t, zc + 1.02), 82); openbook(f, (x - .10, t, zc + .10), -80, 1.1); openbook(f, (x + .12, t, zc - .98), 98); q = pile((x + .02, t, zc - .22), 3, 20); glass(f, (x - .16, t, zc - .62 + .30)); lathe(f, [(0, .035), (.05, .035), (.05, .028), (.02, .028)], (x + .17, t, zc + .40), 'Y', 'brass', 9, 50)
    for k in range(4): cyl(f, (x + .17 + .012*cos(k*1.6), t + .07, zc + .40 + .012*sin(k*1.6)), .004, .12, 'Y', BK[k], 4)
def desk():
    """The lending desk: a stamp, a bell, a box of cards; behind it a cabinet of small drawers."""
    x, z = -1.36, 9.55; cush(f, at(x, .52, z), (.54, .06, 1.50), 'wood', .025, .08); pbox(f, at(x - .20, .02, z - .68), at(x + .20, .49, z + .68), 'panel', 'xXzZ', .3); block(x - .28, z - .76, x + .28, z + .76); table(x, z - .3, F + .55, .25)
    for i in range(3): zz = z - .45 + i*.45; quad(f, at(x + .2025, .08, zz + .19), (0, 0, -.38), (0, .34, 0), 'wood'); quad(f, at(x + .2045, .11, zz + .16), (0, 0, -.32), (0, .28, 0), 'panel')
    t = F + .55; desklamp((x - .02, t, z + .48), 90, .9); openbook(f, (x + .02, t, z - .02), 90, 1.25); pile((x - .06, t, z - .52), 4, 5); c = np.array([x + .14, t, z - .30]); lathe(f, [(0, .045), (.01, .045), (.045, .025), (.052, 0)], c, 'Y', 'brass', 12, 60); bead(f, c + [0, .058, 0], .008, 'brass')
    c = np.array([x + .15, t, z + .22]); box(f, c + [0, .012, 0], (.06, .024, .07), 'ink', .006); lathe(f, [(.024, .022), (.04, .010), (.07, .012), (.085, .018), (.10, 0)], c, 'Y', 'b0', 9, 50)
    xc = -2.10; cush(f, at(xc, .36, z), (.36, .72, 1.20), 'wood', .02); block(-HW, z - .62, -1.90, z + .62)                      # card cabinet
    for i in range(4):
        for j in range(3): zz, y = z - .43 + i*.287, .14 + j*.22; bx(f, at(xc + .185, y, zz), (.016, .185, .25), 'wood_d', faces='XyYzZ'); bx(f, at(xc + .1945, y + .03, zz), (.003, .05, .11), 'paper', faces='X'); bead(f, at(xc + .20, y - .045, zz), .013, 'brass', 6, 3)
    potplant(f, -2.08, .72, z + .42, .55, 'terracotta', 1); lathe(f, [(0, .05), (.09, .06), (.12, .03), (.16, .035)], at(-2.10, .72, z - .35), 'Y', 'b2', 10, 50); q = at(-2.08, .72, z); pile(q, 3, 40)
    seat(-1.72, z, HP, .30, 'stool', (-1.72, z + 1.02)); c = at(-1.74, 0, z); lathe(f, [(0, .13), (.025, .13), (.05, .03), (.24, .03), (.25, .11), (.29, .13), (.30, 0)], c, 'Y', 'leather_d', 12, 50); block(-1.92, z - .16, -1.58, z + .16)
def trolley(x, z, yaw):
    q = Part()
    for y in (.16, .44): bx(q, (0, y, 0), (.66, .03, .32), 'b0'); books(q, -.30, .30, y + .015, .23, .14, .20)
    for sx in (1, -1):
        for sz in (1, -1): cyl(q, (sx*.33, .37, sz*.155), .012, .62, 'Y', 'brass', 6); lathe(q, [(-.012, 0), (-.012, .04), (.012, .04), (.012, 0)], (sx*.33, .04, sz*.155), 'X', 'ink', 9, 50)
        tube(q, [(sx*.33, .68, -.155), (sx*.36, .71, -.10), (sx*.36, .71, .10), (sx*.33, .68, .155)], .012, 'brass', 6)
    put(f, q, x, z, yaw); rblock(x, z, .76, .36, yaw)
def sofas():
    """Two small sofas that face each other round a brass tray table."""
    x, zc = -1.70, -4.95
    for e in (1, -1):
        z = zc + e*1.18; q = Part(); cush(q, (0, .07, 0), (1.12, .12, .62), 'wood', .02, .05); cush(q, (0, .46, -.27), (1.14, .52, .17), 'sofa', .075, .10, rx(-7), n=3)
        for s in (1, -1): cush(q, (s*.27, .19, .04), (.53, .15, .56), 'sofa', .06, .09); cush(q, (s*.59, .27, .0), (.12, .32, .66), 'sofa_d', .05, .07)
        cush(q, (-.34, .38, -.12), (.26, .25, .10), 'b1' if e > 0 else 'b5', .05, .08, rx(-14) @ rz(8)); yaw = 180 if e > 0 else 0; put(f, q, x + .02, z, yaw); block(-HW, z - .38, x + .68, z + .38)
        for s in (1, -1): X = x + .02 + s*.27; seat(X, z - e*.06, math.radians(yaw), .27, 'sofa', (-1.10, z - e*.62))
    c = at(x, 0, zc); [tube(f, [c + [.16*cos(a), 0, .16*sin(a)], c + [-.16*cos(a), .30, -.16*sin(a)]], .012, 'wood_d', 5) for a in (0, 2.09, 4.19)]; lathe(f, [(.295, 0), (.295, .27), (.325, .285), (.325, .27), (.305, .26), (.305, 0)], c, 'Y', 'brass', 22, 40); block(x - .28, zc - .28, x + .28, zc + .28); table(x, zc, F + .305, .24)
    t = F + .306; glass(f, (x + .12, t, zc + .10)); glass(f, (x - .10, t, zc - .13)); L.plate(f, (x - .06, t, zc + .10), 2, .085); openbook(f, (x + .09, t, zc - .10), 150, .75); floorlamp(-2.10, zc, 1.32, 2.4)
def baithak():
    """Floor seating as in an old house: a platform, a white mattress, bolsters, a low writing desk."""
    zc, ln, x = -6.95, 2.9, 1.66; cush(f, at(x, .045, zc), (1.24, .09, ln), 'wood', .015, .03); cush(f, at(x, .145, zc), (1.16, .11, ln - .10), 'ivory', .04, .06); block(1.03, zc - ln/2 - .01, HW, zc + ln/2 + .01)
    for i in range(3):
        z = zc - .95 + .95*i; c = at(2.14, .30, z); m = ('b0', 'b2', 'b0')[i]; lathe(f, [(-.42, 0), (-.42, .05), (-.39, .105), (.39, .105), (.42, .05), (.42, 0)], c, 'Z', m, 12, 50); seat(1.78, z, -HP, .20, 'sofa', (.80, z))
        for s in (-.30, .30): lathe(f, [(s - .02, .108), (s + .02, .108)], c, 'Z', 'b1', 12, 50)
        for s in (1, -1): bead(f, c + [0, 0, s*.43], .024, 'b1', 7, 4)
    for z, m in ((zc + .48, 'b1'), (zc - .48, 'b5')): cush(f, at(1.98, .27, z), (.10, .22, .24), m, .045, .07, rz(-20))
    c = at(1.30, .20, zc); V = [(-.13, .15, -.22), (.13, .09, -.22), (.13, .09, .22), (-.13, .15, .22)]                      # a small sloping desk
    box(f, c + [0, .06, 0], (.24, .11, .42), 'wood', .012); box(f, c + [0, .125, 0], (.29, .018, .46), 'wood_d', .006, rz(-9)); openbook(f, c + [0, .142, 0], 90, .85); lathe(f, [(0, .02), (.03, .025), (.035, .012)], c + [.02, .137, .18], 'Y', 'b3', 8, 50)
    bx(d, (x - .62 + .005, F + .10, zc), (.004, .012, ln - .02), 'b1', faces='xYy'); lathe(f, [(0, .05), (.02, .09), (.10, .10), (.15, .06), (.19, .055), (.22, .07)], at(1.98, .20, zc + ln/2 - .30), 'Y', 'brass', 14, 50); [leaf(f, at(1.98, .40, zc + ln/2 - .30), i*1.3, .28, .06, .7, 'leaf') for i in range(5)]

def ladder(x, z, e):
    q = Part()
    for s in (1, -1): tube(q, [(s*.17, 0, .42), (s*.14, 1.92, 0)], .018, 'wood', 6)
    for i in range(7): t = (i + .7)/7.6; bx(q, (0, 1.92*t, .42*(1 - t)), (.34 - .06*t, .025, .055), 'wood')
    put(f, q, x, z, 180 if e > 0 else 0); rblock(x, z + (-.24 if e > 0 else .24), .40, .50, 0)

room(p, g); [Q.LAMPS.__setitem__(i, (c, n, w*.55)) for i, (c, n, w) in enumerate(Q.LAMPS)]       # softer strips, so that the reading lamps draw their circles
for e in (1, -1): doorway(p, e); endcases(e)
tally(f); L.route(p); L.runner(d, 11.55, -11.55)
crosscase(1, 8.25, 'STORIES'); crosscase(-1, 4.95, 'MAPS'); crosscase(1, 1.65, 'TRAINS'); crosscase(-1, -1.65, 'POEMS'); crosscase(1, -4.95, 'STARS'); crosscase(-1, -8.25, 'COMICS')
tally(f); wingchair(1.62, 10.45, 168, front=(.80, 10.1)); wingchair(1.62, 9.02, 12, 'sofa', 'sofa_d', 'b5', front=(.80, 9.3)); c = sidetable(2.02, 9.74); glass(f, c + [-.05, 0, .06]); pile(c + [.03, 0, -.05], 2, 30); floorlamp(2.08, 11.15)
desk(); trolley(-1.55, 7.65, 90 + 8); daybed(1.90, 6.30); globe(1.78, 4.62)
wingchair(1.70, 3.95, 180, 'sofa', 'sofa_d', 'b5', front=(.85, 3.6)); wingchair(1.70, 2.42, 0, front=(.85, 2.75)); c = sidetable(2.0, 3.18); openbook(f, c, 60, .8); glass(f, c + [.10, 0, .12]); floorlamp(2.12, 4.62, 1.32)
wingchair(-1.72, 6.55, 90, 'leather', 'leather_d', 'b2'); floorlamp(-2.08, 5.75, 1.32)
tally(f); longtable(); tally(f); chess(1.62, -1.65); tally(f); sofas(); tally(f); baithak(); tally(f)
for z in (2.27, 1.03): pendant(f, -1.42, z, 2.45, 'brass', .20, 1.5)
pendant(f, 1.62, -6.95, 2.42, 'shade_g', .22, 1.8)
tally(f); cat(f, at(1.45, 1.283, 1.66), -100, 1.15); potplant(f, 2.02, 1.283, 1.65, .55, 'b1', 2); potplant(f, -1.95, 1.283, 4.95, .6, 'terracotta', 0); pile(at(-1.35, 1.283, 4.95), 3, 10); pile(at(1.95, 1.283, 8.25), 4, 25); L.lantern(f, at(1.35, 1.283, 8.25), 1.2); potplant(f, 1.95, 1.283, -4.95, .6, 'b2', 1); L.lantern(f, at(-1.4, 1.283, -1.65), 1.2); pile(at(-1.95, 1.283, -1.65), 3, 60); potplant(f, -1.40, 1.283, -8.25, .5, 'b1', 3)
wingchair(-1.62, -9.35, 180, 'leather', 'leather_d', 'b1', front=(-.85, -9.7)); wingchair(-1.62, -10.85 + .05, 0, 'sofa', 'sofa_d', 'b4', front=(-.85, -10.45)); c = sidetable(-2.05, -10.08); L.glass(f, c + [.06, 0, .04]); pile(c + [-.04, 0, -.03], 2, 12)
plant(f, 1.92, -9.05, 1.15, 'b0', 2); ladder(1.52, -11.60, -1)
tally(f)
spots = dict(arrive=[0, 9.9, PI], front=[0, 10.6, PI], rear=[0, -10.6, 0], read=[.8, -3.6, 0], counter=[-.80, 9.55, -HP], dance=[0, -8.6, 0], pantry=[-1.72, 10.6, HP])
if __name__ == '__main__': finish(p, f, d, g, spots, home=[1, 2, 3, 4, 5, 6, 7, 8])
