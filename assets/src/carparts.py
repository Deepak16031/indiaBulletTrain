"""LINE 508 - things that stand in more than one of the coaches car_dining, car_stage and car_tail, and the test of their floor plans.
Every builder takes a Part and a place at(x, height above the floor, z). Few triangles: what is small gets seven sides."""
import collections
import lounge as L
from carkit import *
from lounge import cush, cyl, at, text, disc, flat, bead, garland, glass, samosa, plate, leaf, lantern, pouf, seat, table, block, runner, lathe, tube, curve, box, bx, ell, lamp, unit, vault, RIBS, WINZ, quad, pbox
V3 = lambda *c: np.asarray(c, float)
def clear_floor(p, z0, z1):
    """Takes away the boards under tiles or a lawn of the full width."""
    for i, (V, N, T, M) in enumerate(zip(p.V, p.N, p.T, p.M)):
        if not p.names[M[0]].startswith('plank'): continue
        b = T.min(); Z = V[T - b][:, :, 2]; k = ~((Z.min(1) > z0 - .01) & (Z.max(1) < z1)); p.T[i], p.M[i] = T[k], M[k]
        if len(T[k]): W = np.array(V, float); z = W[:, 2]; n = (z > z0) & (z < z1); W[n, 2] = np.where(z[n] - z0 < z1 - z[n], z0, z1); p.V[i] = W           # boards that reach into it end at its edge
    keep = [i for i, t in enumerate(p.T) if len(t)]; p.V, p.N, p.T, p.M, p.K = ([L_[i] for i in keep] for L_ in (p.V, p.N, p.T, p.M, p.K))
def rod(p, a, b, r, mat, seg=6): tube(p, [a, b], r, mat, seg, caps=False)
def hang(p, x, z, y, mat='ink', r=.006): rod(p, (x, y, z), (x, vault(x) - .01, z), r, mat, 4)
def dots(p, c, r, n, rr, mat, y=0., a0=0.):
    for i in range(n): a = a0 + 2*PI*i/n; bead(p, V3(*c) + [r*cos(a), y, r*sin(a)], rr, mat, 5, 3)
def petal(p, c, r0, r1, w, n, mat, y=0., off=0., R=None):
    """A flat rosette: n petals that look up (or along R's y)."""
    q = Part()
    for i in range(n):
        a = 2*PI*(i + off)/n; e, t = V3(cos(a), 0, sin(a)), V3(-sin(a), 0, cos(a)); k = [(r0, 0), (r0 + (r1 - r0)*.4, .85), (r0 + (r1 - r0)*.7, 1), (r1, 0)]; flat(q, [e*d + t*s*w for d, s in k] + [e*d - t*s*w for d, s in k[-2:0:-1]], mat)
    p.merge(q, T4(V3(*c) + (V3(0, y, 0) if R is None else R @ V3(0, y, 0)), R))
def bunting(p, a, b, sag, n, cols, h=.15, w=None):
    """Small flags on a string, seen from both sides."""
    a, b = V3(*a), V3(*b); f = lambda t: a + (b - a)*t - [0, sag*4*t*(1 - t), 0]; tube(p, [f(i/10) for i in range(11)], .005, 'ink', 3, caps=False); d = unit(b - a); w = w or np.linalg.norm(b - a)/n*.72; nn = unit(np.cross(d, [0, 1, 0]))
    for i in range(n):
        c = f((i + .5)/n); V = [c - d*w/2, c + d*w/2, c - [0, h, 0]]
        for s in (1, -1): p.raw(V, [nn*s]*3, [(0, 1, 2) if np.cross(V[1] - V[0], V[2] - V[0]) @ nn*s > 0 else (0, 2, 1)], cols[i % len(cols)])
def bulbs(p, a, b, sag, n, r=.030, every=3, pw=.5, mats=('bulb',), seg=(8, 5)):
    """A string of lights. Every third one lights the room."""
    a, b = V3(*a), V3(*b); f = lambda t: a + (b - a)*t - [0, sag*4*t*(1 - t), 0]; tube(p, [f(i/8) for i in range(9)], .006, 'ink', 3, caps=False)
    for i in range(n): c = f((i + .5)/n) - [0, .03, 0]; bead(p, c, r, mats[i % len(mats)], *seg); (lamp(c - [0, .05, 0], (0, -1, 0), pw) if i % every == every//2 else None)
def signboard(p, s, z, w, x=0., y=3.88):
    """The yellow station board of the Adda, black letters on both sides."""
    box(p, (x, y, z), (w, .30, .05), 'yellow', .02)
    for e in (1, -1): text(p, s, (x, y, z + e*.028), Q.facing((0, 0, e)), .18, 'ink')
    for q in (-w*.38, w*.38): rod(p, (x + q, y + .15, z), (x + q, vault(x + q) - .01, z), .012, 'ink', 5)
def pendant(p, x, y, z, r, mat, pw=1.5, lamp_='lamp', seg=14, tall=1.):
    """A shade over the table, lit from within."""
    lathe(p, [(0, r), (.5*r*tall, r*.93), (1.5*r*tall, r*.55), (2.1*r*tall, r*.18), (2.25*r*tall, 0)], (x, y, z), 'Y', mat, seg, 50); q = Part(); lathe(q, [(0, r*.94), (.004, 0)], (0, 0, 0), 'Y', lamp_, seg, 50); p.merge(q, T4((x, y + .02, z), np.diag([1, -1, 1]))); lathe(p, [(-.012, r*1.01), (.012, r*1.01)], (x, y, z), 'Y', 'brass', seg, 50); hang(p, x, z, y + 2.25*r*tall); lamp((x, y - .05, z), (0, -1, 0), pw)
def tiffin(p, c, r=.075, n=3, band='coral', handle=True, mat='steel'):
    c = V3(*c); h = r*.82
    for i in range(n): lathe(p, [(0, r*.96), (h*.82, r), (h*.86, r*1.06), (h, r*1.06)], c + [0, i*h, 0], 'Y', mat, 10, 45); lathe(p, [(h*.24, r*1.03), (h*.56, r*1.03)], c + [0, i*h, 0], 'Y', band, 10, 45)
    t = n*h; lathe(p, [(0, r*1.05), (.016, r*.96), (.028, r*.3), (.045, r*.22), (.05, 0)], c + [0, t, 0], 'Y', mat, 10, 45)
    if handle: tube(p, [c + [r*1.10, .02, 0], c + [r*1.10, t + .03, 0], c + [r*.6, t + .10, 0], c + [-r*.6, t + .10, 0], c + [-r*1.10, t + .03, 0], c + [-r*1.10, .02, 0]], .007, 'steel', 4, caps=False)
    return t + .10
def barni(p, c, r=.09, top='chilli', body='cream', seg=9):
    """A pickle jar of glazed clay: brown shoulders, a cloth tied over the lid."""
    c = V3(*c); lathe(p, [(0, r*.86), (r*.2, r), (r*1.35, r)], c, 'Y', body, seg, 50); lathe(p, [(r*1.35, r), (r*1.75, r*.86), (r*1.95, r*.62), (r*2.05, r*.62)], c, 'Y', 'glaze', seg, 50); lathe(p, [(r*1.98, r*.86), (r*2.26, r*.70), (r*2.38, 0)], c, 'Y', top, seg, 50); return r*2.4
def spicejar(p, c, r, h, mat, lid='brass', seg=7): c = V3(*c); lathe(p, [(0, r), (h*.84, r)], c, 'Y', mat, seg, 70); lathe(p, [(h*.82, r*1.04), (h, r*.95), (h*1.03, 0)], c, 'Y', lid, seg, 70)
def bowl(p, c, r, h, mat, fill, seg=10, heap=0.): c = V3(*c); lathe(p, [(0, r*.55), (h*.5, r*.9), (h, r), (h*.9, r*.9)], c, 'Y', mat, seg, 50); lathe(p, [(h*.82, r*.92), (h*.82 + heap*.7, r*.5), (h*.82 + heap, 0)], c, 'Y', fill, seg, 60)
def pot(p, c, r, mat, lid=None, seg=14):
    """A round-bellied cooking pot."""
    c = V3(*c); lathe(p, [(0, r*.6), (r*.35, r), (r*.8, r*.98), (r*1.05, r*.74), (r*1.12, r*.80), (r*1.16, r*.80)] + ([] if lid else [(r*1.10, r*.72), (r*.95, 0)]), c, 'Y', mat, seg, 50)
    if lid: lathe(p, [(r*1.13, r*.82), (r*1.28, r*.45), (r*1.32, r*.10), (r*1.44, r*.10), (r*1.46, 0)], c, 'Y', lid, seg, 50)
def paws(p, c, yaw, k=1., coat='fur', dark='fur_d', cat=False):
    """A dog (or a cat) asleep, rolled up: a ring of body, the head on the paws, the tail round it."""
    q = Part(); ell(q, (-.02, .075, -.01), (.215, .115, .165), coat, nu=14, nv=8, v0=-.6); ell(q, (-.03, .102, -.02), (.155, .100, .118), dark, nu=12, nv=5, v0=.25)       # the back, with a saddle of darker fur
    hx, hz = .175, .125; ell(q, (hx, .090, hz), (.090, .082, .086), coat, nu=12, nv=7); m = (hx + (.070 if cat else .085), .062, hz + .045); ell(q, m, (.036, .030, .036) if cat else (.056, .038, .044), 'cream', R=ry(-25), nu=9, nv=5); bead(q, V3(*m) + ([.032, .010, .012] if cat else [.050, .014, .020]), .011 if cat else .017, 'ink', 6, 4)
    for s in (1, -1):
        if cat: q.poly([(hx - .03, .150, hz + s*.055 - .030), (hx + .035, .150, hz + s*.055 - .015), (hx - .010, .150, hz + s*.055 + .032), (hx - .005, .225, hz + s*.060)], [(1, 0, 3), (2, 1, 3), (0, 2, 3)], coat, 20)
        else: ell(q, (hx - .030, .120, hz + s*.080), (.050, .020, .034), dark, nu=8, nv=4, R=rx(s*42) @ rz(12))
        bx(q, (hx + .080 - .012*(s > 0), .102, hz + .012 + s*.040), (.006, .006, .030), 'ink', ry(-24))
    tube(q, curve([(-.215, .06, .03), (-.21, .045, .13), (-.10, .040, .19), (.03, .036, .20)], 7), [.032, .032, .030, .028, .026, .022, .018, .010], dark, 6); ell(q, (.12, .026, .215), (.085, .026, .028), 'cream', nu=8, nv=5, R=ry(-12)); p.merge(q, T4(V3(*c), ry(math.degrees(yaw)) @ np.diag([k, k, k])))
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
def rugrect(p, x0, z0, x1, z1, bands, y=.006, step=.6):
    """A woven rug: bands = [(width, material)] from both ends towards the middle; the last one fills what is left. Stripes run across the coach."""
    a, b = max(z0, z1), min(z0, z1); w = x1 - x0; n = max(2, round(w/.5))
    def strip_(za, zb, m): quad(p, (x0, F + y, zb), (0, 0, za - zb), (w, 0, 0), m, max(1, round((za - zb)/step)), n)
    for h, m in bands[:-1]: strip_(a, a - h, m); strip_(b + h, b, m); a -= h; b += h
    strip_(a, b, bands[-1][1])
def fringe(p, x0, x1, z, s, mat='rug_c', y=.004):
    for x in np.arange(x0 + .04, x1, .095): quad(p, (x - .012, F + y, min(z, z + s*.07)), (0, 0, .07), (.024, 0, 0), mat)
def diamonds(p, x0, x1, z, n, r, mats, y=.010, k=1.5):
    for i in range(n): x = x0 + (x1 - x0)*(i + .5)/n; flat(p, [(x - r, F + y, z), (x, F + y, z - r*k), (x + r, F + y, z), (x, F + y, z + r*k)], mats[i % len(mats)])
def wallplate(p, e, x, y, r, mats, n=10):
    """A painted plate on an end wall, x as in endmat."""
    q = Part(); R = rx(-90); lathe(q, [(-.043, 0), (-.040, r*.62), (-.055, r*.98), (0, r*.8)], (x, y, 0), 'Z', mats[0], 20, 30); disc(q, (x, y, -.0565), r, mats[1], 20, r*.90, R); disc(q, (x, y, -.0475), r*.60, mats[1], 20, r*.54, R); petal(q, (x, y, -.0475), 0, r*.46, r*.10, 8, mats[2], 0, 0, R); disc(q, (x, y, -.0505), r*.13, mats[1], 10, 0, R)
    for i in range(n): a = 2*PI*i/n; disc(q, (x + r*.78*cos(a), y + r*.78*sin(a), -.054), r*.065, mats[2 + i % 2] if len(mats) > 3 else mats[2], 6, 0, R)
    p.merge(q, endmat(e))

# ------------------------------------------------------------------ does the plan agree with the model, and can one get everywhere?
WAY = .5; LEAVES_ = []                                                    # half the width that the way from door to door must have; (x, z, r) where leaves hang into the room and give way
def check(bvh):
    bad = []; down = lambda x, z, y=2.7: (lambda h: h[0].y - F if h[0] is not None else -9)(bvh.ray_cast(Vector((x, y, z)), Vector((0, -1, 0)))); inside = lambda x, z, m=0.: any(a - m < x < c + m and b - m < z < d + m for a, b, c, d in BLOCKS); n = 0; S = L.SPOTS
    for i, s in enumerate(SEATS):
        h = down(s['x'], s['z'], F + 1.0)
        if abs(h - s['h']) > .035: bad.append(f'seat {i} {s["kind"]} ({s["x"]}, {s["z"]}): top at {h:.3f}, plan says {s["h"]}')
        if down(*s['front'], F + 1.) > .05 or inside(*s['front']): bad.append(f'seat {i}: front {s["front"]} is not free')
    for i, a in enumerate(SEATS):
        for j, b in enumerate(SEATS[:i]):
            if math.hypot(a['x'] - b['x'], a['z'] - b['z']) < .52: bad.append(f'seats {j} and {i} are too close')
    for t in TABLES:
        h = max(down(t['x'] + a*t['r']*.9, t['z'] + b*t['r']*.9, F + 1.2) for a, b in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)))
        if h < t['y'] - F - .01 or h > t['y'] - F + .36: bad.append(f'table {t}: {h:.3f}')
    for x in np.arange(-2.1, 2.11, .05):
        for z in np.arange(-11.65, 11.66, .05):
            h = down(x, z, F + 1.35)
            if h > .06 and not inside(x, z, .03) and not (h > .2 and any(math.hypot(x - a, z - b) < c for a, b, c in PLANTS + LEAVES_)): n += 1; bad.append(f'({x:.2f}, {z:.2f}) is {h:.2f} high but not in a block') if n < 9 else None
    G = .05; X, Z = np.arange(-2.3 + G/2, 2.3, G), np.arange(-11.9 + G/2, 11.9, G)
    def reach(body, x, z):
        ok = np.ones((len(X), len(Z)), bool); ok &= (np.abs(X)[:, None] < HW - body) & (np.abs(Z)[None] < (11.9 if body > .3 else 11.9 - body))
        for a, b, c, d in BLOCKS: ex, ez = np.maximum(np.maximum(a - X, X - c), 0)[:, None], np.maximum(np.maximum(b - Z, Z - d), 0)[None]; ok &= np.hypot(ex, ez) > body - 1e-6 if body > .3 else np.maximum(ex, ez) > body
        i, j = int(np.argmin(abs(X - x))), int(np.argmin(abs(Z - z))); seen = np.zeros_like(ok); q = collections.deque([(i, j)] if ok[i, j] else []); seen[i, j] = ok[i, j]
        while q:
            i, j = q.popleft()
            for a, b in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
                if 0 <= a < len(X) and 0 <= b < len(Z) and ok[a, b] and not seen[a, b]: seen[a, b] = True; q.append((a, b))
        return lambda x, z: bool(seen[int(np.argmin(abs(X - x))), int(np.argmin(abs(Z - z)))]), seen
    end = 1 if ID[0] < 7 else 0
    if end and not reach(WAY, 0, 11.6)[0](0, -11.6): bad.append(f'no way {2*WAY} m wide from door to door')
    r, seen = reach(.21, 0, 11.4)
    for i, s in enumerate(SEATS):
        if not r(*s['front']): bad.append(f'seat {i}: one cannot walk to {s["front"]}')
    for k, (x, z, *_) in S.items():
        if inside(x, z, .21) or down(x, z, F + 1.35) > .06 or not r(x, z): bad.append(f'spot {k} is not free')
    for e in ((1, -1) if end else (1,)):
        if any(b[0] < .7 and b[2] > -.7 and max(b[1]*e, b[3]*e) > 10.7 for b in BLOCKS): bad.append(f'something stands before the door {e}')
    print(f'check: {len(SEATS)} seats, {len(TABLES)} tables, {len(BLOCKS)} blocks, free floor {seen.mean()*len(X)*len(Z)*G*G:.0f} m2:', 'all agree with the model' if not bad else '\n  ' + '\n  '.join(bad)); return not bad
_bake = L.bake
def doubles():
    """Takes away triangles that fall together once corners are rounded to a tenth of a millimetre, as on export: Blender may crash on them."""
    for n in Q.NODES:
        if n['kind'] != 'static': continue
        v, nn, t, m = n['arr']; k = np.concatenate([np.round(v/1e-4), np.round(nn*400)], 1).astype(np.int64); _, u = np.unique(k, axis=0, return_inverse=True); u = np.asarray(u).ravel()[t]; s = np.sort(u, 1); flat_ = (s[:, 0] == s[:, 1]) | (s[:, 1] == s[:, 2]); _, first, cnt = np.unique(s, axis=0, return_index=True, return_counts=True); two = first[cnt > 1]
        for w, what in ((np.nonzero(flat_)[0], 'empty'), (two, 'double')):
            if len(w): print(f'  {n["name"]}: {len(w)} {what} triangles:', ', '.join(f'{n["part"].names[m[i]]} {np.round(v[t[i][0]], 2).tolist()}' for i in w[:4]))
        k = np.ones(len(t), bool); k[flat_] = False; k[np.setdiff1d(np.nonzero(~flat_)[0], first)] = False; n['arr'] = (v, nn, t[k], m[k])
def bake():
    r = _bake(); check(r[1]); doubles(); return r
L.bake = bake
