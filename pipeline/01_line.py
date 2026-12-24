"""Centreline from OSM -> smoothed, resampled every 20 m, with terrain and a fitted rail profile."""
import json, numpy as np
from geo import *
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.sparse import diags
from scipy.sparse.linalg import spsolve
d = json.load(open(f'{CACHE}/osm_hsr.json')); W = {e['id']: e for e in d['elements'] if e['type'] == 'way'}
chain = [916108435, 1125530002, 1125530005, 1487001679, 1487001682, 761703159, 1125530004, 849474580, 1125530000]
P = []
for w in chain:
    g = [(a['lat'], a['lon']) for a in W[w]['geometry']]
    if P and np.hypot(P[-1][0] - g[0][0], P[-1][1] - g[0][1]) > 1e-3: g = g[::-1]
    if P: assert np.hypot(P[-1][0] - g[0][0], P[-1][1] - g[0][1]) < 1e-3, w
    P += g[1:] if P else g
P = np.array(P); x, z = to_xz(P[:, 0], P[:, 1])
keep = np.r_[True, np.hypot(np.diff(x), np.diff(z)) > 1]; x, z = x[keep], z[keep]
def resample(x, z, step):
    s = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(z)))]; n = int(round(s[-1] / step)); t = np.linspace(0, s[-1], n + 1)
    return np.interp(t, s, x), np.interp(t, s, z)
def smooth(a, sig):  # keep the end points and the end tangents
    k = int(sig * 5); l = 2 * a[0] - a[k:0:-1]; r = 2 * a[-1] - a[-2:-k - 2:-1]
    return gaussian_filter1d(np.r_[l, a, r], sig)[k:-k]
X, Z = resample(x, z, 20.); 
for _ in range(2): X, Z = smooth(X, 14), smooth(Z, 14); X, Z = resample(X, Z, 20.)
s = np.arange(len(X)) * 20. * (np.hypot(np.diff(X), np.diff(Z)).sum() / (20. * (len(X) - 1)))
L = s[-1]; tx, tz = np.gradient(X, s), np.gradient(Z, s); h = np.unwrap(np.arctan2(tx, -tz)); k = np.gradient(h, s)
print(f'length {L/1000:.2f} km  min radius {1/np.abs(k[200:-200]).max():.0f} m')
lat, lon = to_ll(X, Z); dem = Mosaic('dem', 12); g0 = dem.sample(lat, lon)[:, 0]
# DEM noise (radar speckle over roofs and trees) is not ground: use a 200 m lateral minimum-ish then smooth
off = [dem.sample(*to_ll(X - tz * 0 + (-tz) * 0 + o * (-tz), Z + o * tx))[:, 0] for o in (-60, 60)]
g = gaussian_filter1d(np.median(np.stack([g0] + off), 0), 3)
np.savez(f'{CACHE}/line.npz', X=X, Z=Z, s=s, g=g, lat=lat, lon=lon, k=k, tx=tx, tz=tz)
for q in range(0, int(L), 25000): i = np.searchsorted(s, q); print(f'{q/1000:5.0f} km  {lat[i]:.4f},{lon[i]:.4f}  ground {g[i]:6.1f} m')
print('ground max', g.max(), 'at km', s[g.argmax()] / 1000)
