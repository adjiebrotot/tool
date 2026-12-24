// node substation-designer/_audit/lines.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate } from '../builder/js/generator.js';
import { layout } from '../builder/js/layout.js';
import { normalise, findAny, newEl, newYard, blankDesign } from '../builder/js/model.js';
import { retermLine } from '../builder/js/edit.js';
import { sldScene } from '../builder/js/sld.js';
import { bundleN } from '../builder/js/parts/structures.js';
import { ruleIssues } from '../builder/js/rules.js';
import { runChecks } from '../builder/js/checks.js';
import { dxf } from '../builder/js/dxf.js';

const presets = JSON.parse(readFileSync(new URL('../builder/templates.json', import.meta.url)));
const near = (a, b, tol = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) < tol);
function checkLines(d) {
  d.draw.tl = true;
  const S = layout(d);
  const wires = S.prims.filter(q => q.L === 'tl' && q.k === 'tube');
  for (const T of S.lines) {
    for (const F of T.set) {
      const lat = p => p[1] * F.u[0] - p[0] * F.u[1];
      const sorted = pts => pts.slice().sort((a, b) => lat(a) - lat(b));
      const side = T.set.length === 2 && F === T.set[0] ? T.c2 : T.c1;
      const targets = sorted(F.cable ? T.cab : side);
      assert.equal(targets.length, 3);
      if (F.cable) assert.equal(side.length, 0);
      else {
        assert.equal(T.cab.length, 0);
        if (T.set.length === 1) assert.ok(Math.abs(lat(T.at) - lat(F.mid)) < 1e-6);
      }
      const paths = sorted(F.ends).map((a, i) => {
        // Pair by physical order independently of the router, including reversed diameters.
        // A bundle's sub-conductors leave their own dead-ends on the gantry's yoke, up to half the
        // bundle spacing either side of the phase's end (and above and below it in a quad).
        const spans = wires.filter(q => near(q.pts[0], a, bundleN(F.Um) > 1 ? 0.23 : 1e-6) && near(q.pts.at(-1), targets[i]));
        assert.equal(spans.length, F.cable ? 1 : bundleN(F.Um), F.R.bay.name);
        for (const q of spans) {
          if (F.cable) assert.ok(q.hid && q.pts.every(p => p[2] === -1.2));
          else {
            assert.equal(q.m, 'cond');
            assert.ok(q.pts[Math.floor(q.pts.length / 2)][2] < (a[2] + targets[i][2]) / 2);
          }
        }
        return spans.map(q => q.pts.map(lat));
      });
      if (!F.cable) for (let i = 1; i < 3; i++) {
        for (const l of paths[i - 1]) for (const r of paths[i]) assert.ok(l.every((x, k) => x < r[k]), 'phases cross in plan');
      }
    }
    // (a shield wire to each peak, but where the site has none but those run by hand)
    if (!T.cab.length) for (const tip of T.ew) {
      assert.equal(wires.filter(q => q.m === 'steelw' && near(q.pts.at(-1), tip)).length, d.site.ew === 'none' ? 0 : 1);
    }
  }
  return S;
}

// The templates have no lightning masts and no shield wires (Quick Builder's defaults), so the only
// finding is that nothing shields them. As a design was laid out before, with a shield wire on every
// gantry and portal (no site.ew saved), the wires land on their clamps and shield what they reach.
// Laid out again with masts, they alone cover all but a few points of the largest yards.
const none = 'No lightning shielding', unshielded = 'Conductors outside the shielded zone';
const told = (S, d) => runChecks(S, d).filter(f => f.sev === 'error' || f.sev === 'warn');
for (const [id, { design, options }] of Object.entries(presets)) {
  const d = normalise(design), S = checkLines(d);
  const masts = d.items.some(i => i.type === 'mast');
  assert.equal(d.site.ew, 'none', id);
  assert.equal(S.ew.n, 0, id + ': a shield wire nobody asked for');
  assert.deepEqual(told(S, d).filter(f => masts || f.title !== none).map(f => f.title), [], id);
  const old = JSON.parse(JSON.stringify(design)); delete old.site.ew;
  const dw = normalise(old), Sw = checkLines(dw), ew = Sw.ew;
  assert.ok(!('ew' in dw.site), id + ': a design saved before keeps its shield wires');
  assert.deepEqual(told(Sw, dw).filter(f => masts || f.title !== unshielded).map(f => f.title), [], id + ' as saved before');
  if (options.hvMode !== 'indoor') assert.ok(ew.n > 0, id + ' as saved before: its shield wires');
  if (ew.n) assert.equal(ew.loose, 0, id + ': a shield wire lands on no structure');
  // Strung between the structures (site.ewLink), every end still lands on a clamp, in no more runs
  const dl = normalise(old); dl.site.ewLink = true;
  const Sl = layout(dl);
  assert.equal(Sl.ew.loose, 0, id + ' linked: a shield wire lands on no structure');
  assert.ok(Sl.ew.nets <= ew.nets && Sl.ew.n >= ew.n, id + ' linked');
  if (options.hvMode !== 'indoor') {
    const dm = normalise(generate({ ...options, masts: true }));
    for (const f of told(layout(dm), dm)) {
      const m = f.title === unshielded && /^(\d+) of (\d+) points/.exec(f.text || f.body || f.msg || '');
      assert.ok(m && m[1] / m[2] < 0.01, id + ' with masts: ' + f.title);
    }
  }
}

// A turned yard with two adjacent lines exercises the steel monopole and quad bundles.
for (const kv of [66, 500]) {
  const design = blankDesign(), yard = newYard(design, kv, { rot: 90, x: 60, y: 5 });
  design.yards.push(yard);
  for (const col of [0, 1]) yard.bays.push({ id: 'b' + col, kind: 'line', name: 'Line ' + col, col, side: 1,
    eq: [newEl(design, 'gantry', 20)] });
  const scene = checkLines(design);
  assert.equal(scene.lines.length, kv === 66 ? 1 : 2);
  assert.ok(scene.lines.every(t => t.at[0] < 0));
}

// Switching an existing overhead line to a buried approach keeps its carrier equipment.
const carrier = normalise(presets.mtb220.design), yard = carrier.yards[0];
const circuit = yard.bays.find(b => b.eq.some(e => e.type === 'lt'));
const gantry = circuit.eq.find(e => e.type === 'gantry');
retermLine(yard, circuit, gantry, 'cse');
const issues = ruleIssues(carrier, checkLines(carrier));
assert.ok(!issues.some(f => f.level === 'block'));
assert.ok(issues.some(f => f.rule === 'unusual-bay'));
retermLine(yard, circuit, gantry, 'gantry');
assert.deepEqual(ruleIssues(carrier, checkLines(carrier)), []);

const d = generate({ ...presets.zone132.options, lvConn: 'bush', feederConn: 'open' });
assert.ok(!layout(d).prims.some(q => q.L === 'tl'));
const S = checkLines(d);
assert.equal(S.lines.length, 8);
assert.ok(!S.prims.some(q => q.L === 'tl' && q.m === 'cable'));
assert.ok(!sldScene(S, d).legend.includes('cse'));
assert.ok(dxf(S, d, 'plan').includes('E-OHL'));
const feeder = d.yards[1].bays.find(b => b.id === 'lf0');
const end = feeder.eq.at(-1);
end.P.beamZ = 8;
retermLine(d.yards[1], feeder, end, 'cse');
const mixed = normalise(JSON.parse(JSON.stringify(d)));
const M = checkLines(mixed);
assert.equal(M.lines.filter(t => t.cab.length).length, 1);
assert.ok(sldScene(M, mixed).legend.includes('cse'));
const f = findAny(mixed, end.id);
retermLine(f.yard, f.bay, f.el, 'gantry');
assert.equal(f.el.P.beamZ, 8);
assert.equal(f.bay.kind, 'line');
assert.ok(!checkLines(mixed).lines.some(t => t.cab.length));

// Opposite ends of one diameter change independently and keep their span links.
const bh = normalise(presets.bh400.design), y = bh.yards[0];
const bay = y.bays.find(b => b.eq.filter(e => e.type === 'gantry').length === 2 && !b.feeds);
const originalName = bay.name;
const ends = bay.eq.filter(e => e.type === 'gantry'), links = ends.map(e => e.link.from);
for (const e of ends) retermLine(y, bay, e, 'cse');
assert.ok(!bay.name.includes('Line'));
assert.equal(checkLines(bh).lines.filter(t => t.cab.length).length, 2);
for (const e of ends) retermLine(y, bay, e, 'gantry');
assert.equal(bay.name, originalName);
assert.deepEqual(ends.map(e => e.link.from), links);
assert.ok(!checkLines(bh).lines.some(t => t.cab.length));
console.log('Transmission line geometry, terminations, saved settings, SLD and DXF passed.');
