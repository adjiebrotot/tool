/* The gas-to-air bushings: what each parameter does, in figures, that nothing hangs in the air, and
   the busduct a GIS panel sends to them, on the 150 kV indoor template. */
import { make, solid, box, near, assert, classOf, loose } from './lib.mjs';
import { clearanceN } from '../../builder/js/parts/common.js';
import { ductOf, headR, ringR, liveR } from '../../builder/js/parts/gas-duct.js';
import { TEMPLATES, generate } from '../../builder/js/generator.js';
import { layout } from '../../builder/js/layout.js';
import { ruleIssues } from '../../builder/js/rules.js';
import { applyDrop, bushingsAt } from '../../builder/js/sldedit.js';
import { hallAt } from '../../builder/js/gasduct.js';
import { addItem } from '../../builder/js/edit.js';
import { arrange } from '../../builder/js/arrange.js';
import { schedule } from '../../builder/js/schedule.js';
import { addWire } from '../../builder/js/conductors.js';
import { pointOf } from '../../builder/js/connect.js';
import { addFree } from '../../builder/js/standalone.js';

const mk = (P = {}) => make('gab', P), of = (o, f) => solid(o).filter(f);
const ins = o => of(o, q => q.k === 'ins'), dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const base = mk(), b400 = mk({ hv: 400 });

// Three bushings and three terminals, an enclosure for all or one each, at every voltage of the library
for (const hv of [66, 110, 132, 150, 220, 275, 330, 400, 500, 765]) for (const P of [{}, { enc: 'single' }, { arr: 'row' }]) {
  const o = mk({ hv, ...P }), { Um, LI, SI } = classOf(hv), need = clearanceN(Um, LI, SI).pp / 1000, hw = liveR(Um, o.P.gas), t = o.term.hv;
  assert.equal(t.length, 3); assert.equal(ins(o).length, 3, 'bushings ' + hv);
  assert.equal(o.duct.zs.length, o.P.hv <= 230 && o.P.enc === 'three' ? 1 : 3);
  assert.ok(Math.min(dist(t[0], t[1]), dist(t[1], t[2])) - 2 * hw >= need - 1e-6, hv + ' kV: terminals hold Npp');
  assert.ok(t.every(p => p[0] < 0) && o.duct.x > 0, 'the duct comes in at +x, the conductors leave towards -x');
}
assert.equal(mk({ hv: 400, enc: 'three' }).duct.zs.length, 3, 'one enclosure for three phases stops at 230 kV');

// hv: the arcing distances of the PABS catalogue
for (const [hv, L] of [[66, 0.6], [132, 1.26], [220, 1.98], [275, 2.2], [400, 3.3], [500, 3.83]]) { const o = mk({ hv }); near(o.P.bushL, L, 1e-9, hv + ' kV'); near(ins(o)[0].len, L, 1e-6); }
// The sizes of the makers' drawings and tables, each within what they give
{ const core = hv => 2 * ins(mk({ hv }))[0].rc, um = hv => classOf(hv).Um;
  // Core between the sheds: Siemens 8DN8 (E50001-G620-A122, 2011) 213 mm at 145 kV, ABB ELK-04 C (2GHV008915, 2015) 232; Siemens 8DN9 (2014) 222 at 245; 8DQ1 (2014) 336 at 420
  for (const [hv, a, b] of [[132, 0.205, 0.235], [220, 0.215, 0.235], [400, 0.325, 0.345]]) assert.ok(core(hv) >= a && core(hv) <= b, hv + ' kV core ' + core(hv));
  // Shield and corona ring: PABS (GE Vernova PTR-0236, 2020), D5 and D14: 240 to 290 mm at 72.5 to 170 kV, 310 at 245 and 300, 420 at 362, 455 at 420, 610 at 550 and 800; ring 750 at 420 and 550, 1100 at 800, none below
  for (const [hv, w] of [[66, 0.24], [132, 0.29], [220, 0.31], [275, 0.31], [330, 0.42], [400, 0.455], [500, 0.61], [765, 0.61]]) near(2 * headR(um(hv)), w, 0.002, hv + ' kV shield');
  for (const [hv, w] of [[220, 0], [330, 0], [400, 0.75], [500, 0.75], [765, 1.1]]) { near(2 * ringR(um(hv)), w, 1e-9); const R = of(mk({ hv }), q => q.k === 'ring' && q.a && q.R > 0.2); assert.equal(R.length, w ? 3 : 0, hv + ' kV rings'); if (w) near(2 * (R[0].R + R[0].r), w, 1e-6); }
  // Every shield covers the end of its insulator, composite or porcelain, in any gas
  for (const hv of [36, 66, 132, 220, 330, 400, 500, 765]) for (const gas of ['sf6', 'air']) for (const mat of ['poly', 'porc']) { const q = ins(mk({ hv, gas, mat }))[0]; assert.ok(q.rc * 1.22 * (mat === 'porc' ? 0.86 : 1) + 0.013 <= headR(um(hv), gas), hv + gas + mat); }
  // Insulator to the stud's top 293 mm at 145 kV, 335 at 420 (PABS, L11); foot 166 to 211 mm (Siemens, ABB)
  for (const [hv, L] of [[132, 0.293], [400, 0.335]]) { const o = mk({ hv, arr: 'row' }), q = ins(o)[1]; near(o.term.hv[1][2] - q.p[2] - q.len, L, 1e-6, hv + ' kV stud'); }
  // Terminals of a fan: 1.69 m apart at 145 kV (8DN8, section C-C)
  { const t = base.term.hv; near(dist(t[0], t[1]), 1.69, 0.03, 'terminals of the fan'); }
  // Three-phase shell 501 to 515 mm over flanges of 557 to 564 (8DN8); one a phase 241 over 343 at 145 kV and 508 over 648 at 420 (AZZ CGIT)
  { const d = ductOf(145, true, 'sf6'), a = ductOf(145, false, 'sf6'), b = ductOf(420, false, 'sf6'); assert.ok(2 * d.r >= 0.5 && 2 * d.r <= 0.525 && 2 * d.R >= 0.555 && 2 * d.R <= 0.585); near(2 * a.r, 0.241, 1e-9); near(2 * a.R, 0.343, 1e-9); near(2 * b.r, 0.508, 1e-9); near(2 * b.R, 0.648, 1e-9); }
  // Dry air at 420 kV: 1200 mm between the phases (Siemens Energy 8VQ3, 2024)
  near(ductOf(420, false, 'air').f, 1.2, 1e-9);
}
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
const post = q => (q.k === 'lat' ? { k: 'box', m: q.m, c: q.p.map((v, i) => (v + q.q[i]) / 2), s: [q.w, q.w, q.q[2] - q.p[2]] } : q);
for (const P of [{}, { arr: 'row' }, { enc: 'single' }, { supStyle: 'tube' }, { mat: 'porc', arr: 'row', supStyle: 'tube' }, { hv: 66 }, { hv: 220 }, { hv: 400 }, { hv: 500, supStyle: 'tube' }, { ductZ: 8 }, { hv: 765 }]) {
  const l = loose(solid(mk(P)).map(post)); assert.deepEqual(l, [], JSON.stringify(P) + ' floats: ' + l.slice(0, 5));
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
  // Outside the wall the busduct, its bellows and its set stand together on their own posts
  { const B = S.bays.find(v => v.id === 'b1'), it = d.items.find(q => q.id === ids[1]), l = B.duct.paths[0], wall = it.y + mk({ hv: 150 }).duct.x + l[0][1] - l.at(-1)[1], out = S.prims.filter(q => !q.only2d && !q.pic && (q.o === it.id || (q.o === 'b1' && box([q]).hi[1] < wall - 0.3))).map(post);
    const bel = out.filter(q => q.o === 'b1' && q.k === 'rev' && q.m === 'galv' && q.prof.length > 20); assert.ok(bel.length && bel.every(q => q.prof[0][0] <= 0.03 && q.prof.at(-1)[0] >= 0.39), 'a bellows reaches into both its flanges');
    assert.ok(out.filter(q => q.o === 'b1').length > 20); assert.deepEqual(loose(out.map(q => (q.k === 'tube' && q.pts.length < 2 ? { ...q, pts: [q.pts[0], q.pts[0]] } : q))).filter(k => !/cu$/.test(k)), []); }
  const rows = schedule(S, d); assert.equal(rows.filter(r => r.item === 'Gas-insulated busduct outside the building').length, 4); assert.equal(rows.find(r => r.item === 'Gas-to-air bushings').qty, 4);
  // Arrange leaves them where they are
  const at = JSON.stringify(d.items.filter(i => i.type === 'gab')); delete d.arr; arrange(d); assert.equal(JSON.stringify(d.items.filter(i => i.type === 'gab')), at); }

// Put down on the plan: in the hall it goes on the nearest line panel, on open ground it is for the GIS, not the nearer 20 kV gear, and faces the hall
{ const { d, y } = gis(), S = layout(d), H = S.yards.find(v => v.id === y.id).house, mid = [0, 1].map(i => H.reduce((a, q) => a + q[i], 0) / 4), mv = d.yards.find(v => v.kv === 20);
  assert.equal(hallAt(S, d, mid), y); assert.equal(hallAt(S, d, [mid[0], 5]), null);
  assert.equal(bushingsAt(d, { kind: 'yard', yard: y }, mid).sl.kind, 'feed'); assert.ok(bushingsAt(d, { kind: 'yard', yard: mv }, mid).warn);
  for (const [at, rot] of [[[mid[0], 10], 90], [[mid[0] + 25, 60], 270]]) { const id = addItem(d, 'gab', ...at, { noCheck: true }), it = d.items.find(q => q.id === id); assert.equal(it.yard, y.id); assert.equal(it.rot, rot); }
}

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

// On to a gantry and a tower: each phase on its own string, which points along the line it holds, and the jumpers one curve with the conductors from the bushings
{ const { d } = gis(), id = drop(d, 'b0'), it = d.items.find(q => q.id === id), g = addFree(d, it.yard, 'gantry', [it.x, it.y - 8], { deg: -90 }), e = d.yards.flatMap(y => y.free || []).find(b => b.eq.some(q => q.type === 'gantry')).eq[0].id;
  assert.ok(g); d.items.push({ id: 'tw1', type: 'tower', desig: 'T1', x: it.x, y: it.y - 53, rot: -90, P: { kv: 150 } });
  let S = layout(d); addWire(d, pointOf(S, { o: id, t: 'hv' }), pointOf(S, { o: e, t: 't' })); S = layout(d); addWire(d, pointOf(S, { o: e, t: 'end' }), pointOf(S, { o: 'tw1', t: 'c1' }), { kind: 'line' }); S = layout(d);
  const [c, l] = Object.values(S.wires), way = (a, b) => { const v = [b[0] - a[0], b[1] - a[1]], n = Math.hypot(...v); return v.map(x => x / n); };
  for (let k = 0; k < 3; k++) {
    const end = l.paths[k][0], t = S.prims.filter(q => q.k === 'tube' && q.o === e && q.phase === k && q.m === 'cond').at(-1).pts, off = q => Math.min(...[0, q.len].map(m => Math.hypot(...end.map((v, i) => v - q.p[i] - q.a[i] * m))));
    const s = S.prims.filter(q => q.k === 'ins' && q.o === e).sort((a, b) => off(a) - off(b))[0]; assert.ok(off(s) < 1.2, 'phase ' + k + ' on a string');
    assert.ok(Math.min(...t.map(p => Math.hypot(...end.map((v, i) => v - p[i])))) < 0.6, 'phase ' + k + ': its jumper goes to the string its line is on');
    const u = way(end, l.paths[k].at(-1)), v = way([0, 0], s.a); assert.ok(Math.abs(u[0] * v[0] + u[1] * v[1]) > 0.998, 'string along its line');
    const up = (a, b) => (b[2] - a[2]) / Math.hypot(b[0] - a[0], b[1] - a[1]), rise = Math.sign(u[0] * v[0] + u[1] * v[1]) * s.a[2] / Math.hypot(s.a[0], s.a[1]);
    assert.ok(Math.abs(rise - up(end, l.paths[k].at(-1)) + 0.07) < 0.05, 'and at the slope the line leaves it');
    const w = S.prims.filter(q => q.k === 'tube' && q.o === c.item.id && q.phase === k && q.m === 'cond')[0].pts, z = t[0][2] < t.at(-1)[2] ? t : t.slice().reverse();
    assert.ok(Math.abs(Math.atan(up(w.at(-2), w.at(-1))) - Math.atan(up(z[0], z[1]))) < 0.12, 'no kink between the two');
  }
}
