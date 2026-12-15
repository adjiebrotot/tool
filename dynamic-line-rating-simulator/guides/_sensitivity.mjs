// The guide's "What moves it most" and IEEE 738 vs CIGRE TB 601 figures, measured on the tool's
// own engine (dlr-core.js) with the Bunbury Quick Start's baked 2025 weather, as the page rates it:
// LA-280, 75 °C, absorptivity and emissivity 0.5, measured sun, NASA POWER's 57.9 m ground height.
// Run from the repo root: node dynamic-line-rating-simulator/guides/_sensitivity.mjs
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DLR = createRequire(import.meta.url)(join(HERE, '..', 'dlr-core.js'));
const wx = JSON.parse(readFileSync(join(HERE, '..', 'qs', 'bunbury.json'), 'utf8'));
const start = { lat: -33.35077, lon: 115.70126 }, finish = { lat: -33.15301, lon: 115.76628 };
const mid = DLR.midpoint(start, finish), lineDeg = DLR.bearing(start, finish);
// 2025 on Perth's clock (UTC+8, no daylight saving).
const t0 = Date.UTC(2025, 0, 1) - 8 * 3600000, t1 = Date.UTC(2026, 0, 1) - 8 * 3600000 - 3600000;
const hours = [];
wx.Ta.forEach((Ta, i) => {
  const t = wx.t0 + i * wx.step;
  if (t < t0 || t > t1 || Ta == null || wx.V[i] == null) return;
  hours.push({ t, Ta, V: wx.V[i], dir: wx.dir[i], S: wx.S[i] });
});
const BASE = { cond: DLR.conductor('LA-280'), Tmax: 75, alpha: 0.5, eps: 0.5, lat: mid.lat, lon: mid.lon, lineDeg, elev: wx.elev,
  windFactor: 1, solar: 'measured', atmosphere: 'clear', Ns: 1, albedo: 0.1, methods: ['ieee', 'cigre'], load: null,
  thermal: 'steady', dt: 60, stat: { Ta: 40, V: 0.61, angle: 90, S: 1000 } };
const firm = (s, m = 'ieee') => DLR.percentile(DLR.study(hours, s).methods[m].rating, 5);
const f0 = firm(BASE);
const r = (v) => Math.round(v);
console.log('hours', hours.length, 'bearing', lineDeg.toFixed(1), 'firm IEEE', f0.toFixed(1), 'CIGRE', firm(BASE, 'cigre').toFixed(1));

const MOVES = [
  ['Wind factor 1.00 → 0.50 / 1.50', { windFactor: 0.5 }, { windFactor: 1.5 }],
  ['Maximum temperature 75 → 65 / 85 °C', { Tmax: 65 }, { Tmax: 85 }],
  ['Solar heating measured → clear sky / none', { solar: 'clear' }, { solar: 'off' }],
  ['Absorptivity 0.5 → 0.3 / 0.9', { alpha: 0.3 }, { alpha: 0.9 }],
  ['Emissivity 0.5 → 0.3 / 0.9', { eps: 0.3 }, { eps: 0.9 }],
  ['Elevation 58 → 0 / 1,000 m', { elev: 0 }, { elev: 1000 }],
];
console.log('\nFirm rating (5th percentile, IEEE 738) when one input moves; base', r(f0), 'A');
for (const [name, lo, hi] of MOVES) {
  const a = firm({ ...BASE, ...lo }), b = firm({ ...BASE, ...hi });
  console.log(name.padEnd(44), (a - f0 >= 0 ? '+' : '') + r(a - f0), (b - f0 >= 0 ? '+' : '') + r(b - f0));
}

// IEEE 738 against CIGRE TB 601, hour by hour, by the wind the conductor feels.
const st = DLR.study(hours, BASE), I = st.methods.ieee, C = st.methods.cigre;
const bands = [[0, 0.5], [0.5, 1], [1, 2], [2, 4], [4, 99]];
console.log('\nCIGRE ÷ IEEE − 1, by wind speed: hours, mean, 5th and 95th percentile');
for (const [a, b] of bands) {
  const d = [];
  hours.forEach((h, i) => { if (h.V >= a && h.V < b) d.push(C.rating[i] / I.rating[i] - 1); });
  console.log(`${a}–${b} m/s`.padEnd(12), String(d.length).padStart(5), (100 * d.reduce((x, y) => x + y, 0) / d.length).toFixed(1) + '%',
    (100 * DLR.percentile(d, 5)).toFixed(1) + '%', (100 * DLR.percentile(d, 95)).toFixed(1) + '%');
}
const all = hours.map((h, i) => C.rating[i] / I.rating[i] - 1);
console.log('all hours: within 5%', (100 * all.filter(x => Math.abs(x) <= 0.05).length / all.length).toFixed(1) + '%',
  'CIGRE higher', (100 * all.filter(x => x > 0).length / all.length).toFixed(1) + '%');
