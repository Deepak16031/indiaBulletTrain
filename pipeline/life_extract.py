"""Everything OSM knows within 3.3 km of the line (streets, landuse, footprints, landmarks). One pass; feeds 05_life.py."""
import osmium, pickle, sys
from geo import *
from scipy.spatial import cKDTree
L = np.load(f'{CACHE}/line.npz'); T = cKDTree(np.stack([L['X'], L['Z']], 1)[::5]); R = 3300
CLS = dict(motorway=0, trunk=1, primary=2, secondary=3, tertiary=4, motorway_link=5, trunk_link=5, primary_link=5, secondary_link=5, tertiary_link=5, unclassified=6, residential=7, living_street=7, road=7, track=8, service=9, pedestrian=9)
LAND = {('landuse', k) for k in ('residential', 'industrial', 'commercial', 'retail', 'orchard', 'farmland', 'forest', 'salt_pond', 'plant_nursery', 'vineyard', 'meadow', 'grass', 'railway', 'quarry', 'cemetery', 'military', 'construction', 'aquaculture')} | {('natural', k) for k in ('wood', 'scrub', 'wetland', 'grassland', 'heath', 'sand', 'mud', 'beach')} | {('leisure', k) for k in ('park', 'garden', 'pitch', 'golf_course', 'stadium')} | {('aeroway', 'aerodrome'), ('aeroway', 'runway')}
out = dict(roads=[], rail=[], power=[], land=[], bld=[], pts=[], wway=[], rows=[])
near = lambda p, r=R: T.query(p, distance_upper_bound=r)[0] < r
num = lambda v: float(v) if v and v.replace('.', '', 1).isdigit() else 0
def ring(nodes):
    a = np.array([(n.location.lat, n.location.lon) for n in nodes if n.location.valid()])
    return np.stack(to_xz(a[:, 0], a[:, 1]), 1) if len(a) > 1 else None
def poi(t):
    if t.get('man_made') in ('chimney', 'water_tower', 'storage_tank', 'mast', 'tower', 'silo'): return t['man_made']
    if t.get('generator:source') == 'wind': return 'wind'
    if t.get('amenity') == 'place_of_worship': return 'worship:' + t.get('religion', '')
    if t.get('amenity') == 'fuel': return 'fuel'
    if t.get('place') in ('city', 'town', 'suburb', 'village', 'hamlet', 'neighbourhood', 'locality'): return 'place:' + t['place']
    if t.get('natural') == 'tree': return 'tree'
class H(osmium.SimpleHandler):
    def node(s, n):
        if not len(n.tags): return
        k = poi(n.tags)
        if k and n.location.valid():
            x, z = to_xz(n.location.lat, n.location.lon)
            if near([(float(x), float(z))]).any(): out['pts'].append((k, n.tags.get('name:en') or n.tags.get('name') or '', float(x), float(z), num(n.tags.get('height')), num(n.tags.get('population'))))
    def way(s, w):
        t = w.tags
        if not len(t): return
        hw, kind = t.get('highway'), None
        if hw in CLS: kind = 'roads'
        elif t.get('railway') in ('rail', 'subway', 'light_rail') : kind = 'rail'
        elif t.get('power') == 'line': kind = 'power'
        elif t.get('waterway') in ('river', 'stream', 'canal', 'drain'): kind = 'wway'
        elif t.get('natural') == 'tree_row': kind = 'rows'
        if not kind: return
        g = ring(w.nodes)
        if g is None or not near(g).any(): return
        br, tn = t.get('bridge') not in (None, 'no'), t.get('tunnel') not in (None, 'no')
        if kind == 'roads': out[kind].append(dict(c=CLS[hw], br=br, tn=tn, one=t.get('oneway') in ('yes', '1', 'true') or hw == 'motorway' or t.get('junction') == 'roundabout', rev=t.get('oneway') == '-1', lanes=int(num(t.get('lanes'))), surf=t.get('surface') or '', name=t.get('name:en') or t.get('name') or '', ref=t.get('ref') or '', id=w.id, n=[n.ref for n in w.nodes if n.location.valid()], g=g))
        elif kind == 'rail': out[kind].append(dict(t=t['railway'], br=br, tn=tn, svc=t.get('service') or '', elec=t.get('electrified') or '', gauge=t.get('gauge') or '', state=t.get('construction') or '', name=t.get('name') or '', id=w.id, n=[n.ref for n in w.nodes if n.location.valid()], g=g))
        elif kind == 'power': out[kind].append(dict(v=t.get('voltage') or '', cables=t.get('cables') or '', id=w.id, g=g))
        else: out[kind].append((t.get('waterway') or 'row', t.get('name') or '', num(t.get('width')), g))
    def area(s, a):
        t = a.tags; b = t.get('building'); ld = next((v for k in ('landuse', 'natural', 'leisure', 'aeroway') if (v := t.get(k)) and (k, v) in LAND), None); k = poi(t)
        if not (b or ld or k): return
        try:
            for o in a.outer_rings():
                n = o[0]
                if not n.location.valid(): continue
                if b or k:
                    x, z = to_xz(n.lat, n.lon)
                    if not near([(float(x), float(z))]).any(): continue
                    g = ring(o)
                    if b and b != 'no': out['bld'].append((b, num(t.get('building:levels')), t.get('height') or '', g, t.get('name:en') or t.get('name') or '', k or ''))
                    if k: c = g.mean(0); out['pts'].append((k, t.get('name') or '', c[0], c[1], num(t.get('height')), 0))
                if ld:
                    g = ring(o)
                    if g is not None and len(g) > 3 and near(g[::4]).any(): out['land'].append((ld, g, [q for q in (ring(i) for i in a.inner_rings(o)) if q is not None and len(q) > 3]))
        except Exception as e: print('skip', a.id, e)
H().apply_file(f'{CACHE}/west.osm.pbf', locations=True, idx='flex_mem')
pickle.dump(out, open(f'{CACHE}/life_osm.pkl', 'wb')); print({k: len(v) for k, v in out.items()})
