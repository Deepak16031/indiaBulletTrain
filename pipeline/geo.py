"""Shared geodata helpers: projection, cached tile fetching, samplers."""
import io, math, os, time, urllib.request, urllib.parse, json
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'pipeline', 'cache'); OUT = os.path.join(ROOT, 'public')
LAT0, LON0, M, N = 21.08, 72.95, 6343624.0, 6385500.0
D = math.pi / 180

def to_xz(lat, lon):
    lat = np.asarray(lat, float); lon = np.asarray(lon, float)
    return N * np.cos(lat * D) * (lon - LON0) * D, -M * (lat - LAT0) * D
def to_ll(x, z):
    lat = LAT0 - np.asarray(z, float) / M / D
    return lat, LON0 + np.asarray(x, float) / (N * np.cos(lat * D)) / D

def fetch(url, path, tries=5):
    if os.path.exists(path): return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for k in range(tries):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'geo-research/1.0'}), timeout=15).read()
            open(path + '.tmp', 'wb').write(r); os.replace(path + '.tmp', path); return path
        except Exception as e:
            err = e; time.sleep(1.5 * (k + 1))
    raise RuntimeError(f'{url}: {err}')

SRC = {
 'dem': ('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', 'png'),
 'sat': ('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg', 'jpg'),
 'sat17': ('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2017_3857/default/g/{z}/{y}/{x}.jpg', 'jpg'),
 'night': ('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png', 'png'),
}
class Mosaic:
    """Bilinear sampler over a web-mercator tile source."""
    def __init__(s, kind, z): s.kind, s.z, s.c, s.order = kind, z, {}, []
    def path(s, x, y): return os.path.join(CACHE, s.kind, str(s.z), f'{x}_{y}.{SRC[s.kind][1]}')
    def ensure(s, keys):
        with ThreadPoolExecutor(10) as ex:
            list(ex.map(lambda k: fetch(SRC[s.kind][0].format(z=s.z, x=k[0], y=k[1]), s.path(*k)), keys))
    def tile(s, k):
        if k not in s.c:
            im = np.asarray(Image.open(s.path(*k)).convert('RGB'))
            s.c[k] = (im[..., 0] * 256. + im[..., 1] + im[..., 2] / 256. - 32768)[..., None].astype('f4') if s.kind == 'dem' else im
            s.order.append(k)
            if len(s.order) > 700: s.c.pop(s.order.pop(0))
        return s.c[k]
    def sample(s, lat, lon):
        n = 2 ** s.z * 256
        px = (np.asarray(lon) + 180) / 360 * n - .5
        la = np.asarray(lat) * D
        py = (1 - np.log(np.tan(la) + 1 / np.cos(la)) / math.pi) / 2 * n - .5
        x0, y0 = np.floor(px).astype(int), np.floor(py).astype(int)
        fx, fy = (px - x0)[..., None], (py - y0)[..., None]
        tx0, tx1, ty0, ty1 = x0.min() >> 8, (x0.max() + 1) >> 8, y0.min() >> 8, (y0.max() + 1) >> 8
        big = (tx1 - tx0 + 1) * (ty1 - ty0 + 1)
        if big <= 400:
            keys = [(x, y) for x in range(tx0, tx1 + 1) for y in range(ty0, ty1 + 1)]
        else:
            keys = sorted({(int(a), int(b)) for a, b in zip((x0 >> 8).ravel(), (y0 >> 8).ravel())} | {(int(a), int(b)) for a, b in zip(((x0 + 1) >> 8).ravel(), ((y0 + 1) >> 8).ravel())})
        s.ensure(keys)
        ch = 1 if s.kind == 'dem' else 3
        if big <= 400:
            W = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256, ch), 'f4')
            for (x, y) in keys: W[(y - ty0) * 256:(y - ty0 + 1) * 256, (x - tx0) * 256:(x - tx0 + 1) * 256] = s.tile((x, y))
            ox, oy = x0 - tx0 * 256, y0 - ty0 * 256
            g = lambda a, b: W[oy + b, ox + a]
        else:
            def g(a, b):
                X, Y = x0 + a, y0 + b; out = np.zeros(X.shape + (ch,), 'f4')
                for k in keys:
                    m = ((X >> 8) == k[0]) & ((Y >> 8) == k[1])
                    if m.any(): out[m] = s.tile(k)[Y[m] & 255, X[m] & 255]
                return out
        return (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy

def overpass(q, name):
    p = os.path.join(CACHE, 'osm', name + '.json')
    if os.path.exists(p): return json.load(open(p))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    for k in range(8):
        for host in ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'):
            try:
                r = urllib.request.urlopen(urllib.request.Request(host, data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': 'geo-research/1.0'}), timeout=200).read()
                d = json.loads(r)
                if d.get('remark') and not d['elements']: raise RuntimeError(d['remark'])
                json.dump(d, open(p, 'w')); return d
            except Exception as e: err = e; time.sleep(4 * (k + 1))
    raise RuntimeError(f'overpass {name}: {err}')
