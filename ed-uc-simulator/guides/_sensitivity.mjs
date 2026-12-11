/* The ED/UC Simulator guide's figures (the worked examples and the tornado in "How the
   numbers work"), measured on the tool's own engine: the same ed-core.js and PSA.js build
   the page's Web Worker loads, solving the Quick Start networks as they load.
   The worked examples come from the base runs printed first: PJM 5-bus and Three units at
   18:00. The tornado moves one input of PJM 5-bus at a time; its bars are the day's
   operating cost.

   Run: node ed-uc-simulator/guides/_sensitivity.mjs   (a second or two a solve; prints
   the base cases, the PJM 5-bus shift factors on line D-E, the Three units modes, then the
   rows, largest swing first, with the --lo / --hi the guide's .gd-tornado rows take) */
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const psa = await import(pathToFileURL(join(ROOT, 'ed-uc-simulator', 'engine', 'psa-opt.min.js')).href);
psa.logger.handler = () => {};
await import(pathToFileURL(join(ROOT, 'ed-uc-simulator', 'ed-core.js')).href);
const ED = globalThis.ED;
ED.setTypes(psa.stdTypes());

async function solve(preset, patch, opt) {
  const P = ED.PRESETS[preset];
  const raw = JSON.parse(JSON.stringify(P.model));
  if (patch) patch(raw);
  const res = await ED.solve(psa, ED.load(raw), Object.assign({}, P.opts, opt || {}));
  if (!res.report.ok) throw new Error(preset + ': ' + (res.report.error || res.report.status));
  return { model: ED.load(raw), res, hour: P.hour };
}
const el = (raw, n) => raw.el.find(e => e.name === n);
const usd = v => '$' + Math.round(v).toLocaleString('en-US');
function hour(x, h, label) {
  const { model, res } = x, out = [];
  for (const e of model.el) {
    if (e.c === 'Bus') out.push('price ' + ED.nameOf(e) + ' ' + res.bus[e.id].price[h].toFixed(2));
    if (e.c === 'Generator') out.push(ED.nameOf(e) + ' ' + res.dev[e.id].p[h].toFixed(2) + ' MW' + (res.dev[e.id].status ? (res.dev[e.id].status[h] ? ' (on)' : ' (off)') : ''));
    if (e.c === 'Line') out.push('flow ' + ED.nameOf(e) + ' ' + res.br[e.id].p0[h].toFixed(2));
  }
  console.log('  ' + label + ', hour ' + h + ':\n    ' + out.join('\n    '));
}
function summary(name, x) {
  const T = x.res.totals;
  console.log(name + ': cost ' + usd(T.cost) + ' (energy ' + usd(T.costs.energy) + ', start-up ' + usd(T.costs.start) +
    '), average price $' + T.avgPrice.toFixed(2) + '/MWh, starts ' + T.starts + ', pricing ' + x.res.report.pricing);
}

// PJM 5-bus: the base day and its peak hour.
const pjm = await solve('pjm5');
summary('PJM 5-bus', pjm);
hour(pjm, pjm.hour, 'PJM 5-bus');

/* Shift factors on D-E from the line reactances (DC power flow, reference E): how much of
   one MW injected at a bus and taken out at E flows from D to E. With D-E full from E to D,
   each price is Brighton's plus the line's shadow price times that bus's factor. */
{
  const raw = ED.PRESETS.pjm5.model, buses = raw.el.filter(e => e.c === 'Bus'), ix = {};
  buses.forEach((b, i) => { ix[b.id] = i; });
  const n = buses.length, lines = raw.el.filter(e => e.c === 'Line');
  const B = Array.from({ length: n }, () => new Array(n).fill(0));
  for (const l of lines) { const i = ix[l.bus0], j = ix[l.bus1], y = 1 / l.x; B[i][i] += y; B[j][j] += y; B[i][j] -= y; B[j][i] -= y; }
  const ref = ix[el(raw, 'E').id], keep = [...Array(n).keys()].filter(k => k !== ref);
  // Invert the reduced matrix by Gauss-Jordan.
  const m = keep.length, A = keep.map((r, a) => keep.map(c => B[r][c]).concat(keep.map((_, b) => +(a === b))));
  for (let c = 0; c < m; c++) {
    let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c]; for (let k = 0; k < 2 * m; k++) A[c][k] /= d;
    for (let r = 0; r < m; r++) if (r !== c) { const f = A[r][c]; for (let k = 0; k < 2 * m; k++) A[r][k] -= f * A[c][k]; }
  }
  const X = Array.from({ length: n }, () => new Array(n).fill(0));
  keep.forEach((r, a) => keep.forEach((c, b) => { X[r][c] = A[a][m + b]; }));
  const de = el(raw, 'D-E'), i = ix[de.bus0], j = ix[de.bus1];
  const ptdf = buses.map((_, k) => (X[i][k] - X[j][k]) / de.x);
  const pr = b => pjm.res.bus[b.id].price[pjm.hour];
  const C = el(raw, 'C'), E = el(raw, 'E');
  const mu = (pr(C) - pr(E)) / ptdf[ix[C.id]];
  console.log('  shift factors on D-E (reference E) and price = $' + pr(E).toFixed(2) + ' + ' + mu.toFixed(2) + ' x factor:');
  buses.forEach((b, k) => console.log('    ' + ED.nameOf(b) + '  ' + ptdf[k].toFixed(4) + '  $' + (pr(E) + mu * ptdf[k]).toFixed(2) + '  (tool $' + pr(b).toFixed(2) + ')'));
}
summary('PJM 5-bus, line limits off', await solve('pjm5', null, { limits: false }));

// Three units: the peak hour and the four ways to solve it.
const uc3 = await solve('uc3');
summary('Three units', uc3);
hour(uc3, uc3.hour, 'Three units');
for (const mode of ['lin', 'edm', 'ed']) {
  const x = await solve('uc3', null, { mode });
  summary('Three units, ' + mode, x);
  hour(x, uc3.hour, mode);
}
summary('Three units, peaker minimum 0', await solve('uc3', raw => { el(raw, 'Peaker').p_min_pu = 0; }));
summary('Three units, demand 680 MW', await solve('uc3', raw => { el(raw, 'Demand').p_set = 680; }));

// One step a reader could argue about, down and up (null: that side is the base case).
const set = (name, key, v) => raw => { el(raw, name)[key] = v; };
const STEPS = [
  { name: 'Brighton marginal cost', step: '$10 → $5 / $15',          lo: [set('Brighton', 'marginal_cost', 5)],  hi: [set('Brighton', 'marginal_cost', 15)] },
  { name: 'Demand',                 step: '−10% / +10%',             lo: [raw => raw.el.filter(e => e.c === 'Load').forEach(e => { e.p_set *= 0.9; })], hi: [raw => raw.el.filter(e => e.c === 'Load').forEach(e => { e.p_set *= 1.1; })] },
  { name: 'D-E rating',             step: '240 → 200 / 280 MW',      lo: [set('D-E', 's_nom', 200)],             hi: [set('D-E', 's_nom', 280)] },
  { name: 'Solitude marginal cost', step: '$30 → $25 / $35',         lo: [set('Solitude', 'marginal_cost', 25)], hi: [set('Solitude', 'marginal_cost', 35)] },
  { name: 'Park City marginal cost', step: '$15 → $10 / $20',        lo: [set('Park City', 'marginal_cost', 10)], hi: [set('Park City', 'marginal_cost', 20)] },
  { name: 'Sundance marginal cost', step: '$40 → $35 / $45',         lo: [set('Sundance', 'marginal_cost', 35)], hi: [set('Sundance', 'marginal_cost', 45)] },
  { name: 'Brighton rating',        step: '600 → 500 / 700 MW',      lo: [set('Brighton', 'p_nom', 500)],        hi: [set('Brighton', 'p_nom', 700)] },
  { name: 'A-B rating',             step: '400 → 300 / 500 MW',      lo: [set('A-B', 's_nom', 300)],             hi: [set('A-B', 's_nom', 500)] }
];
const base = pjm.res.totals.cost, rows = [];
for (const s of STEPS) {
  const lo = s.lo ? (await solve('pjm5', ...s.lo)).res.totals.cost - base : 0;
  const hi = s.hi ? (await solve('pjm5', ...s.hi)).res.totals.cost - base : 0;
  rows.push({ ...s, lo, hi });
}
const max = Math.max(...rows.map(r => Math.max(Math.abs(r.lo), Math.abs(r.hi))));
rows.sort((a, b) => Math.max(Math.abs(b.lo), Math.abs(b.hi)) - Math.max(Math.abs(a.lo), Math.abs(a.hi)));
const money = v => (v > 0.5 ? '+$' : v < -0.5 ? '−$' : '$') + Math.round(Math.abs(v)).toLocaleString('en-US');
console.log('\nPJM 5-bus day cost change (base ' + usd(base) + ')');
for (const r of rows)
  console.log('  ' + r.name.padEnd(25) + r.step.padEnd(22) + money(r.lo).padStart(9) + money(r.hi).padStart(10) +
    '   --lo:' + +(r.lo / max).toFixed(2) + ';--hi:' + +(r.hi / max).toFixed(2));
