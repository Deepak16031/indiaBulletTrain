"""track.glb: the repeating kit of LINE 508. Run: Blender -b --factory-startup -P assets/src/track.py
All parts are in line coordinates: x=0 line centre, y=0 rail top, z=0 centre of the part, +Z = increasing chainage.
One-sided parts (mast, barriers) are built on the +X side; rotate 180 degrees about Y for the other side."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from linekit import *

K = Kit('track')
C, CD, ST = 'concrete', 'concrete_dark', 'steel'
RUST = 'accent#5b5049'
GALV = 'steel'
INSUL = 'accent#6a3b2a'
DECK, SOFFIT, SEAT = -.72, -4.12, -4.2
TRACKS = (2.25, -2.25)
pi, cos, sin = math.pi, math.cos, math.sin


def mirror(half):
    """Right half listed bottom-to-top counter-clockwise -> full loop."""
    return half + [(-x, y) for x, y in reversed(half) if abs(x) > 1e-9]


# ------------------------------------------------------------------ girder
def girder():
    g = Geo()
    L = 39.95 / 2
    half = [(2.45, SOFFIT), (2.62, -3.98), (3.10, -1.62), (3.55, -1.32), (6.02, -1.04), (6.10, -1.0), (6.10, .21), (6.06, .25), (5.92, .25),
            (5.88, .21), (5.88, DECK), (4.95, DECK), (4.95, -.38), (4.83, -.38), (4.83, -.41), (4.22, -.41), (4.22, -.38), (4.10, -.38), (4.10, DECK)]
    prof = mirror(half)
    n = len(half)
    sm = [C] * len(prof)
    for i in (14,):                                     # trough lid
        sm[i] = CD; sm[len(prof) - 2 - i] = CD
    g.extr(prof, (0, 0, -L), (0, 0, L), C, caps=(False, False), side_mats=sm)
    void = mirror([(1.75, -3.80), (2.18, -3.55), (2.55, -1.62), (1.75, -1.07)])
    door = mirror([(.95, -3.55), (1.25, -3.25), (1.25, -1.75), (.95, -1.45)])
    D = 1.3
    for s in (-1, 1):
        # end face with the inspection opening, then the thick end diaphragm behind it
        ring(g, prof, door, s * L, s, C)
        ring(g, void, door, s * (L - D), -s, C)
        a, b = (s * (L - D), s * L)
        inner(g, door, min(a, b), max(a, b))
        for sx in (-1, 1):                              # post-tensioning anchor blocks
            for i in range(4):
                y = -3.55 + i * .55
                x = sx * (2.33 + (y + 3.98) * .2)
                g.box((x, y, s * (L - .005)), (.3, .3, .03), CD, skip='-z' if s > 0 else '+z')
    inner(g, void, -(L - D), L - D)
    for sx in (-1, 1):                                  # lifting-bar holes over the webs
        for z in (-17.2, -16.4, 16.4, 17.2):
            g.lathe([(.11, 0), (.11, .006)], (sx * 2.75, DECK, z), (0, 1, 0), CD, 6, (False, True))
    return g


def ring(g, outer, hole, z, s, mat):
    """Flat end face with a hole, facing s along z."""
    loops = [[Vector((x, y, 0)) for x, y in l] for l in (outer, hole)]
    pts = [p for l in loops for p in l]
    f = []
    for t in tessellate_polygon(loops):
        a, b, c = (pts[k] for k in t)
        cr = (b - a).cross(c - a).z
        if abs(cr) > 1e-9:
            f.append(tuple(t) if cr * s > 0 else tuple(t[::-1]))
    g.add([(p.x, p.y, z) for p in pts], f, mat)


def inner(g, prof, z0, z1):
    n = len(prof)
    v = [(x, y, z0) for x, y in prof] + [(x, y, z1) for x, y in prof]
    a = sum(prof[i][0] * prof[(i + 1) % n][1] - prof[(i + 1) % n][0] * prof[i][1] for i in range(n))
    f = [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    g.add(v, f if a > 0 else [t[::-1] for t in f], C)


def girder_lod():
    g = Geo()
    p = mirror([(2.6, SOFFIT), (3.2, -1.5), (6.1, -1.02), (6.1, .25), (5.88, .25), (5.88, DECK)])
    g.extr(p, (0, 0, -19.975), (0, 0, 19.975), C)
    return g


# ------------------------------------------------------------------ track
RAILP = mirror([(.0725, -.174), (.0725, -.160), (.012, -.138), (.009, -.052), (.0325, -.040), (.0325, -.012), (.021, 0)])


def track():
    g = Geo()
    top, bot, ca = -.215, -.405, -.455
    for tx in TRACKS:
        g.extr([(1.42, DECK), (1.38, ca), (-1.38, ca), (-1.42, DECK)], (tx, 0, -19.99), (tx, 0, 19.99), CD, closed=False)
        for i in range(8):
            z = -17.5 + 5 * i
            c = .025
            # slab: chamfered top, four sides
            a, b = 1.1, 2.45
            v = [(tx + sx * a, bot, z + sz * b) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            v += [(tx + sx * a, top - c, z + sz * b) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            v += [(tx + sx * (a - c), top, z + sz * (b - c)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            f = [(k, k + 4, (k + 1) % 4 + 4, (k + 1) % 4) for k in range(4)] + [(k + 4, k + 8, (k + 1) % 4 + 8, (k + 1) % 4 + 4) for k in range(4)] + [(11, 10, 9, 8)]
            g.add(v, f, C, orient=False)
            g.box((tx, (bot + ca) / 2, z), (2.06, bot - ca, 4.8), CD, skip='-y+y')
            for j in range(8):
                fz = z - 2.1875 + .625 * j
                for s in (-1, 1):
                    x = tx + s * .75
                    y0, y1 = top, top + .05
                    w, wt, d, dt = .185, .16, .08, .062
                    v = [(x - w, y0, fz - d), (x + w, y0, fz - d), (x + w, y0, fz + d), (x - w, y0, fz + d),
                         (x - wt, y1, fz - dt), (x + wt, y1, fz - dt), (x + wt, y1, fz + dt), (x - wt, y1, fz + dt)]
                    g.add(v, [(7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], RUST)
        for i in range(7):
            g.lathe([(.26, ca), (.26, top + .035)], (tx, 0, -15 + 5 * i), (0, 1, 0), CD, 8, (False, True))
        for s in (-1, 1):                               # half bollards at the girder joint
            pts = [(tx + .26 * cos(a), .26 * sin(a)) for a in [pi * k / 4 for k in range(5)]]
            z0 = s * 19.985
            v = [(x, ca, z0 - s * z) for x, z in pts] + [(x, top + .035, z0 - s * z) for x, z in pts]
            n = 5
            g.add(v, [tuple(range(5, 10))] + [(k, k + 5, (k + 1) % 5 + 5, (k + 1) % 5) for k in range(5)], CD, orient=True)
        for s in (-1, 1):
            m = [RUST] * len(RAILP)
            for k in (5, 6, 7):
                m[k] = ST
            g.extr(RAILP, (tx + s * .75, 0, -20), (tx + s * .75, 0, 20), RUST, caps=(False, False), side_mats=m)
    return g


def track_lod():
    g = Geo()
    for tx in TRACKS:
        g.extr([(1.4, DECK), (1.4, -.455), (-1.4, -.455), (-1.4, DECK)], (tx, 0, -20), (tx, 0, 20), CD, closed=False)
        g.extr([(1.1, -.455), (1.1, -.215), (-1.1, -.215), (-1.1, -.455)], (tx, 0, -20), (tx, 0, 20), C, closed=False)
        for s in (-1, 1):
            g.extr([(.04, -.2), (.034, 0), (-.034, 0), (-.04, -.2)], (tx + s * .75, 0, -20), (tx + s * .75, 0, 20), ST, closed=False, side_mats=[RUST, ST, RUST])
    return g


# ------------------------------------------------------------------ piers
CAP_BOT, CAP_TOP = -7.3, -4.5


def rrect(hx, hz, r, y, n=7):
    """Rounded rectangle loop, n points per corner, clockwise in x-z so that lofts going up face outward."""
    out = []
    r = min(r, hx, hz)
    for q in range(4):
        cx, cz = (hx - r) * (1, -1, -1, 1)[q], (hz - r) * (1, 1, -1, -1)[q]
        for k in range(n):
            a = pi / 2 * (q + k / (n - 1))
            out.append((cx + r * cos(a), y, cz + r * sin(a)))
    return out[::-1]


def seats(g, detail=True):
    for sx in (-1, 1):
        for sz in (-1, 1):
            if detail:
                g.box((sx * 2.1, (CAP_TOP + SEAT) / 2 - .05, sz * .78), (1.15, SEAT - CAP_TOP + .1, .95), C, b=.04)
                g.cyl((sx * 2.1, SEAT, sz * .78), (sx * 2.1, SOFFIT, sz * .78), .36, ST, 12, caps=(False, True))
            else:
                g.box((sx * 2.1, (CAP_TOP + SOFFIT) / 2, sz * .78), (1.1, SOFFIT - CAP_TOP, .9), C, skip='-y')
    if detail:                                          # seismic stoppers between the girder ends
        for sx in (-1, 1):
            g.box((sx * .55, -4.42, 0), (.55, .5, 2.2), CD, b=.03)


def cap(g, hx0, hz0, r0, hx1=3.7, hz1=1.75, r1=.35, n=7, steps=6, detail=True):
    secs = []
    for i in range(steps + 1):
        t = i / steps
        e = 1 - math.sqrt(max(0, 1 - t * t)) if steps > 1 else t   # quarter-ellipse flare
        e = .55 * e + .45 * t * t
        secs.append(rrect(hx0 + (hx1 - hx0) * e, hz0 + (hz1 - hz0) * e, r0 + (r1 - r0) * t, CAP_BOT + (CAP_TOP - .5 - CAP_BOT) * t, n))
    secs.append(rrect(hx1, hz1, r1, CAP_TOP - .05, n))
    if detail:
        secs.append(rrect(hx1 - .05, hz1 - .05, r1 - .04, CAP_TOP, n))
    g.loft(secs, C, (True, True))
    seats(g, detail)
    return g


def shaft(hx, hz, r, n=7, groove=False):
    g = Geo()
    if groove:                                          # architectural recess down each broad face
        p = []
        for x, _, z in rrect(hx, hz, r, 0, n):
            p.append((x, z))
        q = []
        for i, (x, z) in enumerate(p):
            q.append((x, z))
            x2, z2 = p[(i + 1) % len(p)]
            if abs(z - z2) < 1e-6 and abs(x - x2) > 1:
                s = 1 if x2 > x else -1
                zi = z - math.copysign(.12, z)
                q += [(-s * .9, z), (-s * .75, zi), (s * .75, zi), (s * .9, z)]
        p = q
        g.loft([[(x, y, z) for x, z in p] for y in (0, 1)], C, (False, False))
    else:
        g.loft([rrect(hx, hz, r, 0, n), rrect(hx, hz, r, 1, n)], C)
    return g


def piers():
    ex = {'cap_bottom_y': CAP_BOT, 'cap_top_y': CAP_TOP, 'seat_y': SEAT, 'girder_soffit_y': SOFFIT}
    for name, a, gr in (('pier_round', (1.6, 1.6, 1.6), 0), ('pier_rect', (2.75, 1.25, .3), 1), ('pier_well', (3.3, 1.6, 1.6), 0)):
        K.obj(name + '_cap', cap(Geo(), *a), ao=3, extras=ex)
        K.obj(name + '_shaft', shaft(*a, groove=gr), ao=0, extras={'unit_height': 1})
        K.obj(name + '_cap_lod1', cap(Geo(), *a, n=2 if gr else 3, steps=2, detail=False), ao=3, extras=ex)
        K.obj(name + '_shaft_lod1', shaft(*a, n=2 if gr else 3), ao=0, extras={'unit_height': 1})
    # well foundation: y=0 is the shaft foot = top of the well cap
    g = Geo()
    g.lathe([(5.4, -2.6), (5.6, -2.4), (5.6, -.35), (5.35, 0), (0, .06)], (0, 0, 0), (0, 1, 0), C, 32)
    g.lathe([(5.0, -14), (5.0, -2.6)], (0, 0, 0), (0, 1, 0), CD, 32)
    g.lathe([(4.0, 0), (4.0, .45), (3.8, .55)], (0, 0, 0), (0, 1, 0), C, 32, (False, True))
    for i in range(3):                                  # fender/ladder rungs marks: mooring rings
        a = 2 * pi * i / 3
        g.box((5.62 * cos(a), -1.2, 5.62 * sin(a)), (.25, .5, .25), ST)
    K.obj('pier_well_base', g, ao=4)
    # twin-column portal pier that carries the truss bridges (bearings at x = +-6.6)
    g = Geo()
    g.box((0, -5.75, 0), (17.2, 2.5, 3.4), C, b=.18)
    for sx in (-1, 1):
        for sz in (-1, 1):
            g.box((sx * 6.6, -4.38, sz * .85), (1.5, .36, 1.2), C, b=.04)
        g.box((sx * 6.3, -7.35, 0), (3.6, .9, 3.0), C, b=.2)
    K.obj('pier_portal_cap', g, ao=4, extras={'cap_bottom_y': -7.6, 'seat_y': SEAT})
    g = Geo()
    for sx in (-1, 1):
        with g.at(sx * 6.3, 0, 0):
            g.loft([rrect(1.3, 1.2, .3, 0, 3), rrect(1.3, 1.2, .3, 1, 3)], C)
    K.obj('pier_portal_shaft', g, ao=0, extras={'unit_height': 1})
    # pile cap: y=0 at ground, shaft foot at y=+0.35
    g = Geo()
    g.box((0, -.85, 0), (8.6, 2.4, 8.6), C, b=.08)
    g.box((0, -2.15, 0), (9.6, .2, 9.6), CD)
    for x in (-2.9, 2.9):
        for z in (-2.9, 2.9):
            g.cyl((x, -7, z), (x, -2.2, z), .75, CD, 14, caps=(True, False))
    g.loft([rrect(2.2, 2.2, .5, .34, 3), rrect(2.0, 2.0, .5, .42, 3)], CD, (False, True))
    K.obj('pile_cap', g, ao=4, extras={'top_y': .35})


# ------------------------------------------------------------------ overhead line
WIRES = {'contact': [2.25, 5.0], 'messenger': [2.25, 6.4], 'feeder': [6.1, 8.25], 'protective': [5.75, 7.35]}


def insulator(g, p, q, r=.075, n=6, k=4, lite=False):
    p, q = V(p), V(q)
    L = (q - p).length
    if lite:
        g.lathe([(.03, 0), (r, L * .25), (r, L * .75), (.03, L)], p, q - p, INSUL, 5)
        return
    prof = [(.03, 0)]
    for i in range(k):
        h = L * (i + .3) / k
        prof += [(.035, h), (r, h + L * .28 / k), (.035, h + L * .5 / k)]
    prof.append((.03, L))
    g.lathe(prof, p, q - p, INSUL, n)


def cantilever(g, mx, s=1, tx=2.25, my=0, lite=False):
    """Hinged tubular cantilever from a mast face at x=mx (seen from the +X side) to the wire at tx."""
    X = lambda x: x * s
    d = mx - tx
    a, b = (X(mx), 6.85 + my), (X(mx), 5.45)
    f = lambda t, y: (X(mx - d * t), y, 0)
    insulator(g, (*a, 0), f(.2, 6.8), k=2, lite=lite)
    insulator(g, (*b, 0), f(.17, 5.65), k=3, lite=lite)
    g.tube([f(.2, 6.8), f(1.0, 6.62)], .025, GALV, 4)                      # top tube
    g.tube([f(.17, 5.65), f(1.0, 6.52)], .032, GALV, 4 if lite else 6)                    # bracket tube
    g.tube([f(.36, 5.86), f(.36, 5.55), f(1.0, 5.42)], .02, GALV, 4)       # registration tube
    g.tube([f(.78, 5.46), f(.86, 5.16), f(1.0, 5.015)], .014, GALV, 4)     # steady arm
    g.beam(f(1.0, 6.62), f(1.0, 6.4), .05, .05, GALV)


def mast():
    g = Geo()
    x = 5.42
    g.box((x, DECK + .11, 0), (.62, .24, .62), C, b=.03)
    g.box((x, DECK + .25, 0), (.5, .04, .5), GALV, skip='-y')
    g.hbeam((x, DECK + .26, 0), (x, 8.6, 0), .28, .3, GALV, .02, .016, up=(1, 0, 0), caps=True)
    for y in (5.45, 6.85):
        g.box((x - .1, y, 0), (.2, .16, .32), GALV)
    cantilever(g, x - .15)
    g.beam((x, 8.2, 0), (6.1, 8.55, 0), .06, .08, GALV)                    # feeder bracket
    g.beam((x, 7.75, 0), (6.0, 8.45, 0), .04, .04, GALV)
    insulator(g, (6.1, 8.55, 0), (6.1, 8.27, 0), k=2, n=5)
    g.beam((x, 7.35, 0), (5.75, 7.35, 0), .05, .06, GALV)
    return g


def mast_lod():
    g = Geo()
    x = 5.42
    g.box((x, 3.94, 0), (.26, 9.3, .2), GALV, skip='-y')
    g.beam((x, 6.85, 0), (2.25, 6.6, 0), .05, .06, GALV, caps=False)
    g.beam((x, 5.45, 0), (2.25, 6.5, 0), .05, .06, GALV, caps=False)
    g.beam((4.2, 5.55, 0), (2.25, 5.05, 0), .04, .04, GALV, caps=False)
    return g


def portal_ohe():
    g = Geo()
    for s in (-1, 1):
        g.box((s * 5.5, DECK + .1, 0), (.6, .22, .6), C, skip='-y')
        g.hbeam((s * 5.5, DECK + .2, 0), (s * 5.5, 7.98, 0), .28, .3, GALV, .02, .016, up=(1, 0, 0))
        g.beam((s * 5.5, 6.6, 0), (s * 4.55, 7.55, 0), .1, .1, GALV, caps=False)
    for y in (7.5, 7.95):
        g.beam((-5.66, y, 0), (5.66, y, 0), .16, .09, GALV)
    n = 14
    for i in range(n):                                  # lattice web
        a, b = -5.4 + 10.8 * i / n, -5.4 + 10.8 * (i + 1) / n
        g.beam((a, 7.5 if i % 2 else 7.95, 0), (b, 7.95 if i % 2 else 7.5, 0), .06, .05, GALV, caps=False)
    for s in (-1, 1):                                   # drop posts between the tracks carry the cantilevers
        g.beam((s * .45, 7.5, 0), (s * .45, 5.2, 0), .1, .1, GALV)
        with g.at(0, 0, 0, mx=(s < 0)):
            with g.at(4.5, 0, 0, mx=True):
                cantilever(g, 4.0, lite=True)
    return g


# ------------------------------------------------------------------ noise barriers
def barrier(glass):
    """Ten 1 m precast panels bolted on the parapet, top at +2.0 (glass: +1 m polycarbonate on top, to +3.0)."""
    g = Geo()
    xi, xo, nt = 5.905, 6.075, .022
    inn, out = [], []
    for i in range(10):
        z = -5 + i
        inn += [(xi + nt, z), (xi, z + nt), (xi, z + 1 - nt)]
        out += [(xo - nt, z), (xo, z + nt), (xo, z + 1 - nt)]
    inn.append((xi + nt, 5)); out.append((xo - nt, 5))
    for y0, y1 in ((.25, 2.0),):
        v = [(x, y, z) for y in (y0, y1) for x, z in out]
        n = len(out)
        g.add(v, [(k + n, k + 1 + n, k + 1, k) for k in range(n - 1)], C)
        v = [(x, y, z) for y in (y0, y1) for x, z in inn]
        g.add(v, [(k, k + 1, k + 1 + n, k + n) for k in range(n - 1)], C)
        g.add([(xi + nt, y1, -5), (xi + nt, y1, 5), (xo - nt, y1, 5), (xo - nt, y1, -5)], [(0, 1, 2, 3)], C)
    g.box((5.99, 2.03, 0), (.21, .06, 10), CD if not glass else ST, skip='-y')
    for z in (-5, 5):
        s = 1 if z > 0 else -1
        g.add([(xi + nt, .25, z), (xo - nt, .25, z), (xo - nt, 2, z), (xi + nt, 2, z)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], C)
    for i in range(10):                                 # fixing plates on the outside
        g.box((6.085, .42, -4.5 + i), (.02, .16, .5), ST, skip='-x')
    if glass:
        g.box((5.99, 2.53, 0), (.02, .94, 10), 'glass', skip='-y+y')
        g.box((5.99, 3.02, 0), (.07, .05, 10), ST)
        for i in range(6):
            g.box((5.99, 2.53, -4.96 + i * 1.984), (.1, .95, .06), ST, skip='-y+y')
    return g


def barrier_lod(glass):
    g = Geo()
    g.box((5.99, 1.15, 0), (.17, 1.8, 10), C, skip='-y')
    if glass:
        g.box((5.99, 2.53, 0), (.02, .96, 10), 'glass', skip='-y')
    return g


# ------------------------------------------------------------------ truss bridges
def truss(L, panels, top, w, paint):
    """Warren through truss. Chord centres at x=+-w. Sits on the same seats as the girders (y=-4.12)."""
    g, lo = Geo(), Geo()
    bc, bs = -3.38, 1.1                                 # bottom chord centre and depth
    e = L / 2 - .5
    P = 2 * e / panels
    zb = [-e + P * i for i in range(panels + 1)]
    zt = [-e + P * (i + .5) for i in range(panels)]
    tc = top - .5
    for s in (-1, 1):
        x = s * w
        g.box((x, bc, 0), (.8, bs, 2 * e + 1.0), paint, b=.04)
        g.box((x, tc, 0), (.8, 1.0, zt[-1] - zt[0] + .9), paint, b=.04)
        lo.box((x, bc, 0), (.8, bs, L), paint); lo.box((x, tc, 0), (.8, 1.0, zt[-1] - zt[0]), paint)
        for i in range(panels):
            for a, b in ((zb[i], zt[i]), (zt[i], zb[i + 1])):
                end = (i == 0 and a == zb[0]) or (i == panels - 1 and b == zb[-1])
                rising = a in zb
                p, q = (x, bc if rising else tc, a), (x, tc if rising else bc, b)
                if end:
                    g.beam(p, q, .8, .9, paint, b=.04, up=(1, 0, 0) if False else (0, 1, 0))
                else:
                    g.hbeam(p, q, .56, .62, paint, .05, .04, up=(1, 0, 0))
                lo.beam(p, q, .6, .7, paint, caps=False)
        # gusset plates with raised bolt fields, both faces of every node
        for zs, y0, dy, off in ((zb, bc, 1, .55), (zt, tc, -1, .5)):
            for z in zs:
                r = 1.55
                edge = abs(z) > e - .1 or z in (zt[0], zt[-1])
                pts = [(-r, 0), (r, 0), (r, .35), (.95, 1.5), (-.95, 1.5), (-r, .35)]
                if edge:
                    k = -1 if z > 0 else 1
                    pts = [(-.5 * k, 0), (r * k, 0), (r * k, .35), (1.45 * k, 1.5), (.2 * k, 1.5), (-.5 * k, .5)]
                for sx in (-1, 1):
                    xx = x + sx * .425
                    g.poly([(xx, y0 + dy * (off - .55 + v * 1.05), z + u) for u, v in pts], .05, paint, n=(1, 0, 0))
        for i in range(1, panels):                      # chord splice plates
            for zc in (zb[i] + P * .28,):
                g.box((x, bc, zc), (.86, .8, 1.1), paint, skip='-y+y')
                if zc < zt[-1]:
                    g.box((x, tc, zc), (.86, .72, 1.1), paint, skip='-y+y')
        for z in (-e, e):                               # bearings
            g.box((x, -4.03, z), (1.2, .2, .94), 'steel', b=.02)
            lo.box((x, -4.03, z), (1.2, .2, .94), 'steel')
    # floor system: cross beams at nodes and mid panel, stringers, deck with kerbs
    for i, z in enumerate(sorted(zb + zt)):
        g.hbeam((-w + .35, -2.45, z), (w - .35, -2.45, z), .5, 2.3 if z in zb else 1.7, paint, .05, .03)
    for x in (-3.0, -1.5, 1.5, 3.0):
        g.hbeam((x, -1.62, -e), (x, -1.62, e), .4, 1.0, paint, .04, .03)
    half = [(5.95, -1.12), (5.95, -.2), (5.75, -.2), (5.75, DECK), (4.95, DECK), (4.95, -.38), (4.10, -.38), (4.10, DECK)]
    g.extr(mirror(half), (0, 0, -L / 2 + .03), (0, 0, L / 2 - .03), C)
    lo.box((0, -.92, 0), (11.9, .4, L), C)
    for i in range(panels):                             # bottom laterals
        for s in (-1, 1):
            g.beam((-s * (w - .4), -3.75, zb[i]), (s * (w - .4), -3.75, zb[i + 1]), .25, .2, paint, caps=False)
    # top struts and K laterals
    ty = tc + .2
    for i, z in enumerate(zt):
        portal = i in (0, panels - 1)
        g.hbeam((-w + .35, ty, z), (w - .35, ty, z), .4, .5, paint, .04, .03)
        lo.beam((-w, ty, z), (w, ty, z), .4, .5, paint, caps=False)
        low = max(7.35, tc - (2.4 if portal else 1.5))
        g.hbeam((-w + .35, low, z), (w - .35, low, z), .3, .3, paint, .03, .025)
        n = 6                                           # sway frame lattice
        xs = [-w + .4 + (2 * w - .8) * k / n for k in range(n + 1)]
        for k in range(n):
            g.beam((xs[k], low if k % 2 == 0 else ty - .2, z), (xs[k + 1], ty - .2 if k % 2 == 0 else low, z), .14, .14, paint, caps=False)
        if i < panels - 1:
            zm = (z + zt[i + 1]) / 2
            for s in (-1, 1):
                g.beam((s * (w - .35), ty, z), (-s * (w - .35), ty, zt[i + 1]), .28, .24, paint, caps=False)
                lo.beam((s * w, ty, z), (-s * w, ty, zt[i + 1]), .28, .24, paint, caps=False)
    # maintenance walkway, handrail and inspection ladder
    for s in (-1, 1):
        g.rail([(s * 5.85, -.2, -L / 2 + .3), (s * 5.85, -.2, L / 2 - .3)], 'steel', h=1.1, step=2.5)
        g.rail([(s * (w + .3), tc + .5, zt[0]), (s * (w + .3), tc + .5, zt[-1])], 'steel', h=1.0, step=3.0)
    d = (V(0, tc, zt[0]) - V(0, bc, zb[0]))
    g.ladder((w, bc + d.y * .1 + .5, zb[0] + d.z * .1 - .32), (w, tc + .5, zt[0] - .32), 'steel', up=(0, 0, -1))
    return g, lo


# ------------------------------------------------------------------ tunnel
AX, RO, RI = 2.6, 6.55, 6.0


def arc_ring(g, r, z0, z1, n, mat, inward, a0=0, a1=360):
    """Cylinder skin about the tunnel axis, angle from +X counter-clockwise."""
    k = [math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    v = [(r * cos(a), AX + r * sin(a), z) for z in (z0, z1) for a in k]
    m = n + 1
    f = [(i, i + 1, i + 1 + m, i + m) for i in range(n)]
    g.add(v, [t[::-1] for t in f] if inward else f, mat)


def annulus(g, r0, r1, z, s, n, mat, a0=0, a1=360):
    k = [math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    v = [(r * cos(a), AX + r * sin(a), z) for r in (r0, r1) for a in k]
    m = n + 1
    f = [(i, i + m, i + 1 + m, i + 1) for i in range(n)]
    g.add(v, f if s > 0 else [t[::-1] for t in f], mat)


def invert_ends(g, n):
    """Close the end faces of the invert fill so that an open tunnel end does not show its hollow inside."""
    a0 = math.asin((AX - DECK) / RI)
    arc = [(-RI * cos(t), AX - RI * sin(t)) for t in [a0 + (pi - 2 * a0) * i / n for i in range(n + 1)]]
    for z in (-.5, .5):
        for l in (arc, *([(s * 4.02, DECK), (s * RI * cos(a0), DECK), (s * math.sqrt(RI ** 2 - (AX - .85) ** 2), .85), (s * 4.02, .85)][::s] for s in (-1, 1))):
            g.add([(x, y, z) for x, y in l], [tuple(range(len(l)))[::1 if z > 0 else -1]], C)


def tunnel_unit():
    g = Geo()
    ya = lambda y: math.degrees(math.asin((y - AX) / RI))
    lo = ya(-1.1)
    n = 40
    arc_ring(g, RO, -.5, .5, n, C, False)
    gap = .02                                           # ring joint groove
    arc_ring(g, RI, -.5 + gap, .5 - gap, n, C, True, lo, 180 - lo)
    for s in (-1, 1):
        z = s * (.5 - gap)
        k0, k1 = min(z, s * .5), max(z, s * .5)
        arc_ring(g, RI + .025, k0, k1, n, CD, True, lo, 180 - lo)
        annulus(g, RI, RI + .025, z, s, n, CD, lo, 180 - lo)
        annulus(g, RI, RO, s * .5, s, n, C)
    # invert fill and walkways as one profile
    yw, xw = .85, 4.02
    xb = math.sqrt(RI ** 2 - (AX - DECK) ** 2)
    ang = [math.degrees(math.asin((yw - AX) / RI))]
    xe = math.sqrt(RI ** 2 - (AX - yw) ** 2)
    prof = [(xe, yw), (xw + .03, yw), (xw, yw - .03), (xw, DECK), (-xw, DECK), (-xw, yw - .03), (-xw - .03, yw), (-xe, yw)]
    v = [(x, y, z) for z in (-.5, .5) for x, y in prof]
    k = len(prof)
    g.add(v, [(i, i + 1, i + 1 + k, i + k) for i in range(k - 1)], C)
    invert_ends(g, 6)
    # segment longitudinal joints and key pockets
    for i, a in enumerate((18, 62, 106, 150)):
        a = math.radians(a)
        o = V(cos(a), sin(a), 0)
        g.box(V(0, AX, 0) + o * (RI - .001), (.012, .05, .96), CD, R=(o, Vector((-o.y, o.x, 0)), Vector((0, 0, 1))), skip='-z+z+x')
    # handrail and cable trays on both walls
    for s in (-1, 1):
        for y, r in ((1.9, .025),):
            xh = math.sqrt(RI ** 2 - (y - AX) ** 2) - .12
            g.beam((s * xh, y, -.5), (s * xh, y, .5), .05, .05, ST, caps=False)
        for y in (-.35, .0, .35):                       # trays under the walkway edge
            g.box((s * (xw - .09), y, 0), (.16, .035, 1), ST, skip='-z+z' + ('+x' if s > 0 else '-x'))
            g.box((s * (xw - .09), y + .045, 0), (.1, .055, 1), 'rubber', skip='-z+z-y')
    return g


def tunnel_lod():
    g = Geo()
    n = 16
    arc_ring(g, RO, -.5, .5, n, C, False)
    lo = math.degrees(math.asin((-.9 - AX) / RI))
    arc_ring(g, RI, -.5, .5, n, C, True, lo, 180 - lo)
    xw, yw = 4.02, .85
    prof = [(5.75, yw), (xw, yw), (xw, DECK), (-xw, DECK), (-xw, yw), (-5.75, yw)]
    k = len(prof)
    g.add([(x, y, z) for z in (-.5, .5) for x, y in prof], [(i, i + 1, i + 1 + k, i + k) for i in range(k - 1)], C)
    invert_ends(g, 3)
    return g


def tunnel_fit():
    """Wall lamp, leaky feeder clip and overhead conductor drop: place every 10 m or so."""
    g = Geo()
    for s in (-1, 1):
        a = math.radians(33 if s > 0 else 147)
        o = V(cos(a), sin(a), 0)
        c = V(0, AX, 0) + o * (RI - .07)
        R = (Vector((-o.y, o.x, 0)) * s, -o * s, Vector((0, 0, 1)))
        R = (R[0], R[1], R[0].cross(R[1]))
        g.box(c, (.22, .1, 1.3), ST, b=.015, R=R)
        g.box(c - o * .055, (.13, .03, 1.15), 'light_cool', R=R)
        x = s * 2.25
        yt = AX + math.sqrt(RI ** 2 - x * x)
        g.beam((x + s * .55, yt - .2, 0), (x + s * .55, 6.1, 0), .1, .1, ST)
        g.box((x + s * .55, yt - .06, 0), (.36, .1, .36), ST)
        insulator(g, (x + s * .55, 6.2, 0), (x, 6.42, 0), k=3)
        g.tube([(x + s * .55, 6.1, 0), (x + s * .3, 5.3, 0), (x, 5.02, 0)], .018, ST, 4)
    return g


def horseshoe(r, y0, n, y1=None, k=1.0):
    """Arch opening: straight legs from y0 to the axis, then a semicircle."""
    pts = [(r * k, y0)]
    pts += [(r * cos(pi * i / n) * (k if i in (0, n) else 1), AX + r * sin(pi * i / n)) for i in range(n + 1)]
    pts += [(-r * k, y0)]
    return pts


def portal():
    """Mountain portal. z=0 is the headwall, the open mouth faces -Z, bored tunnel continues to +Z (3 m stub).
    The entrance hood flares over 18 m and ends in a raked bell mouth to soften the pressure wave."""
    g = Geo()
    n = 28
    th = .6
    y0 = -1.4
    ri = 6.0

    def sec(z, r, t, rake=0):
        i = horseshoe(r, y0, n)
        o = horseshoe(r + t, y0, n)
        zz = lambda y: z - rake * (1 - max(0, min(1, (y - y0) / (AX + r - y0))))    # foot reaches out further than the crown
        return [(x, y, zz(y)) for x, y in i], [(x, y, zz(y)) for x, y in o]
    st = [(3, ri, th, 0), (0, ri, th, 0), (-6, 6.15, th, 0), (-11, 6.5, th, 0), (-14.5, 7.2, .62, 1.6), (-17, 8.5, .66, 4.5)]
    S = [sec(*a) for a in st]
    g.loft([s[0] for s in S], C, closed=False)                       # inside
    g.loft([s[1] for s in S][::-1], C, closed=False)                 # outside
    m = len(S[-1][0])
    a, b = S[-1]
    lip = [(x * 1.02, y + (.1 if y > AX else 0), z - .28) for x, y, z in a]
    lop = [(x * 1.0, y, z - .28) for x, y, z in b]
    g.loft([a, lip, lop, b], C, closed=False)                        # rounded lip
    a, b = S[0]
    g.add(a + b, [(i, i + m, i + 1 + m, i + 1) for i in range(m - 1)], C, orient=False)
    # pressure-relief windows in the hood roof with raised frames
    for z in (-4, -7.6, -11):
        for s in (-1, 1):
            ang = math.radians(90 - s * 34)
            r = {-4: 6.1, -7.6: 6.27, -11: 6.5}[z] + th
            o = V(cos(ang), sin(ang), 0)
            c = V(0, AX, z) + o * (r + .02)
            t = Vector((-o.y, o.x, 0))
            R = (t, o, t.cross(o))
            g.box(c, (2.2, .3, 2.3), C, b=.06, R=R)
            g.box(c + o * .13, (1.7, .06, 1.8), 'glass_dark', R=R)
            for k in range(5):
                g.box(c + o * .17 + V(0, 0, -.7 + k * .35), (1.7, .05, .06), ST, R=R)
    # headwall with stepped coping, buttresses and wing walls
    hw = 13.5
    top = 12.6
    outer = [(-hw, y0), (hw, y0), (hw, 8.6), (9.2, top), (-9.2, top), (-hw, 8.6)]
    hole = [(x, y) for x, y in horseshoe(ri + th - .02, y0 + .001, n)]
    g.extr(outer, (0, 0, -.45), (0, 0, .45), C, holes=[hole])
    for p, q in (((-hw, 8.6), (-9.2, top)), ((-9.2, top), (9.2, top)), ((9.2, top), (hw, 8.6))):
        g.beam((*p, 0), (*q, 0), 1.3, .4, CD, b=.05, ext=.12)
    for s in (-1, 1):
        x = s * 11.2
        g.add([(x - .5, y0, -.4), (x + .5, y0, -.4), (x + .5, 9.6, -.4), (x - .5, 9.6, -.4), (x - .5, y0, -3.0), (x + .5, y0, -3.0), (x + .5, 9.6, -.9), (x - .5, 9.6, -.9)],
              [(5, 4, 7, 6), (4, 0, 3, 7), (1, 5, 6, 2), (6, 7, 3, 2)], C, orient=True)
        # wing wall sloping down along the cutting
        v = [(s * (hw - .3), y0, .3), (s * (hw + 5), y0, -16), (s * (hw + 5), .8, -16), (s * (hw - .3), 8.7, .3)]
        v += [(p[0] + s * .7, p[1], p[2] + .45) for p in v]
        g.add(v, [(0, 1, 2, 3), (7, 6, 5, 4), (3, 2, 6, 7), (1, 5, 6, 2), (0, 3, 7, 4)], C, orient=True)
        g.beam((s * (hw + .35), 8.75, .1), (s * (hw + 5.35), .95, -15.9), .95, .25, CD, b=.04)
        for i in range(5):                              # weep holes
            t = (i + .8) / 6
            g.lathe([(.1, 0), (.1, .015)], (s * (hw + 5 * t), y0 + 1.6, -16 * t), (-s * .954, 0, -.298), 'rubber', 8, (False, True))
    # drainage channel over the headwall and parapet rail
    g.rail([(-hw, 8.85, .3), (-9.2, top + .2, .3), (9.2, top + .2, .3), (hw, 8.85, .3)], ST, h=1.1, step=2.0)
    # name plate, lamps, floor and walkways through the hood
    g.box((0, 10.75, -.5), (6.0, 1.2, .1), 'sign_blue', b=.03)
    g.box((0, 10.75, -.565), (5.6, .06, .02), 'roof_white')
    xw, yw = 4.02, .85
    prof = [(6.2, yw), (xw + .03, yw), (xw, yw - .03), (xw, DECK), (-xw, DECK), (-xw, yw - .03), (-xw - .03, yw), (-6.2, yw)]
    k = len(prof)
    g.add([(x, y, z) for z in (-11, 3) for x, y in prof], [(i, i + 1, i + 1 + k, i + k) for i in range(k - 1)], C)
    for s in (-1, 1):                                   # inner end of the walkways
        g.add([(s * a, b, 3) for a, b in ((xw, DECK - .3), (6.0, DECK - .3), (6.1, yw), (xw, yw))], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], C)
    for s in (-1, 1):                                   # walkway ramps down to the formation at the mouth
        v = [(s * xw, DECK, -16.5), (s * 7.2, DECK, -16.5), (s * 6.35, yw, -11), (s * xw, yw, -11), (s * xw, DECK, -11), (s * 6.35, DECK, -11)]
        g.add(v, [(0, 1, 2, 3), (0, 3, 4), (1, 5, 2), (4, 3, 2, 5)], C, orient=True)
    g.box((0, DECK - .35, -11.5), (20, .7, 19), CD, skip='-y')
    for s in (-1, 1):
        g.box((s * 7.6, 7.6, -.62), (.5, .35, .35), ST, b=.03)
        g.box((s * 7.6, 7.42, -.66), (.4, .04, .26), 'light_warm')
    return g


# ------------------------------------------------------------------ build
only = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else []
K.obj('girder_40', girder(), ao=2.5, extras={'length': 39.95, 'lift_x': 2.75, 'lift_z': 16.8})
K.obj('girder_40_lod1', girder_lod(), ao=2.5)
base = girder()
K.obj('track_40', track(), ao=.8, occ=[base], extras={'track_x': 2.25, 'slab_pitch': 5.0})
K.obj('track_40_lod1', track_lod(), ao=.8, occ=[base])
piers()
K.obj('ohe_mast', mast(), ao=1.2, extras={**{'wire_' + k: v for k, v in WIRES.items()}, 'side': '+x, rotate 180 about Y for the other track'})
K.obj('ohe_mast_lod1', mast_lod(), ao=0)
K.obj('ohe_portal', portal_ohe(), ao=1.0, extras={'wire_contact': [2.25, 5.0], 'wire_messenger': [2.25, 6.4]})
for gl in (0, 1):
    nm = 'noise_barrier_glass_10' if gl else 'noise_barrier_10'
    K.obj(nm, barrier(gl), ao=1.0)
    K.obj(nm + '_lod1', barrier_lod(gl), ao=0)
# real bridges: 70 m class, 100 m = 14.6 m tall x 14.3 m wide, 130 m = 18 m tall x 14.9 m wide
for L, pn, top, w in ((60, 6, 8.9, 6.6), (100, 10, 10.6, 6.7), (130, 12, 14.0, 7.0)):
    g, lo = truss(L, pn, top, w, 'steel')
    K.obj(f'truss_{L}', g, ao=3.5, extras={'length': L, 'bearing_x': w})
    K.obj(f'truss_{L}_lod1', lo, ao=3.5)
K.obj('tunnel_ring', tunnel_unit(), ao=0 if False else 2.0, extras={'axis_y': AX, 'outer_r': RO, 'inner_r': RI})
K.obj('tunnel_ring_lod1', tunnel_lod(), ao=2.0)
K.obj('tunnel_fitting', tunnel_fit(), ao=0)
K.obj('portal', portal(), ao=6, extras={'mouth': '-z', 'hood_length': 21, 'axis_y': AX})
K.export()
