/* The surge arrester: what each parameter does in life, in figures (parts.mjs runs it). One pole on
   its own, so that a count is a count per phase. */
import { make, solid, box, near, assert } from './lib.mjs';

const sa = (P = {}, kv = 132) => make('sa', P, kv, { ph: [0] });
const stack = p => solid(p).filter(q => q.k === 'ins' && q.len > 0.03 && q.a[2] === 1 && Math.hypot(q.p[0], q.p[1]) < 1e-6);
const of = (p, k, m) => solid(p).filter(q => q.k === k && (!m || q.m === m));
const rings = p => of(p, 'ring').sort((a, b) => a.c[2] - b.c[2]);
const feet = p => of(p, 'ins').filter(q => Math.abs(q.len - 0.1) < 1e-9 && q.a[2] === 1);
const top = p => p.term[0].t[2] - 0.17;                 // the top flange's face
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* What the rest of the tool holds to: the housing starts 0.19 m over the support, the terminal is
   0.17 m over the top flange, and the units and their joints fill the height between */
for (const kv of [33, 132, 400, 500]) for (const mat of ['poly', 'porc']) {
  const p = sa({ mat }, kv), L = p.live[0], u = stack(p);
  near(L.insBase, p.P.supH + 0.19); near(top(p), L.insBase + p.P.h); assert.equal(u.length, p.P.units);
  for (let i = 1; i < u.length; i++) near(u[i].p[2] - u[i - 1].p[2], p.P.h / p.P.units);
  assert.ok(u[u.length - 1].p[2] + u[u.length - 1].len < top(p));
}

/* Class: a higher one has wider blocks, so a thicker core, wider sheds, a heavier flange and a wider
   stance (Siemens 3EL1, 3EL2, 3EL3: sheds 142, 172 and 207 mm across; 3EP5, 3EP4, 3EP6: 200, 217, 338) */
const across = { poly: [0.142, 0.172, 0.207], porc: [0.2, 0.217, 0.338] };
for (const mat of ['poly', 'porc']) {
  const c = ['SL', 'SM', 'SH'].map(cls => sa({ cls, mat, h: 0.8 }));
  c.forEach((p, i) => { near(2 * stack(p)[0].r, across[mat][i], 1e-9, mat); near(p.live[0].halfW, stack(p)[0].r); });
  for (const i of [1, 2]) assert.ok(stack(c[i])[0].rc > stack(c[i - 1])[0].rc);
  assert.ok(feet(c[2]).length === 4 && feet(c[0]).length === 3);
  assert.ok(new Set(c.map(top)).size === 1, 'the class leaves the height alone');
}
// A class is made up to a length: a longer one takes the next wider housing, never a thinner one
for (const mat of ['poly', 'porc']) for (const cls of ['SL', 'SM', 'SH']) {
  let was = 0;
  for (let h = 0.3; h <= 9; h += 0.3) { const r = stack(sa({ cls, mat, h }))[0].r; assert.ok(r >= was); was = r; }
}
near(stack(sa({ cls: 'SL', h: 2.4 }))[0].r, 0.086);

/* Housing: porcelain is wider for its class, and each unit is vented at both ends, the hoods on one
   side (-x), the lower opening up and the upper down. Moulded silicone has none */
const hoods = p => of(p, 'ext', 'alu').filter(q => q.holes && Math.abs(q.a[2]) === 1 && box([q]).hi[0] < 0);
for (const units of [1, 2, 3]) {
  const p = sa({ mat: 'porc', units, h: 3 }, 220), v = hoods(p).sort((a, b) => a.p[2] - b.p[2]);
  assert.equal(v.length, 2 * units);
  assert.deepEqual(v.map(q => q.a[2]), Array.from({ length: 2 * units }, (_, i) => i % 2 ? -1 : 1));
  assert.ok(v.every(q => -box([q]).lo[0] > stack(p)[0].r), 'the blast clears the sheds');
}
assert.equal(hoods(sa({ mat: 'poly' }, 220)).length, 0);

/* Units: by default up to 1.3 m each, as saved designs were drawn; the joints are bolted from both sides and
   every unit above the first carries a plate of its own */
for (const [kv, mat, n] of [[33, 'poly', 1], [132, 'poly', 1], [220, 'poly', 2], [400, 'poly', 3], [132, 'porc', 1], [220, 'porc', 2], [400, 'porc', 3], [500, 'porc', 3]]) assert.equal(sa({ mat }, kv).P.units, n, kv + ' ' + mat);
for (const units of [1, 2, 4]) {
  const p = sa({ units }, 220), up = stack(p), at = up.slice(1).map(q => q.p[2]);
  for (const z of at) assert.equal(of(p, 'bolts').filter(q => Math.abs(q.pts[0][2] - z) < 0.06 && Math.hypot(q.pts[0][0], q.pts[0][1]) < 0.12).length, 2);
}

/* Height: no grading ring to 2.1 m, then the makers' diameters, hung lower the longer it is, and a
   second one over it past 5.2 m */
assert.equal(rings(sa({ h: 2 }, 220)).length, 0);
for (const [h, D] of [[2.3, 0.6], [2.8, 0.8], [3.72, 1.0], [3.85, 1.2], [4.4, 1.5], [6.5, 2.1], [7.5, 2.25]]) {
  const p = sa({ h, Ur: 200 }, 220), R = rings(p);
  assert.equal(R.length, h > 5.2 ? 2 : 1); near(2 * R[0].R, D, 1e-9, 'ring at ' + h);
  near(p.live[0].lowZ, R[0].c[2] - R[0].r); near(p.live[0].halfW, R[0].R + R[0].r);
}
const drop = h => { const p = sa({ h, Ur: 200 }, 220); return top(p) - rings(p)[0].c[2]; };
assert.ok(drop(3) > drop(2.2) && drop(5) > drop(3));
// The straps reach from the cover to the ring
{ const p = sa({}, 400), R = rings(p)[0], s = of(p, 'ext', 'alu').filter(q => Math.abs(q.a[2]) < 1e-9 && box([q]).size[2] > 0.3); assert.equal(s.length, 4); for (const q of s) { const b = box([q]); near(b.lo[2], R.c[2] + R.r, 0.01); near(b.hi[2], top(p) + 0.021, 0.001); } }

/* Rated voltage: so many blocks a kilovolt, so the height follows it; from 396 kV a small ring stands
   over the terminal */
near(sa({ Ur: 144 }).P.h / sa({ Ur: 120 }).P.h, 1.2, 0.01);
for (const [Ur, n] of [[336, 0], [395, 0], [396, 1], [420, 1]]) { const p = sa({ Ur, h: 3 }, 400); assert.equal(rings(p).filter(q => q.c[2] > p.term[0].t[2]).length, n); }

/* Support height: the counter stays at eye level, the insulated lead and its stand-offs grow */
const face = p => of(p, 'box', 'paint')[0], lead = p => of(p, 'tube', 'cable')[0], off = p => of(p, 'ins').filter(q => Math.abs(q.a[0]) > 0.9);
for (const support of ['common', 'individual']) {
  const [a, b] = [2.5, 5].map(supH => sa({ supH, support }));
  near(face(a).c[2], 1.6, 0.03); near(face(b).c[2], face(a).c[2]);
  assert.ok(lead(b).pts[0][2] - lead(a).pts[0][2] > 2.4 && off(b).length > off(a).length);
  // The lead starts on the bottom casting, above the insulating feet, and ends on the counter's bushing
  for (const p of [a, b]) {
    const z = lead(p).pts, f = feet(p)[0];
    assert.ok(z[0][2] > f.p[2] + f.len && z.at(-1)[2] > face(p).c[2] + 0.05 && z.at(-1)[2] < face(p).c[2] + 0.2);
    // and the copper below the counter goes to the grid
    const e = p.prims.filter(q => q.earthTail && q.k === 'tube'); assert.equal(e.length, 1); assert.ok(e[0].pts[0][2] < face(p).c[2] && e[0].pts.at(-1)[2] < 0);
  }
}
// The lead touches the support's steel nowhere but at its stand-offs: it hangs clear of the base plate
for (const kv of [132, 400]) { const p = sa({}, kv); assert.ok(lead(p).pts.at(-1)[0] - 0.011 > 0.21 + 0.05); }

/* Support: on one frame the counter has its own post up to the beam, on a pedestal it hangs off it */
{ const post = p => p.prims.filter(q => q.k === 'box' && q.m === 'steel' && q.s[0] === 0.06 && q.s[2] > 1), c = sa({ support: 'common' }), i = sa({ support: 'individual' });
  assert.ok(post(c).length === 1 && post(i).length === 0);
  const beam = c.prims.find(q => q.only2d && q.k === 'box' && q.m === 'steel' && q.s[1] > 0.8); near(post(c)[0].c[2] + post(c)[0].s[2] / 2, beam.c[2] - beam.s[2] / 2, 1e-6, 'the post meets the beam'); }

/* Shed pitch: a closer one, more sheds in the same length */
{ const n = k => stack(sa({ shedPitch: k }))[0].n; assert.ok(n(40) > n(50) && n(50) > n(90)); }

/* The extremes stand up: the shortest housing in six units, the longest in one */
for (const mat of ['poly', 'porc']) for (const [h, units] of [[0.3, 6], [9, 1], [9, 6]]) for (const cls of ['SL', 'SH']) {
  const p = sa({ mat, h, units, cls, supH: 1 });
  for (const q of stack(p)) assert.ok(q.len > 0);
  const b = box(solid(p)); assert.ok(b.lo.concat(b.hi).every(Number.isFinite));
}
// Three phases are three of the same
{ const p = make('sa', {}, 132), one = k => p.prims.filter(q => q.k === 'ins' && Math.abs(q.p[1] - k * p.c.p) < 0.3).length; assert.ok(one(-1) === one(0) && one(0) === one(1)); assert.ok(!same(p.term[0], p.term[1])); }
