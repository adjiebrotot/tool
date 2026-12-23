/* What each parameter of a post insulator support does, in figures (parts.mjs runs it). */
import { make, solid, box, near, assert, CLASSES, classOf } from './lib.mjs';
import { normalise } from '../../builder/js/model.js';
import { generate } from '../../builder/js/generator.js';
import { addEquipment } from '../../builder/js/edit.js';
import { layout, jumperRadius } from '../../builder/js/layout.js';

const KV = CLASSES.map(c => c.kv), CLS = ['4', '6', '8', '10', '12.5', '16'], CLAMPS = ['auto', 'fixed', 'slide', 'exp', 'cable', 'bundle', 'pad'];
// One phase at y = 0, so that everything in it is one post's
const one = (P = {}, kv = 132) => make('pi', P, kv, { ph: [0] });
const ins = p => p.prims.filter(q => q.k === 'ins').sort((a, b) => a.p[2] - b.p[2]);
const caps = p => solid(p).filter(q => q.k === 'rev' && ['galv', 'alu'].includes(q.m) && q.p[2] >= p.P.supH - 1e-9 && q.p[2] <= p.P.supH + p.P.insH + 1e-9);
const zt = p => p.P.supH + p.P.insH;
// The base fitting's bolt circle (m) and its count: the bolts on the flange, or none where it is screwed from under
const circleOf = p => { const f = solid(p).find(q => q.k === 'bolts' && q.a[2] > 0 && q.pts[0][2] > p.P.supH + 0.005 && q.pts[0][2] < p.P.supH + 0.03); return f ? [2 * Math.hypot(f.pts[0][0], f.pts[0][1]), f.pts.length] : null; };

/* ---- height: the impulse level's, in units no longer than 2.4 m, each thicker than the one on it ---- */
for (const kv of KV) for (const mat of ['porc', 'poly']) for (const insH of [0.3, 1.5, 2.4, 2.45, 4.4, 4.9, 6]) {
  const p = one({ insH, mat }, kv), u = ins(p), n = mat === 'poly' ? 1 : Math.ceil(insH / 2.4 - 1e-6);
  assert.equal(u.length, n, `${kv} kV ${mat} ${insH} m`);
  near(p.term[0].t[2] - zt(p), p.term[0].t[2] - p.P.supH - insH, 1e-9);
  for (let i = 1; i < n; i++) assert.ok(u[i].rc < u[i - 1].rc, 'the lower unit is wider');
  // The caps cover the body's ends and stand face to face, from the plate to the clamp
  const c = caps(p), lo = Math.min(...c.map(q => box([q]).lo[2])), hi = Math.max(...c.filter(q => q.p[2] <= zt(p) + 1e-9).map(q => box([q]).hi[2]));
  near(lo, p.P.supH, 1e-6, 'the foot stands on the plate'); near(hi, zt(p), 1e-6, 'the top cap ends at the clamp');
}
/* ---- strength: a thicker core, the makers' base circle (Dalian Hivolt's table, mm) ---- */
for (const kv of [33, 132, 400]) for (const mat of ['porc', 'poly']) {
  let was = 0;
  for (const cls of CLS) { const p = one({ cls, mat }, kv), rc = ins(p)[0].rc; assert.ok(rc >= was, `${kv} kV C${cls}`); was = rc; }
  assert.ok(was > ins(one({ cls: '4', mat }, kv))[0].rc * (kv > 33 ? 1.05 : 1.01));
}
for (const [cls, insH, pcd, nb] of [['16', 0.77, 225, 4], ['6', 1.22, 200, 4], ['10', 1.22, 225, 4], ['16', 1.22, 254, 8], ['8', 1.5, 225, 4], ['10', 1.5, 254, 8], ['6', 2.3, 225, 4], ['8', 2.3, 254, 8], ['10', 2.3, 275, 8], ['16', 2.3, 300, 8], ['10', 3.15, 300, 8], ['6', 3.35, 254, 8], ['10', 3.35, 300, 8], ['8', 4.4, 300, 8], ['10', 4.4, 325, 8], ['12.5', 4.4, 356, 8]]) {
  const got = circleOf(one({ cls, insH }, 220)); assert.ok(got, `C${cls} ${insH} m has a flange`); near(got[0] * 1000, pcd, 0.5, `C${cls}, ${insH} m`); assert.equal(got[1], nb);
}
for (const [cls, insH] of [['4', 0.445], ['8', 0.77], ['12.5', 0.77], ['4', 1.5]]) assert.equal(circleOf(one({ cls, insH })), null, 'tapped, screwed from under');
assert.ok(ins(one({}, 220))[0].rc > ins(one({ cls: '4' }, 220))[0].rc, 'by voltage: C6 at 1050 kV');
/* ---- creepage: deeper sheds, not a taller post; shed diameters against the same table ---- */
for (const [cls, insH, Um, creep, D, tol] of [['4', 0.77, 72.5, 22.1, 185, 15], ['6', 1.22, 123, 25.6, 255, 25], ['8', 1.5, 145, 31.8, 295, 20], ['6', 2.3, 245, 25.7, 275, 20], ['10', 2.3, 245, 25.7, 295, 20], ['10', 3.15, 420, 20, 290, 25], ['8', 4.4, 550, 25, 340, 20], ['16', 4.4, 550, 25, 385, 25]]) {
  const p = one({ cls, insH, creep }, CLASSES.find(c => c.Um === Um).kv); near(2000 * Math.max(...ins(p).map(q => q.r)), D, tol, `C${cls} ${insH} m`);
}
for (const kv of KV) { const a = one({ creep: 16 }, kv), b = one({ creep: 31 }, kv); assert.ok(ins(b)[0].r > ins(a)[0].r + 0.005); near(ins(b)[0].len, ins(a)[0].len, 1e-9); assert.ok(ins(one({ creep: 53.7 }, kv))[0].r - ins(one({ creep: 53.7 }, kv))[0].rc <= 0.095 + 1e-9); }
assert.ok(ins(one({ shedPitch: 50 }))[0].n > ins(one())[0].n && ins(one({ shedPitch: 50 }))[0].r < ins(one())[0].r, 'closer sheds need less depth');
/* ---- composite: TE's 90 mm rod or 206 mm tube at C10-1050 ---- */
near(ins(one({ mat: 'poly', cls: '10', insH: 2.3 }, 220))[0].rc, 0.05, 0.002, 'rod'); near(ins(one({ mat: 'poly', cls: '10', insH: 2.3 }, 400))[0].rc, 0.108, 0.002, 'tube');
assert.ok(ins(one({ glaze: 'grey' }))[0].m === 'porcg' && ins(one())[0].m === 'porc' && ins(one({ mat: 'poly' }))[0].m === 'poly');
/* ---- rings: by voltage and housing ---- */
for (const { kv, Um } of CLASSES) for (const mat of ['porc', 'poly']) assert.equal(one({ mat }, kv).prims.filter(q => q.k === 'ring').length, mat === 'poly' ? (Um >= 245) + (Um >= 550) : +(Um >= 362), `${kv} kV ${mat}`);

/* ---- the clamp: on the plate, round its conductor, and the terminal where the conductor goes ---- */
for (const { kv, cond, Um } of CLASSES) for (const clamp of CLAMPS) {
  const tube = 2 * jumperRadius(classOf(kv));   // the tube a bay runs on
  const p = one({ clamp }, kv), t = p.term[0].t, alu = solid(p).filter(q => q.k === 'ext' && q.m === 'alu' && box([q]).hi[2] > zt(p) + 0.03), b = box(alu);
  assert.ok(b.lo[2] >= zt(p) - 0.8 && b.hi[2] > t[2] - 0.02, `${kv} kV ${clamp}`);
  if (['fixed', 'slide', 'exp'].includes(clamp)) { near(b.hi[2] - t[2], tube / 2 + 0.012, 0.016, 'the clamp is round the tube'); assert.ok(b.hi[1] > tube / 2 + 0.02); }
  if (clamp === 'pad') { near(b.hi[2], t[2], 1e-6, 'the palm lands on the pad'); assert.equal(alu[0].holes.length, Um >= 300 ? 9 : 4); }
  if (clamp === 'cable') near(b.hi[2] - t[2], cond / 2 + 0.012, 0.012);
  if (clamp === 'bundle' && Um >= 300) { assert.ok(p.live[0].wide); assert.ok(b.hi[1] > 0.225 + cond / 2); if (Um >= 550) near(b.hi[2] - t[2], 0.225 + cond / 2 + 0.012, 0.012, 'the upper pair'); }
  assert.ok(p.live[0].halfW >= Math.max(b.hi[1], -b.lo[1]) - 0.002, `${kv} kV ${clamp}: half width ${p.live[0].halfW}, clamp ${b.hi[1]}`);
}
assert.ok(box(solid(one({ clamp: 'exp' }))).size[0] > 0 && solid(one({ clamp: 'exp' })).filter(q => q.m === 'cond').length === 2, 'two straps');
/* ---- support: one frame or three columns, lattice or tube; the adapter plate stands on it ---- */
for (const kv of KV) for (const support of ['common', 'individual']) for (const supStyle of ['lattice', 'tube']) for (const cls of ['auto', '16']) for (const supH of [1, 2.7, 6]) {
  const p = make('pi', { support, supStyle, cls, supH }, kv), lat = p.prims.filter(q => q.k === 'lat').length;
  assert.equal(lat, supStyle === 'tube' ? 0 : support === 'common' ? 2 : 3);
  const pl = p.prims.filter(q => q.k === 'box' && Math.abs(q.s[2] - 0.02) < 1e-9 && Math.abs(q.c[2] - supH + 0.01) < 1e-9); assert.equal(pl.length, 3, 'an adapter plate to a phase');
  assert.ok(p.live.every(l => l.insBase === supH));
}
assert.equal(make('pi', {}, 132).P.supStyle, 'tube'); assert.equal(make('pi', { support: 'common' }, 132).P.supStyle, 'lattice');

/* ---- in a yard: a bundle clamp holds the sub-conductors open at the post, any other lets them close ---- */
{
  const d = normalise(generate({ title: 'x', kv: 400, scheme: 'sbb', lines: 1, txs: 0 })), bay = d.yards[0].bays.find(b => b.eq.length > 3), was = new Set(bay.eq.map(e => e.id));
  addEquipment(d, bay.id, 'pi', { after: bay.eq.find(e => e.type === 'ct').id }); const el = bay.eq.find(e => !was.has(e.id)), P = el.P;
  for (const clamp of ['auto', 'bundle']) {
    el.P = { ...P, clamp };
    const S = layout(d), R = S.els[el.id], t = R.toWorld(R.term[0].t);
    const ends = S.prims.filter(q => q.k === 'tube' && q.L === 'cond').flatMap(q => [q.pts[0], q.pts[q.pts.length - 1]]).map(v => Math.hypot(...v.map((x, i) => x - t[i])));
    const at = r => ends.filter(v => Math.abs(v - r) < 0.002).length;
    if (clamp === 'auto') assert.ok(at(0) >= 2, 'the conductors reach the post'); else { assert.equal(at(0), 0); assert.ok(at(0.225) >= 4, 'open both sides'); }
  }
}
