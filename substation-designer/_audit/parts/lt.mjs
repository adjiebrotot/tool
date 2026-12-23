/* The line trap: what each parameter does in life, in figures (parts.mjs runs it). One pole on its
   own, so that a count is a count per phase. */
import { make, solid, box, near, assert } from './lib.mjs';
import { ltWinding, ltUr } from '../../builder/js/parts/line-trap.js';

const lt = (P = {}, kv = 132) => make('lt', { phases: 'all', ...P }, kv, { ph: [0] });
const of = (p, k, m) => solid(p).filter(q => q.k === k && (!m || q.m === m));
const bars = p => of(p, 'tube', 'enamel').filter(q => q.bar);
const packs = p => of(p, 'rev', 'enamel').filter(q => q.sg === 56);
const posts = p => of(p, 'ins').filter(q => q.a[2] === 1 && Math.hypot(q.p[0], q.p[1]) > 0.05 && !q.bare);
const arrester = p => solid(p).find(q => q.bare);
const grids = p => of(p, 'tube', 'poly').filter(q => q.bar === 0.005);
const corona = p => of(p, 'tube', 'alu');
const pads = p => of(p, 'ext', 'alu').filter(q => Math.abs(q.a[1]) === 1 && q.holes);
const tall = p => { const c = p.prims.find(q => q.k === 'cyl' && q.m === 'coil'); return [c.p[2], c.p[2] + c.len]; };
const sum = p => (w => bars(p).length * w.a * w.b)(ltWinding(p.P));

/* The winding fills the coil's outline, the terminals are 0.2 m past it on the middle of a cross arm at
   opposite ends and sides, and their pads reach them: every mounting, every winding, 33 to 500 kV */
for (const kv of [33, 132, 275, 500]) for (const mount of ['post', 'cvt', 'hang']) for (const wind of ['open', 'enc']) {
  const p = lt({ mount, wind }, kv), R = p.P.coilD / 2, [z0, z1] = tall(p), W = wind === 'open' ? bars(p) : packs(p), b = box(W), { a, b: t } = p.term[0], at = [kv, mount, wind].join(' ');
  assert.ok(W.length > 0, at); near(z1 - z0, p.P.coilH);
  if (wind === 'enc') { near(b.lo[2], z0, 1e-9, at); near(b.hi[2], z1, 1e-9, at); near(b.hi[0], R, 1e-9, at); }
  else { near(b.lo[2], z0, 1e-9, at); near(b.hi[2], z1, 1e-9, at); near(b.hi[0], R, 0.001, at); }
  near(Math.abs(a[0]), R + 0.2); near(Math.abs(t[0]), R + 0.2); assert.ok(a[0] * t[0] < 0);
  near(Math.min(a[2], t[2]), z0 - 0.03); near(Math.max(a[2], t[2]), z1 + 0.03);
  const P = pads(p); assert.equal(P.length, 2, at);
  for (const e of [a, t]) assert.ok(P.some(q => { const o = box([q]); return [0, 2].every(i => e[i] > o.lo[i] - 1e-6 && e[i] < o.hi[i] + 1e-6); }), at + ' pad at its terminal');
  // The gap in a corona ring is where the terminal passes
  for (const r of corona(p)) for (const v of r.pts) assert.ok(Math.abs(v[1]) > r.r + 0.03, at + ' ring clear of the terminals');
  assert.equal(corona(p).length, kv > 245 ? 4 : 0, at);
}

// Ir: more aluminium at 1.3 A/mm2, a bigger coil as far as the makers list (4000 A), and a pad with four, six, then nine holes
{ const c = [630, 1250, 2000, 3150, 4000, 6000].map(Ir => lt({ Ir }));
  for (let i = 1; i < c.length; i++) { assert.ok(sum(c[i]) > sum(c[i - 1])); assert.ok(c[i].P.coilD > c[i - 1].P.coilD || c[i].P.Ir > 4000); }
  for (const p of c) near(sum(p) * 1e6, p.P.Ir / 1.3, 1, 'section');
  assert.deepEqual(c.map(p => pads(p)[0].holes.length), [4, 4, 4, 4, 6, 9]);
  const e = c.map(p => packs(lt({ Ir: p.P.Ir, wind: 'enc' })).length); assert.ok(e[5] > e[0] && e.every((v, i) => !i || v >= e[i - 1]), 'more cylinders'); }
// The open coil's mass at 0.2 mH, within a third of Tesmec's whole trap (BLT-1000), which has the rest of it too
for (const [Ir, kg] of [[1250, 150], [2000, 245], [3150, 405]]) { const p = lt({ Ir, mH: 0.2 }), W = ltWinding(p.P), m = 2700 * W.a * W.b * W.par * W.layers * Math.PI * (p.P.coilD - W.wall) * W.turns; assert.ok(m < kg && m > kg * 0.55, `${Ir} A: ${m} of ${kg} kg`); }

// mH: more turns or a bigger coil, and a longer arrester; IPTO gives 3.0 to 4.0 kV at 0.2 mH and 7.6 to 9.9 kV at 0.5 mH for 40 kA
{ const [a, b, c] = [0.2, 0.5, 1].map(mH => lt({ mH }));
  assert.ok(a.P.coilD < b.P.coilD && b.P.coilD < c.P.coilD && a.P.coilH < c.P.coilH);
  assert.ok(arrester(a).len < arrester(b).len && arrester(b).len < arrester(c).len);
  const n = [0.2, 0.5, 1].map(mH => ltWinding({ ...b.P, mH }).turns); assert.ok(n[0] < n[1] && n[1] < n[2]);
  assert.ok(ltUr(0.2, 40) > 3 && ltUr(0.2, 40) < 4 && ltUr(0.5, 40) > 7.5 && ltUr(0.5, 40) < 9.9); }

// wind: bars one coil deep with air between, or cylinders with ducts between, in the same outline
{ const o = lt(), e = lt({ wind: 'enc' }); assert.ok(bars(o).length && !packs(o).length && packs(e).length > 1 && !bars(e).length);
  assert.deepEqual(o.term, e.term); assert.deepEqual(o.live, e.live);
  const r = packs(e).map(q => [Math.min(...q.prof.map(v => v[1])), Math.max(...q.prof.map(v => v[1]))]);
  for (let i = 1; i < r.length; i++) near(r[i - 1][0] - r[i][1], 0.025, 1e-9, 'duct');
  const W = ltWinding(o.P); assert.ok(W.par * W.b < o.P.coilH / W.turns - 0.005, 'air between the turns'); }

// coilD, coilH: a wider coil takes fewer turns for its inductance and twelve arms past 1.5 m; a longer one more
{ const t = P => ltWinding(lt(P).P).turns; assert.ok(t({ coilD: 1.8 }) < t({ coilD: 1.2 }) && t({ coilH: 2 }) > t({ coilH: 1 }));
  const arms = p => of(p, 'ext', 'alu').find(q => Math.abs(q.a[2]) === 1 && q.len === 0.06).pg.length / 3; assert.deepEqual([1.2, 1.8].map(coilD => arms(lt({ coilD }))), [6, 12]); }

// Nothing in the bore touches the winding, at the least and the greatest of everything
for (const wind of ['open', 'enc']) for (const Ir of [50, 2000, 12000]) for (const mH of [0.1, 2]) for (const o of [{}, { coilD: 0.4 }, { coilD: 3 }, { coilH: 0.3 }, { coilD: 0.4, coilH: 3 }]) {
  const p = lt({ wind, Ir, mH, ...o }), Ri = p.P.coilD / 2 - ltWinding(p.P).wall, [z0, z1] = tall(p), at = JSON.stringify({ wind, Ir, mH, ...o });
  assert.ok(Ri > 0.09, at + ' bore');
  const can = of(p, 'rev', 'enamel').find(q => q.sg !== 56), A = arrester(p);
  for (const q of [can, A]) { const r = q.r || Math.max(...q.prof.map(v => v[1])), L = q.len || q.prof.at(-1)[0]; assert.ok(Math.hypot(q.p[0], q.p[1]) + r < Ri, at + ' in the bore'); assert.ok(q.p[2] > z0 && q.p[2] + L < z1, at + ' within its height'); }
}

// bird: none, one grid under the top arms, or one at each end
{ const n = ['no', 'yes', 'both'].map(bird => grids(lt({ bird }))); assert.deepEqual(n.map(v => v.length), [0, 2, 4]);
  const p = lt({ bird: 'both' }), z = grids(p).map(q => q.pts[0][2]), [z0, z1] = tall(p); assert.ok(z.every(v => v > z0 && v < z1) && Math.max(...z) - Math.min(...z) > p.P.coilH - 0.05);
  assert.equal(lt({ mount: 'hang' }).P.bird, 'yes'); }

// mount: three posts, a base on the CVT's cap, or a string from the beam with an eye above and below
{ const p = lt(), c = lt({ mount: 'cvt' }), h = lt({ mount: 'hang' }), eyes = q => of(q, 'ring', 'galv').length;
  assert.deepEqual([p, c, h].map(q => posts(q).length), [3, 0, 0]); assert.deepEqual([p, c, h].map(eyes), [1, 1, 2]);
  near(c.live[0].lowZ, c.P.baseZ); near(box(of(c, 'ext', 'alu')).lo[2], c.P.baseZ);
  const s = of(h, 'ins', 'glass')[0]; near(s.p[2], h.P.baseZ - 0.15); near(h.live[0].insBase, h.P.baseZ - 0.15); }
// beam: two columns of its own, or a hanger out from the gantry's beam
assert.deepEqual(['own', 'gantry'].map(beam => of(lt({ mount: 'hang', beam }), 'lat').length), [3, 0]);
// phases: a coil only where the carrier is coupled, the others straight through
{ const n = phases => make('lt', { phases }).live.length; assert.deepEqual([n('L2'), n('L1L2'), n('all')], [1, 2, 3]);
  const t = make('lt', { phases: 'L1L2' }).term[2]; assert.deepEqual(t.a, t.b); }
// supH, insH, baseZ, mat, shedPitch
{ const p = lt(), b = lt({ supH: 4 }), i = lt({ insH: p.P.insH + 1 }); near(b.live[0].insBase, 4); near(i.live[0].lowZ - p.live[0].lowZ, 1);
  near(posts(p).reduce((s, q) => s + q.len, 0), 3 * p.P.insH); assert.ok(posts(lt({}, 500)).length > 3, 'tall posts in units');
  near(lt({ mount: 'hang', baseZ: 13 }).live[0].insBase, 12.85); assert.ok(posts(lt({ mat: 'poly' })).every(q => q.m === 'poly')); }
