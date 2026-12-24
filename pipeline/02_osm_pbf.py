"""Extract water, coast, roads, rail, power lines and buildings near the line from a Geofabrik .pbf (one pass)."""
import osmium, pickle, numpy as np, sys
from geo import *
from scipy.spatial import cKDTree
L = np.load(f'{CACHE}/line.npz'); T = cKDTree(np.stack([L['X'], L['Z']], 1)[::5])
ROAD = {'motorway':0,'trunk':1,'primary':2,'secondary':3,'tertiary':4,'motorway_link':5,'trunk_link':5}
out = dict(water=[], coast=[], roads=[], bld=[])
def ring(nodes):
    a = np.array([(n.location.lat, n.location.lon) for n in nodes if n.location.valid()])
    return np.stack(to_xz(a[:, 0], a[:, 1]), 1) if len(a) > 1 else None
near = lambda p, r: T.query(p, distance_upper_bound=r)[0] < r
class H(osmium.SimpleHandler):
    def way(s, w):
        t = w.tags; hw, rw = t.get('highway'), t.get('railway'); c = t.get('natural') == 'coastline'
        k = ROAD.get(hw) if hw else 10 if rw == 'rail' and 'service' not in t else 20 if t.get('power') == 'line' else None
        if not c and k is None: return
        g = ring(w.nodes)
        if g is None: return
        if c: out['coast'].append(g)
        elif near(g, 4000).any(): out['roads'].append((k, t.get('bridge') is not None, int(t.get('lanes') or 0) if (t.get('lanes') or '0').isdigit() else 0, t.get('name:en') or t.get('name') or '', g))
    def area(s, a):
        t = a.tags; b = t.get('building')
        w = t.get('natural') == 'water' or t.get('waterway') == 'riverbank' or t.get('landuse') in ('reservoir', 'salt_pond')
        if not b and not w: return
        try:
            for o in a.outer_rings():
                if b:
                    n = o[0]
                    if not n.location.valid(): continue
                    x, z = to_xz(n.lat, n.lon)
                    if near([(float(x), float(z))], 1100).any():
                        g = ring(o); lv = t.get('building:levels'); h = t.get('height')
                        out['bld'].append((b, float(lv) if lv and lv.replace('.', '').isdigit() else 0, h or '', g))
                else:
                    g = ring(o)
                    if g is not None and len(g) > 3 and near(g[::8], 60000).any(): out['water'].append((g, [q for q in (ring(i) for i in a.inner_rings(o)) if q is not None and len(q) > 3], t.get('landuse') == 'salt_pond', t.get('name:en') or t.get('name') or ''))
        except Exception as e: print('skip', a.id, e)
H().apply_file(sys.argv[1], locations=True, idx='flex_mem')
pickle.dump(out, open(f'{CACHE}/osm.pkl', 'wb')); print({k: len(v) for k, v in out.items()})
