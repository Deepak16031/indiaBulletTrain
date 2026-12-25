"""LINE 508 - generates public/models/car_games.glb: the games room, coach 4 of the party train. Raspberry, sun yellow and teal.

Run:  blender -b -P assets/src/car_games.py [-- --draft] [--out /path/x.glb]

From the front (z in metres), +X | -X:
  11.0 -  8.1    hopscotch on the walk; a shelf of boxed games, spinning tops, marbles | a card table with three dice to sit on
   8.0 -  4.6    table football | carrom with three stools
   4.0           the scoreboard hangs over the walk
   1.9 - -1.5    the ludo rug, large enough to be the pieces yourself; benches along both walls
  -3.4 - -6.2    a second carrom board | bean bags, kites and reels in the making
  -7.0 - -11.2   ring toss, seven stones | a puppet theatre with two benches
Kites under the vault. All boards, puppets and toys are our own drawing after old folk games.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
from carkit import *
start('games', rib=[0x2a9d94, .15], sill=[0xf8bf34, .15], wall=[0xfbeed6, .05], l_r=[0xd8392f, 0], l_g=[0x37954a, 0], l_y=[0xf7b820, 0], l_b=[0x2f6fc0, 0], l_w=[0xfdf4e0, 0], l_l=[0x3a2430, 0], pr=[0xe04a3c, .3], pg=[0x3fa556, .3], py=[0xfac22e, .3], pb=[0x3f82d4, .3], pitch=[0x3c9a52, .05], pitch_d=[0x358a49, .05], rasp=[0xc43c6c, .06], teal=[0x2a9d94, .06], sun=[0xf9b52a, .06], sky=[0x8fd3de, 0], violet=[0x7a4fa8, .05], skin=[0xc98a5a, .05], straw=[0xd8b06a, .05])
p, f, d, g = Part(), Part(), Part(), Part(); COL = ('pr', 'py', 'pb', 'pg')

# ------------------------------------------------------------------ on the floor
def hop(z0):
    """Hopscotch; the figures read right for whoever comes from the front."""
    y = F + .010; t = .46; k = 1; R = np.stack([(1., 0, 0), (0, 0, -1.), (0, 1., 0)], 1); cs = ('l_y', 'l_b', 'l_r', 'l_g', 'l_y', 'l_r', 'l_b', 'l_g')
    for i, two in enumerate((0, 0, 1, 0, 1, 0)):
        z = z0 - t*(i + .5)
        for xc in ((-.25, .25) if two else (0,)):
            for w, m, l in ((.485, 'l_w', 0), (.415, cs[k - 1], 1)): h = w - .485 + t - .015; flat(d, [(xc - w/2, y + .003*l, z - h/2), (xc + w/2, y + .003*l, z - h/2), (xc + w/2, y + .003*l, z + h/2), (xc - w/2, y + .003*l, z + h/2)], m)
            text(d, str(k), (xc, y + .0065, z), R, .22, 'l_w'); k += 1
    z = z0 - t*6; V = [(.25*cos(a), y, z - .25*sin(a)) for a in np.linspace(0, PI, 13)]; flat(d, V, 'l_w'); flat(d, [(.205*cos(a), y + .003, z - .02 - .19*sin(a)) for a in np.linspace(0, PI, 13)], 'rasp')
LZ, LS = .20, 3.12
def ludo():
    y = F + .010; s = LS/15; r = lambda a, b, c, e, m, l: flat(d, [(a, y + l*.003, LZ + c), (b, y + l*.003, LZ + c), (b, y + l*.003, LZ + e), (a, y + l*.003, LZ + e)], m); H = LS/2; n = 6
    for i in range(n):
        for j in range(n): q = lambda t: -H - .13 + (LS + .26)*t/n; r(q(i), q(i + 1), q(j), q(j + 1), 'rasp', 0)
    for i in range(n):
        for j in range(n): q = lambda t: -H - .02 + (LS + .04)*t/n; r(q(i), q(i + 1), q(j), q(j + 1), 'l_l', 1)
    for i in range(24):                                                       # a row of small lozenges all round
        for a in range(4): t = -H + LS*(i + .5)/24; c = [(t, H + .075), (t, -H - .075), (H + .075, t), (-H - .075, t)][a]; e = .035; flat(d, [(c[0] - e, y + .003, LZ + c[1]), (c[0], y + .003, LZ + c[1] + e), (c[0] + e, y + .003, LZ + c[1]), (c[0], y + .003, LZ + c[1] - e)], 'l_y' if i % 2 else 'l_w')
    for (sx, sz), m in zip(((1, 1), (-1, 1), (-1, -1), (1, -1)), ('l_r', 'l_g', 'l_y', 'l_b')):
        a, b = 1.5*s + .006, H; X, Z = sorted((sx*a, sx*b)), sorted((sz*a, sz*b)); xm, zm = sum(X)/2, sum(Z)/2
        for (x0, x1) in ((X[0], xm), (xm, X[1])):
            for (z0, z1) in ((Z[0], zm), (zm, Z[1])): r(x0, x1, z0, z1, m, 2)
        w = .455; r(xm - w, xm + w, zm - w, zm + w, 'l_w', 3)
        for u in (-1, 1):
            for v in (-1, 1): disc(d, (xm + u*.22, y + .012, LZ + zm + v*.22), .165, m, 18); disc(d, (xm + u*.22, y + .015, LZ + zm + v*.22), .115, 'l_w', 18)
    home = {(0, 1): 'l_g', (-1, 0): 'l_y', (0, -1): 'l_b', (1, 0): 'l_r'}
    for (dx, dz), m in home.items():
        for i in range(6):
            for j in (-1, 0, 1):
                u = (2 + i)*s; cx, cz = dx*u - dz*j*s, dz*u + dx*j*s; col = m if (j == 0 and i < 5) or (i == 4 and j == 1) else 'l_w'; e = s/2 - .006; r(cx - e, cx + e, cz - e, cz + e, col, 2)
                if i == 3 and j == -1: flat(d, [(cx + .075*cos(a)*k_, y + .009, LZ + cz + .075*sin(a)*k_) for a, k_ in [(2*PI*q/8, 1.) for q in range(8)]], m)
        a = 1.5*s - .006; flat(d, [(0, y + .006, LZ), (dx*a - dz*a, y + .006, LZ + dz*a + dx*a), (dx*a + dz*a, y + .006, LZ + dz*a - dx*a)], m)
def pawn(x, z, m, s=1.):
    lathe(f, [(0, .125*s), (.03*s, .135*s), (.06*s, .12*s), (.13*s, .075*s), (.25*s, .045*s), (.27*s, .062*s), (.285*s, .045*s)], at(x, 0, z), 'Y', m, 12, 50); ell(f, at(x, .345*s, z), (.082*s, .082*s, .082*s), m, nu=12, nv=8); block(x - .125*s, z - .125*s, x + .125*s, z + .125*s)
PIPS = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, -1), (-1, 1), (1, 1)], 5: [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)], 6: [(-1, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (1, 1)]}
def die(c, s, m='l_w', pip='l_l', yaw=0., nums=(5, 3, 6, 4, 1)):
    """A die on the floor or in the hand; pips on the five faces one can see."""
    q = Part(); box(q, (0, s/2, 0), (s, s, s), m, s*.10); h = s/2 + .0025
    for (nx, ny, nz), n in zip(((0, 1, 0), (1, 0, 0), (0, 0, 1), (-1, 0, 0), (0, 0, -1)), nums):
        N = np.array([nx, ny, nz], float); u = np.array([0, 0, 1.]) if ny or nx else np.array([1., 0, 0]); v = np.cross(N, u)
        for a, b in PIPS[n]: o = Part(); disc(o, (0, 0, 0), s*.085, pip, 8); R = np.stack([np.cross(N, v), N, v], 1); R = R if np.linalg.det(R) > 0 else np.stack([-R[:, 0], N, v], 1); q.merge(o, T4(np.array([0, s/2, 0]) + N*h + (u*a + v*b)*s*.25, R))
    f.merge(q, T4(c, ry(yaw)))

# ------------------------------------------------------------------ tables
def stool(x, z, m, m2, front, face): L.pouf(f, x, z, m, m2); seat(x, z, math.atan2(face[0] - x, face[1] - z), .26, 'stool', front); block(x - .25, z - .25, x + .25, z + .25)
def carrom(sx, z, cols):
    x = sx*1.56; c = at(x, 0, z); cush(f, c + [0, .40, 0], (.86, .075, .86), 'wood_d', .02, .045); bx(f, c + [0, .438, 0], (.72, .006, .72), 'top', faces='Y'); y = .444
    for a in (1, -1):
        for b in (1, -1): disc(f, c + [a*.32, y, b*.32], .042, 'ink', 12); cush(f, c + [a*.30, .185, b*.30], (.08, .37, .08), 'wood', .015, k=1)
    for a in (0, 1):
        for s in (1, -1):
            for o in (.225, .275): bx(f, c + ([0, y, s*o] if a else [s*o, y, 0]), (.42, .002, .008) if a else (.008, .002, .42), 'ink', faces='Y')
            for e in (1, -1): disc(f, c + ([e*.21, y + .004, s*.25] if a else [s*.25, y + .004, e*.21]), .025, 'red', 10)
    disc(f, c + [0, y, 0], .095, 'ink', 22, .087); disc(f, c + [0, y, 0], .030, 'red', 12); r = np.random.default_rng(5 if sx > 0 else 9); men = [(0, 0)]
    while len(men) < 14:
        u, v = r.normal(0, .12, 2)
        if max(abs(u), abs(v)) < .30 and all(math.hypot(u - a, v - b) > .052 for a, b in men): men.append((u, v))
    for i, (u, v) in enumerate(men): cyl(f, c + [u, y + .009, v], .023, .017, 'Y', 'red' if i == 0 else 'ink' if i % 2 else 'l_y', 10, .003)
    cyl(f, c + [-sx*.02, y + .010, .25], .031, .019, 'Y', 'pb', 12, .004); block(x - .43, z - .43, x + .43, z + .43); table(x, z, F + .445, .40)
    for (dx, dz), (m, m2) in zip(((0, .80), (0, -.80), (-sx*.80, 0)), cols): X, Z = x + dx, z + dz; stool(X, Z, m, m2, (sx*.40, Z) if dz == 0 else (X - sx*.60, Z), (x, z))
def football(sx, z):
    """Table football: two teams in red and blue, rods from side to side."""
    x = sx*1.46; c = at(x, 0, z); L_, W, h = 1.36, .74, .60
    for s in (1, -1): box(f, c + [0, h - .09, s*(W/2 - .025)], (L_, .20, .05), 'rasp', .012); box(f, c + [s*(L_/2 - .025), h - .09, 0], (.05, .20, W - .1), 'rasp', .012); bx(f, c + [s*(L_/2 - .055), h - .10, 0], (.012, .11, .22), 'ink', faces='xX'); bx(f, c + [0, h + .0125, s*(W/2 - .025)], (L_ - .04, .003, .022), 'sun', faces='Y')
    for i in range(8): quad(f, c + [-L_/2 + .05 + (L_ - .1)*i/8, h - .15, W/2 - .05], ((L_ - .1)/8, 0, 0), (0, 0, -(W - .1)), ('pitch', 'pitch_d')[i % 2], 1, 2)
    y = h - .147; bx(f, c + [0, y, 0], (.010, .002, W - .1), 'l_w', faces='Y'); disc(f, c + [0, y + .001, 0], .10, 'l_w', 20, .09); [bx(f, c + [s*(L_/2 - .16), y, 0], (.010, .002, .30), 'l_w', faces='Y') for s in (1, -1)]; bx(f, c + [0, h - .20, 0], (L_, .02, W), 'wood_d', faces='y')
    for a in (1, -1):
        for b in (1, -1): cush(f, c + [a*(L_/2 - .09), .21, b*(W/2 - .09)], (.09, .42, .09), 'wood', .015, k=1)
    tilt = np.random.default_rng(2)
    for i, (u, n, t) in enumerate(((-.52, 1, 0), (-.32, 2, 0), (-.11, 3, 1), (.11, 3, 0), (.32, 2, 1), (.52, 1, 1))):
        m = ('pr', 'pb')[t]; s = 1 if t else -1; cyl(f, c + [u, h - .015, s*.10], .008, W + .30, 'Z', 'steel', 6); cyl(f, c + [u, h - .015, s*(W/2 + .24)], .022, .11, 'Z', 'ink', 8, .008); R = rz(float(tilt.uniform(-14, 14)))
        for k in range(n): zz = (k - (n - 1)/2)*.19; o = c + [u, h - .015, zz]; bx(f, o + R @ [0, -.045, 0], (.028, .10, .050), m, R); bead(f, o + R @ [0, .032, 0], .026, 'skin', 7, 5)
    ell(f, c + [.03, h - .125, .09], (.021, .021, .021), 'l_w', nu=8, nv=6); block(x - L_/2, z - W/2 - .28, x + L_/2, z + W/2 + .28); table(x, z, F + h - .15, .22)
def cards(sx, z):
    """A round table for cards; one sits on dice."""
    x = sx*1.52; c = at(x, 0, z); lathe(f, [(0, .24), (.03, .24), (.06, .06), (.36, .05), (.38, .16)], c, 'Y', 'wood_d', 12, 45); cyl(f, c + [0, .40, 0], .42, .05, 'Y', 'wood', 24, .02); disc(f, c + [0, .4265, 0], .36, 'pitch', 24); block(x - .42, z - .42, x + .42, z + .42); table(x, z, F + .427, .36); y = .431
    for a0 in (0, 120, 240):
        for k in range(4): R = ry(a0 - 24 + 16*k); q = c + R @ np.array([0, y + .0035*k, .23]); bx(f, q, (.055, .002, .085), 'l_w', R, faces='Yz'); flat(f, [q + R @ np.array(v) for v in ((0, .003, -.019), (.013, .003, 0), (0, .003, .019), (-.013, .003, 0))], 'red' if (k + a0) % 2 else 'ink')
    bx(f, c + [.05, y + .015, -.03], (.055, .03, .085), 'rasp', ry(25), faces='xXYzZ'); bx(f, c + [-.05, y + .004, .0], (.055, .004, .085), 'l_w', ry(-15), faces='xXYzZ')
    for i, m in enumerate(COL): cyl(f, c + [.17*cos(i*1.57 + .5), y + .008, .17*sin(i*1.57 + .5)], .020, .012 + .006*i, 'Y', m, 8, .003)
    for (dx, dz), (m, pp, yw), nums in zip(((0, .82), (0, -.82), (-sx*.80, 0)), (('l_w', 'l_l', 12), ('rasp', 'l_w', -9), ('sun', 'l_l', 6)), ((5, 3, 6, 4, 1), (3, 2, 4, 6, 5), (6, 5, 1, 3, 4))): X, Z = x + dx, z + dz; die(at(X, 0, Z), .29, m, pp, yw, nums); seat(X, Z, math.atan2(x - X, z - Z), .29, 'stool', (sx*.40, Z) if dz == 0 else (X - sx*.55, Z)); block(X - .17, Z - .17, X + .17, Z + .17)

# ------------------------------------------------------------------ shelf, toys, scoreboard, kites
def top(c, s, m, m2, lean=0.):
    q = Part(); lathe(q, [(0, 0), (.015, .008), (.05, .045), (.085, .062)], (0, 0, 0), 'Y', m, 12, 50); lathe(q, [(.085, .062), (.105, .060)], (0, 0, 0), 'Y', m2, 12, 50); lathe(q, [(.105, .060), (.125, .035), (.13, .014), (.16, .012), (.165, 0)], (0, 0, 0), 'Y', m, 12, 50); f.merge(q, T4(np.asarray(c, float), rz(lean)*s))
def gameshelf(sx, z0, z1):
    zc, ln = (z0 + z1)/2, z0 - z1; x = sx*2.08; q = lambda a, b, c_, e: (min(a, b), c_, max(a, b), e); block(sx*1.86, z0, sx*HW, z1); r = np.random.default_rng(8)
    pbox(f, at(sx*1.90, .0, z1), at(sx*2.27, .06, z0), 'wood_d', 'xXzZ'); cush(f, at(x, .655, zc), (.43, .05, ln + .06), 'wood', .015); bx(f, at(sx*2.255, .34, zc), (.01, .60, ln), 'wood_d', faces='xX'); bx(f, at(x - sx*.004, .34, zc), (.36, .025, ln - .004), 'wood')
    for i in range(4): bx(f, at(x, .33, z1 + .02 + (ln - .04)*i/3), (.38, .62, .04), 'wood', faces='xXzZ')
    cols = ('l_r', 'l_y', 'l_b', 'l_g', 'rasp', 'teal', 'violet', 'sun', 'l_w')
    for i in range(3):
        for y in (.06, .355):
            zz = z1 + .06 + (ln - .04)/3*i; end = zz + (ln - .04)/3 - .10; k = 0
            if (i + (y > .2)) % 2:                                             # boxes lying one on another
                yy = y; w = min(.46, end - zz)
                for k in range(4): h = float(r.uniform(.045, .065)); m = cols[int(r.integers(0, 9))]; bx(f, at(x - sx*.01, yy + h/2, zz + w/2 + .04), (.30, h*.94, w - .03*k), m, faces='xXYzZ'); bx(f, at(x - sx*.1615, yy + h/2, zz + w/2 + .04), (.002, h*.45, w*.45), 'l_w' if m != 'l_w' else 'l_r', faces='x' if sx > 0 else 'X'); yy += h
            else:
                while zz < end - .05: w = float(r.uniform(.05, .10)); h = float(r.uniform(.19, .25)); m = cols[int(r.integers(0, 9))]; bx(f, at(x - sx*.01, y + h/2, zz + w/2), (.30, h, w*.95), m, faces='xXYzZ'); bx(f, at(x - sx*.1615, y + h*.62, zz + w/2), (.002, h*.22, w*.6), 'l_w' if m != 'l_w' else 'l_b', faces='x' if sx > 0 else 'X'); zz += w
    t = .68; top(at(x, t, z0 - .28), 1.5, 'l_r', 'l_y', 24); top(at(x - sx*.08, t, z0 - .58), 1.25, 'l_g', 'l_w', -20); top(at(x + sx*.05, t, z0 - .84), 1.35, 'l_b', 'l_y', 16)
    c = at(x, t, zc - .02); lathe(f, [(0, .07), (.02, .08), (.07, .14), (.10, .155), (.095, .14), (.05, .10)], c, 'Y', 'steel', 14, 60); [bead(f, c + [r_*cos(a), y_, r_*sin(a)], .034, COL[i % 4], 7, 5) for r_, y_, n in ((.095, .095, 8), (.045, .125, 4)) for i, a in enumerate(np.linspace(0, 2*PI, n, endpoint=False))]; bead(f, c + [0, .155, 0], .034, 'l_w', 7, 5)      # a bowl of marbles
    c = at(x, t, z1 + .62); lathe(f, [(0, .09), (.03, .09), (.045, .03), (.10, .02), (.13, .05), (.19, .095), (.26, .11), (.265, .095), (.20, .06)], c, 'Y', 'brass', 14, 50); [tube(f, [c + [0, .24, s*.105], c + [0, .25, s*.16], c + [0, .18, s*.15], c + [0, .15, s*.075]], .009, 'brass', 5) for s in (1, -1)]
    die(at(x + sx*.03, t, z1 + .24), .15, 'l_r', 'l_w', 30, (6, 2, 3, 5, 4)); die(at(x - sx*.08, t, z1 + .38), .11, 'l_w', 'l_l', -15, (4, 1, 2, 6, 3))
def scoreboard(z):
    """Hangs over the walk; both sides show the score."""
    y, w = 3.86, 2.10; box(f, (0, y, z), (w, .44, .06), 'ink', .025)
    for e in (1, -1):
        R = Q.facing((0, 0, e)); R_ = R[:, 0]
        for s, m, n, t in ((-1, 'l_r', '4', 'TIGERS'), (1, 'l_b', '3', 'PEACOCKS')):
            c = np.array([0, y, z + e*.0325]) + R_*s*.525; bx(f, c, (.98, .37, .003), m, faces='Z' if e > 0 else 'z'); text(f, t, c + [0, .115, e*.0035], R, .085, 'l_w')
            q = c + [0, -.055, e*.0035]; bx(f, q, (.30, .22, .003), 'l_w', faces='Z' if e > 0 else 'z'); bx(f, q + [0, 0, e*.0035], (.30, .008, .003), 'l_l', faces='Z' if e > 0 else 'z'); text(f, n, q + [0, 0, e*.0085], R, .17, 'l_l')
            for k in range(5): disc(f, c + R_*s*(.24 + .055*k) + [0, -.055, e*.0035], .017, 'l_y' if k < (2 if s < 0 else 1) else 'l_l', 8, 0, rx(90*e))
    for x in (-.8, .8): cyl(f, (x, (y + .22 + vault(x))/2, z), .012, vault(x) - y - .22, 'Y', 'ink', 6)
    for i in range(7): bead(f, (-.96 + .32*i, y + .245, z), .028, 'bulb', 7, 4)
def kite(x, y, z, s, m, m2, yaw, tilt, tail=1.):
    """A paper kite of the diamond kind, seen from below, with a tail of paper bows."""
    q = Part(); P = [(0, 0, -.5), (.46, 0, -.02), (0, 0, .5), (-.46, 0, -.02)]
    for up in (0, 1):
        A = lambda pts, m_, k: q.raw([(a, (-1)**(1 - up)*.004*k, c) for a, _, c in pts], [(0, 1 if up else -1, 0)]*len(pts), [((0, i + 1, i) if up else (0, i, i + 1)) for i in range(1, len(pts) - 1)], m_)
        A(P[:1] + P[1:], m, 1); A([(0, 0, -.5), (.23, 0, -.26), (0, 0, -.02), (-.23, 0, -.26)], m2, 2); A([(-.09, 0, .36), (.09, 0, .36), (0, 0, .5)], m2, 2); A(round3(0, .16, .10), m2, 2)
    q.raw([(-.13, -.012, .62), (.13, -.012, .62), (0, -.012, .48)], [(0, -1, 0)]*3, [(0, 1, 2)], m2); q.raw([(-.13, .012, .62), (.13, .012, .62), (0, .012, .48)], [(0, 1, 0)]*3, [(0, 2, 1)], m2)
    f.merge(q, T4((x, y, z), ry(yaw) @ rx(tilt)*s)); M = ry(yaw) @ rx(tilt); a = np.array([x, y, z]) + M @ np.array([0, 0, .60*s]); b = a + ry(yaw) @ np.array([.10, -.42*tail, .30]); C_ = curve([a, (a + b)/2 + [.05, .03, 0], b], 6); tube(f, list(C_), .005, 'l_w', 3, caps=False)
    for i in (2, 4, 6): c = C_[i]; [f.raw([c, c + [s_*.07, .035, .01], c + [s_*.07, -.035, .01]], [(0, 0, e_)]*3, [(0, 1, 2) if s_*e_ < 0 else (0, 2, 1)], (m2, m)[i//2 % 2]) for s_ in (1, -1) for e_ in (1, -1)]
def round3(x, z, r, n=10): return [(x + r*cos(a), 0, z + r*sin(a)) for a in np.linspace(0, 2*PI, n, endpoint=False)]
def reel(c, m, yaw=0.):
    """The spool a kite flyer holds."""
    q = Part(); cyl(q, (0, 0, 0), .012, .52, 'X', 'wood', 7); [cyl(q, (s*.11, 0, 0), .075, .018, 'X', 'wood', 14, .004) for s in (1, -1)]; lathe(q, [(-.10, .045), (-.05, .060), (.05, .060), (.10, .045)], (0, 0, 0), 'X', m, 12, 60); f.merge(q, T4(c, ry(yaw)))
def beanbag(x, z, yaw, m, front):
    q = Part(); lathe(q, [(0, .30), (.05, .36), (.14, .37), (.22, .31), (.27, .20), (.275, 0)], (0, 0, 0), 'Y', m, 16, 70); ell(q, (0, .34, -.20), (.27, .24, .15), m, rx(-18), nu=14, nv=8); f.merge(q, T4(at(x, 0, z), ry(yaw))); seat(x + .06*sin(math.radians(yaw)), z + .06*cos(math.radians(yaw)), math.radians(yaw), .275, 'sofa', front); block(x - .36, z - .36, x + .36, z + .36)
def bench(sx, zs, cols, pil):
    n = len(zs); zc, ln = sum(zs)/n, abs(zs[0] - zs[1])*n; cush(f, at(sx*2.0, .06, zc), (.58, .12, ln + .1), 'wood', .02, .05)
    for i, z in enumerate(zs): cush(f, at(sx*1.99, .19, z), (.60, .15, ln/n - .02), cols[i % len(cols)], .06, .09); cush(f, at(sx*2.20, .40, z), (.13, .34, ln/n - .08), pil[i % len(pil)], .06, .10, rz(-sx*9)); seat(sx*1.92, z, -sx*HP, .265, 'sofa', (sx*1.45, z))
    block(sx*1.69, zc - ln/2 - .05, sx*HW, zc + ln/2 + .05)
def ringtoss(sx, z):
    c = at(sx*1.75, 0, z); cush(f, c + [0, .04, 0], (.80, .08, .80), 'teal', .02, .08)
    for i, (u, v) in enumerate(((0, 0), (.27, .27), (-.27, .27), (.27, -.27), (-.27, -.27))): h = .46 if i == 0 else .32; cyl(f, c + [u, .08 + h/2, v], .022, h, 'Y', 'l_w', 8); bead(f, c + [u, .08 + h, v], .034, COL[i % 4], 8, 5); disc(f, c + [u, .082, v], .11, 'l_w', 14, .09)
    for i, (u, v, y, t, m) in enumerate(((0, 0, .11, 0, 'pr'), (0, 0, .15, 6, 'py'), (.27, .27, .11, -5, 'pb'), (-.27, -.27, .11, 4, 'pr'), (-.10, .33, .10, 0, 'pg'))): R = rz(t); tube(f, [c + [u, y, v] + R @ np.array([.095*cos(a), 0, .095*sin(a)]) for a in np.linspace(0, 2*PI, 15)], .016, m, 6, caps=False)
    block(sx*1.75 - .40, z - .40, sx*1.75 + .40, z + .40)
def seven(sx, z):
    """Seven stones and a ball."""
    c = at(sx*1.85, 0, z); y = 0; r = np.random.default_rng(3)
    for i in range(7): h = .055; cyl(f, c + [float(r.uniform(-.012, .012)), y + h/2, float(r.uniform(-.012, .012))], .155 - .016*i, h, 'Y', ('terracotta', 'straw')[i % 2], 10, .015); y += h
    ell(f, c + [-sx*.30, .06, -.18], (.06, .06, .06), 'pg', nu=12, nv=8); block(sx*1.85 - .37, z - .25, sx*1.85 + .16, z + .16)
def puppets(sx, z):
    """The puppet theatre: a striped booth, two puppets on strings, two benches before it. It looks towards the front."""
    x, w = sx*1.60, 1.30; c = at(x, 0, z); n = 8
    for i in range(n): a = -w/2 + w*i/n; quad(f, c + [a, 0, .16], (w/n, 0, 0), (0, .56, 0), ('rasp', 'l_y')[i % 2], 1, 3)
    cush(f, c + [0, .575, .14], (w + .08, .05, .18), 'wood', .015); pbox(f, c - [w/2, 0, .20], c + [w/2, .56, .155], 'rasp', 'xX', .4)
    for s in (1, -1): cush(f, c + [s*(w/2 - .02), 1.0, .14], (.08, .84, .08), 'wood', .015, k=1); bx(f, c + [s*(w/2 - .01), 1.0, -.03], (.02, .84, .32), 'rasp', faces='xX')
    quad(f, c + [-w/2 + .02, .56, -.19], (w - .04, 0, 0), (0, .90, 0), 'blue_d', 3, 3); quad(f, c + [w/2, 0, -.20], (-w, 0, 0), (0, 1.46, 0), 'rasp', 3, 4); box(f, c + [0, 1.45, -.02], (w + .10, .06, .42), 'wood', .02)
    for i in range(9): u = -.52 + 1.04*((i*.618) % 1); v = .85 + .5*((i*.377 + .2) % 1); s = .022; q = c + [u, v, -.187]; f.raw([q + [0, s, 0], q + [-s*.4, 0, 0], q + [0, -s, 0], q + [s*.4, 0, 0], q + [s, 0, 0], q + [0, s*.4, 0], q + [-s, 0, 0], q + [0, -s*.4, 0]], [(0, 0, 1)]*8, [(0, 1, 2), (0, 2, 3), (4, 5, 6), (4, 6, 7)], 'l_y')
    disc(f, c + [.38, 1.24, -.187], .085, 'l_y', 16, 0, rx(90)); m_ = 7
    for i in range(m_): a = -w/2 + w*i/m_; q = c + [a, 1.42, .185]; r_ = w/m_/2; V = [q, q + [2*r_, 0, 0], q + [2*r_, -.10, 0]] + [q + [r_ + r_*cos(t), -.10 - .08*sin(t), 0] for t in np.linspace(0, PI, 7)[1:-1]] + [q + [0, -.10, 0]]; f.poly(V, [list(range(len(V)))], ('l_y', 'rasp')[i % 2], 20, flip=True)
    for s in (1, -1): V = []; [V.extend([(s*(w/2 - .06) - s*(ww*t), y, .06 + .02*(1 if k % 2 else -1)) for k, t in enumerate(np.linspace(0, 1, 5))]) for y, ww in ((1.42, .30), (1.10, .16), (.80, .07), (.60, .11))]; f.poly([c + np.array(v) for v in V], [[i*5 + j, i*5 + j + 1, (i + 1)*5 + j + 1, (i + 1)*5 + j] for i in range(3) for j in range(4)], 'teal', 60, flip=s > 0)
    for u, m, m2, hat, a in ((-.20, 'l_r', 'l_y', 1, .5), (.17, 'l_g', 'rasp', 0, -.4)):
        o = c + [u, .66, .02]; lathe(f, [(0, .115), (.02, .12), (.20, .045), (.27, .055), (.30, .02)], o, 'Y', m, 12, 50); lathe(f, [(.012, .122), (.04, .113)], o, 'Y', m2, 12, 50); ell(f, o + [0, .355, 0], (.052, .062, .052), 'skin', nu=10, nv=7); [bead(f, o + [e*.02, .362, .048], .0085, 'l_l', 5, 3) for e in (1, -1)]; tube(f, [o + [-.016, .335, .048], o + [0, .328, .052], o + [.016, .335, .048]], .004, 'l_r', 4)
        if hat: lathe(f, [(.385, .058), (.405, .068), (.43, .060), (.45, .03), (.455, 0)], o, 'Y', m2, 10, 50); bead(f, o + [0, .425, .055], .014, 'l_w', 6, 4)
        else: ell(f, o + [0, .375, -.012], (.060, .060, .056), 'l_l', nu=10, nv=6, v0=.1); bead(f, o + [0, .41, -.05], .026, 'l_l', 7, 4); lathe(f, [(.30, .035), (.315, .038)], o, 'Y', 'l_y', 10, 50)
        for e in (1, -1): h = o + [e*.13, .25 + e*a*.10 + .04, .03]; tube(f, [o + [e*.04, .265, 0], o + [e*.09, .235 + e*a*.05, .02], h], [.018, .016, .013], m2, 6); bead(f, h, .016, 'skin', 6, 4); tube(f, [h, h + [-e*.03, 1.42 - .66 - .30 - e*a*.10, 0]], .0025, 'l_w', 3, caps=False)
        tube(f, [o + [0, .43, 0], o + [0, .76, 0]], .0025, 'l_w', 3, caps=False)
    lamp(c + [0, 1.35, .10], (0, -1, .2), .8); block(x - w/2 - .02, z - .24, x + w/2 + .02, z + .24)
    for i, (dz, m) in enumerate(((1.00, 'sun'), (1.68, 'teal'))):
        cush(f, c + [0, .235, dz], (1.14, .075, .30), m, .03, .07); [cush(f, c + [s*.42, .10, dz], (.07, .20, .24), 'wood', .012, k=1) for s in (1, -1)]; block(x - .57, z + dz - .15, x + .57, z + dz + .15)
        for s in (1, -1): seat(x + s*.28, z + dz, PI, .272, 'stool', (sx*.70, z + dz))

# ------------------------------------------------------------------ pictures on the end walls
def snakeboard(e, xc, yc, w):
    """Its own drawing: tiles flat, snakes and ladders laid on in relief."""
    q = Part(); box(q, (xc, F + yc, -.02), (w + .10, w + .10, .05), 'wood', .015); s = w/6; pt = lambda u, v, k=0.: np.array([xc - (u - 3)*s, F + yc + (v - 3)*s, -.049 - k])
    for i in range(6):
        for j in range(6): a, b, c, e_ = pt(i + .03, j + .03), pt(i + .97, j + .03), pt(i + .97, j + .97), pt(i + .03, j + .97); q.raw([a, b, c, e_], [(0, 0, -1)]*4, [(0, 1, 2), (0, 2, 3)], ('l_y', 'sky', 'rasp', 'pitch')[(i + 2*j + j//2) % 4] if (i + j) % 2 else 'l_w')
    for (u0, v0), (u1, v1) in (((.6, .5), (1.7, 3.6)), ((4.6, 2.4), (3.7, 5.5))):
        a, b = pt(u0, v0, .012), pt(u1, v1, .012); n = unit(np.cross(b - a, (0, 0, 1)))*s*.20; [tube(q, [a + n*k, b + n*k], .011, 'wood_d', 5) for k in (1, -1)]; m = 6
        for k in range(m): t = (k + .6)/m; o = a + (b - a)*t; tube(q, [o - n, o + n], .008, 'wood_d', 4)
    for P_, m, m2 in (([(5.4, .5), (4.5, 1.0), (5.0, 1.9), (3.6, 2.0), (3.2, 3.1), (2.5, 2.9), (2.4, 4.0)], 'l_g', 'l_y'), ([(.5, 3.2), (1.1, 3.9), (.5, 4.5), (1.3, 5.1), (2.2, 4.8), (2.9, 5.5)], 'violet', 'l_y')):
        C_ = curve([pt(u, v, .016) for u, v in P_], 22); r = np.interp(np.linspace(0, 1, len(C_)), [0, .25, .85, 1], [.004, .019, .021, .015]); tube(q, list(C_), list(r), m, 6); h = C_[-1]; ell(q, h, (.032, .032, .020), m, nu=9, nv=6); [bead(q, h + [k*.013, .010, -.019], .007, 'l_w', 5, 3) for k in (1, -1)]; [bead(q, C_[i] + [0, 0, -.016], .010, m2, 5, 3) for i in range(5, 20, 3)]
    p.merge(q, endmat(e))
def champions(e, xc, yc):
    """A slate with today's tallies: strokes in fives, a small cup for the leader."""
    q = Part(); w, h = 1.06, 1.06; box(q, (xc, F + yc, -.02), (w + .10, h + .10, .05), 'wood', .015); bx(q, (xc, F + yc, -.047), (w, h, .004), 'board', faces='z'); R_ = Q.facing((0, 0, -1)); X = lambda u, v, k=0: np.array([xc - u, F + yc + v, -.051 - k]); text(q, 'TODAY', X(0, .41), R_, .12, 'l_y'); r_ = np.random.default_rng(12)
    for i, (t, n, m) in enumerate((('CARROM', 7, 'l_w'), ('LUDO', 8, 'l_w'), ('FOOTBALL', 6, 'l_w'), ('RINGS', 4, 'l_w'))):
        v = .21 - .19*i; tw = Part(); wd = text(tw, t, (0, 0, 0), R_, .066, m); q.merge(tw, T4(X(-.46 + wd/2, v)))
        for k in range(n):
            u = .115 + .032*(k % 5) + .20*(k//5); c = X(u, v); g_ = float(r_.uniform(-.006, .006)); st = [X(u - .005 + g_, v - .045), X(u + .005 + g_, v - .045), X(u + .005 - g_, v + .045), X(u - .005 - g_, v + .045)] if k % 5 < 4 else [X(u - .150, v - .034), X(u - .144, v - .044), X(u - .010, v + .036), X(u - .016, v + .046)]
            n_ = np.cross(st[1] - st[0], st[2] - st[0])[2]; q.raw(st if n_ < 0 else st[::-1], [(0, 0, -1)]*4, [(0, 1, 2), (0, 2, 3)], 'l_y' if k % 5 == 4 else 'l_w')
    p.merge(q, endmat(e))
def target(e, xc, yc, r):
    q = Part(); cyl(q, (xc, F + yc, -.03), r + .04, .06, 'Z', 'wood_d', 28, .01)
    for k, (rr, m) in enumerate(((1., 'l_w'), (.82, 'l_b'), (.62, 'l_w'), (.42, 'l_r'), (.20, 'l_y'))): disc(q, (xc, F + yc, -.0625 - .002*k), r*rr, m, 28, 0, rx(-90))
    for u, v, m in ((.05, .06, 'pr'), (-.22, .12, 'pg'), (.15, -.26, 'pr')): o = np.array([xc + u*r*1.4, F + yc + v*r*1.4, -.07]); ell(q, o - [0, 0, .015], (.03, .03, .018), m, nu=9, nv=6); lathe(q, [(-.10, .020), (-.02, .012)], o - [0, 0, .01], 'Z', m, 8, 50)    # soft arrows that stick
    p.merge(q, endmat(e))

# ------------------------------------------------------------------ all of it
room(p, g)
for e in (1, -1): doorway(p, e)
snakeboard(1, 1.52, 1.42, 1.06); target(1, -1.52, 1.45, .46); champions(-1, -1.52, 1.42)
KITE = [(full_, m) for full_, m in (([(-1, -1), (1, -1), (1, 1), (-1, 1)], 'sky'), ([(-.95, .30), (-.55, -.10), (-.15, .30), (-.55, .86)], 'l_r'), ([(-.75, .09), (-.55, -.10), (-.35, .09), (-.55, .34)], 'l_y'), ([(.10, .52), (.45, .20), (.80, .52), (.45, .94)], 'violet'), ([(.27, .36), (.45, .20), (.63, .36), (.45, .58)], 'l_w'), ([(-1, -1), (1, -1), (1, -.62), (-1, -.46)], 'l_g'), ([(-.50, -.90), (-.10, -.90), (-.10, -.44), (-.50, -.44)], 'l_y'), ([(-.58, -.46), (-.02, -.46), (-.30, -.16)], 'terracotta'), ([(.25, -.86), (.62, -.86), (.62, -.36), (.25, -.36)], 'l_w'), ([(.20, -.36), (.67, -.36), (.67, -.28), (.20, -.28)], 'rasp'))]
picture(p, -1, 1.52, 1.42, .92, 1.06, KITE, 'KITE DAY', 'wood')
route(p, -4.9, -1); hop(11.05); L.runner(d, 7.95, LZ + LS/2 + .16); L.runner(d, LZ - LS/2 - .16, -11.55); ludo()
gameshelf(1, 10.75, 8.45); cards(-1, 9.62)
football(1, 6.60); carrom(-1, 6.55, (('sun', 'rasp'), ('teal', 'l_w'), ('rasp', 'sun'))); pendant(f, -1.56, 6.55, 2.40, 'teal', .22, 2.); pendant(f, 1.46, 6.60, 2.40, 'rasp', .22, 2.)
plant(f, 2.0, 8.05, .75, 'teal', 1); plant(f, -1.98, 4.75, .85, 'sun', 3)
scoreboard(4.0); hs = 1.5*LS/15 + 6*LS/30
for (sx, sz), m in zip(((1, 1), (-1, 1), (-1, -1), (1, -1)), ('pr', 'pg', 'py', 'pb')):
    q0 = sum((1.5*LS/15 + .006, LS/2))/2; pawn(sx*(q0 - .22), LZ + sz*(q0 + .22), m); pawn(sx*(q0 - .22), LZ + sz*(q0 - .22), m) if sx*sz > 0 else None
bench(1, (1.25, .20, -.85), ('sun', 'teal', 'sun'), ('rasp', 'l_w', 'rasp')); bench(-1, (1.25, .20, -.85), ('teal', 'sun', 'teal'), ('sun', 'rasp', 'sun')); die(at(1.88, 0, 3.05), .46, 'l_w', 'l_l', 18, (6, 5, 4, 2, 3)); block(1.60, 2.78, 2.16, 3.32); die(at(-1.95, 0, 2.95), .34, 'l_r', 'l_w', -24, (3, 6, 2, 1, 5)); block(-2.17, 2.73, -1.73, 3.17)
carrom(1, -4.60, (('teal', 'l_w'), ('sun', 'rasp'), ('rasp', 'l_w'))); pendant(f, 1.56, -4.60, 2.40, 'sun', .22, 2.)
beanbag(-1.72, -3.20, 100, 'rasp', (-1.05, -3.30)); beanbag(-1.72, -4.25, 80, 'sun', (-1.05, -4.25))
c = at(-2.02, 0, -5.55); cush(f, c + [0, .47, 0], (.46, .05, 1.34), 'wood', .015, .05); pbox(f, c + [-.19, 0, -.63], c + [.19, .45, .63], 'teal', 'xXzZ', .4); [(bx(f, c + [.192, .33 - .20*k, -.42 + .42*i], (.006, .165, .36), 'sun' if (i + k) % 2 else 'l_w', faces='X'), bead(f, c + [.20, .33 - .20*k, -.42 + .42*i], .018, 'rasp', 6, 4)) for i in range(3) for k in range(2)]; block(-2.23, -6.20, -1.81, -4.90); reel(c + [0, .575, .40], 'rasp', 78); reel(c + [-.05, .575, .08], 'l_b', 100); reel(c + [.04, .575, -.22], 'l_y', 85)      # kite things
for k, m in enumerate(('l_r', 'l_y', 'violet')): V = [c + [-.10 + .03*k + v*.34*math.sin(.25), .50 + u, -.44 + w] for u, w, v in ((0, 0, 1), (.27, .26, .5), (.56, 0, 0), (.27, -.26, .5))]; f.poly(V, [[0, 1, 2, 3]], m, 20, flip=True); f.poly(V, [[0, 1, 2, 3]], m, 20)
ringtoss(1, -7.35); seven(1, -9.0); plant(f, 1.95, -10.55, 1.1, 'sun', 2); puppets(-1, -10.70)
for x, y, z, s, m, m2, yw, t, tl in ((-.95, 4.08, 9.3, .78, 'l_r', 'l_y', 25, 28, 1), (.62, 4.12, 7.6, .80, 'l_b', 'l_w', 160, 26, .8), (-1.05, 4.06, 5.9, .74, 'l_y', 'rasp', 150, 24, .7), (1.05, 4.06, 2.6, .76, 'violet', 'l_y', 25, 26, .7), (-.60, 4.14, .9, .80, 'l_g', 'l_w', 20, 28, .8), (.50, 4.14, -1.4, .80, 'l_r', 'l_w', 200, 26, .8), (-.55, 4.14, -3.6, .84, 'l_b', 'l_y', 155, 28, .9), (.62, 4.12, -6.0, .80, 'rasp', 'l_y', 30, 26, .8), (-.50, 4.14, -8.2, .80, 'l_y', 'l_b', 205, 28, .8)): kite(x, y, z, s, m, m2, yw, t, tl)
spots = dict(arrive=[0, 7.3, PI], front=[0, 10.6, PI], rear=[0, -10.4, 0], dance=[0, LZ, 0], ludo=[0, LZ, 0], counter=[1.46, 5.65, 0], football=[1.46, 5.65, 0], football2=[1.46, 7.52, PI], toss=[.55, -7.35, HP], pantry=[1.60, 9.6, HP], tt=[-.75, -7.4, PI])
if __name__ == '__main__': finish(p, f, d, g, spots, home=[6, 7, 8, 9, 10, 11, 12, 13])
