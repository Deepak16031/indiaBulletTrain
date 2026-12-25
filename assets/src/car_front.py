"""LINE 508 - generates public/models/car_front.glb: the front lounge, coach 1 of the party train. The colours of a sunrise: orange, peach, gold, a little deep blue.

Run:  blender -b -P assets/src/car_front.py [-- --draft] [--out /path/x.glb]

From the front (z in metres), +X | -X:
  11.9          the driver's door | the big window onto the track ahead, a brass rail to lean on
  11.2 -  9.6   free floor with half a sun woven into a rug; a telescope
   9.1 -  5.0   three rows of sofas, each a step higher than the one before, all look ahead; an aisle between
   3.5 -  0.6   the line in small: hills, a river, a village and a train with eight coaches; benches along both walls
  -1.5 - -4.3   two swings that face each other | the levers of an old signal cabin
  -5.6 - -7.0   a sideboard with tea for early risers, a parrot | an inspection trolley under its parasol
  -8.0 - -11.9  free floor, a semaphore, the sun coming up on the rear wall
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
from carkit import *
start('front', rib=[0xd98a3d, .15], sill=[0xf8bf34, .15], wall=[0xfdeedb, .05], sofa=[0xe8692c, .04], sofa_d=[0xc9521f, .04], navy=[0x24406e, .05], peach=[0xffb27a, .05], gold=[0xf9b52a, .06], rose=[0xe9627a, .05], step=[0xb9783f, .15], glow=[0xffd9a0, 0, 1.6],
      dawn1=[0xffe9bd, 0], dawn2=[0xffb765, 0], sun=[0xfff0b8, 0], hill1=[0xe58a62, 0], hill2=[0xb8637a, 0], hill3=[0x5d5288, 0], grass=[0x7fb352, .03], grass_d=[0x5f9a48, .03], rock=[0xa8876a, .03], water=[0x58b3d1, .5], ballast=[0xb7a894, .02], white=[0xfdf8ec, .1], ochre=[0xeab35c, .04], stripe=[0xd23a2c, .05], parrot=[0x49b348, .08],
      t0=[COACHES[0][2], .3], t1=[COACHES[1][2], .3], t2=[COACHES[2][2], .3], t3=[COACHES[3][2], .3], t4=[COACHES[4][2], .3], t5=[COACHES[5][2], .3], t6=[COACHES[6][2], .3], t7=[COACHES[7][2], .3])
p, f, d, g = Part(), Part(), Part(), Part()

# ------------------------------------------------------------------ the window end
def sunrug(z, r):
    """Half a sun, its flat side towards the window."""
    y = F + .010; n = 13; P = lambda a, q, l: (q*cos(a), y + .003*l, z - q*sin(a)); A = np.linspace(0, PI, n*2 + 1)
    for i in range(n*2): flat(d, [P(A[i], r, 0), P(A[i + 1], r, 0), P(A[i + 1], .1, 0), P(A[i], .1, 0)], 'sofa')
    for i in range(n): a, b = A[2*i], A[2*i + 2]; m = (a + b)/2; flat(d, [P(m, r*.93, 1), P(a + (b - a)*.90, r*.56, 1), P(a + (b - a)*.10, r*.56, 1)], 'gold' if i % 2 else 'cream')
    for q, m, l in ((.53, 'navy', 1), (.49, 'gold', 2), (.30, 'cream', 3), (.25, 'peach', 4)): flat(d, [P(a, r*q, l) for a in A], m)
def rail(x0, x1, z):
    c = at((x0 + x1)/2, 0, z); [cyl(f, at(x, .22, z), .018, .44, 'Y', 'brass', 8) for x in np.linspace(x0 + .1, x1 - .1, 4)]; cyl(f, c + [0, .455, 0], .028, x1 - x0, 'X', 'brass', 10, .012); cyl(f, c + [0, .16, 0], .018, x1 - x0 - .2, 'X', 'brass', 8); [bead(f, at(x, .455, z), .040, 'brass', 8, 6) for x in (x0, x1)]; block(x0, z - .05, x1, z + .05)
def telescope(x, z, yaw):
    q = Part(); [tube(q, [(0, .70, 0), (.27*cos(a), 0, .27*sin(a))], [.020, .014], 'wood', 6) for a in (.5, 2.6, 4.71)]; cyl(q, (0, .72, 0), .05, .05, 'Y', 'brass', 12); R = rx(-10)
    t = Part(); lathe(t, [(-.34, .028), (-.33, .040), (-.27, .040), (-.27, .030), (-.05, .030)], (0, 0, 0), 'Z', 'brass', 12, 40); lathe(t, [(-.06, .045), (.20, .045)], (0, 0, 0), 'Z', 'navy', 14, 40); lathe(t, [(.19, .050), (.22, .064), (.40, .064), (.41, .056), (.40, .050)], (0, 0, 0), 'Z', 'brass', 14, 40); disc(t, (0, 0, .398), .055, 'water', 12, 0, rx(90)); disc(t, (0, 0, -.341), .026, 'ink', 10, 0, rx(-90))
    q.merge(t, T4((0, .80, 0), R)); put(f, q, x, z, yaw); block(x - .30, z - .33, x + .30, z + .42)
def tiers():
    """Three rows; each stands .19 m above the one before."""
    H = .19
    for r in range(3):
        z = 8.55 - 1.36*r; y = H*r; m, m2 = (('sofa', 'peach'), ('navy', 'gold'), ('rose', 'cream'))[r]
        for s in (1, -1):
            x0, x1 = .57, 2.20; xc, w = s*(x0 + x1)/2, x1 - x0
            if r:                                                             # the step the row stands on, a strip of light under its edge
                pbox(f, at(min(s*x0, s*HW), 0, z - .52), at(max(s*x0, s*HW), y, z + .84), 'step', 'xXYzZ', .35); cush(f, at(s*(x0 + HW)/2, y - .013, z + .832), (HW - x0 + .03, .05, .05), 'gold', .012, k=1); cush(f, at(s*(x0 + .006), y - .013, z + .14), (.05, .05, 1.32), 'gold', .012, k=1); bx(f, at(s*(x0 - .004), y - .075, z + .16), (.012, .022, 1.20), 'glow', faces='xX'); lamp(at(s*(x0 - .03), y - .07, z + .16), (-s, -.4, 0), .35)
            c = at(xc, y, z); cush(f, c + [0, .06, -.03], (w, .10, .70), 'wood_d', .02, .04)
            for k in (0, 1):
                u = (-.375, .375)[k]; cush(f, c + [u, .18, .03], (.74, .17, .66), m, .06, .10); cush(f, c + [u, .46, -.33], (.74, .46, .16), m, .07, .10, rx(-8)); q = at(0, 0, 0)
                seat(xc + u - s*.02, z + .04, 0., round(y + .265, 3), 'sofa', (s*.36, z + .04) if r else (xc + u, z + .72))
            cush(f, c + [0, .22, -.42], (w, .42, .07), 'wood', .02, .04, k=1); [cush(f, c + [e*(w/2 - .035), .25, -.02], (.10, .32, .68), m, .045, .05) for e in (1, -1)]
            pil = c + [s*.62, .36, -.17]; cush(f, pil, (.34, .32, .12), m2, .055, .09, rz(s*8) @ rx(-18))
            block(s*x0, z - (.52 if r else .47), s*HW, z + (.84 if r else .40))
        if r == 0: continue
    z = 8.55 - 1.36*2 - .52                                                   # behind the last row: a box of plants on each side
    for s in (1, -1):
        c = at(s*1.435, 0, z - .16); pbox(f, c + [-.855, 0, -.15], c + [.855, .56, .16], 'navy', 'xXzZ', .3); cush(f, c + [0, .57, 0], (1.74, .05, .34), 'gold', .015, .03); block(s*.57, z - .33, s*HW, z + .01)
        for i, u in enumerate((-.62, -.21, .21, .62)): [leaf(f, c + [u, .58, 0], i*1.3 + k*1.57, .34 + .05*(k % 2), .09, .5 + .35*(k % 3), 'leaf' if k % 2 else 'leaf_l') for k in range(4)]
        for i in range(3): q = c + [(-.52 + .52*i), -.0, -.152]; cs = [(q + [0, .30 + .14*sin(a), 0]) + [.14*cos(a), 0, 0] for a in np.linspace(0, 2*PI, 13)[:-1]]; f.poly(cs, [list(range(12))], 'gold', 10, flip=True); f.poly([v*[1, 1, 1] - [0, 0, .003] for v in [(q + [0, .30 + .09*sin(a), 0]) + [.09*cos(a), 0, 0] for a in np.linspace(0, 2*PI, 11)[:-1]]], [list(range(10))], 'sofa', 10, flip=True)

# ------------------------------------------------------------------ the line in small
def tree(c, s, m='leaf'): cyl(f, c + [0, .02*s, 0], .006*s, .05*s, 'Y', 'wood_d', 5, 0); ell(f, c + [0, .075*s, 0], (.040*s, .048*s, .040*s), m, nu=7, nv=5)
def house(c, yaw, m, m2='terracotta', s=1.):
    q = Part(); w, h, l = .10*s, .065*s, .13*s; bx(q, (0, h/2, 0), (w, h, l), m, faces='xXzZ'); e = .014*s; H = h + .05*s
    q.poly([(-w/2, h, l/2), (w/2, h, l/2), (0, H, l/2)], [[0, 1, 2]], m, 10); q.poly([(-w/2, h, -l/2), (w/2, h, -l/2), (0, H, -l/2)], [[0, 2, 1]], m, 10)
    for s_ in (1, -1): V = [(s_*(w/2 + e), h - e, -l/2 - e), (s_*(w/2 + e), h - e, l/2 + e), (0, H + .004, l/2 + e), (0, H + .004, -l/2 - e)]; q.poly(V, [[0, 1, 2, 3]], m2, 10, flip=s_ > 0); q.poly(V, [[0, 1, 2, 3]], m2, 10, flip=s_ < 0)
    bx(q, (0, h*.36, l/2 + .001), (.024*s, h*.72, .002), 'navy', faces='Z'); [bx(q, (s_*(w/2 + .001), h*.55, 0), (.002, h*.36, .03*s), 'navy', faces='xX') for s_ in (1, -1)]; f.merge(q, T4(c, ry(yaw)))
def small_line(z):
    c = at(0, 0, z); W, D, h = 1.26, 2.86, .44; X, Z = .43, .80; pbox(f, c + [-W/2 + .07, 0, -D/2 + .07], c + [W/2 - .07, h - .06, D/2 - .07], 'navy', 'xXzZ', .3); [box(f, c + [s*(W/2 - .02), h - .035, 0], (.04, .11, D), 'wood', .012) for s in (1, -1)]; [box(f, c + [0, h - .035, s*(D/2 - .02)], (W - .08, .11, .04), 'wood', .012) for s in (1, -1)]
    block(-W/2, z - D/2, W/2, z + D/2); table(0, z, F + h, .30)
    for s in (1, -1):                                                         # name plates in brass
        for u in (-.85, 0, .85): disc(f, c + [s*(W/2 - .065), .20, u], .10, 'gold', 18, .075, rz(-s*90)); disc(f, c + [s*(W/2 - .065), .20, u], .06, 'sofa', 12, 0, rz(-s*90))
    n, m = 6, 14
    for i in range(n):
        for j in range(m): quad(f, c + [-W/2 + .04 + (W - .08)*i/n, h, D/2 - .04 - (D - .08)*j/m], ((W - .08)/n, 0, 0), (0, 0, -(D - .08)/m), 'grass')
    y = h + .003; R_ = X
    def way(t):
        """The oval; t in metres along it: +x side towards +z, round the front bend, -x side back, round the rear bend."""
        a, b = 2*Z, PI*R_; t = t % (2*a + 2*b)
        if t < a: return np.array([X, 0, -Z + t]), 0.
        if t < a + b: q = (t - a)/R_; return np.array([R_*cos(q), 0, Z + R_*sin(q)]), -q
        if t < 2*a + b: return np.array([-X, 0, Z - (t - a - b)]), PI
        q = (t - 2*a - b)/R_; return np.array([-R_*cos(q), 0, -Z - R_*sin(q)]), PI - q
    LN = 4*Z + 2*PI*R_; N = 64; P = [way(LN*i/N) for i in range(N + 1)]; off = lambda q, k, yy: c + q[0] + [k*cos(q[1]), yy, -k*sin(q[1])]
    for i in range(N): A, B = P[i], P[i + 1]; flat(f, [off(A, .062, y + .005), off(B, .062, y + .005), off(B, -.062, y + .005), off(A, -.062, y + .005)], 'ballast')
    for i in range(N*2): q = way(LN*i/N/2); w = np.array([sin(q[1]), 0, cos(q[1])])*.008; flat(f, [off(q, .045, y + .009) - w, off(q, .045, y + .009) + w, off(q, -.045, y + .009) + w, off(q, -.045, y + .009) - w], 'wood_d')
    for k in (.026, -.026): 
        for i in range(N): A, B = P[i], P[i + 1]; e = .004; flat(f, [off(A, k + e, y + .014), off(B, k + e, y + .014), off(B, k - e, y + .014), off(A, k - e, y + .014)], 'steel')
    # the hill with its tunnel over the front bend, more hills behind
    for (x, zz), r, m_ in (((.0, 1.13), (.545, .25, .285), 'grass_d'), ((-.27, 1.10), (.24, .31, .22), 'grass'), ((.03, .0), (.16, .09, .22), 'grass_d')): ell(f, c + [x, h - .02, zz], r, m_, nu=20, nv=9, v0=-.05)
    for (x, zz), k, a in (((.12, 1.10), 1., 0.), ((-.10, 1.16), .74, .5)):       # two peaks with snow
        q = Part(); lathe(q, [(.05, .27), (.20, .165), (.29, .095)], (0, 0, 0), 'Y', 'rock', 9, 8); lathe(q, [(.29, .097), (.34, .055), (.385, 0)], (0, 0, 0), 'Y', 'white', 9, 8); f.merge(q, T4(c + [x, h, zz], ry(math.degrees(a))*k))
    for s in (1, -1):
        o = c + [s*X, h, Z + .055]; A_ = [(.062*cos(a), .072 + .062*sin(a)) for a in np.linspace(0, PI, 9)]; I = [(.062, .004)] + A_ + [(-.062, .004)]; O = [(.092, .004)] + [(.092*cos(a), .072 + .092*sin(a)) for a in np.linspace(0, PI, 9)] + [(-.092, .004)]
        f.poly([o + np.array([a, b, -.115]) for a, b in I], [list(range(len(I)))], 'ink', 10, flip=True); f.poly([o + np.array([a, b, -.120]) for a, b in I + O], [[i, i + 1, len(I) + i + 1, len(I) + i] for i in range(len(I) - 1)], 'cream', 10); f.poly([o + np.array([a, b, -.120]) for a, b in O] + [o + np.array([a, b, .10]) for a, b in O], [[i, i + 1, len(O) + i + 1, len(O) + i] for i in range(len(O) - 1)], 'cream', 40)
    rv = [(x, -.36 + .07*sin(x*6)) for x in np.linspace(-W/2 + .04, W/2 - .04, 15)]                                  # the river and two bridges
    for (xa, za), (xb, zb) in zip(rv[:-1], rv[1:]): flat(f, [c + [xa, y, za - .10], c + [xb, y, zb - .10], c + [xb, y, zb + .10], c + [xa, y, za + .10]], 'ochre'); flat(f, [c + [xa, y + .003, za - .078], c + [xb, y + .003, zb - .078], c + [xb, y + .003, zb + .078], c + [xa, y + .003, za + .078]], 'water')
    for s in (1, -1):
        zz = -.36 + .07*sin(s*X*6)
        for e in (1, -1): x = s*X + e*.066; tube(f, [c + [x, h + .012 + .075*sin(a), zz - .15*cos(a)] for a in np.linspace(0, PI, 9)], .006, 'stripe', 5); tube(f, [c + [x, h + .012, zz - .16], c + [x, h + .012, zz + .16]], .006, 'stripe', 5); [tube(f, [c + [x, h + .012, zz + v], c + [x, h + .012 + .075*math.sqrt(1 - (v/.15)**2), zz + v]], .004, 'stripe', 4) for v in (-.075, 0, .075)]
    for (x, zz, yw, m_, r_) in ((-.12, -.72, 20, 'white', 'terracotta'), (.10, -.66, -35, 'peach', 'terracotta'), (.0, -.92, 80, 'gold', 'stripe'), (-.18, -1.02, -10, 'white', 'navy'), (.20, -.96, 15, 'rose', 'terracotta'), (.14, .52, 60, 'white', 'stripe')): house(c + [x, h, zz], yw, m_, r_)
    pbox(f, c + [.20, h, -.12], c + [.355, h + .022, .34], 'cream', 'xXYzZ'); house(c + [.245, h + .022, .10], 0, 'gold', 'stripe', .85)     # the station at the +x side
    r = np.random.default_rng(4)
    for x, zz in ((-.24, -.12), (-.14, .28), (-.28, .44), (.05, .36), (-.05, -.12), (.18, -.52), (-.27, -.56), (.03, -.52), (-.54, -1.02), (.54, -1.10), (-.55, 1.30), (.56, -.02), (-.56, .30), (.55, .50), (-.03, -1.12), (-.55, -.72), (.30, -.72), (-.28, .14)): tree(c + [x, h, zz], float(r.uniform(.8, 1.35)), ('leaf', 'leaf_l', 'grass_d')[int(r.integers(0, 3))])
    for i in range(8):                                                        # our own train: eight coaches in their colours
        t = 1.44 - i*.158; q, yw = way(t); B = Part(); m_ = f't{i}'; l = .148; nose = i in (0, 7); e = 1 if i == 0 else -1
        S_ = [(-.036, .012), (-.036, .062), (-.024, .078), (.024, .078), (.036, .062), (.036, .012)]; zs = [-l/2, l/2]; k_ = [1, 1]
        if nose: zs, k_ = [-e*l/2, e*l*.12, e*l*.40, e*l*.54], [1, 1, .72, .30]
        V = [(a*(.55 + .45*k), .012 + (b - .012)*k, zz) for zz, k in zip(zs, k_) for a, b in S_]; m6 = len(S_); fl = zs[-1] > zs[0]
        for j in range(len(zs) - 1): B.poly(V[j*m6:(j + 2)*m6], [[a, a + 1, m6 + a + 1, m6 + a] for a in range(m6 - 1)], 'white' if False else m_, 30, flip=not fl)
        B.poly(V[-m6:], [list(range(m6))], m_, 10, flip=fl); B.poly(V[:m6], [list(range(m6))], m_, 10, flip=not fl)
        for s in (1, -1): a, b = (-l*.40, l*.40) if not nose else sorted((-e*l*.40, e*l*.10)); bx(B, (s*.0366, .048, (a + b)/2), (.0012, .018, b - a), 'ink', faces='X' if s > 0 else 'x'); bx(B, (s*.0366, .026, (a + b)/2), (.0012, .006, b - a), 'white', faces='X' if s > 0 else 'x')
        f.merge(B, T4(c + q + [0, h + .016, 0], ry(math.degrees(yw))))
def bench(sx, zs, cols, pil):
    n = len(zs); zc, ln = sum(zs)/n, abs(zs[0] - zs[1])*n; cush(f, at(sx*2.0, .06, zc), (.58, .12, ln + .1), 'wood', .02, .05)
    for i, z in enumerate(zs): cush(f, at(sx*1.99, .19, z), (.60, .15, ln/n - .02), cols[i % len(cols)], .06, .09); cush(f, at(sx*2.20, .40, z), (.13, .34, ln/n - .08), pil[i % len(pil)], .06, .10, rz(-sx*9)); seat(sx*1.92, z, -sx*HP, .265, 'sofa', (sx*1.45, z))
    block(sx*1.71, zc - ln/2 - .05, sx*HW, zc + ln/2 + .05)

# ------------------------------------------------------------------ swings, levers, trolley
def swing(sx, z, face, m, m2):
    """A swing seat for two on brass chains, as on many a veranda."""
    q = Part(); W = 1.50; x = sx*1.36; cush(q, (0, .175, 0), (W, .05, .56), 'wood', .018, .05)
    for u in (-.37, .37): cush(q, (u, .235, .02), (.71, .09, .50), m, .04, .09)
    for y in (.33, .58): cyl(q, (0, y, -.27), .018, W - .06, 'X', 'wood', 8, .006)
    for i in range(12): u = -W/2 + .10 + (W - .20)*i/11; lathe(q, [(.20, .010), (.27, .012), (.33, .010), (.44, .017), (.56, .010)], (u, 0, -.27), 'Y', 'gold' if i % 3 == 1 else 'wood', 6, 60)
    for s in (1, -1):
        cyl(q, (s*(W/2 - .03), .40, 0), .016, .54, 'Z', 'wood', 8, .006); cush(q, (s*.52, .39, -.16), (.30, .28, .11), m2, .05, .08, rz(s*7) @ rx(-14))
        for zz in (.25, -.27): xx = s*(W/2 - .03); top_ = vault(x + (xx if face > 0 else -xx)) - F + .01; tube(q, [(xx, .16, zz), (xx, .60, zz*.8), (xx, top_, zz*.25)], .009, 'brass', 5); [bead(q, (xx, .60 + (top_ - .60)*k/6, zz*(.8 - .55*k/6)), .021, 'brass' if k % 2 else 'stripe', 7, 5) for k in range(6)]
    put(f, q, x, z, 0 if face > 0 else 180); block(x - W/2, z - .32, x + W/2, z + .32); [seat(x + u, z + face*.03, 0. if face > 0 else PI, .28, 'sofa', (sx*.40, z + face*.03)) for u in (-.37, .37)]
def teatable(x, z):
    c = at(x, 0, z); lathe(f, [(0, .20), (.03, .20), (.06, .05), (.28, .045), (.31, .12)], c, 'Y', 'wood_d', 12, 45); cyl(f, c + [0, .325, 0], .29, .03, 'Y', 'brass', 24, .010); disc(f, c + [0, .3425, 0], .24, 'navy', 24, .215); y = .342
    lathe(f, [(0, .055), (.05, .075), (.10, .060), (.115, .030)], c + [0, y, 0], 'Y', 'stripe', 12, 50); bead(f, c + [0, y + .125, 0], .016, 'gold', 7, 5); tube(f, [c + [.06, y + .05, 0], c + [.10, y + .07, 0], c + [.12, y + .11, 0]], [.014, .011, .009], 'stripe', 6); tube(f, [c + [-.055, y + .09, 0], c + [-.11, y + .085, 0], c + [-.10, y + .035, 0], c + [-.06, y + .03, 0]], .007, 'stripe', 5)
    glass(f, c + [.12, y, .13]); glass(f, c + [-.12, y, -.13]); glass(f, c + [-.14, y, .10]); plate(f, c + [.13, y, -.11], 3, .085); block(x - .26, z - .26, x + .26, z + .26); table(x, z, F + y, .24)
def levers(sx, z0, z1):
    """The frame of an old signal cabin: seven levers, two instruments, a bell."""
    zc, ln = (z0 + z1)/2, z0 - z1; pbox(f, at(min(sx*1.78, sx*2.28), 0, z1), at(max(sx*1.78, sx*2.28), .22, z0), 'wood', 'xXYzZ', .3); cush(f, at(sx*2.03, .23, zc), (.54, .04, ln + .06), 'wood_d', .012, .02); block(sx*1.76, z1 - .02, sx*HW, z0 + .02); n = 7
    for i in range(n):
        z = z0 - .20 - (ln - .40)*i/(n - 1); m = ('stripe', 'stripe', 'gold', 'white', 't4', 't1', 'ink')[i]; pulled = i in (1, 4); L_ = .66; a = sx*(-24 if pulled else 13); R = rz(-a if False else a*-1); o = at(sx*2.0, .24, z)
        bx(f, o + [0, .012, 0], (.36, .024, .05), 'brass', faces='xXYzZ'); tube(f, [o + R @ np.array([0, k, 0]) for k in (0, L_*.62)], .017, m, 7); tube(f, [o + R @ np.array([0, k, 0]) for k in (L_*.60, L_)], .013, 'steel', 7); bead(f, o + R @ np.array([0, L_, 0]), .024, 'steel', 8, 5); tube(f, [o + R @ np.array([-sx*.030, k, 0]) for k in (L_*.66, L_*.94)], .007, 'brass', 5)
        disc(f, at(sx*1.7775, .12, z), .055, 'white', 14, 0, rz(sx*90)); text(f, str(i + 1), at(sx*1.7745, .12, z), Q.facing((-sx, 0, 0)), .062, 'ink')
    for z, a in ((z0 - .06, 40), (z1 + .06, -65)):                            # block instruments at both ends
        c = at(sx*2.02, .25, z + (.28 if z > zc else -.28)); s = 1 if z > zc else -1; pbox(f, c - [.17, .25, .16], c + [.17, .0, .16], 'wood', 'xXzZ', .3); cush(f, c + [0, .22, 0], (.30, .44, .28), 'wood_d', .03, .03); cush(f, c + [0, .45, 0], (.35, .03, .33), 'wood', .012, .02); block(sx*1.84, c[2] - .17, sx*HW, c[2] + .17)
        q = c + [-sx*.153, .29, 0]; disc(f, q, .105, 'brass', 20, .085, rz(sx*90)); disc(f, q + [-sx*.003, 0, 0], .088, 'white', 20, 0, rz(sx*90)); [flat(f, [q + [-sx*.006, .075*sin(t + e_*.35), e_*-.0 + .075*cos(t + e_*.35)] for e_ in ((-1, 0, 1) if sx > 0 else (1, 0, -1))] + [q + [-sx*.006, 0, 0]], m_) for t, m_ in ((HP - .8, 'green'), (HP + .8, 'stripe'))] ; tube(f, [q + [-sx*.012, 0, 0], q + [-sx*.012, .078*sin(HP + a/60), .078*cos(HP + a/60)]], .005, 'ink', 4); bead(f, c + [-sx*.155, .10, 0], .028, 'brass', 8, 5)
        if s > 0: lathe(f, [(.47, .010), (.50, .070), (.53, .060), (.56, .030), (.57, 0)], c, 'Y', 'brass', 14, 50); bead(f, c + [0, .575, 0], .012, 'brass', 6, 4)
def trolley(sx, z):
    """The push trolley on which the line is inspected: four wheels, a bench, a big parasol."""
    x = sx*1.41; q = Part(); W, D = 1.60, .96
    for s in (1, -1):
        bx(q, (s*.56, .012, 0), (.05, .024, 1.50), 'steel'); [cyl(q, (s*.56, .115, zz), .095, .035, 'X', 'ink', 18, .008) for zz in (.30, -.30)]; [cyl(q, (s*.582, .115, zz), .045, .012, 'X', 'gold', 12, .004) for zz in (.30, -.30)]
    [bx(q, (0, .006, zz), (1.40, .012, .13), 'wood_d', faces='xXYzZ') for zz in (-.60, -.20, .20, .60)]; [cyl(q, (0, .115, zz), .018, 1.10, 'X', 'ink', 6) for zz in (.30, -.30)]
    [box(q, (0, .225, -D/2 + .08 + .16*i), (W, .035, .145), 'gold' if i % 2 else 'wood', .010) for i in range(6)]
    cush(q, (0, .30, -.16), (W - .10, .10, .44), 'wood_d', .015, .03); [cush(q, (s*.385, .385, -.14), (.74, .08, .46), 'navy', .035, .08) for s in (1, -1)]; [cush(q, (s*.385, .62, -.39), (.74, .34, .07), 'navy', .03, .06, rx(-6)) for s in (1, -1)]; [cyl(q, (s*(W/2 - .08), .52, -.42), .018, .56, 'Y', 'brass', 8) for s in (1, -1)]
    cyl(q, (0, 1.10, -.47), .022, 1.74, 'Y', 'wood', 8); n = 10; r = .86; o = np.array([0, 1.94, -.18])
    for i in range(n):
        a, b = 2*PI*i/n, 2*PI*(i + 1)/n; m_ = 'stripe' if i % 2 else 'cream'; A = [o + [r*cos(t), -.30, r*sin(t)] for t in (a, b)]; B = [o + [r*.55*cos(t), -.09, r*.55*sin(t)] for t in (a, b)]; mid = o + [r*.97*cos((a + b)/2), -.375, r*.97*sin((a + b)/2)]
        q.poly([A[0], A[1], B[1], B[0], o], [[0, 1, 2, 3], [3, 2, 4]], m_, 60, flip=False); q.poly([A[0], A[1], B[1], B[0], o], [[0, 1, 2, 3], [3, 2, 4]], m_, 60, flip=True); q.poly([A[0], A[1], mid], [[0, 2, 1]], 'gold', 10); q.poly([A[0], A[1], mid], [[0, 1, 2]], 'gold', 10)
    bead(q, o + [0, .02, 0], .035, 'gold', 8, 5); tube(q, [(0, 1.90, -.47), (0, 1.92, -.18)], .018, 'wood', 6)
    lathe(q, [(0, .055), (.02, .06), (.12, .05), (.14, .025), (.16, .03)], (.64, .243, .32), 'Y', 'stripe', 10, 50); lathe(q, [(.03, .052), (.11, .046)], (.64, .243, .32), 'Y', 'lamp', 10, 50); tube(q, [(.585, .38, .32), (.64, .47, .32), (.695, .38, .32)], .006, 'ink', 4); lamp(at(x, .45, z) + [.64 if sx < 0 else .64, 0, .32], (0, 1, 0), .4)
    put(f, q, x, z); block(x - W/2 - .02, z - .52, x + W/2 + .02, z + .50); [seat(x + s*.385, z - .10, 0., .425, 'sofa', (x + s*.385, z + .76)) for s in (1, -1)]
def tea(sx, z0, z1):
    zc, ln = (z0 + z1)/2, z0 - z1; x = sx*2.04; c = at(x, 0, zc); pbox(f, c + [-.22, 0, -ln/2], c + [.22, .60, ln/2], 'sofa', 'xXzZ', .3); cush(f, c + [0, .625, 0], (.52, .05, ln + .08), 'wood', .015, .05); block(sx*1.80, z1 - .02, sx*HW, z0 + .02)
    n = 4
    for i in range(n): w = ln/n; q = c + [-sx*.223, .30, -ln/2 + w*(i + .5)]; bx(f, q, (.008, .46, w - .07), 'peach' if i % 2 else 'gold', faces='x' if sx > 0 else 'X'); bead(f, q + [-sx*.018, .04, (.10 if i % 2 else -.10)], .020, 'brass', 7, 5)
    y = .65; o = c + [0, y, ln/2 - .30]; lathe(f, [(0, .10), (.02, .12), (.05, .07), (.09, .13), (.26, .145), (.32, .09), (.35, .10), (.37, .05), (.40, .02)], o, 'Y', 'brass', 16, 50); bead(f, o + [0, .42, 0], .024, 'wood_d', 8, 5); cyl(f, o + [-sx*.16, .13, 0], .012, .09, 'X', 'brass', 7); bead(f, o + [-sx*.20, .155, 0], .016, 'stripe', 6, 4)
    for i in range(6): glass(f, c + [-sx*(.02 + .12*(i % 2)), y, .12 - .11*(i//2)])
    plate(f, c + [0, y, -.34], 4, .13); o = c + [.0, y, -ln/2 + .20]; lathe(f, [(0, .07), (.17, .08), (.175, .070)], o, 'Y', 'glass_c', 12, 50); lathe(f, [(.17, .085), (.20, .08), (.21, 0)], o, 'Y', 'stripe', 12, 50); [cyl(f, o + [.018*((k % 3) - 1), .025 + .024*k, .015*((k % 2)*2 - 1)], .050, .018, 'Y', 'ochre', 9, .004) for k in range(6)]
def parrot(x, z, yaw):
    """A parrot on its stand, half asleep."""
    c = at(x, 0, z); lathe(f, [(0, .20), (.03, .20), (.05, .03)], c, 'Y', 'wood_d', 14, 50); cyl(f, c + [0, .48, 0], .016, .90, 'Y', 'brass', 8); q = Part(); cyl(q, (0, .93, 0), .015, .44, 'X', 'wood', 8, .005); [lathe(q, [(.93, .030), (.975, .042), (.965, .034)], (s*.21, 0, 0), 'Y', 'brass', 10, 50) for s in (1, -1)]
    b = np.array([0, .945, 0]); ell(q, b + [0, .115, 0], (.062, .110, .066), 'parrot', rx(-14), nu=12, nv=9); ell(q, b + [0, .235, .030], (.054, .056, .056), 'parrot', nu=12, nv=8); lathe(q, [(.185, .050), (.196, .057), (.207, .055)], b + [0, 0, .022], 'Y', 'rose', 12, 50); ell(q, b + [0, .222, .088], (.018, .030, .024), 'stripe', rx(20), nu=8, nv=6)
    for s in (1, -1): ell(q, b + [s*.056, .115, -.018], (.018, .085, .050), 'leaf', rx(-18), nu=8, nv=6); disc(q, b + [s*.0525, .247, .045], .012, 'white', 10, 0, rz(-s*90) @ rx(0)); bead(q, b + [s*.053, .246, .046], .0065, 'ink', 5, 4); tube(q, [b + [s*.022, .02, .01], b + [s*.022, -.008, .018]], .008, 'ochre', 5)
    q.poly([b + v for v in np.array([(-.022, .05, -.05), (.022, .05, -.05), (.012, -.20, -.115), (-.012, -.20, -.115)])], [[0, 1, 2, 3]], 'leaf', 10); q.poly([b + v for v in np.array([(-.022, .05, -.05), (.022, .05, -.05), (.012, -.20, -.115), (-.012, -.20, -.115)])], [[0, 3, 2, 1]], 'leaf', 10)
    put(f, q, x, z, yaw); block(x - .20, z - .20, x + .20, z + .20)
def semaphore(x, z):
    """A signal of the old kind, its arm lowered: line clear."""
    c = at(x, 0, z); cush(f, c + [0, .05, 0], (.34, .10, .34), 'wood_d', .02, .03); cyl(f, c + [0, 1.10, 0], .035, 2.0, 'Y', 'white', 10); [cyl(f, c + [0, y, 0], .0385, .16, 'Y', 'ink', 10, 0) for y in (.24, .56)]; lathe(f, [(2.10, .045), (2.13, .05), (2.20, .02), (2.27, .03), (2.32, 0)], c, 'Y', 'stripe', 10, 50); q = Part()
    for s in (1, -1): V = [(.05, -.055, s*.010), (.05, .055, s*.010), (.60, .068, s*.010), (.60, -.068, s*.010)]; q.poly(V, [[0, 1, 2, 3]], 'stripe', 10, flip=s > 0); V = [(.46, -.066, s*.0125), (.46, .066, s*.0125), (.52, .067, s*.0125), (.52, -.067, s*.0125)]; q.poly(V, [[0, 1, 2, 3]], 'white', 10, flip=s > 0)
    f.merge(q, T4(c + [0, 1.96, .05], rz(-38 if x < 0 else 218))); cyl(f, c + [0, 1.96, .03], .045, .07, 'Z', 'ink', 12, .01); o = c + [(-.10 if x > 0 else .10)*-1, 1.80, 0]; box(f, o, (.12, .16, .12), 'ink', .02); disc(f, o + [0, 0, .0625], .040, 'green', 14, 0, rx(90)); tube(f, [c + [0, 1.70, 0], o - [0, .09, 0]], .012, 'ink', 5); lamp(o + [0, 0, .09], (0, 0, 1), .5); block(x - .18, z - .18, x + .18, z + .18)
def birds(P, m='white'):
    """Paper birds on threads."""
    for x, y, z, yaw, s in P:
        q = Part(); B, H_, T_ = np.array([0, -.02, .0]), np.array([0, .035, .17]), np.array([0, .03, -.19]); U = np.array([0, .02, .03])
        for e in (1, -1):
            w = np.array([e*.24, .10, -.02]); wb = np.array([e*.02, .015, -.08])
            for tri, m_ in (((U, w, wb), m), ((H_, B, U), m), ((T_, B, wb), 'peach' if m == 'white' else 'white')): n_ = np.cross(tri[1] - tri[0], tri[2] - tri[0]); n_ = n_/np.linalg.norm(n_); q.raw(list(tri), [tuple(n_)]*3, [(0, 1, 2)], m_); q.raw(list(tri), [tuple(-n_)]*3, [(0, 2, 1)], m_)
        f.merge(q, T4((x, F + y, z), ry(yaw)*s)); h = vault(x); tube(f, [(x, F + y + .02*s, z), (x, h, z)], .002, 'ink', 3, caps=False)
def sunrise():
    """The rear wall: the sun comes up behind the door."""
    m = Mural(p, -1); m.fill('dawn1', 1); cy = F + 1.15; n = 22
    for i in range(0, n, 2): a, b = PI*(i - .5)/(n - 2) - .05, PI*(i + .5)/(n - 2) - .05; m.shape([(0, cy), (4*cos(a), cy + 4*sin(a)), (4*cos(b), cy + 4*sin(b))], 'dawn2', 2)
    m.ball(0, cy, 1.42, 'sun', 3, 36); m.ball(0, cy, 1.18, 'gold', 4, 36)
    m.hills(lambda x: F + 1.35 + .17*sin(x*1.9 + .6) + .06*sin(x*4.3), 'hill1', 5); m.hills(lambda x: F + 1.12 + .13*sin(x*2.3 + 2.4) + .05*sin(x*5.), 'hill2', 6); m.hills(lambda x: F + .86 + .10*sin(x*2.8 + 4.) + .03*sin(x*6.3), 'hill3', 7)

# ------------------------------------------------------------------ all of it
room(p, g); sunrise(); doorway(p, -1); endwindow(p, g, 1, (-2.0, .95, F + .55, F + 2.45), (1.60, .37, 1.75)); q = Part(); nameboard(q, F + 2.84, -.35, .72); w_ = text(Part(), 'DRIVER', (0, 0, 0), np.eye(3), .085, 'cream'); box(q, (1.60, F + 1.58, -.080), (w_ + .10, .14, .02), 'navy', .006); tq = Part(); text(tq, 'DRIVER', (1.60, F + 1.58, -.0925), Q.facing((0, 0, -1)), .085, 'cream'); q.merge(tq); p.merge(q, endmat(1)); display(p, 1, 1.60, F + 2.17, .80, .115)
route(p, 0); sunrug(11.30, 1.75); L.runner(d, 9.45, 4.05); L.runner(d, -.15, -11.55)
rail(-2.12, 1.02, 11.52); telescope(-1.75, 10.35, 14); potplant(f, 1.98, 0, 9.85, 1.15, 'navy', 2); block(1.74, 9.61, 2.22, 10.09)
tiers(); small_line(2.0); pendant(f, 0, 2.72, 2.30, 'sofa', .22, 1.6); pendant(f, 0, 1.28, 2.30, 'sofa', .22, 1.6)
bench(1, (3.0, 2.0, 1.0), ('gold', 'sofa', 'gold'), ('navy', 'cream', 'navy')); bench(-1, (3.0, 2.0, 1.0), ('sofa', 'gold', 'sofa'), ('cream', 'navy', 'cream'))
swing(1, -1.70, -1, 'sofa', 'gold'); swing(1, -3.90, 1, 'navy', 'peach'); teatable(1.36, -2.80); levers(-1, -1.55, -3.55)
trolley(-1, -5.95); tea(1, -5.55, -7.05); parrot(1.95, -7.65, -60); semaphore(-1.90, -8.60); plant(f, -1.92, -10.60, 1.1, 'gold', 1); plant(f, 1.92, -10.60, 1.1, 'navy', 4)
birds([(-.9, 2.62, 10.2, 20, 1.), (-.35, 2.78, 9.7, 32, .85), (.45, 2.70, 9.2, 10, .95), (-.45, 2.72, -5.0, 160, 1.), (.30, 2.80, -5.5, 172, .85), (-.10, 2.66, -6.6, 185, .95), (.65, 2.72, -7.3, 168, .9)])
spots = dict(arrive=[0, -10.2, 0], driver=[1.60, 11.15, 0], rail=[-.55, 11.05, 0], front=[0, 10.4, 0], rear=[0, -10.4, 0], dance=[0, -8.6, 0], counter=[1.35, -6.3, HP], pantry=[1.35, -6.3, HP], tt=[-1.35, -2.5, -HP])
if __name__ == '__main__': finish(p, f, d, g, spots, home=[0, 1, 2, 3, 4, 5, 6, 7])
