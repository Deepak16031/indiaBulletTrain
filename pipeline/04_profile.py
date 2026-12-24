"""Rail profile fitted to the terrain (modelled, not survey data), structure kinds, stations and river crossings -> public/data/line.json"""
import json, pickle, numpy as np
from geo import *
from scipy.sparse import diags, csc_matrix
from scipy.sparse.linalg import spsolve
from scipy.ndimage import gaussian_filter1d, percentile_filter
from shapely.geometry import LineString, Polygon
from shapely import STRtree
L = np.load(f'{CACHE}/line.npz'); X, Z, s, g = (L[k] for k in ('X', 'Z', 's', 'g')); n = len(s); st = s[1]; KM = s / 1000
# official chainages (km); see research/progress.json
# station positions: NHSRCL alignment-file labels projected on this centreline
ST = [('bkc', .22), ('thane', 28.12), ('virar', 65.20 - .2), ('boisar', 104.92), ('vapi', 168.06), ('bilimora', 218.62), ('surat', 264.66), ('bharuch', 323.16), ('vadodara', 397.86), ('anand', 448.0), ('ahmedabad', 499.66), ('sabarmati', 505.62)]
# published lengths (research/progress.json); positions inferred from the ridges the line passes under
MT = [('MT-1', 53.10, 820), ('MT-2', 54.92, 228), ('MT-3', 66.21, 1403), ('MT-4', 67.62, 1260), ('MT-5', 77.42, 1480), ('MT-6', 128.20, 454), ('MT-7', 131.50, 417), ('MT-8', 157.02, 350)]
TUN = 21.0
base = gaussian_filter1d(percentile_filter(g, 55, size=61), 40)
target = base + 13.5; w = np.full(n, 1.); fixed = np.zeros(n, bool)
# undersea tunnel: BKC platforms ~25 m down, deepest under Thane creek, portal at Shilphata
a = KM < TUN + .4; ctl = np.array([[0, base[0] - 25], [1.0, base[0] - 25], [4, -24], [8, -30], [10.5, -38], [16, -38], [18.5, -22], [20.6, base[np.searchsorted(KM, 20.6)] * 0 + 2], [21.4, 9]])
gp = float(g[np.searchsorted(KM, 21.4)]) + 1.5; target[a] = np.maximum(np.interp(KM[a], [0, 1, 4, 8, 10.5, 25], [base[0] - 25, base[0] - 25, -24, -30, -38, -38]), gp - .021 * (21.4 - KM[a]) * 1000); w[a] = 30
stations = []
for i, (k, km) in enumerate(ST):
    m = np.abs(KM - km) < .45; gm = float(np.median(g[np.abs(KM - km) < .2]))
    y = gm - 25 if k == 'bkc' else gm + 16; target[m] = y; w[m] = 4000; stations.append([k, km, y, gm])
intun = np.zeros(n, bool)
for nm, c, l in MT:
    a0, b0 = c - l / 2000, c + l / 2000; i0, i1 = np.searchsorted(KM, [a0, b0]); intun[i0:i1 + 1] = 1
    if nm == 'MT-4': continue  # MT-3 and MT-4 run back to back
    if nm == 'MT-3': i1 = np.searchsorted(KM, MT[3][1] + MT[3][2] / 2000)
    target[i0:i1 + 1] = np.interp(KM[i0:i1 + 1], [KM[i0], KM[i1]], [g[i0] + 1.5, g[i1] + 1.5]); w[i0:i1 + 1] = 2; w[[i0, i1]] = 400
D2 = diags([1., -2., 1.], [0, 1, 2], shape=(n - 2, n)); D1 = diags([-1., 1.], [0, 1], shape=(n - 1, n))
lam = 1.2e5; ww = w.copy(); tt = target.copy(); solve = lambda: spsolve(csc_matrix(diags(ww) + lam * D2.T @ D2 + 600 * D1.T @ D1), ww * tt)
for it in range(60):  # outside tunnels the rail never sinks into the ground
    y = solve(); low = ~intun & ~a & (w < 100) & (y < g + 4.5)
    if not low.any(): break
    tt[low] = np.maximum(tt[low], g[low] + 7); ww[low] = np.minimum(ww[low] * 1.6 + 1, 300)
y = gaussian_filter1d(y, 11); sl = np.diff(y) / st; o = ~intun & ~a; print(f'max grade {np.abs(sl).max()*100:.2f}%  mean height {np.mean((y-g)[o]):.1f} m  max {np.max((y-g)[o]):.0f} m  min clear {np.min((y-g)[o]):.1f} m')
kind = np.full(n, 'viaduct', object); kind[KM < 21.4] = 'tunnel'; kind[intun] = 'tunnel'
def runs(m, gap, mn):
    o = []
    for i in np.flatnonzero(m):
        if o and s[i] - o[-1][1] <= gap: o[-1][1] = s[i]
        else: o.append([s[i], s[i]])
    return [r for r in o if r[1] - r[0] >= mn]
# rivers from OSM water bodies under the line
water = pickle.load(open(f'{CACHE}/water.pkl', 'rb')); T = STRtree(water); line = LineString(np.stack([X, Z], 1)); wet = np.zeros(n, bool); names = {}
raw = {tuple(np.round(q[0][0], 1)): q[3] for q in pickle.load(open(f'{CACHE}/osm.pkl', 'rb'))['water']}
for i in T.query(line, predicate='intersects'):
    for q in getattr(line.intersection(water[i]), 'geoms', [line.intersection(water[i])]):
        if q.length < 35 or q.geom_type != 'LineString': continue
        a0, b0 = sorted(line.project(type(q.representative_point())(c)) for c in (q.coords[0], q.coords[-1])); a0 *= s[-1] / line.length; b0 *= s[-1] / line.length
        wet[(s >= a0) & (s <= b0)] = 1
wr = [r for r in runs(wet & (kind == 'viaduct'), 160, 40)]
for a0, b0 in wr: kind[(s >= a0) & (s <= b0)] = 'bridge'
RB = json.load(open(f'{ROOT}/pipeline/rivers.json')); wr = [[r['km'] * 1000 - r['len'] / 2, r['km'] * 1000 + r['len'] / 2] for r in RB]
print('water crossings', len(wr), [(round(a / 1000, 2), int(b - a)) for a, b in wr])
K = []
for i in range(n):
    if not K or K[-1][2] != kind[i]: K.append([round(float(s[i]), 1), 0, kind[i]])
for i in range(len(K)): K[i][1] = K[i + 1][0] if i + 1 < len(K) else round(float(s[-1]), 1)
xi, zi = np.round(X * 1000).astype(int), np.round(Z * 1000).astype(int)
json.dump(dict(step=float(st), x0=int(xi[0]), z0=int(zi[0]), dx=np.diff(xi).tolist(), dz=np.diff(zi).tolist(), y=np.round(y * 100).astype(int).tolist(), g=np.round(g * 100).astype(int).tolist(), kinds=K,
     stations=[dict(id=k, s=round(km * 1000 / 508.17 * s[-1] / 1000, 1) if 0 else km * 1000, y=round(float(yy), 2), ground=round(gg, 2)) for k, km, yy, gg in stations], bridges=[dict(name=r['name'], s=r['km'] * 1000, len=r['len']) for r in RB], tunnels=[dict(name='Undersea tunnel', s0=0, s1=21400)] + [dict(name=a, s0=round(b * 1000 - c / 2), s1=round(b * 1000 + c / 2)) for a, b, c in MT]), open(f'{OUT}/data/line.json', 'w'), separators=(',', ':'))
np.savez(f'{CACHE}/profile.npz', y=y, g=g, s=s, wet=wet); print(os.path.getsize(f'{OUT}/data/line.json') / 1e3, 'KB')
