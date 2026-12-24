"""City lights: NASA Black Marble 2016 (public domain) reprojected to the root tile extent."""
from geo import *
n = 2048; q = (np.arange(n) + .5) / n * 2621440 - 1310720; x, z = np.meshgrid(q, q); a = np.zeros((n, n, 3), 'f4'); M8 = Mosaic('night', 7)
for r in range(0, n, 128): a[r:r + 128] = M8.sample(*to_ll(x[r:r + 128], z[r:r + 128]))
g = np.clip(a.mean(-1) - 14, 0, 255); Image.fromarray(np.clip(g * 1.1, 0, 255).astype('u1')).save(f'{OUT}/data/night.webp', quality=82); print(g.mean(), g.max(), os.path.getsize(f'{OUT}/data/night.webp') // 1000, 'KB')
