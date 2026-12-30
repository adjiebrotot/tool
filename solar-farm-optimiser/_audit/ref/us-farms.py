# US solar farms of 5 MW and up, from the EIA's own forms: place, size, mounting, age and what they sent in 2023.
# python3 -I us-farms.py <unzipped eia8602023.zip> <unzipped f923_2023.zip> us-farms.json   (needs openpyxl)
# https://www.eia.gov/electricity/data/eia860/archive/xls/eia8602023.zip
# https://www.eia.gov/electricity/data/eia923/archive/xls/f923_2023.zip
import sys, json, openpyxl
d860, d923, out = sys.argv[1:4]
def sheet(f, name, first):
    w = openpyxl.load_workbook(f, read_only=True, data_only=True); s = w[name] if name else w[w.sheetnames[0]]; it = s.iter_rows(values_only=True); h = None
    for r in it:
        if h is None:
            if r and r[0] is not None and str(r[0]).replace('\n', ' ').strip() == first or first in [str(c).replace('\n', ' ').strip() for c in r if c is not None]: h = [str(c).replace('\n', ' ').strip() if c is not None else '' for c in r]
            continue
        yield dict(zip(h, r))
num = lambda v: float(v) if isinstance(v, (int, float)) or (isinstance(v, str) and v.replace('.', '', 1).isdigit()) else None
sol = {}
for r in sheet(d860 + '/3_3_Solar_Y2023.xlsx', 'Operable', 'Plant Code'):
    if r.get('Prime Mover') != 'PV' and 'Photovoltaic' not in str(r.get('Technology')): continue
    sol.setdefault(r['Plant Code'], []).append(r)
print(len(sol), 'plants', list(r.keys()))
geo = {r['Plant Code']: (num(r['Latitude']), num(r['Longitude'])) for r in sheet(d860 + '/2___Plant_Y2023.xlsx', None, 'Plant Code')}
gen = {}
for r in sheet(d923 + '/EIA923_Schedules_2_3_4_5_M_12_2023_Final_Revision.xlsx', 'Page 1 Generation and Fuel Data', 'Plant Id'):
    if r.get('Reported Prime Mover') == 'PV': gen[r['Plant Id']] = gen.get(r['Plant Id'], 0) + (num(r['Net Generation (Megawatthours)']) or 0)
print(len(gen), 'with output'); L = []
for k, g in sol.items():
    if k not in gen or k not in geo or None in geo[k]: continue
    g = [r for r in g if r.get('Status') == 'OP']; yn = lambda c: [r.get(c) == 'Y' for r in g]
    if not g: continue
    if any(yn('Dual-Axis Tracking?')) or any(yn('East West Fixed Tilt?')) or any(yn('Lenses / Mirrors?')): continue
    tr, fx = yn('Single-Axis Tracking?'), yn('Fixed Tilt?')
    mount = 'track' if all(tr) and not any(fx) else 'fixed' if all(fx) and not any(tr) else None
    dc = [num(r.get('DC Net Capacity (MW)')) for r in g]; ac = [num(r.get('Nameplate Capacity (MW)')) for r in g]
    if not mount or None in dc or None in ac: continue
    y = max(int(r['Operating Year']) * 12 + int(r['Operating Month']) - 1 for r in g); D, A = sum(dc), sum(ac)
    if A < 5 or y > 2022 * 12 - 1 or not 1 <= D / A <= 1.8: continue
    tilt = num(g[0].get('Tilt Angle')); az = num(g[0].get('Azimuth Angle'))
    if mount == 'fixed' and (tilt is None or not 5 <= tilt <= 45 or az is None or not 150 <= az <= 210): continue
    thin = any(yn('Thin-Film (CdTe)?')); bi = all(yn('Bifacial?')) if 'Bifacial?' in g[0] else False
    L.append(dict(id=k, lat=geo[k][0], lon=geo[k][1], dc=round(D, 2), ac=round(A, 2), mount=mount, tilt=tilt if mount == 'fixed' else 0, panel='thin' if thin else 'two' if bi else 'one', years=round((2023.5 - y / 12), 1), mwh=round(gen[k])))
print(len(L), 'farms', sum(f['mount'] == 'track' for f in L), 'on trackers'); K = ['id', 'lat', 'lon', 'dc', 'ac', 'mount', 'tilt', 'panel', 'years', 'mwh']
json.dump(dict(cols=K, rows=[[f[k] for k in K] for f in L]), open(out, 'w'), separators=(',', ':'))
