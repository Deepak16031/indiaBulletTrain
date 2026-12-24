"""Life layer data: buildings (real OSM footprints + settlements inferred from satellite colour), streets, rail, power lines, landmarks.
One file per 4 km of chainage: public/data/life/c###.json = header + base64(deflate(planar, delta coded arrays)). usage: 05_life.py [workers] [chunk,chunk..]
Run life_extract.py (OSM within 3.3 km) and life_built.py (built-up model) first."""
import sys, base64, zlib, heapq, collections
from multiprocessing import Pool
from life_built import *
from shapely.geometry import LineString, box
from shapely import STRtree
OUTD = f'{OUT}/data/life'; LINE = json.load(open(f'{OUT}/data/line.json')); STN = [(q['s'], q['id']) for q in LINE['stations']]
Q = .25; KEEP = 14.; ST_S, ST_W = 230., 75.
_f = np.arange(0, LS[-1], 1.); FS_, KF = _f, cKDTree(np.stack([np.interp(_f, LS, LX), np.interp(_f, LS, LZ)], 1)) # centreline every metre
GAP = (np.array(LINE['y']) - np.array(LINE['g'])) / 100
RW = {0: 15, 1: 11.5, 2: 9, 3: 8, 4: 6.5, 5: 6.5, 6: 4.6, 7: 4.6, 8: 3, 9: 3.6}  # carriageway width by class when lanes are not tagged
HOUSE, TILE, SHANTY, FLATS, TOWER, SHED, OFFICE, CIVIC, TEMPLE = range(9)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
osm = water = WT = model = None
def init():
    global osm, water, WT, model
    if osm is None: osm = pickle.load(open(f'{CACHE}/life_ready.pkl', 'rb')); water = pickle.load(open(f'{CACHE}/water.pkl', 'rb')); WT = STRtree(water); model = pickle.load(open(f'{CACHE}/life_built.pkl', 'rb'))

# ---------- network preparation (whole line, once)
def width(r):
    c = r['c']; n = r['lanes']
    if n and c < 8: return min(max(n * (3.6 if c < 2 else 3.3) + (3.2 if c == 0 else 1.6 if c == 1 else .6), 4.5), 24)
    return RW[c] * (1.45 if c in (1, 2, 3) and not r['one'] else 1)
def prepare():
    """Deck heights: bridges get clearance, their approaches ramp down at 4.5 % along the network; capped so that nothing reaches the high-speed viaduct."""
    o = pickle.load(open(f'{CACHE}/life_osm.pkl', 'rb')); wat = pickle.load(open(f'{CACHE}/water.pkl', 'rb')); T = STRtree(wat); R = [r for r in o['roads'] if not r['tn'] and len(r['g']) > 1]
    for r in R:
        if r['rev']: r['g'], r['n'], r['one'] = r['g'][::-1], r['n'][::-1], True
    seed, G = {}, collections.defaultdict(list)
    for r in R:
        r['w'] = width(r); ln = np.hypot(*np.diff(r['g'], axis=0).T); r['len'] = ln.sum()
        if r['c'] < 8:
            for a, b, d in zip(r['n'], r['n'][1:], ln): G[a].append((b, d)); G[b].append((a, d))
        if r['br']:
            r['wet'] = len(T.query(LineString(r['g']), predicate='intersects')) > 0; h = 2.2 if r['wet'] else (6.8 if r['c'] < 6 else 4.5) if r['len'] > 14 else 1
            for n in r['n']: seed[n] = max(seed.get(n, 0), h)
    off, hp = {}, [(-h, n) for n, h in seed.items()]; heapq.heapify(hp)
    while hp:
        h, n = heapq.heappop(hp); h = -h
        if off.get(n, 0) >= h: continue
        off[n] = h
        for m, d in G[n]:
            v = h - d * .045
            if v > .15 and v > off.get(m, 0): heapq.heappush(hp, (-v, m))
    for r in R:
        d, i = KT.query(r['g']); r['s'] = LS[i]; r['d'] = d; cap = np.maximum(GAP[i] - 9.5, 0) + .045 * np.maximum(d - 14, 0); cap = np.where(GAP[i] < -8, 99, cap); r['h'] = np.minimum([off.get(n, 0) if r['c'] < 8 else 0 for n in r['n']], cap)
    o['roads'] = merge(R)
    for r in o['rail']: d, i = KT.query(r['g']); r['s'], r['d'] = LS[i], d; r['h'] = np.full(len(d), .7 if r['br'] else 0.); r['wet'] = r['br']
    pickle.dump(o, open(f'{CACHE}/life_ready.pkl', 'wb')); print('network ready', len(R), '->', len(o['roads']), 'ways', len(seed), 'bridge nodes')
def merge(R):
    """Join ways of one carriageway end to end, so that traffic runs without breaks."""
    key = lambda r: (r['c'], r['one'], r['br'], round(r['w'])); st = collections.defaultdict(list); deg = collections.Counter()
    for r in R: st[r['n'][0]].append(r); deg[r['n'][0]] += 1; deg[r['n'][-1]] += 1
    used, out = set(), []; ends = {(r['n'][-1], key(r)) for r in R}
    for r in sorted(R, key=lambda r: (r['n'][0], key(r)) in ends): # start at chain heads
        if id(r) in used: continue
        used.add(id(r)); q = dict(r); tot = r['len']
        while not q['br'] and tot < 9000:
            nx = [m for m in st[q['n'][-1]] if id(m) not in used and key(m) == key(q)]
            if not nx or (deg[q['n'][-1]] > 2 and q['c'] > 5): break
            u = q['g'][-1] - q['g'][-2]; f = lambda m: float(np.dot(u, m['g'][1] - m['g'][0]) / (np.hypot(*u) * np.hypot(*(m['g'][1] - m['g'][0])) + 1e-9)); m = max(nx, key=f)
            if f(m) < .7: break
            used.add(id(m)); tot += m['len']; q['n'] = q['n'] + m['n'][1:]
            for k in ('g', 's', 'd', 'h'): q[k] = np.concatenate([q[k], m[k][1:]])
        q['len'] = tot; out.append(q)
    return out

# ---------- geometry helpers
def obb(p):
    """Minimum-area rectangle: centre, width, depth, angle of the width axis."""
    e = np.diff(np.vstack([p, p[:1]]), axis=0); L_ = np.hypot(*e.T); best = None
    for a in np.unique(np.round(np.arctan2(e[L_ > .5, 1], e[L_ > .5, 0]) % (np.pi / 2), 3)):
        c, s = np.cos(a), np.sin(a); u, v = p @ [c, s], p @ [-s, c]; A = np.ptp(u) * np.ptp(v)
        if best is None or A < best[0]: mu, mv = (u.max() + u.min()) / 2, (v.max() + v.min()) / 2; best = (A, mu * c - mv * s, mu * s + mv * c, np.ptp(u), np.ptp(v), a)
    return best
area = lambda p: .5 * abs(np.dot(p[:, 0], np.roll(p[:, 1], 1)) - np.dot(p[:, 1], np.roll(p[:, 0], 1)))
def rects(p):
    """One box if the footprint fills it, otherwise up to four boxes cut greedily from a raster of the footprint."""
    b = obb(p)
    if b is None: return []
    A, cx, cz, w, d, a = b; ar = area(p)
    if ar < 12: return []
    if ar / A > .8 or ar < 160 or max(w, d) > 390: return [(cx, cz, w * np.sqrt(ar / A) if ar / A < .8 else w, d * np.sqrt(ar / A) if ar / A < .8 else d, a)]
    c, s = np.cos(a), np.sin(a); g = max(max(w, d) / 28, 1.5); nx, nz = max(2, int(round(w / g))), max(2, int(round(d / g))); q = p - [cx, cz]; u, v = q @ [c, s] + w / 2, q @ [-s, c] + d / 2
    im = Image.new('L', (nx * 4, nz * 4)); ImageDraw.Draw(im).polygon([(x / w * nx * 4, y / d * nz * 4) for x, y in zip(u, v)], fill=255); m = np.asarray(im.resize((nx, nz), Image.BOX)) > 127; out = []
    for _ in range(4):
        H = np.zeros(nx, int); top = (0,)
        for j in range(nz):
            H = np.where(m[j], H + 1, 0)
            for i in range(nx):
                h = H[i]
                for k in range(i, -1, -1):
                    if H[k] == 0: break
                    h = min(h, H[k]); S = h * (i - k + 1)
                    if S > top[0]: top = (S, k, j - h + 1, i + 1, j + 1)
        if top[0] * w / nx * d / nz < max(30, .08 * ar): break
        _, x0, y0, x1, y1 = top; m = m.copy(); m[y0:y1, x0:x1] = False; mx, my = (x0 + x1) / 2 / nx * w - w / 2, (y0 + y1) / 2 / nz * d - d / 2
        out.append((cx + mx * c - my * s, cz + mx * s + my * c, (x1 - x0) * w / nx, (y1 - y0) * d / nz, a))
    return out
def simplify(g, h, tol):
    k = np.zeros(len(g), bool); k[0] = k[-1] = True; st = [(0, len(g) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        d = g[b] - g[a]; n = np.hypot(*d) + 1e-9; q = g[a + 1:b] - g[a]; t = np.clip(q @ d / n / n, 0, 1); e = np.maximum(np.hypot(*(q - t[:, None] * d).T), np.abs(h[a + 1:b] - h[a] - t * (h[b] - h[a])) * 4); i = e.argmax()
        if e[i] > tol: k[a + 1 + i] = True; st += [(a, a + 1 + i), (a + 1 + i, b)]
    return k
class Packer:
    def __init__(s): s.sec, s.buf = {}, []; s.n = 0
    def add(s, name, a, delta=False):
        """u8 as is; u16 split in low and high byte planes, optionally delta coded (wraps mod 65536)."""
        a = np.asarray(a)
        if a.dtype != np.uint8:
            a = a.astype(np.int64)
            if delta: a = (np.diff(a, prepend=0) + 32768) % 65536 - 32768
            a = ((a << 1) ^ (a >> 63)) & 65535 if delta else a & 65535; b = np.concatenate([(a & 255), (a >> 8)]).astype(np.uint8); t = 'd' if delta else 'w'
        else: b = a; t = 'b'
        s.sec[name] = [t, s.n, len(a)]; s.buf.append(b.tobytes()); s.n += len(b)
    def out(s): return s.sec, base64.b64encode(zlib.compress(b''.join(s.buf), 9)).decode()
def morton(x, z):
    r = np.zeros(len(x), np.int64)
    for b in range(11): r |= (((x.astype(int) >> (5 + b)) & 1) << (2 * b)) | (((z.astype(int) >> (5 + b)) & 1) << (2 * b + 1))
    return r

# ---------- one chunk
def city(s): # how high the place builds: (flats share, tower share, max floors)
    k = s / 1000
    if k < 22: return .42, .16, 26
    if k < 45: return .42, .13, 24
    if k < 72: return .40, .05, 17
    if k < 240: return .16, .0, 8
    if k < 300: return .30, .05, 14
    if k < 380: return .16, .0, 8
    if k < 415: return .26, .03, 12
    if k < 470: return .15, .0, 8
    return .32, .04, 14
def chunk(c):
    init(); rng = np.random.default_rng(508 + c); fr = frame(c); x0, z0, x1, z1 = fr; f = fields(fr, osm); cx, cz = round((x0 + x1) / 2), round((z0 + z1) / 2); s0, s1 = c * CH, (c + 1) * CH
    p = predict(f, model); g = gaussian_filter; l = f['l']; kon = c * CH < 2e5
    con = g(l, 1.5) - g(np.minimum(l, np.percentile(l, 85)), 35); sd = g(f['sd'], 1.5)
    v = ((con - .045) / .02).clip(0, 1) * ((sd - .018) / .01).clip(0, 1) * ((.03 - f['grn']) / .02).clip(0, 1) * (((.13 if kon else .17) - f['red']) / .04).clip(0, 1); v = ss(.12, .5, g(v, 1.2)) * (.45 if kon else 1)
    dens = np.maximum(v, ss(.35, .8, p) * ((.085 - f['grn']) / .06).clip(.0, 1)); own = (f['s'] >= s0) & (f['s'] < s1) & (f['d'] < REACH); urban = ss(.12, .5, f['night']) * ss(.12, .6, g(dens, 25))
    P2 = 2.; sh = (int((z1 - z0) / P2), int((x1 - x0) / P2)); inb = lambda q, m=0: q[:, 0].max() > x0 - m and q[:, 0].min() < x1 + m and q[:, 1].max() > z0 - m and q[:, 1].min() < z1 + m
    roads = [r for r in osm['roads'] if inb(r['g'])]; rail = [r for r in osm['rail'] if inb(r['g']) and not r['tn'] and not (r['t'] == 'subway' and not r['br'] and r['svc'] == '')]
    wet = [water[i] for i in WT.query(box(*fr))]; occ = draw(sh, x0, z0, P2, [w.exterior.coords for w in wet], [(r['g'], r['w'] + 2.5) for r in roads] + [(r['g'], 9) for r in rail]).copy()
    for w in wet:
        for h in w.interiors: occ[draw(sh, x0, z0, P2, [h.coords]) > 0] = 0
    ln = np.stack([LX, LZ], 1)[(LS > s0 - 6000) & (LS < s1 + 6000)]; occ |= draw(sh, x0, z0, P2, lines=[(ln, 2 * KEEP + 4)])
    for q, _ in STN:
        m = (LS >= q - ST_S) & (LS <= q + ST_S); g_ = np.stack([LX, LZ], 1)[m]
        if inb(g_, 200): occ |= draw(sh, x0, z0, P2, lines=[(g_, 2 * ST_W + 4)])
    lu = lambda ks: draw(l.shape, x0, z0, PX, [a[1] for a in osm['land'] if a[0] in ks and inb(a[1])]) > 0
    ind, com = lu(('industrial',)), lu(('commercial', 'retail')); noo = lu(('salt_pond', 'wetland', 'aerodrome', 'runway', 'pitch', 'railway', 'park', 'golf_course', 'quarry', 'mud', 'military')); dens = np.where(noo, 0, dens)
    B = []  # x z w d angle h type real
    def pts(x, z, w, d, a, m=0.):
        nu, nv = int(w / 1.9) + 2, int(d / 1.9) + 2; u, v_ = np.meshgrid(np.linspace(-w / 2 - m, w / 2 + m, nu), np.linspace(-d / 2 - m, d / 2 + m, nv)); co, si = np.cos(a), np.sin(a)
        return ((z + u * si + v_ * co - z0) / P2).astype(int).ravel(), ((x + u * co - v_ * si - x0) / P2).astype(int).ravel()
    def clash(x, z, w, d): # railway keep-out with true distances
        r = np.hypot(w, d) / 2; dd, i = KT.query((x, z)); return dd, LS[i], r
    pix = lambda x, z: (min(max(int((z - z0) / PX), 0), l.shape[0] - 1), min(max(int((x - x0) / PX), 0), l.shape[1] - 1))
    dropped = 0; reals = [b for b in osm['bld'] if x0 < b[3][0, 0] < x1 and z0 < b[3][0, 1] < z1]; mapped = np.zeros(l.shape, 'f4'); FS, TS, MX = city(s0 + 2000)
    for b, lv, ht, poly, name, k in reals:
        poly = poly[:-1] if len(poly) > 3 and np.allclose(poly[0], poly[-1]) else poly
        if len(poly) < 3: continue
        i, j = pix(*poly.mean(0)); mapped[i, j] += 1
        if not own[i, j]: 
            for x, z, w, d, a in rects(poly):
                zi, xi = pts(x, z, w, d, a, .8); m = (zi >= 0) & (zi < sh[0]) & (xi >= 0) & (xi < sh[1]); occ[zi[m], xi[m]] = 1
            continue
        A = area(poly); U = urban[i, j]; r = rng.random(); hh = float(ht) if ht.replace('.', '', 1).isdigit() else 0; big = A > 900
        T = {'apartments': FLATS, 'house': HOUSE, 'residential': FLATS if A > 220 else HOUSE, 'commercial': OFFICE, 'retail': OFFICE, 'office': OFFICE, 'hotel': OFFICE, 'warehouse': SHED, 'industrial': SHED, 'depot': SHED, 'hangar': SHED, 'roof': SHED, 'school': CIVIC, 'college': CIVIC, 'hospital': CIVIC, 'public': CIVIC, 'train_station': CIVIC, 'temple': TEMPLE, 'hut': SHANTY, 'shed': SHANTY}.get(b)
        if T is None: T = (SHED if big or r < .8 else OFFICE) if ind[i, j] and A > 120 else SHANTY if A < 42 and U > .35 and r < .75 else TILE if A < 160 and U < .3 and r < (.6 if kon else .25) else HOUSE if A < 190 else FLATS if A < 900 or r < .5 else CIVIC if r < .75 else OFFICE
        fl = lv or (hh / 3.1 if hh else 0)
        if not fl:
            fl = {HOUSE: 1 + (r < .25 + .5 * U) + (r < .5 * U) + (r < .15 * U), TILE: 1, SHANTY: 1 + (r < .25), SHED: 2 + r, OFFICE: 2 + int(r * (2 + 5 * U)), CIVIC: 2 + int(r * 2.5), TEMPLE: 2, FLATS: 3 + int(r * 3 + U * 3 * rng.random())}[T]
            if T == FLATS and A > 230 and U > .3 and rng.random() < FS + .15: fl = 5 + rng.random() * (MX * .5 - 3)
            if T == FLATS and 280 < A < 1500 and U > .35 and rng.random() < TS * 1.6: fl = MX * (.55 + .45 * rng.random())
        if T == FLATS and fl > 11: T = TOWER
        H_ = hh or (4.2 + 2.5 * fl if T == SHED else fl * 3.1 + (.9 if T != TILE else 0)); R_ = rects(poly); ok = False
        for x, z, w, d, a in R_:
            dd, sq, rr = clash(x, z, w, d); zi, xi = pts(x, z, w, d, a, .8); m = (zi >= 0) & (zi < sh[0]) & (xi >= 0) & (xi < sh[1])
            q = np.stack([x0 + (xi + .5) * P2, z0 + (zi + .5) * P2], 1)
            if dd < rr + KEEP + 3 and KT.query(q)[0].min() < KEEP + 1.5: dropped += 1; continue
            if any(abs(sq - t) < ST_S + rr and dd < ST_W + rr for t, _ in STN): dropped += 1; continue
            occ[zi[m], xi[m]] = 1; B.append((x, z, w, d, a, min(H_, 125), T, 1)); ok = True
    nreal = len(B); cover = g(mapped, 6) * 1e4 / PX / PX * 1.; built_cov = np.clip(1 - cover / (np.maximum(dens, .05) * 7.5), 0, 1)  # share of the built texture OSM leaves unmapped (about 7.5 buildings/ha when complete)
    want_ = dens * built_cov
    # streets: frontage lots, then block interiors
    seg = []; key = []
    for r in roads:
        if r['c'] in (0, 5): continue
        d = np.diff(r['g'], axis=0); n = np.hypot(*d.T)
        for a, dv, ln_ in zip(r['g'][:-1], d, n):
            if ln_ > 5: seg.append((a, dv / ln_, ln_, r['w'], r['c']))
    if seg: SM = np.concatenate([[a + u * t for t in np.arange(0, ln_, 20)] for a, u, ln_, w, k in seg]); SA = np.concatenate([[np.arctan2(u[1], u[0])] * len(np.arange(0, ln_, 20)) for a, u, ln_, w, k in seg]); ST = cKDTree(SM)
    def pick(U, i, j, near):
        """(w, d, floors, type) of one plausible building for the density of the place."""
        r, q = rng.random(), rng.random(); far = 1 + .75 * ss(600, 2400, f['d'][i, j]) + (.25 * (not near))
        if ind[i, j]: w, d = rng.uniform(16, 42), rng.uniform(24, 75); return (w, d, 1.2 + 2 * r, SHED) if q < .85 else (rng.uniform(12, 22), rng.uniform(10, 16), 2 + int(3 * r), OFFICE)
        if U < .22: 
            t = TILE if q < (.55 if kon else .22) else SHANTY if q > .93 else HOUSE; w, d = rng.uniform(6, 10.5), rng.uniform(7, 13); return w * far ** .5, d * far ** .5, 1 + (r < .28 and t == HOUSE), t
        if q < FS * U * .62: 
            if rng.random() < TS / FS: return rng.uniform(17, 26), rng.uniform(15, 22), MX * rng.uniform(.5, 1), TOWER
            return rng.uniform(14, 26) * far ** .4, rng.uniform(11, 17), 4 + int(r * r * (MX * .5 - 3)), FLATS
        if q > .93 and U > .5: return rng.uniform(5, 7) * far, rng.uniform(6, 8) * far, 1 + (r < .3), SHANTY
        if (q > .86 and near) or com[i, j]: return rng.uniform(9, 18) * far, rng.uniform(10, 16), 2 + int(r * (2 + 3 * U)), OFFICE
        return rng.uniform(6, 10.5) * far, rng.uniform(8, 14) * far ** .6, 1 + int(r * 1.6 + U * 2.2 * q), HOUSE
    def put(x, z, w, d, a, fl, T, m=.7):
        zi, xi = pts(x, z, w, d, a, m)
        if zi.min() < 0 or xi.min() < 0 or zi.max() >= sh[0] or xi.max() >= sh[1] or occ[zi, xi].any(): return False
        occ[zi, xi] = 1; B.append((x, z, w, d, a, (4.4 + 2.4 * fl if T == SHED else fl * 3.1 + (.9 if T != TILE else .2)), T, 0)); return True
    order = rng.permutation(len(seg))
    for k in order:
        a, u, ln_, rw, cl = seg[k]; an = np.arctan2(u[1], u[0]); nrm = np.array([-u[1], u[0]])
        for side in (1, -1):
            t = rng.uniform(0, 6)
            while t < ln_:
                q = a + u * t + nrm * side * (rw / 2 + 9); i, j = pix(*q)
                if not own[i, j] or want_[i, j] < .04 or rng.random() > want_[i, j] * 1.15: t += 9; continue
                U = urban[i, j]; w, d, fl, T = pick(U, i, j, True); sb = rw / 2 + 1.6 + (rng.uniform(4, 14) if cl < 4 else rng.uniform(.3, 2.5 + 4 * (1 - U)) + (4 if T in (FLATS, TOWER, SHED) else 0)); q = a + u * (t + w / 2) + nrm * side * (sb + d / 2)
                t += w + (rng.uniform(.6, 2.2) if U > .3 else rng.uniform(1.5, 8)) if put(q[0], q[1], w, d, an + (0 if side > 0 else 0) + rng.normal(0, .012 if U > .3 else .06), fl, T, .3) else 5
    # interiors: jittered grid turned to the nearest street, or to a slowly varying village grain
    ii, jj = np.nonzero(own & (want_ > .1)); far = 1 + .9 * ss(500, 2400, f['d'][ii, jj]); U = urban[ii, jj]; rate = want_[ii, jj] * (PX * PX) / (165 * far ** 1.5) * (1.7 + U) * np.where(ind[ii, jj], .22, 1); n = rng.poisson(rate * 1.25); ii, jj = np.repeat(ii, n), np.repeat(jj, n); o_ = rng.permutation(len(ii))
    if len(ii):
        X = x0 + (jj + rng.random(len(jj))) * PX; Z = z0 + (ii + rng.random(len(ii))) * PX; ang = np.sin(X / 700 + c) * .6 + np.cos(Z / 900) * .6
        if seg: sd_, si = ST.query(np.stack([X, Z], 1)); ang = np.where(sd_ < 160, SA[si], ang)
        for k in o_:
            i, j = ii[k], jj[k]; w, d, fl, T = pick(urban[i, j], i, j, False); put(X[k], Z[k], w, d, ang[k] + rng.normal(0, .03), fl, T, .9)
    B = np.array(B) if B else np.zeros((0, 8)); P = Packer(); o_ = np.argsort(morton(B[:, 0] - cx + 8192, B[:, 1] - cz + 8192), kind='stable'); B = B[o_]; sz = lambda v: np.clip(np.round(np.sqrt(v * 160)), 1, 255).astype('u1')
    ang = B[:, 4] % np.pi
    if len(B): # last gate, on the rounded values that ship: every wall point clear of the centreline and of the station boxes
        q8 = np.round(ang / np.pi * 256) / 256 * np.pi; w_, d_ = sz(B[:, 2]) ** 2. / 160, sz(B[:, 3]) ** 2. / 160; e = np.linspace(-.5, .5, 13); uv = np.array([(a, b) for a in e for b in (-.5, .5)] + [(b, a) for a in e for b in (-.5, .5)] + [(0, 0)]); ok = np.ones(len(B), bool)
        for i in np.nonzero(KT.query(B[:, :2])[0] < np.hypot(w_, d_) / 2 + ST_W + 25)[0]:
            u, v = uv[:, 0] * w_[i], uv[:, 1] * d_[i]; dd, k = KF.query(np.stack([B[i, 0] + u * np.cos(q8[i]) - v * np.sin(q8[i]), B[i, 1] + u * np.sin(q8[i]) + v * np.cos(q8[i])], 1)); ok[i] = dd.min() > KEEP + .4 and not any(((np.abs(FS_[k] - t) < ST_S + 1) & (dd < ST_W + 1)).any() for t, _ in STN)
        dropped += int((~ok).sum()); B, ang = B[ok], ang[ok]; nreal = int(B[:, 7].sum())
    P.add('bx', np.round((B[:, 0] - cx + 8192) / Q), True); P.add('bz', np.round((B[:, 1] - cz + 8192) / Q), True); P.add('bw', sz(B[:, 2])); P.add('bd', sz(B[:, 3])); P.add('ba', (np.round(ang / np.pi * 256).astype(int) & 255).astype('u1')); P.add('bh', np.clip(np.round(B[:, 5] * 2), 1, 255).astype('u1')); P.add('bt', (B[:, 6].astype(int) | (B[:, 7].astype(int) << 7)).astype('u1'))
    # ways: split where the owner chunk changes; bridges stay whole, owned by their middle
    def ways(R, tol, keep=lambda r: True):
        for r in R:
            if not keep(r): continue
            g_, h, s, d = r['g'], r['h'], r['s'], r['d']
            if r['br']: m = len(s) // 2; parts = [(0, len(s))] if s0 <= s[m] < s1 else []
            else:
                e = np.hypot(*np.diff(g_, axis=0).T)
                if (e > 260).any(): # densify, so that the split falls near the chunk border
                    t = np.concatenate([[0], np.cumsum(e)]); tt = np.unique(np.concatenate([t] + [np.linspace(a, b, int((b - a) // 200) + 2) for a, b in zip(t, t[1:]) if b - a > 260])); g_ = np.stack([np.interp(tt, t, g_[:, 0]), np.interp(tt, t, g_[:, 1])], 1); h = np.interp(tt, t, h); d, i = KT.query(g_); s = LS[i]
                m = (s >= s0) & (s < s1) & (d < REACH + 250); e = np.flatnonzero(np.diff(np.concatenate([[0], m.astype(int), [0]]))); parts = [(a, min(b + 1, len(s))) for a, b in zip(e[::2], e[1::2])]
            for a, b in parts:
                if b - a < 2: continue
                q, hq = g_[a:b], h[a:b]; k = simplify(q, hq, tol(r)); q, hq = q[k], hq[k]
                if np.abs(q - [cx, cz]).max() < 8190 and np.hypot(*np.diff(q, axis=0).T).sum() > 8: yield r, q, hq
    def pack(name, it, meta):
        it = list(it); P.add(name + 'n', np.array([len(q) for _, q, _ in it], int)); al = np.concatenate([q for _, q, _ in it]) if it else np.zeros((0, 2)); P.add(name + 'x', np.round((al[:, 0] - cx + 8192) / Q), True); P.add(name + 'z', np.round((al[:, 1] - cz + 8192) / Q), True)
        P.add(name + 'h', np.clip(np.round(np.concatenate([h for _, _, h in it]) * 10), 0, 255).astype('u1') if it else np.zeros(0, 'u1'))
        for k, fn in meta.items(): P.add(name + k, np.array([fn(r) for r, _, _ in it], 'u1'))
        return len(it), sum(np.hypot(*np.diff(q, axis=0).T).sum() for _, q, _ in it) / 1000
    order_ = sorted(roads, key=lambda r: -r['c'])
    dirt = lambda r: r['c'] == 8 or r['surf'] in ('unpaved', 'dirt', 'ground', 'earth', 'gravel', 'compacted', 'sand', 'mud')
    nr = pack('r', ways(order_, lambda r: .8 if r['c'] < 6 else 1.8, lambda r: r['c'] < 8 or r['len'] > 60), dict(c=lambda r: r['c'], w=lambda r: int(round(r['w'] * 10)), f=lambda r: r['one'] | r['br'] << 1 | bool(r.get('wet')) << 2 | dirt(r) << 3))
    nl = pack('l', ways(rail, lambda r: .4), dict(f=lambda r: (r['elec'] == 'contact_line') | r['br'] << 1 | (r['svc'] == '') << 2 | (r['t'] != 'rail') << 3))
    kv = lambda r: max([int(a) for a in r['v'].split(';') if a.isdigit()] or [66000]) / 1000; pw = []
    for r in osm['power']:
        if not inb(r['g']): continue
        d, i = KT.query(r['g']); s = LS[i]; m = (s >= s0) & (s < s1) & (d < REACH + 400); e = np.flatnonzero(np.diff(np.concatenate([[0], m.astype(int), [0]]))); h = np.full(len(d), {66: 23, 132: 29, 110: 28, 220: 36, 400: 48, 765: 60}.get(int(kv(r)), 27)).astype(float); side = np.sign((r['g'][:, 0] - LX[i]) * (LZ[np.minimum(i + 1, len(LZ) - 1)] - LZ[i]) - (r['g'][:, 1] - LZ[i]) * (LX[np.minimum(i + 1, len(LX) - 1)] - LX[i]))
        x_ = np.flatnonzero((side[1:] != side[:-1]) & (np.minimum(d[1:], d[:-1]) < 700)); h[np.unique(np.concatenate([x_, x_ + 1]).astype(int))] += np.maximum(0, 24 - h.min() + 16) if h[0] < 40 else 0  # clear the catenary where a line crosses
        h = np.where(d < 24, 0, h)  # height 0 = no tower, wires pass through
        for a, b in zip(e[::2], e[1::2]):
            b = min(b + 1, len(s))
            if b - a > 1 and np.abs(r['g'][a:b] - [cx, cz]).max() < 8190: pw.append((r, r['g'][a:b], h[a:b] / 10))
    pack('p', pw, dict(k=lambda r: min(int(kv(r) / 5), 255)))
    km = LINE['stations']; poi = [[k, round(x, 1), round(z, 1), h] for k, n_, x, z, h, pop in osm['pts'] if not k.startswith('place') and x0 < x < x1 and z0 < z < z1 and own[pix(x, z)] and clash(x, z, 6, 6)[0] > 26]
    for a in osm['land']: # salt pans: heaps along the bunds
        if a[0] == 'salt_pond' and inb(a[1]):
            q = a[1]; t = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); u = np.arange(12, t[-1], 55); poi += [['salt', round(float(x), 1), round(float(z), 1), 0] for x, z in zip(np.interp(u, t, q[:, 0]), np.interp(u, t, q[:, 1])) if own[pix(x, z)] and clash(x, z, 8, 8)[0] > 30][:120]
    # sparse city lights for high altitude: one per 70 m of settlement
    k = 7; dl = np.where(own, np.maximum(dens, np.minimum(cover / 6, 1)), 0); hz, hx = (dl.shape[0] // k) * k, (dl.shape[1] // k) * k; q = dl[:hz, :hx].reshape(hz // k, k, hx // k, k).mean((1, 3)); i, j = np.nonzero(q > .12); gl = [[int((x0 + (b + rng.random()) * k * PX - cx) / 4), int((z0 + (a + rng.random()) * k * PX - cz) / 4), int(q[a, b] * 9)] for a, b in zip(i, j)]
    if poi: dd, k = KF.query([q[1:3] for q in poi]); poi = [q for q, a, b in zip(poi, dd, FS_[k]) if a > 27 and not any(abs(b - t) < ST_S + 14 and a < ST_W + 14 for t, _ in STN)]
    sec, d = P.out(); inf = len(B) - nreal
    json.dump(dict(v=1, i=c, s=[s0, s1], x=cx, z=cz, q=Q, meta=dict(buildings_real=nreal, buildings_inferred=int(inf), real='OpenStreetMap footprints, heights tagged or estimated', inferred='placed by us where satellite colour reads as built-up and OSM has no buildings; bit 7 of bt = real', removed_for_railway=dropped, roads_km=round(nr[1], 1), rail_km=round(nl[1], 1)), sec=sec, poi=poi, d=d), open(f'{OUTD}/c{c:03d}.json', 'w'), separators=(',', ':'))
    return dict(c=c, real=nreal, inferred=int(inf), dropped=dropped, roads=nr, rail=nl, kb=os.path.getsize(f'{OUTD}/c{c:03d}.json') / 1000, glow=(cx, cz, gl), types=np.bincount(B[:, 6].astype(int), minlength=9).tolist() if len(B) else [0] * 9)
if __name__ == '__main__':
    os.makedirs(OUTD, exist_ok=True)
    if not os.path.exists(f'{CACHE}/life_ready.pkl') or '--net' in sys.argv: prepare()
    a = [v for v in sys.argv[1:] if v[0] != '-']; todo = [int(v) for v in a[1].split(',')] if len(a) > 1 else list(range(NC)); res = []
    with Pool(int(a[0]) if a else 6) as pool:
        for r in pool.imap_unordered(chunk, sorted(todo, key=lambda c: -(c < 20 or c > 118))): res.append(r); print(r['c'], 'real', r['real'], 'inferred', r['inferred'], 'dropped', r['dropped'], 'roads', r['roads'], f"{r['kb']:.0f} KB", flush=True)
    res.sort(key=lambda r: r['c']); tot = {k: sum(r[k] for r in res) for k in ('real', 'inferred', 'dropped', 'kb')}; print(tot, np.sum([r['types'] for r in res], 0))
    if len(todo) == NC:
        pts = [(cx + a * 4, cz + b * 4, w) for r in res for cx, cz, gl in [r['glow']] for a, b, w in gl]; g = np.array(pts); g = g[np.argsort(morton((g[:, 0] + 262144) / 16, (g[:, 1] + 262144) / 16))]; P = Packer(); P.add('x', (g[:, 0] + 131072) // 4, True); P.add('z', (g[:, 1] + 262144) // 8, True); P.add('w', g[:, 2].astype('u1')); sec, d = P.out()
        json.dump(dict(v=1, n=len(g), sec=sec, d=d), open(f'{OUTD}/glow.json', 'w'), separators=(',', ':')); json.dump(dict(chunk=CH, count=NC, reach=REACH, buildings_real=tot['real'], buildings_inferred=tot['inferred'], removed_for_railway=tot['dropped'], per_chunk=[[r['real'], r['inferred']] for r in res], source='OpenStreetMap contributors (ODbL), Sentinel-2 cloudless by EOX; inferred = procedural fill where imagery shows settlement and OSM has no footprints'), open(f'{OUTD}/index.json', 'w'), separators=(',', ':')); print('glow', len(g))
    # long through tracks, for the ordinary trains that run beside the line
    if '--rail' in sys.argv or len(todo) == NC:
        init(); R = [r for r in osm['rail'] if r['t'] == 'rail' and r['svc'] == '' and not r['tn'] and r['state'] == '']; adj = collections.defaultdict(list)
        for r in R: adj[r['n'][0]].append((r, 1)); adj[r['n'][-1]].append((r, -1))
        used, out = set(), []
        for r in sorted(R, key=lambda r: -np.hypot(*np.diff(r['g'], axis=0).T).sum()):
            if id(r) in used: continue
            used.add(id(r)); g, br = [r['g']], [np.full(len(r['g']), r['br'])]; ends = [(r['n'][0], r['g'][0] - r['g'][1]), (r['n'][-1], r['g'][-1] - r['g'][-2])]
            for e in (1, 0):
                n, u = ends[e]
                while True:
                    c = [(m, k, m['g'] if k > 0 else m['g'][::-1]) for m, k in adj[n] if id(m) not in used]; c = [(np.dot(u, q[1] - q[0]) / np.hypot(*u) / np.hypot(*(q[1] - q[0])), i) for i, (m, k, q) in enumerate(c)] if c else []
                    if not c or max(c)[0] < .97: break
                    m, k, q = [(m, k, m['g'] if k > 0 else m['g'][::-1]) for m, k in adj[n] if id(m) not in used][max(c)[1]]; used.add(id(m)); b = np.full(len(q), m['br'])
                    if e: g.append(q[1:]); br.append(b[1:])
                    else: g.insert(0, q[1:][::-1]); br.insert(0, b[1:][::-1])
                    n, u = m['n'][-1] if k > 0 else m['n'][0], q[-1] - q[-2]
            p, b = np.concatenate(g), np.concatenate(br); ln = np.hypot(*np.diff(p, axis=0).T).sum()
            if ln < 9000: continue
            k = simplify(p, np.zeros(len(p)), .6); p = np.round(p[k] * 2).astype(int); out.append(dict(km=round(ln / 1000, 1), x0=int(p[0, 0]), z0=int(p[0, 1]), d=np.diff(p, axis=0).ravel().tolist()))
        json.dump(dict(v=1, q=.5, tracks=out), open(f'{OUTD}/rail.json', 'w'), separators=(',', ':')); print('through tracks', len(out), sum(o['km'] for o in out), 'km', os.path.getsize(f'{OUTD}/rail.json') // 1000, 'KB')
