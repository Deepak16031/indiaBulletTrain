"""Built-up probability from satellite colour + street proximity + night lights, trained on well-mapped OSM areas. Used by 05_life.py."""
import pickle
from geo import *
from PIL import ImageDraw
from scipy.ndimage import uniform_filter, gaussian_filter, distance_transform_edt
from scipy.spatial import cKDTree
PX = 10.  # analysis grid
L = np.load(f'{CACHE}/line.npz'); LX, LZ, LS = L['X'], L['Z'], L['s']; KT = cKDTree(np.stack([LX, LZ], 1))
CH, REACH = 4000., 3000.; NC = int(np.ceil(LS[-1] / CH))
SAT = NIGHT = None
def frame(c, pad=300):
    m = (LS >= c * CH - 200) & (LS <= (c + 1) * CH + 200); r = REACH + pad; q = lambda v, f: float(f(v / PX) * PX)
    return q(LX[m].min() - r, np.floor), q(LZ[m].min() - r, np.floor), q(LX[m].max() + r, np.ceil), q(LZ[m].max() + r, np.ceil)
def draw(shape, x0, z0, px, polys=(), lines=()):
    im = Image.new('L', (shape[1], shape[0])); d = ImageDraw.Draw(im); f = lambda g: [((x - x0) / px, (z - z0) / px) for x, z in g]
    for g in polys: d.polygon(f(g), fill=1)
    for g, w in lines: d.line(f(g), fill=1, width=max(1, int(round(w / px))), joint='curve')
    return np.asarray(im)
def fields(fr, osm):
    """Per-pixel maps on the 10 m grid: colour, features, nearest chainage and offset."""
    global SAT, NIGHT
    if SAT is None: SAT, NIGHT = Mosaic('sat', 14), Mosaic('night', 8)
    x0, z0, x1, z1 = fr; nx, nz = int((x1 - x0) / PX), int((z1 - z0) / PX); xx, zz = np.meshgrid(x0 + (np.arange(nx) + .5) * PX, z0 + (np.arange(nz) + .5) * PX); la, lo = to_ll(xx, zz)
    c = SAT.sample(la, lo) / 255.; night = NIGHT.sample(la, lo)[..., 0] / 255.
    l = c @ np.array([.3, .59, .11]); m3, m9 = uniform_filter(l, 3), uniform_filter(l, 9); sd = np.sqrt(np.maximum(uniform_filter(l * l, 5) - uniform_filter(l, 5) ** 2, 0)); m = c + 1e-3; tot = m.sum(-1)
    red, grn = gaussian_filter((m[..., 0] - m[..., 2]) / tot, 1), gaussian_filter((2 * m[..., 1] - m[..., 0] - m[..., 2]) / tot, 1)
    b = lambda g: g[:, 0].max() > x0 and g[:, 0].min() < x1 and g[:, 1].max() > z0 and g[:, 1].min() < z1
    st = draw(l.shape, x0, z0, PX, lines=[(r['g'], PX) for r in osm['roads'] if r['c'] in (7, 9) and b(r['g'])]); ds = distance_transform_edt(1 - st) * PX if st.any() else np.full(l.shape, 9e3); dens = gaussian_filter(st.astype('f4'), 12)
    d, i = KT.query(np.stack([xx.ravel(), zz.ravel()], 1), workers=1)
    F = np.stack([m3, m9, sd, l - m9, red, grn, np.exp(-ds / 40), np.sqrt(dens), night, gaussian_filter(sd, 6)], -1)
    return dict(c=c, l=l, F=F, night=night, ds=ds, dens=dens, red=red, grn=grn, sd=sd, d=d.reshape(l.shape), s=LS[i].reshape(l.shape), x0=x0, z0=z0, shape=l.shape)
def expand(F): # quadratic features
    n = F.shape[-1]; return np.concatenate([np.ones(F.shape[:-1] + (1,)), F] + [F[..., i:i + 1] * F[..., i:] for i in range(n)], -1)
def train(osm):
    """Positives: near mapped buildings where mapping is dense. Negatives: fields, woods, wetland polygons and unmapped land far from streets."""
    X, Y = [], []; rng = np.random.default_rng(1); bc = np.array([b[3].mean(0) for b in osm['bld']]); BT = cKDTree(bc)
    for c in list(range(0, 6)) + [7, 10, 16, 18, 24, 25, 26, 41, 46, 52, 66, 68, 71, 76, 90, 96, 97, 100, 104, 108, 111, 118, 122, 125, 126]:
        f = fields(frame(c), osm); sh = f['shape']; ij = rng.integers(0, sh, (30000, 2)); p = np.stack([f['x0'] + (ij[:, 1] + .5) * PX, f['z0'] + (ij[:, 0] + .5) * PX], 1); dd = BT.query(p, k=12)[0]
        x0, z0 = f['x0'], f['z0']; near = lambda g: abs(g[:, 0].mean() - x0 - 4e3) < 9e3 and abs(g[:, 1].mean() - z0 - 4e3) < 9e3
        neg = draw(sh, x0, z0, PX, [a[1] for a in osm['land'] if a[0] in ('farmland', 'wood', 'forest', 'orchard', 'meadow', 'wetland', 'scrub', 'salt_pond', 'grass', 'mud') and near(a[1])])[ij[:, 0], ij[:, 1]]
        far = f['ds'][ij[:, 0], ij[:, 1]]; pos = (dd[:, 0] < 14) & (dd[:, 11] < 110); ng = (dd[:, 0] > 90) & ((neg > 0) | (far > 220)); k = pos | ng; X.append(f['F'][ij[k, 0], ij[k, 1]]); Y.append(pos[k])
    X, Y = np.concatenate(X), np.concatenate(Y).astype(float); mu, sg = X.mean(0), X.std(0) + 1e-6; A = expand((X - mu) / sg); w = np.where(Y > 0, .5 / Y.mean(), .5 / (1 - Y.mean())); b = np.zeros(A.shape[1])
    for _ in range(12): # IRLS with ridge
        p = 1 / (1 + np.exp(-np.clip(A @ b, -30, 30))); W = w * p * (1 - p) + 1e-6; H = (A * W[:, None]).T @ A + 3e-2 * len(Y) * .01 * np.eye(len(b)); b += np.linalg.solve(H, A.T @ (w * (Y - p)) - 3e-4 * len(Y) * b)
    p = 1 / (1 + np.exp(-A @ b)); print('built-up model: n', len(Y), 'pos', Y.mean().round(3), 'recall', (p[Y > 0] > .5).mean().round(3), 'false+', (p[Y < 1] > .5).mean().round(3)); return mu, sg, b
def predict(f, m): return 1 / (1 + np.exp(-np.clip(expand((f['F'] - m[0]) / m[1]) @ m[2], -30, 30)))
if __name__ == '__main__':
    osm = pickle.load(open(f'{CACHE}/life_osm.pkl', 'rb')); m = train(osm); pickle.dump(m, open(f'{CACHE}/life_built.pkl', 'wb')); ims = []
    for s in (28e3, 74e3, 104e3, 125e3, 264e3, 323e3, 360e3, 397e3, 440e3, 500e3):
        f = fields(frame(int(s // CH)), osm); p = predict(f, m); a = np.clip(f['c'] * 1.6, 0, 1); a = np.where((p > .5)[..., None], a * .4 + np.array([.6, .1, .1]), a); ims.append(Image.fromarray((np.concatenate([np.clip(f['c'] * 1.6, 0, 1), a], 0) * 255).astype('u1')).resize((470, 940)))
    W = Image.new('RGB', (5 * 474, 2 * 944)); [W.paste(im, ((k % 5) * 474, (k // 5) * 944)) for k, im in enumerate(ims)]; W.save('/tmp/life/built.png')
