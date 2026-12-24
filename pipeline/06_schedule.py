"""Per-bay dates. Totals follow the REPORTED cumulative series exactly; which bay came when is MODELLED, except bridges, tunnels and
sections with published dates. After today the dates are illustrative, aimed at the announced phases. -> public/data/build.json"""
import json, pickle, numpy as np, datetime as dt
from geo import *
R = json.load(open(f'{ROOT}/research/progress.json')); L = json.load(open(f'{OUT}/data/line.json')); B = 40.; n = int(len(L['dx']) * L['step'] // B); s = (np.arange(n) + .5) * B; km = s / 1000; rng = np.random.default_rng(508)
def dy(t): a = [int(v) for v in (t + '-15')[:10].split('-')] if len(t) > 4 else [int(t), 7, 1]; d = dt.date(*a[:3]); return d.year + (d - dt.date(d.year, 1, 1)).days / 365.25
NOW = dy('2026-12-24')
def series(k, start, fut):
    p = [(start, 0.)]
    for q in R['timeSeries']['points']:
        if q.get(k) is not None and q[k] > p[-1][1] and dy(q['asOf']) > p[-1][0]: p.append((dy(q['asOf']), float(q[k])))
    return p + [(NOW, p[-1][1] + 1e-6)] + fut
K = np.full(n, 'viaduct', object); 
for a, b, k in L['kinds']: K[(s >= a) & (s < b)] = k
tun = K == 'tunnel'; tot = (~tun).sum() * B / 1000; print('non-tunnel km', tot)
P = series('pierKm', 2021.57, [(2027.6, tot)]); G = series('viaductKm', 2021.9, [(2027.9, 440), (2028.5, tot)])
T = series('trackLinkingKm', 2025.5, [(2027.95, 345), (2028.9, 460), (2029.5, tot + 1)]); O = series('oheKm', 2025.35, [(2027.99, 348), (2029.0, 460), (2029.6, tot + 1)]); N = series('noiseBarriersKm', 2023.9, [(2027.7, 352), (2029.2, tot + 1)])
pin = {k: np.full(n, np.nan) for k in 'pgton'}
rng01 = lambda c, l: (s > c * 1000 - l / 2) & (s < c * 1000 + l / 2)
riv = {r['name']: r for r in json.load(open(f'{ROOT}/pipeline/rivers.json'))}; status = []
for q in R['riverBridges']:
    key = next(k for k in riv if k.split()[0].lower() == q['name'].split()[0].lower()); r = riv[key]; m = rng01(r['km'], max(r['len'], 60)); done = q['status'] == 'complete'; status.append(dict(r, status=q['status'], done=q['completionDate'], src=q['source'], srcd=q.get('sourceDetail', ''), asOf=q['asOf']))
    if q['completionDate']: d = dy(q['completionDate']); pin['g'][m] = d - np.linspace(.5, 0, m.sum()); pin['p'][m] = d - np.linspace(1.6, .7, m.sum())
    elif not done: # unfinished bridges: deck still to come, piers part-built where a count was published
        i = np.flatnonzero(m); fr = {'Vaitarna': 11 / 58, 'Tapi': 9 / 13, 'Narmada': 21 / 25, 'Mahi': .5}.get(key, 0); k = int(len(i) * fr); pin['p'][i] = NOW + .1 + np.linspace(0, .5, len(i)); pin['p'][i[:k]] = NOW - .9 + np.linspace(0, .7, k); pin['g'][i] = NOW + .3 + np.linspace(0, 1.0, len(i))
        if key == 'Narmada': pin['g'][i[:len(i) * 6 // 24]] = NOW - .3
X = [(1, 264.93, [(70, 60)]), (2, 446.58, [(100, 100)]), (3, 416.12, [(130, 130), (100, 100)]), (4, 162.47, [(100, 100)]), (5, 396.0, [(60, 60)]), (6, 286.0, [(100, 100), (60, 60)]), (7, 385.0, [(70, 60)]), (8, 317.44, [(100, 100)]), (9, 459.385, [(100, 100), (100, 100)]), (10, 498.9, [(60, 60)]), (11, 495.6, [(70, 60)]), (12, 327.0, [(130, 130), (100, 100)]), (13, 501.0, [(100, 100)]), (14, 333.545, [(100, 100), (130, 130), (100, 100)]), (15, 497.72, [(80, 100)]), (16, 33.19, [(100, 100)]), (17, 28.95, [(100, 100), (130, 130), (130, 130), (100, 100)])]
SB = R['steelBridges']['listed']; trusses = []
for (no, c, sp), q in zip(X, SB):
    c = round(c * 25) / 25; w = sum(a for a, _ in sp); x = c * 1000 - w / 2; m = rng01(c, w); ok = q['date'] is not None
    if ok: d = dy(q['date']); pin['g'][m] = d; pin['p'][m] = d - .7
    for l, md in sp: trusses.append(dict(s=round(x + l / 2, 1), len=l, model=md, no=no)); x += l
    status_s = dict(no=no, km=c, name=q['location'], span=q['spanM'], date=q['date'], status=q['status'], approx=no in (10, 11, 13), src=q['source']); trusses[-1]['info'] = status_s
# tunnels: p = excavated, g = lined
tp = np.full(n, np.nan); u = tun & (km < 21.5); natm = u & (km > 16.5); i = np.flatnonzero(natm); tp[i] = np.linspace(2024.4, dy('2025-09-20'), len(i))[::-1]; i = np.flatnonzero(u & ~natm); c = np.searchsorted(km[i], 9); tp[i] = NOW + .05 + np.abs(np.arange(len(i)) - c)[::1] / max(c, len(i) - c) * 1.6
done = {'MT-8': '2023-10-05', 'MT-5': '2026-01-02', 'MT-6': '2026-02-03', 'MT-7': '2026-06-01'}; part = {'MT-1': .16, 'MT-3': .8, 'MT-4': .6, 'MT-2': 0}
for t in L['tunnels'][1:]:
    i = np.flatnonzero((s >= t['s0'] - 20) & (s <= t['s1'] + 20) & tun); o = np.argsort(np.argsort(np.minimum(i - i[0], i[-1] - i), kind='stable'), kind='stable') / len(i)
    if t['name'] in done: d = dy(done[t['name']]); tp[i] = d - 1.2 + 1.2 * o
    else: f = part[t['name']]; tp[i] = np.where(o < f, NOW - .1 - (f - o) * 1.2, NOW + .1 + np.maximum(o - f, 0) * .9)
# order of work: Gujarat first (sections with finished civil works first), then Maharashtra; many fronts in parallel
front = np.abs(((km - 156) % 24) - 12) / 12
def order(base, noise): return np.where(km > 156, 0, 1.6) + base + rng.normal(0, noise, n)
sec = np.where((km > 167) & (km < 266), -.35, 0) + np.where((km > 266) & (km < 420), .12, 0)
smooth = np.convolve(rng.normal(0, 1, n), np.ones(60) / 60, 'same') * 2.2
op = order(front * .75 + sec + smooth * .25, .006); og = op + rng.normal(0, .004, n)
ot = np.where((km > 168) & (km < 264.7), np.where((km > 218) | (km < 194), 0, .6) + np.abs(km - 240) / 400, np.where((km > 448) & (km < 487), .5, np.where(km > 156, 1 + np.abs(km - 266) / 300, 3 - km / 200)))
oo = np.where((km > 218.6) & (km < 264.7), 0, np.where((km > 168) & (km < 218.6), .3, np.where((km > 400) & (km < 490), .5, np.where(km > 156, 1, 3 - km / 200)))) + rng.normal(0, .01, n)
on = order(front * .5 + sec, .005)
def assign(curve, key, after=None):
    t, v = np.array(curve).T; d = pin[key].copy(); free = np.flatnonzero(np.isnan(d) & ~tun); grid = np.linspace(t[0], t[-1], 6000); need = np.interp(grid, t, v)
    pc = np.sort(d[~np.isnan(d) & ~tun]); have = np.searchsorted(pc, grid, 'right') * B / 1000; cum = np.maximum.accumulate(np.clip(need - have, 0, None)); o = free[np.argsort({'p': op, 'g': og, 't': ot, 'o': oo, 'n': on}[key][free], kind='stable')]
    if after is None: d[o] = np.interp((np.arange(len(o)) + .5) * B / 1000, cum + np.arange(6000) * 1e-9, grid)
    else: # list scheduling: at each step take the best-ranked bay whose predecessor is ready
        import heapq; ready = sorted(o, key=lambda i: after[i]); rank = {i: r for r, i in enumerate(o)}; h = []; j = 0; c = 0
        for g0, q in zip(grid, cum):
            while j < len(ready) and after[ready[j]] <= g0: heapq.heappush(h, (rank[ready[j]], ready[j])); j += 1
            while h and (c + 1) * B / 1000 <= q + 1e-6: d[heapq.heappop(h)[1]] = g0; c += 1
        for _, i in h: d[i] = t[-1]
        for i in ready[j:]: d[i] = max(t[-1], after[i])
        d = np.where(np.isnan(d), t[-1], d)
    return d
p = assign(P, 'p'); g = assign(G, 'g', p + .08); p = np.minimum(p, g - .05)
tr = assign(T, 't', g + .12); oh = assign(O, 'o', g + .12); nb = assign(N, 'n', g + .05); nb[tun] = 2032
p[tun] = tp[tun]; g[tun] = np.maximum(tp[tun] + .35, np.where(tp[tun] > NOW, 0, tp[tun] + .35)); tr[tun] = np.maximum(g[tun] + .3, np.where(km[tun] < 156, 2028.6, 2027.2)); oh[tun] = tr[tun] + .25; oh = np.where(tun, oh, oh)
b = pickle.load(open(f'{CACHE}/osm.pkl', 'rb'))['bld']; from scipy.spatial import cKDTree; ln = np.load(f'{CACHE}/line.npz'); c = np.array([q[3].mean(0) for q in b]); _, ix = cKDTree(np.stack([ln['X'], ln['Z']], 1)).query(c); dens = np.bincount(np.clip((ln['s'][ix] / B).astype(int), 0, n - 1), minlength=n); dens = np.convolve(dens, np.ones(25), 'same'); st = np.array([q['s'] for q in L['stations']]); city = (dens > 45) | (np.abs(s[:, None] - st).min(1) < 2500)
q = lambda a: np.round((np.clip(a, 2020, 2032) - 2020) * 100).astype(int).tolist()
def cnt(d, t): return ((d <= t) & ~tun).sum() * B / 1000
print('check today:', {k: round(cnt(v, NOW), 1) for k, v in dict(pier=p, viaduct=g, track=tr, ohe=oh, nb=nb).items()}, 'reported 461 / 378 / 116 / 223 / 303'); print('Maharashtra today: piers', ((p <= NOW) & ~tun & (km < 156)).sum() * .04, 'viaduct', ((g <= NOW) & ~tun & (km < 156)).sum() * .04)
for t in (2022.8, 2023.9, 2025.06, 2026.0): print(t, round(cnt(p, t)), round(cnt(g, t)))
json.dump(dict(bay=40, s0=0, now=round(NOW, 3), p=q(p), g=q(g), t=q(tr), o=q(oh), n=q(nb), nb=np.where(city, 2, 1).tolist(), city=city.astype(int).tolist(), trusses=trusses, rivers=status), open(f'{OUT}/data/build.json', 'w'), separators=(',', ':')); print(os.path.getsize(f'{OUT}/data/build.json') // 1000, 'KB')
