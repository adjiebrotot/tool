/* The gas-to-air bushings: what each parameter does, in figures, that nothing hangs in the air, and
   the busduct a GIS panel sends to them, on the 150 kV indoor template. */
import { make, solid, box, near, assert, classOf, loose } from './lib.mjs';
import { clearanceN } from '../../builder/js/parts/common.js';
import { TEMPLATES, generate } from '../../builder/js/generator.js';
import { layout } from '../../builder/js/layout.js';
import { ruleIssues } from '../../builder/js/rules.js';
import { applyDrop } from '../../builder/js/sldedit.js';
import { arrange } from '../../builder/js/arrange.js';
import { schedule } from '../../builder/js/schedule.js';

const mk = (P = {}) => make('gab', P), of = (o, f) => solid(o).filter(f);
const ins = o => of(o, q => q.k === 'ins'), dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const base = mk(), b400 = mk({ hv: 400 });

// Three bushings and three terminals, an enclosure for all or one each, at every voltage of the library
for (const hv of [66, 110, 132, 150, 220, 275, 330, 400, 500, 765]) for (const P of [{}, { enc: 'single' }, { arr: 'row' }]) {
  const o = mk({ hv, ...P }), { Um, LI, SI } = classOf(hv), need = clearanceN(Um, LI, SI).pp / 1000, hw = Um >= 245 ? 0.24 + 0.0004 * Um : 0.1, t = o.term.hv;
  assert.equal(t.length, 3); assert.equal(ins(o).length, 3, 'bushings ' + hv);
  assert.equal(o.duct.zs.length, o.P.hv <= 230 && o.P.enc === 'three' ? 1 : 3);
  assert.ok(Math.min(dist(t[0], t[1]), dist(t[1], t[2])) - 2 * hw >= need - 1e-6, hv + ' kV: terminals hold Npp');
  assert.ok(t.every(p => p[0] < 0) && o.duct.x > 0, 'the duct comes in at +x, the conductors leave towards -x');
}
assert.equal(mk({ hv: 400, enc: 'three' }).duct.zs.length, 3, 'one enclosure for three phases stops at 230 kV');

// hv: the arcing distances of the PABS catalogue
for (const [hv, L] of [[66, 0.6], [132, 1.26], [220, 1.98], [275, 2.2], [400, 3.3], [500, 3.83]]) { const o = mk({ hv }); near(o.P.bushL, L, 1e-9, hv + ' kV'); near(ins(o)[0].len, L, 1e-6); }
// creep: deeper sheds to 3.7 times the length, a longer insulator past that
{ const a = mk({ creep: 20 }), b = mk({ creep: 31 }), c = mk({ creep: 53 });
  near(a.P.bushL, b.P.bushL, 1e-9); assert.ok(ins(b)[0].r > ins(a)[0].r); assert.ok(c.P.bushL > b.P.bushL); near(c.P.bushL, 53 * 145 / 1000 / 3.7, 0.01); }
// bushL, mat, shedPitch
near(ins(mk({ bushL: 2 }))[0].len, 2, 1e-6);
assert.deepEqual([base, mk({ mat: 'porc' })].map(o => ins(o)[0].m), ['poly', 'porc']);

// arr, tilt, pp: a fan's outer two lean by tilt, a row stands upright at its spacing
{ const lean = o => ins(o).map(q => Math.acos(q.a[2]) * 180 / Math.PI).sort((a, b) => a - b), row = mk({ arr: 'row' });
  near(lean(base)[0], 0, 1e-6); near(lean(base)[2], 45, 1e-6); near(lean(mk({ tilt: 55 }))[2], 55, 1e-6); near(lean(row)[2], 0, 1e-6);
  near(row.term.hv[2][1] - row.term.hv[1][1], row.P.pp, 1e-9); near(mk({ hv: 400, pp: 9 }).term.hv[2][1], 9, 1e-9); }

// ductZ, termZ: the clear height under the lowest enclosure, and the terminals where they are asked for
for (const o of [base, b400, mk({ ductZ: 6 }), mk({ hv: 220, ductZ: 7 })]) assert.ok(o.duct.zs[0] - o.duct.D.R >= o.P.ductZ - 0.051, 'clear height');
assert.ok(mk({ ductZ: 6 }).P.termZ > base.P.termZ + 1);
for (const termZ of [8, 10]) for (const arr of ['fan', 'row']) near(Math.min(...mk({ termZ, arr }).term.hv.map(p => p[2])), termZ, 0.01, 'height of the lowest terminal');

// gas, Ir, supStyle
assert.ok(mk({ gas: 'air' }).duct.D.r > base.duct.D.r * 1.2);
{ const pads = o => { const q = o.prims.filter(q => q.only2d && q.phase != null && q.k === 'box')[0]; return q.s[1] * q.s[2]; }; assert.ok(pads(mk({ Ir: 4000 })) > pads(mk({ Ir: 1250 }))); }
assert.deepEqual([base, mk({ supStyle: 'tube' })].map(o => of(o, q => q.k === 'lat').length), [4, 0], 'four lattice posts, or tubes');

// Nothing hangs in the air
for (const P of [{}, { arr: 'row' }, { enc: 'single' }, { supStyle: 'tube' }, { mat: 'porc', arr: 'row', supStyle: 'tube' }, { hv: 66 }, { hv: 220 }, { hv: 400 }, { hv: 500, supStyle: 'tube' }, { ductZ: 8 }, { hv: 765 }]) {
  const l = loose(solid(mk(P)).map(q => (q.k === 'lat' ? { k: 'box', m: q.m, c: q.p.map((v, i) => (v + q.q[i]) / 2), s: [q.w, q.w, q.q[2] - q.p[2]] } : q))); assert.deepEqual(l, [], JSON.stringify(P) + ' floats: ' + l.slice(0, 5));
}

// On the 150 kV indoor template: dropped on its line panels, a set stands outside the wall, in line of sight of a duct that has its way
const gis = () => { const d = generate(TEMPLATES.find(t => t.id === 'gis150').o); return { d, y: d.yards.find(v => v.kv === 150) }; };
const drop = (d, bay) => applyDrop(d, {}, { kind: 'feed', type: 'gab', bay, side: 'B' }).id;
const codes = (d, S = layout(d)) => ruleIssues(d, S).filter(f => f.level !== 'info').map(f => f.level + ' ' + f.rule);
{ const { d, y } = gis(), was = codes(d), ids = ['b0', 'b1', 'b8', 'b9'].map(b => drop(d, b)), S = layout(d);
  assert.deepEqual(codes(d, S).filter(c => !was.includes(c)), Array(4).fill('warn gab-open'), 'nothing on their terminals yet, and nothing else');
  for (const [i, b] of ['b0', 'b1', 'b8', 'b9'].entries()) {
    const B = S.bays.find(v => v.id === b), v = B.duct, it = d.items.find(q => q.id === ids[i]);
    assert.ok(v && !v.blocked && !v.miss && v.far <= 12.05, b); assert.equal(it.yard, y.id); assert.equal(B.bay.kind, 'line');
    assert.equal(B.cables.length, 0, 'no cable beside the busduct');
    assert.ok(v.pts[0][0] === v.p.uc && v.paths.every(p => p.length >= 2), 'out of the wall on its own panel');
  }
  const rows = schedule(S, d); assert.equal(rows.filter(r => r.item === 'Gas-insulated busduct outside the building').length, 4); assert.equal(rows.find(r => r.item === 'Gas-to-air bushings').qty, 4);
  // Arrange leaves them where they are
  const at = JSON.stringify(d.items.filter(i => i.type === 'gab')); delete d.arr; arrange(d); assert.equal(JSON.stringify(d.items.filter(i => i.type === 'gab')), at); }

// What can be wrong, each with its finding
{ const { d, y } = gis(), id = drop(d, 'b0'), it = d.items.find(q => q.id === id), has = (c, f) => { const D = structuredClone(d); f(D, D.items.find(q => q.id === id), D.yards.find(v => v.id === y.id)); assert.ok(codes(D).includes(c), c); };
  has('error gab-kv', (D, q) => { q.P = { ...q.P, hv: 110 }; });
  has('error gab-twice', (D, q, Y) => { Y.bays.find(b => b.id === 'b1').feeds = { item: id, w: 'hv' }; });
  has('warn gab-unfed', (D, q, Y) => { delete Y.bays.find(b => b.id === 'b0').feeds; });
  has('error gab-phase', (D, q) => { q.P = { ...q.P, arr: 'row', pp: 1.2 }; });
  has('error gab-near', (D, q) => { D.items.push({ ...structuredClone(q), id: 'gx', desig: 'GAB9', x: q.x + 2.6 }); });
  has('block feed-type', D => { const mv = D.yards.find(v => v.kv === 20); mv.bays.find(b => b.kind === 'cable').feeds = { item: id, w: 'hv' }; });
  // (across the ring road in front of the hall, at a height a truck does not pass under)
  has('warn duct-low', (D, q) => { q.y = 5; q.P = { ...q.P, ductZ: 4 }; });
  assert.equal(it.rot, 90); }
