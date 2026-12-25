"""LINE 508 - generates public/models/car_gangway.glb: the short passage between two coaches of the party train, seen from inside.

Run:  blender -b -P assets/src/car_gangway.py [-- --draft] [--out /path/x.glb]     then: node tools/squeeze.mjs car_gangway

Its origin lies midway between two coaches (12.5 m from the middle of each), x and y as in the coaches, the floor at 1.25. The end walls stand at z = -0.6 and
0.6; their outsides, with the frames and the pockets of the sliding doors, reach to 0.52 and belong to the coaches, so the passage itself is 1.04 m long:
a folded bellows, a floor of two plates that slide over each other, a ceiling with a round lamp, a handrail and a string of marigolds.
Same scheme as lounge.glb: one palette material, vertex colours r = crevices, g = daylight, b = lamps (both square roots). Nothing here is glass.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import lounge as L
from lounge import *
from lounge import Q, K, np, bpy, math
E_, HWG, TOPG = .52, .84, 2.40                                            # half the length, half the width and the height of the passage
LOOKS.update(fold=[0x35506e, .06], fold_d=[0x223750, .03], crest=[0xf2b632, .12], plate=[0xb9bfc4, .45], plate_d=[0x969da4, .35], ceiling=[0xfaf4e6, .05], lamp=[0xffe9c2, 0, 2.6]); L.ALBEDO.update(fold=.16, fold_d=.08, crest=.5, plate=.5, plate_d=.38, ceiling=.78, steel=.6, brass=.5)
def hoop(w, h, r=.26, n=5): return [(w, F), (w, F + .55), (w, F + 1.1), (w, F + h - r)] + [(w - r + r*cos(a), F + h - r + r*sin(a)) for a in np.linspace(0, HP, n)[1:]] + [(-(w - r + r*cos(a)), F + h - r + r*sin(a)) for a in np.linspace(HP, 0, n)] + [(-w, F + 1.1), (-w, F + .55), (-w, F)]
def bellows(p):
    n = 7; P = 2*E_/n; prof = []                                             # one fold: a crest with a yellow seam, slopes into a dark valley
    for i in range(n): z = E_ - i*P; prof += [(z, .085, 'fold'), (z - P*.32, .012, 'crest'), (z - P*.40, 0, 'crest'), (z - P*.60, 0, 'crest'), (z - P*.68, .012, 'fold')]
    prof.append((-E_, .085, None)); R = [[(x, y, z) for x, y in hoop(HWG + d, TOPG + d, .26 + d)] for z, d, _ in prof]; m = len(R[0])
    for i in range(len(R) - 1):
        p.poly(R[i] + R[i + 1], [[j, j + 1, m + j + 1, m + j] for j in range(m - 1)], prof[i][2], 30)
def floor(p):
    quad(p, (-HWG - .10, F, -E_), (0, 0, 2*E_), (2*HWG + .20, 0, 0), 'plate_d', 6, 8)
    quad(p, (-.74, F + .006, -.16), (0, 0, E_ + .10), (1.48, 0, 0), 'plate', 4, 8); quad(p, (-.74, F, -.16), (1.48, 0, 0), (0, .006, 0), 'crest', 8, 1, True)
    for i in range(9):                                                       # raised drops in the metal, turned this way and that
        for j in range(5):
            x, z = -.60 + i*.15, -.085 + j*.115; q = Part(); lathe(q, [(0, .026), (.004, .012), (.0045, 0)], (0, 0, 0), 'Y', 'steel', 6, 60); p.merge(q, T4((x, F + .006, z), ry(45 if (i + j) % 2 else -45) @ np.diag([1.5, 1, .62])))
    for i in range(9):
        for j in range(3):
            x, z = -.60 + i*.15, -.235 - j*.105; q = Part(); lathe(q, [(0, .026), (.004, .012), (.0045, 0)], (0, 0, 0), 'Y', 'steel', 6, 60); p.merge(q, T4((x, F, z), ry(45 if (i + j) % 2 else -45) @ np.diag([1.5, 1, .62])))
    for s in (1, -1): cush(p, (s*.80, F + .05, 0), (.10, .12, 2*E_ + .04), 'crest', .03)
def ceiling(p):
    y = F + TOPG - .035; box(p, (0, y, 0), (1.05, .05, 2*E_ - .04), 'ceiling', .02)
    lathe(p, [(-.03, .16), (-.055, .165), (-.055, .20), (-.02, .205)], (0, y, 0), 'Y', 'brass', 24, 40); q = Part(); lathe(q, [(0, .165), (.012, .11), (.018, 0)], (0, 0, 0), 'Y', 'lamp', 24, 60); p.merge(q, T4((0, y - .035, 0), np.diag([1, -1, 1]))); lamp((0, y - .08, 0), (0, -1, 0), 1.7)
    for sx in (1, -1): lamp((sx*.45, y - .10, .25*sx), (0, -1, 0), .35)
def rail(p):
    for s in (1, -1):
        x = s*(HWG - .07); z = E_ - .10; tube(p, curve([(s*(HWG + .02), F + .66, z), (x, F + .68, z - .03), (x, F + .68, 0), (x, F + .68, -z + .03), (s*(HWG + .02), F + .66, -z)], 14), .020, 'brass', 8)
def flowers(p):
    for s in (1, -1): garland(p, (s*.62, F + TOPG - .09, E_ - .06), (s*.62, F + TOPG - .09, -E_ + .06), .09, 13, .042); [bead(p, (s*.62, F + TOPG - .10, z), .05, 'pink', 6, 4) for z in (E_ - .05, -E_ + .05)]
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); p, f, d = Part(), Part(), Part()
    bellows(p); floor(p); ceiling(p); rail(f); flowers(f); disc(d, (0, F - .004, 0), .02, 'brass', 3)
    node('coach_shell', p); node('coach_furniture', f); node('decals', d); pcol, bvh = L.bake()
    for n in L.NODES:                                                       # a little darker than the rooms at both ends, and no black corners
        if 'col' in n: n['col'] = np.stack([.30 + .70*n['col'][:, 0], np.clip(n['col'][:, 1]*.80, .22, .75), np.clip(n['col'][:, 2]*1.0, .34, 1)], 1)
    L.export(dict(id='gangway', floor=F, hw=HWG, z0=-.6, z1=.6, ceil=F + TOPG), pcol, K.opt('--out', os.path.join(Q.ROOT, 'public/models/car_gangway.glb')), 'gangway')
if __name__ == '__main__': main()
