// node substation-designer/_audit/arrangements.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate, lastFit } from '../builder/js/generator.js';
import { runChecks } from '../builder/js/checks.js';
import { area, xyToLL } from '../builder/js/plot.js';
import { edgeRoom } from '../builder/js/clearances.js';
import { layout } from '../builder/js/layout.js';
import { blankDesign, normalise, figs } from '../builder/js/model.js';
import { bundleParts } from '../builder/js/parts/structures.js';

const templates = JSON.parse(readFileSync(new URL('../builder/templates.json', import.meta.url)));
const site = { ...templates.dist66.options, siteMode: 'fixed' };
assert.equal(generate({ ...site, W: 30, D: 30, scheme: 'dbb' }), null);
assert.match(lastFit.message, /single busbar/i);
assert.match(lastFit.message, /×/);
for (const ll of [
  [[0,0],[0,0.0003],[0.0003,0.0003],[0.0003,0]],
  [[0,0],[0.002,0.002],[0.002,0],[0,0.002]]
]) {
  assert.equal(generate({ ...site, plot: { ll } }), null);
  assert.equal(lastFit.ok, false);
  assert.ok(lastFit.message);
}
const notch = [[0,0],[20,0],[20,20],[11,20],[10,9],[9,20],[0,20]];
assert.ok(edgeRoom([3,15],[17,15],notch) < 0);
assert.equal(edgeRoom([3,8],[17,8],notch), 1);
// All four corners of this road are on the land, but its kerbs cross
// the cutout. Moving the same piece below the notch must clear it.
const bridge = blankDesign();
bridge.site.land = [[0,0],[100,0],[100,100],[65,100],[65,50],[35,50],[35,100],[0,100]];
bridge.items.push({ id: 'rd', type: 'road', x: 50, y: 75, rot: 0, P: { W: 5, L: 70 } });
const roadOutside = d => runChecks(layout(d),d).some(f => f.o === 'rd' && f.code === 'boundary');
assert.ok(roadOutside(normalise(bridge)));
bridge.items[0].y = 25;
assert.ok(!roadOutside(normalise(bridge)));

const { W,D } = templates.sec132.design.site;
const rotated = generate({ ...templates.sec132.options, siteMode: 'fixed', W: D, D: W });
assert.ok(rotated, lastFit?.message);
assert.equal(lastFit.angle, 90);
assert.deepEqual([rotated.site.W,rotated.site.D], [D,W]);

function inspect(raw) {
  assert.ok(raw, lastFit?.message);
  const d = normalise(JSON.parse(JSON.stringify(raw)));
  const S = layout(d);
  assert.deepEqual(runChecks(S,d).filter(c => c.sev === 'error'), []);
  return { d, S };
}
inspect(rotated);

// Reconstruct the five-sided 184,657 m² plot. Its spare land cannot
// separate leads that terminate on opposite sides of a narrow tank.
const outline = [[0,45],[207,0],[209,242],[166,302],[0,328]];
const scale = Math.sqrt(184657 / area(outline));
const ll = xyToLL(outline.map(p => p.map(v => v * scale)), { lat: 0, lon: 100, a: 78 });
const outdoor = { kv: 500, lv: 132, mva: 15, lines: 2, spares: 0, busType: 'tubular', lvFeeders: 2 };
for (const txs of [2,3]) {
  const { d, S } = inspect(generate({ ...outdoor, txs, siteMode: 'fixed', plot: { ll, access: -1 } }));
  assert.ok(lastFit.ok);
  assert.equal(d.site.land.length, 5);
  assert.ok(Math.abs(area(d.site.land) - 184657) < 10);
  assert.equal(S.yards[0].sf.Npp, 5000);
  const units = d.items.filter(t => t.type === 'tx');
  assert.equal(units.length, txs);
  for (const t of units) {
    const { P, term } = S.items[t.id];
    assert.deepEqual([P.hv, P.lv, P.mva], [500,132,15]);
    assert.ok(!term.hvCable && !term.lvCable);
    for (const [i,w] of ['hv','lv'].entries())
      assert.ok(d.yards[i].bays.some(b => b.feeds?.item === t.id && b.feeds.w === w));
  }
  // Restoring the narrow cover alone must still fail the cross-yard check.
  delete units[0].P.W;
  assert.ok(runChecks(layout(d),d).some(f => f.code === 'wire' && /Incomer/.test(f.title) && /Allow 5000 mm/.test(f.text)));
}
// Bundled leads on a taller transformer, a line trap beside the gantry,
// and a wide lower yard with a large tubular jumper over the arrester.
inspect(generate({ ...outdoor, kv: 275, mva: 500 }));
inspect(generate({ ...outdoor, kv: 330 }));
inspect(generate({ ...outdoor, lv: 220 }));

assert.equal(generate({ ...templates.dist66.options, kv: 33, scheme: 'mtb' }), null);
assert.match(lastFit.message, /pantograph/);
const rack = inspect(generate({ ...templates.dist66.options, kv: 33, mva: 5, txs: 3 }));
assert.equal(lastFit, null);
const y = rack.d.yards[0];
assert.equal(figs(y).p, 1.5);
assert.equal(figs(y).W, 6.45);
const tx = y.bays.find(b => b.kind === 'tx'), line = y.bays.find(b => b.kind === 'line');
assert.equal(tx.side, -line.side);
assert.deepEqual(tx.eq.map(e => e.type), ['ds','cb','vt','ct','sa']);
assert.deepEqual(line.eq.map(e => e.type), ['ds','cb','ct','ds','vt','sa','gantry']);

const dbb = inspect(generate({ ...templates.dbb150.options, txs: 3, spares: 0, dsType: 'pg' }));
assert.deepEqual(dbb.d.yards[0].bays.map(b => b.name),
  ['Line 1','Line 2','Transformer 1','Bus coupler','Transformer 2','Transformer 3','Line 3','Line 4']);
for (const b of dbb.S.bays.filter(b => b.bay.kind !== 'coupler' && !b.indoor)) {   // (the 20 kV switchboard's panels have no selectors)
  const selectors = b.placed.filter(r => r.el.bus);
  assert.equal(selectors.filter(r => r.P.state === 'open').length, 1);
  for (const r of selectors) for (const [k,t] of r.term.entries()) {
    assert.ok(b.conds.some(c => c.k === k && [c.local[0],c.local.at(-1)].some(p =>
      p.every((v,i) => Math.abs(v-t.b[i]) < 1e-6))), 'collector on phase side terminal');
  }
}
const { d,S } = inspect(templates.zone132.design);
const incoming = S.bays.find(b => b.bay.kind === 'line');
// The line's downlead drops off the gantry's dead end onto the equipment nearest it, and the shunt
// equipment along the bay is looped in on its top terminal at terminal height (NGED 145 kV
// standard elevation GCS0019-2), with no taps off a lead strung high over it
const at = (p, t) => p.every((v,i) => Math.abs(v-t[i]) < 1e-6);
const gan = incoming.placed.find(r => r.el.type === 'gantry');
const first = incoming.placed.filter(r => r !== gan).sort((a,b) => Math.abs(gan.el.x-a.el.x) - Math.abs(gan.el.x-b.el.x))[0];
assert.ok(!incoming.conds.some(c => c.kind === 'tee'), 'no shunt taps off the downlead');
for (const [k,t] of first.term.entries()) {
  const lead = incoming.conds.find(c => c.kind === 'run' && c.k === k && at(c.local[0], t.t));
  assert.ok(lead && lead.local.at(-1)[2] > gan.P.beamZ - 3, 'downlead onto the equipment nearest the gantry');
  // a slack drop: steep off the clamp, easing onto the terminal from above, never below it
  const pts = lead.local, z0 = t.t[2];
  assert.ok(pts.every(p => p[2] >= z0 - 1e-6), 'downlead hangs no lower than its terminal');
  const s = (a, b) => Math.atan2(b[2]-a[2], Math.abs(b[0]-a[0])) * 180 / Math.PI;
  assert.ok(s(pts.at(-2), pts.at(-1)) > 50 && s(pts[0], pts[1]) < 20, 'downlead steep at the clamp, gentle at the terminal');
}
for (const r of incoming.placed.filter(r => ['sa','cvt'].includes(r.el.type))) {
  for (const [k,t] of r.term.entries())
    assert.ok(incoming.conds.some(c => c.kind === 'run' && c.k === k && [c.local[0],c.local.at(-1)].some(p => at(p,t.t))), 'shunt looped in on its top terminal');
}
const buses = d.yards.flatMap(y => y.buses.map(b => b.id));
assert.equal(new Set(buses).size, buses.length);
const units = d.items.filter(t => t.type === 'tx');
assert.equal(new Set(units.map(t => t.ner)).size, units.length);
for (const t of units) {
  const ner = S.items[t.ner];
  assert.equal(S.nerOf.get(t.id).id,t.ner);
  const lv = S.connections.find(c => c.kind === 'lvNeutral' && c.o === t.id);
  assert.deepEqual(lv.pts[0],S.items[t.id].term.ln);
  assert.deepEqual(lv.pts.at(-1),ner.toWorld(ner.out.entry));
  assert.ok(S.connections.some(c => c.kind === 'earth' && c.o === t.ner && c.pts.at(-1)[2] === -0.6));
}
const missing = structuredClone(d);
missing.items = missing.items.filter(i => i.id !== units[0].ner);
const broken = layout(missing);
assert.ok(runChecks(broken,missing).some(c => c.code === 'neutral'));
assert.ok(!broken.connections.some(c => c.o === units[0].id && c.kind === 'lvNeutral'));

// Deliberately inject geometry errors, independently of the bay centre lines.
const lead = S.prims.find(p => p.k === 'tube' && p.phase === 0 && p.L === 'cond');
const base = S.prims.find(p => p.m === 'conc' && p.k === 'box' && p.L === 'eq');
S.prims.push({ ...lead, phase: 1 }, { ...base, o: 'other', yaw: 0.5 }, { ...base, c: [-1,1,0] });
const findings = runChecks(S,d);
for (const code of ['wire','foundation','boundary']) assert.ok(findings.some(f => f.code === code),code);
const quad = bundleParts([[0,0,8],[0,0,5]],4,0.02,{t0:0.5,t1:0.5}).filter(p => p.k === 'tube');
assert.equal(new Set(quad.map(p => p.pts[1].join())).size,4);
assert.ok(quad.every(p => p.pts[0][2] === 8 && p.pts.at(-1)[2] === 5));
// Forms that once stopped the Quick Builder with a clearance of its own making, on any size of
// plot: a small transformer at 220 kV (its tank too short for the bushings' spacing), the lower
// yard's incomers under the road (transfer bus, breaker and a half), station service from a 110 kV
// board, the 330 kV gantries, the 400 and 500 kV section breaker and its busbar ends, 33 kV
// double busbar posts and breaker-and-a-half portals, the 275 kV bundles on a 250 MVA tank
for (const o of [
  { kv: 220, mva: 15, siteMode: 'fixed', W: 400, D: 300 },
  { kv: 132, scheme: 'mtb', lvMode: 'outdoor' }, { kv: 132, scheme: 'bh', lvMode: 'outdoor' },
  { kv: 220, lv: 110, lvMode: 'indoor' }, { kv: 330 },
  { kv: 400, scheme: 'sbbs' }, { kv: 500, scheme: 'sbbs', busType: 'tubular' },
  { kv: 33, scheme: 'dbb', lv: 11, lvMode: 'indoor' }, { kv: 33, scheme: 'bh', lv: 11, lvMode: 'indoor' },
  { kv: 275, lv: 33, mva: 250 },
]) inspect(generate(o));

// The reader's turn of the yard in a plot of their own: each quarter anticlockwise, the gate going
// round with it, the land as they gave it; none (or 'auto') builds as before the option
const own = { siteMode: 'fixed', W: 220, D: 200 };
for (let q = 0; q < 4; q++) {
  const t = inspect(generate({ ...own, turn: q * 90 }));
  assert.equal(lastFit.angle, q * 90);
  assert.deepEqual([t.d.site.W, t.d.site.D], [220, 200]);
  assert.equal(t.d.site.gateSide, ['w','s','e','n'][q]);
  assert.equal(t.d.yards[0].rot, q * 90);
}
const plain = generate(own), auto = generate({ ...own, turn: 'auto' });
assert.deepEqual([auto.site, auto.yards, auto.items], [plain.site, plain.yards, plain.items]);
const lat = 250 / 111320, lon = 200 / 111320;
const field = { ll: [[0,0],[0,lon],[lat,lon],[lat,0]].map(([a,b]) => [-6.2 + a, 106.8 + b]), access: -1 };
for (const q of [1, 2]) {
  inspect(generate({ ...own, plot: field, turn: q * 90 }));
  assert.equal(lastFit.turns, q);
}

console.log('Site refusals, rotation, turns, AIS rows, phase contacts, neutral circuits, geometry checks and the Quick Builder regressions passed.');
