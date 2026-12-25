"""LINE 508 - generates public/models/car_seats.glb: window seats, coach 3 of the party train. Turquoise, marigold and coral; the coach that feels like a train.

Run:  blender -b -P assets/src/car_seats.py [-- --draft] [--out /path/x.glb]

From the front (z in metres), +X | -X:
  11.9           end wall with travel posters
  10.4 -  5.3    luggage stand, a bicycle | a ledge with the map of the line, coats and umbrellas, cricket things
   4.9 - -4.9    six rows 2 + 2: two bays of facing seats with a table (z = 3.3 and -3.3), two rows behind them with fold tables, bags between the backs in the middle;
                 racks with bags over the windows, curtains
  -5.3 - -10.4   luggage stand with a sleeping puppy, water pots | the chai trolley, papers and fruit
Drawn by us; the places on the posters are invented views.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
from carkit import *
start('seats', seat_y=[0xf9b52a, .06], seat_c=[0xe8583f, .06], shell=[0xf5efe0, .25], back=[0x1b8fa3, .2], cloth=[0xfffaf0, .02], sill=[0xf4b733, .15], wall=[0xf7eed8, .05], curt=[0xf6b93c, .03], curt_b=[0xd9482f, .03], sky=[0x9fd8e0, 0], sea=[0x1d86a0, 0], sand=[0xf0cf8a, 0], dune=[0xe0a050, 0], snow=[0xfdfaf2, 0], rock=[0x5b6fa0, 0], tea=[0x4f9a4c, 0], tea_d=[0x2f7440, 0], sun=[0xf7772e, 0], pup=[0xd8a468, .05], pup_w=[0xfaf0de, .05], pup_d=[0x8a5a34, .05], mango=[0xf7a823, .15], bike=[0xd6402f, .35], straw=[0xd8b06a, .05], canvas=[0x6d7a4a, .05], leather=[0x9a5a30, .15])
p, f, d, g = Part(), Part(), Part(), Part(); rng = np.random.default_rng(3)

# ------------------------------------------------------------------ the seats
X2 = (1.10, 1.83)
def carseat(col, table_=''):
    """One seat, hip at the origin, looking to +z. table_: '' none, 'up' folded away, 'down' open (it belongs to whoever sits behind)."""
    q = Part(); T = rx(-9); cush(q, (0, .19, .03), (.64, .15, .58), col, .065, .10); cush(q, (0, .55, -.29), (.63, .70, .13), col, .06, .12, T, n=2)
    cc = np.array([0, .775, -.322]); cush(q, cc, (.46, .30, .158), 'cloth', .05, .07, T, n=1); b = lambda y: -.29 - (y - .55)*.158                                                            # the head cloth hangs over the back
    for u in (-.12, 0, .12): c = cc + T @ np.array([u, -.085, .0822]); q.poly([c + T @ v for v in (np.array([0, -.026, 0]), np.array([.026, 0, 0]), np.array([0, .026, 0]), np.array([-.026, 0, 0]))], [[0, 1, 2, 3]], col, 20)
    bx(q, (0, .50, b(.50) - .062), (.57, .52, .014), 'back', T, faces='xXyYz')
    if table_ == 'up': bx(q, (0, .52, b(.52) - .083), (.46, .24, .016), 'rib', T, faces='xXyYz'); bx(q, (0, .655, b(.655) - .083), (.06, .02, .02), 'steel', T)
    if table_ == 'down': box(q, (0, .445, b(.45) - .24), (.48, .024, .30), 'rib', .008); [bx(q, (s*.20, .40, b(.4) - .13), (.02, .02, .16), 'steel', rx(28)) for s in (1, -1)]
    return q
def row(sx, z, ahead, col, tables=('', '')):
    """Two seats on the side sx, ahead: +1 looks to the front."""
    yaw = 0 if ahead > 0 else 180
    for i, x in enumerate(X2): put(f, carseat(col, tables[i]), sx*x, z, yaw); seat(sx*x, z + ahead*.09, 0 if ahead > 0 else PI, .265, 'booth', (sx*.53, z + ahead*.14))
    for i, x in enumerate((.735, 1.465, 2.19)): bx(f, at(sx*x, .24, z - ahead*.03), (.055, .30, .10), 'steel', faces='xXzZ'); box(f, at(sx*x, .40, z + ahead*.04), (.075, .05, .44), 'rib', .016)
    pbox(f, at(sx*.80, .0, z - .20), at(sx*2.16, .115, z + .20), 'shell', 'xXzZ', .7); block(sx*.68, z - ahead*(.70 if 'down' in tables else .46), sx*HW, z + ahead*.36)
def bay(sx, z):
    """A table between two rows that face each other."""
    cush(f, at(sx*1.53, .435, z), (1.36, .045, .56), 'top', .018, .10, n=3); cush(f, at(sx*1.53, .405, z), (1.30, .03, .50), 'rib', .01, .09, n=2, k=1); lathe(f, [(0, .20), (.03, .20), (.06, .06), (.36, .05), (.40, .14)], at(sx*1.55, 0, z), 'Y', 'steel', 12, 45); block(sx*.85, z - .28, sx*2.22, z + .28); table(sx*1.50, z, F + .458, .26)
def tiffin(c):
    c = np.asarray(c, float)
    for i in range(3): lathe(f, [(i*.066, .062), (i*.066 + .056, .062), (i*.066 + .062, .066), (i*.066 + .066, .060)], c, 'Y', 'steel', 12, 50)
    lathe(f, [(.198, .060), (.215, .045), (.222, 0)], c, 'Y', 'steel', 12, 60); tube(f, [c + [0, .02, .068], c + [0, .24, .068], c + [0, .265, .03], c + [0, .265, -.03], c + [0, .24, -.068], c + [0, .02, -.068]], .007, 'brass', 4)
def fruit(c, m, r=.036): ell(f, np.asarray(c, float) + [0, r, 0], (r, r, r), m, nu=8, nv=5)
def cards(c, yaw):
    for k in range(5): a = -36 + 18*k; R = ry(yaw + a); bx(f, np.asarray(c, float) + R @ [0, .003 + .0045*k, -.05], (.052, .002, .08), 'paper', R, faces='xXYzZ'); q = np.asarray(c, float) + R @ [0, .0062 + .0045*k, -.05]; flat(f, [q + R @ v for v in ([0, 0, -.018], [.012, 0, 0], [0, 0, .018], [-.012, 0, 0])], 'red' if k % 2 else 'ink')

# ------------------------------------------------------------------ racks, bags, curtains
def rack(sx, z0, z1):
    y, xa, xb = F + 2.36, 1.80, 2.24
    for x in (xa, xa + .15, xa + .30): cyl(f, (sx*x, y, (z0 + z1)/2), .014, z0 - z1, 'Z', 'steel', 6)
    tube(f, [(sx*(xa - .02), y + .13, z0), (sx*(xa - .02), y + .13, z1)], .016, 'rib', 6)
    n = round((z0 - z1)/1.65)
    for i in range(n + 1):
        z = z0 - (z0 - z1)*i/n; tube(f, [(sx*2.27, y - .16, z), (sx*2.12, y - .03, z), (sx*xa, y - .02, z), (sx*(xa - .02), y + .13, z)], .014, 'rib', 5)
        if i < n: zz = z - (z0 - z1)/n/2; lathe(f, [(0, .05), (.02, .055)], (sx*1.95, y - .035, zz), 'Y', 'steel', 10, 50); disc(f, (sx*1.95, y - .036, zz), .05, 'lamp', 10, 0, rx(180)); lamp((sx*1.95, y - .06, zz), (-sx*.25, -1, 0), .55)
    return y + .016
def bags(sx, y, items):
    for z, kind, m, k in items:
        c = np.array([sx*2.02, y, z])
        if kind == 'case': suitcase(f, c + [0, .13*k, 0], (.34, .26*k, .52*k), m)
        elif kind == 'roll': lathe(f, [(-.29*k, 0), (-.29*k, .10*k), (-.26*k, .135*k), (.26*k, .135*k), (.29*k, .10*k), (.29*k, 0)], c + [0, .135*k, 0], 'Z', m, 12, 50); [lathe(f, [(s*.15 - .02, .139*k), (s*.15 + .02, .139*k)], c + [0, .135*k, 0], 'Z', 'leather', 12, 50) for s in (1, -1)]
        elif kind == 'pack': box(f, c + [0, .15*k, 0], (.32, .30*k, .34), m, .08); box(f, c + [-sx*.15, .11*k, 0], (.08, .15*k, .24), m, .03)
        elif kind == 'basket': lathe(f, [(0, .13), (.10, .17), (.17, .175), (.17, .15)], c, 'Y', 'straw', 12, 50); [fruit(c + [.07*cos(a), .12, .07*sin(a)], 'mango', .05) for a in (0, 2.1, 4.2)]; fruit(c + [0, .17, 0], 'mango', .05)
        elif kind == 'hat': lathe(f, [(.0, .17), (.012, .17), (.02, .09), (.09, .08), (.11, .05), (.115, 0)], c, 'Y', 'straw', 14, 50); lathe(f, [(.022, .092), (.045, .089)], c, 'Y', 'seat_c', 14, 50)
        elif kind == 'box': box(f, c + [0, .10*k, 0], (.30, .20*k, .36*k), m, .01); bx(f, c + [0, .10*k, 0], (.306, .206*k, .03), 'red', faces='xXYy')
def curtain(sx, z, side):
    """A gathered curtain at one edge of a window, tied back. side: +1 at the front edge."""
    ys = (F + 2.36, F + 1.75, F + 1.12, F + .72); w = (.36, .30, .10, .24); n = 7; V = []; x0 = 2.225
    for y, ww in zip(ys, w):
        for i in range(n): t = i/(n - 1); V.append((sx*(x0 - .022 - .022*(1 if i % 2 else -1)*(.4 if ww < .15 else 1)), y, z - side*(ww*t)))
    fl = (sx*side) > 0
    for a, b, m in ((0, 3, 'curt'),): F_ = [[i*n + j, i*n + j + 1, (i + 1)*n + j + 1, (i + 1)*n + j] for i in range(a, b) for j in range(n - 1)]; f.poly(V, F_, m, 70, flip=not fl)
    c = np.array([sx*(x0 - .022), F + 1.12, z - side*.05]); box(f, c, (.10, .05, .13), 'curt_b', .015)
def rod(sx, z0, z1): cyl(f, (sx*2.215, F + 2.375, (z0 + z1)/2), .014, z0 - z1, 'Z', 'brass', 6)

# ------------------------------------------------------------------ at the two ends
def stand(sx, z0, z1):
    """Luggage stand on the floor, two boards high."""
    zc, ln = (z0 + z1)/2, z0 - z1; block(sx*1.58, z0 + .03, sx*HW, z1 - .03)
    for y in (.09, .72): cush(f, at(sx*1.93, y, zc), (.68, .05, ln), 'rib', .015)
    for z in (z0 - .03, z1 + .03):
        for x in (1.63, 2.23): cyl(f, at(sx*x, .56, z), .02, 1.12, 'Y', 'steel', 8)
        tube(f, [at(sx*1.63, 1.12, z), at(sx*2.23, 1.12, z)], .02, 'steel', 6); tube(f, [at(sx*1.63, .40, z), at(sx*2.23, .40, z)], .014, 'steel', 6)
    return sx*1.93
def trunk(c, m='trunk', ln=.72):
    box(f, np.asarray(c, float) + [0, .16, 0], (.48, .32, ln), m, .025)
    for z in (-.28*ln, .28*ln): bx(f, np.asarray(c, float) + [0, .16, z], (.49, .33, .045), 'steel', faces='xXY')
def puppy(c, yaw):
    q = Part(); ell(q, (0, .085, 0), (.17, .085, .115), 'pup', nu=14, nv=8); ell(q, (-.09, .085, .01), (.095, .088, .105), 'pup', nu=10, nv=6); ell(q, (.04, .095, 0), (.10, .082, .112), 'pup_w', nu=10, nv=6); h = np.array([.18, .085, .06]); ell(q, h, (.075, .066, .070), 'pup', nu=12, nv=8); ell(q, h + [.062, -.022, .018], (.045, .032, .036), 'pup_w', nu=10, nv=6); ell(q, h + [.104, -.010, .024], (.013, .011, .014), 'ink', nu=6, nv=4)
    for e in (1, -1): ell(q, h + [-.012, -.004, e*.066], (.036, .056, .016), 'pup_d', rz(12), nu=8, nv=5); tube(q, [h + [.050, .022, e*.024 + .012], h + [.056, .016, e*.034 + .012], h + [.050, .018, e*.046 + .012]], .0035, 'ink', 4)
    for z in (-.02, .10): tube(q, [(.05, .035, z), (.15, .025, z + .02), (.235, .022, z + .025)], [.032, .026, .024], 'pup_w', 6)
    tube(q, curve([(-.17, .07, 0), (-.215, .06, .06), (-.19, .05, .13), (-.12, .045, .15)], 7), [.026, .024, .022, .020, .018, .016, .013, .010], 'pup', 6); p_ = T4(c, ry(yaw)); f.merge(q, p_)
def bicycle(sx, z, yaw=90):
    """Leans on the wall under the window; drawn along its own +x."""
    q = Part(); R = .235; w = [np.array([-.40, R, 0]), np.array([.40, R, 0])]; ring = lambda c, r, t, m, n=16: tube(q, [c + [r*cos(a), r*sin(a), 0] for a in np.linspace(0, 2*PI, n + 1)], t, m, 5, caps=False)
    for c in w:
        ring(c, R - .018, .018, 'rubber'); cyl(q, c, .022, .07, 'Z', 'steel', 8)
        for k in range(5): a = PI*k/5; tube(q, [c + [(R - .03)*cos(a), (R - .03)*sin(a), 0], c - [(R - .03)*cos(a), (R - .03)*sin(a), 0]], .0035, 'steel', 3, caps=False)
    bb, st, hd, sd = np.array([-.03, .20, 0]), np.array([-.13, .52, 0]), np.array([.28, .56, 0]), np.array([-.15, .60, 0])
    for a, b, r in ((bb, st, .015), (bb, hd - [0, .06, 0], .016), (st, hd, .015), (w[0], bb, .011), (w[0], st, .011), (w[1], hd, .014), (hd, hd + [-.03, .12, 0], .013), (st, sd, .012)): tube(q, [a, b], r, 'bike' if r > .0125 or r < .012 else 'steel', 6)
    h = hd + [-.03, .12, 0]; tube(q, curve([h + [-.10, -.01, .19], h + [-.01, .02, .12], h, h + [-.01, .02, -.12], h + [-.10, -.01, -.19]], 10), .011, 'steel', 6); [cyl(q, h + [-.11, -.012, s*.19], .016, .07, 'X', 'ink', 7) for s in (1, -1)]
    cush(q, sd + [0, .025, 0], (.20, .05, .12), 'leather', .02, .05); cyl(q, bb, .06, .012, 'Z', 'steel', 14); c = hd + [.13, .01, 0]; pbox(q, c - [.09, .08, .12], c + [.09, .08, .12], 'straw', 'xXyzZ', 9); bx(q, c + [0, .06, 0], (.17, .01, .23), 'leaf', faces='Y')
    for k in range(9): bead(q, c + [-.06 + .06*(k % 3), .085 + .015*(k % 2), -.08 + .08*(k//3)], .034, ('mango', 'pink', 'cloth')[k % 3], 6, 4)
    ring(w[0], R + .02, .008, 'bike', 9) if False else None; f.merge(q, T4(at(sx*2.04, 0, z), ry(yaw) @ rx(-sx*9 if yaw > 0 else sx*9))); block(sx*1.80, z - .66, sx*HW, z + .66)
def ledge(sx, z0, z1):
    """The map of the line under the window, for all to lean over."""
    zc, ln = (z0 + z1)/2, z0 - z1; x = sx*2.02; cush(f, at(x, .585, zc), (.54, .05, ln), 'top', .02, .08); cush(f, at(x, .545, zc), (.48, .035, ln - .08), 'rib', .01, .07, k=1); block(sx*1.74, z0 + .01, sx*HW, z1 - .01); table(x, zc, F + .61, .24)
    for z in (z0 - .22, z1 + .22): cush(f, at(sx*2.06, .27, z), (.34, .54, .07), 'rib', .02)
    y = F + .6125; q = lambda u, v, k: (x - sx*(-.20 + .40*v), y + .0021*k, z0 - .22 - (ln - .44)*u)                                       # u along the line, v towards the wall
    def patch(pts, m, k): flat(f, [q(u, v, k) for u, v in pts], m)
    patch([(0, 0), (1, 0), (1, 1), (0, 1)], 'paper', 0); patch([(.02, .72), (.98, .50), (.98, .97), (.02, .97)], 'sky', 1); patch([(.02, .04), (.30, .04), (.18, .30), (.02, .34)], 'tea', 1); patch([(.62, .04), (.98, .04), (.98, .22), (.74, .20)], 'sand', 1); L_ = [(.05, .52), (.20, .46), (.36, .50), (.52, .40), (.70, .42), (.84, .32), (.95, .34)]
    for a, b in zip(L_[:-1], L_[1:]): patch([(a[0], a[1] - .025), (b[0], b[1] - .025), (b[0], b[1] + .025), (a[0], a[1] + .025)], 'seat_c', 2)
    for u, v in L_: disc(f, q(u, v, 3), .022, 'ink', 8); disc(f, q(u, v, 4), .012, 'paper', 8)
    for s in (1, -1): cyl(f, (x + sx*.06 + s*.035, y + .036, z1 + .42), .034, .14, 'Z', 'ink', 9, .012); cyl(f, (x + sx*.06 + s*.030, y + .036, z1 + .53), .022, .08, 'Z', 'steel', 8, .006)
    glass(f, (x - sx*.12, y, z0 - .14)); cyl(f, (x + sx*.12, y + .012, z0 - .55), .055, .022, 'Y', 'brass', 14, .006); disc(f, (x + sx*.12, y + .0245, z0 - .55), .044, 'paper', 14); flat(f, [(x + sx*.12 - .006, y + .0262, z0 - .55), (x + sx*.12, y + .0262, z0 - .59), (x + sx*.12 + .006, y + .0262, z0 - .55)], 'red')
def coats(sx, z0, z1):
    """Coats, a scarf and umbrellas on hooks at the pillar; a stand with cricket things below."""
    z = (z0 + z1)/2; bx(f, at(sx*2.17, 1.42, z), (.05, .09, .62), 'rib', faces='xXyYzZ')
    for dz, m, ln, w in ((.20, 'seat_y', .62, .24), (-.05, 'blue', .72, .26), (-.26, 'curt_b', .52, .12)):
        c = at(sx*2.09, 1.40, z + dz); L_ = [[(c[0] - sx*(dd*.5) + sx*.03 + dd/2*cos(a), c[1] - h, c[2] + ww/2*sin(a)) for a in np.linspace(0, 2*PI, 8, endpoint=False)] for h, ww, dd in ((-.01, .05, .05), (.06, w*.8, .10), (ln*.55, w, .13), (ln, w*1.10, .15))]; Q.oloft(f, L_, m, 60)
    c = at(sx*2.0, 0, z - .56); lathe(f, [(0, .13), (.30, .15), (.31, .15), (.31, .13), (.02, .11)], c, 'Y', 'brass', 14, 50); block(sx*1.80, z - .76, sx*HW, z + .36)
    for a, m in ((.3, 'teal'), (2.6, 'pink')): b = c + [.05*cos(a), .10, .05*sin(a)]; e = b + [.05*cos(a), .62, .05*sin(a)]; tube(f, [b, b + (e - b)*.3, b + (e - b)*.85, b + (e - b)*.9], [.012, .036, .022, .008], m, 7); tube(f, curve([b + (e - b)*.88, e, e + [.03*cos(a + 1), .03, .03*sin(a + 1)], e + [.055*cos(a + 1), .0, .055*sin(a + 1)]], 6), .009, 'rib', 5)
    b = c + [-sx*.04, .08, -.03]; R = rz(sx*6); box(f, b + [0, .22, 0], (.035, .42, .10), 'straw', .012, R); cyl(f, b + R @ np.array([0, .52, 0]), .014, .22, 'Y', 'red', 7); ell(f, at(sx*1.72 + sx*.12, .036, z - .10), (.036, .036, .036), 'red', nu=8, nv=6)
def trolley(sx, z):
    """The chai trolley: urn, glasses, samosas, fruit."""
    x = sx*1.72; c = at(x, 0, z); block(x - .27, z - .50, x + .27, z + .50); table(x, z, F + .60, .24)
    for y, m in ((.18, 'panel'), (.585, 'top')): cush(f, c + [0, y, 0], (.50, .045, .92), m, .018, .05)
    for a in (1, -1):
        for b in (1, -1): cyl(f, c + [a*.20, .38, b*.41], .014, .40, 'Y', 'steel', 7); lathe(f, [(-.018, 0), (-.018, .05), (-.012, .06), (.012, .06), (.018, .05), (.018, 0)], c + [a*.21, .06, b*.38], 'X', 'ink', 12, 50)
    tube(f, [c + [-.20, .60, .45], c + [-.20, .74, .54], c + [.20, .74, .54], c + [.20, .60, .45]], .014, 'steel', 7); n = 6
    for s in (1, -1):
        for i in range(n): a, b = -.44 + .88*i/n, -.44 + .88*(i + 1)/n; V = [(x + s*.252, F + .60, z + a), (x + s*.252, F + .60, z + b), (x + s*.254, F + .50, z + (a + b)/2)]; f.poly(V, [[0, 1, 2]], ('seat_y', 'seat_c')[i % 2], 20, flip=s > 0)
    t = F + .609; u = np.array([x, t, z + .28]); lathe(f, [(0, .13), (.035, .14), (.05, .125), (.30, .125), (.33, .10), (.36, .04), (.38, .015), (.40, .022), (.42, 0)], u, 'Y', 'brass', 14, 50); lathe(f, [(.17, .127), (.21, .127)], u, 'Y', 'red', 14, 50); tube(f, [u + [-sx*.12, .08, 0], u + [-sx*.18, .08, 0], u + [-sx*.185, .045, 0]], .013, 'steel', 6)
    box(f, (x, t + .008, z + .02), (.34, .016, .22), 'steel', .005); [glass(f, (x - .11 + .11*(i % 3), t + .016, z - .03 + .10*(i//3)), .095, .038) for i in range(6)]
    q = np.array([x, t, z - .27]); lathe(f, [(0, 0), (0, .13), (.03, .165), (.022, .15), (.012, 0)], q, 'Y', 'steel', 14, 40)
    for r, y, n_ in ((.09, .014, 5), (.04, .068, 3)): [samosa(f, q + [r*cos(2*PI*i/n_), y, r*sin(2*PI*i/n_)], .058, i*1.3) for i in range(n_)]
    q = c + [0, .205, 0]; trunkless = [fruit(q + [-.12 + .12*(i % 3), 0, -.30 + .11*(i//3)], ('mango', 'mango', 'seat_c')[i % 3], .05) for i in range(9)]; box(f, q + [0, .09, .22], (.34, .18, .28), 'straw', .01)
    lamp(c + [0, 1.6, 0], (0, -1, 0), .8)
def pots(sx, z):
    """Cool water: two clay pots on a stand, a ladle, steel glasses."""
    x = sx*2.02; cush(f, at(x, .17, z), (.42, .34, .86), 'rib', .02, .05); block(sx*1.78, z - .45, sx*HW, z + .45)
    for dz, m in ((.21, 'terracotta'), (-.21, 'terracotta')): c = at(x, .34, z + dz); lathe(f, [(0, 0), (0, .08), (.05, .15), (.14, .18), (.23, .135), (.27, .08), (.30, .09), (.31, .065)], c, 'Y', m, 14, 60); lathe(f, [(.302, .095), (.318, .095), (.332, .02), (.352, .02), (.358, 0)], c, 'Y', 'brass', 12, 50); [flat(f, []) for _ in ()]; [bead(f, c + [.176*cos(a), .15, .176*sin(a)], .013, 'cream', 5, 3) for a in np.linspace(0, 2*PI, 14, endpoint=False)]
def paperstand(sx, z):
    x = sx*2.02; block(sx*1.80, z - .40, sx*HW, z + .40)
    for s in (1, -1): cush(f, at(x, .42, z + s*.37), (.40, .84, .04), 'rib', .012, k=1)
    for i, y in enumerate((.14, .40, .66)):
        c = at(x + sx*(.08 - .04*i)*0, y, z); R = rz(sx*24); bx(f, c, (.36, .02, .72), 'rib', R, faces='xXyY')
        for k in range(4): m = ('paper', 'seat_y', 'paper', 'sky', 'pink', 'paper', 'seat_c', 'paper', 'teal', 'paper', 'mango', 'paper')[i*4 + k]; q = c + R @ np.array([-sx*.01, .022, -.265 + .177*k]); bx(f, q, (.26, .022, .155), m, R, faces='xXYzZ'); u = q + R @ np.array([-sx*.06*-1, .0125, 0]); bx(f, u, (.05, .002, .12), 'ink' if m == 'paper' else 'paper', R, faces='Y')

# ------------------------------------------------------------------ travel posters
HIL = lambda x0, x1, y0, y1, n, a, b, w: [[(xa, -1), (xb, -1), (xb, y0 + (y1 - y0)*(.5 + .5*sin(a + b*xb))), (xa, y0 + (y1 - y0)*(.5 + .5*sin(a + b*xa)))] for xa, xb in zip(np.linspace(x0, x1, n + 1)[:-1], np.linspace(x0, x1, n + 1)[1:])]
full = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
SEA = [(full, 'sky'), (round_(.35, .42, .30, 16, .8), 'sun'), ([(-1, -1), (1, -1), (1, .18), (-1, .18)], 'sea'), ([(-.62, -.02), (.12, -.02), (0, -.20), (-.48, -.20)], 'curt_b'), ([(-.28, 0), (-.28, .68), (.16, .06)], 'snow'), ([(-.33, .02), (-.33, .56), (-.62, .06)], 'seat_y'), ([(-1, -1), (1, -1), (1, -.62), (.1, -.48), (-1, -.70)], 'sand')]
PEAK = [(full, 'sky'), ([(-1, -1), (.1, -1), (.1, -.2), (-.42, .62), (-1, -.1)], 'rock'), ([(-.42, .62), (-.66, .27), (-.46, .32), (-.34, .22), (-.18, .24)], 'snow'), ([(-.35, -1), (1, -1), (1, .05), (.45, .82), (-.3, -.3)], 'sea'), ([(.45, .82), (.20, .43), (.36, .50), (.52, .36), (.72, .45)], 'snow')] + [(q, 'tea_d') for q in HIL(-1, 1, -.75, -.35, 8, 0, 5, 0)] + [(q, 'tea') for q in HIL(-1, 1, -.95, -.62, 8, 2, 4, 0)]
DUNE = [(full, 'mural_sky'), (round_(-.30, .36, .30, 16, .8), 'sun'), ([(-1, -1), (1, -1), (1, .22), (.3, .02), (-1, -.12)], 'dune'), ([(-1, -1), (1, -1), (1, -.38), (.2, -.60), (-1, -.20)], 'sand'), ([(.42, .10), (.50, .10), (.48, .62), (.44, .62)], 'leather')] + [([(.46, .62), (.46 + .30*cos(a), .62 + .20*sin(a) - .04), (.46 + .22*cos(a + .35), .62 + .16*sin(a + .35))], 'tea_d') for a in (-.35, .35, 1.1, 1.9, 2.7, 3.4)]
TEA = [(full, 'mural_sky'), (round_(.4, .5, .22, 14, .8), 'seat_y')] + [(q, 'rock') for q in HIL(-1, 1, .0, .45, 8, 1, 3, 0)] + [(q, m) for y, a, m in ((.02, 0, 'tea_d'), (-.24, 2, 'tea'), (-.50, 4, 'tea_d'), (-.74, 1, 'tea')) for q in HIL(-1, 1, y - .16, y + .10, 8, a, 4, 0)] + [([(-.62, -.10), (-.16, -.10), (-.16, .16), (-.62, .16)], 'snow'), ([(-.70, .14), (-.08, .14), (-.39, .42)], 'curt_b')]

# ------------------------------------------------------------------ all of it
room(p, g)
for e in (1, -1): doorway(p, e)
for e, L_ in ((1, ((1.50, SEA, 'THE SEA'), (-1.50, PEAK, 'THE HILLS'))), (-1, ((1.50, DUNE, 'THE DUNES'), (-1.50, TEA, 'TEA GARDENS')))):
    for x, sh, t in L_: picture(p, e, x, 1.40, .84, 1.14, sh, t)
route(p, 6.6, -1); L.runner(d, 11.55, -11.55)
for s in (1, -1):
    row(s, 4.38, -1, 'seat_y'); row(s, 2.22, 1, 'seat_c', ('up', 'down') if s > 0 else ('down', 'up')); row(s, .92, 1, 'seat_y'); row(s, -.92, -1, 'seat_c'); row(s, -2.22, -1, 'seat_y', ('down', 'up') if s > 0 else ('up', 'up')); row(s, -4.38, 1, 'seat_c'); bay(s, 3.30); bay(s, -3.30)
    y = rack(s, 5.10, -5.10); [curtain(s, z + e*1.50, e) for z in WINZ for e in (1, -1)]; [rod(s, z + 1.50, z - 1.50) for z in WINZ]
bags(1, F + 2.376, ((4.5, 'case', 'pink', 1.), (3.55, 'roll', 'canvas', 1.), (2.7, 'pack', 'blue', 1.), (1.75, 'case', 'seat_y', 1.05), (.85, 'basket', '', 1), (-.1, 'case', 'teal', 1.1), (-1.0, 'pack', 'seat_c', .95), (-2.0, 'roll', 'blue', 1.), (-3.0, 'box', 'straw', 1.1), (-3.8, 'hat', '', 1), (-4.5, 'case', 'curt_b', 1.)))
bags(-1, F + 2.376, ((4.6, 'pack', 'teal', 1.), (3.8, 'case', 'leather', 1.05), (2.9, 'hat', '', 1), (2.1, 'roll', 'seat_c', 1.), (1.1, 'case', 'blue', 1.), (.2, 'box', 'straw', 1.), (-.7, 'pack', 'pink', 1.), (-1.6, 'case', 'canvas', 1.1), (-2.6, 'basket', '', 1), (-3.5, 'roll', 'teal', 1.), (-4.5, 'case', 'seat_y', 1.)))
t = F + .458                                                                 # on the tables
tiffin((1.95, t, 3.38)); glass(f, (1.30, t, 3.16)); glass(f, (1.12, t, 3.44)); [fruit((1.62 + .07*cos(a), t, 3.26 + .07*sin(a)), 'mango', .042) for a in (0, 2.1, 4.2)]
cards((-1.25, t, 3.42), 200); cards((-1.55, t, 3.12), 15); bx(f, (-1.42, t + .012, 3.28), (.055, .024, .08), 'red', ry(20), faces='xXYzZ'); glass(f, (-1.98, t, 3.40)); L.plate(f, (-1.86, t, 3.14), 3)
glass(f, (1.95, t, -3.18)); openbook(f, (1.35, t, -3.22), 12); bx(f, (1.75, t + .02, -3.42), (.15, .04, .10), 'teal', faces='xXYzZ'); cyl(f, (1.71, t + .05, -3.42), .022, .025, 'Y', 'ink', 9); cyl(f, (1.75, t + .02, -3.36), .030, .05, 'Z', 'ink', 10)
tiffin((-1.98, t, -3.36)); L.plate(f, (-1.55, t, -3.22), 3); glass(f, (-1.20, t, -3.42)); glass(f, (-1.25, t, -3.14)); [fruit((-1.80 + .08*i, t, -3.10), 'seat_c', .036) for i in range(2)]
for s in (1, -1):                                                              # between the backs in the middle
    block(s*1.02, -.44, s*HW, .44)
suitcase(f, at(1.95, .28, 0), (.50, .54, .30), 'pink'); suitcase(f, at(1.40, .22, .02), (.44, .42, .26), 'teal'); duffel(f, at(1.45, .53, .02), .46, .10, 'canvas', 'X'); trunk(at(-1.90, 0, 0), 'trunk', .56); suitcase(f, at(-1.90, .42, 0), (.40, .18, .46), 'leather'); backpack(f, at(-1.36, .21, 0), (.34, .42, .26), 'seat_y')
x = stand(1, 10.35, 7.55); trunk(at(x, .115, 9.90), 'blue_d'); suitcase(f, at(x, .33, 9.20), (.46, .42, .28), 'seat_c'); suitcase(f, at(x, .30, 8.82), (.46, .36, .26), 'canvas'); box(f, at(x, .27, 8.20), (.44, .30, .50), 'straw', .015); bx(f, at(x, .27, 8.20), (.45, .31, .035), 'red', faces='xXY')
lathe(f, [(-.36, 0), (-.36, .11), (-.32, .16), (.32, .16), (.36, .11), (.36, 0)], at(x, .905, 9.82), 'Z', 'canvas', 14, 50); [lathe(f, [(s*.17 - .025, .165), (s*.17 + .025, .165)], at(x, .905, 9.82), 'Z', 'leather', 14, 50) for s in (1, -1)]; suitcase(f, at(x, .90, 8.98), (.44, .30, .56), 'teal'); backpack(f, at(x, .94, 8.22), (.36, .40, .34), 'pink')
bicycle(1, 6.42)
ledge(-1, 10.35, 7.75); coats(-1, 6.92, 6.30); plant(f, -2.0, 5.42, .8, 'seat_y', 1)
x = stand(1, -7.55, -10.35); suitcase(f, at(x, .33, -7.88), (.46, .42, .26), 'curt_b'); suitcase(f, at(x, .31, -8.25), (.44, .38, .28), 'blue'); trunk(at(x, .115, -9.00), 'trunk'); duffel(f, at(x, .27, -9.86), .62, .15, 'seat_y', 'Z'); trunk(at(x, .745, -8.10), 'curt_b', .66)
c = at(x - .02, .745, -9.45); lathe(f, [(0, .30), (.05, .33), (.10, .31), (.05, .27)], c, 'Y', 'straw', 18, 60); cush(f, c + [0, .045, 0], (.50, .07, .50), 'sky', .03, .22, n=3); puppy(c + [-.02, .075, 0], 200)
pots(1, -6.35)
trolley(-1, -6.30); paperstand(-1, -8.05); lathe(f, [(0, .16), (.16, .24), (.24, .25), (.24, .22)], at(-1.92, 0, -9.15), 'Y', 'straw', 14, 50); block(-2.17, -9.40, -1.67, -8.90); [fruit(at(-1.92 + r*cos(a), y, -9.15 + r*sin(a)), 'mango', .062) for r, y, n in ((.14, .17, 6), (.05, .24, 3)) for a in np.linspace(0, 2*PI, n, endpoint=False)]
plant(f, -1.98, -10.15, 1.0, 'terracotta', 2)
spots = dict(arrive=[0, 9.0, PI], front=[0, 10.6, PI], rear=[0, -10.6, 0], counter=[-1.05, -6.30, -HP], pantry=[-1.72, -7.18, 0], map=[-1.30, 9.05, -HP], dance=[0, -8.2, 0], tt=[0, 5.6, PI])
if __name__ == '__main__': finish(p, f, d, g, spots, home=[4, 5, 6, 7, 16, 17, 18, 19])
