/* The Load Flow Simulator guide's figures (the worked example and the tornado in "How the
   numbers work"), measured on the tool's own engine: the same lf-core.js and PSA.js build
   the page loads, solving the WSCC 9-bus Quick Start as it loads, then with one input moved
   at a time. The tornado's bars are the network's losses.

   Newton-Raphson's mismatch at each iteration comes from the audit's independent replay
   (_audit/nr-replay.mjs), which the audit holds to the tool's answers; the engine reports
   only its last one. The tool's own iteration counts are printed beside it.

   Run: node loadflow-simulator/guides/_sensitivity.mjs   (well under a second; prints the
   base case, the convergence, the DC load flow beside the AC one, then the rows, largest
   swing first, with the --lo / --hi the guide's .gd-tornado rows take) */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { acFlow, fromModel } from '../_audit/nr-replay.mjs';

const TOOL = join(dirname(fileURLToPath(import.meta.url)), '..');
const psa = await import(pathToFileURL(join(TOOL, 'engine', 'psa-pf.min.js')).href);
psa.logger.handler = () => {};
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(readFileSync(join(TOOL, 'lf-core.js'), 'utf8'), ctx, { filename: 'lf-core.js' });
const LF = ctx.LF;
LF.setTypes(psa.stdTypes());

const raw0 = LF.PRESETS.wscc9;
function solve(patch, opt) {
  const raw = JSON.parse(JSON.stringify(raw0));
  if (patch) patch(raw);
  const model = LF.load(raw);
  const res = LF.solve(psa, model, Object.assign({ method: 'ac', tol: 1e-6, seed: 'dc' }, opt || {}));
  if (!res.report.ok) throw new Error(res.report.error || 'no result');
  return { model, res };
}
const el = (m, n) => m.el.find(e => e.name === n);
const busId = (m, k) => m.el.find(e => e.c === 'Bus' && e.id === k).id;

// The base case.
const base = solve();
{
  const { model: m, res: r } = base;
  console.log('WSCC 9-bus, AC from the DC load flow: ' + r.report.iters + ' iterations, mismatch ' + r.report.mismatch.toExponential(2) + ' MW');
  for (const g of m.el.filter(e => e.c === 'Generator')) console.log('  ' + g.name + '  P ' + r.dev[g.id].p.toFixed(3) + ' MW  Q ' + r.dev[g.id].q.toFixed(3) + ' MVAr');
  for (const b of m.el.filter(e => e.c === 'Bus')) console.log('  bus ' + b.id + '  ' + r.bus[b.id].v.toFixed(4) + ' p.u.  ' + r.bus[b.id].ang.toFixed(3) + '°');
  for (const e of m.el.filter(e => LF.isBranch(e))) console.log('  ' + e.name.padEnd(9) + ' P ' + r.br[e.id].p0.toFixed(2) + '  Q ' + r.br[e.id].q0.toFixed(2) + '  loss ' + r.br[e.id].loss.toFixed(3) + ' MW  loading ' + r.br[e.id].load.toFixed(1) + '%');
  const T = r.totals;
  console.log('  generation ' + T.gen.toFixed(3) + ' MW = load ' + T.load + ' + losses ' + T.loss.toFixed(3) + '; reactive ' + T.genQ.toFixed(3) + ' MVAr from units, ' + T.loadQ + ' to loads');
}

// Newton-Raphson, iteration by iteration (the audit's replay), from both starts.
{
  const m = base.model, net = fromModel(m, LF.types), done = base.res;
  const gens = m.el.filter(e => e.c === 'Generator');
  const slack = gens.find(g => g.control === 'Slack').bus, pv = new Set(gens.filter(g => g.control === 'PV').map(g => g.bus));
  const buses = m.el.filter(e => e.c === 'Bus').map(b => b.id);
  for (const seed of ['dc', 'flat']) {
    const row = [];
    for (let k = 0; k <= 5; k++) {
      const x = acFlow(net, { seed, maxIter: k, tol: 1e-14 });
      let w = 0;
      for (const id of buses) {
        if (id === slack) continue;
        w = Math.max(w, Math.abs(x.bus[id].p - done.bus[id].p));
        if (!pv.has(id)) w = Math.max(w, Math.abs(x.bus[id].q - done.bus[id].q));
      }
      row.push(w.toExponential(3));
      if (w < 1e-10) break;
    }
    console.log('  largest mismatch (MW or MVAr) from the ' + seed + ' start, iteration 0 on: ' + row.join('  '));
  }
  for (const tol of [1e-4, 1e-6, 1e-8, 1e-10])
    console.log('  tool iterations at tolerance ' + tol + ': DC start ' + solve(null, { tol }).res.report.iters + ', flat start ' + solve(null, { tol, seed: 'flat' }).res.report.iters);
}

// The DC load flow beside the AC one.
{
  const dc = solve(null, { method: 'dc' }), m = base.model;
  console.log('DC load flow: slack ' + dc.res.dev[el(m, 'G1').id].p.toFixed(2) + ' MW (AC ' + base.res.dev[el(m, 'G1').id].p.toFixed(2) + '), losses ' + dc.res.totals.loss.toFixed(3));
  for (const e of m.el.filter(e => e.c === 'Line')) console.log('  ' + e.name.padEnd(9) + ' DC ' + dc.res.br[e.id].p0.toFixed(2) + '  AC ' + base.res.br[e.id].p0.toFixed(2));
  for (const k of [2, 3, 5]) console.log('  bus ' + k + ' angle DC ' + dc.res.bus[k].ang.toFixed(3) + '°  AC ' + base.res.bus[k].ang.toFixed(3) + '°');
}

// One step a reader could argue about, down and up (null: that side is the base case).
const set = (name, key, v) => raw => { raw.el.find(e => e.name === name)[key] = v; };
const busSet = (id, v) => raw => { raw.el.find(e => e.c === 'Bus' && e.id === id).v_mag_pu_set = v; };
const STEPS = [
  { name: 'Line 5-7',                 step: 'in service → out',        lo: null, hi: [raw => { raw.el = raw.el.filter(e => e.name !== 'Line 5-7'); }] },
  { name: 'Slack',                    step: 'G1 alone → shared by dispatch', lo: null, hi: [null, { distSlack: true, slackW: 'p_set' }] },
  { name: 'G2 output',                step: '163 → 133 / 193 MW',      lo: [set('G2', 'p_set', 133)], hi: [set('G2', 'p_set', 193)] },
  { name: 'All loads',                step: '−20% / +20%',             lo: [raw => raw.el.filter(e => e.c === 'Load').forEach(e => { e.p_set *= 0.8; e.q_set *= 0.8; })], hi: [raw => raw.el.filter(e => e.c === 'Load').forEach(e => { e.p_set *= 1.2; e.q_set *= 1.2; })] },
  { name: 'Load A active power',      step: '125 → 100 / 150 MW',      lo: [set('Load A', 'p_set', 100)], hi: [set('Load A', 'p_set', 150)] },
  { name: 'Load A reactive power',    step: '50 → 20 / 80 MVAr',       lo: [set('Load A', 'q_set', 20)], hi: [set('Load A', 'q_set', 80)] },
  { name: 'G1 voltage',               step: '1.04 → 1.00 / 1.08 p.u.', lo: [busSet(1, 1.00)], hi: [busSet(1, 1.08)] }
];
const L0 = base.res.totals.loss, rows = [];
const detail = (lab, x) => {
  const m = x.model, r = x.res, g1 = el(m, 'G1'), v = m.el.filter(e => e.c === 'Bus').map(b => r.bus[b.id].v);
  const t2 = el(m, 'T2');
  console.log('  ' + lab.padEnd(34) + ' it ' + r.report.iters + '  G1 ' + r.dev[g1.id].p.toFixed(2) + ' MW / ' + r.dev[g1.id].q.toFixed(2) + ' MVAr' +
    '  G2 ' + r.dev[el(m, 'G2').id].p.toFixed(2) + ' / ' + r.dev[el(m, 'G2').id].q.toFixed(2) + '  G3 ' + r.dev[el(m, 'G3').id].p.toFixed(2) + ' / ' + r.dev[el(m, 'G3').id].q.toFixed(2) +
    '  losses ' + r.totals.loss.toFixed(3) + '  bus 5 ' + r.bus[5].v.toFixed(4) + ' p.u. ' + r.bus[5].ang.toFixed(2) + '°' +
    '  lowest ' + Math.min(...v).toFixed(4) + '  T2 ' + r.br[t2.id].load.toFixed(1) + '%');
};
console.log('\nEach step (the base first):');
detail('base', base);
for (const s of STEPS) {
  let lo = 0, hi = 0;
  if (s.lo) { const x = solve(...s.lo); lo = x.res.totals.loss - L0; detail(s.name + ', lowered', x); }
  if (s.hi) { const x = solve(...s.hi); hi = x.res.totals.loss - L0; detail(s.name + ', ' + (s.lo ? 'raised' : s.step.split('→ ')[1]), x); }
  rows.push({ ...s, lo, hi });
}
const max = Math.max(...rows.map(r => Math.max(Math.abs(r.lo), Math.abs(r.hi))));
rows.sort((a, b) => Math.max(Math.abs(b.lo), Math.abs(b.hi)) - Math.max(Math.abs(a.lo), Math.abs(a.hi)));
const mw = v => (v > 0.0005 ? '+' : v < -0.0005 ? '−' : '') + Math.abs(v).toFixed(3);
console.log('\nLosses change, MW (base ' + L0.toFixed(3) + ')');
for (const r of rows)
  console.log('  ' + r.name.padEnd(24) + r.step.padEnd(32) + mw(r.lo).padStart(8) + mw(r.hi).padStart(9) +
    '   --lo:' + +(r.lo / max).toFixed(2) + ';--hi:' + +(r.hi / max).toFixed(2));
