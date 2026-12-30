# The reference for T-E5, T-E6 and T-E8: pvlib on the Merredin example's own sun and sky.
#   node solar-farm-optimiser/_audit/ref/inputs.mjs <folder> && python3 make.py <folder>       (needs pvlib and scipy)
# Writes pvlib.json and solver.json beside this file. The audit reads those; nobody needs Python to run it.
import sys, json, os, warnings
import numpy as np, scipy.sparse as sp
from scipy.optimize import linprog
import pvlib
from pvlib import shading, tracking, irradiance
from pvlib.bifacial import infinite_sheds
warnings.filterwarnings('ignore')
D, HERE = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
y = {k: np.array(v) for k, v in json.load(open(D + '/sun.json')).items()}
zen = np.degrees(np.arccos(y['u'])); az = np.degrees(np.arctan2(y['e'], y['no'])) % 360
dni, dhi, ex = y['B'], y['D'], y['i0']; ghi = dni * y['u'] + dhi; W = 2.38
def sheds(tilt, azimuth, c, al, **k): return infinite_sheds.get_irradiance(np.nan_to_num(tilt), np.nan_to_num(azimuth), zen, az, c, 1.7, W / c, ghi, dhi, dni, al, model='haydavies', dni_extra=ex, npoints=100, **k)
turn = lambda c: tracking.singleaxis(zen, az, 0, 180, 60, True, c)
front, back = {}, {}
for c in (.2, .3, .4, .5): t = turn(c); front['track %g 0' % c] = float(np.nansum(sheds(t['surface_tilt'], t['surface_azimuth'], c, .2)['poa_front']) / 1000)
for c in (.3, .5):
    for t in (10, 20, 30): front['fixed %g %d' % (c, t)] = float(np.nansum(sheds(np.full(len(zen), t), np.full(len(zen), 0), c, .2)['poa_front']) / 1000)
    for t in (15,): front['fixed %g %d' % (c, t)] = float(np.nansum(sheds(np.full(len(zen), t), np.full(len(zen), 0), c, .2)['poa_front']) / 1000)
for al in (.2, .4):
    for c in (.2, .3, .4, .5): t = turn(c); o = sheds(t['surface_tilt'], t['surface_azimuth'], c, al, iam_front=1, iam_back=1, bifaciality=.8, shade_factor=0, transmission_factor=0); back['%g %g' % (al, c)] = float(np.nansum(o['poa_back']) / np.nansum(o['poa_front']) * 100)
half = lambda f: .5 * np.minimum(1, 24 * f) + .5 * np.minimum(1, np.maximum(0, (f - .5) * 24))
def slope(climb, cross, c, known):
    a = np.degrees(np.arctan(climb)); azx, tilt, sgn = (180, a, -1) if a >= 0 else (0, -a, 1); ct = -sgn * np.degrees(np.arctan(cross))
    t = tracking.singleaxis(zen, az, tilt if known else 0, azx, 60, True, c, cross_axis_tilt=ct if known else 0); rot = np.nan_to_num(t['tracker_theta']); s = tracking.calc_surface_orientation(rot, tilt, azx)
    f = np.nan_to_num(shading.shaded_fraction1d(zen, az, azx, rot, collector_width=W, pitch=W / c, axis_tilt=tilt, cross_axis_slope=ct)); aoi = irradiance.aoi(s['surface_tilt'], s['surface_azimuth'], zen, az); up = np.maximum(np.cos(np.radians(aoi)), 0)
    A = np.clip(dni / ex, 0, 1); st = np.cos(np.radians(s['surface_tilt']))
    return np.sum((dni * up + dhi * A * up / np.maximum(np.cos(np.radians(zen)), .01745)) * (1 - half(f)) + dhi * (1 - A) * (1 + st) / 2 + ghi * .2 * (1 - st) / 2) / 1000
L = [(a, c) for a in (-.08, -.04, 0, .04, .08) for c in (-.06, 0, .06)] + [(0, .02), (0, -.02), (.02, 0), (-.02, 0), (0, .1), (0, -.1)]; slopes = []
for c in (.24, .45):
    b = slope(0, 0, c, True); slopes += [dict(cover=c, climb=a, cross=x, known=float(slope(a, x, c, True) / b - 1), flat=float(slope(a, x, c, False) / b - 1)) for a, x in L]
json.dump(dict(pvlib=pvlib.__version__, front=front, back=back, slopes=slopes), open(HERE + '/pvlib.json', 'w'), indent=1)
# T-B2: the best a battery can do, by a solver that sees every hour
j = json.load(open(D + '/battery.json')); cls = np.array(j['cls']); out = []
for c in j['cases']:
    x = np.array(c['x']); n = len(x); pr = np.where(cls == 1, c['eve'], c['day']).astype(float); I = sp.identity(n, format='csr'); Z = sp.csr_matrix((n, n)); step = sp.diags([1, -1], [0, -1], shape=(n, n), format='csr')
    pool = x if c['beside'] else np.minimum(x, 1); A = sp.vstack([sp.hstack([I, Z, I, Z]), sp.hstack([I, I, Z, Z])])
    r = linprog(np.concatenate([-pr, np.zeros(n), -pr, np.zeros(n)]), A_ub=A, b_ub=np.concatenate([np.ones(n), pool]), A_eq=sp.hstack([Z, -c['eff'] * I, I, step]), b_eq=np.zeros(n), bounds=[(0, None)] * n + [(0, c['P'])] * (2 * n) + [(0, c['E'])] * n, method='highs')
    out.append(dict({k: v for k, v in c.items() if k != 'x'}, best=float(-r.fun), none=float(np.sum(np.minimum(x, 1) * pr))))
json.dump(out, open(HERE + '/solver.json', 'w'), indent=1)
