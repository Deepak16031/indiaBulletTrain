"""machines.glb: the giants that build LINE 508. Run: Blender -b --factory-startup -P assets/src/machines.py [-- node ...]
launcher, girder_carrier, tbm, track_layer: y=0 is rail top (deck top -0.72). Yard machines: y=0 is the ground.
Published facts used: 40 m / 970 t girder, 27-axle 1100 t tyre transporter, 13.6 m Mixshield with double-deck gantries.
Everything else (leg shapes, colours, wheel spacing) is modelled from the general type, not from drawings."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from linekit import *

K = Kit('machines')
C, CD, ST, YE, BL, RE = 'concrete', 'concrete_dark', 'steel', 'steel_painted_yellow', 'steel_painted_blue', 'steel_painted_red'
RB, GD, WH, SY, SB = 'rubber', 'glass_dark', 'roof_white', 'sign_yellow', 'sign_blue'
DK = 'accent#33373a'
pi, cos, sin = math.pi, math.cos, math.sin
DECK = -.72


# ------------------------------------------------------------------ shared parts
def jack(g, p, q, r=.16, split=.55, body=BL, n=10):
    p, q = V(p), V(q)
    m = p.lerp(q, split)
    g.cyl(p, m, r, body, n)
    g.cyl(m - (m - p).normalized() * .12, m, r * 1.18, body, n)
    g.cyl(m, q, r * .6, ST, 8, caps=(False, False))


def flood(g, p, aim, mat='light_cool', s=1.0):
    p, d = V(p), V(aim).normalized()
    R = Geo.frame(d)
    g.box(p, (.5 * s, .36 * s, .16 * s), DK, b=.02, R=R)
    g.box(p + d * .085 * s, (.42 * s, .28 * s, .012), mat, R=R)


def genset(g, c, s, col=WH, doors=4, axis='z'):
    """Container power pack with louvres, door seams and exhaust."""
    c, (w, h, l) = V(c), s
    with g.at(*c, ry=0 if axis == 'z' else 90):
        g.box((0, h / 2, 0), (w, h, l), col, b=.05)
        g.box((0, .05, 0), (w + .06, .12, l + .06), DK)
        for sx in (-1, 1):
            for i in range(doors):
                z = -l / 2 + l * (i + .5) / doors
                g.box((sx * (w / 2 + .012), h * .5, z), (.03, h * .74, l / doors * .86), col, skip='-x' if sx > 0 else '+x')
                for k in range(3):
                    g.box((sx * (w / 2 + .03), h * (.45 + .13 * k), z), (.03, h * .06, l / doors * .6), DK, skip='-x' if sx > 0 else '+x')
        g.cyl((w * .2, h, l * .3), (w * .2, h + .7, l * .3), .09, ST, 8)
        g.lathe([(.42, 0), (.42, .12), (.38, .14)], (0, h, -l * .22), (0, 1, 0), DK, 14, (False, True))


def cabin(g, c, s, col=WH, face=1, roof=None):
    """Operator cabin: frame, raked wraparound glazing, roof lip, AC unit. face = +-1 looks along +-z."""
    w, h, d = s
    with g.at(*c, ry=0 if face > 0 else 180):
        g.box((0, .06, 0), (w, .12, d), DK, b=.02)
        g.box((0, h * .22, -.02), (w * .98, h * .34, d * .94), col, b=.04)
        a = h * .4
        v = [(-w * .47, a, -d * .45), (w * .47, a, -d * .45), (w * .47, a, d * .45), (-w * .47, a, d * .45),
             (-w * .45, h * .92, -d * .45), (w * .45, h * .92, -d * .45), (w * .45, h * .92, d * .3), (-w * .45, h * .92, d * .3)]
        g.add(v, [(0, 1, 5, 4)[::-1], (1, 2, 6, 5)[::-1], (2, 3, 7, 6)[::-1], (3, 0, 4, 7)[::-1]], [col, GD, GD, GD])
        for i in (1, 2, 3, 0):
            g.beam(v[i], v[i + 4], .07, .07, col, caps=False)
        for sx in (-1, 1):
            g.beam((sx * w * .468, a, -d * .05), (sx * w * .452, h * .92, -d * .05), .06, .05, col, caps=False)
        g.box((0, h * .95, -d * .04), (w * 1.04, h * .07, d * .98), roof or col, b=.03)
        g.box((0, h * 1.03, -d * .2), (w * .5, h * .1, d * .4), WH, b=.03)


def reel(g, c, R, w, axis=(1, 0, 0), col=RE, n=20):
    c, d = V(c), V(axis).normalized()
    for s in (-1, 1):
        g.cyl(c + d * (s * w / 2 - .02), c + d * (s * w / 2 + .02), R, col, n)
    g.cyl(c - d * w / 2, c + d * w / 2, R * .78, RB, n, caps=(False, False))


def drum(g, c, R, L, axis=(1, 0, 0), turns=9, n=14):
    """Winch drum with rope lay."""
    c, d = V(c), V(axis).normalized()
    p = []
    for i in range(turns):
        h = L * i / turns
        p += [(R, h), (R * 1.07, h + L / turns / 2)]
    p.append((R, L))
    g.lathe(p, c - d * L / 2, d, ST, n)
    for s in (-1, 1):
        a = c + d * s * L / 2
        g.cyl(a, a + d * s * .05, R * 1.45, DK, n)


def lattice(g, A, B, w, h, n, mat, chord=.12, web=.06, w1=None, h1=None, tri=False, seg=0):
    """Square (or triangular) lattice boom between A and B, optionally tapering to w1 x h1."""
    A, B = V(A), V(B)
    X, Y, Z = Geo.frame(B - A)
    w1, h1 = w1 if w1 else w, h1 if h1 else h
    cr = [(-.5, 0), (.5, 0), (0, 1)] if tri else [(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)]
    P = lambda t, k: A.lerp(B, t) + X * cr[k][0] * (w + (w1 - w) * t) + Y * cr[k][1] * (h + (h1 - h) * t)
    m = len(cr)
    for k in range(m):
        if seg:
            g.tube([P(0, k), P(1, k)], chord / 2, mat, seg)
        else:
            g.beam(P(0, k), P(1, k), chord, chord, mat)
    for i in range(n):
        for k in range(m):
            a, b = (k, (k + 1) % m) if i % 2 else ((k + 1) % m, k)
            g.beam(P(i / n, a), P((i + 1) / n, b), web, web, mat, caps=False)
            if not tri or i % 2 == 0:
                g.beam(P(i / n, k), P(i / n, (k + 1) % m), web, web, mat, caps=False)
    for k in range(m):
        g.beam(P(1, k), P(1, (k + 1) % m), chord, chord, mat, caps=False)
    return P


def crawler(g, x, L, H, w, shoes, mat=DK, frame=DK, rollers=6):
    """Track loop of separate shoes round a sprocket and idler, y=0 ground."""
    r = H / 2
    s = L - H
    per = 2 * s + 2 * pi * r
    pt = per / shoes
    for i in range(shoes):
        d = i * pt
        if d < s:
            p, a = V(x, 0, -s / 2 + d), 0
        elif d < s + pi * r:
            t = (d - s) / r
            p, a = V(x, r - r * cos(t), s / 2 + r * sin(t)), t
        elif d < 2 * s + pi * r:
            p, a = V(x, H, s / 2 - (d - s - pi * r)), pi
        else:
            t = (d - 2 * s - pi * r) / r
            p, a = V(x, r + r * cos(t), -s / 2 - r * sin(t)), pi + t
        f = Vector((0, sin(a), cos(a)))
        u = Vector((0, cos(a), -sin(a)))
        g.box(p + u * .035, (w, .07, pt * .86), mat, R=(Vector((1, 0, 0)), u, f))
        g.box(p + u * -.012, (w * .96, .05, pt * .2), mat, R=(Vector((1, 0, 0)), u, f), skip='+y-x+x')
    for z in (-s / 2, s / 2):
        g.cyl((x - w * .28, r, z), (x + w * .28, r, z), r * .86, frame, 14)
        g.cyl((x - w * .4, r, z), (x + w * .4, r, z), r * .3, ST, 10)
    g.box((x, r, 0), (w * .55, H * .5, s * .96), frame, b=.05)
    for i in range(rollers):
        z = -s / 2 + s * (i + .5) / rollers
        g.cyl((x - w * .34, .2 * H, z), (x + w * .34, .2 * H, z), H * .12, ST, 8)


# ------------------------------------------------------------------ full-span launching gantry
def launcher():
    """Set up to place the span z=-20..20: rear C-legs on the last finished deck, front legs on the piers at +20 and +60."""
    g = Geo()
    BX, W = 4.0, 1.7
    yb, yt, yn = 9.95, 13.95, 12.4
    z0, zm, zn = -37.0, 25.0, 71.0
    nm, nn = 16, 12
    top = lambda z: yt if z <= zm else (yn if z >= zm + 7.67 else yt + (yn - yt) * (z - zm) / 7.67)
    Z = [z0 + (zm - z0) * i / nm for i in range(nm + 1)] + [zm + (zn - zm) * i / nn for i in range(1, nn + 1)]
    for s in (-1, 1):
        for q in (-1, 1):
            x = s * BX + q * W / 2
            main = lambda z: z <= zm
            g.beam((x, yb, z0), (x, yb, zm), .5, .8, YE, b=.05)
            g.beam((x, yb, zm - .02), (x, yb, zn), .4, .62, YE, b=.04)
            g.beam((x, yt, z0), (x, yt, zm), .5, .7, YE, b=.05)
            g.beam((x, yt, zm), (x, yn, zm + 7.67), .4, .6, YE, b=.04, ext=.1)
            g.beam((x, yn, zm + 7.67), (x, yn, zn), .4, .56, YE, b=.04)
            for i, z in enumerate(Z):
                m = z <= zm
                sz = .34 if m else .24
                if i % 2 == 0 or not m:
                    g.beam((x, yb, z), (x, top(z), z), sz, sz, YE, caps=False, up=(0, 0, 1))
                if i < len(Z) - 1:
                    a, b = (yb, top(Z[i + 1])) if i % 2 else (top(z), yb)
                    g.beam((x, a, z), (x, b, Z[i + 1]), sz * 1.1, sz, YE, caps=False, up=(1, 0, 0))
                # gussets on the outer face
                if q == s:
                    xo = x + s * .27
                    r = .75 if m else .5
                    hi, lo = top(z) - .2, yb + .25
                    dn = [(-r, .3), (r, .3), (r * .55, -.75), (-r * .55, -.75)]
                    if i % 2 == 0:
                        g.poly([(xo, hi + v, z + u) for u, v in dn], .05, YE, n=(1, 0, 0))
                    else:
                        g.poly([(xo, lo - v, z + u) for u, v in dn], .05, YE, n=(1, 0, 0))
        for i in range(len(Z) - 1):                       # horizontal bracing inside each beam
            a, b = s * BX - W / 2, s * BX + W / 2
            g.beam((a, yb, Z[i]), (b, yb, Z[i + 1]), .16, .14, YE, caps=False)
            if Z[i] >= zm:
                g.beam((b, top(Z[i]), Z[i]), (a, top(Z[i + 1]), Z[i + 1]), .14, .12, YE, caps=False)
            else:
                g.beam((a, yt, Z[i]), (b, yt, Z[i]), .2, .2, YE, caps=False)
        for z in (-21.5, -6, 9.5, 25, 40, 55.5):          # bolted field splices
            m = z < zm
            for q in (-1, 1):
                x = s * BX + q * (W / 2 + (.26 if m else .21))
                for y, h in ((yb, .62), (top(z), .5)):
                    if q == s:
                        g.box((x, y, z), (.05, h, 1.5), YE, b=.01)
                        g.bolts((x + q * .025, y, z), (q, 0, 0), (0, 0, 1), 6, 2, .22, .3, r=.045, h=.035, seg=5)
        # trolley rail
        for q in (-1, 1):
            g.box((s * BX + q * W / 2, yt + .41, (z0 + zm) / 2), (.12, .13, zm - z0 - 1), ST, skip='-y')
        for z in (z0 + .8, zm - .8):                      # end stops with buffers
            for q in (-1, 1):
                g.box((s * BX + q * W / 2, yt + .75, z), (.4, .8, .3), RE, b=.04)
        # outside walkway on brackets, continuous handrail
        xw = s * (BX + W / 2 + .75)
        g.box((xw, yb + .25, (z0 + zn) / 2), (.85, .05, zn - z0), ST)
        for z in Z:
            g.beam((s * (BX + W / 2), yb - .1, z), (xw + s * .4, yb + .2, z), .08, .1, YE, caps=False)
        g.rail([(xw + s * .4, yb + .27, z0), (xw + s * .4, yb + .27, zn)], YE, step=2.6, r=.028)
        # cable tray and festoon pipes along the inner face
        for k in range(3):
            g.tube([(s * (BX + W / 2 + .3), yb - .15 - .12 * k, z0), (s * (BX + W / 2 + .3), yb - .15 - .12 * k, zn - 6)], .045, RB if k else ST, 5)
        for z in (-28, -12, 4, 34, 50, 66):
            flood(g, (s * (BX + W / 2 + .45), yb - .55, z), (s * -.35, -1, .1))
        for z in (-2, 20, 48):
            g.box((s * (BX + W / 2 + .36), 12.1 if z < zm else 11.3, z), (.04, 1.0 if z < zm else .8, 3.4), SB if z != 20 else SY, b=.015)
    # end frames that tie the two beams (clear of the hoist ropes)
    for z, yy in ((z0, (yb, yt)), (zn, (yb, yn)), (47.99, (yb, yn))):
        for y in yy:
            g.box((0, y, z), (2 * BX + W, .5, .5), YE, b=.04)
        n = 4
        for k in range(n):
            x0, x1 = -3.1 + 6.2 * k / n, -3.1 + 6.2 * (k + 1) / n
            a, b = (yy[0], yy[1]) if k % 2 else (yy[1], yy[0])
            g.beam((x0, a, z), (x1, b, z), .22, .22, YE, caps=False)

    # ---- rear C-legs: they reach round the girder and stand on the deck edges
    zr = -23.2
    for s in (-1, 1):
        for dz in (-1.5, 1.5):
            z = zr + dz
            pts = [(BX + .2, yb - .55), (6.0, yb - .9), (7.35, 7.7), (7.35, 1.9), (5.2, .95)]
            for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
                g.beam((s * x0, y0, z), (s * x1, y1, z), .75, .95, BL, b=.07, ext=.28, up=(0, 0, 1))
            g.box((s * 5.05, .55, z), (1.0, .9, 1.0), BL, b=.06)
            g.cyl((s * 5.05, -.35, z), (s * 5.05, .15, z), .3, ST, 14)
            g.box((s * 5.05, -.53, z), (1.25, .38, 1.25), YE, b=.05)
            for k in range(3):                             # web stiffeners
                g.box((s * 7.35, 3.2 + 1.5 * k, z), (1.03, .1, .83), BL)
        for y, x in ((7.6, 7.35), (4.9, 7.35), (2.1, 7.35)):
            g.box((s * x, y, zr), (.5, .55, 2.2), BL, b=.05)
        g.beam((s * 7.35, 2.3, zr - 1.2), (s * 7.35, 4.7, zr + 1.2), .22, .22, BL, caps=False)
        g.beam((s * 7.35, 7.4, zr - 1.2), (s * 7.35, 5.1, zr + 1.2), .22, .22, BL, caps=False)
        g.box((s * (BX + .1), yb - .62, zr), (2.4, .5, 4.4), BL, b=.06)
        g.bolts((s * (BX + W / 2 + .5), yb - .37, zr), (0, 1, 0), (0, 0, 1), 8, 1, .5, .2, r=.06, h=.05)
        g.ladder((s * 8.05, .2, zr), (s * 8.05, 10.2, zr), ST, up=(s, 0, 0), cage=True)
        jack(g, (s * 7.0, 2.7, zr - 1.5), (s * 5.3, .7, zr - 1.5), .13)
        jack(g, (s * 7.0, 2.7, zr + 1.5), (s * 5.3, .7, zr + 1.5), .13)

    # ---- front portal legs on the pier heads
    def portal(z, big):
        w = .95 if big else .7
        yf = -4.5
        for s in (-1, 1):
            a, b = V(s * (BX - .1), yb - .5, z), V(s * 3.18, yf + 2.3, z)
            g.beam(a, b, w, w, BL, b=.07, up=(0, 0, 1))
            g.beam(b + V(0, .15, 0), (s * 3.16, yf + .95, z), w * 1.25, w * 1.2, BL, b=.05, up=(0, 0, 1))
            g.cyl((s * 3.16, yf + .4, z), (s * 3.16, yf + 1, z), w * .36, ST, 14)
            g.box((s * 3.14, yf + .21, z), (.82, .42, 1.15 if big else .9), YE, b=.05)
            for k in range(1, 6):
                p = a.lerp(b, k / 6)
                g.box(p, (w + .09, .1, w + .09), BL)
            jack(g, (s * 2.55, yf + 2.6, z), (s * 2.65, yf + .35, z), .12)
            g.box((s * BX, yb - .5, z), (2.5, .42, 1.6 if big else 1.2), BL, b=.05)
        g.box((0, yb - .75, z), (2 * BX, .8 if big else .6, .8), BL, b=.06)
        ys = [8.6, 4.6, .6, -2.4] if big else [8.8, 4.6, .6, -2.4]
        xx = lambda y: 3.16 + (BX - .1 - 3.18) * (y - yf - 2.3) / (yb - .5 - yf - 2.3)
        for y in ys[1:]:
            g.box((0, y, z), (2 * xx(y), .42, .42), BL, b=.04)
        for y1, y0 in zip(ys, ys[1:]):
            for s in (-1, 1):
                g.beam((s * xx(y1), y1, z), (-s * xx(y0), y0, z), .24, .24, BL, caps=False, up=(0, 0, 1))
        # access tower ladder with landings
        for y1, y0 in zip([yb] + ys[1:3], ys[1:4]):
            g.ladder((4.75, y0, z), (4.75, y1 + .2, z), ST, up=(1, 0, 0))
            g.box((4.6, y0 - .03, z), (1.6, .05, 1.2), ST)
            g.rail([(5.4, y0, z - .6), (5.4, y0, z + .6), (3.9, y0, z + .6)], YE, step=1.3)
    portal(20.95, True)
    portal(60.0, False)

    # ---- machinery houses, cabin, stairs
    for s in (-1, 1):
        genset(g, (s * BX, yt + .5, -32.6 if s > 0 else -33.2), (2.1, 2.3, 6.0 if s > 0 else 4.8), WH if s > 0 else BL)
        g.rail([(s * (BX + 1.25), yt + .4, -36.6), (s * (BX + 1.25), yt + .4, -29.4)], YE, step=1.8)
    cabin(g, (6.6, 7.3, 17.0), (1.9, 2.3, 2.4), WH, face=-1)
    g.box((6.6, 9.75, 17.0), (.3, .5, 1.8), YE)
    g.beam((6.6, 9.9, 17), (4.8, 9.9, 17), .3, .3, YE)
    reel(g, (-6.9, 11.0, -34.0), 1.05, .7)
    g.beam((-6.9, 11.0, -34.0), (-4.9, 11.0, -34), .2, .2, YE)
    g.stairs((5.9, yb + .27, -30.5), (5.9, yt + .4, -35), ST, w=.75, side=(1, 0, 0))
    # nose tip: landing jacks and launching rollers
    for s in (-1, 1):
        g.box((s * BX, yb - .55, zn - 1.2), (1.5, .5, 1.8), BL, b=.05)
        g.cyl((s * BX - .6, yb - .85, zn - 1.2), (s * BX + .6, yb - .85, zn - 1.2), .22, ST, 12)
        jack(g, (s * BX, yb - .6, zn - .35), (s * BX, yb - 2.6, zn - .35), .14)
        g.box((s * BX, yb - 2.68, zn - .35), (.6, .12, .6), YE)
        g.cyl((s * BX, yn + .28, zn - .3), (s * BX, yn + .62, zn - .3), .11, 'light_red', 8)
        g.cyl((s * BX, yt + .35, z0 + .2), (s * BX, yt + 1.9, z0 + .2), .035, ST, 5)
        g.cyl((s * BX, yt + 1.9, z0 + .2), (s * BX, yt + 2.2, z0 + .2), .11, 'light_red', 8)
    return g


def trolley():
    """Hoist trolley, local origin = rail level on the line centre."""
    g = Geo()
    for s in (-1, 1):
        for q in (-1, 1):
            x = s * 4.0 + q * .85
            g.box((x, .42, 0), (.34, .5, 5.2), RE, b=.05)
            for z in (-2.0, -1.2, 1.2, 2.0):
                g.cyl((x - .09, .28, z), (x + .09, .28, z), .28, ST, 12)
    for z in (-1.55, 1.55):                                # twin cross girders
        g.box((0, 1.15, z), (10.2, 1.0, .85), RE, b=.07)
        for x in (-4.6, -3.4, -1.7, 0, 1.7, 3.4, 4.6):
            g.box((x, 1.15, z), (.08, .9, .93), RE)
    for s in (-1, 1):
        g.box((s * 2.75, .95, 0), (1.3, .45, 2.4), RE, b=.05)
        for k in (-.42, -.14, .14, .42):                    # head sheaves
            g.cyl((s * 2.75 + k - .05, 1.45, 0), (s * 2.75 + k + .05, 1.45, 0), .48, ST, 14)
        g.box((s * 2.75, 1.45, .0), (.12, .16, 1.9), DK)
        drum(g, (s * 1.0, 2.2, .1), .45, 1.5)
        g.box((s * 2.35, 2.1, .1), (.8, .85, .8), DK, b=.05)   # gearbox
        g.cyl((s * 2.75, 2.15, .1), (s * 3.75, 2.15, .1), .27, BL, 12, b=.03)
        g.box((s * 1.0, 1.7, .1), (2.2, .14, 1.7), RE, b=.02)
        for k in range(4):                                  # rope to the sheaves
            g.beam((s * (.7 + k * .2), 2.65, .1), (s * 2.75 + (k - 1.5) * .28, 1.92, .02), .035, .035, ST, caps=False)
    g.box((0, 2.25, -1.7), (2.6, 1.2, .7), WH, b=.04)
    for k in range(3):
        g.box((-.85 + k * .85, 2.25, -2.07), (.75, 1.0, .03), WH, b=.01)
    g.box((0, 1.68, 0), (10.4, .05, 4.3), ST)
    g.rail([(-5.2, 1.7, -2.1), (5.2, 1.7, -2.1), (5.2, 1.7, 2.1), (-5.2, 1.7, 2.1), (-5.2, 1.7, -2.1)], YE, step=1.75)
    for s in (-1, 1):
        flood(g, (s * 4.9, 1.2, 2.15), (0, -1, .35))
        g.cyl((s * 5.0, 2.75, -2.0), (s * 5.0, 3.0, -2.0), .1, 'light_red', 8)
    return g


def ropes():
    """Unit-height rope falls from y=0 to y=-1; scale Y = rope length."""
    g = Geo()
    for s in (-1, 1):
        for k in (-.42, -.14, .14, .42):
            for z in (-.46, .46):
                g.tube([(s * 2.75 + k, -1, z * .72), (s * 2.75 + k, 0, z)], .028, ST, 4)
    return g


def spreader():
    """Lifting beam, local y=0 at the lower sheave axis; hanger bars end at the girder deck 2.15 m below."""
    g = Geo()
    for z in (-.5, .5):
        g.box((0, -.65, z), (8.2, .85, .4), YE, b=.05)
        for x in (-3.6, -1.6, 0, 1.6, 3.6):
            g.box((x, -.65, z), (.07, .78, .48), YE)
    for s in (-1, 1):
        for k in (-.42, -.14, .14, .42):
            g.cyl((s * 2.75 + k - .05, 0, 0), (s * 2.75 + k + .05, 0, 0), .36, ST, 12)
        for k in (-.62, .62):
            g.box((s * 2.75 + k, -.15, 0), (.08, .9, .8), RE, b=.02)
        g.box((s * 2.75, -1.0, 0), (1.4, .22, 1.5), YE, b=.03)
        for z in (-.4, .4):
            g.cyl((s * 2.75, -2.2, z), (s * 2.75, -.85, z), .07, ST, 8)
            g.cyl((s * 2.75, -.89, z), (s * 2.75, -.72, z), .13, DK, 6)
            g.box((s * 2.75, -2.1, z), (.42, .07, .42), ST)
    for s in (-1, 1):
        g.box((s * 3.95, -.65, 0), (.2, .7, 1.0), SY, b=.03)
    return g


def build_launcher():
    g = launcher()
    dy = 4.6                                                # girder hangs this far above its final seat
    K.obj('launcher', g, ao=4, extras={'span_centre_z': 0, 'pier_z': [-20, 20, 60], 'girder_dy': dy, 'rail_y': 14.41, 'trolley_z_range': [-33, 17.4]})
    t, r, s = trolley(), ropes(), spreader()
    ys = DECK + dy + 2.15
    L = 14.41 + 1.45 - ys
    parts = (('trolley', t, 'launcher', None, (1, 1, 1), 2.5, {}), ('cable', r, 'anim_trolley_', (0, 1.45, 0), (1, L, 1), 0, {'unit_height': 1}),
             ('spreader', s, 'anim_trolley_', (0, ys - 14.41, 0), (1, 1, 1), 1.5, {'deck_offset': -2.15}))
    for kind, geo, par, loc, sc, ao, ex in parts:
        for i, z in ((1, 16.8), (2, -16.8)):
            parent, at = (par, (0, 14.41, z)) if loc is None else (par + str(i), loc)
            if i == 1:
                K.obj(f'anim_{kind}_1', geo, parent, at, sc, ao=ao, extras=ex)
            else:
                K.twin(f'anim_{kind}_2', f'anim_{kind}_1', parent, at, sc, extras=ex)
    for i, (x, y, z) in enumerate([(5.3, 9.4, -12), (-5.3, 9.4, -12), (5.3, 9.4, 34), (-5.3, 9.4, 34)]):
        K.empty(f'light_launcher_{i + 1}', 'launcher', (x, y, z))
    K.empty('cam_launcher_cab', 'launcher', (6.6, 8.9, 16.4))
    K.empty('cam_launcher_top', 'launcher', (0, 17.6, -30))


# ------------------------------------------------------------------ girder transporter
def carrier():
    """27 axle lines on tyres, 1100 t class. Carries a girder with its node raised by 6.22 m."""
    g = Geo()
    R, pitch, n = .68, 1.5, 27
    z0 = -pitch * (n - 1) / 2
    ax = DECK + R
    for s in (-1, 1):
        x = s * 2.95
        g.box((x, 1.43, 0), (1.25, 1.05, 44.0), YE, b=.07)
        for i in range(23):
            g.box((x + s * .635, 1.43, -21 + i * 42 / 22), (.05, .9, .12), YE, skip='-x' if s > 0 else '+x')
        for i in range(n):
            z = z0 + i * pitch
            g.wheel((x + s * .42, ax, z), R, .42, s, 13, lite=True)
            g.wheel((x - s * .42, ax, z), R, .42, -s, 11, simple=True, lite=True)
            g.box((x, ax + .1, z), (.36, .3, .3), DK, skip='-x+x')
            g.beam((x, ax + .2, z), (x, .92, z - .42), .34, .24, BL, caps=False)       # swing arm
            g.beam((x, ax + .12, z + .06), (x, .95, z + .3), .15, .15, ST, caps=False)   # suspension ram
        g.box((x, .87, 0), (.9, .12, 40.6), DK, skip='+y')
        g.tube([(x + s * .68, 1.05, -21.5), (x + s * .68, 1.05, 21.5)], .04, RB, 5)
        g.tube([(x + s * .68, 1.18, -21.5), (x + s * .68, 1.18, 21.5)], .03, ST, 5)
    for i in range(9):
        g.box((0, 1.38, -18 + 4.5 * i), (4.8, .7, .55), YE, b=.05)
    for z in (-16.8, 16.8):                                 # bolster saddles
        g.box((0, 1.7, z), (6.2, .36, 1.7), BL, b=.05)
        for s in (-1, 1):
            g.box((s * 2.1, 1.98, z), (1.0, .24, 1.1), RB, b=.03)
            g.box((s * 3.05, 2.12, z), (.25, .55, 1.0), RE, b=.04)
            jack(g, (s * 1.0, 1.2, z - .4), (s * 1.0, 1.75, z - .4), .15, .6, DK)
    for e in (-1, 1):
        g.box((0, 1.5, e * 23.6), (6.6, .3, 3.6), YE, b=.05)
        cabin(g, (1.95 * e, 1.65, e * 24.2), (1.9, 2.2, 2.2), YE, face=e, roof=WH)
        genset(g, (-1.4 * e, 1.65, e * 23.5), (3.0, 1.75, 3.0), BL, doors=3)
        g.rail([(-3.25 * e, 1.65, e * 21.9), (-3.25 * e, 1.65, e * 25.35), (3.25 * e, 1.65, e * 25.35)], RE, step=1.4)
        g.box((0, 1.15, e * 25.45), (6.6, .5, .14), RE, b=.03)
        for i in range(8):
            g.box((-2.9 + i * .83, 1.15, e * 25.53), (.4, .5, .02), WH)
        for s in (-1, 1):
            g.box((s * 2.6, .75, e * 25.4), (.5, .3, .14), DK, b=.03)
            g.box((s * 2.6, .75, e * 25.48), (.4, .2, .02), 'light_warm' if e > 0 else 'light_red')
            g.ladder((s * 3.45, -.3, e * 22.6), (s * 3.45, 1.7, e * 22.6), ST, up=(s, 0, 0))
        g.cyl((1.95 * e, 4.0, e * 24.0), (1.95 * e, 4.2, e * 24.0), .1, 'light_red', 8)
    return g


# ------------------------------------------------------------------ casting-yard straddle carrier (y=0 ground)
def straddle():
    """Tyre-mounted 1100 t gantry. Holds a girder with its node raised by 5.8 m (soffit 1.7 m above the yard)."""
    g = Geo()
    X, Zp = 8.9, 16.8
    R = .82
    for s in (-1, 1):
        g.box((s * X, 10.9, 0), (1.5, 1.7, 2 * Zp + 3.0), YE, b=.08)             # longitudinal top beams
        for i in range(17):
            g.box((s * (X + .76), 10.9, -16 + 2 * i), (.06, 1.5, .14), YE)
        for e in (-1, 1):
            z = e * Zp
            for d in (-1.7, 1.7):                                                 # A-legs
                g.beam((s * X, 10.1, z + d * .45), (s * X, 3.05, z + d * 1.4), .9, .8, YE, b=.06, up=(1, 0, 0))
            g.box((s * X, 6.6, z), (.6, .5, 2.6), YE, b=.05)
            g.box((s * X, 2.7, z), (1.4, .9, 9.6), BL, b=.07)                      # equaliser beam
            for k in range(6):
                zz = z - 4.0 + 1.6 * k
                g.cyl((s * X, 1.75, zz), (s * X, 2.3, zz), .42, DK, 8)            # slewing bogie
                g.beam((s * X, 1.75, zz), (s * X, R + .1, zz), .34, .5, BL, caps=False, up=(0, 0, 1))
                for q in (-1, 1):
                    g.wheel((s * X + q * .5, R, zz), R * .93, .5, q, 11, lite=True)
                g.cyl((s * X - .5, R, zz), (s * X + .5, R, zz), .14, ST, 8, caps=(False, False))
            g.ladder((s * (X + .85), .9, z + e * 1.0), (s * (X + .85), 11.8, z + e * 1.0), ST, up=(s, 0, 0), cage=True, step=.55, hoop=3.4)
        genset(g, (s * X, 11.75, s * 6), (2.0, 1.9, 4.4), BL, doors=3)
        g.rail([(s * (X + .7), 11.75, -18.2), (s * (X + .7), 11.75, 18.2)], RE, step=3.0)
        g.rail([(s * (X - .7), 11.75, -15.6), (s * (X - .7), 11.75, 15.6)], RE, step=3.0)
        g.box((s * (X + .8), 10.9, -7), (.03, 1.1, 5), SB)
    for e in (-1, 1):
        z = e * Zp
        for d in (-1.0, 1.0):
            g.box((0, 11.1, z + d), (2 * X, 1.5, .7), YE, b=.07)
        for s in (-1, 1):
            g.beam((s * (X - .15), 6.75, z), (s * (X - 3.2), 10.5, z), .5, .5, YE, b=.05)
            drum(g, (s * 2.75, 12.5, z), .42, 1.7, turns=6, n=12)
            g.box((s * 3.6, 11.9, z), (4.4, .14, 1.5), DK)
            for q in (-1, 1):
                g.box((s * 2.75 + q * .92, 12.2, z), (.1, .7, .9), YE)
            g.box((s * 4.2, 12.4, z), (.9, .9, .9), DK, b=.05)
            g.cyl((s * 4.65, 12.4, z), (s * 5.6, 12.4, z), .27, BL, 12, b=.03)
            for k in (-.42, -.14, .14, .42):
                for q in (-.3, .3):
                    g.beam((s * 2.75 + k, 7.3, z + q * .8), (s * 2.75 + k, 12.4, z + q), .05, .05, ST, caps=False)
        with g.at(0, 7.3, z):
            g.join(SPREAD)
    cabin(g, (X - .2, 8.0, Zp - 3.4), (1.8, 2.2, 2.2), WH, face=-1)
    g.box((X - .2, 10.2, Zp - 3.4), (.4, .3, 1.8), DK)
    return g


# ------------------------------------------------------------------ TBM
AX = 2.6


def cutterhead():
    """Mixshield cutting wheel, local origin on the axis, face towards +z. 13.6 m diameter."""
    g = Geo()
    n = 64
    rad = [0, .9, 1.7, 3.2, 4.8, 6.2, 6.55, 6.72, 6.8]
    dz = [0, 0, -.02, -.06, -.14, -.26, -.36, -.52, -.75]
    P = lambda r, i, z: (r * cos(2 * pi * i / n), r * sin(2 * pi * i / n), z)
    slot = lambda j, i: 2 <= j <= 4 and i % 8 in (3, 7)
    v, f, ms = [], [], []
    for r, z in zip(rad, dz):
        v += [P(r, i, z) for i in range(n)]
    for j in range(len(rad) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            if slot(j, i):
                continue
            q = (a, a + n, b + n) if j == 0 else (a, a + n, b + n, b)
            f.append(q)
            ms.append(BL if (i % 8 < 3 and j >= 2) or j >= 5 else ('accent#c9ccca' if j >= 2 else RE))
    g.add(v, f, ms)
    for i in range(3, n, 4):                                # slot walls
        for j in range(2, 5):
            r0, r1, z0, z1 = rad[j], rad[j + 1], dz[j], dz[j + 1]
            D = -1.0
            a0, a1, b0, b1 = P(r0, i, z0), P(r1, i, z1), P(r0, i + 1, z0), P(r1, i + 1, z1)
            dn = lambda p: (p[0], p[1], D)
            g.add([a0, a1, dn(a1), dn(a0)], [(0, 1, 2, 3)], DK)
            g.add([b0, b1, dn(b1), dn(b0)], [(3, 2, 1, 0)], DK)
            if j == 2:
                g.add([a0, b0, dn(b0), dn(a0)], [(3, 2, 1, 0)], DK)
            if j == 4:
                g.add([a1, b1, dn(b1), dn(a1)], [(0, 1, 2, 3)], DK)
    g.lathe([(6.8, -1.6), (6.8, -.75)], (0, 0, 0), (0, 0, 1), BL, n)
    g.lathe([(6.8, -1.6), (3.0, -1.6), (2.6, -2.6)], (0, 0, 0), (0, 0, 1), DK, n, flip=True)
    g.lathe([(0, -1.35), (6.7, -1.35)], (0, 0, 0), (0, 0, 1), DK, 32, flip=True)       # dark chamber behind the slots
    zf = lambda r: float(np.interp(r, rad, dz))

    def disc(r, a, tilt=0.0, R=.24):
        """Disc cutter in its housing; the disc rolls tangentially."""
        o = Vector((cos(a), sin(a), 0)); t = Vector((-sin(a), cos(a), 0)); u = Vector((0, 0, 1))
        c = o * r + u * zf(r)
        ax = (o * cos(tilt) - u * sin(tilt)).normalized()
        nn = (u * cos(tilt) + o * sin(tilt)).normalized()
        g.box(c + nn * .012, (.42, .62, .05), DK, R=(ax, t, nn), skip='-z')
        g.lathe([(R * .6, -.13), (R * .8, -.06), (R, 0), (R * .8, .06), (R * .6, .13)], c + nn * -.05, ax, ST, 8, (True, True))
    k = 0
    for i in range(8):
        a = 2 * pi * (i * 8 + 1.5) / n                      # spokes
        for r in np.arange(1.35 + .22 * (i % 2), 6.2, .62 if i % 2 else .7):
            disc(r, a + (.045 if (k % 2) else -.045) * 3 / max(r, 1.2)); k += 1
        disc(6.42, a, .45); disc(6.62, a + .09, .9)
        b = 2 * pi * (i * 8 + 5.5) / n                      # panels
        for r in (2.5, 3.6, 4.7, 5.7):
            disc(r + .13 * (i % 3), b)
    for a in (0, pi / 2, pi, 3 * pi / 2):                    # centre double discs
        disc(.42, a + .2); disc(.8, a + .9)
    for i in range(3, n, 4):                                # scrapers along both slot edges
        for e in (i, i + 1):
            a = 2 * pi * e / n
            o, t = Vector((cos(a), sin(a), 0)), Vector((-sin(a), cos(a), 0)) * (1 if e == i else -1)
            for r in np.arange(1.95, 6.1, .52):
                c = o * r + Vector((0, 0, zf(r) + .05)) - t * .1
                g.box(c, (.42, .16, .12), RE if False else ST, R=(o, Vector((0, 0, 1)).cross(o), Vector((0, 0, 1))), skip='-z')
    for i in range(16):                                     # bucket lips on the rim
        a = 2 * pi * (i + .1) / 16
        o, t = Vector((cos(a), sin(a), 0)), Vector((-sin(a), cos(a), 0))
        g.box(o * 6.79 + Vector((0, 0, -.95)), (.1, .5, .9), ST, b=.02, R=(o, t, Vector((0, 0, 1))))
    g.lathe([(.9, 0), (.72, .16), (.3, .24), (0, .25)], (0, 0, 0), (0, 0, 1), RE, 24)     # nose cone
    return g


def tbm_body():
    """Shield z=-1.7..-14, double-deck backup gantries to z=-55. y=0 rail top, axis at y=2.6."""
    g = Geo()
    WHT = 'accent#dfe2e0'
    o = (0, AX, 0)
    Z = (0, 0, 1)
    Ro = 6.72
    prof = [(Ro - .1, -13.9), (Ro, -13.8), (Ro, -9.62), (Ro - .07, -9.56), (Ro - .07, -9.44), (Ro, -9.38), (Ro, -5.6), (Ro + .03, -5.55),
            (Ro + .03, -1.95), (Ro - .15, -1.72)]
    g.lathe(prof, o, Z, WHT, 72)
    g.lathe([(Ro - .08, -13.9), (Ro - .08, -9.3), (Ro - .45, -9.0), (Ro - .45, -4.2), (0, -4.2)], o, Z, 'accent#8d9396', 48, flip=True)
    g.lathe([(Ro - .1, -13.9), (Ro - .08, -13.9)], o, Z, ST, 48, flip=True)
    g.lathe([(Ro - .15, -1.72), (3.2, -1.72)], o, Z, DK, 48)
    P = lambda r, a, z: V(r * cos(a), AX + r * sin(a), z)
    for i in range(24):                                     # grout and bentonite ports, segment welds
        a = 2 * pi * (i + .5) / 24
        d = V(cos(a), sin(a), 0)
        g.lathe([(.13, 0), (.13, .02), (.09, .035)], P(Ro + .03, a, -3.0), d, ST, 8, (False, True))
        if i % 2:
            g.lathe([(.1, 0), (.1, .02)], P(Ro, a, -7.4), d, DK, 8, (False, True))
    for i in range(8):
        a = 2 * pi * (i + .5) / 8
        R = (V(-sin(a), cos(a), 0), V(cos(a), sin(a), 0), V(0, 0, -1))
        g.box(P(Ro + .03, a, -4.3), (.9, .03, 1.1), WHT, b=.012, R=R)
        g.box(P(Ro + .012, a, -7.45), (.05, .03, 3.6), 'accent#b9bdbb', R=R)
    for a in (pi / 4, 3 * pi / 4):                           # lifting lugs
        for z in (-3.4, -6.6):
            t = V(-sin(a), cos(a), 0)
            c = V(cos(a), sin(a), 0)
            q = P(Ro, a, z)
            g.poly([q - t * .4, q + t * .4, q + t * .22 + c * .42, q - t * .22 + c * .42], .12, RE)
    # thrust rams, ring being built, erector
    for i in range(28):
        a = 2 * pi * (i + .5) / 28
        p = P(5.95, a, -5.0)
        g.cyl(p, P(5.95, a, -8.4), .19, BL, 8, caps=(False, False))
        g.cyl(P(5.95, a, -8.4), P(5.95, a, -10.1), .11, ST, 6, caps=(False, False))
        R = (V(-sin(a), cos(a), 0), V(cos(a), sin(a), 0), V(0, 0, -1))
        g.box(P(6.0, a, -10.2), (.95, .42, .2), YE, R=R)
    for z, z2 in ((-12.35, -10.35), (-14.4, -12.4)):        # two finished lining rings in the tail
        g.lathe([(6.0, z), (6.55, z), (6.55, z2), (6.0, z2)], o, Z, C, 48)
        g.lathe([(6.0, z), (6.0, z2)], o, Z, C, 48, flip=True)
    g.box((0, 1.4, -9.2), (1.6, 1.4, 9.6), 'accent#8d9396', b=.08)                       # erector beam
    for s in (-1, 1):
        g.beam((s * 1.1, 3.3, -4.3), (s * 1.1, 3.3, -14.8), .35, .5, YE, b=.04)
    # ---------------- backup
    decks = (2.0, 5.3)
    n, L = 4, 9.9
    for k in range(n):
        z1 = -14.9 - k * 10.15
        z0 = z1 - L
        zc = (z0 + z1) / 2
        for s in (-1, 1):
            for z in (z0 + .4, zc, z1 - .4):
                g.beam((s * 4.3, -.55, z), (s * 4.3, 5.3, z), .3, .32, YE, b=.03, up=(0, 0, 1))
                g.beam((s * 4.3, 5.3, z), (s * 3.05, 7.2, z), .24, .26, YE, b=.025, up=(0, 0, 1))
                g.beam((s * 4.3, 3.9, z), (s * 3.2, 5.2, z), .16, .16, YE, caps=False)
            for y in (-.45, 2.0, 5.3):
                g.box((s * 4.3, y - .12, zc), (.26, .34, L), YE, b=.025)
            g.beam((s * 4.3, -.4, z0 + .4), (s * 4.3, 1.8, zc), .14, .14, YE, caps=False)
            g.beam((s * 4.3, -.4, z1 - .4), (s * 4.3, 1.8, zc), .14, .14, YE, caps=False)
            for z in (z0 + 1.3, z1 - 1.3):                  # bogies running on the lining
                g.box((s * 4.45, -.85, z), (.4, .35, 1.6), BL, b=.04)
                for q in (-.5, .5):
                    g.cyl((s * 4.55 - .12, -1.12, z + q), (s * 4.55 + .12, -1.12, z + q), .26, RB, 10)
            # deck grating each side; the middle stays open for segment cars on the lower level
            g.box((s * 3.35, decks[0] + .03, zc), (1.75, .06, L), ST)
            g.rail([(s * 2.5, decks[0] + .06, z0), (s * 2.5, decks[0] + .06, z1)], 'steel_painted_yellow', step=1.65)
            # slurry, water and air lines
            g.tube([(s * 4.72, 1.0, z0 - .13), (s * 4.72, 1.0, z1 + .13)], .27, BL if s > 0 else 'accent#7a4a2a', 10)
            g.tube([(s * 4.85, 1.62, z0 - .13), (s * 4.85, 1.62, z1 + .13)], .13, 'accent#2f8a55', 6)
            for z in (z0 + .3, zc, z1 - .3):
                g.cyl((s * 4.72, 1.0, z - .06), (s * 4.72, 1.0, z + .06), .36, ST, 12)
            g.box((s * 4.42, 4.3, zc), (.32, .06, L), ST)
            for j in range(3):
                g.tube([(s * (4.34 + .1 * j), 4.37, z0), (s * (4.34 + .1 * j), 4.37, z1)], .045, RB, 4)
        g.box((0, decks[1] + .03, zc), (8.4, .06, L), ST)
        for z in (z0 + .4, zc, z1 - .4):
            g.box((0, decks[1] - .14, z), (8.4, .28, .28), YE, b=.025)
            g.beam((-3.05, 7.2, z), (3.05, 7.2, z), .22, .22, YE)
        for s in (-1, 1):
            g.rail([(s * 3.95, decks[1] + .06, z0), (s * 3.95, decks[1] + .06, z1)], 'steel_painted_yellow', step=1.65)
            for z in (zc - 2.6, zc + 2.6):
                g.box((s * 2.3, 5.07, z), (.16, .06, 1.5), 'light_cool')
                g.box((s * 2.6, 7.05, z), (.16, .06, 1.5), 'light_cool')
        g.stairs((3.35, 2.06, z0 + 1.2), (3.35, 5.33, z0 + 4.4), ST, w=.7, rail=None)
        # upper-deck plant
        yy = decks[1] + .06
        if k == 0:
            cabin(g, (-1.9, yy, zc + 2.8), (2.4, 1.75, 3.0), WHT, face=1)
            g.box((1.9, yy + .7, zc + 1.8), (2.0, 1.4, 5.0), 'accent#8fa0a8', b=.04)
            for j in range(5):
                g.box((.88, yy + .7, zc - .2 + j), (.03, 1.2, .9), WHT, b=.01)
            for j in range(3):
                g.cyl((-1.9, yy, zc - 1.2 - 1.4 * j), (-1.9, yy + 1.3, zc - 1.2 - 1.4 * j), .55, BL, 14, b=.06)
        elif k == 1:
            for j in range(4):
                g.cyl((-1.8, yy, zc - 3.4 + 2.2 * j), (-1.8, yy + 1.45, zc - 3.4 + 2.2 * j), .85, 'accent#c8893a', 16, b=.08)
            genset(g, (1.8, yy, zc), (1.9, 1.45, 7.6), BL, doors=6)
        elif k == 2:
            for s in (-1, 1):
                for j in range(4):
                    g.box((s * 1.9, yy + .72, zc - 3.3 + 2.2 * j), (1.8, 1.44, 1.95), WHT, b=.04)
                    g.box((s * .985, yy + .8, zc - 3.3 + 2.2 * j), (.03, 1.0, 1.5), DK)
        else:
            reel(g, (-1.8, yy + .95, zc + 1.6), .95, 1.7)
            reel(g, (1.8, yy + .95, zc + 1.6), .95, 1.7, col=BL)
            reel(g, (0, yy + .75, zc - 2.8), .75, 3.4, col=YE)
        # lower-deck plant on the side galleries
        for s in (-1, 1):
            for j in range(3):
                z = z0 + 2.2 + 2.9 * j
                if (j + k + (s > 0)) % 3:
                    g.box((s * 3.75, 2.62, z), (.75, 1.1, 1.9), (WHT, BL, 'accent#8fa0a8')[(j + k) % 3], b=.035)
                    g.box((s * 3.36, 2.7, z), (.02, .7, 1.4), DK)
                else:
                    g.cyl((s * 3.7, 2.45, z - .7), (s * 3.7, 2.45, z + .5), .36, BL, 12, b=.04)
                    g.box((s * 3.7, 2.2, z), (.7, .3, 1.8), DK)
                    g.cyl((s * 3.7, 2.45, z + .5), (s * 3.7, 2.45, z + .85), .5, RE, 12, b=.05)
        g.tube([(0, 7.75, z0 - .1), (0, 7.75, z1 + .1)], .62, 'accent#d9c23a', 14)        # ventilation duct
        for j in range(4):
            g.cyl((0, 7.75, z0 + 1.2 + 2.5 * j), (0, 7.75, z0 + 1.28 + 2.5 * j), .66, ST, 14)
        if k:                                               # drawbars
            for s in (-1, 1):
                g.beam((s * 4.3, 0.2, z1 + .5), (s * 4.3, 0.2, z1 - .2), .16, .16, RE)
    g.tube([(1.6, 3.7, -4.3), (1.6, 3.9, -12), (4.72, 1.0, -15.2)], .27, BL, 10)
    g.tube([(-1.6, 3.7, -4.3), (-1.6, 3.9, -12), (-4.72, 1.0, -15.2)], .27, 'accent#7a4a2a', 10)
    return g


def erector():
    """Segment erector ring, local origin on the axis."""
    g = Geo()
    prof = [(3.2, -.35), (3.75, -.35), (3.75, .35), (3.2, .35)]
    g.lathe(prof, (0, 0, 0), (0, 0, 1), YE, 36)
    g.lathe([(3.2, -.35), (3.2, .35)], (0, 0, 0), (0, 0, 1), YE, 36, flip=True)
    for s in (-1, 1):
        jack(g, (s * 1.5, 3.2, 0), (s * 1.5, 5.0, 0), .2)
        g.box((s * 3.3, -1.0, 0), (.9, 1.6, .8), RE, b=.06)
    g.box((0, 5.1, 0), (3.8, .35, .9), RE, b=.05)
    a0 = math.radians(66)
    k = 8
    pts = [math.radians(66 + 48 * i / k) for i in range(k + 1)]
    v = [(r * cos(a), r * sin(a), z) for z in (-.95, .95) for r in (5.35, 5.9) for a in pts]
    m = k + 1
    f = []
    for i in range(k):
        f += [(m + i, m + i + 1, 3 * m + i + 1, 3 * m + i), (i, i + 1, 2 * m + i + 1, 2 * m + i)[::-1], (i, i + 1, m + i + 1, m + i), (2 * m + i, 2 * m + i + 1, 3 * m + i + 1, 3 * m + i)[::-1]]
    f += [(0, m, 3 * m, 2 * m), (k, m + k, 3 * m + k, 2 * m + k)[::-1]]
    g.add(v, f, C)
    return g


def build_tbm():
    ch, body, er = cutterhead(), tbm_body(), erector()
    K.obj('tbm', body, ao=3.5, extras={'axis_y': AX, 'face_z': 0, 'length': 55.5})
    K.obj('anim_cutterhead', ch, 'tbm', (0, AX, 0), ao=1.2, extras={'spin_axis': 'z', 'rpm': 1.5})
    K.obj('anim_erector', er, 'tbm', (0, AX, -11.4), ao=2.5, extras={'spin_axis': 'z'})
    for i in range(4):
        K.empty(f'light_tbm_{i + 1}', 'tbm', (0, 4.8, -19.8 - 10.15 * i))
    K.empty('cam_tbm_cab', 'tbm', (-1.9, 6.5, -15.6))


# ------------------------------------------------------------------ cranes
def tower_mast():
    g = Geo()
    H, W = 48.0, 2.0
    g.box((0, .5, 0), (6.4, 1.0, 6.4), C, b=.08)
    lattice(g, (0, 1.0, 0), (0, H, 0), W, W, 16, YE, .18, .08)
    for i in range(17):
        y = 1.0 + (H - 1) * i / 16
        for sx in (-1, 1):
            for sz in (-1, 1):
                g.box((sx, y, sz), (.28, .3, .28), YE)
    for s in (-1, 1):
        for q in (-1, 1):
            g.beam((s, 6.5, q), (s * 2.8, 1.0, q * 2.8), .16, .16, YE, caps=False)
    for i in range(4):
        g.ladder((.0, 1.2 + 11.6 * i, .55 if i % 2 else -.55), (0, 12.8 + 11.6 * i, .55 if i % 2 else -.55), ST, step=.5)
        g.box((0, 12.8 + 11.6 * i, 0), (1.8, .05, 1.8), ST)
    return g


def tower_top():
    """Slewing part, local origin on the slewing ring. Jib towards +z."""
    g = Geo()
    g.cyl((0, 0, 0), (0, .5, 0), 1.35, DK, 20)
    g.box((0, .85, 0), (2.4, .7, 2.4), YE, b=.06)
    lattice(g, (0, 1.2, 0), (0, 4.2, 0), 1.9, 1.9, 2, YE, .18, .09)
    # A-frame
    ap = V(0, 11.0, -.4)
    for s in (-1, 1):
        g.beam((s * .85, 4.2, .9), ap, .2, .2, YE)
        g.beam((s * .85, 4.2, -.9), ap, .2, .2, YE)
        for y in (.3, .6):
            g.beam(V(s * .85, 4.2, .9).lerp(ap, y), V(s * .85, 4.2, -.9).lerp(ap, y), .1, .1, YE, caps=False)
    for y in (.3, .6):
        for q in (-.9, .9):
            g.beam(V(.85, 4.2, q).lerp(ap, y), V(-.85, 4.2, q).lerp(ap, y), .1, .1, YE, caps=False)
    g.box(ap, (.5, .5, .8), RE, b=.05)
    # jib and counter-jib
    lattice(g, (0, 3.4, 1.0), (0, 3.4, 56), 1.5, 1.35, 30, YE, .13, .06, tri=True)
    g.beam((0, 4.75, 20), ap, .06, .06, ST); g.beam((0, 4.75, 41), ap, .06, .06, ST)
    for s in (-1, 1):
        g.box((s * .85, 3.4, -8.4), (.2, .4, 15), YE, b=.03)
        g.beam((s * .7, 3.6, -14.5), ap, .06, .06, ST)
        g.rail([(s * .9, 3.6, -1.2), (s * .9, 3.6, -15.8)], YE, step=2.1)
    for z in np.arange(-15.6, -1, 2.0):
        g.box((0, 3.4, z), (1.6, .16, .16), YE)
    g.box((0, 3.62, -8.4), (1.5, .04, 14.6), ST)
    for i in range(5):                                      # counterweights
        g.box((0, 2.5, -15.5 + i * .66), (1.4, 3.3, .6), CD, b=.05)
    drum(g, (0, 4.25, -9.5), .4, 1.0)
    g.box((0, 4.2, -11.0), (1.3, 1.1, 1.2), BL, b=.04)
    cabin(g, (1.95, 1.4, .8), (1.4, 2.1, 1.9), WH, face=1)
    g.box((1.3, 1.3, .3), (.6, .2, 1.6), YE)
    g.box((0, 5.4, 30), (.05, 1.2, 9), SY) if False else g.box((-.8, 3.95, 8.5), (.04, .9, 5.5), SB, b=.01)
    g.cyl((0, 11.2, -.4), (0, 11.5, -.4), .12, 'light_red', 8)
    g.cyl((0, 4.75, 55.8), (0, 5.1, 55.8), .12, 'light_red', 8)
    return g


def tower_trolley(drop=22):
    g = Geo()
    g.box((0, -.15, 0), (1.5, .16, 1.7), RE, b=.03)
    for s in (-1, 1):
        for z in (-.6, .6):
            g.cyl((s * .8 - .05, .05, z), (s * .8 + .05, .05, z), .16, ST, 8)
        for z in (-.3, .3):
            g.beam((s * .22, -.2, z), (s * .22, -drop, z * .6), .04, .04, ST, caps=False)
    hook(g, (0, -drop, 0))
    return g


def hook(g, p, s=1.0):
    with g.at(*p, s=s):
        g.box((0, -.3, 0), (.62, .7, .4), YE, b=.05)
        g.cyl((-.36, -.1, 0), (.36, -.1, 0), .26, DK, 10)
        g.cyl((0, -.95, 0), (0, -.6, 0), .08, ST, 8)
        pts = [(.0, -.95, 0)] + [(.22 * cos(a) + .02, -1.2 + .22 * sin(a), 0) for a in [pi / 2 - pi * k / 5 for k in range(7)]]
        g.tube(pts, [.07, .08, .1, .1, .09, .08, .06, .03], ST, 6)


def crawler_base():
    g = Geo()
    for s in (-1, 1):
        crawler(g, s * 2.75, 8.4, 1.35, 1.1, 40, rollers=9)
    g.box((0, 1.0, 0), (4.6, .7, 2.6), BL, b=.07)
    for z in (-1.9, 1.9):
        g.box((0, .9, z), (4.6, .45, .7), BL, b=.05)
    g.cyl((0, 1.3, 0), (0, 1.62, 0), 1.15, DK, 20)
    return g


def crawler_upper():
    """Lattice-boom crane superstructure, local origin on the slewing ring, boom towards +z."""
    g = Geo()
    g.box((0, .35, -1.6), (2.9, .5, 7.2), BL, b=.07)
    for s in (-1, 1):
        g.box((s * 1.05, 1.45, -2.4), (.85, 1.8, 4.6), BL, b=.07)
        for k in range(6):
            g.box((s * 1.49, 1.5, -4.2 + k * .72), (.03, 1.1, .5), DK)
        for k in range(4):
            g.box((s * 1.75, 1.0 + k * .78, -5.0), (1.5, .72, 1.7), RE if k % 2 == 0 else DK, b=.05)
    g.box((0, .5, -5.0), (5.1, .24, 1.8), BL, b=.04)
    g.box((0, 1.2, -4.9), (1.8, 1.4, 1.5), DK, b=.05)
    drum(g, (0, 1.35, -.9), .42, 1.1); drum(g, (0, 1.35, -2.4), .42, 1.1)
    cabin(g, (1.75, .55, 1.4), (1.1, 1.9, 2.1), WH, face=1)
    g.rail([(-1.4, 2.35, -.2), (-1.4, 2.35, -4.6)], YE, step=1.5)
    foot = V(0, .75, 1.8)
    a = math.radians(72)
    dr = V(0, sin(a), cos(a))
    L = 46
    up = foot + dr * 3.4
    top = foot + dr * L
    X, Y, Z = Geo.frame(dr)
    for s in (-1, 1):                                       # boom foot fork in its clevis
        for q in (-.15, .15):
            g.box((s * .8 + q, .8, 1.78), (.07, .5, .5), BL, b=.02)
        g.cyl((s * .8 - .24, .8, 1.8), (s * .8 + .24, .8, 1.8), .09, ST, 8)
        for q in (-1, 1):
            g.beam(foot + X * s * .8, up + X * s * .85 + Y * q * .8, .16, .16, RE)
    lattice(g, up, foot + dr * (L - 4), 1.7, 1.6, 26, RE, .13, .06)
    lattice(g, foot + dr * (L - 4), top, 1.7, 1.6, 3, RE, .13, .07, w1=.8, h1=.7)
    g.box(top + dr * .3, (1.0, .9, .9), RE, b=.06, R=(X, Y, Z))
    for k in (-.2, .2):
        g.cyl(top + V(k - .05, .5, .5), top + V(k + .05, .5, .5), .42, ST, 14)
    # gantry, bridle and pendants
    mast = V(0, 7.6, -5.4)
    for s in (-1, 1):
        g.beam((s * .9, .5, 1.05), mast + V(s * .7, 0, 0), .2, .2, BL)
        g.beam((s * .9, .9, -4.6), mast + V(s * .7, 0, 0), .14, .14, BL)
        g.beam(mast + V(s * .6, 0, 0), top - dr * .3 + X * s * .4 + Y * -.3, .05, .05, ST)
    g.box(mast, (1.8, .4, .4), BL, b=.04)
    hp = top + V(0, .4, .95)
    for k in (-.2, .2):
        g.beam(hp + V(k, 0, 0), hp + V(k * .8, -26, 0), .04, .04, ST, caps=False)
    hook(g, hp + V(0, -26, 0), 1.3)
    g.cyl(top + V(0, .75, 0), top + V(0, 1.05, 0), .1, 'light_red', 8)
    return g


# ------------------------------------------------------------------ excavator
def excavator():
    b, u, bo, st, bu = Geo(), Geo(), Geo(), Geo(), Geo()
    for s in (-1, 1):
        crawler(b, s * 1.2, 4.4, .95, .6, 36, rollers=7)
    b.box((0, .62, 0), (1.9, .4, 1.5), DK, b=.05)
    b.cyl((0, .8, 0), (0, 1.02, 0), .62, DK, 18)
    # upper, origin on the slewing ring
    u.box((0, .2, -.7), (2.7, .3, 4.0), YE, b=.05)
    u.box((.0, .85, -1.55), (2.6, 1.0, 1.9), YE, b=.12)
    cw = [(-1.3, -2.45), (-1.3, -2.8), (-.9, -3.05), (.9, -3.05), (1.3, -2.8), (1.3, -2.45)]
    u.loft([[(x * k, y, z) for x, z in cw[::-1]] for y, k in ((.15, .96), (.3, 1), (1.2, 1), (1.35, .97))], DK, (True, True))
    for s in (-1, 1):
        for k in range(5):
            u.box((s * 1.305, .95, -2.2 + k * .26), (.02, .55, .14), DK)
    u.box((.75, .75, .55), (1.0, .8, 1.3), YE, b=.06)
    u.cyl((.75, 1.35, -1.3), (.75, 1.85, -1.3), .07, DK, 8)
    u.box((0, 1.38, -1.5), (1.7, .06, 1.4), YE, b=.02)
    cabin(u, (-.82, .35, .55), (1.0, 1.75, 1.75), YE, face=1)
    u.rail([(1.25, 1.36, -.7), (1.25, 1.36, -2.3)], ST, h=.45, rails=(1,), step=.8)
    for x in (-.28, .28):
        u.box((x + .1, .75, .75), (.09, .9, .9), YE, b=.02)
    for s in (-1, 1):                                       # boom cylinder foot brackets
        u.box((.12 + s * .36, .5, 1.5), (.13, .42, .75), YE, b=.03)
    u.cyl((-.32, .6, 1.7), (.56, .6, 1.7), .07, DK, 8)
    # boom: origin at its foot pin, bent box girder
    path = [(0, .0, 0), (0, 1.9, 1.5), (0, 2.75, 3.1), (0, 2.55, 5.5)]
    ht = [.42, .75, .78, .42]
    sec = []
    for i, (p, h) in enumerate(zip(path, ht)):
        d = (V(path[min(i + 1, 3)]) - V(path[max(i - 1, 0)])).normalized()
        X, Y, Z = Geo.frame(d)
        sec.append([V(p) + X * a * .2 + Y * c * h / 2 for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    bo.loft(sec, YE, (True, True))
    bo.cyl((-.3, 0, 0), (.3, 0, 0), .16, DK, 10); bo.cyl((-.27, 2.55, 5.5), (.27, 2.55, 5.5), .15, DK, 10)
    for s in (-1, 1):
        jack(bo, (s * .36, -.25, .75), (s * .36, 2.35, 2.3), .1, .6, YE)
    jack(bo, (0, 3.2, 2.9), (0, 3.35, 5.75), .1, .6, YE)
    bo.tube([(.12, .7, .2), (.12, 2.4, 1.5), (.12, 3.25, 3.1), (.12, 2.95, 5.2)], .025, RB, 5)
    # stick: origin at the boom tip pin, hangs down and forward
    st.loft([[(x, y, z) for x, z in ((-.16, a), (.16, a), (.16, c), (-.16, c))] for y, a, c in ((-2.7, .33, .62), (-.6, -.12, .5), (.1, -.25, .45), (.85, .05, .3))][::-1], YE, (True, True))
    st.box((0, .3, .42), (.16, .3, .26), YE, b=.03)
    jack(st, (0, .3, .55), (0, -2.0, .96), .08, .55, YE)
    st.beam((0, -2.0, .98), (0, -2.75, .85), .12, .08, DK)
    # bucket: origin at the stick tip pin
    side = [(.18, .12), (.55, -.05), (.55, -.62), (.2, -1.05), (-.35, -1.1), (-.62, -.85), (-.42, -.35), (-.15, .0)]
    m = len(side)
    for x, q in ((-.6, -1), (.6, 1)):
        bu.poly([(x, y, z) for z, y in side], .04, DK, n=(1, 0, 0))
    v = [(x, y, z) for x in (-.6, .6) for z, y in side]
    f = [(i, i + 1, i + 1 + m, i + m) for i in range(0, 5)]
    bu.add(v, f, DK); bu.add(v, [t[::-1] for t in f], DK)
    for i in range(5):
        bu.poly([(-.55 + i * .275 - .05, -.86, -.60), (-.55 + i * .275 + .05, -.86, -.60), (-.55 + i * .275 + .03, -.72, -.86), (-.55 + i * .275 - .03, -.72, -.86)], .05, ST)
    bu.cyl((-.3, 0, 0), (.3, 0, 0), .1, ST, 8)
    K.obj('excavator', b, ao=1.5, floor=0)
    K.obj('anim_exc_upper', u, 'excavator', (0, 1.02, 0), ao=1.5)
    K.obj('anim_exc_boom', bo, 'anim_exc_upper', (.12, .85, .95), ao=1.2, extras={'pivot_axis': 'x'})
    K.obj('anim_exc_stick', st, 'anim_exc_boom', (0, 2.55, 5.5), ao=1.2, extras={'pivot_axis': 'x'})
    K.obj('anim_exc_bucket', bu, 'anim_exc_stick', (0, -2.62, .47), ao=.8, extras={'pivot_axis': 'x'})


# ------------------------------------------------------------------ transit mixer
def mixer():
    b, d = Geo(), Geo()
    L = 8.4
    zc = truck_chassis(b, L, [(2.75, 0), (-1.15, 1), (-2.55, 1)], 'accent#d9642a')
    b.box((0, 1.2, -1.2), (1.1, .25, 5.6), DK, b=.03)
    b.box((0, .8, -L / 2 + .16), (2.2, .16, .08), DK); b.box((0, .95, -L / 2 + .3), (.9, .3, .3), DK)
    b.box((0, 1.75, zc - .55), (1.5, 1.3, .55), DK, b=.05)
    b.cyl((0, 1.9, zc - .9), (0, 2.0, zc - 1.1), .3, ST, 12)
    for s in (-1, 1):                                       # rear pedestal and rollers
        b.beam((s * .85, 1.2, -3.0), (s * .62, 2.55, -2.75), .16, .2, YE)
        b.cyl((s * .72, 2.45, -2.95), (s * .72, 2.5, -2.55), .18, ST, 10)
        b.box((s * 1.05, 1.32, -1.9), (.25, .06, 2.7), DK, b=.02)
    b.cyl((-.95, 1.45, zc - .45), (-.95, 2.45, zc - .45), .26, WH, 12, b=.04)
    hop = [(-.5, 3.62, -3.55), (.5, 3.62, -3.55), (.5, 3.62, -4.25), (-.5, 3.62, -4.25)]
    lo = [(-.2, 3.0, -3.45), (.2, 3.0, -3.45), (.2, 3.0, -3.75), (-.2, 3.0, -3.75)]
    b.loft([lo, hop], YE); b.loft([[(x * .95, y + .01, z) for x, y, z in lo][::-1], [(x * .95, y, z) for x, y, z in hop][::-1]], YE)
    b.add([(-.35, 2.35, -3.75), (.35, 2.35, -3.75), (.22, 1.35, -4.75), (-.22, 1.35, -4.75), (-.4, 2.5, -3.7), (.4, 2.5, -3.7), (.3, 1.55, -4.85), (-.3, 1.55, -4.85)],
          [(0, 1, 2, 3), (3, 2, 1, 0), (0, 3, 7, 4), (4, 7, 3, 0), (1, 5, 6, 2), (2, 6, 5, 1)], YE)
    b.ladder((1.0, 1.1, -3.7), (.75, 3.5, -3.75), ST, up=(0, 0, -1))
    b.box((0, 3.5, -3.45), (1.6, .05, .5), ST)
    p, q = V(0, 2.02, zc - .95), V(0, 3.0, -3.65)
    # drum: origin on its axis at the front bearing; local z axis tilted
    Lr = (q - p).length
    prof = [(0, 0), (.42, .02), (.5, .1), (1.12, 1.0), (1.17, 1.15), (1.17, 2.35), (1.12, 2.5), (.62, Lr - .3), (.62, Lr - .15), (.48, Lr)]
    mats = [ST, ST, WH, 'accent#d9642a', WH, 'accent#d9642a', WH, ST, ST]
    d.lathe(prof, (0, 0, 0), (0, 0, 1), WH, 26, mats=mats)
    d.lathe([(.5, Lr), (0, Lr - .6)], (0, 0, 0), (0, 0, 1), DK, 16)
    for k in range(2):                                      # spiral seam reads the rotation
        pts = []
        for i in range(15):
            t = i / 14
            h = .35 + t * (Lr - .8)
            r = float(np.interp(h, [a[1] for a in prof], [a[0] for a in prof])) + .01
            a = 2 * pi * (t * 1.1 + k / 2)
            pts.append((r * cos(a), r * sin(a), h))
        d.tube(pts, .035, 'accent#d9642a', 4)
    K.obj('mixer_truck', b, ao=1.5, floor=0)
    ob = K.obj('anim_drum', d, 'mixer_truck', tuple(p), ao=1.2, extras={'spin_axis': 'z'})
    dv = (q - p).normalized()                               # glTF +z -> dv : rotation about X
    ob.rotation_euler = (math.atan2(-dv.y, dv.z), 0, 0)


# ------------------------------------------------------------------ slab track laying machine
def track_layer():
    """Works on one track: x=0 is that track's centre (place it at x=+-2.25). Lays slabs at its +z end."""
    g = Geo()
    y = .95
    g.box((0, y, -6), (2.5, .32, 21), YE, b=.05)
    for s in (-1, 1):
        g.box((s * 1.2, y - .02, -6), (.14, .5, 21), YE, b=.03)
        g.rail([(s * 1.3, y + .16, -16.3), (s * 1.3, y + .16, -9.6)], YE, step=1.7)
    for z in (-14.6, -12.8, -.6, 1.2):                       # rail bogies
        for s in (-1, 1):
            g.lathe([(.36, 0), (.42, .02), (.42, .05), (.38, .06), (.38, .17), (.2, .17), (.17, .1), (0, .1)], (s * .72, .4, z), (s, 0, 0), ST, 16)
        g.cyl((-.7, .4, z), (.7, .4, z), .09, DK, 8, caps=(False, False))
    for z in (-13.7, .3):
        for s in (-1, 1):
            g.box((s * 1.0, .5, z), (.16, .32, 2.9), DK, b=.03)
        g.box((0, .68, z), (2.0, .2, .5), DK, b=.03)
    genset(g, (0, y + .16, -13.4), (2.3, 1.75, 4.4), BL)
    cabin(g, (.55, y + .16, -9.9), (1.35, 2.0, 1.7), WH, face=1)
    reel(g, (-.75, y + .85, -9.9), .6, .6)
    for i in range(6):                                       # slabs on the well deck
        yy = y + .16 + .15 + i * .3
        g.box((0, yy, -5.2), (2.2, .19, 4.9), C, b=.02)
        if i < 5:
            for z in (-6.8, -3.6):
                g.box((0, yy + .15, z), (2.1, .1, .12), 'wood', skip='-y+y')
    # overhead gantry runway cantilevering ahead of the machine
    yr = 4.55
    for s in (-1, 1):
        g.box((s * 1.45, yr, 2.0), (.28, .5, 21.0), YE, b=.04)
        for z in (-8.2, -1.6, 2.6):
            g.box((s * 1.45, (y + yr) / 2, z), (.26, yr - y, .3), YE, b=.03)
            g.beam((s * 1.45, 3.4, z), (s * 1.45, yr - .2, z + 1.0), .14, .14, YE, caps=False)
        g.beam((s * 1.45, yr + .25, 2.6), (s * 1.45, 6.1, 2.6), .2, .2, YE)
        g.beam((s * 1.45, 6.1, 2.6), (s * 1.45, yr + .25, 12.0), .08, .12, YE)
        g.beam((s * 1.45, 6.1, 2.6), (s * 1.45, yr + .25, -8.2), .08, .12, YE)
        g.beam((s * 1.45, yr - .2, 12.3), (s * 1.6, .1, 12.3), .2, .2, YE)
        jack(g, (s * 1.6, .75, 12.3), (s * 1.6, -.6, 12.3), .13)
        g.box((s * 1.6, -.65, 12.3), (.4, .14, .5), RB, b=.02)
        flood(g, (s * 1.45, yr - .4, 11.6), (0, -1, -.3))
    for z in (-8.4, 2.6, 12.4):
        g.box((0, yr, z), (2.9, .36, .3), YE, b=.03)
    g.beam((-1.45, 6.1, 2.6), (1.45, 6.1, 2.6), .18, .18, YE)
    # cement-asphalt mortar tank and hose
    g.cyl((0, y + .3, 3.2), (0, y + 1.7, 3.2), .8, 'accent#c8893a', 18, b=.08)
    g.tube([(.5, y + .5, 3.8), (1.1, .9, 4.6), (1.15, -.1, 5.6), (.9, -.38, 6.8)], .06, RB, 6)
    g.box((0, 1.25, -16.6), (2.4, .5, .14), RE, b=.03)
    for s in (-1, 1):
        g.cyl((s * .9, .95, -16.65), (s * .9, .95, -17.0), .17, DK, 10)
        g.box((s * 1.0, 1.7, -16.6), (.22, .16, .06), 'light_red')
    K.obj('track_layer', g, ao=2.0, extras={'track_centre_x': 0})
    h = Geo()                                                # hoist with a slab, origin at runway level
    for z in (-1.4, 1.4):
        h.box((0, .42, z), (3.2, .34, .4), RE, b=.04)
        for s in (-1, 1):
            h.cyl((s * 1.45 - .06, .35, z), (s * 1.45 + .06, .35, z), .2, ST, 10)
            h.beam((s * .7, .3, z), (s * .7, -2.75, z), .03, .03, ST, caps=False)
    h.box((0, .7, 0), (1.4, .5, 1.5), BL, b=.04)
    drum(h, (0, .75, 1.1), .2, .9, turns=6, n=10)
    h.box((0, -2.8, 0), (.24, .2, 3.6), YE, b=.03)
    for z in (-1.4, 1.4):
        h.box((0, -2.8, z), (2.0, .16, .16), YE, b=.02)
        for s in (-1, 1):
            h.box((s * .95, -3.0, z), (.08, .34, .14), YE)
    h.box((0, -3.27, 0), (2.2, .19, 4.9), C, b=.02)
    K.obj('anim_slab_hoist', h, 'track_layer', (0, yr + .25, 8.8), ao=1.5, extras={'z_range': [-5.2, 9.0]})


# ------------------------------------------------------------------ site office
def office():
    g = Geo()
    W, D, H = 6.1, 2.5, 2.7
    g.box((0, .06, 0), (15, .12, 9.5), C)

    def unit(x, y, z, col, door):
        g.box((x, y + H / 2, z), (W, H, D), col, b=.05)
        for i in range(13):                                  # corrugation
            xx = x - W / 2 + .35 + i * .45
            g.box((xx, y + H / 2, z - D / 2 - .015), (.16, H - .5, .03), col, skip='+z')
        for y2 in (.09, H - .09):
            g.box((x, y + y2, z), (W + .05, .18, D + .05), BL, b=.02)
        fz = z + D / 2
        for wx in ((-1.9, 1.7) if door else (-1.9, 0, 1.9)):
            g.box((x + wx, y + 1.6, fz + .015), (1.2, 1.0, .05), WH)
            g.box((x + wx, y + 1.6, fz + .045), (1.08, .88, .02), GD)
            g.box((x + wx, y + 1.6, fz + .06), (.05, .88, .02), WH)
        if door:
            g.box((x - .1, y + 1.12, fz + .03), (.9, 2.05, .05), BL, b=.01)
            g.box((x + .2, y + 1.1, fz + .07), (.05, .14, .05), ST)
    for i, x in enumerate((-3.1, 3.1)):
        unit(x, .22, -1.2, 'accent#d8d6cc', True)
        unit(x, .22 + H, -1.2, 'accent#d8d6cc', i == 0 or True)
        for s in (-1, 1):
            g.box((x + s * 2.2, .16, -1.2), (.3, .12, 2.6), CD)
        g.box((x + 1.9, .22 + H + .5, -2.65), (.85, .6, .32), WH, b=.03)
        g.lathe([(.22, 0), (.22, .01)], (x + 1.9, .22 + H + .5, -2.82), (0, 0, -1), DK, 12, (False, True))
    y1 = .22 + H
    g.box((0, y1 - .02, .75), (12.4, .08, 1.35), ST)
    g.rail([(-6.2, y1 + .02, 1.4), (6.2, y1 + .02, 1.4)], YE, step=1.55, toe=True)
    g.rail([(-6.2, y1 + .02, .1), (-6.2, y1 + .02, 1.4)], YE, step=1.3)
    for x in (-6.1, -2, 2, 6.1):
        g.beam((x, .12, 1.35), (x, y1 + 2.7, 1.35), .09, .09, ST)
    g.stairs((10.0, .12, .75), (6.2, y1, .75), ST, w=1.0, side=(0, 0, 1))
    # mono-pitch shade roof, tank, signboard, flagpole
    g.box((0, 0, 0), (13.4, .06, 4.6), 'roof_metal', R=(V(1, 0, 0), V(0, .9962, .0872), V(0, -.0872, .9962))) if False else None
    with g.at(0, 5.95, -.35, rx=5):
        g.box((0, 0, 0), (13.4, .05, 4.6), 'roof_metal')
        for i in range(22):
            g.box((-6.5 + i * .62, .04, 0), (.09, .05, 4.6), 'roof_metal', skip='-y')
    for x in (-6, 0, 6):
        g.beam((x, 5.6, -2.3), (x, 6.1, -2.3), .08, .08, ST)
    g.box((0, 6.75, 1.95), (7.0, 1.0, .1), SB, b=.02)
    g.box((0, 6.85, 2.01), (6.2, .14, .02), WH); g.box((0, 6.55, 2.01), (4.4, .09, .02), WH)
    for x in (-3, 3):
        g.beam((x, 5.7, 1.95), (x, 7.2, 1.9), .08, .08, ST)
    g.cyl((-6.9, .12, 3.6), (-6.9, 9.2, 3.6), .05, ST, 8)
    pts = [(-6.85 + 1.8 * i / 5, .05 * sin(i * 1.4)) for i in range(6)]
    for k, m in enumerate(('accent#138808', WH, 'accent#ff9933')):
        v = [(x, 8.0 + .38 * (k + j), 3.6 + z) for j in (0, 1) for x, z in pts]
        f = [(i, i + 1, i + 7, i + 6) for i in range(5)]
        g.add(v, f + [t[::-1] for t in f], m)
    g.lathe([(.55, 0), (.6, .1), (.6, .95), (.5, 1.12), (.22, 1.2), (.22, 1.28)], (6.9, .12, -2.6), (0, 1, 0), RB, 16, (False, True))
    # site clutter: bench, barriers, extinguishers, safety board
    for i in range(4):
        x = -4.6 + i * 1.75
        g.extr([(-.3, 0), (.3, 0), (.12, .32), (.09, .8), (-.09, .8), (-.12, .32)], (x - .8, .12, 4.0), (x + .8, .12, 4.0), WH if i % 2 else RE)
    g.box((5.2, 1.3, 3.9), (2.2, 1.5, .06), SY, b=.02)
    g.box((5.2, 1.65, 3.94), (1.9, .3, .02), DK); g.box((5.2, 1.1, 3.94), (1.9, .5, .02), WH)
    for x in (4.3, 6.1):
        g.beam((x, .1, 3.86), (x, 1.9, 3.86), .07, .07, ST)
    for x in (-3.8, 2.4):
        g.cyl((x, .55, .17), (x, 1.0, .17), .09, RE, 8, b=.02)
    for x in (-3.2, 3.0):
        g.box((x, .22 + H - .35, .14), (.5, .1, .1), 'light_warm')
        g.box((x, y1 + H - .35, .14), (.5, .1, .1), 'light_warm')
    K.obj('site_office', g, ao=2.0, floor=0)


SPREAD = spreader()


def build_cranes():
    K.obj('crane_tower', tower_mast(), ao=2.5, floor=0)
    K.obj('anim_slew_tower', tower_top(), 'crane_tower', (0, 48, 0), ao=2.0, extras={'spin_axis': 'y'})
    K.obj('anim_trolley_tower', tower_trolley(), 'anim_slew_tower', (0, 3.3, 34), ao=0, extras={'z_range': [5, 54]})


def build_crawler():
    K.obj('crane_crawler', crawler_base(), ao=2.0, floor=0)
    K.obj('anim_slew_crawler', crawler_upper(), 'crane_crawler', (0, 1.62, 0), ao=2.0, extras={'spin_axis': 'y'})


BUILD = {
    'launcher': build_launcher,
    'girder_carrier': lambda: K.obj('girder_carrier', carrier(), ao=2.5, floor=DECK, extras={'girder_dy': 6.22}),
    'straddle_carrier': lambda: K.obj('straddle_carrier', straddle(), ao=3.0, floor=0, extras={'girder_dy': 5.87}),
    'tbm': build_tbm, 'crane_tower': build_cranes, 'crane_crawler': build_crawler, 'excavator': excavator,
    'mixer_truck': mixer, 'track_layer': track_layer, 'site_office': office,
}
for f in BUILD.values():
    f()
K.export()
