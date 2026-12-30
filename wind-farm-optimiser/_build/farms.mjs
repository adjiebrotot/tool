/* _audit/data/farms.json: the real farms the test plan measures the engine against. Places,
   curves and winds from published sources, kept so the tests run without a network.
     node wind-farm-optimiser/_build/farms.mjs <folder of downloads>
   The folder holds: tno/hkn.txt (pdftotext -layout of TNO 2019 R11357), pywake/{hornsrev1,lillgrund}.py
   (DTU PyWake's example data), osm/{anholt,collgar,warradarge,emudowns}.json (Overpass), lib/power_curves.csv
   (the Open Energy Platform's turbine library, as windpowerlib carries it), nrel/…/VestasV82_1.65MW_82.csv
   and power/*.csv (NASA POWER, hourly, 2012 to 2024). */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), WF = createRequire(import.meta.url)('../wf-core.js');
const D = process.argv[2], txt = f => readFileSync(join(D, f), 'utf8');
const out = {};

/* Hollandse Kust Noord, TNO 2019 R11357 */
{
  const t = txt('tno/hkn.txt'), part = (a, b) => t.slice(t.indexOf(a), b ? t.indexOf(b, t.indexOf(a)) : undefined);
  const curve = (a, b) => [...part(a, b).matchAll(/(\d+\.\d)[ ]+(\d+)[ ]+(\d\.\d+)/g)].map(m => m.slice(1).map(Number)).sort((p, q) => p[0] - q[0]);
  const xy = (a, b) => { const s = part(a, b).replace(/(\d),(\d{3}),(\d{3}\.\d)/g, '$1$2$3').replace(/(\d{3}),(\d{3}\.\d)/g, '$1$2'), seen = new Set(); return [...s.matchAll(/(\d+)[ ]+(5\d{5}\.\d)[ ]+(58\d{5}\.\d)/g)].map(m => [+m[1], +m[2], +m[3]]).filter(q => !seen.has(q[0]) && seen.add(q[0])).sort((p, q) => p[0] - q[0]).map(q => q.slice(1)); };
  const w = [...part('Table 2-1 Input', '2.2 ').matchAll(/^\s+(\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d\.\d+)\s+(0\.\d+)\s*$/gm)].map(m => m.slice(1).map(Number));
  const row = (a, b) => { const c = curve(a, b); return { v: c.map(q => q[0]), kw: c.map(q => q[1]), ct: c.map(q => q[2]) }; };
  out.hkn = { source: 'TNO 2019 R11357, tables 2-1, 9-1, 9-4, 9-5, 9-6, 9-9 and 9-10', wind: { h: 100, f: w.map(q => q[1] / 100), A: w.map(q => q[2]), k: w.map(q => q[3]), a: w.map(q => q[4]) }, rho: 1.2254, ti: 0.06,
    farm: { mw: 9.5, rotor: 174, hub: 117, ...row('Table 9-1 Power', 'Figure 9-1'), xy: xy('Table 9-6 ', 'Table 9-7 ') },
    beside: [{ mw: 2, rotor: 80, hub: 59, ...row('Table 9-4 Power', 'Figure 9-4'), xy: xy('Table 9-9 ', 'Table 9-10 ') }, { mw: 3, rotor: 90, hub: 70, ...row('Table 9-5 Power', 'Figure 9-5'), xy: xy('Table 9-10 ', 'C ') }] };
}
/* PyWake's example farms: an 80 m V80 at 70 m, and a 93 m SWT-2.3 at 65 m */
const py = f => {
  const t = txt('pywake/' + f + '.py'), list = n => JSON.parse('[' + t.slice(t.indexOf(n + ' = [') + n.length + 4, t.indexOf(']', t.indexOf(n + ' = ['))).replace(/\s+/g, ' ') + ']');
  const tab = n => [...t.slice(t.indexOf(n + ' = np.array('), t.indexOf(')', t.indexOf(n + ' = np.array(') + 40)).matchAll(/\[\s*(\d+\.?\d*),\s*(\d*\.?\d*)\s*\]/g)].map(m => [+m[1], +m[2]]);
  const p = tab('power_curve'), c = tab('ct_curve'), x = list('wt_x'), y = list('wt_y');
  return { v: p.map(q => q[0]), kw: p.map(q => q[1]), ct: p.map((q, i) => c[i][1]), xy: x.map((v, i) => [v, y[i]]) };
};
const swt = py('lillgrund'), v80 = py('hornsrev1');
out.lillgrund = { source: 'DTU PyWake, lillgrund.py', ti: 0.06, farm: { mw: 2.3, rotor: 93, hub: 65, ...swt } };
/* The wind of the farms with none in their source */
const wind = f => { const r = WF.powerRead(txt('power/' + f + '.csv')), s = WF.stats(r), q = a => a.map(v => +v.toFixed(4)); return { h: s.h, f: s.f.map(v => +v.toFixed(5)), A: q(s.A), k: q(s.k), a: q(s.a), rho: +s.rho.toFixed(4), T: +s.T.toFixed(2), n: s.n }; };
out.hornsrev = { source: 'DTU PyWake, hornsrev1.py; wind from NASA POWER, 2012 to 2024', ti: 0.06, wind: wind('hornsrev'), farm: { mw: 2, rotor: 80, hub: 70, ...v80 } };
/* Turbines off OpenStreetMap, in metres about their middle */
const lib = (() => { const [h, ...rows] = txt('lib/power_curves.csv').trim().split(/\r?\n/).map(l => l.split(',')); return n => { const r = rows.find(q => q[0] === n), v = [], kw = []; h.slice(1).forEach((s, i) => { if (r[i + 1] !== '' && +s >= 3 && +s <= 25) { v.push(+s); kw.push(+r[i + 1] / 1000); } }); return { v, kw }; }; })();
const osm = (f, keep) => { const e = JSON.parse(txt('osm/' + f + '.json')).elements.filter(q => keep(q.tags || {})), p = e.map(q => [q.lon ?? q.center.lon, q.lat ?? q.center.lat]), lo = p.reduce((s, q) => s + q[0], 0) / p.length, la = p.reduce((s, q) => s + q[1], 0) / p.length, k = 111195; return { lat: +la.toFixed(5), lon: +lo.toFixed(5), xy: p.map(q => [Math.round((q[0] - lo) * k * Math.cos(la * Math.PI / 180)), Math.round((q[1] - la) * k)]) }; };
const ctLike = (ref, vs, stretch) => vs.map(v => +WF.curve(ref.v, ref.ct, Math.max(4, Math.min(25, v * stretch))).toFixed(3));
{
  const c = lib('SWT120/3600'), o = osm('anholt', () => true);
  out.anholt = { source: 'Places from OpenStreetMap; power from the Open Energy Platform turbine library, thrust from the same maker\'s SWT-2.3-93; wind from NASA POWER', ti: 0.06, lat: o.lat, lon: o.lon, wind: wind('anholt'), farm: { mw: 3.6, rotor: 120, hub: 81.6, ...c, ct: ctLike(swt, c.v, 1), xy: o.xy } };
}
{
  const c = lib('V90/2000'), o = osm('collgar', () => true);
  out.collgar = { source: 'Places from OpenStreetMap; power from the Open Energy Platform turbine library (Vestas V90-2.0), thrust from the V80; output from the farm\'s published figures', measured: 666, years: '2012 to 2020', loss: 0.13, farm: { mw: 1.85, rotor: 90, hub: 80, ...c, ct: ctLike(v80, c.v, 1), xy: o.xy }, lat: o.lat, lon: o.lon };
}
{
  const s = lib('V126/3450'), q = 136 * 136 / 126 / 126, kw = s.kw.map(p => Math.min(3600, +(p * q).toFixed(0))), o = osm('warradarge', t => t.model === 'V136' || t['manufacturer:type'] === 'V136');
  out.warradarge = { source: 'Places from OpenStreetMap; the V126-3.45 curve scaled by swept area to the V136-3.6', measured: 604.1, years: '2021', loss: 0.13, farm: { mw: 3.6, rotor: 136, hub: 84, v: s.v, kw, ct: ctLike(v80, s.v, 1.1), xy: o.xy }, lat: o.lat, lon: o.lon };
}
{
  const rows = txt('nrel/turbine-models-main/turbine_models/data/Onshore/VestasV82_1.65MW_82.csv').trim().split(/\r?\n/).slice(1).map(l => l.split(',').map(Number)).filter(r => r[0] >= 4 && r[0] <= 20), o = osm('emudowns', t => /1\.65/.test(t['generator:output:electricity'] || ''));
  out.emudowns = { source: 'Places from OpenStreetMap; NREL turbine-models, Vestas V82; wind from NASA POWER', measured: 250.9, years: '2007', loss: 0.13, wind: wind('emudowns'), farm: { mw: 1.65, rotor: 82, hub: 68.5, v: rows.map(r => r[0]), kw: rows.map(r => r[1]), ct: rows.map(r => Math.min(0.9, r[3])), xy: o.xy } };
}
/* La Haute Borne: Engie's open data for 2014 and 2015, as NREL's OpenOA carries it (openoa/, unzipped).
   Each turbine's own wind for each year, the meter with the energy lost to stops put back, and NASA's record */
{
  const [, ...rows] = txt('openoa/la-haute-borne-data-2014-2015.csv').trim().split('\n'), by = {};
  for (const l of rows) { const c = l.split(','), y = c[1].slice(0, 4), k = c[0] + ' ' + y; if (!/201[45]/.test(y) || c[4] === '' || c[8].trim() === '' || c[3] === '') continue; const q = by[k] = by[k] || { v: [], dir: [], y }; q.v.push(+c[4]); q.dir.push((+c[8] + 360) % 360); }
  const st = q => { const s = WF.stats({ v: q.v, dir: q.dir, h: 80 }), r = a => a.map(v => +v.toFixed(4)); return { h: 80, f: s.f.map(v => +v.toFixed(5)), A: r(s.A), k: r(s.k), a: r(s.a), mean: +s.mean.toFixed(4) }; };
  const meter = { 2014: 0, 2015: 0 };
  for (const l of txt('openoa/plant_data.csv').trim().split('\n').slice(1)) { const c = l.split(','), y = c[0].slice(0, 4); if (meter[y] != null) meter[y] += (+c[1] || 0) + (+c[2] || 0) + (+c[3] || 0); }
  const P = WF.powerRead(txt('power/lhb.csv')), half = y => { const a = [], n = P.n; for (let i = 0; i < n; i++) if (new Date(P.t0 + i * 3600000).getUTCFullYear() === y) a.push(i); const g = k => a.map(i => P[k][i]), s = WF.stats({ v: g('v'), lo: g('lo'), dir: g('dir'), T: g('T'), P: g('P'), h: 50, hLo: 10 }), r = q => q.map(v => +v.toFixed(4)); return { h: 50, f: s.f.map(v => +v.toFixed(5)), A: r(s.A), k: r(s.k), a: r(s.a), rho: +s.rho.toFixed(4), T: +s.T.toFixed(2) }; };
  const asset = txt('openoa/la-haute-borne_asset_table.csv').trim().split('\n').slice(1).map(l => l.split(',')), la = 48.45, lo = 5.587;
  out.lhb = { source: 'Engie open data, La Haute Borne; Senvion\'s published MM82 curve; NASA POWER', meter, own: Object.fromEntries(Object.entries(by).map(([k, q]) => [k, st(q)])), nasa: { 2014: half(2014), 2015: half(2015) },
    farm: { mw: 2.05, rotor: 82, hub: 80, v: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 25], kw: [0, 64, 159, 314, 511, 767, 1096, 1439, 1700, 1912, 2000, 2040, 2050, 2050], ct: ctLike(v80, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 25], 1), xy: asset.map(a => [Math.round((a[2] - lo) * 111195 * Math.cos(la * Math.PI / 180)), Math.round((a[1] - la) * 111195)]), names: asset.map(a => a[0]) } };
}
writeFileSync(join(here, '..', '_audit', 'data', 'farms.json'), JSON.stringify(out).replace(/"(hkn|lillgrund|hornsrev|anholt|collgar|warradarge|emudowns|lhb)":/g, '\n"$1":') + '\n');
for (const k in out) console.log(k, out[k].farm.xy.length, 'turbines', out[k].wind ? out[k].wind.f.length + ' sectors' : '', (out[k].beside || []).map(b => b.xy.length).join('+'), out[k].farm.v.length + ' speeds');
