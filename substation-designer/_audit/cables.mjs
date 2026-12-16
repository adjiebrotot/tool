// Run with node substation-designer/_audit/cables.mjs
import assert from 'node:assert/strict';
import { DEFS, resolveParams } from '../builder/js/library.js';
import { classOf } from '../builder/js/classes.js';
import { blankDesign } from '../builder/js/model.js';
import { addRoute, moveRoute, moveNode } from '../builder/js/net.js';
import { layout } from '../builder/js/layout.js';
import { schedule } from '../builder/js/schedule.js';

const pits = (S, kind) => S.site.pits.filter(p => p[2] === kind);
for (const first of ['road', 'trench']) {
  const d = blankDesign();
  const road = () => addRoute(d, 'road', [40, 10], [40, 70])[0];
  const trench = () => addRoute(d, 'trench', [10, 30], [100, 30])[0];
  const [id, t] = first === 'road' ? [road(), trench()] : [trench(), road()].reverse();
  const S = layout(d);
  assert.equal(d.items.length, 2);
  assert.equal(pits(S, 'draw').length, 2);
  for (const [x] of pits(S, 'draw')) assert.ok(Math.abs(x - 40) > 2.25 + 0.15 + 0.6);
  const rows = schedule(S, d);
  assert.equal(rows.find(q => q.item === 'Duct crossings').qty + rows.find(q => q.item === 'Cable trenches').qty, 90);
  d.items.find(i => i.id === id).P.W = 7;
  moveRoute(d, id, 20, 0);
  for (const [x] of pits(layout(d), 'draw')) assert.ok(Math.abs(x - 60) > 3.5 + 0.15 + 0.6);
  d.items = d.items.filter(i => i.id !== id);
  assert.equal(layout(d).items[t].out.run, 90);
  addRoute(d, 'trench', [60, 10], [60, 60]);
  assert.equal(pits(layout(d), 'joint').length, 1);
  assert.equal(moveNode(d, 'trench', [60, 30], [63, 34]), 4);
}

// A skew crossing must clear the rotated pit corners, including on the
// second road. Neither crossing should sever the editable centre line.
{
  const d = blankDesign();
  for (const x of [35, 80]) addRoute(d, 'road', [x, 5], [x, 85]);
  const [id] = addRoute(d, 'trench', [10, 10], [110, 70]);
  const S = layout(d);
  assert.equal(S.net[id].ducts.length, 2);
  assert.equal(pits(S, 'draw').length, 4);
  for (const [x] of pits(S, 'draw')) for (const centre of [35, 80]) {
    assert.ok(Math.abs(x - centre) > 2.25 + 0.15 + 0.6 * 1.6 / Math.hypot(1, 0.6));
  }
}

// A branch return crosses this trench outside the width of the straight road.
{
  const d = blankDesign();
  addRoute(d, 'road', [10, 40], [100, 40]);
  addRoute(d, 'road', [50, 40], [50, 80]);
  const [t] = addRoute(d, 'trench', [54, 10], [54, 80]);
  const S = layout(d);
  const [a, b] = S.net[t].ducts[0];
  assert.ok(b - a > 7);
  for (const q of S.items[t].out.prims.filter(q => q.m === 'tcov')) {
    assert.ok(q.c[0] + q.s[0] / 2 <= a || q.c[0] - q.s[0] / 2 >= b);
  }
}

for (const kv of [33, 132, 400]) for (const support of ['common', 'individual']) {
  const c = classOf(kv);
  for (const type of ['cse', 'ct', 'vt', 'cvt']) {
    const def = DEFS[type], P = resolveParams(def, { support }, c);
    const { prims } = def.build(P, { c, ph: [-c.p, 0, c.p], live: [] });
    const link = type === 'cse';
    const leads = prims.filter(q => q.k === 'tube' && (link ? q.m === 'cu' : q.m === 'steel' && q.r === 0.022));
    assert.equal(leads.length, 3);
    const box = prims.find(q => q.k === 'box' && q.m === 'cab' && q.s[0] === (link ? 0.3 : 0.4) && q.s[1] === (link ? 0.6 : 0.26));
    for (const { pts } of leads) {
      assert.ok(pts.at(-1).every((v, i) => Math.abs(v - box.c[i]) <= box.s[i] / 2 + 1e-8));
      assert.ok(pts.length > 5);
    }
    if (link && kv === 132) {
      const startZ = P.supH - 1.3 + 0.09, endZ = leads[0].pts.at(-1)[2];
      const midY = (-c.p + leads[0].pts.at(-1)[1]) / 2;
      assert.ok(leads[0].pts.some(([, y, z]) => Math.abs(y - midY) < 0.12 && z < (startZ + endZ) / 2 - 0.08));
    }
    assert.equal(new Set(leads.map(q => q.pts.at(-1).join())).size, 3);
  }
}
console.log('Cable terminations, road crossings, quantities and trench junctions passed.');
