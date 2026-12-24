/* The three-winding transformer: what each of its ratings and choices does to it, in figures, against
   the two-winding unit it shares its tank with and the published ones. Run by parts.mjs. */
import { make, solid, box, points, near, assert } from './lib.mjs';
import { frame3, groups3, side3 } from '../../builder/js/parts/three-winding-transformer.js';

const tx3 = (P = {}) => { const m = make('tx3', P); return { ...m, s: solid(m) }; };
const ok = assert.ok, eq = assert.equal;
const of = (m, mat, k) => m.s.filter(q => q.m === mat && (!k || q.k === k));
const zc = P => 0.6 + P.H + 0.1, reach = (m, k) => m.term[k][1][2] - zc(m.P);
const cells = m => of(m, 'ins').length + m.s.filter(q => q.k === 'ins').length;
const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const bush = { mvTerm: 'bush', lvTerm: 'bush' };
const d = tx3(), open = tx3({ mv: 66, lv: 33, ...bush });

/* Where it stands: the HV and its neutral on +x, both lower windings in one row on -x (GOST 12965-85
   drawing 3), each three phases in line, none within its air of another winding's */
for (const m of [d, open, tx3({ hv: 220, mv: 110, lv: 35, mva: 120, ...bush }), tx3({ mva: 6.3, hv: 35, mv: 10, lv: 6, ...bush })]) {
  ok(m.term.hv.every(t => t[0] > 0) && m.term.mv.every(t => t[0] < 0) && m.term.lv.every(t => t[0] < 0));
  for (const w of ['hv', 'mv', 'lv']) eq(m.term[w].length, 3);
}
for (const [P, n] of [[{ hv: 132, mv: 66, lv: 33 }, 0.63], [{ hv: 220, mv: 110, lv: 35, mva: 120 }, 1.1], [{ hv: 110, mv: 35, lv: 10, mva: 40 }, 0.32]]) {
  const m = tx3({ ...P, vector: 'YNyn0d11', ...bush });
  for (const a of m.term.mv) for (const b of m.term.lv) ok(gap(a, b) >= n, `${P.mv} and ${P.lv} kV terminals ${gap(a, b).toFixed(2)} m apart, ${n} needed (IEC 61936-1)`);
  ok(m.term.mn && gap(m.term.mn, m.term.mv[0]) > 0.3);
}
// mvEnd: the two change places, the neutral still at the MV's outer end
{ const y = (m, w) => m.term[w][1][1], r = tx3({ mv: 66, lv: 33, ...bush, mvEnd: 'r' }); ok(y(open, 'mv') < y(open, 'lv') && y(r, 'mv') > y(r, 'lv')); ok(open.term.mn[1] < open.term.mv[0][1] && r.term.mn[1] > r.term.mv[2][1]); }

/* mva, mvaM, mvaL: the two-winding rating with as much winding in it, half of the three together; its
   mass and oil within a fifth of GOST 12965-85's 110 kV three-winding units' from 16 to 63 MVA (its
   smallest is heavier than the next size up would have it, its largest lighter) */
eq(frame3({ mva: 40, mvaM: 40, mvaL: 40 }), 60); eq(frame3({ mva: 60, mvaM: 60, mvaL: 20 }), 70);
for (const [mva, t, oil] of [[16, 51.4, 14.5], [25, 65, 21], [40, 83, 23.2], [63, 117.5, 30.3]]) {
  const m = tx3({ mva, mvaM: mva, mvaL: mva, hv: 110, mv: 35, lv: 10 });
  ok(Math.abs(m.mass.total / t - 1) < 0.2, `${mva} MVA: ${m.mass.total.toFixed(0)} t against ${t}`);
  ok(Math.abs(m.mass.oil / oil - 1) < 0.2, `${mva} MVA: ${m.mass.oil.toFixed(1)} t of oil against ${oil}`);
}
ok(tx3({ mvaL: 60 }).P.oil > d.P.oil && tx3({ mvaM: 30 }).P.oil < d.P.oil);

// hv, mv, lv: a higher voltage is a taller porcelain and phases wider apart
ok(reach(tx3({ hv: 220 }), 'hv') > 1.3 * reach(d, 'hv') && reach(open, 'mv') > 1.4 * reach(open, 'lv'));
ok(side3(tx3({ mv: 110, ...bush }).P).mv.S > side3(open.P).mv.S);
// vector: each neutral where its winding is a star or an auto with one
const auto = tx3({ hv: 220, mv: 110, lv: 35, mva: 125, vector: 'YNa0d11', ...bush }), DD = tx3({ vector: 'YNd11d11' }), YYY = tx3({ vector: 'YNyn0yn0+d11' });
ok(d.term.n && d.term.mn && !d.term.ln); ok(auto.term.n && auto.term.mn == null, 'one neutral for the common winding of an autotransformer'); ok(DD.term.n && !DD.term.mn && !DD.term.ln); ok(YYY.term.n && YYY.term.mn && YYY.term.ln);
assert.deepEqual(['YNyn0d11', 'YNa0d11', 'YNyn0yn0+d11'].map(v => { const g = groups3(v); return [g.n, g.mn, g.ln, !!g.auto, !!g.tert]; }), [[true, true, false, false, false], [true, false, false, true, false], [true, true, true, false, true]]);
// zhl: more impedance between the outer windings is a wider tank
ok(tx3({ zhl: d.P.zhl * 1.4 }).P.W > d.P.W);

// hvTerm, mvTerm, lvTerm: a cable connection has a box and no open bushing; to 36 kV that is what it has unless told
ok(d.cable.lv && d.term.lvCable && !tx3({ lvTerm: 'bush' }).cable.lv);
eq(tx3({ mv: 33 }).cable.mv, true); eq(tx3({ mv: 66 }).cable.mv, false); ok(tx3({ mv: 66, mvTerm: 'cable' }).cable.mv);
ok(cells(tx3({ hvTerm: 'cable' })) < cells(d) && tx3({ hvTerm: 'cable' }).term.hvCable);
// ... each winding's cables rise at its own place on the wall
{ const m = tx3({ mv: 33 }), mid = l => l.reduce((a, p) => a + p[1], 0) / l.length; near(mid(m.term.mvCable), side3(m.P).mv.y, 0.2); near(mid(m.term.lvCable), side3(m.P).lv.y, 0.2); }

// cooling: none, fans, then pumps and unit coolers
const fans = m => m.s.filter(q => q.k === 'rotor').length;
eq(fans(tx3({ cooling: 'ONAN' })), 0); ok(fans(d) > 0 && fans(tx3({ cooling: 'OFAF' })) > 0 && fans(tx3({ cooling: 'OFAF', cooler: 'unit' })) > 0);
eq(tx3({ radN: 0 }).s.filter(q => q.m === 'rad').length, 0);
// L, W, H as set; the phases at their spacing
const cover = m => box(m.s.filter(q => q.k === 'ext' && q.m === 'tank' && q.a[2] === 1 && q.p[2] < 0.7));
for (const P of [{}, { L: 9 }, { W: 3.6 }, { H: 4.6 }]) { const m = tx3(P), b = cover(m); near(b.size[0], m.P.W, 0.01); near(b.size[1], m.P.L, 0.01); near(b.hi[2], 0.6 + m.P.H, 0.03); }
near(tx3({ hvS: 1.7 }).term.hv[2][1], 1.7);
for (const w of ['mv', 'lv']) { const m = tx3({ ...bush, [w + 'S']: 0.55 }); near(m.term[w][2][1] - m.term[w][1][1], 0.55, 1e-6); }

/* It holds together at every size and with every choice: figures all there, nothing under the bund's
   floor but its own piers, the conservator the top of the tank's own parts and over the +y end, and
   the unit inside its bund */
for (const P of [{}, { mva: 6.3, hv: 35, mv: 10, lv: 6 }, { mva: 500, hv: 400, mv: 220, lv: 33 }, { mva: 40, hv: 110, mv: 35, lv: 10, oltc: 'detc' }, { vector: 'YNyn0yn0+d11', mv: 33 }, { hvTerm: 'cable', mv: 33 }, { mvEnd: 'r' }, { cooling: 'OFAF', cooler: 'unit' }]) {
  const m = tx3(P), l = JSON.stringify(P);
  for (const q of m.s) for (const p of points(q)) ok(p.every(Number.isFinite), 'a figure missing in ' + q.k + ' ' + l);
  const cons = m.s.filter(q => q.k === 'cyl' && q.m === 'tank' && Math.abs(q.a[0]) === 1 && q.r > 0.2 && q.len > 1 && q.p[2] > zc(m.P) + 0.3).concat(m.s.filter(q => q.k === 'rev' && q.m === 'tank' && Math.abs(q.a[0]) === 1 && q.p[2] > zc(m.P) + 0.3));
  ok(cons.length && cons.every(q => q.p[1] > m.P.L / 2 - 0.5), 'the conservator lies across the +y end ' + l);
  const b = box(m.s.filter(q => ['tank', 'rad', 'fan'].includes(q.m)));
  ok(b.lo[0] > -m.bund.bx && b.hi[0] < m.bund.bx && b.lo[1] > -m.bund.by && b.hi[1] < m.bund.by, 'inside its bund ' + l);
}
