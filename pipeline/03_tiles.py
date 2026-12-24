"""Colour (WebP, alpha = 255 - 127*water) and height (PNG 16 bit) quadtree tiles. usage: 03_tiles.py [levels] [workers]"""
import sys, glob, json, numpy as np, pickle
from multiprocessing import Pool
from PIL import ImageDraw
from geo import *
from sel import select, S0
from scipy.ndimage import gaussian_filter
from shapely.geometry import LineString, Polygon, Point, box
from shapely.ops import polygonize, unary_union, linemerge
from shapely import STRtree, prepare
def water_polys():
    p = f'{CACHE}/water.pkl'
    if os.path.exists(p): return pickle.load(open(p, 'rb'))
    o = pickle.load(open(f'{CACHE}/osm.pkl', 'rb')); coast = o['coast']; polys = []
    for g, holes, salt, name in o['water']:
        if not salt: polys.append(Polygon(g, holes).buffer(0))
    # sea = faces of (coastline + frame) whose edges have the sea on their right (OSM rule: land on the left)
    x0, z1 = to_xz(18.75, 72.25); x1, z0 = to_xz(23.5, 73.75); fr = box(-72000, -262000, 80000, 254000)
    lines = unary_union([LineString(c) for c in coast] + [fr.boundary])
    faces = [f for f in polygonize(lines) if fr.contains(f.representative_point())]; T = STRtree(faces); vote = np.zeros(len(faces))
    for c in coast:
        d = np.diff(c, axis=0); m = (c[1:] + c[:-1]) / 2; n = np.hypot(*d.T) + 1e-9
        # x east, z south: right of heading (dx,dz) is (-dz,dx)
        R = m + np.stack([-d[:, 1], d[:, 0]], 1) / n[:, None] * 2; Lf = m - np.stack([-d[:, 1], d[:, 0]], 1) / n[:, None] * 2
        for q, w in ((R, 1), (Lf, -1)):
            for a, l in zip(q, n):
                for i in T.query(Point(a), predicate='within'): vote[i] += w * l
    sea = [f for f, v in zip(faces, vote) if v > 0]
    print('coast ways', len(coast), 'water polys', len(polys), 'sea faces', len(sea), 'sea km2', sum(f.area for f in sea) / 1e6)
    out = [q for q in polys if q.area > 1500] + sea
    flat = []
    for q in out: flat += [g for g in getattr(q, 'geoms', [q]) if g.geom_type == 'Polygon']
    pickle.dump(flat, open(p, 'wb')); return flat
WP = TR = None
def raster(x0, z0, S, n):
    k = 2; im = Image.new('L', (n * k, n * k)); dr = ImageDraw.Draw(im); b = box(x0, z0, x0 + S, z0 + S); f = n * k / S
    for i in sorted(TR.query(b), key=lambda i: -WP[i].area):
        g = WP[i]
        if g.area * f * f < 1: continue
        tr = lambda r: [((x - x0) * f, (z - z0) * f) for x, z in r.coords]
        if len(g.interiors) == 0: dr.polygon(tr(g.exterior), fill=255)
        else:
            hole = Image.new('L', im.size); h = ImageDraw.Draw(hole); h.polygon(tr(g.exterior), fill=255)
            for r in g.interiors: h.polygon(tr(r), fill=0)
            im.paste(255, mask=hole)
    return np.asarray(im.resize((n, n), Image.BOX), 'f4') / 255
def grade(c):
    c = c / 255.; l = c @ np.array([.3, .59, .11], 'f4'); c = l[..., None] + (c - l[..., None]) * 1.18
    return np.clip((c - .02) * 1.12, 0, 1)
SD = None
def sea_dist(xx, zz):  # metres to the nearest land, on a 4 km grid
    global SD
    if SD is None:
        from scipy.ndimage import distance_transform_edt
        q = np.arange(-1330000, 1330001, 4000.); X, Z = np.meshgrid(q, q); h = Mosaic('dem', 6).sample(*to_ll(X, Z))[..., 0]; SD = distance_transform_edt(h < -.5) * 4000.
    from scipy.ndimage import map_coordinates
    return map_coordinates(SD, [(zz + 1330000) / 4000, (xx + 1330000) / 4000], order=1, mode='nearest')
def make(job):
    k, i, j = job; S = S0 * 2 ** k; x0, z0 = i * S, j * S; n = 1024
    fc, fh = f'{OUT}/tiles/{k}/{i}_{j}.webp', f'{OUT}/tiles/{k}/{i}_{j}.png'
    if os.path.exists(fc) and os.path.exists(fh): return 0
    q = (np.arange(n) + .5) / n * S; xx, zz = np.meshgrid(x0 + q, z0 + q); la, lo = to_ll(xx, zz)
    if k < 6: c = Mosaic('sat', 14 - k).sample(la, lo) / 255.
    else:  # zoom 8 and below is a differently coloured product: average zoom 9 down instead
        f = 2 if k == 6 else 4; q2 = (np.arange(n * f) + .5) / (n * f) * S; c = np.zeros((n, n, 3), 'f4'); MS = Mosaic('sat', 9)
        for r in range(0, n, 64): X2, Z2 = np.meshgrid(x0 + q2, z0 + q2[r * f:(r + 64) * f]); c[r:r + 64] = MS.sample(*to_ll(X2, Z2)).reshape(64, f, n, f, 3).mean((1, 3)) / 255.
    # the 2016 mosaic is brighter by a constant north of 25.313 N and north-west of 70.3125 E, 22.5 N
    c = np.clip(c - (((la > 25.313) | ((lo < 70.3125) & (la > 22.5)))[..., None] * np.array([26, 27, 19], 'f4') / 255), 0, 1)
    w = raster(x0, z0, S, n)
    demz = 12 - k if k < 5 else 8 - max(0, k - 5)
    if k >= 2:  # beyond the OSM frame use the bathymetry sign
        hh = Mosaic('dem', demz).sample(la, lo)[..., 0]; outside = (xx < -71000) | (xx > 79000) | (zz < -261000) | (zz > 253000)
        w = np.where(outside, (hh < -.5) * 1., w)
    if k >= 3:  # offshore the mosaic stops at a hard edge: ease into one deep-sea colour
        t = np.clip((sea_dist(xx, zz) - 2000) / 42000, 0, 1); t = (t * t * (3 - 2 * t) * w)[..., None]; c = c * (1 - t) + np.array([.030, .105, .185], 'f4') * t
    a = np.round(255 - 127 * w)
    Image.fromarray(np.dstack([c * 255, a]).astype('u1'), 'RGBA').save(fc, quality=72, method=5, exact=True, alpha_quality=90)
    q = np.arange(-6, 263) / 256 * S; xx, zz = np.meshgrid(x0 + q, z0 + q); h = gaussian_filter(Mosaic('dem', demz).sample(*to_ll(xx, zz))[..., 0], 1.3 if k < 2 else .7)[6:-6, 6:-6]
    w2 = np.asarray(Image.fromarray((w * 255).astype('u1')).resize((257, 257), Image.BILINEAR)) / 255.
    h = np.where(w2 > .9, np.clip(h, 0, None), np.clip(h, -1, None)); step = .25 if k < 3 else 1.
    v = np.round((np.round(h / step) * step + 100) * 8).astype(int)  # 1/8 m units, offset 100 m
    Image.fromarray(np.dstack([v >> 8, v & 255, (w2 * 255).astype(int)]).astype('u1')).save(fh, optimize=True)
    return os.path.getsize(fc) + os.path.getsize(fh)
def init():
    global WP, TR; WP = water_polys(); TR = STRtree(WP)
if __name__ == '__main__':
    sel = select(); lv = [int(a) for a in sys.argv[1].split(',')] if len(sys.argv) > 1 else sorted(sel, reverse=True)
    water_polys()
    jobs = [(k, i, j) for k in lv for i, j in sorted(sel[k])]
    for k in lv: os.makedirs(f'{OUT}/tiles/{k}', exist_ok=True)
    with Pool(int(sys.argv[2]) if len(sys.argv) > 2 else 5, init) as p:
        tot = 0
        for n, b in enumerate(p.imap_unordered(make, jobs)):
            tot += b
            if n % 20 == 0: print(n, '/', len(jobs), f'{tot/1e6:.1f} MB', flush=True)
    json.dump({'s0': S0, 'top': 7, 'levels': {k: [f'{i}_{j}' for i, j in sorted(v)] for k, v in sel.items()}}, open(f'{OUT}/data/tiles.json', 'w'), separators=(',', ':'))
    print('done', tot / 1e6, 'MB')
