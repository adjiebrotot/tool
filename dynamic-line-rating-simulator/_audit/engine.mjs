// Dynamic Line Rating Simulator: the engine against pypacity.
// ref.json holds pypacity's own answers (pypacity-ref.py writes it); this replays each case
// through dlr-core.js and checks the two agree, then checks the parts pypacity does not cover
// (solar hour, bearings, the transient's shape, the study's bookkeeping) against hand maths.
// Run: node dynamic-line-rating-simulator/_audit/engine.mjs   (exit code 1 on a failure)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const DLR = require(join(HERE, '..', 'dlr-core.js'));
const REF = JSON.parse(readFileSync(join(HERE, 'ref.json'), 'utf8'));

let pass = 0, fail = 0;
export const check = (name, ok, detail) => { console.log((ok ? '  PASS  ' : '✗ FAIL  ') + name + (detail ? '  — ' + detail : '')); ok ? pass++ : fail++; };
const rel = (a, b) => Math.abs(a - b) / Math.max(1e-9, Math.abs(b));

function weather(c, r) {
  return { Ta: r.Ta, V: r.V, angle: DLR.attackAngle(r.dir, r.line), elev: r.elev, eps: r.eps, qs: r.alpha * r.S * c.D / 1000 };
}

console.log('Steady-state rating, IEEE 738 and CIGRE TB 601 (pypacity, ' + REF.rating.length + ' cases)');
let worst = { ieee: 0, cigre: 0 }, bad = [];
REF.rating.forEach(r => {
  const c = DLR.conductor(r.cond);
  const x = DLR.rating(r.method, c, weather(c, r), r.Tmax);
  const e = rel(x.I, r.I);
  worst[r.method] = Math.max(worst[r.method], e);
  if (e > 1e-6 || rel(x.qc, r.qc) > 1e-6 || rel(x.qr, r.qr) > 1e-6) bad.push(`${r.method} ${r.cond} Ta ${r.Ta} V ${r.V}: ${x.I.toFixed(3)} vs ${r.I.toFixed(3)} A`);
});
check('IEEE 738 rating, convection and radiation match pypacity to 1 ppm', !bad.some(b => b.startsWith('ieee')), 'worst ' + worst.ieee.toExponential(2) + (bad.length ? '; ' + bad.filter(b => b.startsWith('ieee')).slice(0, 3).join('; ') : ''));
check('CIGRE TB 601 rating, convection and radiation match pypacity to 1 ppm', !bad.some(b => b.startsWith('cigre')), 'worst ' + worst.cigre.toExponential(2) + (bad.length ? '; ' + bad.filter(b => b.startsWith('cigre')).slice(0, 3).join('; ') : ''));

console.log('Conductor temperature at a current (pypacity NSELECT = 1)');
REF.temperature.forEach(r => {
  const c = DLR.conductor(r.cond);
  const T = DLR.temperature(r.method, c, weather(c, r), r.I);
  // pypacity's CIGRE search steps 0.5 °C then interpolates; its IEEE Mueller stops at 0.049 A.
  check(`${r.method.toUpperCase()} ${r.cond} at ${r.I} A, ${r.Ta} °C, ${r.V} m/s`, Math.abs(T - r.T) < (r.method === 'cigre' ? 0.05 : 0.02), T.toFixed(3) + ' vs ' + r.T.toFixed(3) + ' °C');
});

console.log('Solar heat gain from the sun\'s position');
REF.ieeeSolar.forEach(r => {
  const q = DLR.ieeeSolar({ lat: r.lat, N: r.N, sunTime: r.sunTime, lineDeg: r.line, elev: r.elev, alpha: r.alpha, D: r.D, industrial: !!r.industrial }).qs;
  check(`IEEE lat ${r.lat}, day ${r.N}, ${r.sunTime} h, line ${r.line}°`, Math.abs(q - r.qs) < 1e-6 * Math.max(1, r.qs), q.toFixed(4) + ' vs ' + r.qs.toFixed(4) + ' W/m');
});
// TB 601's clear-sky sun from a vector: the sun's direction in Earth-fixed axes, dotted with the
// line's direction in the local east-north-up frame. No azimuth formula, so no quadrant to get
// wrong. pypacity takes the azimuth from TB 601's printed asin, which mirrors a sun that stands
// north of the east-west line, so those cases are checked against this instead.
function vectorCigreSolar(o) {
  const r = Math.PI / 180, ds = 23.3 * Math.sin(2 * Math.PI * (284 + o.N) / 365) * r;
  const w = 15 * (o.sunTime - 12) * r, f = o.lat * r, L = o.lineDeg * r;
  const s = [Math.cos(ds) * Math.cos(-w), Math.cos(ds) * Math.sin(-w), Math.sin(ds)];   // observer at longitude 0
  const E = [0, 1, 0], N = [-Math.sin(f), 0, Math.cos(f)], U = [Math.cos(f), 0, Math.sin(f)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sinHs = dot(s, U);
  if (sinHs < 0) return 0;
  const cosEta = Math.sin(L) * dot(s, E) + Math.cos(L) * dot(s, N), sinEta = Math.sqrt(Math.max(0, 1 - cosEta * cosEta));
  const IB0 = o.Ns * 1280 * sinHs / (sinHs + 0.314);
  const IBy = IB0 > 0 ? IB0 * (1 + 1.4e-4 * o.elev * (1367 / IB0 - 1)) : 0;
  const Id = (430.5 - 0.3288 * IBy) * sinHs, F = o.albedo || 0;
  return Math.max(0, o.alpha * o.D / 1000 * (IBy * (sinEta + Math.PI / 2 * F * sinHs) + Id * (1 + Math.PI / 2 * F)));
}
REF.cigreSolar.forEach(r => {
  const o = { lat: r.lat, N: r.N, sunTime: r.sunTime, lineDeg: r.line, elev: r.elev, alpha: r.alpha, D: r.D, Ns: r.Ns, albedo: r.albedo };
  const q = DLR.cigreSolar(o).qs, v = vectorCigreSolar(o);
  const north = Math.abs(v - r.qs) > 1e-6 * Math.max(1, r.qs), want = north ? v : r.qs;
  check(`CIGRE lat ${r.lat}, day ${r.N}, ${r.sunTime} h, line ${r.line}°` + (north ? ' (sun north of east-west: vector sun, pypacity mirrors it)' : ''),
    Math.abs(q - want) < 1e-6 * Math.max(1, want), q.toFixed(4) + ' vs ' + want.toFixed(4) + ' W/m' + (north ? ', pypacity ' + r.qs.toFixed(4) : ''));
});
// Southern winter morning and afternoon on the Hunter Valley line: the sun stands north of the
// east-west line all day, so a mirrored azimuth swaps the two hours' solar heat.
[9, 15].forEach(t => {
  const o = { lat: -32.47, N: 172, sunTime: t, lineDeg: 140, elev: 0, alpha: 0.5, D: 28.1, Ns: 1, albedo: 0.2 };
  const q = DLR.cigreSolar(o).qs, v = vectorCigreSolar(o);
  check(`CIGRE southern winter, lat -32.47, 21 June, ${t}:00, line 140° against a vector sun`, Math.abs(q - v) < 1e-9 * Math.max(1, v), q.toFixed(4) + ' vs ' + v.toFixed(4) + ' W/m');
});

console.log('Transient (pypacity TCDR_vs_time, TB 601, 10 s steps for an hour)');
REF.transient.forEach(r => {
  // pypacity's TB 601 transient takes Drake's aluminium and steel masses for every conductor:
  // the same heat capacity is given here as the conductor's two parts.
  const c = Object.assign({}, DLR.conductor(r.cond), { HEATOUT: r.mAlumC, HEATCORE: r.mSteelC });
  const steps = r.minutes * 60 / r.dt, hours = [];
  for (let k = 0; k <= steps; k++) hours.push({ t: k * r.dt * 1000, Ta: r.Ta, V: r.V, dir: r.dir, S: r.S, I: r.I });
  const s = { cond: c, Tmax: 100, alpha: r.alpha, eps: r.eps, lat: 30, lon: 0, lineDeg: r.line, elev: r.elev, windFactor: 1, solar: 'measured',
    load: 'file', thermal: 'transient', dt: r.dt, T0: r.T0 };
  const T = DLR.conductorTemps('cigre', hours, s);
  let m = 0;
  r.T.forEach((v, j) => { m = Math.max(m, Math.abs(T[j * 30] - v)); });
  check(`CIGRE ${r.I} A from ${r.T0} °C, ${r.Ta} °C air`, m < 1e-6, 'largest gap ' + m.toExponential(2) + ' °C over ' + r.T.length + ' points; ends ' + T[steps].toFixed(2) + ' °C');
});

console.log('Hand checks beyond pypacity');
check('attack angle folds to 0 to 90°', [[90, 0, 90], [270, 0, 90], [10, 350, 20], [180, 0, 0], [45, 225, 0], [300, 30, 90], [100, 30, 70]].every(([w, l, a]) => Math.abs(DLR.attackAngle(w, l) - a) < 1e-9));
// Solar noon at Greenwich on the March equinox is close to 12:07 UTC (equation of time about -7.5 min).
const sh = DLR.solarHour(Date.UTC(2025, 2, 20, 12, 0), 0);
check('solar hour from UTC and longitude', Math.abs(sh - (12 + DLR.eqOfTime(79) / 60)) < 1e-9 && Math.abs(sh - 11.87) < 0.03, sh.toFixed(3) + ' h');
check('solar hour moves 1 h per 15° east', Math.abs(DLR.solarHour(Date.UTC(2025, 5, 1, 3), 120) - DLR.solarHour(Date.UTC(2025, 5, 1, 3), 105) - 1) < 1e-9);
check('bearing north and east', Math.abs(DLR.bearing({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })) < 1e-9 && Math.abs(DLR.bearing({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }) - 90) < 1e-9);
const mp = DLR.midpoint({ lat: -32, lon: 115.8 }, { lat: -32.2, lon: 116.2 });
check('midpoint of two ends', Math.abs(mp.lat + 32.1) < 0.01 && Math.abs(mp.lon - 116) < 0.01, mp.lat.toFixed(4) + ', ' + mp.lon.toFixed(4));
const drake = DLR.conductor('DRAKE');
// The rating and the temperature are each other's inverse.
const w = { Ta: 30, V: 1.2, angle: 60, elev: 100, eps: 0.5, qs: 12 };
['ieee', 'cigre'].forEach(m => {
  const I = DLR.rating(m, drake, w, 85).I;
  check(m.toUpperCase() + ': temperature at the rating is the limit', Math.abs(DLR.temperature(m, drake, w, I) - 85) < 1e-3, I.toFixed(1) + ' A');
});
// Still air: natural convection alone, still a rating.
['ieee', 'cigre'].forEach(m => {
  const x = DLR.rating(m, drake, { Ta: 40, V: 0, angle: 90, elev: 0, eps: 0.5, qs: 14 }, 100);
  check(m.toUpperCase() + ': still air keeps natural convection', x.I > 400 && x.I < 900 && x.natural, x.I.toFixed(1) + ' A');
});
// The sun alone too hot for the limit rates 0 A.
check('a limit at the air temperature rates 0 A', DLR.rating('ieee', drake, { Ta: 40, V: 1, angle: 90, elev: 0, eps: 0.5, qs: 14 }, 40).I === 0);
// Transient settles on the steady state: hold one hour for 12 h.
const hold = []; for (let k = 0; k <= 12; k++) hold.push({ t: k * 3600e3, Ta: 30, V: 1, dir: 90, S: 800, I: 900 });
const sTr = { cond: drake, Tmax: 100, alpha: 0.5, eps: 0.5, lat: 0, lon: 0, lineDeg: 0, elev: 0, windFactor: 1, solar: 'measured', load: 'file', thermal: 'transient', dt: 30, T0: 30 };
const tr = DLR.conductorTemps('ieee', hold, sTr), ss = DLR.temperature('ieee', drake, DLR.heatInputs('ieee', hold[0], sTr), 900);
check('transient climbs from 30 °C to the steady state', tr[0] === 30 && tr[1] > 30 && Math.abs(tr[12] - ss) < 0.01, tr[1].toFixed(2) + ' °C after 1 h, ' + tr[12].toFixed(3) + ' vs ' + ss.toFixed(3) + ' °C');
// Measured irradiance missing falls back to the computed sun and is counted.
const st = DLR.study([{ t: Date.UTC(2025, 0, 1, 4), Ta: 25, V: 2, dir: 0, S: null }, { t: Date.UTC(2025, 0, 1, 5), Ta: 25, V: 2, dir: 0, S: 500 }],
  { cond: drake, Tmax: 75, alpha: 0.5, eps: 0.5, lat: -32, lon: 116, lineDeg: 90, elev: 0, windFactor: 1, solar: 'measured', atmosphere: 'clear', Ns: 1, albedo: 0.1,
    methods: ['ieee', 'cigre'], load: null, stat: { Ta: 40, V: 0.6, angle: 90, S: 1000 } });
check('missing irradiance falls back to the computed sun', st.fallback === 1 && st.methods.ieee.qs[0] > 0 && Math.abs(st.methods.ieee.qs[1] - 0.5 * 500 * drake.D / 1000) < 1e-9, 'fallback ' + st.fallback + ', qs ' + st.methods.ieee.qs[0].toFixed(2) + ' W/m');
check('a wind from the north meets a line running east at 90°', st.methods.ieee.angle[0] === 90, String(st.methods.ieee.angle[0]));
{
  const base = { Ta: 25, V: 2, elev: 0, eps: 0.5, qs: 0 };
  const along = DLR.rating('ieee', drake, { ...base, angle: 0 }, 75).I, across = DLR.rating('ieee', drake, { ...base, angle: 90 }, 75).I;
  const alongC = DLR.rating('cigre', drake, { ...base, angle: 0 }, 75).I, acrossC = DLR.rating('cigre', drake, { ...base, angle: 90 }, 75).I;
  check('wind along the line cools less than across it, both methods', along < across && alongC < acrossC,
    'IEEE ' + along.toFixed(0) + ' < ' + across.toFixed(0) + ' A, CIGRE ' + alongC.toFixed(0) + ' < ' + acrossC.toFixed(0) + ' A');
  check('a wind direction missing from the file meets the line at 45°', DLR.heatInputs('ieee', { t: 0, Ta: 25, V: 2, dir: null, S: 0 }, { cond: drake, lineDeg: 30, windFactor: 1, solar: 'measured', alpha: 0.5, eps: 0.5, elev: 0 }).angle === 45);
}
check('percentile', DLR.percentile([5, 1, 3, 2, 4], 50) === 3 && DLR.percentile([0, 10], 5) === 0.5);

console.log(`\n${pass} passed, ${fail} failed`);
if (import.meta.url === pathToHref()) process.exit(fail ? 1 : 0);
function pathToHref() { return 'file://' + process.argv[1]; }
export const result = () => ({ pass, fail });
