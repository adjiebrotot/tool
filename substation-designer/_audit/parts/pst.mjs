/* The phase-shifting transformer: what each of its ratings and choices does to it, in figures, against
   published units and IEC 61936-1's distances. Run by parts.mjs. */
import { make, solid, box, points, loose, near, assert, classOf } from './lib.mjs';
import { share, frame, twoTanks, shiftTaps } from '../../builder/js/parts/phase-shifting-transformer.js';
import { clearanceN } from '../../builder/js/classes.js';

const pst = (P = {}) => { const m = make('pst', P); return { ...m, s: solid(m) }; };
const ok = assert.ok, eq = assert.equal, d = pst({ hv: 220 });
const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

/* Its two sides: the source on +x towards the bay, the load on -x, three phases each in line, in the
   same order across, at one voltage */
for (const P of [{ hv: 132 }, { hv: 220 }, { hv: 400 }, { hv: 132, kind: 'hex' }, { hv: 220, kind: 'quad' }]) {
  const m = pst(P);
  ok(m.term.hv.every(t => t[0] > 0) && m.term.lv.every(t => t[0] < 0));
  for (const w of ['hv', 'lv']) { eq(m.term[w].length, 3); ok(m.term[w][0][1] < m.term[w][1][1] && m.term[w][1][1] < m.term[w][2][1]); }
  eq(m.P.lv, m.P.hv);
}

/* ang, kind: what goes through its cores is the throughput times 2 sin(a/2), or tan a for a
   quadrature booster, so the same 1000 MVA is a far larger machine at 60 degrees than at 10 */
near(share({ kind: 'sym', ang: 30 }), 0.5176, 1e-4); near(share({ kind: 'quad', ang: 30 }), 0.5774, 1e-4);
near(frame({ kind: 'sym', mva: 1000, ang: 60 }), 1000, 1e-6);
ok(pst({ hv: 400, ang: 60 }).mass.total > 2 * pst({ hv: 400, ang: 10 }).mass.total);
/* mva, hv: heavier with each, and each of its two tanks within a quarter of the published ones':
   Hanekenfaehr's 2500 MVA 400 kV at 20 degrees 905 t, Rondissone's 1630 MVA quadrature booster 780 t */
for (const [P, t] of [[{ mva: 2500, hv: 400, ang: 20 }, 905], [{ mva: 1630, hv: 400, ang: 18, kind: 'quad' }, 780]]) { const m = pst(P); ok(Math.abs(m.mass.total / 2 / t - 1) < 0.25, `${P.mva} MVA: ${m.mass.total / 2} t against ${t}`); }
ok(pst({ hv: 220, mva: 1000 }).mass.total > d.mass.total);

/* tanks: one core of a small unit in one tank with the other; from 200 kV or 150 MVA of frame two tanks
   side by side in one pit, the gap between them as set. A single core has one tank and no neutral */
ok(!twoTanks(pst({ hv: 132, mva: 100 }).P) && twoTanks(d.P) && !twoTanks(pst({ hv: 220, kind: 'hex' }).P));
eq(d.twoTanks, true); ok(d.term.n && !pst({ hv: 132, kind: 'hex' }).term.n);
{ const a = pst({ hv: 220, gap: 3 }), b = pst({ hv: 220, gap: 5 }); near(b.bund.bx - a.bund.bx, 1, 0.02); }
// steps: finer steps are a smaller changer; past 3500 kVA a step, one to a phase and the switch
ok(shiftTaps(pst({ hv: 220, steps: 32 }).P).kva < shiftTaps(pst({ hv: 220, steps: 8 }).P).kva);
eq(shiftTaps(pst({ hv: 132, mva: 60 }).P).heads, 1); eq(shiftTaps(pst({ hv: 400, mva: 2500 }).P).heads, 4);
// z: more impedance is a wider tank. L, W, H, hvS as set
ok(pst({ hv: 220, z: d.P.z * 1.5 }).P.W > d.P.W);
near(pst({ hv: 220, hvS: 3.1 }).term.hv[2][1], 3.1, 0.02);
{ const cover = m => box(m.s.filter(q => q.k === 'ext' && q.m === 'tank' && q.a[2] === 1 && q.p[2] < 0.7)); for (const P of [{}, { L: 12 }, { H: 5 }]) near(cover(pst({ hv: 132, ...P })).size[1], pst({ hv: 132, ...P }).P.L, 0.02); }
// cooling: none, fans, then pumps and unit coolers
const fans = m => m.s.filter(q => q.k === 'rotor').length;
eq(fans(pst({ hv: 220, cooling: 'ONAN' })), 0); ok(fans(d) > 0 && fans(pst({ hv: 220, cooling: 'OFAF', cooler: 'unit' })) > 0);
// oil, bundM, bundD, fill, water: the pit holds the oil of both tanks and the water on it
ok(d.bund.vol >= d.bund.need - 0.01 && pst({ hv: 220, bundM: d.P.bundM + 1 }).bund.bx > d.bund.bx);

/* At each voltage, rating and kind: all its figures there, nothing on its own, inside its pit, and the
   air of its class between the phases, between its sides and to earth */
for (const hv of [33, 66, 132, 220, 400, 500, 765]) for (const mva of [30, 1000]) for (const X of [{}, { kind: 'hex' }, { kind: 'quad', ang: 60 }, { tanks: 'one' }, { tanks: 'two' }]) {
  const m = pst({ hv, mva, ...X }), l = JSON.stringify({ hv, mva, ...X }), c = classOf(hv), N = clearanceN(c.Um, c.LI, c.SI);
  for (const q of m.s) for (const p of points(q)) ok(p.every(Number.isFinite), 'a figure missing in ' + q.k + ' ' + l);
  eq(loose(m.s).length, 0, 'something stands on nothing ' + l);
  for (const w of ['hv', 'lv']) for (let i = 1; i < 3; i++) ok(gap(m.term[w][i], m.term[w][i - 1]) >= N.pp / 1000 - 0.01, `phases ${gap(m.term[w][i], m.term[w][i - 1]).toFixed(2)} m apart ${l}`);
  for (const a of m.term.hv) for (const b of m.term.lv) ok(gap(a, b) >= N.pe / 1000, 'its two sides too close ' + l);
  const b = box(m.s.filter(q => ['tank', 'rad', 'fan'].includes(q.m)));
  ok(b.lo[0] > -m.bund.bx && b.hi[0] < m.bund.bx && b.lo[1] > -m.bund.by && b.hi[1] < m.bund.by, 'inside its bund ' + l);
}
