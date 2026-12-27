/* The figures of the guide's worked example and of "What moves it most", from the tool's own engine:
     node cable-designer-simulator/guides/_sensitivity.mjs worked
     node cable-designer-simulator/guides/_sensitivity.mjs move */
import { QUICKSTARTS } from '../builder/js/templates.js';
import { run } from '../builder/js/engine/run.js';
import * as M from '../builder/js/model.js';

const what = process.argv[2] || 'worked', Q = QUICKSTARTS.find(q => q.id === 'flat132'), base = () => M.clean(Q.doc());
const go = f => { const d = base(); if (f) f(d); return run(d, () => {}); }, A = o => o.rep.circuits[0].I;
const cond = (d, a, dia) => { const c = d.cables[0]; c.con.area = a; c.con.d = dia; };
if (what === 'worked') {
  const o = go(), s = o.std; console.log('FEM', A(o).toFixed(1), 'A'); o.rep.cables.forEach(k => console.log(k.name, k.Tc.toFixed(2), k.Ts.toFixed(2), k.Tj.toFixed(2), 'W', k.Wc.toFixed(3), k.Wd.toFixed(3), k.Ws.toFixed(3), 'Rac', (k.Rac * 1e6).toFixed(3), 'l1', k.l1.toFixed(4)));
  console.log('IEC', s.circuits[0].I.toFixed(1)); s.cables.forEach(k => console.log(JSON.stringify(k, (a, b) => typeof b === 'number' ? +b.toPrecision(6) : b)));
  console.log(o.nodes, 'nodes', o.tris, 'triangles', o.passes, 'passes');
} else {
  const b = A(go()), T = [
    ['Sheaths bonded at both ends', null, d => { d.circuits[0].bond = 'both'; }], ['Conductor 630 to 400 / 1000 mm2', d => cond(d, 400, 23.8), d => cond(d, 1000, 38.7)],
    ['Soil resistivity 1 to 0.7 / 1.5', d => { d.scene.rho = 0.7; }, d => { d.scene.rho = 1.5; }], ['Soil temperature 20 to 10 / 30', d => { d.scene.tSoil = 10; }, d => { d.scene.tSoil = 30; }],
    ['Dry-out over 50 C to 2.5', null, d => { d.scene.dry = true; d.scene.tCrit = 50; d.scene.rhoDry = 2.5; }], ['Second circuit, 1 m clear', null, d => { const c = M.clone(d.circuits[0]); c.id = 'c2'; c.name = 'Circuit 2'; c.x = 1.5; d.circuits.push(c); }],
    ['Spacing 250 to 100 / 500 mm', d => { d.circuits[0].s = 100; }, d => { d.circuits[0].s = 500; }], ['Depth 1 to 0.7 / 2 m', d => { d.circuits[0].d = 0.7; }, d => { d.circuits[0].d = 2; }], ['Conductor limit 90 to 80 C', d => { d.cables[0].lim.c = 80; }, null]];
  console.log('base', b.toFixed(1)); for (const [n, lo, hi] of T) { const f = q => q ? (v => `${v.toFixed(0)} A (${((v / b - 1) * 100).toFixed(1)}%)`)(A(go(q))) : '-'; console.log(n.padEnd(36), f(lo).padEnd(18), f(hi)); }
}
