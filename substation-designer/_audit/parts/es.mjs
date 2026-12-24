/* The earthing switch's parameters, each doing what it does in life, and the piece holding together:
   nothing stands clear of what carries it. mechanisms.mjs tests that nothing meets in the stroke. */
import { assert, make, solid, box, near } from './lib.mjs';

const ONE = { ph: [0] };
const es = (P = {}, kv = 132, o = ONE) => { const p = make('es', P, kv, o); return { ...p, s: solid(p) }; };
const cu = p => p.s.filter(q => q.m === 'cu'), ins = p => p.s.filter(q => q.k === 'ins');
const blade = p => p.s.find(q => q.k === 'tube' && q.m === 'alu' && q.mv);
// Contact fingers: narrow copper strips that do not move with the blade
const fingers = p => cu(p).filter(q => q.k === 'ext' && !q.mv && q.len < 0.021 && q.pg.length === 8).length;
const braids = p => cu(p).filter(q => q.k === 'ext' && q.len > 0.04 && q.pg.length === 18);
const thick = q => Math.hypot(q.pg[0][0] - q.pg.at(-1)[0], q.pg[0][1] - q.pg.at(-1)[1]);
const earth = p => cu(p).filter(q => q.k === 'tube' && q.only3d && !q.mv && box([q]).lo[2] < 1)[0].r;
const long = p => { const [a, b] = blade(p).pts; return Math.hypot(...a.map((v, i) => v - b[i])); };

// Position: folded along the frame or upright in the contact, the pointer and the indicator with it
{
  const a = es(), b = es({ state: 'closed' }), A = blade(a).pts, B = blade(b).pts;
  near(A[0][2], A[1][2], 1e-9, 'open, the blade lies level'); near(B[0][0], B[1][0], 1e-9, 'closed, it stands upright');
  near(A[0][0], B[0][0], 1e-9, 'on the same hinge'); assert.ok(A[1][0] < A[0][0], 'folded back beside the post');
  assert.ok(a.s.some(q => q.m === 'indO') && b.s.some(q => q.m === 'indC'), 'green open, red earthed');
  assert.equal(b.s.length - a.s.length, 2, 'closed, the interlock key is held in the drive');
  assert.deepEqual(a.term, b.term);
}
// Heights: the support carries it all up, the insulator lengthens the blade
near(es({ supH: 3.5 }).live[0].insBase - es({ supH: 2.7 }).live[0].insBase, 0.8, 1e-9, 'support height');
near(es({ insH: 2 }).term[0].t[2] - es({ insH: 1.5 }).term[0].t[2], 0.5, 1e-9, 'insulator height');
near(long(es({ insH: 2 })) - long(es({ insH: 1.5 })), 0.5, 1e-6, 'blade by insulator height');
assert.ok(long(es({}, 400)) > 2 * long(es()), 'a longer blade at 400 kV');

/* Short-time current: a finger for each 8.3 kA, so six at 50 kA; a 16 mm contact bar and one braid to
   40 kA, 31 mm and two above; the tube, the braid, the earth conductor and the post all stouter. */
assert.deepEqual([25, 40, 50].map(Ik => fingers(es({ Ik }))), [4, 6, 6], 'fingers by short-time current');
assert.deepEqual([50, 80, 125].map(Ik => fingers(es({ Ik }, 400))), [8, 10, 16], 'fingers of the ring at 400 kV');
assert.deepEqual([25, 40, 50, 63].map(Ik => braids(es({ Ik })).length), [1, 1, 2, 2], 'braids by short-time current');
{
  const bar = Ik => Math.max(...cu(es({ Ik })).filter(q => q.k === 'ext' && q.mv).map(q => q.len));
  near(bar(40), 0.016, 1e-9, 'contact bar to 40 kA'); near(bar(50), 0.031, 1e-9, 'contact bar over 40 kA');
  for (const f of [p => blade(p).r, earth, p => ins(p)[0].r]) assert.ok(f(es({ Ik: 25 })) < f(es()) && f(es()) < f(es({ Ik: 63 })), 'stouter for more current');
  assert.ok(thick(braids(es({ Ik: 25 }))[0]) < thick(braids(es())[0]), 'thicker braid');
  // What the fault leaves in it: 88 A/mm2 for a second in the aluminium tube, 135 in the braids' copper (60 % filled)
  for (const [Ik, kv] of [[125, 132], [40, 33], [63, 400]]) {
    const p = es({ Ik }, kv), I = Ik * 1000 * Math.sqrt(p.c.tk || 1), r = blade(p).r * 1000;
    assert.ok(I / (1.374 * r * r) <= 88.5, `the tube at ${Ik} kA, ${kv} kV`);
    if (Ik < 125) assert.ok(I / braids(p).reduce((s, q) => s + q.len * thick(q) * 0.6e6, 0) <= 137, `the braids at ${Ik} kA, ${kv} kV`);
  }
}
/* The second motion: from 245 kV, and over 50 kA from 123 kV, the blade slides down out of a ring of
   fingers before it turns. */
{
  const two = (P, kv) => blade(es(P, kv)).mv.k === 'seq';
  assert.deepEqual([[{}, 132], [{ Ik: 50 }, 132], [{ Ik: 63 }, 132], [{}, 220], [{ Ik: 63 }, 66]].map(a => two(...a)), [false, false, true, true, false], 'second motion');
}
// Induced current: class B adds a whip on the blade and a horn on the contact, level with its tip
for (const kv of [33, 132, 400]) {
  const whip = p => p.s.find(q => q.k === 'tube' && q.m === 'steel' && q.mv), horn = p => p.s.find(q => q.k === 'tube' && q.m === 'cu' && !q.only3d && !q.mv);
  const a = es({ ic: 'A' }, kv), b = es({ ic: 'B', state: 'closed' }, kv);
  assert.ok(!whip(a) && !horn(a) && whip(b) && horn(b), kv + ' kV arcing whip and horn');
  const w = whip(b).pts[1], h = horn(b).pts[0]; near(w[1], h[1], 1e-9, 'in one plane'); assert.ok(h[2] - w[2] > 0.006 && h[2] - w[2] < 0.03, 'the whip under the horn');
}
// The terminal pad: 4 holes to 300 kV and 6 above, wider with the voltage (Coelme ES), the line's clamp on its middle
{
  const pad = kv => es({}, kv).s.find(q => q.k === 'ext' && q.m === 'alu' && q.holes && q.holes.length >= 4), wide = q => Math.max(...q.pg.map(p => p[1])) * 2;
  assert.deepEqual([33, 132, 400].map(kv => pad(kv).holes.length), [4, 4, 6]);
  [[33, 0.1], [132, 0.12], [400, 0.16]].forEach(([kv, w]) => near(wide(pad(kv)), w, 1e-9, kv + ' kV pad'));
}
// Support: one drive on a common support, one to each pole on its own; the conductor runs down to the grid's riser
{
  const three = { ph: [-3, 0, 3] }, locks = P => es(P, 132, three).s.filter(q => q.k === 'box' && q.m === 'cab').length;
  assert.equal(locks({ support: 'individual' }), 3 * locks({ support: 'common' }), 'a drive to each pole');
  assert.equal(new Set(['tube', 'lattice'].map(supStyle => es({ support: 'individual', supStyle }).s.filter(q => box([q]).lo[2] < 0.5 && box([q]).hi[2] > 1.5).map(q => q.k).sort().join())).size, 2, 'support steel');
}
for (const mat of ['porc', 'poly']) assert.ok(ins(es({ mat })).every(q => q.m === mat), mat);
assert.ok(ins(es({ shedPitch: 50 }))[0].n > ins(es({ shedPitch: 90 }))[0].n, 'shed pitch');

// It holds together: every piece's bounding box meets another's, back to the ground
function groups(prims, tol = 0.004) {
  const B = prims.map(q => { const b = box([q]); if (q.k === 'lat') for (let i = 0; i < 3; i++) { b.lo[i] -= q.w / 2; b.hi[i] += q.w / 2; } return b; }), par = B.map((_, i) => i), f = i => (par[i] === i ? i : (par[i] = f(par[i])));
  const ord = B.map((_, i) => i).sort((a, b) => B[a].lo[0] - B[b].lo[0]);
  for (let u = 0; u < ord.length; u++) for (let v = u + 1; v < ord.length; v++) {
    const a = B[ord[u]], b = B[ord[v]]; if (b.lo[0] > a.hi[0] + tol) break;
    if ([1, 2].every(i => b.lo[i] <= a.hi[i] + tol && a.lo[i] <= b.hi[i] + tol)) par[f(ord[u])] = f(ord[v]);
  }
  const G = {}; prims.forEach((q, i) => (G[f(i)] ||= []).push(q)); return Object.values(G).sort((a, b) => b.length - a.length);
}
for (const kv of [33, 132, 400]) for (const state of ['open', 'closed']) for (const P of [{}, { ic: 'B', Ik: 63, support: 'individual', supStyle: 'lattice' }, { Ik: 20, support: 'common', supStyle: 'tube' }, { insH: 0.3 }, { insH: 6, support: 'individual' }]) {
  const G = groups(es({ state, ...P }, kv).s);
  assert.equal(G.length, 1, `${kv} kV ${state} ${JSON.stringify(P)}: something stands clear, ${G.slice(1).map(g => g.map(q => q.k + ' ' + q.m).slice(0, 4).join(', ') + ' at ' + box(g).lo.map(x => x.toFixed(2))).join('; ')}`);
}
