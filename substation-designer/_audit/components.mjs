// node substation-designer/_audit/components.mjs (no server or browser needed)
import assert from 'node:assert/strict';
import { DEFS, resolveParams } from '../builder/js/library.js';
import { CLASSES, classOf } from '../builder/js/classes.js';
import { movePrim, place } from '../builder/js/geo.js';
import { project } from '../builder/js/project.js';
import { bareDesign, newYard, newEl, normalise } from '../builder/js/model.js';
import { layout } from '../builder/js/layout.js';
import { ruleIssues } from '../builder/js/rules.js';
import { REVIEW, terminals } from '../builder/js/interfaces.js';
import { dxf } from '../builder/js/dxf.js';
import { readFileSync } from 'node:fs';
import { COMPONENTS, fileBase } from '../_build/components-list.mjs';
import { outline, dxf2d, sheetSvg } from '../components/cad.js';
import { schedule } from '../builder/js/schedule.js';

const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, x + ' vs ' + y);
const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
function make(type, params = {}, c = classOf(132), link = null) {
  const d = DEFS[type], P = resolveParams(d, params, c);
  const ctx = { c, ph: [-c.p, 0, c.p], W: c.W, live: [], link };
  return { ...d.build(P, ctx), P, live: ctx.live };
}
function finite(value) {
  if (typeof value === 'number') return Number.isFinite(value);
  return !value || typeof value !== 'object' || Object.values(value).every(finite);
}

let builds = 0, views = 0;
assert.deepEqual(Object.keys(REVIEW).sort(), Object.keys(DEFS).sort());
for (const [type, d] of Object.entries(DEFS)) {
  const variants = d.params.flatMap(p => (p.opts?.map(v => v[0]) || [p.min, p.max])
    .filter(v => v != null).map(v => ({ [p.k]: v })));
  for (const c of CLASSES) for (const params of [{}, ...variants]) {
    const label = [type, c.kv, JSON.stringify(params)].join(' ');
    const part = make(type, params, c);
    assert.ok(part.prims.length && finite(part), label);
    if (d.kind === 'bay') assert.equal(part.term.length, 3, label);
    for (const q of part.prims) {
      if (q.bore != null) assert.ok(q.bore > 0 && q.bore < q.r, label + ' bore');
      if (q.hex) assert.ok(q.only3d && q.k === 'cyl' && q.r === q.r2, label + ' hex fitting');
      if (q.s) assert.ok(q.s.every(n => n > 0), label + ' box');
      if (q.k === 'ext') assert.ok(q.only3d && q.len > 0 && q.pg.length > 2 && Math.abs(q.a[0] * q.u[0] + q.a[1] * q.u[1] + q.a[2] * q.u[2]) < 1e-9, label + ' section');
      else if (q.k === 'bolts') assert.ok(q.only3d && q.pts.length && q.r > 0, label + ' bolts');
      else if (q.len != null) assert.ok(q.len > 0 && q.r > 0, label + ' axial part');
      if (q.k === 'ins') assert.ok(q.rc < q.r && q.n >= 3, label + ' insulation');
    }
    if (!Object.keys(params).length) {
      for (const h of [null, [1, 0], [0, -1]]) {
        const sh = project(part.prims, h ? { mode: 'elev', o: [0, 0], h, dmin: -1e9, dmax: 1e9 } : { mode: 'plan' });
        assert.ok(sh.length && finite(sh), label + ' projection');
        views++;
      }
    }
    builds++;
  }
}
console.log(Object.keys(DEFS).length, 'types,', builds, 'builds,', views, 'orthographic views');

// Alternate 3D representations must leave their arrangement outlines intact.
const trap = make('lt', { phases: 'L2', bird: 'yes' });
const coil = trap.prims.find(q => q.k === 'tube' && q.m === 'enamel');
assert.ok(coil.only3d && coil.pts.length > 32);
assert.ok(trap.prims.some(q => q.m === 'coil' && q.k === 'cyl' && q.only2d));
near(Math.max(...coil.pts.map(p => Math.hypot(p[0], p[1]))) + coil.r, trap.P.coilD / 2);
near(coil.pts.at(-1)[2] - coil.pts[0][2] + 2 * coil.r, trap.P.coilH);
// Fans (fans.mjs looks at every one closely): on the radiators' sides, none on an ONAN unit
const fansOf = P => make('tx', P).prims.filter(q => q.k === 'rotor');
assert.equal(fansOf({ cooling: 'ONAN' }).length, 0);
for (const cooling of ['ONAF', 'OFAF']) {
  const fans = fansOf({ cooling });
  assert.equal(fans.length, 8);
  assert.ok(fans.every(q => q.only3d && Math.abs(q.a[0]) === 1 && Math.abs(q.c[0]) > 1));
}
for (const variant of ['cb', 'db', 'vb', 'pg', 'kn']) {
  const q = make('ds', { variant }).prims.find(q => q.only3d && q.mv && q.p && distance(movePrim(q, q.mv, 0, 1).p, q.p) > 0.01);   // (not a hub on its own shaft)
  assert.ok(q, variant + ' moving fittings');
  const [fitting] = place([q], [2, -1, 3], 0.83);
  const open = movePrim(fitting, fitting.mv, 0, 1);
  assert.ok(distance(open.p, fitting.p) > 0.01, variant);
  near(distance(movePrim(open, fitting.mv, 1, 0).p, fitting.p), 0);
}
console.log('Winding envelope, cooling fans and moving hardware passed.');

// Every link keeps its length throughout the stroke in either direction,
// including on a rotated yard with unequal phase landing heights.
const link = { dx: [-3, 0, 3], zs: [8.5, 8.3, 8.4], z: 8.3 };
const xz = p => [p[0], p[2]];
for (const state of ['closed', 'open']) {
  const pg = make('ds', { variant: 'pg', state }, classOf(132), link);
  pg.term.forEach((t, k) => near(t.a[2], link.zs[k]));
  pg.live.forEach(l => near(l.contactGap, 0));
  const arms = place(pg.prims, [3, 5, 2], 0.7).filter(q => q.mv && q.k === 'tube');
  assert.equal(arms.length, 24);                     // per pole: 4 lower arm tubes and 4 upper
  for (const q of arms) for (const f of [0, 0.25, 0.5, 0.75, 1]) {
    const a = movePrim(q, q.mv, q.mv.at, f);
    for (let i = 0; i + 1 < q.pts.length; i++) near(distance(a.pts[i], a.pts[i + 1]), distance(q.pts[i], q.pts[i + 1]));
    const b = movePrim(a, q.mv, f, q.mv.at);
    b.pts.forEach((p, i) => near(distance(p, q.pts[i]), 0));
  }
  // The linkage stays closed: each upper arm starts at a lower arm's knee, and ends level with the
  // one it crosses, as far on the other side of the pole (the scissor rises and falls straight)
  for (const f of [0, 0.3, 0.6, 1]) {
    const posed = pg.prims.filter(q => q.mv && q.mv.k === 'seq').map(q => movePrim(q, q.mv, q.mv.at, f));
    const lower = posed.filter(q => q.k === 'tube' && q.mv.steps.length === 1), upper = posed.filter(q => q.k === 'tube' && q.mv.steps.length > 1);
    assert.equal(upper.length, 12);
    for (const u of upper) {
      const mid = link.dx[Math.round(u.pts[1][1] / classOf(132).p) + 1];
      assert.ok(lower.some(l => distance(xz(l.pts[1]), xz(u.pts[0])) < 1e-9 && Math.abs(l.pts[1][1] - u.pts[0][1]) < 0.2), 'knee ' + f);
      assert.ok(upper.some(v => v !== u && Math.abs(v.pts[1][1] - u.pts[1][1]) < 0.12 && Math.abs(v.pts[1][2] - u.pts[1][2]) < 1e-9 && Math.abs(v.pts[1][0] + u.pts[1][0] - 2 * mid) < 1e-9 && Math.abs(v.pts[1][0] - u.pts[1][0]) > 0.02), 'crossed arms ' + f);
    }
  }
}
for (const variant of ['cb', 'db', 'vb', 'pg', 'kn']) {
  const closed = make('ds', { variant }), open = make('ds', { variant, state: 'open' });
  assert.deepEqual(open.term, closed.term);
  assert.notDeepEqual(open.prims.filter(q => q.mv).map(q => q.pts), closed.prims.filter(q => q.mv).map(q => q.pts));
}
assert.equal(make('es', { support: 'individual' }).prims.filter(q => q.m === 'conc').length, 3);
for (const type of ['cb', 'cbdt']) for (const state of ['closed', 'open']) {
  const part = make(type, { state });
  assert.ok(part.prims.some(q => q.m === (state === 'closed' ? 'indC' : 'indO')));
}
assert.ok(make('ct', { shedPitch: 50 }).prims.find(p => p.k === 'ins').n >
          make('ct', { shedPitch: 90 }).prims.find(p => p.k === 'ins').n);
for (const n of [1, 3, 4, 5, 24]) {
  const bank = make('duct', { n, c: 0.82, d: 0.16, gap: 0.12 });
  const ducts = bank.prims.filter(q => q.m === 'duct');
  assert.equal(ducts.length, n);
  const surround = bank.prims.find(q => q.bores);
  assert.equal(surround.bores.length, n);
  surround.bores.forEach(([y, z, r], i) => {
    near(y, ducts[i].p[1]);
    near(z + surround.c[2], ducts[i].p[2]);
    near(r, ducts[i].r);
  });
  near(Math.max(...ducts.map(q => q.p[2] + q.r)), -0.82);
  near(ducts.reduce((a, q) => a + q.p[1], 0), 0);
}

const d = bareDesign(), y = newYard(d, 220, { rot: 90 });
const ds = newEl(d, 'ds', 5, { P: { state: 'open', es: 'both', earthB: 'closed' } });
const lt = newEl(d, 'lt', 15, { P: { mount: 'cvt', phases: 'L1L2' } });
const cvt = newEl(d, 'cvt', 15, { P: { stackH: 2.8, hf: 'L1L2' } });
y.bays.push({ id: 'b', name: 'Line', kind: 'line', col: 0, side: 1, eq: [ds, lt, cvt] });
d.yards.push(y);
const has = rule => ruleIssues(d, layout(d)).some(q => q.rule === rule);
assert.equal(has('ds-interlock'), false);
assert.ok(schedule(layout(d), d).some(r => r.desc?.includes('line side earth closed')));
ds.P.state = 'closed';
assert.ok(has('ds-interlock'));
ds.P.state = 'open';
assert.equal(normalise(d).yards[0].bays[0].eq[0].P.earthB, 'closed');
assert.equal(has('carrier-phase'), false);
cvt.P.hf = 'L1';
assert.ok(has('carrier-phase'));
for (const h of [1.9, 2.8]) {
  cvt.P.stackH = h;
  const S = layout(d);
  near(S.els[lt.id].P.baseZ, S.els[cvt.id].term[0].t[2] + 0.01);
  assert.equal(S.els[lt.id].mountId, cvt.id);
  assert.equal(terminals(S.els[ds.id]).length, 6);
  assert.equal(terminals(S.els[lt.id]).length, 4);
  assert.ok(terminals(S.els[lt.id]).every(([name]) => !name.startsWith('L3')));
}
// A turned mechanism must keep the closed earth and the bottom of the
// CVT-mounted winding on the line side, even with a rotated yard frame.
for (const rot of [0, 180]) {
  ds.rot = lt.rot = rot;
  const S = layout(d), R = S.els[ds.id];
  const blades = S.prims.filter(q => q.o === ds.id && q.k === 'tube' && q.r === 0.026 && !q.only2d
    && q.pts[1][2] - q.pts[0][2] > 0.5);
  assert.equal(blades.length, 3);
  const a = R.toWorld([ds.x, 0, 0]), b = R.toWorld([ds.x + 1, 0, 0]);
  for (const q of blades) assert.ok((q.pts[0][0] - a[0]) * (b[0] - a[0]) + (q.pts[0][1] - a[1]) * (b[1] - a[1]) > 0);
  const ends = Object.values(S.els[lt.id].term[0]).sort((p, q) => p[0] - q[0]);
  assert.ok(ends[0][2] > ends[1][2]);
}
console.log('Switch travel, interlocks, terminals, carrier coupling and duct cover passed.');

const { views: drawings } = await outline('ds', 132, { variant: 'vb' });
for (const file of [dxf2d(drawings, 'Disconnector'), dxf(layout(d), d, 'plan')]) {
  assert.ok(file.includes('$INSUNITS\r\n70\r\n6'));
  assert.ok(file.includes('2\r\nE-EQPT-HIDD\r\n70\r\n0\r\n62\r\n8\r\n6\r\nHIDDEN'));
  assert.ok(file.includes('8\r\nE-EQPT-HIDD\r\n'));
  assert.ok(!/NaN|Infinity/.test(file));
}
console.log('Component and site DXF alternate positions passed.');
assert.ok(schedule(layout(d), d).some(r => r.item === DEFS.lt.name && r.unit === 'set of 2' && r.desc.includes('L1 + L2')));

// Compare the publication, interactive SVG and model-space DXF at every
// offered size. The height datum is FGL even on units with deep foundations.
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const catalogue = JSON.parse(read('../_build/components.json'));
let count = 0;
for (const c of COMPONENTS) for (const v of c.variants) for (const z of c.sizes) {
  const key = fileBase(c, v, z), entry = catalogue[c.slug].files[key];
  const { views, P } = await outline(c.type, z.kv || 132, { ...z.P, ...v.P });
  assert.deepEqual(P, entry.P, key + ' defaults');
  const [pl, fr, side] = views.map(v => v.bb);
  const dims = [pl.x1 - pl.x0, pl.y1 - pl.y0, fr.y1, side.y1];
  const [L, W, H] = dims.map(n => +n.toFixed(2));
  assert.deepEqual({ L, W, H }, entry.dims, key);
  near(fr.y1, side.y1);
  const svg = sheetSvg(views), cad = dxf2d(views, key);
  assert.ok(!/NaN|Infinity/.test(svg + cad), key);
  const labels = dims.map(n => Math.round(n * 1000) + ' mm');
  assert.deepEqual(Array.from(svg.matchAll(/>(\d+ mm)<\/text>/g), m => m[1]), labels, key + ' SVG');
  assert.deepEqual(Array.from(cad.matchAll(/\r\n1\r\n(\d+ mm)\r\n/g), m => m[1]), labels, key + ' DXF');
  if (z.id === c.main) assert.ok(read('../components/' + c.slug + '/img/' + key + '.svg') === svg, key + ' stale outline');
  count++;
}
console.log(count, 'catalogue configurations agree with dimensioned SVG and DXF.');
