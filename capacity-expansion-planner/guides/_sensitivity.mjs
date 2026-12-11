/* The Capacity Expansion Planner guide's sensitivity chart (the tornado in "How the numbers
   work"), measured on the tool's own engine: the same cx-core.js and PSA.js build the page's
   Web Worker loads, solving the Growing grid Quick Start with one input moved at a time.
   The bars are the LCOE (present cost over discounted energy served). The figures in the
   guide's worked example come from the base run printed first.

   Run: node capacity-expansion-planner/guides/_sensitivity.mjs   (a few seconds a solve;
   prints the base case, then the rows, largest swing first, with the --lo / --hi the
   guide's .gd-tornado rows take) */
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const psa = await import(pathToFileURL(join(ROOT, 'ed-uc-simulator', 'engine', 'psa-opt.min.js')).href);
psa.logger.handler = () => {};
await import(pathToFileURL(join(ROOT, 'capacity-expansion-planner', 'cx-core.js')).href);
const CX = globalThis.CX;

const PRESET = CX.PRESETS.grow;
async function solve(opt, tech) {
  const model = CX.load(JSON.parse(JSON.stringify(PRESET.plan)));
  if (tech) tech(model);
  const res = await CX.solve(psa, model, Object.assign({}, PRESET.fields || {}, opt || {}));
  if (!res.report.ok) throw new Error(res.report.error);
  return res;
}
const byName = (m, n) => m.tech.find(e => e.name === n);

const base = await solve();
const T = base.totals;
console.log('Base: Growing grid');
console.log('  present cost $' + (T.npv / 1e9).toFixed(3) + 'bn, LCOE $' + T.avgCost.toFixed(2) + '/MWh, new capacity ' + T.built.toFixed(0) + ' MW');
base.periods.forEach((y, k) => console.log('  ' + y + '  cost $' + (T.cost[k] / 1e6).toFixed(1) + 'm  x ' + base.disc[k].toFixed(4) +
  ' = $' + (base.disc[k] * T.cost[k] / 1e6).toFixed(1) + 'm  served ' + (T.served[k] / 1e3).toFixed(0) + ' GWh'));

// One step a reader could argue about, down and up (null: that side is the base case).
const STEPS = [
  { name: 'Carbon price',          step: '$0 → $40 a tonne',            lo: null,                         hi: [{ carbon: 40 }] },
  { name: 'Discount rate (real)',  step: '7% → 4% / 10%',               lo: [{ rate: 4 }],                hi: [{ rate: 10 }] },
  { name: 'No CO2 from 2041',      step: 'off → on',                    lo: null,                         hi: [{ netZero: true, nzYear: 2041 }] },
  { name: 'Solar capital cost',    step: '$1,000 → $800 / $1,200 a kW', lo: [{}, m => { byName(m, 'Solar PV').capex = 800; }],  hi: [{}, m => { byName(m, 'Solar PV').capex = 1200; }] },
  { name: 'Demand growth',         step: '3% → 2% / 4% a year',         lo: [{ growth: 2 }],              hi: [{ growth: 4 }] },
  { name: 'Wind, most in service', step: '1,500 → 3,000 MW',            lo: null,                         hi: [{}, m => { byName(m, 'Wind').max = 3000; }] },
  { name: 'Battery capital cost',  step: '$1,200 → $900 / $1,500 a kW', lo: [{}, m => { byName(m, 'Battery').capex = 900; }], hi: [{}, m => { byName(m, 'Battery').capex = 1500; }] }
];

const rows = [];
for (const s of STEPS) {
  const lo = s.lo ? (await solve(...s.lo)).totals.avgCost - T.avgCost : 0;
  const hi = s.hi ? (await solve(...s.hi)).totals.avgCost - T.avgCost : 0;
  rows.push({ ...s, lo, hi });
}
const max = Math.max(...rows.map(r => Math.max(Math.abs(r.lo), Math.abs(r.hi))));
rows.sort((a, b) => Math.max(Math.abs(b.lo), Math.abs(b.hi)) - Math.max(Math.abs(a.lo), Math.abs(a.hi)));
const money = v => (v > 0.005 ? '+$' : v < -0.005 ? '−$' : '$') + Math.abs(v).toFixed(2);
console.log('\nLCOE change, $/MWh');
for (const r of rows)
  console.log('  ' + r.name.padEnd(24) + r.step.padEnd(30) + money(r.lo).padStart(8) + money(r.hi).padStart(9) +
    '   --lo:' + +(r.lo / max).toFixed(2) + ';--hi:' + +(r.hi / max).toFixed(2));
