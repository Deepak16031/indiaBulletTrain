"""LINE 508 - generates public/models/car_dining.glb: the dining car, coach 6 of the party train. One long table for everybody, and a kitchen without walls.

Run:  blender -b -P assets/src/car_dining.py [-- --draft] [--out /path/x.glb]

From the front (z in metres):
   11.9          doorway to the Adda; painted plates on a turmeric wall
    7.5 -  1.3   one table, 6.2 m long, in the middle of the coach: seven places on each side, people face each other, one walks round it
    0.6          a dog asleep, waiting for what falls down
   -3.0 - -5.9   -X a table for four at the window
   -3.3 - -10.7  +X the open kitchen: a counter with three stools, tiffin carriers on hooks above it, the stoves and a clay oven under the window
   -6.9 - -10.6  -X pickle jars, sacks, the water pots
  -11.9          doorway to the stage; spice shelves on a wall of painted tiles
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
from carparts import *
TT = F + .42
LOOK = dict(clay=[0xc27a50, .03], chilli=[0xd23f28, .08], turmeric=[0xf0ab22, .08], glaze=[0x8a4a22, .4], tile_a=[0xf7ecd4, .12], tile_b=[0xeec25e, .12], blue_t=[0x2f62a8, .1], greens=[0x4f9a3f, .12], copper=[0xd07a42, .55], rice=[0xfffaee, 0], dal=[0xf2b32c, .15], green_c=[0x5e9a3a, .05], onion=[0xc65b7c, .15], flame=[0xff9a2a, 0, 2.2], ember=[0xff5a1e, 0, 1.6], sack=[0xd8b983, 0], fur=[0xd99a52, 0], fur_d=[0xa8652f, 0], orange=[0xf58a1f, .1], block_a=[0xfaf0dc, 0], block_b=[0x2d5a9c, 0], bench=[0xa9672f, .12], wood=[0xb9783f, .15], roti=[0xe9c48a, 0], cane=[0xe0a95c, .05], mural_sky=[0xfbd98a, 0], mural_ray=[0xf6bf4a, 0])

def longtable(p, d):
    z0, z1 = 7.50, 1.30; zc, L_ = (z0 + z1)/2, z0 - z1; n = 7; zs = [z0 - L_*(i + .5)/n for i in range(n)]
    rugrect(d, -1.22, z1 - .42, 1.22, z0 + .42, [(.10, 'rug_c'), (.16, 'chilli'), (.05, 'rug_y'), (.14, 'blue_t'), (.05, 'rug_y'), (0, 'chilli')])
    for s in (1, -1): fringe(d, -1.22, 1.22, z0 + .42 if s > 0 else z1 - .49, 0)
    for s in (1, -1): diamonds(d, -1.15, 1.15, (z0 + .42 - .18) if s > 0 else (z1 - .42 + .18), 11, .055, ('rug_c', 'rug_y'))
    for sx in (1, -1): quad(d, (sx*1.12 - .03, F + .010, z1 + .1), (0, 0, L_ - .2), (.06, 0, 0), 'rug_y', 8, 1)
    # two trestles and a long top with round corners
    cush(p, at(0, .385, zc), (.86, .07, L_), 'top', .03, .16, n=4); cush(p, at(0, .335, zc), (.76, .05, L_ - .14), 'bench', .012, .12, n=3)
    for z in (z0 - .55, zc + 1.0, zc - 1.0, z1 + .55): cush(p, at(0, .17, z), (.46, .32, .09), 'bench', .02); cush(p, at(0, .03, z), (.66, .06, .14), 'bench', .02)
    table(0, zc + 1.6, TT, .42); table(0, zc - 1.6, TT, .42)
    # the cloth: a block print
    quad(p, (-.15, TT + .003, z1 + .16), (0, 0, L_ - .32), (.30, 0, 0), 'block_a', 24, 2)
    for i in range(18):
        z = z0 - .30 - (L_ - .60)*i/17; petal(p, (0, TT, z), .0, .066, .020, 5, 'chilli' if i % 2 else 'block_b', .0055)
    for s in (1, -1): quad(p, (s*.135 - .006, TT + .0055, z1 + .17), (0, 0, L_ - .34), (.012, 0, 0), 'block_b', 12, 1)
    for s in (1, -1):                                                        # benches with a cushion for each
        cush(p, at(s*.80, .165, zc), (.34, .05, L_ - .10), 'bench', .015, .05)
        for z in (z0 - .4, zc + 1.05, zc - 1.05, z1 + .4): cush(p, at(s*.80, .07, z), (.26, .14, .08), 'bench', .015)
        for i, z in enumerate(zs): cush(p, at(s*.80, .225, z), (.35, .07, L_/n - .07), ('chilli', 'greens', 'blue_t', 'turmeric')[(i + (s < 0)*2) % 4], .03, .07, n=2); seat(s*.80, z, -s*HP, .26, 'bench', (s*1.30, z))
    block(-1.0, z1 - .02, 1.0, z0 + .02)
    # a meal for fourteen: leaf plates and steel ones
    for i, z in enumerate(zs):
        for s in (1, -1):
            c = V3(s*.275, TT, z - s*.02)
            if (i + (s > 0)) % 2: leafplate(p, c, s)
            else: thali(p, c, s, i)
            tumbler(p, c + [-s*.03, 0, -s*.225], 'steel' if i % 3 else 'copper')
    for i, (z, k) in enumerate(((7.02, 'jug'), (6.15, 'roti'), (5.25, 'flowers'), (4.42, 'pot'), (3.52, 'fruit'), (2.62, 'jars'), (1.75, 'roti'))):
        c = V3(0, TT, z)
        if k == 'jug': jug(p, c + [0, 0, .02]); samosa(p, c + [.03, .0, -.22], .05, .4)
        if k == 'roti': basket(p, c, .125)
        if k == 'flowers':
            lathe(p, [(0, .05), (.05, .085), (.11, .06), (.13, .072)], c, 'Y', 'copper', 10, 50)
            for j in range(9): a = j*2.4; r = .02 + .010*j; bead(p, c + [r*cos(a), .19 - .008*j, r*sin(a)], .036, ('saffron', 'yellow', 'saffron', 'pink')[j % 4], 6, 4)
        if k == 'pot': pot(p, c, .13, 'brass'); disc(p, c + [0, .126, 0], .105, 'dal', 12); rod(p, c + [.02, .13, 0], c + [.12, .25, .10], .010, 'steel', 5)
        if k == 'fruit':
            bowl(p, c, .145, .075, 'blue_t', 'orange')
            for j, (x, y, w) in enumerate(((.05, .085, .03), (-.05, .085, .04), (0, .085, -.06), (0, .14, .005))): bead(p, c + [x, y, w], .048, 'orange' if j != 1 else 'yellow', 7, 4)
        if k == 'jars': barni(p, c + [0, 0, .10], .062, 'chilli'); barni(p, c + [.02, 0, -.09], .052, 'greens')
    # lamps of woven cane, and flags of cloth from arch to arch
    for z in (6.60, 4.40, 2.20): basketlamp(p, 0, 3.78, z, .33)
    cols = ('chilli', 'turmeric', 'greens', 'blue_t', 'cream', 'pink')
    for a, b in ((8.25, 4.95), (4.95, 1.65)):
        for s in (1, -1): bunting(p, (s*2.03, vault(2.03) - .06, a), (s*2.03, vault(2.03) - .06, b), .10, 15, cols, .15)
def leafplate(p, c, s):
    n = 10; P = [(x*.13, y*.19) for x, y in [(cos(t)*(1 if abs(cos(t)) > .2 else .9), sin(t)) for t in np.linspace(0, 2*PI, n, endpoint=False)]]; flat(p, [(c[0] + x, c[1] + .006, c[2] + z) for x, z in P], 'greens'); quad(p, c + [-.006, .009, -.18], (0, 0, .36), (.012, 0, 0), 'leaf_l')
    lathe(p, [(0, .058), (.022, .045), (.034, 0)], c + [0, .006, .02], 'Y', 'rice', 8, 60); 
    for x, z, m in ((s*.055, -.085, 'dal'), (-s*.055, -.09, 'green_c'), (-s*.06, .10, 'chilli')): lathe(p, [(0, .030), (.012, .022), (.016, 0)], c + [x, .006, z], 'Y', m, 7, 60)
def thali(p, c, s, i):
    lathe(p, [(0, .125), (.020, .150), (.010, .130), (.010, 0)], c, 'Y', 'steel', 10, 60); 
    for k, m in enumerate(('dal', 'green_c', 'chilli')): a = (.6 + k*.75) if s > 0 else (.6 + k*.75 + PI); a += PI/2 + .2; x, z = .085*cos(a), .085*sin(a); lathe(p, [(.0, .030), (.026, .036), (.022, .031)], c + [x, .010, z], 'Y', 'steel', 7, 70); disc(p, c + [x, .031, z], .031, m, 7)
    disc(p, c + [s*.045, .018, -.02], .062, 'roti', 9); disc(p, c + [s*.050, .025, -.03], .058, 'roti', 9)
def tumbler(p, c, m='steel'): lathe(p, [(0, .030), (.085, .040), (.076, .034)], c, 'Y', m, 6, 85); disc(p, V3(*c) + [0, .070, 0], .035, 'glass_c', 6)
def jug(p, c, m='copper', k=1.): lathe(p, [(0, .055*k), (.03*k, .085*k), (.10*k, .085*k), (.15*k, .045*k), (.19*k, .042*k), (.21*k, .060*k), (.20*k, .048*k), (.14*k, 0)], c, 'Y', m, 12, 50); tube(p, curve([V3(*c) + [0, .18*k, .045*k], V3(*c) + [0, .19*k, .12*k], V3(*c) + [0, .08*k, .09*k]], 6), .008*k, m, 5)
def basket(p, c, r):
    lathe(p, [(0, r*.75), (.06, r), (.07, r*1.03), (.05, r*.92)], c, 'Y', 'cane', 12, 40); lathe(p, [(.025, r*.90), (.035, r*.94)], c, 'Y', 'chilli', 12, 60)
    for i in range(4): disc(p, V3(*c) + [.012*(i % 2) - .006, .050 + i*.011, .01*((i + 1) % 2)], r*(.90 - .02*i), 'roti', 11)
    disc(p, V3(*c) + [.02, .087, .015], .022, 'rib', 6); disc(p, V3(*c) + [-.035, .087, -.03], .016, 'rib', 6)
def basketlamp(p, x, y, z, r):
    pendant(p, x, y, z, r, 'cane', 1.8, seg=16, tall=.5); lathe(p, [(.05, r*1.0), (.085, r*.985)], (x, y, z), 'Y', 'chilli', 16, 60); lathe(p, [(.36*r, r*.90), (.36*r + .03, r*.86)], (x, y, z), 'Y', 'cream', 16, 60)

def tiles(p):
    """The kitchen's floor takes the place of the boards."""
    a, b, z0 = .575, (11.9 - 2.7045)/16, -2.7045; clear_floor(p, -11.9, -2.70)
    for i in range(8):
        for j in range(16): quad(p, (-2.3 + a*i, F, z0 - b*(j + 1)), (0, 0, b), (a, 0, 0), 'tile_b' if (i + j) % 2 else 'tile_a')
def kitchen(p, d):
    x0, x1, z0, z1, h = .94, 1.36, -3.30, -10.30, .58; zc, L_ = (z0 + z1)/2, z0 - z1; t = F + h + .06
    # the counter: tiles in front, a round end, a thick top
    pbox(p, (x0, F + .06, z1), (x1, F + h, z0), 'chilli', 'xXzZ', .4); pbox(p, (x0 + .05, F, z1 + .05), (x1 - .03, F + .06, z0 - .05), 'wood_d', 'xzZ', .6); cush(p, at((x0 + x1)/2 - .02, h + .025, zc), (x1 - x0 + .14, .07, L_ + .12), 'top', .03, .10, n=3); block(x0 - .09, z1 - .06, x1 + .05, z0 + .06)
    m = 17; w = L_/m
    for i in range(m):                                                      # painted tiles, one row of suns, one of leaves
        z = z0 - w*(i + .5); 
        for y, k in ((.20, 0), (.44, 1)):
            A = [(x0 - .004, F + y - .105, z + .19), (x0 - .004, F + y + .105, z + .19), (x0 - .004, F + y + .105, z - .19), (x0 - .004, F + y - .105, z - .19)]; p.raw(A, [(-1, 0, 0)]*4, [(0, 2, 1), (0, 3, 2)] if np.cross(V3(*A[2]) - A[0], V3(*A[1]) - A[0])[0] < 0 else [(0, 1, 2), (0, 2, 3)], 'tile_a')
            petal(p, (x0, F + y, z), .022 if (i + k) % 2 else 0, .096, .026 if (i + k) % 2 else .036, 6 if (i + k) % 2 else 4, 'blue_t' if (i + k) % 2 else 'turmeric', .0075, 0 if (i + k) % 2 else .5, rz(90)); disc(p, (x0 - .010, F + y, z), .020, 'chilli' if (i + k) % 2 else 'blue_t', 8, 0, rz(90))
    for i, z in enumerate((-4.30, -5.35, -6.40)):                            # stools to watch the cook
        c = at(.55, 0, z); lathe(p, [(0, .17), (.025, .17), (.05, .05), (.20, .038), (.21, .10)], c, 'Y', 'brass', 10, 45); lathe(p, [(.20, .0), (.20, .16), (.23, .19), (.27, .185), (.30, .13), (.30, 0)], c, 'Y', ('turmeric', 'blue_t', 'turmeric')[i], 16, 60); seat(.55, z, HP, .30, 'stool', (-.02, z)); block(.36, z - .19, .74, z + .19)
    table(1.13, -5.35, t, .20)
    # under the window: stoves, a clay oven, the sink
    X0 = 1.90; pbox(p, (X0, F, -10.60), (HW, F + .60, -3.10), 'cream', 'xzZ', .45); cush(p, at((X0 + HW)/2, .625, -6.85), (HW - X0 + .05, .05, 7.54), 'steel', .015, .03); block(X0 - .03, -10.62, HW, -3.08); s = F + .65
    for i in range(9): z = -3.52 - i*.83; bx(p, (X0 - .006, F + .31, z), (.012, .44, .70), 'turmeric' if i % 2 else 'greens', faces='xyYzZ'); bx(p, (X0 - .02, F + .47, z), (.02, .02, .22), 'brass')
    for i, z in enumerate((-4.10, -4.75, -5.40)):                            # fire under three pots
        c = V3(2.09, s, z); cush(p, c + [0, .025, 0], (.36, .05, .56), 'ink', .012); lathe(p, [(.05, .10), (.085, .11)], c, 'Y', 'ink', 10, 50); lathe(p, [(.052, .085), (.10, .055), (.105, 0)], c, 'Y', 'flame', 8, 50); lamp(c + [-.22, .14, 0], (-1, .2, 0), .18)
        if i == 0: pot(p, c + [0, .09, 0], .17, 'copper'); disc(p, c + [0, .25, 0], .14, 'dal', 12); rod(p, c + [0, .26, 0], c + [-.10, .48, .08], .012, 'steel', 5)
        if i == 1: pot(p, c + [0, .09, 0], .15, 'steel', 'steel')
        if i == 2: lathe(p, [(.09, .10), (.13, .19), (.15, .20), (.14, .185), (.105, 0)], c, 'Y', 'ink', 14, 40); [lathe(p, [(0, .035), (.014, .028), (.018, 0)], c + [.075*cos(j*1.6), .112, .075*sin(j*1.6)], 'Y', 'samosa', 7, 60) for j in range(4)]; rod(p, c + [-.10, .14, -.15], c + [-.17, .19, -.32], .014, 'wood_d', 5)
    c = V3(2.105, s - .01, -6.35); lathe(p, [(0, .22), (.10, .245), (.24, .22), (.34, .14), (.36, .10), (.33, .085), (.20, 0)], c, 'Y', 'clay', 16, 45); disc(p, c + [0, .335, 0], .088, 'ember', 12)      # the clay oven, its mouth glows
    q = Part(); disc(q, (0, 0, 0), .095, 'ink', 14); disc(q, (0, .004, 0), .080, 'ember', 14); p.merge(q, T4(c + [-.238, .14, 0], rz(78))); lamp(c + [-.34, .18, 0], (-1, .2, 0), .35); lamp(c + [0, .42, 0], (0, 1, 0), .2)
    bowl(p, (2.02, s, -7.05), .15, .09, 'steel', 'cream', 12, .05); [lathe(p, [(0, .040), (.03, .042), (.05, 0)], (1.98 + (j % 2)*.11, s, -7.35 - (j//2)*.12), 'Y', 'rice', 8, 60) for j in range(6)]      # dough, and balls of it
    c = V3(2.08, s, -8.25); cush(p, c + [0, .02, 0], (.32, .04, .52), 'wood', .01, .04)
    for j, (x, z, m_) in enumerate(((-.05, .12, 'chilli'), (.04, .03, 'chilli'), (-.06, -.08, 'green_c'), (.05, -.13, 'onion'))): bead(p, c + [x, .075, z], .045, m_, 8, 5)
    bx(p, c + [-.10, .045, -.19], (.02, .006, .16), 'steel', ry(25)); bx(p, c + [-.135, .048, -.275], (.024, .02, .07), 'wood_d', ry(25))
    for j in range(5): lathe(p, [(j*.022, .10), (j*.022 + .018, .125)], (2.08, s, -8.95), 'Y', 'steel', 12, 40)
    disc(p, (2.08, s + .108, -8.95), .125, 'steel', 12); [tumbler(p, (2.00 + (j % 2)*.10, s, -9.30 - (j//2)*.11)) for j in range(4)]; jug(p, (2.08, s, -9.95), 'copper', 1.3); jug(p, (2.08, s, -10.25), 'brass', 1.1)
    # a hood of copper over the fire
    H = [[(2.27, y, z) for z in (a_, b_)] + [(x, y, z) for z in (b_, a_)] for y, x, a_, b_ in ((F + 2.02, 1.70, -3.75, -5.75), (F + 2.10, 1.70, -3.75, -5.75), (F + 2.62, 1.96, -4.25, -5.25))]; Q.oloft(p, H, 'copper', 20, True); cush(p, (1.98, F + 2.05, -4.75), (.60, .07, 2.06), 'brass', .015, .03)
    # on the counter
    garnish = V3(1.13, t, -3.72); barni(p, garnish + [.05, 0, .10], .085, 'chilli'); barni(p, garnish + [-.06, 0, -.08], .075, 'greens')
    for z in (-4.30, -5.35, -6.40): thali(p, V3(1.05, t, z), 1, 0); tumbler(p, V3(1.05, t, z + .24), 'copper')
    lathe(p, [(0, 0), (0, .15), (.02, .17), (.03, .17), (.03, 0)], (1.14, t, -7.45), 'Y', 'steel', 14, 40)             # a pyramid of laddoos
    for r, y, n_ in ((.105, .065, 7), (.055, .125, 4), (0, .18, 1)):
        for i in range(n_): bead(p, (1.14 + r*cos(2*PI*i/n_), t + y, -7.45 + r*sin(2*PI*i/n_)), .042, 'orange', 6, 4)
    basket(p, V3(1.14, t, -8.05), .15); c = V3(1.13, t, -8.75); cush(p, c + [0, .03, 0], (.34, .06, .62), 'ink', .012); disc(p, c + [0, .064, .08], .15, 'roti', 14); disc(p, c + [.02, .067, .08], .09, 'samosa', 10)      # a griddle with a dosa
    for j in range(3): bowl(p, (1.13 + .02*(j % 2), t, -9.35 - .19*j), .075, .055, ('copper', 'steel', 'copper')[j], ('green_c', 'rice', 'chilli')[j], 9, .02)
    # tiffin carriers, ladles and pans on two rails above the counter
    y = F + 2.02
    for a_, b_ in ((-3.45, -6.75), (-7.25, -10.15)):
        rod(p, (1.15, y, a_), (1.15, y, b_), .016, 'brass', 8); [hang(p, 1.15, z, y, 'brass', .010) for z in (a_ - .12, b_ + .12)]; [bead(p, (1.15, y, z), .03, 'brass', 8, 5) for z in (a_, b_)]
    for i, (z, n_, b_) in enumerate(((-3.85, 3, 'chilli'), (-4.33, 2, 'turmeric'), (-4.82, 4, 'blue_t'), (-5.32, 3, 'pink'), (-5.80, 2, 'greens'), (-6.30, 3, 'orange'))):
        r = .092; top = n_*r*.82 + .10; tiffin(p, (1.15, y - .055 - top, z), r, n_, b_); tube(p, [(1.15, y + .014, z), (1.15, y - .06, z)], .006, 'brass', 4, caps=False)
    for i, z in enumerate((-7.65, -8.10, -8.55)): l = .34 + .05*(i % 2); rod(p, (1.15, y - .02, z), (1.15, y - l, z), .009, 'steel', 5); ell(p, (1.15, y - l - .03, z), (.055, .035, .055), ('steel', 'copper')[i % 2], nu=8, nv=4)
    for z, r, m_ in ((-9.15, .15, 'copper'), (-9.68, .18, 'ink')):
        q = Part(); lathe(q, [(0, 0), (0, r*.8), (.05, r), (.052, r*.96), (.012, r*.75), (.010, 0)], (0, 0, 0), 'Y', m_, 14, 40); p.merge(q, T4((1.15, y - .14 - r, z), rz(90))); rod(p, (1.15, y - .02, z), (1.15, y - .16, z), .010, 'wood_d', 5)
    signboard(p, 'KITCHEN', -2.75, 1.45)
    for z in (-4.95, -7.6, -10.0): pendant(p, .10, 3.86, z, .19, ('chilli', 'turmeric', 'chilli')[0 if z > -6 else 1 if z > -9 else 2], 1.2)

def window_table(p):
    zc = -4.45; table(-1.68, zc, TT, .36); cush(p, at(-1.68, .385, zc), (1.10, .07, .66), 'top', .03, .16, n=3); lathe(p, [(0, .24), (.03, .24), (.06, .10), (.30, .08), (.35, .16)], at(-1.70, 0, zc), 'Y', 'bench', 12, 45); block(-2.26, zc - .33, -1.13, zc + .33)
    for s in (1, -1):
        z = lambda d: zc + s*d; cush(p, at(-1.665, .06, z(.90)), (1.20, .12, .50), 'bench', .02); cush(p, at(-1.67, .34, z(1.30)), (1.26, .62, .10), 'bench', .03, .05)
        for i, x in enumerate((-1.34, -1.97)): cush(p, at(x, .175, z(.90)), (.62, .17, .62), 'blue_t', .07, .10); cush(p, at(x, .43, z(1.20)), (.62, .34, .15), 'blue_t', .06, .09, rx(s*5)); seat(x, z(.90), PI if s > 0 else 0, .26, 'booth', (-.78, z(.90)))
        block(-HW, z(.58), -1.02, z(1.37))
    cush(p, at(-2.05, .38, zc + 1.06), (.28, .24, .11), 'turmeric', .06, .08, rx(14) @ rz(9)); jug(p, (-2.05, TT, zc + .02), 'steel', .8); thali(p, V3(-1.42, TT, zc + .16), 1, 0); leafplate(p, V3(-1.80, TT, zc - .14), 1); tumbler(p, (-1.55, TT, zc - .17)); lantern(p, (-2.14, TT, zc - .20), .9)
    pendant(p, -1.62, 3.66, zc, .22, 'turmeric', 1.5)
def larder(p):
    # under the window: a low shelf with pickles in the sun
    z0, z1 = -6.55, -9.15; zc, L_ = (z0 + z1)/2, z0 - z1; block(-HW, z1 - .03, -1.86, z0 + .03)
    for y in (.09, .56): cush(p, at(-2.09, y, zc), (.42, .05, L_), 'bench', .012, .03)
    for z in (z0 - .03, zc, z1 + .03): cush(p, at(-2.09, .29, z), (.40, .56, .05), 'bench', .012)
    for i, (z, r, c_) in enumerate(((-6.78, .125, 'chilli'), (-7.10, .105, 'turmeric'), (-7.38, .115, 'greens'), (-7.70, .13, 'chilli'), (-8.03, .10, 'blue_t'), (-8.32, .125, 'turmeric'), (-8.64, .105, 'pink'), (-8.93, .12, 'chilli'))): barni(p, at(-2.09, .585, z), r, c_, 'cream' if i % 3 else 'turmeric', 9)
    for z, m, f_ in ((-6.90, 'sack', 'onion'), (-7.42, 'sack', 'samosa'), (-8.20, 'cane', 'green_c'), (-8.72, 'cane', 'orange')):
        c = at(-2.06, .115, z); lathe(p, [(0, .13), (.10, .17), (.20, .165), (.22, .175), (.20, .15)], c, 'Y', m, 11, 50)
        for j in range(6): a = j*1.05; bead(p, c + [.085*cos(a)*(j > 0), .215 + .04*(j == 0), .085*sin(a)*(j > 0)], .060, f_, 6, 3)
    # sacks on the floor, open
    for x, z, f_, r in ((-1.62, -7.02, 'rice', .21), (-1.58, -7.52, 'dal', .19)): c = at(x, 0, z); lathe(p, [(0, r*.86), (r*.6, r*1.05), (r*1.35, r*.92), (r*1.50, r*1.02), (r*1.62, r*.98), (r*1.48, r*.86)], c, 'Y', 'sack', 12, 50); lathe(p, [(r*1.46, r*.88), (r*1.62, r*.4), (r*1.66, 0)], c, 'Y', f_, 12, 60); block(x - r, z - r, x + r, z + r)
    rod(p, at(-1.58, .28, -7.50), at(-1.50, .46, -7.44), .012, 'wood_d', 5)
    # water: pots of copper and clay on a stand
    cush(p, at(-2.02, .18, -10.02), (.50, .36, 1.18), 'bench', .03, .05); block(-HW, -10.63, -1.75, -9.41)
    pot(p, at(-2.02, .36, -9.72), .20, 'copper', 'copper'); pot(p, at(-2.02, .36, -10.28), .19, 'terracotta', 'brass'); lathe(p, [(0, .035), (.03, .022), (.09, .022)], at(-1.83, .46, -9.72) - [.0, 0, 0], 'X', 'brass', 7, 50); tumbler(p, at(-1.85, .36, -10.00), 'copper'); tumbler(p, at(-1.95, .36, -10.02))
    paws(p, at(-1.62, .035, .12), .35, 1.35); lathe(p, [(0, .40), (.03, .41), (.035, .36), (.036, 0)], at(-1.62, 0, .12), 'Y', 'chilli', 18, 50); lathe(p, [(.031, .405), (.040, .375)], at(-1.62, 0, .12), 'Y', 'cream', 18, 60); block(-2.05, -.31, -1.12, .55); bowl(p, at(-1.22, 0, -.43), .09, .05, 'steel', 'glass_c', 9); block(-1.32, -.53, -1.12, -.31)
    L.plant(p, 1.98, -2.35, 1.0, 'blue_t', 3); L.plant(p, 2.0, 11.30, .85, 'blue_t', 5); L.plant(p, 1.98, -11.35, .8, 'turmeric', 2)
def sideboard(p):
    """Front corners: a cupboard with the good glasses, a hand basin."""
    c = at(2.02, 0, 9.55); cush(p, c + [0, .33, 0], (.50, .66, 1.30), 'bench', .03, .05); cush(p, c + [-.01, .675, 0], (.56, .05, 1.38), 'top', .02, .06); block(1.73, 8.85, HW, 10.25)
    for s in (1, -1): bx(p, c + [-.256, .34, s*.31], (.010, .48, .54), 'chilli', faces='xyYzZ'); petal(p, c + [-.262, .34, s*.31], .03, .17, .035, 8, 'turmeric', .001, 0, rz(90)); bead(p, c + [-.275, .34, s*.07], .022, 'brass', 6, 4)
    t = .70; [tumbler(p, c + [-.10 + (j % 2)*.11, t, .52 - (j//2)*.12], 'steel' if j % 3 else 'copper') for j in range(6)]; tiffin(p, c + [.02, t, .02], .10, 3, 'chilli'); tiffin(p, c + [.04, t, -.26], .085, 4, 'blue_t'); bowl(p, c + [0, t, -.52], .11, .07, 'turmeric', 'orange', 10, .05)
    c = at(-2.02, 0, 9.55); cush(p, c + [0, .27, 0], (.46, .54, .90), 'blue_t', .03, .05); cush(p, c + [.01, .56, 0], (.54, .06, .98), 'top', .02, .06); lathe(p, [(.0, .19), (.012, .20), (.012, .175), (-.03, .10), (-.032, 0)], c + [.02, .592, 0], 'Y', 'steel', 16, 50); tube(p, curve([c + [-.20, .59, 0], c + [-.20, .80, 0], c + [-.10, .84, 0], c + [-.05, .76, 0]], 8), .016, 'brass', 6); block(-HW, 9.05, -1.74, 10.05)
    lathe(p, [(0, .04), (.09, .045), (.11, .015), (.14, .015)], c + [-.05, .59, -.34], 'Y', 'pink', 8, 50); quad(p, c + [.238, .16, .20], (0, 0, .18), (0, .28, 0), 'turmeric', 1, 1, True); quad(p, c + [.241, .20, .20], (0, 0, .18), (0, .03, 0), 'chilli', 1, 1, True)
def ends(p, d):
    doorway(p, 1); doorway(p, -1)
    m = Mural(d, 1); m.fill('mural_sky', 1)
    c = V3(0, F + .75); n = 17                                               # the sun over the table, in the manner of the Adda's
    for i in range(n): a0, a1 = PI*(i + .2)/n, PI*(i + .8)/n; m.shape([(1.35*cos(a0), c[1] + 1.35*sin(a0)), (1.35*cos(a1), c[1] + 1.35*sin(a1)), (5*cos(a1), c[1] + 5*sin(a1)), (5*cos(a0), c[1] + 5*sin(a0))], 'mural_ray', 2)
    m.hills(lambda x: F + .92 + .10*sin(x*3 + 1), 'greens', 3)
    for x, y, r, ms in ((1.28, 1.62, .27, ('cream', 'blue_t', 'chilli')), (1.82, 1.28, .19, ('chilli', 'cream', 'turmeric')), (1.80, 1.98, .20, ('blue_t', 'cream', 'turmeric')), (-1.28, 1.62, .27, ('blue_t', 'cream', 'orange')), (-1.82, 1.30, .20, ('cream', 'greens', 'chilli')), (-1.79, 1.98, .19, ('chilli', 'turmeric', 'cream'))): wallplate(p, 1, x, F + y, r, ms)
    # rear: painted tiles, and the spices on their shelves
    m = Mural(d, -1); m.fill('tile_a', 1, .60); a = .38
    for i in range(-7, 7):
        for j in range(10):
            x, y = (i + .5)*a, F + .84 + j*a
            if y - .16 > vtop(x) - .03: continue
            if (i + j) % 2: m.shape([(x - .16, y), (x, y - .16), (x + .16, y), (x, y + .16)], 'blue_t', 2); m.shape([(x - .075, y), (x, y - .075), (x + .075, y), (x, y + .075)], 'turmeric', 3)
            else: m.shape([(x - .05, y - .05), (x + .05, y - .05), (x + .05, y + .05), (x - .05, y + .05)], 'turmeric', 2)
    q = Part(); cols = ('chilli', 'turmeric', 'greens', 'orange', 'rib', 'onion', 'dal', 'wood_d', 'cream'); k = 0
    for s in (1, -1):
        cx = s*1.40; box(q, (cx, F + 1.52, -.012), (1.02, 1.02, .02), 'bench', .005)
        for e in (1, -1): box(q, (cx + e*.52, F + 1.52, -.09), (.04, 1.10, .18), 'bench', .01)
        for j, y in enumerate((1.02, 1.36, 1.70)):
            box(q, (cx, F + y, -.09), (1.02, .035, .18), 'bench', .008)
            if s < 0 or j < 2:
                for i in range(5): r = .070 + .008*((i*7 + j) % 3); spicejar(q, (cx - .39 + i*.195, F + y + .018, -.10), r, .17 + .03*((i*5 + j*3) % 3), cols[k % 9], ('brass', 'chilli', 'steel')[(i + j) % 3]); k += 1
        box(q, (cx, F + 2.05, -.09), (1.08, .035, .20), 'bench', .008)
    for i in range(3): barni(q, (1.40 - .32 + i*.32, F + 1.718, -.10), .080, ('chilli', 'blue_t', 'greens')[i], 'cream', 9)
    p.merge(q, endmat(-1))
def main():
    start('dining', **LOOK); LOOKS['id'] = [0xc23a1c, .12]; p, f, d, g = Part(), Part(), Part(), Part(); room(p, g); tiles(p); ends(p, d); L.route(p)
    runner(d, 11.55, 8.05); runner(d, .78, -11.55); n = 0
    for fn, a in ((kitchen, (f, d)), (longtable, (f, d)), (window_table, (f,)), (larder, (f,)), (sideboard, (f,))): fn(*a); m = sum(len(t) for t in f.T); print(f'  {fn.__name__}: {m - n} triangles'); n = m
    finish(p, f, d, g, spots=dict(arrive=[0, 9.4, PI], pantry=[1.63, -5.35, -HP], counter=[-.02, -8.2, HP], dance=[0, -1.2, 0], tt=[-1.45, -11.2, HP], rear=[0, -11.25, 0], driver=[0, 11.25, PI]), home=[0, 7, 1, 8, 2, 9, 3, 10])
main()
