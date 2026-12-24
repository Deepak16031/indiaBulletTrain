"""props.glb: India along the line, for instancing. Run: Blender -b --factory-startup -P assets/src/props.py
y=0 is the ground (boat: waterline). Buildings face +z. Trees carry normals that point out of the crown, so they shade softly."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from linekit import *

K = Kit('props')
C, CD, ST, RB, GD, WH = 'concrete', 'concrete_dark', 'steel', 'rubber', 'glass_dark', 'roof_white'
DK = 'accent#33373a'
WOOD = 'wood'
pi, cos, sin = math.pi, math.cos, math.sin


# ------------------------------------------------------------------ trees
def ico(sub):
    t = (1 + 5 ** .5) / 2
    v = [V(*p).normalized() for p in ((-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1))]
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
         (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(sub):
        mid, nf = {}, []

        def m(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                mid[k] = len(v); v.append(((v[a] + v[b]) / 2).normalized())
            return mid[k]
        for a, b, c in f:
            x, y, z = m(a, b), m(b, c), m(c, a)
            nf += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        f = nf
    if not sub:                                 # pole up: the widest ring has ten vertices, no pointed corners
        q = math.atan2(1, t)
        v = [V(p.x * cos(q) - p.y * sin(q), p.x * sin(q) + p.y * cos(q), p.z) for p in v]
    return v, f


def clump(g, c, r, mat, rnd, sub=1, rough=.22, core=None, flat=.55):
    """Lumpy foliage mass: noisy ellipsoid, flattened underside, normals blended out of the whole crown."""
    c, r = V(c), V(r) if not isinstance(r, (int, float)) else V(r, r, r)
    core = c if core is None else V(core)
    v, f = ico(sub)
    ph = [rnd.uniform(0, 6.3) for _ in range(6)]
    P = []
    for p in v:
        k = 1 + rough * (sin(p.x * 4 + ph[0]) * sin(p.y * 5 + ph[1]) + .8 * sin(p.z * 5 + ph[2]) * cos(p.x * 3 + ph[3])) + rnd.uniform(-rough, rough) * .55
        y = p.y * (flat if p.y < 0 else 1)
        P.append(V(c.x + p.x * r.x * k, c.y + y * r.y * k, c.z + p.z * r.z * k))
    ns = []
    for t in f:
        fn = (P[t[1]] - P[t[0]]).cross(P[t[2]] - P[t[0]]).normalized()
        ns.append([((P[i] - c).normalized() * .55 + (P[i] - core).normalized() * .45 + fn * .16).normalized() for i in t])
    g.add(P, f, mat, normals=ns)


def leaves(g, spots, n, size, mats, rnd, core, droop=.35):
    """Leafy sprays scattered over the clumps: folded kites, two triangles each."""
    core = V(core)
    spots = [(V(c), r) for c, r in spots]
    tot = sum(r[0] * r[2] + r[1] * r[0] for _, r in spots)
    done = []
    for c, r in spots:
        c = V(c)
        for _ in range(round(n * (r[0] * r[2] + r[1] * r[0]) / tot)):
            best = None
            for _ in range(60):                 # best of ten visible candidates: even cover, no bald patches
                u = rnd.uniform(-.55, 1)
                a = rnd.uniform(0, 2 * pi)
                q = math.sqrt(1 - u * u)
                d = V(q * cos(a), u, q * sin(a))
                p = c + V(d.x * r[0], d.y * r[1] * (.6 if u < 0 else 1), d.z * r[2]) * rnd.uniform(.95, 1.1)
                if any(((p.x - e.x) / (w[0] * .92)) ** 2 + ((p.y - e.y) / (w[1] * .92)) ** 2 + ((p.z - e.z) / (w[2] * .92)) ** 2 < 1 for e, w in spots if V(e) != c):
                    continue
                gap = min(((p - e).length for e in done), default=9)
                if best is None or gap > best[0]:
                    best = (gap, p, d, (best[3] if best else 0) + 1)
                else:
                    best = (*best[:3], best[3] + 1)
                if best[3] >= 10:
                    break
            if best is None:
                continue
            _, p, d, _ = best
            done.append(p)
            out = (d + V(rnd.uniform(-.6, .6), rnd.uniform(-.5, .5), rnd.uniform(-.6, .6))).normalized()
            dn = (out + V(0, -droop - rnd.random() * .5, 0)).normalized()
            sd = dn.cross(d + V(.01, .02, .03)).normalized()
            s = size * rnd.uniform(.65, 1.3)
            nr = ((p - core).normalized() * .7 + d * .5 + V(0, .15, 0)).normalized()
            q4 = [p - dn * s * .35, p + sd * s * .42 + d * .06 * s, p + dn * s * .85, p - sd * s * .42 + d * .06 * s]
            g.add(q4, [(0, 1, 2), (0, 2, 3)], mats[rnd.random() < .38], normals=[nr, nr])


def branch(g, pts, r0, r1, n=6, mat=WOOD):
    k = len(pts)
    g.tube(pts, [r0 + (r1 - r0) * (i / (k - 1)) ** .8 for i in range(k)], mat, n)


def broadleaf(seed, H, trunk, tr, spots, core, n, size, tint, sub=1, big=99):
    rnd = seeded(seed)
    g = Geo()
    branch(g, [(0, -.3, 0), (tr * .1, trunk * .25, 0), (tr * .4, trunk * .7, tr * .2), (tr * .2, trunk * 1.15, 0)], tr * 1.5, tr * .75, 7)
    for i, (c, r) in enumerate(spots):
        c = V(c)
        s = V(tr * .3, trunk * rnd.uniform(.75, 1.05), 0)
        m = s.lerp(c, .5) + V(0, -.12 * (c - s).length * .4, 0)
        if (c - s).length > 1:
            branch(g, [s, m, s.lerp(c, .92)], tr * .5, tr * .14, 5)
        clump(g, c, r, 'foliage#' + tint[1], rnd, sub if i < big else 0, core=core)
    leaves(g, spots, n, size, ('foliage#' + tint[0], 'foliage#' + tint[2]) if len(tint) > 2 else ('foliage#' + tint[0], 'foliage#' + tint[1]), rnd, core)
    return g


def lod_tree(seed, trunk, tr, blobs, core, tint):
    rnd = seeded(seed)
    g = Geo()
    g.tube([(0, 0, 0), (0, trunk * 2.0, 0)], [tr * 1.25, tr * .8], WOOD, 4)
    for c, r in blobs:
        clump(g, c, r, 'foliage#' + tint, rnd, 0, rough=.09, core=core)
    return g


def ringspots(rnd, n, R, y, r, jy=.5, a0=0):
    out = []
    for i in range(n):
        a = a0 + 2 * pi * i / n + rnd.uniform(-.25, .25)
        k = rnd.uniform(.85, 1.15)
        out.append(((R * k * cos(a), y + rnd.uniform(-jy, jy), R * k * sin(a)), tuple(q * rnd.uniform(.88, 1.12) for q in r)))
    return out


def trees():
    r = seeded(3)
    # neem: open rounded crown, feathery light green
    sp = ringspots(r, 5, 2.7, 6.6, (2.0, 1.5, 2.0)) + ringspots(r, 3, 1.5, 8.7, (1.7, 1.35, 1.7), a0=.6) + [((0, 9.9, 0), (1.35, 1.0, 1.35))]
    g = broadleaf(11, 11, 3.4, .30, sp, (0, 6.5, 0), 380, .62, ('6c8a3a', '56742f', '7f9c48'), big=5)
    K.obj('tree_neem', g, ao=3, floor=0, lo=.34)
    K.obj('tree_neem_lod1', lod_tree(1, 3.6, .3, [((.5, 6.9, .3), (4.2, 2.4, 4.1)), ((-.9, 8.5, -.6), (3.2, 2.4, 3.2))], (0, 6.4, 0), '647f36'), ao=3, floor=0, lo=.5)
    # mango: dense dark dome that starts low
    sp = ringspots(r, 6, 2.6, 4.2, (1.9, 1.6, 1.9), .25) + ringspots(r, 3, 1.4, 6.2, (1.8, 1.5, 1.8), .2, .5) + [((0, 7.3, 0), (1.5, 1.05, 1.5))]
    g = broadleaf(12, 8.5, 2.2, .36, sp, (0, 4, 0), 360, .60, ('3a5a25', '2f4b20', '4a692a'), big=5)
    K.obj('tree_mango', g, ao=3, floor=0, lo=.34)
    K.obj('tree_mango_lod1', lod_tree(2, 2.2, .36, [((.2, 4.4, 0), (4.3, 2.4, 4.2)), ((-.8, 5.9, .6), (3.4, 2.3, 3.3))], (0, 4, 0), '35521f'), ao=3, floor=0, lo=.5)
    # banyan: 24 m spread, buttressed multi-stem trunk, aerial roots
    sp = ringspots(r, 9, 8.4, 7.4, (3.3, 2.2, 3.3), .6) + ringspots(r, 6, 4.4, 9.8, (3.2, 2.2, 3.2), .5, .4) + [((.4, 11.6, 0), (3.2, 1.9, 3.2))]
    g = Geo()
    rnd = seeded(13)
    for i in range(7):
        a = 2 * pi * i / 7
        d = V(cos(a), 0, sin(a))
        branch(g, [d * 1.75 + V(0, -.3, 0), d * .85 + V(0, 1.1, 0), d * .55 + V(0, 3.0, 0), d * 1.3 + V(0, 5.0, 0)], .5, .42, 6)
    for i, (c, q) in enumerate(sp):
        c = V(c)
        if i < 15:
            b = c.normalized()
            h = V(c.x, 0, c.z).normalized()
            branch(g, [h * .8 + V(0, 4.0 + .2 * (i % 3), 0), h * (V(c.x, 0, c.z).length * .5) + V(0, 6.1 + (i > 8), 0), c + V(0, -.4, 0)], .42, .12, 5)
        clump(g, c, q, 'foliage#3a562a', rnd, 0 if i in (10, 12, 14) else 1, core=(0, 6, 0))
        if i < 9:
            for k in range(3):
                a = rnd.uniform(0, 6.28)
                p = V(c.x * rnd.uniform(.6, 1.0) + cos(a), 0, c.z * rnd.uniform(.6, 1.0) + sin(a))
                w = .09 if k else .17
                branch(g, [p + V(0, -.2, 0), p + V(rnd.uniform(-.1, .1), 3, rnd.uniform(-.1, .1)), p + V(0, 7.0, 0)], w * 1.2, w, 3 if k else 5)
    leaves(g, sp, 474, 1.0, ('foliage#4a6731', 'foliage#5d7839'), rnd, (0, 6, 0))
    K.obj('tree_banyan', g, ao=4, floor=0, lo=.3)
    K.obj('tree_banyan_lod1', lod_tree(3, 5, 1.1, [((.6, 7.8, .4), (11.2, 3.0, 11.0)), ((-1.6, 9.7, -1.0), (8.0, 3.3, 8.0))], (0, 5, 0), '46622f'), ao=4, floor=0, lo=.5)
    # shrub: thorny babul scrub
    sp = [((0, .7, 0), (.85, .6, .8)), ((.75, .55, .3), (.6, .45, .55)), ((-.6, .5, -.4), (.65, .42, .6))]
    g = Geo()
    rnd = seeded(14)
    for i in range(6):
        a = 2 * pi * i / 6
        branch(g, [(0, 0, 0), (.35 * cos(a), .5, .35 * sin(a)), (.85 * cos(a + .3), 1.15, .85 * sin(a + .3))], .035, .012, 3)
    for c, q in sp:
        clump(g, c, q, 'foliage#5a6433', rnd, 0, core=(0, .1, 0))
    leaves(g, sp, 110, .34, ('foliage#7d8443', 'foliage#949752'), rnd, (0, .1, 0))
    K.obj('shrub', g, ao=1, floor=0, lo=.4)
    g = Geo()
    for c, q in sp[:2]:
        clump(g, (c[0], c[1] - .22, c[2]), tuple(1.2 * k for k in q), 'foliage#6c7539', rnd, 0, rough=.12, core=(0, .1, 0), flat=.9)
    K.obj('shrub_lod1', g, ao=1, floor=0, lo=.5)


def palm(seed=5):
    rnd = seeded(seed)
    g = Geo()
    H = 9.6
    tp = lambda t: V(1.5 * t * t, H * t, .35 * sin(t * 2.4))
    pts = [tp(i / 9) for i in range(10)]
    g.tube([(-.02, -.3, 0)] + pts, [.33, .27, .19, .175, .165, .16, .155, .15, .145, .14, .15], 'wood#7c6a55', 7)
    top = pts[-1]
    clump(g, top + V(0, .05, 0), (.24, .3, .24), WOOD, rnd, 0)
    for i in range(6):                                      # coconuts
        a = 2 * pi * i / 6
        g.lathe([(0, -.15), (.13, -.06), (.13, .07), (0, .15)], top + V(.26 * cos(a), -.12 - .08 * (i % 2), .26 * sin(a)), (0, 1, 0), 'foliage#8a8a3a', 5)
    n = 15
    for i in range(n):
        a = i * 2.39996 + rnd.uniform(-.15, .15)
        lift = 1.05 - 1.5 * (i / n) + rnd.uniform(-.1, .1)      # inner fronds rise, old ones hang
        L = rnd.uniform(3.3, 4.1)
        h = V(cos(a), 0, sin(a))
        sg = 7
        P, T = [top.copy()], []
        ang = lift
        for k in range(sg):
            d = h * cos(ang) + V(0, sin(ang), 0)
            T.append(d); P.append(P[-1] + d * L / sg)
            ang -= .16 + .06 * k
        T.append(T[-1])
        sd = V(-h.z, 0, h.x)
        mat = 'foliage#9a8a4a' if i >= n - 2 else ('foliage#5f7d34' if i % 3 else 'foliage#7b9440')
        g.tube([P[0], P[2], P[4], P[-1]], [.05, .04, .03, .01], 'foliage#8a8a3a', 3)
        for k in range(sg):
            for half in (0, .5):
                if k == sg - 1 and half:
                    continue
                p = P[k].lerp(P[k + 1], half)
                t = (k + half) / sg
                w = 1.02 * math.sin(pi * min(1, .16 + t * .86)) ** .7 + .1
                d = T[k]
                up = sd.cross(d)
                up = up if up.y > 0 else -up
                for s in (-1, 1):
                    tip = p + sd * s * w * .82 + d * w * .62 - V(0, w * (.42 + .15 * rnd.random()), 0)
                    nr = (up + sd * s * .45).normalized()
                    v = [p - d * .02, p + d * L / sg * .47, tip]
                    g.add(v, [(0, 1, 2) if s < 0 else (1, 0, 2)], mat, normals=[nr])
    return g


def palm_lod():
    g = Geo()
    top = V(1.5, 9.6, .24)
    g.tube([(0, 0, 0), (.4, 5, .2), top], [.26, .17, .15], 'wood#7c6a55', 3)
    for i in range(9):
        a = 2 * pi * i / 9
        lift = (.7, .1, -.45)[i % 3]
        h, sd = V(cos(a), 0, sin(a)), V(-sin(a), 0, cos(a))
        m = top + h * 1.9 * cos(lift) + V(0, 1.9 * sin(lift), 0)
        e = m + h * 1.5 * cos(lift - .7) + V(0, 1.5 * sin(lift - .7), 0)
        n1 = (V(0, 1, 0) - h * sin(lift)).normalized()
        for s in (-1, 1):
            v = [top, m, m + sd * s * .72 - V(0, .35, 0), e]
            f = [(0, 1, 2), (1, 3, 2)]
            g.add(v, f if s < 0 else [t[::-1] for t in f], 'foliage#6a8739', normals=[(n1 + sd * s * .4).normalized()] * 2)
    return g


# ------------------------------------------------------------------ building parts
def win(g, c, w, h, face, shade=True, bars=1, frame=WH, glass=GD, sill=False):
    """Window on a wall. face: '+z','-z','+x','-x'. c is on the wall plane."""
    ry = {'+z': 0, '+x': 90, '-z': 180, '-x': -90}[face]
    with g.at(*c, ry=ry):
        g.box((0, 0, .025), (w + .14, h + .14, .05), frame, skip='-z')
        g.add([(-w / 2, -h / 2, .054), (w / 2, -h / 2, .054), (w / 2, h / 2, .054), (-w / 2, h / 2, .054)], [(0, 1, 2, 3)], glass)
        for i in range(bars):
            x = -w / 2 + w * (i + 1) / (bars + 1)
            g.box((x, 0, .06), (.05, h, .02), frame, skip='-z-y+y')
        if shade:
            g.box((0, h / 2 + .16, .26), (w + .4, .08, .52), C, skip='-z')
        if sill:
            g.box((0, -h / 2 - .1, .06), (w + .24, .07, .12), C, skip='-z')


def door(g, c, w, h, face, col='wood#6b4226'):
    ry = {'+z': 0, '+x': 90, '-z': 180, '-x': -90}[face]
    with g.at(*c, ry=ry):
        g.box((0, h / 2, .02), (w + .18, h + .09, .05), WH, skip='-z-y')
        g.box((0, h / 2, .04), (w, h, .06), col, skip='-z-y')
        for s in (-1, 1):
            g.box((s * w * .24, h * .5, .078), (w * .36, h * .8, .02), col, skip='-z')


def parapet(g, x0, x1, z0, z1, y, h, mat, t=.13, cap=True):
    xm, zm = (x0 + x1) / 2, (z0 + z1) / 2
    for c, s in (((xm, z0 + t / 2), (x1 - x0, t)), ((xm, z1 - t / 2), (x1 - x0, t)), ((x0 + t / 2, zm), (t, z1 - z0 - 2 * t)), ((x1 - t / 2, zm), (t, z1 - z0 - 2 * t))):
        g.box((c[0], y + h / 2, c[1]), (s[0], h, s[1]), mat, skip='-y')
        if cap:
            g.box((c[0], y + h + .03, c[1]), (s[0] + .08, .06, s[1] + .08), C, skip='')


def tank(g, c, r=.6, h=1.25, stand=.5, n=12):
    """Black rotomoulded roof tank on a small brick stand."""
    c = V(c)
    if stand:
        g.box(c + V(0, stand / 2, 0), (r * 2.2, stand, r * 2.2), 'accent#a5603f', skip='-y')
    c = c + V(0, stand, 0)
    g.lathe([(r * .96, 0), (r, .08), (r, h * .3), (r * .94, h * .34), (r, h * .38), (r, h * .72), (r * .8, h * .9), (r * .32, h * .97), (r * .32, h * 1.06)], c, (0, 1, 0), RB, n, (False, True))


def stubs(g, pts, y, mat=C):
    """Column starter bars left for the next floor, as on half the houses in the state."""
    for x, z in pts:
        g.box((x, y + .22, z), (.24, .44, .24), mat, skip='-y')
        for a, b in ((-.07, -.07), (.07, .07), (.07, -.07)):
            g.beam((x + a, y + .4, z + b), (x + a * 1.6, y + 1.15, z + b * 1.5), .02, .02, 'accent#7a4a32', caps=False)


def dish(g, c, d=(.2, .5, .8)):
    c = V(c)
    g.beam(c, c + V(0, .7, 0), .05, .05, ST, caps=False)
    g.lathe([(0, 0), (.22, .04), (.38, .13)], c + V(0, .75, 0), d, ST, 8)
    g.lathe([(0, 0), (.22, .04), (.38, .13)], c + V(0, .75, 0), d, ST, 8, flip=True)


def laundry(g, a, b, cols, rnd):
    a, b = V(a), V(b)
    for p in (a, b):
        g.beam(p - V(0, 1.5, 0), p, .04, .04, ST, caps=False)
    g.beam(a, b, .012, .012, ST, caps=False)
    d = (b - a).normalized()
    L = (b - a).length
    x = .25
    i = 0
    while x < L - .8:
        w, h = rnd.uniform(.5, .9), rnd.uniform(.55, 1.05)
        p = a + d * x
        n = V(-d.z, 0, d.x) * .06
        q = [p, p + d * w, p + d * w + V(0, -h, 0) + n, p + V(0, -h, 0) - n]
        g.add(q, [(0, 1, 2, 3), (3, 2, 1, 0)], 'accent#' + cols[i % len(cols)])
        x += w + rnd.uniform(.08, .3); i += 1


def houses():
    rnd = seeded(8)
    # 1: village house. Raised otla with columns, limewashed blue, stair to the terrace
    g = Geo()
    A, B = 'accent#7fb0c4', 'accent#e9dcc0'
    g.box((0, .25, .6), (8.4, .5, 8.2), CD, b=.03)
    g.box((0, 2.0, 0), (8, 3.1, 6), A)
    g.box((0, 3.6, .75), (8.7, .14, 8.1), C)
    for x in (-3.8, -1.3, 1.3, 3.8):
        g.box((x, 1.95, 4.35), (.24, 2.9, .24), B, skip='-y+y')
        g.box((x, .62, 4.35), (.36, .24, .36), B, skip='-y'); g.box((x, 3.42, 4.35), (.4, .2, .4), B)
    parapet(g, -4.35, 4.35, -3.3, 4.8, 3.67, .75, B)
    door(g, (0, .5, 3), 1.2, 2.1, '+z', 'accent#2d6a6a')
    for x in (-2.5, 2.5):
        win(g, (x, 2.0, 3), 1.1, 1.2, '+z', False, 2, 'accent#2d6a6a')
    for s, f in ((-1, '-x'), (1, '+x')):
        for z in (-1.4, 1.2):
            win(g, (s * 4, 2.1, z), 1.0, 1.1, f, True, 2, 'accent#2d6a6a')
    win(g, (-2, 2.1, -3), 1.0, 1.1, '-z'); win(g, (2, 2.1, -3), 1.0, 1.1, '-z')
    for i in range(3):
        g.box((0, .42 - .16 * i, 4.85 + .3 * i), (2.2, .17, .32), CD, skip='-z')
    n = 12
    for i in range(n):
        g.box((4.75, .3 * (i + 1) - .15 * (i + 1), 3.0 - .42 * i) if False else (4.75, .305 * (i + 1) / 2, 2.6 - .4 * i), (1.0, .305 * (i + 1), .4), B, skip='-y+z' if i else '-y')
    tank(g, (-2.8, 3.67, -2.0)); dish(g, (3.4, 3.67, 3.9))
    laundry(g, (-1.2, 5.3, -1.4), (2.8, 5.3, -1.4), ('c8432f', 'e8e2d0', '3d62a8', 'e2a52b', '7d3f7a'), rnd)
    g.box((-3.2, .85, 4.0), (1.0, .06, 1.9), WOOD); [g.beam((-3.2 + sx * .45, .5, 4.0 + sz * .85), (-3.2 + sx * .45, .95, 4.0 + sz * .85), .06, .06, WOOD) for sx in (-1, 1) for sz in (-1, 1)]
    K.obj('house_1', g, ao=2.2, floor=0)
    # 2: two-storey concrete house, cantilever balcony, jali parapet, open stair head
    g = Geo()
    A, B, T = 'accent#d9a45b', 'accent#f1e6cf', 'accent#a8452e'
    g.box((0, .2, 0), (9.4, .4, 10.4), CD, b=.03)
    g.box((0, 3.6, -.4), (9, 6.4, 9), A)
    g.box((0, 3.52, 0), (9.5, .2, 10.2), B); g.box((0, 6.85, 0), (9.7, .2, 10.4), B)
    g.box((-2.6, 3.6, 4.35), (3.4, 6.4, .5), T)
    for x in (-.5, 4.3):
        g.box((x, 2.0, 4.8), (.3, 3.1, .3), B, skip='-y+y'); g.box((x, 5.2, 4.8), (.3, 3.2, .3), B, skip='-y+y')
    g.rail([(-.5, 3.6, 4.95), (4.6, 3.6, 4.95), (4.6, 3.6, 4.1)], ST, h=1.0, step=.75, rails=(1, .7, .4, .1))
    parapet(g, -4.8, 4.8, -5.1, 5.1, 6.95, .9, B)
    door(g, (.6, .4, 4.1), 1.1, 2.2, '+z'); win(g, (2.9, 2.1, 4.1), 1.7, 1.4, '+z', False, 2)
    door(g, (.6, 3.65, 4.1), 1.0, 2.1, '+z', 'accent#e8e8e0'); win(g, (2.9, 5.3, 4.1), 1.7, 1.4, '+z', False, 2)
    for y in (2.1, 5.3):
        win(g, (-2.6, y, 4.6), 1.6, 1.4, '+z', True, 2)
        for z in (-3, .2, 2.6):
            for s, f in ((-1, '-x'), (1, '+x')):
                win(g, (s * 4.5, y, z), 1.3 if z != .2 else .6, 1.2 if z != .2 else .6, f)
        for x in (-2.6, 2.4):
            win(g, (x, y, -4.9), 1.3, 1.2, '-z')
    g.box((2.9, 8.2, -3.0), (3.0, 2.5, 3.6), A); g.box((2.9, 9.52, -3.0), (3.5, .14, 4.1), B)
    door(g, (1.4, 6.95, -3.0), .9, 2.0, '-x'); tank(g, (2.9, 9.59, -3.4), .65, 1.35, .35)
    stubs(g, ((-4.4, -4.6), (-4.4, 4.6), (4.4, 4.6)), 7.8)
    g.box((-2.6, 7.3, .5), (2.0, .08, 1.7), GD, R=(V(1, 0, 0), V(0, .87, .5), V(0, -.5, .87)))
    g.cyl((-3.7, 8.0, .05), (-1.5, 8.0, .05), .27, ST, 10)
    dish(g, (-4.2, 6.95, 3.8))
    K.obj('house_2', g, ao=2.2, floor=0)
    # 3: narrow three-storey town house with bracketed balconies and shop shutter
    g = Geo()
    A, B, T = 'accent#6fae9a', 'accent#f3ead2', 'accent#c96a4a'
    W, D, F = 6.0, 11.0, 3.15
    g.box((0, 4.95, 0), (W, 9.9, D), A)
    g.box((0, .15, .4), (W + .3, .3, D + 1.2), CD)
    g.box((-1.1, 1.65, D / 2 + .03), (2.9, 2.5, .08), ST)
    for i in range(9):
        g.box((-1.1, .55 + i * .27, D / 2 + .08), (2.8, .06, .03), ST, skip='-z')
    g.box((-1.1, 3.02, D / 2 + .1), (3.2, .55, .12), 'sign_yellow'); g.box((-1.1, 3.02, D / 2 + .17), (2.4, .2, .02), 'accent#a02820')
    door(g, (1.8, .3, D / 2), 1.0, 2.2, '+z', 'accent#3b5d8f')
    for k in (1, 2):
        y = k * F + .15
        g.box((0, y, D / 2 + .55), (W + .1, .16, 1.2), B)
        for x in (-2.6, -.9, .9, 2.6):
            g.poly([(x, y - .08, D / 2), (x, y - .08, D / 2 + .95), (x, y - .6, D / 2)], .14, B)
        g.rail([(-W / 2, y + .08, D / 2), (-W / 2, y + .08, D / 2 + 1.1), (W / 2, y + .08, D / 2 + 1.1), (W / 2, y + .08, D / 2)], T, h=.95, step=1.0, rails=(1, .5, .08), r=.028)
        door(g, (-.9, y + .08, D / 2), 1.0, 2.15, '+z', 'accent#3b5d8f')
        win(g, (1.3, y + 1.45, D / 2), 1.3, 1.2, '+z', False, 2, 'accent#3b5d8f')
        for z in (-3.2, 0, 3.2):
            win(g, (W / 2, y + 1.4, z), .9, 1.1, '+x', True, 0)
            win(g, (-W / 2, y + 1.4, z), .9, 1.1, '-x', True, 0)
        for x in (-1.4, 1.4):
            win(g, (x, y + 1.4, -D / 2), 1.0, 1.1, '-z', True, 0)
    g.box((0, 9.95, .4), (W + .5, .18, D + 1.2), B)
    parapet(g, -3.15, 3.15, -5.6, 6.4, 10.04, .8, T, cap=True)
    g.box((-1.4, 11.2, -3.6), (2.6, 2.4, 3.2), A); g.box((-1.4, 12.45, -3.6), (3.0, .14, 3.6), B)
    tank(g, (-1.4, 12.52, -3.6), .6, 1.2, .3, 10); tank(g, (2.0, 10.04, -4.4), .5, 1.0, .4, 8)
    K.obj('house_3', g, ao=2.2, floor=0)
    # 4: Konkan house. Flat-roofed block, Mangalore-tile veranda on timber posts, tulsi stand
    g = Geo()
    A, B, T = 'accent#e7d3a6', 'accent#b5533a', 'accent#a4492f'
    g.box((0, .3, .4), (10.6, .6, 9.6), 'accent#8d5a44', b=.03)
    g.box((0, 2.2, -1), (10, 3.2, 6.4), A); g.box((0, .95, -1), (10.06, .7, 6.46), B, skip='-y+y')
    g.box((0, 3.88, -1), (10.6, .18, 7.0), C)
    parapet(g, -5.2, 5.2, -4.4, 2.4, 3.97, .7, A)
    a, b = V(0, 3.65, 2.2), V(0, 2.75, 5.35)
    d = (b - a).normalized()
    R = (V(1, 0, 0), V(0, d.z, -d.y), -d) if False else (V(1, 0, 0), d.cross(V(1, 0, 0)), d)
    g.box((a + b) / 2, (11.0, .1, (b - a).length), T, R=R)
    for i in range(28):                                     # tile courses
        x = -5.4 + i * .4
        g.tube([a + V(x, .08, 0), b + V(x, .08, 0)], .085, T, 4)
    for x in (-5, -2.5, 0, 2.5, 5):
        g.beam((x, .6, 4.9), (x, 2.85, 4.9), .16, .16, WOOD, caps=False)
        g.beam((x, 2.3, 4.9), (x + (.45 if x < 5 else -.45), 2.8, 4.9), .08, .08, WOOD, caps=False)
    g.beam((-5.2, 2.8, 4.9), (5.2, 2.8, 4.9), .14, .16, WOOD)
    door(g, (0, .6, 2.2), 1.3, 2.1, '+z')
    for x in (-3.1, 3.1):
        win(g, (x, 2.1, 2.2), 1.2, 1.2, '+z', False, 3, WOOD)
    for s, f in ((-1, '-x'), (1, '+x')):
        for z in (-2.6, .4):
            win(g, (s * 5.0, 2.2, z), 1.0, 1.1, f, True, 2, WOOD)
    for x in (-3, 0, 3):
        win(g, (x, 2.2, -4.2), 1.0, 1.1, '-z', True, 1, WOOD)
    for i in range(3):
        g.box((0, .5 - .2 * i, 5.35 + .3 * i), (2.4, .2, .32), 'accent#8d5a44', skip='-z')
    g.box((3.4, .45, 7.2), (.9, .9, .9), 'accent#e8e2d0', b=.04); g.box((3.4, 1.0, 7.2), (.6, .3, .6), B, b=.03)
    clump(g, (3.4, 1.28, 7.2), (.32, .42, .32), 'foliage#5f7d34', rnd, 0)
    tank(g, (-3.6, 3.97, -2.8), .6, 1.2, .6); stubs(g, ((4.9, -4.1), (4.9, 2.1)), 4.7); dish(g, (3.0, 3.97, -3.2))
    K.obj('house_4', g, ao=2.2, floor=0)


def apartments():
    # 1: 8-storey walk-up with stacked balconies and pan-stained plaster
    def block(name, floors, W, D, bays, cols, setback=0, crown=0):
        A, B, T = cols
        g = Geo()
        F = 3.05
        H = floors * F
        y0 = 3.2
        g.box((0, .1, 0), (W + 5, .2, D + 5), CD)
        # stilt parking on columns
        nx = bays + 1
        for i in range(nx):
            for z in (-D / 2 + .5, D / 2 - .5):
                g.box((-W / 2 + .5 + (W - 1) * i / (nx - 1), y0 / 2, z), (.6, y0, .6), B, skip='-y+y')
        g.box((0, y0 / 2, 0), (W * .3, y0, D * .55), A, skip='-y+y')
        g.box((0, y0 + H / 2, 0), (W, H, D), A)
        for s in (-1, 1):                                   # vertical fins and the stair/lift shaft
            for i in range(nx):
                g.box((-W / 2 + W * i / (nx - 1), y0 + H / 2, s * (D / 2 + .1)), (.5, H + 1.2, .5), T if i % 2 == 0 else B, skip='-y')
        bw = W / bays
        for k in range(floors):
            y = y0 + k * F
            for s in (-1, 1):
                f = '+z' if s > 0 else '-z'
                for i in range(bays):
                    x = -W / 2 + bw * (i + .5)
                    z = s * D / 2
                    if (i + (s > 0)) % 2 == 0:               # balcony: solid upstand, dark opening behind
                        g.box((x, y + .5, z + s * .7), (bw - .7, 1.0, 1.4), B if (k + i) % 5 else T, skip='-z' if s > 0 else '+z')
                        q = [(x - bw * .3, y + 1.0, z + s * .02), (x + bw * .3, y + 1.0, z + s * .02), (x + bw * .3, y + 2.5, z + s * .02), (x - bw * .3, y + 2.5, z + s * .02)]
                        g.add(q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], GD)
                    else:
                        q = [(x - .8, y + .95, z + s * .02), (x + .8, y + .95, z + s * .02), (x + .8, y + 2.3, z + s * .02), (x - .8, y + 2.3, z + s * .02)]
                        g.add(q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], GD)
                        if floors < 12:
                            g.box((x, y + 2.42, z + s * .3), (2.0, .08, .6), B, skip='-z' if s > 0 else '+z')
            for s in (-1, 1):
                x = s * W / 2
                for z in (-D / 4, D / 4):
                    q = [(x + s * .02, y + .95, z - s * .65), (x + s * .02, y + .95, z + s * .65), (x + s * .02, y + 2.3, z + s * .65), (x + s * .02, y + 2.3, z - s * .65)]
                    g.add(q, [(3, 2, 1, 0)], GD)
        yt = y0 + H
        parapet(g, -W / 2 - .15, W / 2 + .15, -D / 2 - .15, D / 2 + .15, yt, 1.1, B, .2, cap=False)
        g.box((0, yt + 2.0, 0), (W * .28, 4.0, D * .5), A, skip='-y'); g.box((0, yt + 4.1, 0), (W * .31, .2, D * .55), T)
        if crown:
            for s in (-1, 1):
                g.box((s * W * .36, yt + 2.2, 0), (.5, 4.4, D * .9), T, skip='-y')
            g.box((0, yt + 4.7, 0), (W * .8, .4, D * .5), T)
        for x in ((-W * .32,) if crown else (-W * .32, W * .3)):
            tank(g, (x, yt, -D * .22), .9, 1.7, .4, 8)
        g.cyl((W * .1, yt + 4.2, 0), (W * .1, yt + 7.0, 0), .05, ST, 4); g.cyl((W * .1, yt + 7, 0), (W * .1, yt + 7.25, 0), .12, 'light_red', 6)
        K.obj(name, g, ao=3.0, floor=0)
        lo = Geo()
        lo.box((0, (yt) / 2, 0), (W, yt, D), A, skip='-y'); lo.box((0, yt + 2, 0), (W * .3, 4, D * .5), A, skip='-y')
        for s in (-1, 1):
            for i in range(bays):
                if (i + (s > 0)) % 2 == 0:
                    lo.box((-W / 2 + bw * (i + .5), y0 + H / 2, s * (D / 2 + .5)), (bw - .7, H, 1.0), B, skip='-z' if s > 0 else '+z')
        K.obj(name + '_lod1', lo, ao=3.0, floor=0)
    block('apartment_1', 8, 20, 13, 4, ('accent#d9c39a', 'accent#efe6d2', 'accent#a7563a'))
    block('apartment_2', 13, 22, 15, 4, ('accent#cfd3cf', 'accent#f2f1ea', 'accent#5f86a0'))
    block('apartment_3', 20, 18, 17, 3, ('accent#e6ddcb', 'accent#ffffff', 'accent#8a6f56'), crown=1)


# ------------------------------------------------------------------ industry
def industry():
    g = Geo()
    W, L, H, R = 24, 48, 8.0, 10.6
    A, B = 'accent#b9c4c6', 'accent#3f6f8f'
    g.box((0, .15, 0), (W + 3, .3, L + 3), CD)
    g.extr([(-W / 2, .3), (W / 2, .3), (W / 2, H), (0, R - .1), (-W / 2, H)], (0, 0, -L / 2), (0, 0, L / 2), A)
    g.box((0, 1.1, 0), (W + .1, 1.6, L + .1), 'accent#a5603f', skip='-y+y')
    for s in (-1, 1):
        d = V(s * (W / 2 + .7), H - .16 - .05, 0) - V(0, R, 0)
        u = d.normalized()
        X = V(0, 0, 1)
        N = u.cross(X) if u.cross(X).y > 0 else X.cross(u)
        Rm = (u, N, u.cross(N))
        c = V(0, R, 0) + d / 2 + N * .06
        g.box(c, (d.length, .08, L + 1.4), 'roof_metal', R=Rm)
        for i in range(13):                                 # standing seams
            g.box(c + V(0, 0, -L / 2 + 4 * i) + N * .06, (d.length, .07, .1), 'roof_metal', R=Rm, skip='-y')
        for i in range(5):                                  # translucent sheets
            g.box(c + V(0, 0, -19 + 9.5 * i) + N * .045, (d.length * .8, .03, .9), 'accent#cfe0dc', R=Rm, skip='-y')
        for i in range(9):
            z = -L / 2 + 6 * i
            g.box((s * (W / 2 + .06), H / 2 + 1.0, z), (.16, H - 2.2, .3), B)
        for i in range(8):
            win(g, (s * W / 2, 5.6, -L / 2 + 3 + 6 * i), 4.2, 1.2, '+x' if s > 0 else '-x', False, 0, B)
        g.box((s * (W / 2 + .75), H - .3, 0), (.22, .2, L + 1.4), B)
        for z in (-L / 2 + .6, L / 2 - .6):
            g.cyl((s * (W / 2 + .3), .3, z), (s * (W / 2 + .3), H - .3, z), .09, B, 6, caps=(False, False))
    g.box((0, R + .55, 0), (1.9, 1.0, L * .86), B); g.box((0, R + 1.12, 0), (2.7, .1, L * .88), 'roof_metal')
    for s in (-1, 1):
        for x in (-6, 6):
            z = s * L / 2
            g.box((x, 2.7, z + s * .05), (5, 4.8, .12), ST)
            for i in range(5):
                g.box((x, .95 + .9 * i, z + s * .125), (4.8, .07, .04), ST, skip='-z' if s > 0 else '+z')
            g.box((x, 5.4, z + s * .9), (6, .12, 1.8), B)
    g.box((0, 7.9, L / 2 + .08), (7, 1.3, .12), 'sign_blue'); g.box((0, 7.9, L / 2 + .15), (5.4, .3, .02), WH)
    g.box((-W / 2 - 3.2, 1.8, L / 2 - 5), (5.6, 3.4, 8), WH); g.box((-W / 2 - 3.2, 3.55, L / 2 - 5), (6.1, .15, 8.5), C)
    door(g, (-W / 2 - 3.2, .1, L / 2 - 1), 1.1, 2.2, '+z', B); win(g, (-W / 2 - 4.9, 1.9, L / 2 - 1), 1.1, 1.1, '+z')
    win(g, (-W / 2 - 6, 1.9, L / 2 - 3.4), 1.6, 1.1, '-x'); win(g, (-W / 2 - 6, 1.9, L / 2 - 6.6), 1.6, 1.1, '-x')
    K.obj('factory_shed', g, ao=3.5, floor=0)

    g = Geo()
    H = 48.0
    rad = lambda y: 2.3 - 1.05 * (y / H) ** .8
    lv = [0, 6, 12, 18, 24, 30, 33, 36, 39, 42, 45, H]
    ms = [C] * 5 + ['accent#c23a2a', WH] * 3
    g.lathe([(rad(y), y) for y in lv], (0, 0, 0), (0, 1, 0), C, 16, mats=ms[:len(lv) - 1])
    g.lathe([(rad(H), H), (rad(H) + .16, H + .05), (rad(H) + .16, H + .5), (rad(H) - .2, H + .5), (rad(H) - .25, H - 3)], (0, 0, 0), (0, 1, 0), CD, 16)
    g.box((0, .4, 0), (6.4, .8, 6.4), C, skip='-y')
    for y in (22, 44):
        r = rad(y)
        g.lathe([(r, y), (r + 1.0, y), (r + 1.0, y + .08), (r, y + .08)], (0, 0, 0), (0, 1, 0), ST, 12)
        pts = [((r + .95) * cos(2 * pi * i / 12), y + .08, (r + .95) * sin(2 * pi * i / 12)) for i in range(13)]
        g.rail(pts, ST, step=2.0, h=1.0)
    g.ladder((0, .8, 2.38), (0, 22, rad(22) + .1), ST, up=(0, 0, 1), step=2.6); g.ladder((0, 22, rad(22) + .1), (0, 44, rad(44) + .1), ST, up=(0, 0, 1), step=2.6)
    for i in range(4):
        a = pi / 2 * i + .4
        g.box(((rad(44) + 1) * cos(a), 45.2, (rad(44) + 1) * sin(a)), (.2, .26, .2), 'light_red')
    g.box((2.9, 2.2, 0), (2.6, 2.2, 1.8), CD, b=.05)
    K.obj('chimney', g, ao=2.5, floor=0)


def temple():
    """Small nagara shrine: stepped jagati, pillared mandapa with a stepped pyramid roof, curvilinear shikhara."""
    g = Geo()
    S, S2, GO, SA = 'accent#d8b98a', 'accent#c9a271', 'accent#d9a421', 'accent#ef7a1a'
    for i, (w, l, y, h) in enumerate(((9.4, 13.6, 0, .45), (8.8, 13.0, .45, .4), (8.4, 12.6, .85, .25))):
        g.box((0, y + h / 2, 0), (w, h, l), S2 if i != 1 else S)
    y0 = 1.1
    for i in range(5):
        g.box((0, y0 - .22 * (i + .5) - 0, 6.45 + .3 * i), (2.6, .22 * 1.02, .34), S2, skip='-z-y')
    for s in (-1, 1):
        g.box((s * 1.5, .6, 7.1), (.36, 1.2, 1.7), S)
    # pancharatha plan
    def plan(w):
        a, c = w, w * .84
        q8 = [(a, .42 * w), (c, .42 * w), (c, c), (.42 * w, c), (.42 * w, a)]
        out = []
        for k in range(4):
            for x, y in q8:
                for _ in range(k):
                    x, y = -y, x
                out.append((x, y))
        return out[::-1]
    zc = -3.0
    ring = lambda w, y: [(x, y, zc + z) for x, z in plan(w)]
    # sanctum walls with mouldings
    prof = [(2.75, y0 + .35), (2.55, y0 + .45), (2.55, y0 + 2.5), (2.8, y0 + 2.65), (2.38, y0 + 2.95)]
    g.box((0, y0 + .17, zc), (5.5, .36, 5.5), S2)
    g.loft([ring(w, y) for w, y in prof], S, mats=[S2, S, S2, S2])
    ys, H = y0 + 2.95, 6.6
    lev = []
    for i in range(7):
        t = i / 6
        lev.append((2.42 * (1 - t ** 2.1 * .68 - .06 * t), ys + H * t))
    g.loft([ring(w, y) for w, y in lev], S, (False, True))
    for i in range(1, 6):                                   # bhumi bands
        w, y = lev[i]
        for k in range(4):
            a = k * pi / 2
            o, t = V(cos(a), 0, sin(a)), V(-sin(a), 0, cos(a))
            g.box(V(0, y, zc) + o * (w + .02), (.14, .13, w * .66), S2, R=(o, V(0, 1, 0), o.cross(V(0, 1, 0))), skip='-x')
    ty = ys + H
    g.lathe([(.55, 0), (.55, .25), (.95, .35), (1.05, .55), (.95, .75), (.4, .85), (.35, 1.0)], (0, ty, zc), (0, 1, 0), S2, 10)
    g.lathe([(.38, .93), (.42, 1.2), (.4, 1.4), (.14, 1.6), (.2, 1.72), (.05, 1.95), (0, 2.25)], (0, ty, zc), (0, 1, 0), GO, 7)
    g.beam((.7, ty - .3, zc), (.95, ty + 3.0, zc), .05, .05, WOOD)
    f = [(.95, ty + 2.95, zc), (.93, ty + 2.2, zc), (2.5, ty + 2.45, zc + .25)]
    g.add(f, [(0, 1, 2), (2, 1, 0)], SA)
    # mandapa
    for x in (-2.6, 2.6):
        for z in (.1, 2.3, 4.6):
            g.box((x, y0 + .2, z), (.6, .4, .6), S2, skip='-y'); g.lathe([(.23, 0), (.17, 1.0), (.22, 1.7)], (x, y0 + .4, z), (0, 1, 0), S, 6)
            g.box((x, y0 + 2.2, z), (.62, .24, .62), S2)
    for x in (-.95, .95):
        g.lathe([(.23, 0), (.17, 1.2), (.22, 2.12)], (x, y0, 4.6), (0, 1, 0), S, 6); g.box((x, y0 + 2.2, 4.6), (.56, .24, .56), S2)
    for s in (-1, 1):
        g.box((s * 2.6, y0 + .55, 2.35), (.16, .7, 4.2), S, skip='-y')
    g.box((0, y0 + 2.5, 2.2), (6.3, .36, 6.0), S)
    for i in range(6):
        k = 1 - i / 6.4
        g.box((0, y0 + 2.82 + .3 * i, 2.2), (5.8 * k, .3, 5.5 * k), S if i % 2 else S2, skip='-y')
    g.lathe([(.5, 0), (.62, .2), (.3, .4), (.12, .55), (.18, .7), (0, 1.0)], (0, y0 + 4.5, 2.2), (0, 1, 0), GO, 6)
    g.box((0, y0 + 1.05, -.42), (1.3, 2.1, .16), 'accent#6b2f1a'); g.box((0, y0 + 2.2, -.4), (1.7, .22, .2), GO)
    g.cyl((0, y0 + 2.05, 4.4), (0, y0 + 1.75, 4.4), .06, GO, 6, r1=.15)
    K.obj('temple', g, ao=2.5, floor=0)


def pylon():
    """Double-circuit 220 kV lattice tower, 42 m."""
    g = Geo()
    M = ST
    w = lambda y: 3.6 - 2.75 * min(1, y / 26) if y < 26 else .85 - .25 * (y - 26) / 16
    lv = [0, 7.5, 14, 20, 26, 30.5, 35, 40]
    bar = lambda a, b, d: g.tube([a, b], d * .62, M, 3)
    P = lambda k, y: V((1, 1, -1, -1)[k] * w(y), y, (1, -1, -1, 1)[k] * w(y))
    for k in range(4):
        for a, b in zip(lv, lv[1:]):
            g.beam(P(k, a), P(k, b), .16, .16, M, caps=False, up=(0, 0, 1))
        g.box(P(k, 0) + V(0, .15, 0), (.9, .5, .9), C, skip='-y')
        q = (k + 1) % 4
        for a, b in zip(lv, lv[1:]):
            bar(P(k, a), P(q, b), .09); bar(P(q, a), P(k, b), .09)
            bar(P(k, b), P(q, b), .08)
    pts = []
    for y, L in ((28.0, 5.6), (32.5, 6.6), (37.0, 5.6)):
        for s in (-1, 1):
            tip = V(s * L, y + .1, 0)
            ww = w(y)
            for z in (-1, 1):
                g.beam((s * ww, y, z * ww), tip, .1, .1, M, caps=False); bar(V(s * ww, y + 1.6, z * ww), tip, .08)
                bar(V(s * ww, y + 1.6, z * ww), V(s * ww, y, z * ww).lerp(tip, .45), .06)
            g.beam(V(s * ww, y, -ww).lerp(tip, .45), V(s * ww, y, ww).lerp(tip, .45), .06, .06, M, caps=False)
            prof = [(.03, 0)]
            for i in range(3):
                prof += [(.13, .2 + i * .65), (.05, .6 + i * .65)]
            g.lathe(prof, tip, (0, -1, 0), 'accent#6a3b2a', 4)
            pts += [round(tip.x, 2), round(tip.y - 2.0, 2)]
    for k in range(4):
        g.beam(P(k, 40), (0, 42.2, 0), .12, .12, M, caps=False)
    g.box((w(6.5) * .98, 6.0, 0), (.05, .7, .9), 'sign_yellow')
    K.obj('pylon', g, ao=0, extras={'conductors_xy': pts, 'earthwire_y': 42.2})


# ------------------------------------------------------------------ vehicles
def shell(g, st, mats, w=None):
    """Car body from stations (z, half width, sill y, belt y, roof half width, roof y); mats(j, i) -> material."""
    secs = []
    for z, hw, s, b, rw, r in st:
        h = [(hw * .92, s), (hw, s + .16), (hw, b - .08), (hw * .97, b), (rw, r - .04), (rw * .72, r)]
        secs.append([(x, y, z) for x, y in h] + [(-x, y, z) for x, y in h[::-1]])
    n = len(secs[0])
    v = [p for s in secs for p in s]
    f, ms = [], []
    for j in range(len(secs) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            f.append((a, b, b + n, a + n)); ms.append(mats(j, min(i, n - 2 - i) if i < n - 1 else -1))
    f += [tuple(range(n))[::-1], tuple((len(secs) - 1) * n + k for k in range(n))]
    ms += [mats(-1, 0)] * 2
    g.add(v, f, ms)


def vehicles():
    # hatchback
    g = Geo()
    P = 'accent#e4e6e4'
    st = [(-1.9, .70, .42, .82, .55, .86), (-1.82, .80, .30, .92, .62, 1.0), (-1.55, .84, .26, .95, .60, 1.40), (-1.1, .85, .24, .94, .62, 1.50), (.0, .85, .24, .90, .62, 1.50), (.35, .85, .24, .89, .60, 1.44),
          (1.05, .84, .24, .86, .70, .93), (1.65, .81, .27, .76, .62, .82), (1.88, .70, .36, .64, .50, .68)]
    def m(j, i):
        if i == -1:
            return DK
        if i == 0:
            return DK if j in (0, 7) else P
        if i == 3 and 1 <= j <= 5:
            return GD
        if i in (4, 5) and j in (1, 5):
            return GD
        return P
    shell(g, st, m)
    for z in (-1.18, 1.2):
        for s in (-1, 1):
            g.lathe([(.36, 0), (.36, .012)], (s * .845, .37, z), (s, 0, 0), DK, 12, (False, True))
            g.wheel((s * .78, .3, z), .3, .19, s, 13, lite=True)
    for s in (-1, 1):
        for z, a in ((-.42, 0), (.36, -.25)):               # pillars
            g.beam((s * .845, .9, z), (s * .635, 1.47, z + a * .3), .07, .05, P if z > 0 else DK, caps=False)
        g.box((s * .60, .68, 1.80), (.30, .13, .16), 'light_warm', b=.03); g.box((s * .70, .82, -1.80), (.2, .22, .12), 'light_red', b=.03)
        g.box((s * .93, .95, .62), (.16, .11, .1), P, b=.03)
        g.box((s * .855, .76, -.05), (.02, .03, .18), DK); g.box((s * .855, .76, -.85), (.02, .03, .18), DK)
    g.box((0, .44, 1.86), (1.0, .14, .06), DK, b=.02); g.box((0, .52, 1.9), (.45, .1, .02), WH); g.box((0, .62, -1.9), (.45, .1, .02), 'sign_yellow')
    K.obj('car', g, ao=.9, floor=0)

    # auto-rickshaw, Gujarat livery: green tub, yellow hood
    g = Geo()
    GR, YL = 'accent#1f7a3f', 'accent#f0bd1c'
    g.box((0, .42, -.35), (1.22, .16, 1.9), GR, b=.04)
    for s in (-1, 1):
        g.loft([[(s * .56, y, z), (s * .64, y, z)][::1 if s > 0 else -1] + [(s * .64, y, z2), (s * .56, y, z2)][::1 if s > 0 else -1] for y, z, z2 in ((.42, -1.28, -.35), (.8, -1.3, -.45), (1.0, -1.28, -.75))][::-1], GR, (True, True))
        g.wheel((s * .56, .23, -.95), .23, .12, s, 12, lite=True)
        g.beam((s * .6, 1.0, -1.2), (s * .57, 1.62, -1.2), .05, .05, DK); g.beam((s * .6, .5, .52), (s * .55, 1.64, .28), .05, .05, DK)
        g.box((s * .45, .72, -1.32), (.14, .1, .04), 'light_red'); g.box((s * .66, 1.12, .55), (.1, .14, .05), DK, b=.02)
        g.box((s * .62, .52, -.95), (.12, .16, .62), GR, b=.05)
    cw = [[(-.62 * k, y, z), (.62 * k, y, z), (.40 * k, y, z2), (.0, y, z2 + .1 * k), (-.40 * k, y, z2)] for y, z, z2, k in ((.36, .45, .86, .92), (.62, .45, 1.02, 1), (.98, .46, .84, .98))]
    g.loft(cw[::-1], GR, (True, True))
    g.add([(-.58, .98, .56), (.58, .98, .56), (.5, 1.6, .3), (-.5, 1.6, .3)], [(0, 1, 2, 3), (3, 2, 1, 0)], 'glass')
    hood = lambda z, d, r: [(-.62, 1.52 + d, z), (-.60, 1.68 + d, z), (-.42, 1.78 + d + r, z), (.42, 1.78 + d + r, z), (.60, 1.68 + d, z), (.62, 1.52 + d, z)]
    g.loft([hood(.42, -.06, -.02), hood(.2, .02, .02), hood(-.6, .02, .03), hood(-1.15, 0, 0), [(x, y * .82 + .05, z - .16) for x, y, z in hood(-1.15, -.05, -.05)]], YL, closed=False)
    g.loft([hood(.42, -.07, -.03), hood(.2, .0, .0), hood(-.6, .0, .01), hood(-1.13, -.02, -.02)][::-1], DK, closed=False)
    g.box((0, 1.28, -1.27), (1.14, .62, .04), YL); g.box((0, 1.4, -1.295), (.6, .24, .02), GD)
    g.box((0, .78, -.85), (1.06, .16, .5), 'accent#7a2b22', b=.04); g.box((0, 1.06, -1.12), (1.06, .5, .12), 'accent#7a2b22', b=.04); g.box((0, .74, .0), (.6, .14, .34), 'accent#7a2b22', b=.04)
    g.wheel((-.0, .23, .86), .23, .12, 1, 12, axis=(1, 0, 0), lite=True); g.wheel((0, .23, .86), .23, .12, -1, 12, lite=True)
    g.box((0, .5, .88), (.2, .1, .5), GR, b=.04); g.lathe([(.1, 0), (.1, .05), (.0, .07)], (0, .78, 1.05), (0, 0, 1), 'light_warm', 10)
    g.beam((0, .8, .5), (0, 1.12, .36), .05, .05, DK); g.beam((-.3, 1.12, .34), (.3, 1.12, .34), .04, .04, DK)
    K.obj('autorickshaw', g, ao=.8, floor=0)

    # goods carrier: decorated wooden body behind a flat cab
    g = Geo()
    OR, BLU, YL = 'accent#d8641c', 'accent#1d4f8c', 'accent#f0bd1c'
    L = 8.0
    zc = truck_chassis(g, L, [(2.6, 0), (-1.75, 1)], OR, lite=True)
    z0, z1 = -L / 2 - .1, zc - .15
    zm, bl = (z0 + z1) / 2, z1 - z0
    g.box((0, 1.25, zm), (2.5, .16, bl), 'wood')
    for s in (-1, 1):
        g.box((s * 1.24, 2.05, zm), (.08, 1.45, bl), BLU)
        for i in range(7):
            g.box((s * 1.31, 2.05, z0 + .15 + (bl - .3) * i / 6), (.08, 1.55, .12), OR, skip='-x' if s > 0 else '+x')
        for y, c in ((1.62, YL), (2.2, 'accent#c23a2a'), (2.78, YL)):
            g.box((s * 1.29, y, zm), (.05, .14, bl), c, skip='-x' if s > 0 else '+x')
    g.box((0, .8, -L / 2 + .16), (2.2, .16, .08), DK)
    for z in (z0, z1):
        g.box((0, 2.05, z), (2.5, 1.45, .08), BLU); g.box((0, 2.78, z), (2.56, .14, .14), YL)
    for i in range(5):
        g.box((-1 + .5 * i, 2.0, z0 - .05), (.36, .9, .04), (YL, 'accent#c23a2a')[i % 2], skip='+z')
    v, _ = [], 0
    rnd = seeded(4)
    nx, nz = 4, 7                                            # sacks under a tarpaulin
    for j in range(nz + 1):
        for i in range(nx + 1):
            e = sin(pi * i / nx) ** .5 * sin(pi * j / nz) ** .4
            v.append((-1.18 + 2.36 * i / nx, 2.7 + e * (.75 + rnd.uniform(-.1, .1)), z0 + .06 + (bl - .12) * j / nz))
    g.add(v, [(j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1) for j in range(nz) for i in range(nx)], 'accent#8a7f63')
    g.box((0, 3.05, L / 2 - .75), (2.2, .42, .5), YL, b=.04); g.box((0, 3.06, L / 2 - .49), (1.8, .22, .02), 'accent#c23a2a')
    K.obj('truck_indian', g, ao=1.3, floor=0)

    # state transport bus
    g = Geo()
    A, B = 'accent#c8372d', 'accent#ece6d6'
    L, W, z0, z1 = 11.0, 1.25, -5.5, 5.5
    st = [(z0, .96), (z0 + .12, 1), (z1 - .35, 1), (z1, .95)]
    bands = [(1.16, .42), (1.25, .5), (1.25, 1.05), (1.25, 1.32), (1.25, 1.5), (1.2, 2.5), (1.12, 2.78), (.8, 2.95)]
    secs = [[(x * k, y, z - (max(0, y - 1.3) * .16 if j == 3 else 0)) for x, y in bands] + [(-x * k, y, z - (max(0, y - 1.3) * .16 if j == 3 else 0)) for x, y in bands[::-1]] for j, (z, k) in enumerate(st)]
    n = len(secs[0])
    mt = [DK, A, B, A, GD, A, B, B, B, A, GD, A, B, A, DK, DK]
    f, ms = [], []
    for j in range(3):
        for i in range(n):
            f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)); ms.append(mt[i])
    f += [tuple(range(n))[::-1], tuple(3 * n + k for k in range(n))]; ms += [A, A]
    g.add([p for s in secs for p in s], f, ms)
    for s in (-1, 1):
        for i in range(9):
            z = z0 + .35 + i * 1.18
            g.beam((s * 1.262, 1.48, z), (s * 1.212, 2.5, z), .09, .03, A, caps=False, up=(s, 0, 0))
        g.beam((s * 1.255, 2.0, z0 + .3), (s * 1.255, 2.0, z1 - .6), .025, .04, ST, caps=False)
        for z in (-3.0, 3.1):
            g.lathe([(.62, 0), (.62, .012)], (s * 1.25, .65, z), (s, 0, 0), DK, 14, (False, True)); g.wheel((s * 1.13, .5, z), .5, .28, s, 14, lite=True)
        g.box((s * .85, .82, z1 + .0), (.36, .22, .08), 'light_warm', b=.03); g.box((s * 1.0, 1.0, z0 - .01), (.18, .4, .05), 'light_red')
        g.beam((s * 1.2, 2.4, z1 - .3), (s * 1.45, 2.3, z1 + .1), .04, .04, DK); g.box((s * 1.45, 2.05, z1 + .12), (.2, .42, .08), DK, b=.03)
    zf = lambda y: z1 - max(0, y - 1.3) * .16 + .012
    g.add([(-1.08, 1.42, zf(1.42)), (1.08, 1.42, zf(1.42)), (1.02, 2.35, zf(2.35)), (-1.02, 2.35, zf(2.35))], [(0, 1, 2, 3)], GD)
    g.box((0, 1.88, zf(1.88)), (.05, .95, .03), A); g.box((0, 2.62, zf(2.62)), (1.7, .24, .04), DK); g.box((0, 2.62, zf(2.62) + .022), (1.4, .14, .01), 'light_warm')
    g.box((0, .55, z1 + .02), (2.3, .24, .16), DK, b=.05); g.box((0, 1.0, z1 + .01), (1.0, .3, .04), DK)
    g.add([(-.95, 1.5, z0 - .012), (.95, 1.5, z0 - .012), (.9, 2.4, z0 - .012), (-.9, 2.4, z0 - .012)], [(3, 2, 1, 0)], GD)
    g.box((0, 3.05, -1.2), (1.9, .06, 5.5), ST); g.rail([(-.95, 2.95, -3.9), (-.95, 2.95, 1.5), (.95, 2.95, 1.5), (.95, 2.95, -3.9), (-.95, 2.95, -3.9)], ST, h=.38, step=1.4, rails=(1,))
    g.ladder((.55, 1.0, z0 - .06), (.55, 3.0, z0 - .06), ST, up=(0, 0, -1), step=.4)
    K.obj('bus', g, ao=1.2, floor=0)


def boat():
    """Wooden gillnetter of the Gujarat and Konkan coast. y=0 is the waterline."""
    g = Geo()
    BL, WHT, RED, YL = 'accent#1f6a9a', 'accent#efeadc', 'accent#b8382a', 'accent#f0bd1c'
    st = [(-6.0, 1.5, -.35, 1.25), (-5.2, 1.75, -.7, 1.15), (-2.5, 2.05, -.9, 1.05), (.5, 2.1, -.95, 1.1), (3.2, 1.7, -.9, 1.45), (5.2, .85, -.6, 2.05), (6.6, .06, .5, 2.75)]
    prof = lambda w, k, t: [(w, t), (w * 1.0, t - .28), (w * .93, .25 + (t - 1) * .3), (w * .62, k * .55), (min(.05, w * .3), k), (-min(.05, w * .3), k), (-w * .62, k * .55), (-w * .93, .25 + (t - 1) * .3), (-w, t - .28), (-w, t)]
    secs = [[(x, y, z) for x, y in prof(w, k, t)] for z, w, k, t in st]
    m = len(secs[0])
    v = [p for s in secs for p in s]
    cols = [YL, BL, WHT, RED, RED, RED, WHT, BL, YL]
    f, ms = [], []
    for j in range(len(secs) - 1):
        for i in range(m - 1):
            f.append((j * m + i, (j + 1) * m + i, (j + 1) * m + i + 1, j * m + i + 1)); ms.append(cols[i])
    f.append(tuple(range(m))); ms.append(BL); f.append(tuple((len(secs) - 1) * m + i for i in range(m))[::-1]); ms.append(BL)
    g.add(v, f, ms)
    ins = [[(w * .93, t, z), (w * .93, t - .55, z), (-w * .93, t - .55, z), (-w * .93, t, z)] for z, w, k, t in st[:-1]] + [[(.03, 2.72, 6.4), (.03, 2.4, 6.3), (-.03, 2.4, 6.3), (-.03, 2.72, 6.4)]]
    g.loft(ins, WOOD, closed=False)
    ins[0] = ins[0]
    g.loft(ins[::-1], WOOD, closed=False) if False else None
    for s in (-1, 1):                                       # gunwale
        for (z, w, k, t), (z2, w2, k2, t2) in zip(st, st[1:]):
            g.beam((s * w * .97, t + .03, z), (s * max(w2 * .97, .05), t2 + .03, z2), .16, .1, YL, caps=False)
    g.box((0, 1.0, -5.95), (2.9, .6, .1), BL)
    # wheelhouse aft, awning, engine hatch
    g.box((0, 1.75, -3.7), (2.3, 2.1, 2.3), WHT, b=.03); g.box((0, 2.9, -3.7), (2.8, .12, 2.9), BL, b=.03)
    for x in (-.72, 0, .72):
        g.box((x, 2.25, -2.54), (.55, .6, .03), GD)
    for s in (-1, 1):
        g.box((s * 1.16, 2.25, -3.6), (.03, .55, 1.1), GD); g.box((s * 1.18, 1.35, -3.7), (.03, .2, 2.2), RED)
    g.box((0, .95, -.6), (1.5, .5, 1.4), WOOD, b=.03)
    # mast, boom, flags, net pile, floats, crates
    g.cyl((0, .6, 1.4), (0, 6.4, 1.4), .09, WOOD, 7, r1=.05); g.beam((0, 2.6, 1.3), (0, 4.6, -3.4), .09, .09, WOOD)
    for q in ((0, 2.75, 6.3), (0, 2.95, -4.9), (1.8, 1.2, 0), (-1.8, 1.2, 0)):
        g.beam((0, 6.2, 1.4), q, .025, .025, ST, caps=False)
    for i, c in enumerate(('ef7a1a', 'b8382a', '1f8a4a')):
        y = 6.35 - .02 * i
        g.add([(0, 6.3 - .5 * i, 1.4), (0, 5.95 - .5 * i, 1.4), (.1, 6.05 - .5 * i, .6)], [(0, 1, 2), (2, 1, 0)], 'accent#' + c)
    rnd = seeded(6)
    clump(g, (0, .85, 2.9), (1.1, .55, 1.0), 'accent#3f7f78', rnd, 1, rough=.18, flat=.3)
    for i in range(8):
        a = i * .8
        g.lathe([(0, -.12), (.12, 0), (0, .12)], (.95 * cos(a), 1.2 + .1 * sin(i * 3), 2.9 + .85 * sin(a)), (0, 1, 0), 'accent#e2622a', 5)
    for i in range(3):
        g.box((-.9 + .8 * i, .85, -1.8), (.65, .32, .45), 'accent#3d72b8' if i % 2 else YL, b=.03)
    for s in (-1, 1):
        g.lathe([(.18, -.06), (.3, -.06), (.3, .06), (.18, .06), (.18, -.06)], (s * 1.22, 2.0, -4.4), (1, 0, 0), RED, 10)
        for z in (-1.5, 1.0):
            g.lathe([(.12, -.1), (.27, -.1), (.27, .1), (.12, .1)], (s * 2.12, .55, z), (1, 0, 0), RB, 10)
    K.obj('boat_fishing', g, ao=1.5)


def mounds():
    rnd = seeded(21)
    g = Geo()
    def mound(cx, cz, a, b, h, mat, nr=5, nt=16, jag=.07, crest=.25, yaw=0):
        v, f = [(cx, h, cz)], []
        ph = [rnd.uniform(0, 6.3) for _ in range(3)]
        for r in range(1, nr + 1):
            t = r / nr
            y = h * (1 - t) ** 1.02 if t > crest else h * (1 - .82 * t)
            for k in range(nt):
                th = 2 * pi * k / nt + .15 * r
                q = 1 + jag * (sin(3 * th + ph[0]) + .8 * sin(5 * th + ph[1]) + .5 * rnd.uniform(-1, 1))
                x, z = a * t * q * cos(th), b * t * q * sin(th)
                v.append((cx + x, max(0, y + (rnd.uniform(-.04, .04) * h if r < nr else 0)) if r < nr else -.05, cz + z))
        f += [(0, 1 + (k + 1) % nt, 1 + k) for k in range(nt)]
        for r in range(nr - 1):
            for k in range(nt):
                p, q = 1 + r * nt, 1 + (r + 1) * nt
                f.append((p + k, p + (k + 1) % nt, q + (k + 1) % nt, q + k))
        g.add(v, f, mat)
    S = 'accent#f2f3f1'
    mound(0, 0, 3.6, 6.8, 3.4, S); mound(5.6, 2.5, 2.4, 3.0, 2.0, S, 4, 13); mound(-4.6, -4.4, 1.9, 2.2, 1.5, S, 4, 12)
    mound(.4, -.6, 8.2, 8.8, .16, 'accent#d3d1ca', 2, 18, crest=0)
    K.obj('salt_heap', g, ao=2.0, floor=0, sharp=40)

    # haystack: thatched dome round a pole on a brushwood base
    g = Geo()
    H = ['accent#c9a552', 'accent#b08d42']
    prof = [(1.75, .25), (2.1, .7), (2.25, 1.35), (2.1, 2.0), (1.6, 2.75), (.85, 3.35), (.2, 3.75), (0, 3.8)]
    n = 16
    v, f = [], []
    for j, (r, y) in enumerate(prof):
        for k in range(n):
            q = 1 + .05 * sin(5 * k + j) + rnd.uniform(-.035, .035)
            v.append((r * q * cos(2 * pi * k / n), y + rnd.uniform(-.05, .05), r * q * sin(2 * pi * k / n)))
    for j in range(len(prof) - 1):
        for k in range(n):
            a, b = j * n + k, j * n + (k + 1) % n
            f.append((a, a + n, b + n, b))
    g.add(v, f, H[0])
    for i in range(330):                                    # loose straw, single-sided, lying on the thatch
        t = rnd.random() ** .8
        j = min(len(prof) - 2, int(t * 6.2))
        u = rnd.random()
        lo_, hi_ = prof[j], prof[j + 1]
        a = rnd.uniform(0, 2 * pi)
        o, tt = V(cos(a), 0, sin(a)), V(-sin(a), 0, cos(a))
        dn = (o * (lo_[0] - hi_[0]) + V(0, lo_[1] - hi_[1], 0)).normalized()
        nr = tt.cross(dn)
        nr = nr if nr.dot(o) > 0 or nr.y > .5 else -nr
        p = o * (lo_[0] + (hi_[0] - lo_[0]) * u) * 1.03 + V(0, lo_[1] + (hi_[1] - lo_[1]) * u, 0) + nr * .05
        d = (dn + tt * rnd.uniform(-.35, .35)).normalized()
        L, w = rnd.uniform(.3, .6), rnd.uniform(.03, .07)
        v = [p - tt * w, p + tt * w, p + d * L + nr * .1]
        fc = (v[1] - v[0]).cross(v[2] - v[0])
        g.add(v, [(0, 1, 2) if fc.dot(nr) > 0 else (2, 1, 0)], H[i % 2], normals=[nr], ao=1)
    g.beam((0, 3.4, 0), (.08, 4.6, .05), .09, .09, WOOD)
    for i in range(9):
        a = 2 * pi * i / 9
        g.beam((2.1 * cos(a), .16, 2.1 * sin(a)), (-1.9 * cos(a + .5), .2, -1.9 * sin(a + .5)), .1, .1, WOOD)
    K.obj('haystack', g, ao=1.2, floor=0, lo=.35)


def turbine():
    """2 MW class machine of the Gujarat coast: 100 m hub height, 112 m rotor. Rotor faces +z and spins about z."""
    g = Geo()
    W = WH
    H = 100.0
    g.lathe([(2.15, 0), (2.1, 6), (1.95, 25), (1.95, 25.12), (1.75, 50), (1.75, 50.12), (1.5, 75), (1.5, 75.12), (1.22, H - 1.9)], (0, 0, 0), (0, 1, 0), W, 20)
    g.lathe([(4.2, -.4), (4.2, .3), (3.9, .45), (2.6, .6), (2.6, .75), (2.1, .75)], (0, 0, 0), (0, 1, 0), C, 20)
    g.box((0, 1.95, 2.06), (.95, 2.1, .2), DK, b=.03); g.stairs((0, .5, 4.2), (0, .95, 2.3), ST, w=1.0, side=(1, 0, 0), n=3)
    sec = lambda z, w, h, y: [(x, H + y + yy, z) for x, yy in ((-w, -h * .7), (-w * .7, -h), (w * .7, -h), (w, -h * .7), (w, h * .7), (w * .7, h), (-w * .7, h), (-w, h * .7))]
    g.loft([sec(-7.2, 1.1, 1.1, .2), sec(-6.6, 1.6, 1.6, .1), sec(1.0, 1.75, 1.75, 0), sec(2.4, 1.4, 1.4, 0)], W, (True, True))
    g.box((0, H + 1.95, -5.6), (2.2, .5, 1.6), 'accent#b9bdbb', b=.05); g.cyl((.8, H + 1.7, -6.6), (.8, H + 3.1, -6.6), .05, ST, 5)
    g.cyl((-.8, H + 1.7, -6.6), (-.8, H + 2.2, -6.6), .16, 'light_red', 8)
    g.lathe([(1.45, 0), (1.45, .5)], (0, H, 2.4), (0, 0, 1), DK, 16)
    K.obj('wind_turbine', g, ao=6, floor=0)
    r = Geo()
    r.lathe([(1.55, -.9), (1.65, -.3), (1.6, .6), (1.2, 1.5), (.6, 2.0), (0, 2.15)], (0, 0, 0), (0, 0, 1), W, 18, (True, False))
    stn = [(1.3, 1.0, 1.0, 0), (4, 1.05, .95, .12), (10, 2.0, .62, .30), (18, 1.65, .42, .20), (28, 1.25, .28, .11), (40, .85, .17, .05), (50, .55, .10, .02), (55.2, .28, .05, 0), (56, .06, .02, 0)]
    for k in range(3):
        a = 2 * pi * k / 3 + pi / 2
        o, t, z = V(cos(a), sin(a), 0), V(-sin(a), cos(a), 0), V(0, 0, 1)
        secs = []
        for R, c, th, tw in stn:
            tt, zz = t * cos(tw) + z * sin(tw), z * cos(tw) - t * sin(tw)
            pre = z * (.9 * (R / 56) ** 2)
            q = [(.55, 0), (.25, .55), (-.3, .5), (-.9 if c > 1.1 or R > 11 else -.55, 0), (-.3, -.5), (.25, -.5)]
            secs.append([o * R + pre + tt * x * c + zz * y * th for x, y in q][::1])
        r.loft([s[::-1] for s in secs][::-1] if False else secs, W, (False, True))
        for R0, R1 in ((47.5, 49.5),):
            pass
    K.obj('anim_rotor', r, 'wind_turbine', (0, H, 3.8), ao=0, extras={'spin_axis': 'z', 'rpm': 14})


K.obj('palm', palm(), ao=1.6, floor=0, lo=.4)
K.obj('palm_lod1', palm_lod(), ao=0)
trees(); houses(); apartments(); industry(); temple(); pylon(); vehicles(); boat(); mounds(); turbine()
K.export()
