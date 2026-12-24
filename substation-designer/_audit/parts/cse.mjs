/* The cable sealing end: what each parameter does in life, in figures (parts.mjs runs it). One pole on
   its own, so that a count is a count per phase. */
import { make, solid, box, near, assert, classOf, DEFS } from './lib.mjs';
import { resolveParams } from '../../builder/js/library.js';
import { cableOf } from '../../builder/js/parts/cable-sealing-end.js';

const cse = (P = {}, kv = 132, ph = [0]) => make('cse', P, kv, { ph });
const of = (p, k, m) => solid(p).filter(q => q.k === k && (!m || q.m === m));
const X = n => `${n} mm² Cu XLPE`;
// The insulators proper (not the small ones under the base plate)
const housings = p => of(p, 'ins').filter(q => q.len > 0.2 && q.a[2] === 1);
const feet = p => of(p, 'ins').filter(q => q.len < 0.2);
const cables = p => of(p, 'tube', 'cable').filter(q => !q.only3d), leads = p => of(p, 'tube', 'cable').filter(q => q.only3d);
const bolt = p => of(p, 'rev', 'alu').filter(q => Math.abs(q.p[2] - (p.P.supH + p.P.insH + 0.12)) < 1e-6)[0];

/* What the rest of the tool holds to: the insulation starts at the support height, the terminal is
   0.2 m over the head and 0.25 m towards the busbar, the cable leaves 1.6 m on and 1.2 m down */
for (const kv of [33, 132, 400, 500]) for (const mat of ['poly', 'porc']) for (const cable of ['1 × ' + X(400), '2 × ' + X(2500)]) {
  const p = cse({ mat, cable }, kv), L = p.live[0], t = p.term[0].t, zt = p.P.supH + p.P.insH;
  near(L.insBase, p.P.supH); near(L.lowZ, zt); near(t[0], -0.25); near(t[2], zt + 0.2);
  near(p.ends[0][2], -1.2);
  // The conductor's lug ends on the terminal, and the cable on its end
  const b = p.prims.find(q => q.k === 'cyl' && Math.abs(q.p[0] + 0.18) < 1e-9 && q.a[0] === -1); near(b.p[0] + b.a[0] * b.len, t[0], 1e-9); near(b.p[2], t[2]);
  assert.ok(cables(p).every(q => Math.abs(q.pts.at(-1)[0] - p.ends[0][0]) < 1e-9));
}

/* Cable, its size. The outside diameter is ABB's table for the voltage and the section, whatever way the
   size is written, and the bend, the cleats, the entrance and the top bolt follow */
for (const [kv, a, mm] of [[132, 240, 68], [132, 1000, 86.4], [132, 2000, 106.1], [220, 1600, 119.2], [400, 1000, 118.7], [400, 2500, 140.8], [66, 800, 67.9]]) {
  const p = cse({ cable: '1 × ' + X(a) }, kv); near(2000 * cables(p)[0].r, mm, 1.6, kv + ' kV ' + a);
}
for (const [t, n, a] of [['1 × 1000 mm² Cu XLPE', 1, 1000], ['2x1600', 2, 1600], ['800 mm²', 1, 800], ['3 x 1C x 630', 3, 630], ['1 x 1,600 mm2 Al', 1, 1600], ['9 × 400', 4, 400], ['as the maker says', 1, 1000], ['', 1, 1000]]) { const C = cableOf(t, 145); assert.equal(C.n, n, t); near(C.area, a, 1e-9, t); }
near(cableOf('2000 kcmil Cu', 145).area, 1013, 1);
for (const [a, mm] of [[400, 30], [500, 30], [630, 40], [1000, 40], [1200, 50], [2500, 50]]) near(2000 * bolt(cse({ cable: '1 × ' + X(a) })).prof[2][1], mm, 1e-6, 'bolt for ' + a);
{ const s = [240, 1000, 2500].map(a => cse({ cable: '1 × ' + X(a) })), r = p => cables(p)[0].r;
  // At ten diameters: the first point of the bend is that far over its lowest
  for (const p of s) near(cables(p)[0].pts[1][2] + 1.2, 20 * r(p), 1e-9, 'bending radius');
  const cleat = p => box(of(p, 'cyl', 'rubber')).size[1], sleeve = p => box(of(p, 'rev', 'rubber')).size[1];
  for (const i of [1, 2]) assert.ok(r(s[i]) > r(s[i - 1]) && cleat(s[i]) > cleat(s[i - 1]) && sleeve(s[i]) > sleeve(s[i - 1]));
  // The insulator takes them all
  assert.ok(new Set(s.map(p => housings(p)[0].r)).size === 1);
  // and the lining touches the cable in every cleat
  for (const p of s) for (const q of of(p, 'cyl', 'rubber')) assert.ok(q.r > r(p) && q.r < r(p) * 1.3); }

/* Cable, how many: each has a termination, a bonding lead and a place of its own along the bay, the first
   where it always was; each group of three its own link box */
for (const kv of [33, 132, 400]) for (const n of [1, 2, 3, 4]) {
  const p = cse({ cable: n + ' × ' + X(1600) }, kv), H = housings(p);
  assert.equal(H.length, n); assert.equal(cables(p).length, n); assert.equal(leads(p).length, n); assert.equal(of(p, 'box', 'cab').filter(q => q.s[2] > 0.3).length, n);
  near(H[0].p[0], 0);
  for (let i = 1; i < n; i++) assert.ok(H[i].p[0] - H[i - 1].p[0] >= 1 - 1e-9);
  assert.equal(of(p, 'tube', 'cond').length, n - 1);
  // Rings of neighbours stay apart, and every termination is over the platform
  const R = of(p, 'ring', 'alu').filter(q => q.R > 0.2); for (let i = 1; i < R.length; i++) assert.ok(R[i].c[0] - R[i - 1].c[0] > 2 * (R[i].R + R[i].r));
  const deck = p.prims.find(q => q.k === 'box' && q.m === 'steelw' && Math.abs(q.s[2] - 0.04) < 1e-9); assert.ok(deck.c[0] + deck.s[0] / 2 > H[n - 1].p[0] + 0.5);
  // The cables run on side by side, never through one another
  const e = cables(p).map(q => q.pts.at(-1)[1]); for (let i = 1; i < n; i++) assert.ok(e[i] - e[i - 1] > 2 * cables(p)[0].r);
}
// A yard with its own ratings: a feeder of 4000 A takes two cables a phase by itself
const rated = more => { const c = Object.assign({}, classOf(132), more), P = resolveParams(DEFS.cse, {}, c); return DEFS.cse.build(P, { c, ph: [0], W: c.W, live: [], link: null }); };
for (const [Irf, n] of [[2000, 1], [4000, 2]]) assert.equal(housings(rated({ Irf })).length, n);

/* The sheath is kept off the steel: the lead leaves the bell above the mounting plate's steel and runs to
   its link box, and up to 52 kV a composite one has neither base plate nor support insulators */
for (const kv of [33, 132, 400]) { const p = cse({ mat: 'porc' }, kv), lb = of(p, 'box', 'cab')[0]; assert.equal(feet(p).length, 4); const f = feet(p)[0]; assert.ok(leads(p)[0].pts[0][2] < f.p[2]); const e = leads(p)[0].pts.at(-1); assert.ok(Math.abs(e[0] - lb.c[0]) < lb.s[0] / 2 && Math.abs(e[1] - lb.c[1]) < lb.s[1] / 2); }
assert.equal(feet(cse({ mat: 'poly' }, 33)).length, 0); assert.equal(feet(cse({ mat: 'poly' }, 66)).length, 4);
// The lead carries the yard's fault current: 25 kA for 1 s needs 175 mm2, 63 kA needs 441
for (const [Ik, mm] of [[25, 26], [40, 29], [63, 36]]) near(2000 * leads(rated({ Ik, tk: 1 }))[0].r, mm, 1e-9, Ik + ' kA');

/* Termination height: a longer insulator is wider, on a wider flange, and never overhangs its base plate */
{ const [a, b] = [1.5, 3].map(insH => cse({ insH })); assert.ok(housings(b)[0].r > housings(a)[0].r && housings(b)[0].len > housings(a)[0].len); }
for (const kv of [33, 132, 500]) for (const insH of [0.3, 2, 8]) {
  const p = cse({ insH }, kv), z = p.P.supH, B = of(p, 'ext', 'alu').find(q => Math.abs(q.p[2] - z + 0.09) < 1e-9 && Math.abs(q.len - 0.03) < 1e-9), F = of(p, 'rev', 'alu').find(q => Math.abs(q.p[2] - z + 0.06) < 1e-9);
  assert.ok(box([B]).size[1] / 2 >= Math.max(...F.prof.map(v => v[1])), `flange on its base plate, ${kv} kV ${insH} m`);
}

// Insulation: brown porcelain on cemented flanges, or silicone sheds on a glass fibre tube
assert.ok(of(cse({ mat: 'porc' }), 'cyl', 'conc').length === 2 && of(cse({ mat: 'poly' }), 'cyl', 'conc').length === 0);
assert.equal(housings(cse({ mat: 'poly' }))[0].m, 'poly');

// Voltage: a ring over the head from 245 kV, a longer termination on a wider base
for (const [kv, n] of [[33, 0], [150, 0], [220, 1], [500, 1]]) assert.equal(of(cse({}, kv), 'ring', 'alu').filter(q => q.R > 0.2).length, n);

/* Support height and platform: the platform keeps 1.3 m under the terminations; reached live it drops until
   the insulation is 2.25 m over it. The channel and its cleats reach up to the last cleat under the sleeve */
const deckZ = p => p.prims.find(q => q.k === 'box' && q.m === 'steelw' && Math.abs(q.s[2] - 0.04) < 1e-9).c[2] - 0.02;
near(deckZ(cse({ supH: 4 })), 2.7); near(deckZ(cse({ supH: 4, deck: 'live' })), 1.75);
{ const n = p => of(p, 'cyl', 'rubber').length; assert.ok(n(cse({ supH: 6 })) > n(cse({ supH: 2.7 }))); }
for (const kv of [33, 132, 400]) for (const mat of ['poly', 'porc']) for (const deck of ['dead', 'live']) for (const supH of [1, 2.5, 6, 20]) {
  const p = cse({ supH, deck, mat }, kv), zs = of(p, 'cyl', 'rubber').map(q => q.p[2] + q.len), ch = Math.max(...of(p, 'ext', 'steel').filter(q => q.a[2] === 1 && q.p[2] < 0.05).map(q => q.p[2] + q.len));
  const plateZ = supH - (mat === 'poly' && kv === 33 ? 0.15 : 0.09 + 0.1);
  assert.ok(ch < plateZ && Math.max(...zs.filter(z => z < plateZ - 0.05)) <= ch + 0.07, `the cleats are on their channel, ${kv} kV ${mat} ${deck} ${supH} m`);
}

// Support: one frame, or two pedestals a phase each with a crosshead under the deck
{ const three = support => make('cse', { support }, 132), heads = p => of(p, 'ext', 'steel').filter(q => Math.abs(q.a[1]) === 1 && Math.abs(q.len - 1.2) < 1e-9).length; assert.equal(heads(three('individual')), 6); assert.equal(heads(three('common')), 0); }

// Guard: four panels of mesh on posts. Sheds: a closer pitch, more of them
assert.equal(of(cse({ guard: 'mesh' }), 'box', 'fence').length - of(cse(), 'box', 'fence').length, 4);
assert.ok(housings(cse({ shedPitch: 40 }))[0].n > housings(cse({ shedPitch: 90 }))[0].n);

// Three phases are three of the same
{ const p = make('cse', {}, 132), one = k => housings(p).filter(q => Math.abs(q.p[1] - k * p.c.p) < 0.3).length; assert.ok(one(-1) === 1 && one(0) === 1 && one(1) === 1); }
