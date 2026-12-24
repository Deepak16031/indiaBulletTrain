"""Where named rivers, roads and railways cross the line -> pipeline/cache/cross.json"""
import osmium, pickle, json, numpy as np
from geo import *
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point
L = np.load(f'{CACHE}/line.npz'); T = cKDTree(np.stack([L['X'], L['Z']], 1)[::5]); line = LineString(np.stack([L['X'], L['Z']], 1)); f = L['s'][-1] / line.length; out = []
def hit(kind, name, g):
    q = LineString(g).intersection(line)
    for p in getattr(q, 'geoms', [q]):
        if not p.is_empty: out.append([round(line.project(p.representative_point()) * f / 1000, 3), kind, name])
class H(osmium.SimpleHandler):
    def way(s, w):
        t = w.tags; k = t.get('waterway')
        if k not in ('river', 'stream', 'canal'): return
        a = np.array([(n.location.lat, n.location.lon) for n in w.nodes if n.location.valid()])
        if len(a) < 2: return
        g = np.stack(to_xz(a[:, 0], a[:, 1]), 1)
        if T.query(g, distance_upper_bound=3000)[0].min() < 3000: hit(k, t.get('name:en') or t.get('name') or '', g)
H().apply_file(f'{CACHE}/west.osm.pbf', locations=True, idx='flex_mem')
for k, br, lanes, name, g in pickle.load(open(f'{CACHE}/osm.pkl', 'rb'))['roads']:
    if k <= 2 or k == 10: hit({0: 'motorway', 1: 'trunk', 2: 'primary', 10: 'rail'}[k], name, g)
json.dump(sorted(out), open(f'{CACHE}/cross.json', 'w')); print(len(out))
