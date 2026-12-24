"""Which quadtree tiles exist. Level k tile size = 10240 * 2**k m, 1024 px colour, 257 px height."""
import numpy as np
from geo import CACHE
S0, TOP = 10240., 7
REACH = {1: 2500, 2: 9000, 3: 22000, 4: 45000, 5: 90000, 6: 200000, 7: 1e9}  # a level-k parent splits if the line is this near
def select():
    L = np.load(f'{CACHE}/line.npz'); X, Z = L['X'][::10], L['Z'][::10]
    out = {TOP: {(i, j) for i in (-1, 0) for j in (-1, 0)}}
    for k in range(TOP, 0, -1):
        S = S0 * 2 ** k; kids = set()
        for (i, j) in out[k]:
            dx = np.maximum(np.maximum(i * S - X, X - (i + 1) * S), 0); dz = np.maximum(np.maximum(j * S - Z, Z - (j + 1) * S), 0)
            if np.hypot(dx, dz).min() <= REACH[k]: kids |= {(2 * i + a, 2 * j + b) for a in (0, 1) for b in (0, 1)}
        out[k - 1] = kids
    return out
if __name__ == '__main__':
    o = select(); print({k: len(v) for k, v in o.items()}, sum(map(len, o.values())))
