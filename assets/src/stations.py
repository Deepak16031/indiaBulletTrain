"""LINE 508: the twelve stations. Usage:
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P assets/src/stations.py -- surat [bharuch ...|all]
"""
import sys, os, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from station_kit import *
import station_kit as K


class Design:
    """Defaults for an elevated station. Each station overrides roof, facade and massing."""
    accent = (.06, .24, .6); ceiling = None; sharp = 35; rake = None; twofold = True

    def sides(self, st):
        side = MB(); self.facade(side); st.place('facade_side', side, [(0, 0, 0, 0), (0, 0, 0, 180)], group='facade', angle=self.sharp)

    def site(self, st):
        f, lamps = forecourt(self.court); st.place('forecourt', f, [(0, 0, 0, 0), (0, 0, 0, 180)], group='site', angle=80); return lamps

    court = {}
    names = [((23.5, 0, 0), 20, 2.6)]
    hero = ((92, -2, -88), (18, -3, 6), 48)
    platcam = ((11.9, PLAT + 1.65, -47), (10.6, PLAT + 1.75, 40), 64)


class Surat(Design):
    """Diamond industry: a long faceted blue diagrid that folds out to a prow over the entrance."""
    accent = (.028, .125, .36); ZP = 26.; YT = 6.5; XT = 24.5
    court = dict(plaza=44, trees=13, seed=3, entrance=26.)
    names = [((30.6, -5.2, 26.), 24, 2.6)]
    hero = ((82, -7.5, -46), (22, -4.2, 34), 52)
    ceiling = staticmethod(diamond_ceiling)

    @staticmethod
    def prof(x):
        x = abs(x)
        return 6.9 + (25.2 - x) * .17 if x > 16.5 else 8.75 + (16.5 - x) / 16.5 * 1.4

    def roof(self, mb, h):
        p = self.prof; T = .22
        for s in (-1, 1):
            P = [(25.2, p(25.2)), (16.5001, p(16.51)), (16.5, p(16.5))]; P = [(s * a, b) for a, b in P]
            roof_skin(mb, P if s < 0 else P[::-1], h, zdiv=4)
            Z = [-h, -15.6, -5.2, 5.2, 15.6, h]
            Q = lambda x, z, d=0.: (s * x, p(x) + d, z)
            def both(poly):
                mb.face_to([Q(x, z) for x, z in poly], 'roof_metal', (0, 1, 0)); mb.face_to([Q(x, z, -T) for x, z in poly], 'roof_white', (0, -1, 0))
            for i, (c, d) in enumerate(zip(Z, Z[1:])):
                if i % 2 == 0:
                    both([(16.5, c), (16.5, d), (0, d), (0, c)])
                    for z in frange(c + .6, d - .6, 2.6): mb.ridge(Q(16.4, z, 0), Q(0, z, 0), .1, .1, 'roof_metal', (0, 1, 0))
                    continue
                m = (c + d) / 2; both([(16.5, c), (16.5, d), (14.4, d), (14.4, c)]); both([(2.6, c), (2.6, d), (0, d), (0, c)])
                a, b, e = (14.4, c + .5), (14.4, d - .5), (3.4, m)
                both([(14.4, c), a, e, (2.6, m), (2.6, c)]); both([(14.4, d), b, e, (2.6, m), (2.6, d)])
                top = Q(10.4, m, 1.05)
                for u, v in ((a, b), (b, e), (e, a)):
                    f = [Q(*u, .12), Q(*v, .12), top]; n = V((s * ((u[0] + v[0]) / 2 - 10.4), 1.5, (u[1] + v[1]) / 2 - m)); mb.face_to(f, 'glass', n)
                    mb.beam(Q(*u, .06), Q(*v, .06), .28, .34, 'roof_white'); mb.ridge(Q(*u, .14), top, .14, .08, 'roof_white', (s * (u[0] - 10.4) * .1, 1, 0))
            mb.box(*sorted((s * 25.1, s * 25.75)), 5.95, 7.12, -h, h, 'roof_white', 'ns')
            for x in (6, 12, 21): mb.box(s * x - .09, s * x + .09, p(x) - .5, p(x) - T, -h, h, 'steel', 'tns')
        for z in FRAMES: truss(mb, z, (-23.8, 23.8), lambda x: p(x) - 1.75 + .02 * abs(x), lambda x: p(x) - .4, web=5.4)
        roof_columns(mb, lambda x: p(x) - 1.3); platform_lights(mb, h, 5.35, hang=lambda x: p(x) - 1.4)

    def rake(self): return [(s * x, self.prof(x)) for s, X in ((-1, (25.2, 16.6, 16.5, 0)), (1, (16.5, 16.6, 25.2))) for x in X]

    # ---- facade surface: ruled between the straight eave and a lower edge that drops and juts out at the prow
    def low(self, z):
        d = abs(z - self.ZP); return 22.3 + 9. * max(0, 1 - d / 78) ** 1.15, -10.4 + 12.6 * min(1, d / 172)

    def surf(self, z, y, off=0.):
        xl, yl = self.low(z); t = (self.YT - y) / (self.YT - yl)
        n = V((self.YT - yl, xl - self.XT, 0)).normalized()
        return V((self.XT + (xl - self.XT) * t, y, z)) + n * off

    def facade(self, mb):
        W, H = 4.15, 3.38; Z0 = 201.; S = self.surf; inside = lambda q: q[1] - self.low(q[0])[1]
        nk = int(2 * Z0 / W); segs = set()
        for r in range(5):
            y1, y0 = self.YT - r * H, self.YT - (r + 1) * H
            for k in range(nk):
                zc = -Z0 + (k + .5 + (r % 2) * .5) * W
                for up in (1, 0):
                    tri = [(zc - W / 2, y0), (zc + W / 2, y0), (zc, y1)] if up else [(zc, y1), (zc + W, y1), (zc + W / 2, y0)]
                    if max(abs(q[0]) for q in tri) > Z0 + .1: continue
                    c = clip(tri, inside)
                    if len(c) < 3: continue
                    full = len(c) == 3 and all(q in tri for q in c)
                    for a, b in zip(tri, tri[1:] + tri[:1]):
                        s = clip_seg(a, b, inside)
                        if s: segs.add(tuple(sorted((tuple(round(e, 3) for e in s[0]), tuple(round(e, 3) for e in s[1])))))
                    if up:      # proud blue facets
                        m = 'accent' if (k * 3 + r * 5) % 7 else 'glass_dark'
                        if full:
                            ap = S(sum(q[0] for q in tri) / 3 + .35, sum(q[1] for q in tri) / 3 + .25, .75)
                            for a, b in zip(tri, tri[1:] + tri[:1]): mb.face_to([S(*a), S(*b), ap], m, (1, 0, 0))
                        else: mb.face_to([S(*q) for q in c], m, (1, 0, 0))
                    elif r == 0: mb.face_to([S(*q, .06) for q in c], 'roof_white', (1, 0, 0))
                    else:       # recessed glass behind a diamond-setting star
                        mb.face_to([S(*q, -.7) for q in c], 'glass' if (k + 2 * r) % 5 else 'glass_dark', (1, 0, 0))
                        if full and (k + r) % 2 == 0:
                            ap = S(sum(q[0] for q in tri) / 3, sum(q[1] for q in tri) / 3, .55)
                            for q in tri: mb.ridge(S(*q, .05), ap, .2, .16, 'roof_white', (1, .15, 0))
        for a, b in segs: mb.ridge(S(*a, -.02), S(*b, -.02), .3, .3, 'roof_white', S(*a, 1) - S(*a))
        # lower edge: a crisp white fold, faceted soffit back to the wall, linear light in the crease
        Z = sorted({*frange(-Z0, Z0, 10.375), self.ZP}); P = [V((*self.low(z), z)) for z in Z]
        for p, q in zip(P, P[1:]):
            mb.beam(p, q, .42, .5, 'roof_white', up=(1, 0, 0), caps=True)
            wall = lambda r: V((21.3, min(r.y - .1, 2.9) - .06 * (r.x - 21.3), r.z)); a, b = wall(p), wall(q); m = (p + q + a + b) / 4 + V((0, .35, 0))
            for u, v in ((p, q), (q, b), (b, a), (a, p)): mb.face_to([u, v, m], 'roof_white', (0, -1, 0))
            if p.x > 23 and q.x > 23: mb.beam(p.lerp(a, .25) + V((0, -.06, 0)), q.lerp(b, .25) + V((0, -.06, 0)), .16, .08, 'light_warm')
        for s in (-1, 1): mb.face_to([V((21.3, 2, s * Z0)), V((*self.low(Z0 * s), s * Z0)), V((self.XT, self.YT, s * Z0)), V((21.3, self.YT, s * Z0))], 'roof_white', (0, 0, s))
        # raking prow columns
        for i in range(-3, 4):
            z = self.ZP + i * 10.4; x, y = self.low(z); mb.beam((x - 4.2, GF, z), (x - 1.6, y + .1, z), .62, .9, 'roof_white', up=(0, 0, 1), sides=6)
        # white panel wall below the diagrid
        for i in range(40):
            a, b = -LEN / 2 + i * FR, -LEN / 2 + (i + 1) * FR; yl = min(self.low(a)[1], self.low(b)[1]); yh = max(self.low(a)[1], self.low(b)[1])
            if yh < -9.6: continue
            mb.box(21.15, 21.42, -11.2, -8.4, a + .04, b - .04, 'roof_white', 'w')
            t = min(yh, 2.95)
            if t < -7.6: continue
            win = i % 5 in (1, 2, 3) and yl > -5
            if win:
                mb.box(21.15, 21.42, -4.4, t, a + .04, b - .04, 'roof_white', 'w'); mb.face([(21.25, -8.4, b), (21.25, -8.4, a), (21.25, -4.4, a), (21.25, -4.4, b)], 'glass_dark')
                for m in frange(a + .1, b - .1, 1.75): mb.box(21.2, 21.4, -8.4, -4.4, m - .05, m + .05, 'steel', 'tbw')
            else:
                for y0, y1 in ((-8.36, -4.6), (-4.56, -.8), (-.76, 2.95)):
                    if y0 < t: mb.box(21.15, 21.42, y0, min(y1, t), a + .04, b - .04, 'roof_white', 'w')
        # entrance: warm portal and two blade canopies either side of the prow
        zp = self.ZP
        mb.box(18.9, 19.3, GF, -10.6, zp - 10.5, zp + 10.5, 'glass_dark', 'w')
        for z in frange(zp - 10.5, zp + 10.5, 2.1): mb.box(19.2, 19.5, GF, -10.6, z - .07, z + .07, 'steel', 'w')
        mb.box(19.25, 19.6, -12.7, -12.45, zp - 10.5, zp + 10.5, 'light_warm', 'w')
        for s in (-1, 1): mb.extrude([(21.4, -10.9, zp + s * 34), (21.4, -10.9, zp + s * 62), (33.5, -11.3, zp + s * 50)], (0, .22, 0), 'roof_white')
        ground_front(mb, entrance=zp, ent_w=20)

    def lod1(self, mb):
        lod1_common(mb, [(-25.6, 7), (-16.5, 8.6), (0, 10.2), (16.5, 8.6), (25.6, 7)])
        for s in (-1, 1):
            T = lambda p: V((s * p[0], p[1], s * p[2])); Z = frange(-200, 200, 20); Z = sorted({*Z, self.ZP}); m = [4, 5, 7]
            for a, b in zip(Z, Z[1:]):
                c = (a + b) / 2; ya, yb, yc = self.low(a)[1], self.low(b)[1], self.low(c)[1]
                A0, B0, A1, B1, C1, C0 = S = [T(self.surf(*q)) for q in ((a, ya), (b, yb), (a, 6.5), (b, 6.5), (c, 6.5), (c, yc))]
                mid = T(self.surf(c, (6.5 + yc) / 2, .7))
                for u, v, mt in ((A0, A1, 'accent'), (A1, C1, 'accent'), (C1, B1, 'glass_dark'), (B1, B0, 'accent'), (B0, C0, 'glass_dark'), (C0, A0, 'accent')): mb.face_to([u, v, mid], mt, (s, 0, 0))
                mb.face_to([A0, B0, T(V((21.4, min(2.9, yb - .1), b))), T(V((21.4, min(2.9, ya - .1), a)))], 'roof_white', (0, -1, 0))
                mb.beam(A0, B0, .5, .6, 'roof_white', sides=3); mb.beam(A0, C1, .35, .35, 'roof_white', sides=3); mb.beam(C1, B0, .35, .35, 'roof_white', sides=3)


# ================================================================ shared facade language of the "blade roof" stations
def fin(mb, z, pts, d, w, mat, cap=True):
    """Vertical blade at z following pts [(x,y) bottom->top], depth d inward, width w. Front + two sides."""
    a = w / 2; n = len(pts); F = [mb.add([(x, y, z - a), (x, y, z + a), (x - d, y, z - a), (x - d, y, z + a)]) for x, y in pts]
    for p, q in zip(F, F[1:]):
        mb.idx((p + 1, p, q, q + 1), mat); mb.idx((p, p + 2, q + 2, q), mat); mb.idx((p + 3, p + 1, q + 1, q + 3), mat)
    if cap: p = F[0]; mb.idx((p, p + 1, p + 3, p + 2), mat)


def curtain(mb, y0, y1, z0, z1, x=21.3, mat='glass_dark', dz=2.6, dy=2.6, mull='steel', w=.09):
    """Glazed plane facing +X with a mullion grid."""
    mb.face([(x, y0, z1), (x, y0, z0), (x, y1, z0), (x, y1, z1)], mat)
    for z in frange(z0, z1, dz): mb.box(x, x + .14, y0, y1, z - w / 2, z + w / 2, mull, 'tbw')
    for y in frange(y0, y1, dy): mb.box(x, x + .1, y - w / 2, y + w / 2, z0, z1, mull, 'wns')


def piers(mb, y1=-9.6, x=21.4, w=1.7, d=2.2, mat='roof_white', skip=lambda z: False):
    """Chunky ground-floor piers on the frame grid, carrying the facade."""
    for i in range(41):
        z = clamp(-LEN / 2 + i * FR, -LEN / 2 + w / 2, LEN / 2 - w / 2)
        if not skip(z): mb.column(x - d / 2, z, GF, y1, d, w, .12, mat)


def spandrel(mb, y0, y1, x0=20.9, x1=21.6, mat='roof_white', L=LEN, light=True):
    for i in range(20): a = -L / 2 + i * L / 20; mb.box(x0, x1, y0, y1, a + .02, a + L / 20 - .02, mat, 'w')
    if light: mb.box(x1 - .5, x1 - .3, y0 - .05, y0, -L / 2 + 1, L / 2 - 1, 'light_warm', 'tns')


def flat_canopy(mb, zc, w, x0=21.4, x1=30.5, y=-9.6, t=.35, cols=4, slats=False, mat='roof_white'):
    if slats:
        for z in frange(zc - w / 2, zc + w / 2, .75): mb.box(x0, x1, y, y + t + .25, z - .09, z + .09, mat, '')
        mb.box(x0, x1 - .3, y + .1, y + .22, zc - w / 2, zc + w / 2, 'glass', 'nsew')
    else: mb.cbox(x0, x1, y, y + t, zc - w / 2, zc + w / 2, .08, mat); mb.box(x0 + 1, x1 - .6, y - .03, y, zc - w / 2 + .8, zc - w / 2 + 1., 'light_warm', 't'); mb.box(x1 - .8, x1 - .6, y - .03, y, zc - w / 2 + .8, zc + w / 2 - .8, 'light_warm', 't')
    for i in range(cols):
        z = lerp(zc - w / 2 + 1.5, zc + w / 2 - 1.5, i / (cols - 1)); mb.tube([(x1 - 1.6, GF, z), (x1 - 1.6, y + .02, z)], .2, 8, mat, False)


class Blade(Design):
    """Long white blade roof floating over the facade on exposed columns: Virar, Boisar, Vapi, Bilimora, Bharuch, Anand."""
    EDGE, YF, FH, YC = 25.6, 8.7, 1.7, 9.6; under = 'roof_white'; cols = 'roof_white'; WALL = 3.1; pair = False; purl = 'roof_white'
    def prof(self, x): return self.YF + (self.EDGE - abs(x)) / self.EDGE * (self.YC - self.YF)

    def roof(self, mb, h):
        p, E = self.prof, self.EDGE
        for s in (-1, 1):
            P = [(s * E, p(E)), (s * 13, p(13)), (s * 2.4, p(2.4))]; roof_skin(mb, P if s < 0 else P[::-1], h, under=self.under, zdiv=4, rib=3.46)
            X = lambda *a: [(s * x, y) for x, y in a]
            mb.extrude([(x, y, -h) for x, y in X((E + .35, p(E) + .12), (E + .35, p(E) - self.FH), (E - .1, p(E) - self.FH - .06), (E - 3.4, p(E) - .75), (E - 3.4, p(E) - .2), (E - .3, p(E) + .12))], (0, 0, 2 * h), 'roof_white', False, False)
            for x in (6, 10.5, 15): mb.box(s * x - .1, s * x + .1, p(x) - .62, p(x) - .22, -h, h, self.purl, 'tns')
            for z in FRAMES:
                mb.extrude([(x, y, z - .2) for x, y in X((E - 3, p(E) - .8), (17.7, p(17.7) - 1.45), (0, p(0) - 1.0), (0, p(0) - .25), (E - 3, p(E - 3) - .22))], (0, 0, .4), self.purl, True, True)
                for dz in ((-.55, .55) if self.pair else (0,)): mb.column(s * 21.75, z + dz, self.WALL, p(21.7) - .9, .5, .5, .06, self.cols)
                mb.beam((s * 21.75, self.WALL + 2.1, z), (s * 21.75, self.WALL + 2.1, z + FR), .16, .16, 'steel_painted_blue' if self.under == 'none' else 'steel', sides=3)
            mb.box(s * 2.4 - .15, s * 2.4 + .15, p(2.4) - .25, p(2.4) + .5, -h, h, 'roof_white', 'ns')
        for z in frange(-h, h, 5.1875)[:-1]:
            mb.face([(-2.4, p(2.4) + .42, z), (-2.4, p(2.4) + .42, z + 5.1), (2.4, p(2.4) + .42, z + 5.1), (2.4, p(2.4) + .42, z)], 'glass'); mb.box(-2.4, 2.4, p(2.4) + .3, p(2.4) + .5, z - .06, z + .06, 'roof_white', 'we')
        roof_columns(mb, lambda x: p(x) - 1.4, mat=self.cols); platform_lights(mb, h, 5.6, hang=lambda x: p(x) - 1.2)

    def rake(self): return [(-self.EDGE - .3, self.YF), (0, self.YC), (self.EDGE + .3, self.YF)]
    def l1roof(self): return [(-self.EDGE - .3, self.YF), (0, self.YC), (self.EDGE + .3, self.YF)]


class Virar(Blade):
    """Winds from the mountain: a screen of white blades that ripples, with an arched hood over the entrance."""
    ZE = 6.; court = dict(plaza=50, trees=12, seed=5, entrance=6., planters=6)
    names = [((24.6, -1.2, 52.), 26, 2.6), ((21.7, -4.6, 6.), 9, 1.2)]
    hero = ((58, -12.4, 58), (21, -3.4, -12), 62)

    def arch(self, z): return math.exp(-((z - self.ZE) / 13.5) ** 2 * 1.1)
    def low(self, z):
        d = abs(z - self.ZE); hill = 0
        if d > 34: hill = 3.8 * max(0, math.cos((d - 34) / 23 * math.pi + math.pi)) ** 1.6 * (1 if d < 150 else .6)
        return -9.8 + 11.0 * self.arch(z) + hill

    def line(self, z, n):
        y0, y1 = self.low(z), 3.2; g = self.arch(z); out = []
        for i in range(n + 1):
            t = i / n; y = lerp(y0, y1, t); f = 1 - t
            x = 22.7 + .95 * math.sin(z * .055 + y * .42) * (1 - .6 * g) + .45 * math.sin(z * .021 - y * .8) + 7.2 * g * f ** 1.5 + .9 * (1 - g) * f * f * (1 if self.low(z) > -8 else .3)
            out.append((x, y))
        return out

    def facade(self, mb):
        for z in frange(-206.5, 206.5, 1.05): fin(mb, z, self.line(z, 5 if abs(z - self.ZE) < 62 else 4), .5, .24, 'roof_white')
        spandrel(mb, -10.4, -9.7, 20.7, 21.5); piers(mb, -10.4, skip=lambda z: abs(z - self.ZE) < 8)
        for i in range(10):
            a = -LEN / 2 + i * MOD; z0, z1 = a + .1, a + MOD - .1; near = abs((z0 + z1) / 2 - self.ZE) < 40
            curtain(mb, -9.7, 3.0, z0, z1, 21.25, 'glass_dark', 5.2 if not near else 2.6, 4.2 if not near else 2.1, 'steel')
        # hood lining and rim of the arch, V-props, portal
        Z = frange(self.ZE - 19, self.ZE + 19, 1.9); rim = [V((*self.line(z, 5)[0], z)) for z in Z]
        for a, b in zip(rim, rim[1:]):
            mb.beam(a + V((-.2, 0, 0)), b + V((-.2, 0, 0)), .4, .3, 'roof_white', up=(1, 0, 0)); mb.face_to([a + V((-.5, .15, 0)), b + V((-.5, .15, 0)), V((21.3, b.y + .6, b.z)), V((21.3, a.y + .6, a.z))], 'roof_white', (0, -1, 0)); mb.face_to([a + V((-.5, .22, 0)), b + V((-.5, .22, 0)), V((21.3, b.y + .67, b.z)), V((21.3, a.y + .67, a.z))], 'roof_white', (0, 1, 0))
        for s in (-1, 1):
            f = V((26.4, GF, self.ZE + s * 13.2))
            for d in (-2.6, 1.2): z = self.ZE + s * (13.2 + d); q = self.line(z, 5)[0]; mb.beam(f, (q[0] - .5, q[1], z), .3, .3, 'roof_white', sides=8, sm=True)
        mb.box(20.6, 21.7, GF, -9.7, self.ZE - 9.5, self.ZE - 7.6, 'concrete', 'wb'); mb.box(20.6, 21.7, GF, -9.7, self.ZE + 7.6, self.ZE + 9.5, 'concrete', 'wb')
        mb.box(20.9, 21.2, -10.9, -10.75, self.ZE - 7.6, self.ZE + 7.6, 'light_warm', 'w'); ground_front(mb, entrance=self.ZE, ent_w=14)

    def lod1(self, mb):
        lod1_common(mb, self.l1roof())
        for s in (-1, 1):
            for z in frange(-204, 204, 6.8):
                P = self.line(z, 2)
                for a, b in zip(P, P[1:]): mb.face_to([(s * a[0], a[1], s * (z - 3.4)), (s * a[0], a[1], s * (z + 3.4)), (s * b[0], b[1], s * (z + 3.4)), (s * b[0], b[1], s * (z - 3.4))], 'roof_white', (s, 0, 0))
            mb.face_to([(s * 21.5, -9.7, -207), (s * 21.5, -9.7, 207), (s * 21.5, 3, 207), (s * 21.5, 3, -207)], 'glass_dark', (s, 0, 0))


class Boisar(Blade):
    """Fishing nets of the Konkan: two depths of vertical blades cut into long triangles around a glass gable."""
    ZE = 0.; pair = True; court = dict(plaza=50, trees=13, seed=8, planters=6)
    names = [((24.2, .2, 42.), 22, 2.2), ((21.8, -7.6, 0.), 9, 1.2)]
    hero = ((60, -12.6, -52), (21, -3.2, 14), 62)
    ZZ = [(-208, -5), (-176, 3), (-140, -9.6), (-104, 3), (-66, -5.5), (-8, 3), (8, 3), (58, -1.5), (92, 3), (132, -9.6), (170, 3), (208, -6)]
    HW, YB, YT = 23., -9., 3.

    def zig(self, z):
        for (a, p), (b, q) in zip(self.ZZ, self.ZZ[1:]):
            if a <= z <= b: return lerp(p, q, (z - a) / (b - a))
        return 3.

    def facade(self, mb):
        lo, hi = -9.8, 3.2
        for z in frange(-206.7, 206.7, .92):
            d = abs(z - self.ZE); y0 = lo if d > self.HW else lerp(self.YT, self.YB, d / self.HW) + .2
            if y0 > hi - .3: continue
            m = max(y0, min(hi, self.zig(z)))
            k = .9 * (m - lo) / (hi - lo)
            if m - y0 > .15: fin(mb, z, [(23.5 - k * .2, y0), (22.9 + k, m)], .5, .3, 'roof_white')
            if hi - m > .15: fin(mb, z + .1, [(22.35, m), (22.5, hi)], .35, .62, 'steel')
        # raking edges where the net folds
        for (a, p), (b, q) in zip(self.ZZ, self.ZZ[1:]): mb.ridge((23.1 + .9 * (p + 9.8) / 13, p, a), (23.1 + .9 * (q + 9.8) / 13, q, b), .3, .2, 'roof_white', (1, 0, 0))
        # glass gable
        tri = [(-self.HW, self.YB), (self.HW, self.YB), (0, self.YT)]; ins = lambda q: (self.YT - q[1]) / (self.YT - self.YB) * self.HW - abs(q[0])
        mb.face_to([(22.6, y, self.ZE + z) for z, y in tri], 'glass_dark', (1, 0, 0))
        for z in frange(-self.HW, self.HW, 2.3)[1:-1]: mb.box(22.6, 22.74, self.YB, self.YT - abs(z) / self.HW * (self.YT - self.YB), self.ZE + z - .05, self.ZE + z + .05, 'steel', 'tbw')
        for y in frange(self.YB, self.YT, 2.)[1:-1]: w = (self.YT - y) / (self.YT - self.YB) * self.HW; mb.box(22.6, 22.7, y - .05, y + .05, self.ZE - w, self.ZE + w, 'steel', 'wns')
        for s in (-1, 1): mb.beam((22.9, self.YB, self.ZE + s * self.HW), (22.9, self.YT, self.ZE), .5, .4, 'roof_white', up=(1, 0, 0))
        for i in range(10): a = -LEN / 2 + i * MOD; mb.face([(21.9, lo, a + MOD), (21.9, lo, a), (21.9, 3, a), (21.9, 3, a + MOD)], 'concrete')
        flat_canopy(mb, self.ZE, 46, 21.6, 32, -9.7, slats=True, cols=4)
        spandrel(mb, -10.4, -9.75, 20.7, 22.6); piers(mb, -10.4, skip=lambda z: abs(z - self.ZE) < 6); ground_front(mb, entrance=self.ZE, ent_w=14)

    def lod1(self, mb):
        lod1_common(mb, self.l1roof())
        for s in (-1, 1):
            for (a, p), (b, q) in zip(self.ZZ, self.ZZ[1:]):
                if a == -8: continue
                T = lambda x, y, z: (s * x, y, s * z)
                mb.face_to([T(23.3, -9.8, a), T(23.3, -9.8, b), T(23.6, q, b), T(23.6, p, a)], 'roof_white', (s, 0, 0)); mb.face_to([T(22.5, p, a), T(22.5, q, b), T(22.5, 3.2, b), T(22.5, 3.2, a)], 'steel', (s, 0, 0))
            mb.face_to([T(24, -9, -23), T(24, -9, 23), T(24, 3, 0)], 'glass_dark', (s, 0, 0)); mb.box(*sorted((s * 21.6, s * 32)), -9.8, -9.3, -23, 23, 'roof_white')
            mb.face_to([T(22.4, -9.8, -8), T(22.4, -9.8, 8), T(22.4, 3, 8), T(22.4, 3, -8)], 'roof_white', (s, 0, 0))


class Vapi(Blade):
    """Speed: a smooth curved white skin, perforated in a gradient and slashed by raking slots of teal glass."""
    accent = (.02, .22, .25); court = dict(plaza=44, trees=12, seed=12, planters=14)
    names = [((24.6, .6, 0.), 20, 2.2), ((31.2, -9.2, 0.), 14, .9)]
    hero = ((57, -12.2, -54), (21, -3.4, 8), 60)
    SLOTS = [-172, -118, -66, -26, 30, 74, 124, 178]; SW = 6.2; RAKE = -.52; LO, HI = -9.6, 3.2

    def sx(self, y): t = (y - self.LO) / (self.HI - self.LO); return 22.1 + 1.55 * math.sin(math.pi * (.12 + .8 * t)) - .25
    def facade(self, mb):
        X = lambda y: self.sx(y); lo, hi = self.LO, self.HI; k = self.RAKE; edges = []
        seg = [-207.5]
        for c in self.SLOTS: seg += [c - self.SW / 2, c + self.SW / 2]
        seg.append(207.5); rows = frange(lo, hi, 2.14); rng = np.random.default_rng(4)
        shift = lambda z, y: z + (y - (lo + hi) / 2) * k if -207 < z < 207 else z
        for i in range(0, len(seg), 2):
            a, b = seg[i], seg[i + 1]; n = max(1, round((b - a) / 3.6))
            for y0, y1 in zip(rows, rows[1:]):
                for j in range(n):
                    u0, u1 = lerp(a, b, j / n), lerp(a, b, (j + 1) / n); g = .045
                    c = [(shift(u0, y0) + g, y0 + g), (shift(u1, y0) - g, y0 + g), (shift(u1, y1) - g, y1 - g), (shift(u0, y1) + g, y1 - g)]
                    mb.face_to([(X(y), y, z) for z, y in c], 'roof_white', (1, 0, 0))
            mb.face_to([(X(y) - .12, y, shift(z, y)) for y in rows for z in (a,)] + [(X(y) - .12, y, shift(b, y)) for y in rows[::-1]], 'concrete_dark', (1, 0, 0))
            # perforation fading upwards and away from the slots
            for r in range(8):
                y = lo + .7 + r * .92
                for j in range(int((b - a - 1.6) / 1.15)):
                    z = shift(a + .9 + j * 1.15 + (r % 2) * .57, y); q = .27 * (1 - r / 9.5) * (.75 + .25 * math.sin(z * .09))
                    if q < .07 or abs(z) > 206: continue
                    mb.face_to([(X(y + q * math.sin(w)) + .015, y + q * math.sin(w), z + q * math.cos(w)) for w in (0, 1.0472, 2.0944, 3.1416, 4.1888, 5.236)], 'concrete_dark', (1, 0, 0))
        for c in self.SLOTS:
            a, b = c - self.SW / 2, c + self.SW / 2
            for y0, y1 in zip(rows, rows[1:]):
                mb.face_to([(X(y) - .3, y, shift(z, y)) for z, y in ((a, y0), (b, y0), (b, y1), (a, y1))], 'accent', (1, 0, 0)); mb.beam((X(y0) - .22, y0, shift(a, y0)), (X(y0) - .22, y0, shift(b, y0)), .1, .12, 'roof_white')
                for z in (a, (2 * a + b) / 3, (a + 2 * b) / 3, b): mb.beam((X(y0) - .15, y0, shift(z, y0)), (X(y1) - .15, y1, shift(z, y1)), .32 if z in (a, b) else .09, .12, 'roof_white', up=(1, 0, 0))
        mb.box(20.9, 22.7, hi - .05, hi + .3, -207.5, 207.5, 'roof_white', ''); mb.box(20.9, 22.4, lo - .4, lo, -207.5, 207.5, 'roof_white', '')
        flat_canopy(mb, 0, 40, 21.6, 32, -9.75, cols=5); spandrel(mb, -10.6, -10.0, 20.7, 21.5); piers(mb, -10.6, skip=lambda z: abs(z) < 6); ground_front(mb, entrance=0, ent_w=14)
        for i in range(26): z = lerp(-150, 150, i / 25); mb.cbox(36.5, 38.1, GF, GF + .75, z - 4.6, z + 4.6, .25, 'foliage', 'b') if abs(z) > 14 else None

    def lod1(self, mb):
        lod1_common(mb, self.l1roof()); lo, hi = self.LO, self.HI; Y = frange(lo, hi, 4.3)
        for s in (-1, 1):
            seg = [-207.5] + [e for c in self.SLOTS for e in (c - 3.1, c + 3.1)] + [207.5]
            for i, (a, b) in enumerate(zip(seg, seg[1:])):
                sh = lambda z, y: z + (y - (lo + hi) / 2) * self.RAKE if -207 < z < 207 else z
                for y0, y1 in zip(Y, Y[1:]): mb.face_to([(s * self.sx(y), y, s * sh(z, y)) for z, y in ((a, y0), (b, y0), (b, y1), (a, y1))], 'accent' if i % 2 else 'roof_white', (s, 0, 0))
            mb.box(*sorted((s * 21.6, s * 32)), -9.8, -9.4, -20, 20, 'roof_white')


class Bilimora(Blade):
    """Mango orchard: pale tree crowns drawn in a grey blade screen, and a yellow blade box over the entrance passage."""
    accent = (.8, .47, .03); cols = 'roof_white'; ZE = -8.; court = dict(plaza=40, trees=16, seed=21, entrance=-8., planters=16, tree_h=8)
    names = [((24.1, 1.6, 24.), 20, 1.8), ((27.9, -8.6, -8.), 14, 1.2)]
    hero = ((48.5, -11.2, 86), (21, -3.2, 18), 62)
    TREES = [34, 62, 90, 118, 146, 176, -52, -80, -108, -136, -166]

    def roof(self, mb, h):
        super().roof(mb, h)
        for s in (-1, 1):
            for z in FRAMES: mb.box(*sorted((s * 21.4, s * 22.1)), 5.3, 7.4, z - .34, z + .34, 'steel_painted_yellow', 'tb')

    def facade(self, mb):
        lo, hi = -9.4, 3.2; circ = [(-11, 2.6, 4.2), (-7.2, .3, 3.9), (-2.6, -1.1, 3.7), (2.2, -.5, 4.1), (6.8, -.6, 3.4), (10.6, 2.2, 4.4), (-6, 3, 5), (0, 3, 6), (6, 3, 5)]
        def crown(u):
            c = [(cy - math.sqrt(r * r - (u - cx) ** 2), cy + math.sqrt(r * r - (u - cx) ** 2)) for cx, cy, r in circ if abs(u - cx) < r]
            return (min(a for a, _ in c), min(hi, max(b for _, b in c))) if c else None
        for z in frange(-206.8, 206.8, .76):
            if abs(z - self.ZE) < 15.5: continue
            u = min((z - t for t in self.TREES), key=abs); c = crown(u)
            if c:
                if c[0] - lo > .1: fin(mb, z, [(22.3, lo), (22.3, c[0])], .32, .2, 'steel')
                mb.face([(22.62, c[0], z + .345), (22.62, c[0], z - .345), (22.62, c[1], z - .345), (22.62, c[1], z + .345)], 'roof_white')
                if hi - c[1] > .1: fin(mb, z, [(22.3, c[1]), (22.3, hi)], .32, .2, 'steel')
            else: fin(mb, z, [(22.3, lo), (22.3, hi)], .32, .2, 'steel')
        rng = np.random.default_rng(2)
        for t in self.TREES:
            B = [((0, lo), (0, -7.0), 1.15), ((0, -7.4), (-4.6, -3.6), .7), ((0, -7.4), (4.7, -3.4), .7), ((0, -7.1), (-1.4, -3.4), .55), ((0, -7.1), (1.6, -3.2), .55), ((-2.6, -5.3), (-9.6, -1.6), .45), ((2.6, -5.3), (9.4, -1.8), .45)]
            for (a, b), (c, d), w in B:
                p, q = V((22.66, b, t + a)), V((22.66, d, t + c)); n = V((1, 0, 0)).cross((q - p).normalized()) * w / 2; mb.extrude([p + n, p - n, q - n * .75, q + n * .75], (.22, 0, 0), 'roof_white', False, True)
            for i in range(20):         # leaf cut-outs
                u = rng.uniform(-9, 9); c = crown(u); y = rng.uniform(c[0] + .7, c[1] - .5) if c and c[1] - c[0] > 1.6 else None
                if y is None: continue
                a = rng.uniform(.2, 1.1); L = V((0, math.sin(a), math.cos(a))) * .52; W = V((0, math.cos(a), -math.sin(a))) * .2; m = V((22.64, y, t + u)); mb.face_to([m - L, m + W, m + L, m - W], 'steel' if i % 3 else 'steel_painted_yellow', (1, 0, 0))
        for i in range(10): a = -LEN / 2 + i * MOD; mb.face([(21.7, lo, a + MOD), (21.7, lo, a), (21.7, 3, a), (21.7, 3, a + MOD)], 'concrete')
        # yellow blade box with slipped lower edges
        z0, z1 = self.ZE - 15, self.ZE + 15
        for i, z in enumerate(frange(z0, z1, 1.0)):
            f = i / 30; fin(mb, z, [(27.6, -6.9 + 2.6 * abs(2 * f - 1)), (27.6, 3.4 + 2.2 * f)], .2, .2, 'steel_painted_yellow')
            if i % 2 == 0: mb.box(22., 27.2, -3.2, -3., z - .06, z + .06, 'steel_painted_yellow', 'w')
        for y in (-3.8, -1.2, 1.4): mb.box(26.95, 27.3, y - .12, y + .12, z0, z1, 'steel_painted_yellow', '')
        for z in (z0, z1):
            for y in frange(-6.5, 4, 1.05): mb.box(22, 27.2, y - .08, y + .08, z - .1, z + .1, 'steel_painted_yellow', 'w')
        mb.box(20.8, 21.9, lo, 3, z0, z1, 'concrete', 'w'); curtain(mb, lo + .8, 2.6, z0 + 1, z1 - 1, 21.95, 'glass_dark', 3.1, 3.1); mb.box(21, 27.4, -8.9, -7.7, z0 + .3, z1 - .3, 'roof_white', 'w'); mb.box(22, 27, -9., -8.9, z0 + 1, z1 - 1, 'light_warm', 't')
        for z in (z0 + 1, z1 - 1): mb.column(26.2, z, GF, -8.9, 1.5, 1.7, .1, 'roof_white')
        spandrel(mb, -10.2, -9.4, 20.7, 22.7); piers(mb, -10.2, skip=lambda z: abs(z - self.ZE) < 9); ground_front(mb, entrance=self.ZE, ent_w=22, solid=lambda i: i % 3 != 0)
        for r in range(5): # garden terraces in the forecourt
            mb.extrude([(31.5 + (4.4 - r * .8) * math.cos(a), GF, 34 + (4.4 - r * .8) * 2.2 * math.sin(a)) for a in [6.283 * j / 18 for j in range(18)]], (0, .3 + r * .28, 0), 'foliage' if r % 2 == 0 else 'floor', False, True, capmat='floor' if r % 2 else 'foliage')

    def lod1(self, mb):
        lod1_common(mb, self.l1roof(), wall='steel')
        for s in (-1, 1):
            T = lambda x, y, z: (s * x, y, s * z)
            for t in self.TREES:
                P = [(-14, 3.1), (-12, -1), (-7, -3.4), (0, -4.6), (7, -3.8), (12, -1.2), (14, 3.1)]
                mb.face_to([T(22.6, y, t + u) for u, y in P], 'roof_white', (s, 0, 0)); mb.box(*sorted((s * 21.4, s * 22.6)), -10, -5, s * t - .5, s * t + .5, 'roof_white', 'tb')
            mb.box(*sorted((s * 21.4, s * 27.6)), -6.5, 4.6, *sorted((s * (self.ZE - 15), s * (self.ZE + 15))), 'steel_painted_yellow'); mb.face_to([T(21.5, -10, -207), T(21.5, -10, 207), T(21.5, 3.1, 207), T(21.5, 3.1, -207)], 'steel', (s, 0, 0))


class Bharuch(Blade):
    """Cotton weaving: courses of white bands pass over and under one another; a folded entrance pavilion."""
    under = 'wood'; purl = 'roof_white'; YF, FH = 8.9, 1.9; ZE = -30.; court = dict(plaza=46, trees=12, seed=17, entrance=-30., planters=14)
    names = [((24.4, .8, 10.), 22, 2.2), ((37.6, -10.6, -30.), 9, 1.)]
    hero = ((70, -11.6, -74), (21, -3.6, -2), 56)

    def facade(self, mb):
        lo, hi, n = -6.4, 3.2, 8; H = (hi - lo) / n; P = 414 / 154
        for r in range(n):
            y0, y1 = lo + r * H + .1, lo + (r + 1) * H - .1; Z = [-207 + i * P / 2 for i in range(int(414 / (P / 2)) + 1)]
            pts = [(22.35 + (.62 if (i + r) % 2 else 0), z) for i, z in enumerate(Z)]
            for (xa, za), (xb, zb) in zip(pts, pts[1:]):
                mb.face_to([(xa, y0, za), (xb, y0, zb), (xb + .06, y1, zb), (xa + .06, y1, za)], 'roof_white', (1, 0, 0)); mb.face_to([(xa, y0, za), (xb, y0, zb), (xb - .4, y0, zb), (xa - .4, y0, za)], 'roof_white', (0, -1, 0))
        for z in frange(-207, 207, P * 2): mb.box(22.28, 22.44, lo, hi, z - .07, z + .07, 'steel', 'tbw')         # warp threads
        for i in range(10): a = -LEN / 2 + i * MOD; mb.face([(21.8, -10, a + MOD), (21.8, -10, a), (21.8, 3, a), (21.8, 3, a + MOD)], 'glass_dark' if i % 3 else 'concrete')
        # jali course at first-floor level: crossed threads in frames
        for i in range(40):
            a, b = -LEN / 2 + i * FR + .3, -LEN / 2 + (i + 1) * FR - .3
            if abs((a + b) / 2 - self.ZE) < 9: continue
            mb.box(21.8, 22.4, -6.9, -6.4, a - .3, b + .3, 'roof_white', 'wns'); mb.box(21.8, 22.4, -10.3, -9.9, a - .3, b + .3, 'roof_white', 'wns')
            if i % 2:
                for k in range(8):
                    u, v = lerp(a, b, k / 8), lerp(a, b, (k + 1) / 8)
                    mb.ridge((22.1, -9.9, u), (22.1, -6.9, v), .2, .14, 'roof_white', (1, 0, 0)); mb.ridge((22.1, -9.9, v), (22.1, -6.9, u), .2, .14, 'roof_white', (1, 0, 0))
        # entrance pavilion: folded white planes with a triangular rooflight
        z = self.ZE; R, F, W = V((21.8, -3.4, z)), 37., 11.
        A, B, D, E = V((F, -11.6, z - W)), V((F, -11.6, z + W)), V((21.8, -9.4, z + W + 6)), V((21.8, -9.4, z - W - 6)); M = V((F - 1.5, -9.0, z))
        for t, m, d in (((R, M, B, D), 'roof_white', (0, 1, .4)), ((R, M, A, E), 'glass', (0, 1, -.4)), ((M, A, B), 'roof_white', (1, 0, 0))): [(mb.face_to(list(q), m, d), m == 'glass' or mb.face_to([p + V((0, -.25, 0)) for p in q], 'wood', (0, -1, 0))) for q in ((t[0], t[1], t[2]), (t[0], t[2], t[3]) if len(t) > 3 else None) if q]      # fixed diagonal: the quads are twisted
        for p, q in ((R, M), (M, A), (M, B), (A, E), (B, D), (A, B)): mb.beam(p, q, .3, .34, 'roof_white')
        for k in range(1, 5): mb.beam(R.lerp(M, k / 5), E.lerp(A, k / 5), .14, .14, 'roof_white')
        for s in (-1, 1): mb.box(F - 5.5, F - 1.2, GF, -11.6, z + s * W - .5, z + s * W + .5, 'roof_white', 'b'); mb.box(25, 25.7, GF, -10.4, z + s * W - .4, z + s * W + .4, 'roof_white', 'b')
        mb.box(24, F - 2, -12.1, -11.98, z - .15, z + .15, 'light_warm', 't')
        spandrel(mb, -10.8, -10.3, 20.7, 22.2); piers(mb, -10.8, skip=lambda q: abs(q - z) < 7); ground_front(mb, entrance=z, ent_w=14, solid=lambda i: i % 4 != 0)
        for i in range(24): q = lerp(-150, 150, i / 23); abs(q - z) > 16 and mb.cbox(39.8, 41.2, GF, GF + .7, q - 5, q + 5, .2, 'foliage', 'b')

    def lod1(self, mb):
        lod1_common(mb, self.l1roof())
        for s in (-1, 1):
            for r in range(4):
                y0, y1 = -6.4 + r * 2.4, -6.4 + (r + 1) * 2.4 - .3; Z = frange(-207, 207, 10.4)
                for i, (a, b) in enumerate(zip(Z, Z[1:])): u, v = (22.4, 23.) if (i + r) % 2 else (23., 22.4); mb.face_to([(s * u, y0, s * a), (s * v, y0, s * b), (s * v, y1, s * b), (s * u, y1, s * a)], 'roof_white', (s, 0, 0))
            T = lambda x, y, z: (s * x, y, s * z); z = self.ZE; mb.face_to([T(21.8, -3.4, z), T(36, -9, z), T(37, -11.6, z + 11), T(21.8, -9.4, z + 17)], 'roof_white', (0, 1, 0)); mb.face_to([T(21.8, -3.4, z), T(36, -9, z), T(37, -11.6, z - 11), T(21.8, -9.4, z - 17)], 'glass_dark', (0, 1, 0))
            mb.face_to([T(36, -9, z), T(37, -11.6, z + 11), T(37, -11.6, z - 11)], 'roof_white', (s, 0, 0))


class Anand(Blade):
    """Milk: a poured white ribbon runs along the blade screen into a droplet canopy with rising bubbles."""
    accent = (.86, .85, .82); YF, FH, YC = 8.6, 1.1, 9.6; ZE = 0.; court = dict(plaza=50, trees=12, seed=31, planters=6)
    names = [((24.3, 1.3, -52.), 24, 2.4), ((36.6, -8.6, 0.), 12, 1.1)]
    hero = ((62, -12.4, -56), (21, -3.4, 12), 60)

    def band(self, z):
        d = abs(z - self.ZE); a = clamp((206 - d) / 30); f = math.exp(-((z - self.ZE) / 24) ** 2)
        low = -6.6 + 1.9 * math.sin(z * .062 + .9) + .7 * math.sin(z * .121) - .6 * f; w = (2.6 + 1.5 * math.sin(z * .047 + 2.2)) * a + 1.6 * f + .3
        return low + w, low, 22.7 + (1.5 + .8 * math.sin(z * .062 - .6)) * a + 2.2 * f

    def facade(self, mb):
        hi, mid, lo = 3.2, -2.1, -9.5
        for z in frange(-206.6, 206.6, .8): fin(mb, z, [(22.9, mid + .5 * math.sin(z * .045)), (22.9, hi)], .5, .22, 'roof_white')
        for z in frange(-206.6, 206.6, 1.6):
            if abs(z) > 12: fin(mb, z, [(22.35, lo), (22.35, mid + .4)], .3, .2, 'steel')
        for i in range(10): a = -LEN / 2 + i * MOD; mb.face([(21.8, lo, a + MOD), (21.8, lo, a), (21.8, 3, a), (21.8, 3, a + MOD)], 'glass_dark')
        for i in range(21): z = clamp(-LEN / 2 + i * 20.75, -206.5, 206.5); mb.box(21.8, 22.4, lo, mid + .2, z - 1.5, z + 1.5, 'roof_white', 'wtb')
        def pour(u, v):
            z = lerp(-206.5, 206.5, u); t, b, x = self.band(z)      # v: tucked under -> lip -> concave face -> flush with the screen
            q = (v - .18) / .82; return (lerp(22.4, x, v / .18), b + .28 * (1 - v / .18), z) if v < .18 else (22.55 + (x - 22.55) * max(0, 1 - q) ** 1.9, lerp(b + .0, t, q), z)
        mb.grid(pour, 130, 6, 'accent', True, flip=True)
        # droplet canopy: lens on a funnel
        cx, cz, R1, R2, y = 30., self.ZE, 9.2, 17., -9.0; N = 36
        rad = lambda a: 1 + .10 * math.cos(3 * a + .6)
        def lens(u, v):
            a = 6.283185 * u; r = v * rad(a); return (cx + R1 * r * math.cos(a), y + .75 * math.sqrt(max(0, 1 - v ** 2.6)), cz + R2 * r * math.sin(a))
        mb.grid(lens, N, 5, 'accent', True, flip=False)
        def funnel(u, v):
            a = 6.283185 * u; q = v ** .5; k = 1 - (1 - .06) * q ** .55 if v < 1 else .06; r = rad(a) * k; yy = y - 6.7 * v ** 1.6; return (cx + max(R1 * r, .5) * math.cos(a), yy, cz + max(R2 * r * (1 - .55 * v), .55) * math.sin(a))
        mb.grid(funnel, N, 9, 'accent', True, flip=False)
        import bmesh; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1); VV = [v.co.copy() for v in bm.verts]; FF = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
        for i in range(9):
            a = -1.35 + i * 2.7 / 8; r = (.45, .7, .5, .85, .55, .75, .42, .66, .5)[i]; c = V((cx + R1 * .8 * math.cos(a), y + 1.2 + r, cz + R2 * .86 * math.sin(a))); k = mb.add([c + V((v.x, v.z, -v.y)) * r for v in VV])
            for f in FF: mb.idx([k + q for q in f], 'roof_white' if i % 3 else 'light_warm', True)
            mb.tube([c - V((0, r + 1.0, 0)), c - V((0, r - .05, 0))], .06, 5, 'steel', False)
        mb.box(20.8, 21.9, -10.2, lo, -207.5, 207.5, 'roof_white', 'w'); mb.box(21.3, 21.5, -10.26, -10.2, -206, 206, 'light_warm', 'tns'); piers(mb, -10.2, skip=lambda z: abs(z) < 6); ground_front(mb, entrance=0, ent_w=14)

    def lod1(self, mb):
        lod1_common(mb, self.l1roof())
        for s in (-1, 1):
            Z = frange(-206, 206, 10.3); T = lambda x, y, z: (s * x, y, s * z)
            mb.face_to([T(21.9, -9.5, -207), T(21.9, -9.5, 207), T(21.9, -2, 207), T(21.9, -2, -207)], 'glass_dark', (s, 0, 0)); mb.box(*sorted((s * 21.4, s * 22.9)), -2, 3.2, -207, 207, 'roof_white')
            for a, b in zip(Z, Z[1:]):
                p, q = self.band(a), self.band(b); mb.face_to([T(p[2], p[1], a), T(q[2], q[1], b), T(22.9, q[0], b), T(22.9, p[0], a)], 'accent', (s, 0, 0))
            ring = [T(30 + 9.2 * math.cos(a), -8.8, 17 * math.sin(a)) for a in [6.283 * k / 16 for k in range(16)]]; mb.face_to(ring, 'accent', (0, 1, 0)); mb.face_to([(x, y - .5, z) for x, y, z in ring], 'accent', (0, -1, 0)); mb.beam(T(30, -16, 0), T(30, -9, 0), 1.4, 1.4, 'accent', sides=6)


class Vadodara(Design):
    """Banyan: ten leaf vaults whose white membranes run down to lattice trunks, with strings of aerial roots."""
    accent = (.6, .615, .62); sharp = 50; court = dict(bus=False, plaza=40, trees=13, palms=True, seed=41, cars=11, planters=8, tree_h=7.5)
    names = [((21.9, -2.3, 0.), 24, 1.9)]
    hero = ((49.5, -10.8, -84), (22, -1.2, -8), 64); H = MOD / 2; TIP, FOOT = -4.6, -12.6

    def top(self, z): t = (z + self.H) / MOD; return lerp(12.4, 9.7, t) - 1.1 * math.sin(math.pi * t)
    def end(self, z): return 12.4 if z < 0 else 9.7
    def edge(self, z): s = abs(z) / self.H; return self.TIP + (self.end(z) - self.TIP) * s ** .6
    def leg(self, z): s = abs(z) / self.H; return self.FOOT + (self.end(z) - .5 - self.FOOT) * s ** .74

    def roof(self, mb, h):
        E = 24.4; cr = lambda x: 1.1 * (1 - (x / E) ** 2)
        mb.grid(lambda u, v: (lerp(-E, E, v), self.top(lerp(-h, h, u)) + cr(lerp(-E, E, v)), lerp(-h, h, u)), 8, 6, 'roof_metal', True, thick=.24, back='roof_white')
        mb.box(-E, E, 9.6, 12.4, -h - .02, -h + .1, 'glass_dark', 'tbwe')                       # clerestory in the step between vaults
        for x in frange(-E, E, 8.13): mb.box(x - .12, x + .12, 9.4, 12.4 + cr(x), -h - .1, -h + .12, 'roof_white', 'tb')
        for s in (-1, 1):
            def mem(u, v):
                z = lerp(-h, h, u); a, b = self.top(z) + .05, self.edge(z); y = lerp(a, b, v); f = (a - b) / 14.5
                return (s * (E + 1.9 * f * math.sin(math.pi * min(v * .9 + .05, 1)) - .9 * f * v), y, z)
            mb.grid(mem, 18, 5, 'roof_white', True, flip=s < 0, thick=.16, matfn=lambda i, j: 'accent' if (i // 2 + j) % 2 else 'roof_white', back='roof_white')
            Z = [-h * (1 - k / 7) for k in range(7)] + [0] + [h * k / 7 for k in range(1, 8)]; P = [V(mem((z + h) / MOD, 1)) for z in Z]
            for p, q in zip(P, P[1:]): mb.beam(p, q, .3, .3, 'roof_white', sides=3)
            Q = [V((s * (23.1 - 1. * (1 - abs(z) / h)), self.leg(z), z)) for z in Z]
            for k, (p, q) in enumerate(zip(Q, Q[1:])):
                mb.beam(p, q, .24, .24, 'steel', sides=3); mb.beam(P[k], Q[k + 1], .13, .13, 'steel', sides=3); mb.beam(P[k + 1], Q[k], .13, .13, 'steel', sides=3)
            f = V((s * 22.1, GF, 0)); mb.beam(f, Q[7], .9, .9, 'steel', sides=6)
            for z, n in ((-19.2, 10), (-15.6, 7), (19.2, 9), (15.4, 6)):       # aerial roots: strings of lens beads
                y = self.leg(z) - .2; x = s * 23.3
                for i in range(n):
                    c = V((x, y - .62 - i * 1.24, z)); k = mb.add([c + V(o) for o in ((0, .6, 0), (.24, 0, 0), (0, 0, .24), (-.24, 0, 0), (0, 0, -.24), (0, -.6, 0))])
                    for a in range(4): b = (a + 1) % 4; mb.idx((k, k + 1 + b, k + 1 + a), 'roof_white', True); mb.idx((k + 5, k + 1 + a, k + 1 + b), 'roof_white', True)
        for z in FRAMES: truss(mb, z, (-23, 23), lambda x: 6.7 + .5 * cr(x), lambda x: self.top(z) + cr(x) - .3, web=11.5)
        roof_columns(mb, lambda x: 6.9); platform_lights(mb, h, 5.5)

    def facade(self, mb):
        for i in range(10):
            a = -LEN / 2 + i * MOD; b = a + MOD
            for y0, y1, x1, m in ((-11, -8.4, 21.7, 'roof_white'), (-3.5, -.9, 21.7, 'roof_white'), (-.86, 2.2, 21.45, 'concrete')):
                for k in range(4): mb.box(20.9, x1, y0, y1, a + k * FR + .03, a + (k + 1) * FR - .03, m, 'w')
            mb.box(21.5, 21.6, 2.2, 3.3, a, b, 'steel', 'bns')
            for k in range(4):
                c = a + (k + .5) * FR; curtain(mb, -8.4, -3.5, c - 4.1, c + 4.1, 21.3, 'glass_dark', 2.05, 2.45, 'roof_white', .08); mb.box(20.9, 21.5, -8.4, -3.5, c + 4.1, c + 6.28, 'roof_white', 'wtb')
        mb.box(21.2, 21.4, -11.06, -11, -206, 206, 'light_warm', 'tns')
        piers(mb, -11, skip=lambda z: abs(z) < 6); ground_front(mb, y1=-10.9, entrance=0, ent_w=14, solid=lambda i: i % 4 == 1)
        flat_canopy(mb, 0, 24, 21.7, 31, -10.9, cols=3)

    def lod1(self, mb):
        lod1_common(mb, None); h = self.H
        for i in range(10):
            c = (i - 4.5) * MOD; Z = frange(-h, h, h / 3)
            for a, b in zip(Z, Z[1:]):
                p, q = self.top(a), self.top(b)
                for s in (-1, 1): mb.face_to([(s * 24.4, p, c + a), (s * 24.4, q, c + b), (0, q + 1.1, c + b), (0, p + 1.1, c + a)], 'roof_metal', (0, 1, 0)); mb.face_to([(s * 24.4, p, c + a), (s * 25, q, c + b), (s * 24.4, self.edge(b), c + b), (s * 24.4, self.edge(a), c + a)], 'roof_white', (s, 0, 0))
            mb.face_to([(-24, 7, c - h), (24, 7, c - h), (24, 7, c + h), (-24, 7, c + h)], 'roof_white', (0, -1, 0)); mb.box(-24.4, 24.4, 9, 12.4, c - h, c - h + .1, 'glass_dark', 'tbwe')
            for s in (-1, 1):
                mb.beam((s * 22.2, GROUND, c), (s * 23.4, self.TIP, c), .8, .8, 'steel', sides=3); mb.face_to([(s * 21.5, -8.4, c - h + 1), (s * 21.5, -8.4, c + h - 1), (s * 21.5, -3.5, c + h - 1), (s * 21.5, -3.5, c - h + 1)], 'glass_dark', (s, 0, 0))


class Curve:
    """Arc-length parametrised Catmull-Rom through (x,y) points."""
    def __init__(self, pts, n=24):
        P = [pts[0]] + list(pts) + [pts[-1]]; self.p = []
        for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
            for k in range(n):
                t = k / n; self.p.append(tuple(.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3) for p, q, r, s in zip(a, b, c, d)))
        self.p.append(tuple(pts[-1])); self.s = [0]
        for a, b in zip(self.p, self.p[1:]): self.s.append(self.s[-1] + math.dist(a, b))
        self.L = self.s[-1]
    def at(self, s):
        s = clamp(s, 0, self.L); i = int(np.searchsorted(self.s, s, side='right')) - 1; i = min(i, len(self.p) - 2); t = (s - self.s[i]) / max(self.s[i + 1] - self.s[i], 1e-9)
        return tuple(lerp(a, b, t) for a, b in zip(self.p[i], self.p[i + 1]))
    def normal(self, s):
        a, b = self.at(s - .4), self.at(s + .4); d = V((b[0] - a[0], b[1] - a[1], 0)).normalized(); return V((d.y, -d.x, 0))


class Ahmedabad(Design):
    """Kites and jali: a diagrid shell from plaza to ridge, filled with taut pale kites, coloured louvre bands at one end, a dark folded portal."""
    accent = (.83, .72, .56); sharp = 89; court = dict(plaza=42, trees=12, seed=52, entrance=44., cars=16, bus=False, planters=0)
    CV = Curve([(29.6, -15.85), (28.6, -10), (26.9, -3.5), (23.6, 2.8), (17.8, 7.4), (9.5, 10.4), (0, 11.4)]); ZE = 44.; ZA = -68.
    names = [((30.4, 2.6, 26.), 22, 2.6)]
    hero = ((50.5, -11.4, 88), (23, -3.4, 24), 64)

    def S(self, z, s, off=0.): x, y = self.CV.at(s); return V((x, y, z)) + self.CV.normal(s) * off

    def roof(self, mb, h):
        pr = lambda x: 7.9 + (17.6 - abs(x)) * .1
        roof_skin(mb, [(-17.6, 7.9), (0, 9.66), (17.6, 7.9)], h, rib=0, zdiv=3)
        for z in FRAMES: truss(mb, z, (-17.4, 17.4), lambda x: pr(x) - 1.6, lambda x: pr(x) - .25, web=5.8)
        for s in (-1, 1):
            mb.box(*sorted((s * 17.6, s * 18.6)), 6.9, 7.7, -h, h, 'roof_white', 'ns')
            for z in FRAMES: mb.beam((s * 17.8, 5.4, z), (s * 23.4, 2.6, z), .25, .3, 'roof_white')
        roof_columns(mb, lambda x: 7.4); platform_lights(mb, h, 5.4, hang=lambda x: pr(x) - 1.5)

    def facade(self, mb):
        W, n = 4.61, 12; H = self.CV.L / n; S = self.S; ze, za = self.ZE, self.ZA
        portal = lambda z, s: s < 24.5 and abs(z - ze + 2) < 17.5 * (1 - s / 24.5)
        lean = lambda s: za + 9 * math.sin(min(s / self.CV.L, 1) * math.pi) - 6 * s / self.CV.L     # line of the great arch
        k0 = int(207.5 / W)
        for r in range(n):
            for k in range(-k0, k0 + 1):
                if (k + r) % 2: continue
                z, s = k * W, r * H + H; cs = [(z, s - H), (z + W, s), (z, s + H), (z - W, s)]
                louvre = z < lean(s) and s < 27.5
                for a, b in zip(cs[:2], cs[1:3]) if s <= self.CV.L else []:
                    if max(abs(a[0]), abs(b[0])) <= 207.6 and b[1] <= self.CV.L + .01 and not portal(*[(p + q) / 2 for p, q in zip(a, b)]) and not louvre: mb.ridge(S(*a, .02), S(*b, .02), .34, .34, 'roof_white', self.CV.normal(s))
                for a, b in ((cs[0], cs[3]), (cs[3], cs[2])):
                    if max(abs(a[0]), abs(b[0])) <= 207.6 and b[1] <= self.CV.L + .01 and not portal(*[(p + q) / 2 for p, q in zip(a, b)]) and not louvre: mb.ridge(S(*a, .02), S(*b, .02), .34, .34, 'roof_white', self.CV.normal(s))
                if s + H > self.CV.L + .01 or abs(z) + W > 207.6 or portal(z, s) or louvre: continue
                if r <= 1: mb.face_to([S(*q, -.15) for q in cs], 'glass_dark' if r else 'glass', (1, .1, 0)); continue
                f = .84 if (k * 7 + r * 5) % 9 else .7
                def kite(u, v):
                    a, b = (u - .5) * f, (v - .5) * f; q = (z + (a - b) * W, s + (a + b) * H); return S(*q, .12 + .85 * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2))
                mb.grid(kite, 2, 2, 'accent', True, flip=True)
        # inner skin behind the kites
        for a, b in zip(frange(-207.4, 207.4, 41.48), frange(-207.4, 207.4, 41.48)[1:]):
            for s0, s1, m in ((6.2, 12.5, 'glass_dark'), (12.5, 18.5, 'concrete')): mb.face_to([S(a, s0, -2.2), S(b, s0, -2.2), S(b, s1, -2.2), S(a, s1, -2.2)], m, (1, .2, 0))
        # coloured louvre bands: raking stripes, each stepping through the kite-paper colours
        pal = ['steel', 'wood', 'steel_painted_red', 'steel_painted_yellow', 'foliage', 'steel_painted_blue', 'steel']; BW = 9.6; nb = 17
        rows = frange(1.4, 27., .8)
        for j, s in enumerate(rows):
            for b in range(-1, nb):
                z0 = -207 + b * BW + (27 - s) * .55; z1 = z0 + BW - .7; z0, z1 = max(z0, -207.), min(z1, lean(s) - 1.2)
                if z1 - z0 < .4: continue
                q = int((s + (b * 5.3) % 13) / 6.4); m = pal[(q + b) % 7] if 5 < s < 23 else 'steel'
                mb.face_to([S(z0, s, .1), S(z1, s, .1), S(z1, s + .45, .42), S(z0, s + .45, .42)], m, (1, .3, 0))
        for b in range(nb + 1):
            P = [(-207 + b * BW + (27 - s) * .55 - .35, s) for s in frange(0, 27.4, 6.85)]
            for u, v in zip(P, P[1:]):
                if u[0] < lean(u[1]) and -207.4 < u[0] and v[0] > -207.4: mb.ridge(S(*u, .1), S(*v, .1), .5, .5, 'roof_white', (1, .4, 0))
        ss = frange(0, 27.5, 5.5)
        for a, b in zip(ss, ss[1:]): mb.face_to([S(-207, a, -.5), S(lean(a), a, -.5), S(lean(b), b, -.5), S(-207, b, -.5)], 'glass_dark', (1, .3, 0))
        # the great arch: twin tubes with lacing, standing proud of the shell from plaza to ridge
        T = [i / 16 * self.CV.L for i in range(17)]; A = [S(lean(s), s, .9 + 2.2 * math.sin(math.pi * s / self.CV.L)) for s in T]; B = [S(lean(s) + 4.2 * math.sin(math.pi * min(1, s / self.CV.L + .02)), s, .7) for s in T]
        mb.tube(A, .42, 8, 'roof_white'); mb.tube(B, .3, 6, 'roof_white')
        for i in range(1, 16): mb.beam(A[i], B[i], .2, .2, 'roof_white', sides=3); mb.beam(A[i], B[i + 1], .16, .16, 'roof_white', sides=3)
        # portal: dark folded frame around a pierced bronze tree-of-life screen
        ap, L, R = V((26.2, 3.8, ze - 6)), V((34.6, GF, ze - 20)), V((31.8, GF, ze + 17)); bk = V((-5.2, 0, 0)); il, ir, ia = V((33.6, GF, ze - 16.2)), V((31.4, GF, ze + 13.6)), V((26.7, 1.6, ze - 5.6))
        for q in ((L, il, ia, ap), (ap, ia, ir, R)): mb.face_to(list(q), 'concrete_dark' if q[0] is L else 'steel', (1, .2, 0))
        mb.face_to([L, ap, ap + bk, L + bk], 'concrete_dark', (0, .3, -1)); mb.face_to([R, ap, ap + bk, R + bk], 'steel', (0, .6, 1)); mb.face_to([il, ia, ia + bk, il + bk], 'concrete_dark', (0, -.3, 1)); mb.face_to([ir, ia, ia + bk, ir + bk], 'concrete_dark', (0, -.6, -1))
        cut = lambda p, q, y: p.lerp(q, (y - p.y) / (q.y - p.y)); sh = V((-1.6, 0, 0)); a, b = cut(il, ia, -9.4) + sh, cut(ir, ia, -9.4) + sh; tp = ia + sh; mb.face_to([a, b, tp], 'concrete_dark', (1, 0, 0)); rng = np.random.default_rng(6)
        Pj = lambda u, v: a.lerp(b, u).lerp(tp, v) + V((.12, 0, 0)); trunk = [Pj(.52, 0), Pj(.47, .16), Pj(.5, .34), Pj(.44, .55), Pj(.5, .78)]
        for i, (p, q) in enumerate(zip(trunk, trunk[1:])): mb.ridge(p, q, .6 - i * .1, .15, 'wood', (1, 0, 0))
        for u, v, r, d in ((.3, .1, 1.5, 1), (.72, .1, 1.7, -1), (.26, .32, 1.25, 1), (.7, .34, 1.35, -1), (.34, .55, .85, 1), (.66, .56, .8, -1), (.13, .06, .9, 1), (.88, .05, .85, -1)):
            c = Pj(u, v); pts = [c + V((0, math.sin(w) * r * (1 - w / 9), d * math.cos(w) * r * (1 - w / 9))) for w in frange(-.6, 5.6, .78)]
            for p, q in zip(pts, pts[1:]): mb.ridge(p, q, .2, .1, 'wood', (1, 0, 0))
        for i in range(230):
            u, v = rng.uniform(.02, .98), 1 - math.sqrt(rng.uniform(.004, .97)); c = Pj(u, v) - V((.06, 0, 0)); w = rng.uniform(0, 6.28); l = rng.uniform(.26, .5); d = V((0, math.sin(w), math.cos(w))) * l; e = V((0, math.cos(w), -math.sin(w))) * l * .42; mb.face_to([c - d, c + e, c + d, c - e], 'wood', (1, 0, 0))
        mb.face_to([a, b, b + bk * .9, a + bk * .9], 'steel', (0, -1, 0)); mb.box(26.5, 30, -9.52, -9.45, ze - 8, ze + 7, 'light_warm', 't')
        spandrel(mb, -10.2, -9.4, 20.7, 21.5); piers(mb, -10.2, skip=lambda z: abs(z - ze) < 7); ground_front(mb, entrance=ze, ent_w=16, solid=lambda i: i % 3 == 1)
        for s in (-1, 1):
            ss = frange(0, self.CV.L, 3.2)
            for u, v in zip(ss, ss[1:]): mb.beam(S(s * 207.5, u, .1), S(s * 207.5, v, .1), .5, .7, 'roof_white', up=(1, 0, 0))

    def lod1(self, mb):
        lod1_common(mb, None); ss = frange(0, self.CV.L, self.CV.L / 7); Z = frange(-207.5, 207.5, 13.8)
        for s in (-1, 1):
            for i, (a, b) in enumerate(zip(Z, Z[1:])):
                for j, (u, v) in enumerate(zip(ss, ss[1:])):
                    m = 'glass_dark' if j == 0 else (['wood', 'steel_painted_red', 'steel_painted_yellow', 'steel', 'steel_painted_blue'][(i + j) % 5] if b < self.ZA and j < 5 else 'accent')
                    if abs((a + b) / 2 - self.ZE) < 14 and j < 3: m = 'concrete_dark' if j < 2 else m
                    c = self.S((a + b) / 2, (u + v) / 2, .8); q = [self.S(a, u), self.S(b, u), self.S(b, v), self.S(a, v)]; T = lambda p: V((s * p.x, p.y, s * p.z))
                    if m == 'accent':
                        for p, r in zip(q, q[1:] + q[:1]): mb.face_to([T(p), T(r), T(c)], m, (s, .6, 0))
                    else: mb.face_to([T(p) for p in q], m, (s, .4, 0))


class Sabarmati(Design):
    """The hub: one great hull arc for the roof, sweeping louvres, nested arches and a charkha wheel; it stands open on heavy piers."""
    accent = (.15, .025, .36); sharp = 40; court = dict(plaza=44, trees=14, seed=61, planters=0, cars=24)
    names = [((26.2, 9.6, -6.), 40, 3.2)]; ZW = 38.
    hero = ((92, -11.5, 104), (21, -.6, 6), 56)

    def eave(self, z): return 7.0 + 9.6 * max(0, math.cos(math.pi * z / 452)) ** 1.5
    def wx(self, y): return 21.7 + .27 * max(0, y + 10.6) - .0045 * max(0, y + 10.6) ** 2
    def shell(self, x, z):
        e = self.eave(z); return e + 2.6 * (1 - (abs(x) / 28.) ** 2.4)

    def roof(self, mb, h):
        pr = lambda x: 7.4 + (20 - abs(x)) * .06; roof_skin(mb, [(-20.5, 7.35), (0, 8.6), (20.5, 7.35)], h, rib=0, zdiv=3)
        for z in FRAMES: truss(mb, z, (-20, 20), lambda x: pr(x) - 1.5, lambda x: pr(x) - .2, web=6.7)
        roof_columns(mb, lambda x: 6.1); platform_lights(mb, h, 5.3, hang=lambda x: pr(x) - 1.4)

    def sides(self, st):
        super().sides(st); mb = MB(); L = 214.; X = [-28, -25, -20, -13, -6, 0, 6, 13, 20, 25, 28]
        mb.grid(lambda u, v: (lerp(-28, 28, v), self.shell(lerp(-28, 28, v), lerp(-L, L, u)), lerp(-L, L, u)), 64, 12, 'roof_metal', True, thick=.45, back='roof_white')
        for z in frange(-L + 3, L - 3, 5.2):
            for a, b in zip(X, X[1:]): mb.ridge((a, self.shell(a, z), z), (b, self.shell(b, z), z), .16, .16, 'roof_metal', (0, 1, 0))
        for s in (-1, 1):
            Z = frange(-L, L, 8.56)
            for a, b in zip(Z, Z[1:]): mb.beam((s * 28, self.shell(28, a) - .3, a), (s * 28, self.shell(28, b) - .3, b), .5, 1.0, 'roof_white')
        st.place('roof_shell', mb, group='roof', angle=40)

    def facade(self, mb):
        base = -10.6; W = lambda y, z, o=0.: V((self.wx(y) + o, y, z)); Zs = frange(-207.4, 207.4, 8.3); e = self.eave
        M = lambda z: -2.2 + (e(z) - 7) * .72                                # lower limit of the louvred brow
        for a, b in zip(Zs, Zs[1:]):                                          # glass hull
            for f, g in ((0, .34), (.34, .67), (.67, 1)):
                q = [(lerp(base, e(z) - .2, t), z) for z, t in ((a, f), (b, f), (b, g), (a, g))]; mb.face_to([W(y, z) for y, z in q], 'glass_dark' if f == .34 else 'glass', (1, 0, 0))
        n = 9
        for k in range(n):                                                    # louvres follow the roof arc
            t = (k + .5) / n
            for a, b in zip(Zs, Zs[1:]):
                ya, yb = lerp(M(a) + 1.2, e(a) - .8, t), lerp(M(b) + 1.2, e(b) - .8, t); d = .42 * min(1, (e(a) - M(a)) / 8)
                mb.face_to([W(ya, a, .75), W(yb, b, .75), W(yb + d, b, .5), W(ya + d, a, .5)], 'roof_metal', (1, .3, 0)); mb.face_to([W(ya, a, .75), W(yb, b, .75), W(yb, b, .1), W(ya, a, .1)], 'roof_white', (0, -1, 0))
        for i in range(81):                                                   # mullions
            z = lerp(-207, 207, i / 80); y1 = M(z) + 1.; ys = frange(base, y1, 5.)
            for u, v in zip(ys, ys[1:]): mb.ridge(W(u, z, 0), W(v, z, 0), .12, .2, 'steel', (1, 0, 0))
        # sweeping purple ribbon under the brow
        Zr = frange(-120, 96, 9.)
        for a, b in zip(Zr, Zr[1:]):
            w = lambda z: 2.3 * max(0, math.sin(math.pi * (z + 120) / 216)) ** .8; mb.face_to([W(M(a) + .9 - w(a), a, .3), W(M(b) + .9 - w(b), b, .3), W(M(b) + .95, b, .3), W(M(a) + .95, a, .3)], 'steel_painted_blue' if a > 26 else 'accent', (1, 0, 0))
            mb.beam(W(M(a) + 1., a, .4), W(M(b) + 1., b, .4), .3, .3, 'roof_white', up=(1, 0, 0))
        def arc(z0, z1, top, r, mat, off=.45, n=20):
            P = [W(base + (top - base) * math.sin(math.pi * i / n) ** .8, lerp(z0, z1, i / n), off) for i in range(n + 1)]; mb.tube(P, r, 6, mat)
        arc(-168, 118, 1.6, .3, 'roof_white', .6, 30); arc(-80, 100, -1.6, .17, 'steel'); arc(2, 74, -3.0, .15, 'steel'); arc(14, 62, -5.2, .13, 'steel')
        for a, b, m in ((-190, -60, 1), (-130, 10, 1), (-60, 80, 1), (150, 20, 1), (200, 90, 1)):       # raking braces behind the arches
            P = [W(lerp(base, M(lerp(a, b, t)) + .8, t), lerp(a, b, t), .2) for t in frange(0, 1, .1)]
            for p, q in zip(P, P[1:]): mb.ridge(p, q, .26, .16, 'rubber', (1, 0, 0))
        # charkha wheel: rim, hub and tapering spokes
        c = V((self.wx(-6) + 1.0, -5.9, self.ZW)); R = 4.1; ring = lambda r, x: [c + V((x, r * math.sin(w), r * math.cos(w))) for w in [6.283185 * k / 28 for k in range(29)]]
        mb.tube(ring(R, 0), .16, 6, 'roof_white', False); mb.tube(ring(R * .32, .12), .13, 5, 'roof_white', False)
        for k in range(16):
            w = 6.283185 * k / 16; d = V((0, math.sin(w), math.cos(w))); t = V((0, math.cos(w), -math.sin(w))); r1 = R * (1.0 if k % 2 else 1.3); a0, tip = c + d * .55, c + d * r1
            for s in (-1, 1): mb.face_to([a0, c + d * R * .38 + t * s * .42, tip], 'roof_white', (1, 0, 0)); mb.face_to([a0 + V((.3, 0, 0)), c + d * R * .38 + t * s * .42, tip], 'roof_white', (1, 0, 0))
        mb.tube([c - V((.3, 0, 0)), c + V((.55, 0, 0))], .55, 10, 'steel')
        # belly beam, heavy piers, open ground floor with stairs visible
        mb.box(18.5, 22.2, base - .5, base, -207.5, 207.5, 'roof_white', ''); mb.box(19.5, 19.8, base - .56, base - .5, -206, 206, 'light_warm', 'tns')
        for i in range(21): z = clamp(-207.5 + i * 20.75, -205.5, 205.5); mb.cbox(18.4, 22.0, GF, base - .5, z - 2, z + 2, .12, 'concrete', 'bt')
        for s in (-1, 1): mb.face_to([V((21.3, base, s * 207.5)), W(base, s * 207.5), W(e(207.5), s * 207.5), V((21.3, e(207.5), s * 207.5))], 'roof_white', (0, 0, s))
        mb.box(16.8, 17.2, GF, base, -16, 16, 'glass_dark', 'w')
        for z in frange(-16, 16, 2.7): mb.box(17.2, 17.35, GF, base, z - .06, z + .06, 'steel', 'tbw')
        flat_canopy(mb, 0, 30, 21, 31, -11.2, cols=4)

    def lod1(self, mb):
        lod1_common(mb, None); Z = frange(-214, 214, 21.4); W = lambda y, z, o=0.: V((self.wx(y) + o, y, z))
        for a, b in zip(Z, Z[1:]):
            for x0, x1 in zip((-28, -18, -7, 7, 18), (-18, -7, 7, 18, 28)):
                q = [V((x, self.shell(x, z), z)) for x, z in ((x0, a), (x0, b), (x1, b), (x1, a))]; mb.face_to(q, 'roof_metal', (0, 1, 0)); mb.face_to([p - V((0, .6, 0)) for p in q], 'roof_white', (0, -1, 0))
            for s in (-1, 1):
                T = lambda p: V((s * p.x, p.y, s * p.z)); ma, mb_ = -2.2 + (self.eave(a) - 7) * .72, -2.2 + (self.eave(b) - 7) * .72
                mb.face_to([T(W(-10.6, a)), T(W(-10.6, b)), T(W(mb_, b)), T(W(ma, a))], 'glass_dark', (s, 0, 0)); mb.face_to([T(W(ma, a, .5)), T(W(mb_, b, .5)), T(W(self.eave(b), b, .5)), T(W(self.eave(a), a, .5))], 'roof_metal', (s, 0, 0))
                if -120 < a < 90: mb.face_to([T(W(ma - 1.6, a, .4)), T(W(mb_ - 1.6, b, .4)), T(W(mb_ + .6, b, .7)), T(W(ma + .6, a, .7))], 'accent', (s, 0, 0))
        for s in (-1, 1):
            c = V((s * 23.4, -5.9, s * self.ZW)); ring = [c + V((0, 4 * math.sin(6.283 * k / 14), 4 * math.cos(6.283 * k / 14))) for k in range(15)]
            for p, q in zip(ring, ring[1:]): mb.beam(p, q, .3, .3, 'roof_white', sides=3)
            for k in range(0, 14, 2): mb.beam(c, ring[k], .3, .3, 'roof_white', sides=3)


class Thane(Design):
    """Waves of the Ulhas: three rolling roof strips cover an entrance hall set square to the line; hooped canopies over the platforms."""
    accent = (.8, .81, .8); sharp = 45; twofold = False; court = dict(plaza=43, trees=15, seed=71, planters=6, entrance=0., cars=22, shift=66.)
    names = [((86.55, -10.4, -24.), 11, 1.8)]
    hero = ((128, 2.5, -74), (62, -9, 2), 50); PY = -14.3; X0, X1 = 21.5, 86.

    def prof(self, x): return 1.6 + 8.2 * math.sqrt(max(0, 1 - (x / 21.8) ** 2)) ** .8
    def roof(self, mb, h):
        X = [21.7, 20.6, 18.3, 15, 10.5, 5.5, 2.4]; p = self.prof
        for s in (-1, 1):
            P = [(s * x, p(x)) for x in X]; roof_skin(mb, P if s < 0 else P[::-1], h, rib=0, zdiv=2, t=.2)
            for z in frange(-h + 2.59, h - 2.59, 5.1875):
                for a, b in zip(X, X[1:]): mb.beam((s * a, p(a) - .2, z), (s * b, p(b) - .2, z), .3, .85, 'roof_white', up=(0, 1, 0))
                mb.box(*sorted((s * 21.5, s * 21.95)), DECK - .4, 2.2, z - .2, z + .2, 'roof_white', 'b')
            for x in (17, 9.5): mb.box(s * x - .1, s * x + .1, p(x) - .8, p(x) - .5, -h, h, 'roof_white', 'tns')
        for z in frange(-h, h, 5.1875)[:-1]: mb.face([(-2.4, p(2.4) + .1, z), (-2.4, p(2.4) + .1, z + 5.18), (2.4, p(2.4) + .1, z + 5.18), (2.4, p(2.4) + .1, z)], 'glass'); mb.box(-2.4, 2.4, p(2.4) - .3, p(2.4) + .14, z - .08, z + .08, 'roof_white', 'we')
        platform_lights(mb, h, 5.3, hang=lambda x: p(x) - .4)

    def facade(self, mb):
        """Plain viaduct-side elevation, both sides: louvred band, glazed concourse, open piers."""
        for i in range(10):
            a = -LEN / 2 + i * MOD; b = a + MOD
            for k in range(4): mb.box(20.9, 21.6, -3.2, -.6, a + k * FR + .03, a + (k + 1) * FR - .03, 'roof_white', 'w')
            curtain(mb, -8., -3.2, a, b, 21.2, 'glass_dark', 5.19, 2.4); mb.box(20.9, 21.7, -10, -8, a + .02, b - .02, 'roof_white', 'w')
        for z in frange(-206.5, 206.5, 1.3): fin(mb, z, [(21.95, -.6), (21.95, 1.5)], .3, .14, 'roof_white')
        mb.box(20.9, 21.2, -10.06, -10, -206, 206, 'light_warm', 'tns'); piers(mb, -10.); ground_front(mb, y1=-9.9, entrance=0, ent_w=60, solid=lambda i: i % 2 == 0)

    # --- wave roof strips: (z0, z1, lift, reach)
    STRIPS = [(-34, -11.6, 0., 88.), (-11, 11, 1.7, 95.), (11.6, 34, .5, 91.)]
    CVW = Curve([(0, 1.5), (5.5, 7.6), (13, 8.6), (25, 4.6), (40, -2.4), (53, -5.0), (64, -4.6), (74, -2.7)])
    def wave(self, x): return self.CVW.at(np.interp(x - self.X0, [p[0] for p in self.CVW.p], self.CVW.s))[1]

    def hall(self):
        mb = MB(); PY, X0, X1 = self.PY, self.X0, self.X1; wv = self.wave
        for z0, z1, dy, xr in self.STRIPS:
            n = 26; X = [lerp(X0 + .6, xr, (i / n) ** .92) for i in range(n + 1)]; T = lambda x: .55 + .75 * clamp((x - X0) / 70)
            mb.grid(lambda u, v: (X[round(u * n)], wv(X[round(u * n)]) + dy, lerp(z0, z1, v)), n, 5, 'roof_metal', True, flip=True)
            mb.grid(lambda u, v: (X[round(u * n)], wv(X[round(u * n)]) + dy - T(X[round(u * n)]), lerp(z0, z1, v)), n, 3, 'roof_white', True, flip=False)
            for a, b in zip(X, X[1:]):
                for z, s in ((z0, -1), (z1, 1)):
                    mb.face_to([(a, wv(a) + dy + .12, z + s * .35), (b, wv(b) + dy + .12, z + s * .35), (b, wv(b) + dy - T(b) - .1, z + s * .35), (a, wv(a) + dy - T(a) - .1, z + s * .35)], 'roof_white', (0, 0, s))
                    mb.face_to([(a, wv(a) + dy + .12, z + s * .35), (b, wv(b) + dy + .12, z + s * .35), (b, wv(b) + dy + .12, z - s * .25), (a, wv(a) + dy + .12, z - s * .25)], 'roof_white', (0, 1, 0))
            mb.face_to([(xr, wv(xr) + dy + .12, z0 - .35), (xr, wv(xr) + dy + .12, z1 + .35), (xr - .9, wv(xr) + dy - T(xr) - .1, z1 + .35), (xr - .9, wv(xr) + dy - T(xr) - .1, z0 - .35)], 'roof_white', (1, 0, 0))
            for z in frange(z0 + 1.4, z1 - 1.4, 1.75):                    # standing seams
                for i in range(0, n, 2): a, b = X[i], X[min(i + 2, n)]; mb.ridge((a, wv(a) + dy - .02, z), (b, wv(b) + dy - .02, z), .1, .1, 'roof_metal', (0, 1, 0))
            # tree columns at the front edge
            for z in (z0 + 5.4, z1 - 5.4):
                x = xr - 5.; y = wv(x) + dy - T(x); k = V((x, lerp(PY, y, .42), z)); mb.tube([(x, PY, z), k], .5, 10, 'roof_white', False, [.42, .55])
                for s in (-1, 1): mb.tube([k - V((0, .3, 0)), V((x + .2, y + .1, z + s * 3.6))], .4, 8, 'roof_white', False, [.46, .3])
        # skylight spine on the middle strip
        X = frange(40, 70, 2.5)
        for a, b in zip(X, X[1:]):
            A, B = wv(a) + 1.7, wv(b) + 1.7
            for s in (-1, 1): mb.face_to([(a, A, s * 1.5), (b, B, s * 1.5), (b, B + 1.25, 0), (a, A + 1.25, 0)], 'glass', (0, 1, s)); mb.ridge((a, A, s * 1.5), (a, A + 1.25, 0), .16, .1, 'roof_white', (0, 1, s))
            mb.beam((a, A + 1.25, 0), (b, B + 1.25, 0), .18, .18, 'roof_white')
        # clerestories between strips and glazed flanks
        def flank(z, s, y0, dy, xa, xb, glass):
            Xs = frange(xa, xb, 4.)
            for a, b in zip(Xs, Xs[1:]):
                ya, yb = wv(a) + dy - .6, wv(b) + dy - .6
                if min(ya, yb) > y0 + .3: mb.face_to([(a, y0, z), (b, y0, z), (b, yb, z), (a, ya, z)], glass, (0, 0, s))
                if ya > y0 + .3: mb.ridge((a, y0, z), (a, ya, z), .16, .2, 'roof_white', (0, 0, s))
            for y in frange(y0, 6, 2.6)[1:-1]:
                xs = [x for x in Xs if wv(x) + dy - .6 > y]
                if len(xs) > 1: mb.box(min(xs), max(xs), y - .05, y + .05, *sorted((z, z + s * .14)), 'roof_white', 'we')
        for z, s in ((-33.4, -1), (33.4, 1)):
            flank(z, s, -8.6, 0. if s < 0 else .5, X0 + 1, 82, 'glass')
            for a in frange(X0 + 1, 82, 10.1)[:-1]:
                mb.box(a + .02, a + 10.06, PY, -8.6, *sorted((z - s * .5, z + s * .25)), 'roof_white', 'b'); mb.box(a + 1.2, a + 8.8, -12.4, -10.4, *sorted((z + s * .25, z + s * .3)), 'glass_dark', 'n' if s > 0 else 's')
        for z, s, d in ((-11.3, -1, 1.7), (11.3, 1, 1.7)):
            for a, b in zip(frange(X0 + 2, 84, 5), frange(X0 + 2, 84, 5)[1:]): mb.face_to([(a, wv(a), z), (b, wv(b), z), (b, wv(b) + d - .5, z), (a, wv(a) + d - .5, z)], 'glass_dark', (0, 0, s))
        # front wall: glazing, solid name panel, entrance box
        for z0, z1 in ((-13.5, 33.2),):
            yt = lambda z: wv(80.5) - .9 + (0 if z < -11.3 else 1.7 if z < 11.3 else .5)
            Zf = [-13.5, -11.3, *frange(-11.3, 11.3, 2.26)[1:], *frange(11.3, 33.2, 2.19)[1:]]
            for a, b in zip(Zf, Zf[1:]): m = (a + b) / 2; mb.face_to([(80.5, PY, a), (80.5, PY, b), (80.5, yt(m), b), (80.5, yt(m), a)], 'glass', (1, 0, 0)); mb.box(80.5, 80.75, PY, yt(m), a - .06, a + .06, 'roof_white', 'tbw')
            for y in (-11.6, -9.0): mb.box(80.5, 80.7, y, y + .12, -13.5, 33.2, 'roof_white', 'wns')
        mb.cbox(80, 86.4, PY, -8.2, -33.6, -14.2, .08, 'roof_white', 'b'); mb.face_to([(80.4, -8.2, -33), (80.4, -8.2, -13.5), (80.4, wv(80.5) - .9, -13.5), (80.4, wv(80.5) - .9, -33)], 'glass_dark', (1, 0, 0))
        mb.box(80.4, 86.6, -10.9, -10.4, -8.5, 8.5, 'roof_white', 'w'); mb.box(80.4, 86.6, PY, -10.9, -8.5, -7.9, 'roof_white', 'wb'); mb.box(80.4, 86.6, PY, -10.9, 7.9, 8.5, 'roof_white', 'wb'); mb.box(81, 86.2, -10.96, -10.9, -7, 7, 'light_warm', 't')
        for z in frange(-30, 30, 10): mb.box(X0 + 4, 79, -9.0, -8.85, z - .15, z + .15, 'light_warm', 't')
        # interior: upper floor bridge to the concourse, escalator bank
        mb.slab((X0, 62), (-33, 33), CONC - .5, CONC, 'floor', 'roof_white', holes=[(44, 58, -8, 8)], step=12); escalator(mb, -5, -3.9, PY, CONC, 0, 0.1) if False else None
        # podium, broad steps, ramp
        mb.slab((X0, 96), (-37, 37), GROUND - .3, PY, 'floor', 'concrete', 'concrete', step=9.5, faces='ts')
        for i in range(8): y = PY - (i + 1) * .195; mb.box(96 + i * .42, 96 + (i + 1) * .42, GROUND, y, -33, 20, 'floor' if i % 2 else 'platform_edge', 'bw')
        for z in (-33, -15, 2, 20): mb.beam((95.9, PY + .95, z), (99.4, GF + .95, z), .07, .07, 'steel'); mb.beam((95.9, PY, z), (95.9, PY + .95, z), .06, .06, 'steel'); mb.beam((99.4, GF, z), (99.4, GF + .95, z), .06, .06, 'steel')
        for k, (z, xa, xb, ya, yb) in enumerate(((23, 96, 112, PY, -15.1), (27, 112, 96, -15.1, GF))):
            mb.extrude([(xa, GROUND, z), (xa, ya, z), (xb, yb, z), (xb, GROUND, z)], (0, 0, 3.2), 'concrete', True, True); balustrade(mb, [(xa, z + .1), (xb, z + .1)], (ya + yb) / 2, 1.1, 4)
        for z in (-36.8, 36.8): balustrade(mb, [(X0 + 2, z), (95.6, z)], PY, 1.1, 5)
        return mb

    def sides(self, st):
        side = MB(); self.facade(side); st.place('facade_side', side, [(0, 0, 0, 0), (0, 0, 0, 180)], group='facade'); st.place('entrance_hall', self.hall(), group='facade', angle=40)

    def site(self, st):
        f, lamps = forecourt(self.court); st.place('forecourt', f, [(self.court['shift'], 0, 0, 0), (0, 0, 0, 180)], group='site', angle=80)
        g = MB(); rng = np.random.default_rng(9); hole = [(21.4, 97, -40, 40)]
        g.slab((21.4, 87.4), (-225, 225), GROUND - .3, GF - .05, 'foliage', 'concrete', 'platform_edge', holes=[(21.4, 87.4, -44, 44)], step=33, faces='ts'); g.slab((21.4, 87.4), (-44, 44), GROUND - .3, GF - .02, 'concrete_dark', 'concrete', 'concrete', step=33, faces='ts')
        for i in range(26): z = rng.uniform(52, 215) * (1 if i % 2 else -1); clump(g, (rng.uniform(30, 82), GF + 1.2, z), rng.uniform(2.2, 4.2), rng, squash=.75)     # mangrove
        st.place('mangrove', g, group='site', angle=80); return lamps

    def lod1(self, mb):
        X = [21.8, 18, 10.5, 2]; lod1_common(mb, [(-x, self.prof(x)) for x in X] + [(x, self.prof(x)) for x in X[::-1]]); wv = self.wave
        for z0, z1, dy, xr in self.STRIPS:
            Xs = frange(22, xr, 7.5)
            for a, b in zip(Xs, Xs[1:]):
                q = [(a, wv(a) + dy, z0), (a, wv(a) + dy, z1), (b, wv(b) + dy, z1), (b, wv(b) + dy, z0)]; mb.face_to(q, 'roof_metal', (0, 1, 0)); mb.face_to([(x, y - 1, z) for x, y, z in q], 'roof_white', (0, -1, 0))
                for z, s in ((z0, -1), (z1, 1)): mb.face_to([(a, wv(a) + dy, z), (b, wv(b) + dy, z), (b, wv(b) + dy - 1, z), (a, wv(a) + dy - 1, z)], 'roof_white', (0, 0, s)); abs(z) > 30 and b < 84 and mb.face_to([(a, -14, z * .98), (b, -14, z * .98), (b, wv(b) + dy - .8, z * .98), (a, wv(a) + dy - .8, z * .98)], 'glass_dark', (0, 0, s))
            mb.face_to([(xr, wv(xr) + dy, z0), (xr, wv(xr) + dy, z1), (xr, wv(xr) + dy - 1.2, z1), (xr, wv(xr) + dy - 1.2, z0)], 'roof_white', (1, 0, 0))
            for z in (z0 + 5.4, z1 - 5.4):
                k = V((xr - 5, -10, z)); mb.beam((xr - 5, -14.3, z), k, .9, .9, 'roof_white', sides=5)
                for s in (-1, 1): mb.beam(k, V((xr - 5, wv(xr - 5) + dy - 1, z + s * 3.6)), .7, .7, 'roof_white', sides=4)
        mb.face_to([(80.5, -14, -33), (80.5, -14, 33), (80.5, -5, 33), (80.5, -5, -33)], 'glass_dark', (1, 0, 0)); mb.box(21, 96, -16.2, self.PY, -37, 37, 'floor', 'b')
        mb.slab((80, 146), (-225, 225), GROUND - .3, GF - .1, 'concrete_dark', 'concrete', step=80, faces='t')


class BKC(Design):
    """Mumbai BKC, underground. Rail at 0, ground at +25: diaphragm-wall box, six platform faces, concourse and service
    levels, cut open along +X as a section, with the cloud-and-diamond pavilion on the plaza above."""
    accent = (.86, .86, .85); G = 25.; W = 32.; CUT = 24.6
    PLATS = [(-31., -23.1), (-15.05, -4.0), (4.0, 15.05), (23.1, 31.)]; TR = (-21.33, -16.83, -2.25, 2.25, 16.83, 21.33)
    names = [((22.2, 28.2, 0.), 12, 1.6)]
    hero = ((112, 33, -92), (2, 14.5, 2), 48); platcam = ((6.9, PLAT + 1.7, -34), (7.6, PLAT + 2.3, 40), 66)
    CONC, SERV, ROOF = 9.2, 16.4, 23.0

    def module(self, kind):
        """41.5 m of box. The +X side is open: slabs show their cut edge."""
        mb = MB(); h = MOD / 2; z = (-h, h); W = self.W; C1, S1, R1 = self.CONC, self.SERV, self.ROOF
        hole = [(s * 9.5 - 2.2, s * 9.5 + 2.2, -5, 11) for s in (-1, 1)] if kind == 'A' else []; void = [(-12, 12, -13, 13)] if kind == 'V' else []; up = [(-3, 3, -9, 9)] if kind == 'A' else []
        mb.box(-W - 1.2, -W, -3, 25, *z, 'concrete', 'nsw')                                          # far diaphragm wall
        for q in frange(-h, h, 6.9): mb.box(-W, -W + .06, -1.5, 24, q - .06, q + .06, 'concrete_dark', 'wns')
        mb.box(-W, W, -3., -1.6, *z, 'concrete', 'tns'); mb.slab((-W, W), z, -1.6, DECK, 'concrete_dark', 'concrete', step=16, faces='ts')
        for (y, t, hs, st, bot) in ((C1, 1., hole + void, 10.7, 'roof_white'), (S1, .9, void + up, 10.7, 'roof_white'), (R1, 1.4, void + up, 10.7, 'concrete')): mb.slab((-W, W), z, y - t, y, 'floor' if y != R1 else 'concrete', bot, 'concrete', holes=hs, step=st)
        for fz in FRAMES:
            for x in (-19.08, -9.5, 9.5, 19.08):
                if abs(x) == 9.5 and kind == 'A' and -6 < fz < 11: continue
                rr = .75 if abs(x) < 10 else .55
                if abs(x) < 10: mb.tube([(x, PLAT, fz), (x, C1 - 1, fz)], rr, 12, 'roof_white', False)
                else: mb.column(x, fz, DECK, C1 - 1, .9, 1.5, .12)
                if not (kind == 'V' and abs(x) < 12 and abs(fz) < 13): mb.column(x, fz, C1, S1 - .9, 1.1, 1.1, .16, 'roof_white'); mb.column(x, fz, S1, R1 - 1.4, 1.1, 1.1, .1)
        for a, b in self.PLATS:                                                                     # platforms
            mb.slab((a, b), z, PLAT - .3, PLAT, 'floor', 'concrete', step=5.6, faces='t')
            for e, s in ((a, 1), (b, -1)):
                if abs(e) > 30: continue
                X = lambda p, q: tuple(sorted((e + s * p, e + s * q)))
                mb.box(*X(0, .6), PLAT - .3, PLAT + .006, *z, 'platform_edge', 'nsb'); mb.box(*X(.5, .7), DECK, PLAT - .3, *z, 'concrete_dark', 'btns'); mb.box(*X(1.3, 1.65), PLAT, PLAT + .016, *z, 'steel_painted_yellow', 'bns')
                for q in (-h + 3.6, -h + 14, 6.2, 16.6):                                              # screen panels between doors
                    mb.box(*X(.26, .42), PLAT, PLAT + .5, q - 3.4, q + 3.4, 'roof_white', 'b'); mb.box(*X(.3, .38), PLAT + .5, PLAT + 1.2, q - 3.4, q + 3.4, 'glass', 'btns'); mb.box(*X(.26, .42), PLAT + 1.2, PLAT + 1.3, q - 3.4, q + 3.4, 'steel', 'ns')
            c = (a + b) / 2
            for x in ((c - 2.6, c + 2.6) if b - a > 9 else (c,)): mb.box(x - .16, x + .16, 6.9, 7.02, -h, h, 'light_cool', 'tns'); mb.box(x - .22, x + .22, 7.02, 7.2, -h, h, 'steel', 'bns')
            # wave ceiling over the platforms
            if b - a > 9: mb.grid(lambda u, v: (lerp(a + .6, b - .6, u), 7.62 + .3 * math.sin(v * math.pi * 6 + u * 2.4) * math.sin(math.pi * u), lerp(-h, h, v)), 5, 16, 'roof_white', True, flip=False) if kind != 'A' else None
        for x in self.TR:                                                                           # slab track
            mb.extrude([(x - 1.3, DECK, -h), (x + 1.3, DECK, -h), (x + 1.2, -.24, -h), (x - 1.2, -.24, -h)], (0, 0, MOD), 'concrete', False, False)
            for s in (-.7525, .7525): mb.box(x + s - .036, x + s + .036, -.24, 0, *z, 'steel', 'bns')
        if kind == 'A':
            for s in (-1, 1):
                x = s * 9.5; stairs(mb, x - 2.1, x - .1, PLAT, C1, -5, 9.5, 34); escalator(mb, x + .05, x + 1.05, PLAT, C1, -5, 9); escalator(mb, x + 1.1, x + 2.1, PLAT, C1, -5, 9)
                balustrade(mb, [(x - 2.2, 11), (x - 2.2, -5), (x + 2.2, -5), (x + 2.2, 11)], C1)
            stairs(mb, -2.8, -.6, C1, S1, -9, 5, 30); escalator(mb, -.4, .7, C1, S1, -9, 4.4); escalator(mb, .9, 2., C1, S1, -9, 4.4)
            stairs(mb, -2.8, -.6, S1, R1, 5, -8, 28); escalator(mb, -.4, .7, S1, R1, 5, -7.4); escalator(mb, .9, 2., S1, R1, 5, -7.4)
            balustrade(mb, [(-3, 9), (-3, -9), (3, -9), (3, 9)], S1)
        if kind == 'V':
            for y in (C1, S1): balustrade(mb, [(-12, -13), (12, -13), (12, 13), (-12, 13), (-12, -13)], y, 1.1, 4)
        for q in ((-26, -14, 3), (14, 26, 3)) if kind != 'V' else ():                               # concourse rooms and gate lines
            for zz in (-14, 14): mb.box(q[0], q[1], C1, C1 + 3.4, zz - 5, zz + 5, 'roof_white', 'b'); f = q[0] if q[0] > 0 else q[1]; s = -1 if q[0] > 0 else 1; mb.box(*sorted((f, f + s * .12)), C1 + .4, C1 + 2.4, zz - 4.4, zz + 4.4, 'light_warm', 'w' if s > 0 else 'e'); mb.box(q[0] + 1, q[1] - 1, C1 + 2.55, C1 + 3.2, zz - 5.1, zz + 5.1, 'sign_blue', 'tbwe'); q[0] > 0 and mb.box(q[1], q[1] + .1, C1 + .4, C1 + 2.6, zz - 4.4, zz + 4.4, 'light_warm', 'w')
        if kind == 'C':
            for x in frange(-11, 11, 1.1): mb.box(x - .12, x + .12, C1, C1 + 1., -1, 1, 'train_grey', 'b')
            for x in (-24, -8, 8, 24): mb.cbox(x - 3, x + 3, S1, S1 + 3.2, -9, 9, .1, 'steel', 'b'); mb.tube([(x, S1 + 3.2, 0), (x, S1 + 4.2, 0), (x, S1 + 4.6, 9), (x, S1 + 4.6, h)], .5, 8, 'steel', False)
        for y, m, xs in ((S1 - 1., 'light_warm', (-28, -14, 14, 28)), (R1 - 1.5, 'light_cool', (-16, 16))):
            for x in xs: mb.box(x - .16, x + .16, y - .02, y + .06, -h + .5, h - .5, m, 'tns')
        for y0, y1 in ((-3, DECK), (C1 - 1, C1), (S1 - .9, S1), (R1 - 1.4, R1)): mb.box(W, W + .12, y0, y1, *z, 'concrete_dark', 'wtbns')  # poche: cut faces picked out
        for y in (C1, S1): mb.face([(W - .3, y + .06, -h), (W - .3, y + .06, h), (W - .3, y + 1.1, h), (W - .3, y + 1.1, -h)], 'glass'); mb.box(W - .35, W - .25, y + 1.08, y + 1.15, *z, 'steel', 'ns')
        return mb

    def head(self, portal):
        """End wall of the box; the +Z end carries the tunnel mouths."""
        mb = MB(); W = self.W
        mb.box(-W - 1.2, W, 8.2, 25, 0, 1.2, 'concrete', 's'); mb.box(-W - 1.2, W, -3, 8.2, 0, 1.2, 'concrete', 's') if not portal else None
        if portal:                                                                                  # one 12.1 m wide mouth for the running lines, stub walls for the rest
            N = 18; R = 6.6; arc = [(R * math.cos(math.pi * k / N), 1.2 + R * math.sin(math.pi * k / N)) for k in range(N + 1)]
            for (a, b), (c, d) in zip(arc, arc[1:]): mb.face_to([(a, b, 0), (c, d, 0), (c, 8.2, 0), (a, 8.2, 0)], 'concrete', (0, 0, -1)); mb.face_to([(a, b, 0), (c, d, 0), (c, d, 16), (a, b, 16)], 'concrete', (-a, 2 - b, 0))
            for s in (-1, 1): mb.box(*sorted((s * R, s * (W + (1.2 if s < 0 else 0)))), -3, 8.2, 0, 1.2, 'concrete', 's'); mb.box(*sorted((s * R, s * (R + .3))), DECK, 1.2, 0, 16, 'concrete', 'sn'); mb.box(*sorted((s * (R - .12), s * R)), 2.6, 2.7, 0, 16, 'light_warm', 'sn')
            mb.box(-R, R, -1.6, DECK, 0, 16, 'concrete_dark', 'ns'); mb.box(-R, R, DECK, 8, 15.9, 16, 'rubber', 's')
            for x in (-2.25, 2.25):
                mb.box(x - 1.25, x + 1.25, DECK, -.24, 0, 16, 'concrete', 'bns')
                for s in (-.7525, .7525): mb.box(x + s - .036, x + s + .036, -.24, 0, 0, 16, 'steel', 'bns')
        else:
            for x in self.TR: mb.box(x - 1.4, x + 1.4, DECK, 1.0, -1.6, -.0, 'steel_painted_red', ''); mb.box(x - .9, x - .5, .5, .8, -1.66, -1.6, 'light_red', 's'); mb.box(x + .5, x + .9, .5, .8, -1.66, -1.6, 'light_red', 's')
        return mb

    def ground(self):
        """City surface, soil section and planting."""
        mb = MB(); G = self.G; W = self.W; rng = np.random.default_rng(3); L = 236.
        mb.slab((-96, 33.4), (-L, L), G - .6, G, 'floor', 'concrete', 'platform_edge', holes=[(-13, 13, -14, 14), (-60, -44, -L, L)], step=15, faces='ts')
        mb.slab((-60, -44), (-L, L), G - .6, G - .12, 'concrete_dark', 'concrete', step=40, faces='t')
        for z in frange(-L + 4, L - 8, 9): mb.box(-52.1, -51.9, G - .12, G - .11, z, z + 4, 'roof_white', 'bwens')
        for a, b in ((-40, -36), (-90, -64)):
            for z in frange(-L + 6, L - 6, 38)[:-1]: mb.box(a, b, G, G + .18, z + 2, z + 36, 'foliage', 'b')
        mb.box(-96, -W - 1.2, -9, G - .6, -L, L, 'soil', 'tbe'); mb.box(-96, W + 1.4, -9, -3, -L, L, 'soil', 'tb')
        for s in (-1, 1): mb.box(-W - 1.2, W + 1.4, -3, G - .6, *sorted((s * 208.7, s * L)), 'soil', 'tb')
        for i, y in enumerate((17.5, 11, 3.5)):                                                     # strata lines on the cut soil
            for s in (-1, 1): mb.box(-W, W + 1.46, y, y + .5 + .2 * i, *sorted((s * 209.2, s * L)), 'concrete' if i % 2 else 'wood', 'tbwns')
        for s in (-1, 1): mb.box(W + 1.2, W + 1.4, G - 2, G, *sorted((s * 24, s * L)), 'concrete', 'tb')
        balustrade(mb, [(33.1, -L + 2), (33.1, L - 2)], G, 1.1, 7)
        for i in range(24): z = lerp(-215, 215, i / 23); x = (-38, -70, -84)[i % 3]; tree(mb, x + rng.uniform(-1, 1), z, G, 7.5, seed=i + 90)
        for i, z in enumerate((-150, -96, 96, 150)): mb.cbox(-6, 6, G, G + 4.6, z - 4, z + 4, .15, 'roof_white', 'b'); [mb.box(6, 6.14, G + .8 + k * .55, G + 1.1 + k * .55, z - 3.4, z + 3.4, 'steel', 'w') for k in range(6)]  # vent shafts
        for i in range(9): car(mb, -48 if i % 2 else -56, -190 + i * 44, 0 if i % 2 else 180, ('train_white', 'train_grey', 'steel_painted_red', 'steel_painted_blue')[i % 4], G - .12)
        for i, z in enumerate((-170, -120, -70, 70, 120, 170)):
            mb.cbox(16, 24, G, G + .5, z - 9, z + 9, .08, 'concrete', 'b'); mb.cbox(16.3, 23.7, G + .45, G + 1., z - 8.7, z + 8.7, .2, 'foliage', 'b'); tree(mb, 20, z + 3, G + .4, 5.5, seed=i + 40)
        for z in frange(-190, 190, 47): lamp(mb, -42.5, z, G)
        return mb

    def pavilion(self):
        """Rounded glass hall under strands of faceted beads; underside swells like a cloud base over raking columns."""
        mb = MB(); G = self.G; A, B, R = 20., 30., 7.; y0, y1 = G + 5.6, G + 11.2
        def plan(t):                                                                                 # rounded rectangle, t in metres along the perimeter
            segs = [('l', (A, -B + R), (A, B - R)), ('c', (A - R, B - R), 0), ('l', (A - R, B), (-A + R, B)), ('c', (-A + R, B - R), 90), ('l', (-A, B - R), (-A, -B + R)), ('c', (-A + R, -B + R), 180), ('l', (-A + R, -B), (A - R, -B)), ('c', (A - R, -B + R), 270)]
            for k, p, q in segs:
                l = math.dist(p, q) if k == 'l' else R * math.pi / 2
                if t <= l + 1e-6:
                    if k == 'l': d = ((q[0] - p[0]) / l, (q[1] - p[1]) / l); return (p[0] + d[0] * t, p[1] + d[1] * t), (d[1], -d[0])
                    w = math.radians(q) + t / R; return (p[0] + R * math.cos(w), p[1] + R * math.sin(w)), (math.cos(w), math.sin(w))
                t -= l
            return (A, -B + R), (1, 0)
        per = 2 * (2 * A - 2 * R + 2 * B - 2 * R) + 2 * math.pi * R; n = int(per / 1.28)
        cloud = lambda x, z: 1.5 * math.sin(x * .16 + .6) * math.sin(z * .12 + .4) + .8 * math.sin(z * .27 - x * .1)
        rng = np.random.default_rng(5); octa = ((1, 0, 0), (0, 0, 1), (-1, 0, 0), (0, 0, -1))
        for i in range(n):
            (x, z), (nx, nz) = plan(i * per / n); lowest = y0 - .4 + cloud(x, z); rot = math.atan2(nz, nx)
            for j in range(6):
                y = y1 - .55 - j * 1.12
                if y < lowest: break
                r = .66; o = .25 * math.sin(j * 1.1 + i * .13); c = V((x + nx * o, y, z + nz * o)); tw = rot + (.4 if (i + j) % 2 else -.15); cs, sn = math.cos(tw), math.sin(tw)
                k = mb.add([c + V((0, r * .92, 0)), c - V((0, r * .92, 0))] + [c + V((r * (a * cs - b * sn), 0, r * (a * sn + b * cs))) for a, _, b in octa])
                for a in range(4): b = (a + 1) % 4; mb.idx((k, k + 2 + b, k + 2 + a), 'accent'); mb.idx((k + 1, k + 2 + a, k + 2 + b), 'accent')
        ring = [plan(i * per / 56)[0] for i in range(56)]; ins = lambda p, d: (p[0] * (1 - d / A), p[1] * (1 - d / B))
        mb.face_to([(*ins(p, .5), y1)[:1] + (y1 - .1,) + ins(p, .5)[1:] for p in ring], 'roof_white', (0, 1, 0))
        for p, q in zip(ring, ring[1:] + ring[:1]):
            a, b = ins(p, .7), ins(q, .7); m = V((a[0], 0, a[1])); mb.face_to([(a[0], G + 5.2 + cloud(*a) * .5, a[1]), (b[0], G + 5.2 + cloud(*b) * .5, b[1]), (b[0], y1 - .1, b[1]), (a[0], y1 - .1, a[1])], 'steel', m)
            a, b = ins(p, 2.6), ins(q, 2.6); mb.face_to([(a[0], G, a[1]), (b[0], G, b[1]), (b[0], G + 7.4, b[1]), (a[0], G + 7.4, a[1])], 'glass', m); mb.box(a[0] - .06, a[0] + .06, G, G + 7, a[1] - .06, a[1] + .06, 'steel', 'tb')
        def soff(u, v): x, z = lerp(-A + 1.6, A - 1.6, u), lerp(-B + 1.6, B - 1.6, v); k = max(0, (abs(x) - A + R) ** 2 + (abs(z) - B + R) ** 2 - R * R * .7) if abs(x) > A - R and abs(z) > B - R else 0; f = 1 - .02 * k; return (x * f, G + 6.0 + .75 * cloud(x, z), z * f)
        mb.grid(soff, 14, 20, 'roof_white', True, flip=False)
        for sx in (-1, 1):                                                                          # clusters of raking columns
            for cz in (-20, -7, 7, 20):
                for k in range(3): w = 2.1 * k + cz; p = V((sx * 15 + .5 * math.cos(w), G, cz + .5 * math.sin(w))); q = V((sx * 15 + 1.9 * math.cos(w + .9), 0, cz + 1.9 * math.sin(w + .9))); q.y = G + 6.1 + .75 * cloud(q.x, q.z); mb.tube([p, q], .2, 7, 'steel', False)
        for z0, z1 in ((-26, -15), (15, 26)):                                                       # stone portals and gates
            mb.box(16.6, 17.8, G, G + 3.6, z0, z1, 'concrete', 'b'); mb.box(17.8, 17.9, G + .3, G + 3., z0 + .8, z1 - .8, 'light_warm', 'w')
        for z in frange(-11, 11, 3.6): mb.box(17., 18.2, G, G + 3.2, z - .9, z + .9, 'steel', 'b')
        mb.box(16.8, 19.2, G + 3.2, G + 3.5, -12.5, 12.5, 'steel', ''); balustrade(mb, [(-13, -14), (13, -14), (13, 14), (-13, 14), (-13, -14)], G, 1.1, 5)
        for x in (-9, 0, 9): mb.box(x - .1, x + .1, G + 4.3, G + 4.4, -22, 22, 'light_warm', '')
        return mb

    def build(self, st):
        ZC = [(i - 4.5) * MOD for i in range(10)]; lay = 'CACAVVACAC'
        for k in 'ACV':
            at = [(0, 0, z, 0) for z, t in zip(ZC, lay) if t == k]; st.place(f'box_{k.lower()}', self.module(k), at, rep=len(at) // 2, group='structure')
        st.place('head_tunnel', self.head(True), [(0, 0, 207.5, 0)], group='structure'); st.place('head_wall', self.head(False), [(0, 0, -208.7, 0)], group='structure')
        st.place('surface', self.ground(), group='site', angle=80); st.place('pavilion', self.pavilion(), group='facade', angle=40)
        at = [(x, PLAT, z, 0) for x in (-9.5, 9.5) for z in ZC[1::2] + ZC[4:6]]; st.place('seats', seats(), [(x + 2.8, y, z + 15.5, 0) for x, y, z, _ in at], group='platform')
        nb = [(x, PLAT, z, 0) for x in (-27, -9.5, 9.5, 27) for z in (ZC[0], ZC[2], ZC[4], ZC[7], ZC[9])]; st.place('name_board', name_board(), nb, rep=7, group='platform')
        for i, (x, y, z, _) in enumerate(nb):
            for s, t in ((1, 'a'), (-1, 'b')): st.empty(f'sign_board_{i:02d}{t}', (x, y + 2.575, z + s * .07), (0, 0, s), w=3.36, h=1.03, kind='name')
        hs = [(x, PLAT + 2.9, z, 0) for x in (-9.5, 9.5) for z in (-170, -100, -40, 40, 100, 170)]; st.place('hang_sign', hang_sign(), hs, group='platform')
        for i, (x, y, z, _) in enumerate(hs):
            for s, t in ((1, 'a'), (-1, 'b')): st.empty(f'sign_way_{i:02d}{t}', (x - s * .45, y + .25, z + s * .13), (0, 0, s), w=1.8, h=.36, kind='wayfinding')
        for i, z in enumerate(frange(-197, 197, 20.75)):
            for x, t in ((-27, 'a'), (-9.5, 'b'), (9.5, 'c'), (27, 'd')): st.empty(f'light_platform_{t}{i:02d}', (x, 6.8, z), kind='platform')
        for i, z in enumerate(ZC): st.empty(f'light_concourse_{i:02d}', (0, 14.8, z), kind='concourse')
        for i, z in enumerate((-18, 0, 18)): st.empty(f'light_pavilion_{i}', (0, 29., z), kind='pavilion')
        for i, z in enumerate(frange(-190, 190, 47)): st.empty(f'light_street_{i:02d}', (-42.5, 33.4, z), kind='street')
        for k, (p, w, hh) in enumerate(self.names): st.empty(f'sign_facade_e{k}', p, (1, 0, 0), w=w, h=hh, kind='facade'); st.empty(f'sign_facade_w{k}', (-p[0], p[1], p[2]), (-1, 0, 0), w=w, h=hh, kind='facade')
        st.camera('cam_hero', *self.hero); st.camera('cam_platform', *self.platcam)
        l1 = MB(); self.lod1(l1); st.place('lod1_mass', l1, lod=st.lod1)

    def lod1(self, mb):
        G, W, h = self.G, self.W, 207.5
        for a, b in zip(frange(-h, h, 41.5), frange(-h, h, 41.5)[1:]):
            for y, t in ((DECK, 2.2), (self.CONC, 1.), (self.SERV, .9), (self.ROOF, 1.4)): mb.box(-W, W, y - t, y, a, b, 'concrete', 'ns')
            for x in (-9.5, 9.5, 19): mb.box(x - .6, x + .6, DECK, 22, a - .6, a + .6, 'roof_white', 'tb')
            for x in (-9.5, 9.5): mb.box(x - 5.5, x + 5.5, DECK, PLAT, a, b, 'floor', 'bns'); mb.box(x - .4, x + .4, 6.9, 7, a, b, 'light_cool', 'ns'); mb.box(x - .4, x + .4, 15.2, 15.3, a, b, 'light_warm', 'ns')
        mb.box(-W - 1.2, -W, -3, G, -h, h, 'concrete', 'w'); mb.box(-W, W, -3, G, -h - 1.2, -h, 'concrete', ''); mb.box(-W, W, -3, G, h, h + 1.2, 'concrete', '')
        mb.slab((-96, 33.4), (-236, 236), G - .6, G, 'floor', 'concrete', 'platform_edge', step=60, faces='ts'); mb.box(-60, -44, G, G + .04, -236, 236, 'concrete_dark', 'bns'); mb.box(-96, -W - 1.2, -9, G - .6, -236, 236, 'soil', 'tb')
        for s in (-1, 1): mb.box(-W, W + 1.4, -9, G - .6, *sorted((s * 209, s * 236)), 'soil', 'tb')
        mb.box(-96, W + 1.4, -9, -3, -236, 236, 'soil', 'tb')
        mb.box(-17, 17, G, G + 6, -27, 27, 'glass_dark', 'tb')
        for j in range(4):
            y = G + 5.4 + j * 1.45; o = .5 if j % 2 else 0; mb.cbox(-20 - o, 20 + o, y, y + 1.3, -30 - o, 30 + o, .6, 'accent')


DESIGNS = {'bkc': BKC, 'thane': Thane, 'virar': Virar, 'boisar': Boisar, 'vapi': Vapi, 'bilimora': Bilimora, 'surat': Surat,
           'bharuch': Bharuch, 'anand': Anand, 'vadodara': Vadodara, 'ahmedabad': Ahmedabad, 'sabarmati': Sabarmati}


def build(sid):
    d = DESIGNS[sid](); K.MATS['accent'] = (d.accent, .12 if sid == 'surat' else .4, .55 if sid == 'surat' else 0, 1, 0)
    st = Station(sid); (d.build if hasattr(d, 'build') else lambda s: common(s, d))(st)
    st.bake(ground=None if sid == 'bkc' else GROUND); st.export()


if __name__ == '__main__':
    ids = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for sid in (list(DESIGNS) if ids == ['all'] else ids): build(sid)
