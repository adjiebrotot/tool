/* The neutral earthing resistor: what each parameter does, in figures, and that it holds together. */
import { make, solid, points, box, near, assert, classOf } from './lib.mjs';
import { nerSize, nerSwitch } from '../../builder/js/parts/earthing-resistor.js';

const mk = (P = {}) => make('ner', P), of = (o, f) => solid(o).filter(f), size = P => nerSize(mk(P).P);
const packs = o => of(o, q => q.k === 'ext' && q.m === 'coil'), posts = o => of(o, q => q.k === 'ins'), blades = o => of(o, q => q.k === 'ext' && q.pg.length === 6 && q.m === 'galv' && Math.abs(q.a[0]) === 1 && q.len < 1.3);
const base = mk();

/* The heat against a maker's unit: 64 ohm, 300 A, 10 s is 57.6 MJ (URJA for POWERGRID, 5.76 MW). At its
   490 K rise that is 235 kg of elements of a 1320 kg unit; at 760 K, 152 kg */
{ const Z = size({ un: 33.26, ohm: 64 }); near(Z.amps, 300, 0.5); near(Z.mj, 57.6, 0.2); near(Z.kg, 57600 / 0.5 / 760, 1); assert.ok(Z.kg * 760 / 490 < 1320 * 0.25);
  // Its body, 2150 x 1500 x 1975 mm for 490 K, is 4.1 m3 at 760 K
  near(Z.L * Z.W * Z.H, 2.15 * 1.5 * 1.975 * 490 / 760, 0.6, 'volume');
  const E = size({ un: 11, ohm: 6.35 }); near(E.W, 1.1, 0.1, 'ENWL: 11 kV, 1000 A in a body 1.1 m wide'); near(E.H, 2.38, 0.1, 'nine tiers, Danotherm'); }
// The conductor carries its own heat: R = rho L / A and m = d L A agree with the ohms and the kilograms
for (const P of [{}, { un: 20, ohm: 12 }, { un: 20, ohm: 40 }, { un: 20, ohm: 500 }]) { const Z = size(P); near(0.95e-6 * Z.len / (Z.mm2 * 1e-6) / mk(P).P.ohm, 1, 1e-6, 'ohms'); }

// ohm: more current, a heavier conductor and more tiers; from wire to edge-wound strip to stamped plates
{ const k = [500, 200, 40, 12].map(ohm => size({ un: 20, ohm })); assert.deepEqual(k.map(z => z.kind), ['wire', 'coil', 'grid', 'grid']);
  k.slice(1).forEach((z, i) => assert.ok(z.mm2 > k[i].mm2 && z.kg > k[i].kg && z.L * z.H >= k[i].L * k[i].H));
  assert.equal(packs(mk({ un: 20, ohm: 500 })).length, 0); assert.ok(of(mk({ un: 20, ohm: 200 }), q => q.k === 'rev' && q.m === 'coil').length >= 6);
  const lead = o => Math.max(...of(o, q => q.k === 'tube' && q.m === 'cu').map(q => q.r)); assert.ok(lead(mk({ un: 20, ohm: 4 })) > lead(mk({ un: 20, ohm: 40 }))); }
// sec: the same current for longer, so more tiers and modules, a pack for each tier
{ const a = mk({ sec: 5 }), b = mk({ sec: 30 }); assert.ok(packs(b).length > packs(base).length && packs(base).length > packs(a).length);
  for (const o of [a, base, b]) { const Z = nerSize(o.P); assert.equal(packs(o).length, Z.rows * Z.cols * Z.f); } }
// un: taller standoffs and bushing, wider clearances
{ const a = mk({ un: 11, ohm: 6.35, entry: 'bush' }), b = mk({ un: 66, ohm: 38 }), st = o => Math.max(...posts(o).filter(q => q.rc === 0.03).map(q => q.len)), bush = o => Math.max(...posts(o).filter(q => q.m === 'porc').map(q => q.len));
  assert.ok(st(b) > st(base) && st(base) > st(a) && bush(b) > bush(base) && bush(base) > bush(a)); assert.ok(size({ un: 66, ohm: 38 }).clr > size({}).clr); }

// entry: the earthed flange 2.9 m up or more on a bushing; a cable box within reach
for (const P of [{}, { un: 20, ohm: 40 }, { un: 20, ohm: 500 }, { un: 132, ohm: 400 }]) { const o = mk(P), f = Math.min(...posts(o).filter(q => q.m === 'porc' && q.a[2] === 1 && Math.abs(q.p[0] - o.term.n[0]) < 0.01).map(q => q.p[2])); assert.ok(f >= 2.9, 'flange at ' + f); }
{ const o = mk({ un: 11, ohm: 6.35 }); assert.ok(o.term.n[2] < 1.5); assert.equal(posts(o).filter(q => q.m === 'poly').length, 0); assert.equal(of(o, q => q.k === 'cyl' && q.bore && q.r === 0.1).length, 2, 'two slip-over CTs'); }

/* sw: a compartment between the elements and the terminal end, longer for a higher voltage, and the
   terminal goes out with it; none leaves everything where it was */
{ for (const P of [{}, { un: 11 }]) for (const sw of ['iso', 'vc']) { const o = mk({ ...P, sw }); near(o.term.n[0] - mk(P).term.n[0], nerSwitch(o.P), 1e-9); near(o.term.n[2], mk(P).term.n[2], 1e-9); }
  assert.equal(nerSwitch(base.P), 0); assert.ok(nerSwitch(mk({ sw: 'iso', un: 132 }).P) > nerSwitch(mk({ sw: 'iso' }).P));
  assert.equal(of(mk({ sw: 'iso' }), q => q.m === 'valve').length, 1, 'a handle'); assert.equal(of(mk({ sw: 'vc' }), q => q.m === 'indC' || q.m === 'indO').length, 2, 'two lamps');
  const h = of(mk({ sw: 'iso' }), q => q.m === 'valve')[0], r = of(mk({ sw: 'iso', mount: 'ins' }), q => q.m === 'valve')[0]; for (const q of [h, r]) assert.ok(q.c[2] > 0.9 && q.c[2] < 1.7, 'handle within reach'); }

// mount: post insulators at every leg, their feet 2.5 m up, as tall as the phase voltage asks
{ const o = mk({ mount: 'ins' }), low = posts(o).filter(q => q.m === 'porc' && Math.abs(q.p[2] - 2.5) < 1e-9); assert.equal(low.length, 2 * (nerSize(o.P).cols + 1)); near(low[0].len, classOf(33 / Math.sqrt(3)).ins, 1e-9);
  // Not earthed: no steel that stands on the pad comes up past the insulators' feet, and the earth lead leaves on a bushing as long as they are
  const Z = nerSize(o.P), up = of(o, q => q.k === 'box' && (q.m === 'galv' || q.m === 'steel') && box([q]).lo[2] < 1 && q.c[0] < Z.L / 2 + 0.5); assert.ok(Math.max(...up.map(q => box([q]).hi[2])) <= 2.5);
  near(posts(o).find(q => Math.abs(q.a[0]) === 1).len, low[0].len, 1e-9, 'earth end bushing');
  assert.deepEqual(mk({ un: 11, mount: 'ins' }).term, mk({ un: 11 }).term, 'a cable box stays on its frame'); }

// Louvres low and high with plain sheet between them, for the air and for the signs
{ const z = [...new Set(blades(base).map(q => +q.p[2].toFixed(3)))].sort((a, b) => a - b), gap = z.slice(1).map((v, i) => v - z[i]); assert.ok(Math.max(...gap) > 0.5 && gap.filter(v => v < 0.1).length === gap.length - 1); }
// The canopy ends short of the bushing's flange, which stands on the terminal chamber
for (const un of [20, 33, 132]) { const o = mk({ un, ohm: un }), c = of(o, q => q.k === 'ext' && q.pg.length === 10 && q.len > 1)[0], t = of(o, q => q.k === 'cyl' && q.m === 'tank' && q.a[2] === 1 && Math.abs(q.p[0] - o.term.n[0]) < 1e-6)[0]; assert.ok(c.p[0] + c.len < o.term.n[0] - t.r - 0.05, 'canopy clear of the bushing'); }
// The neutral's jumper ends on its terminal
{ const j = of(base, q => q.k === 'tube' && q.m === 'cond')[0].pts, e = j[j.length - 1]; near(Math.hypot(...e.map((v, i) => v - base.term.n[i])), 0.02, 1e-6); }
// shedPitch
{ const n = o => posts(o).reduce((a, q) => a + q.n, 0); assert.ok(n(mk({ shedPitch: 45 })) > n(mk({ shedPitch: 120 }))); }

// Nothing hangs in the air: every piece reaches the ground through pieces that touch (their bounds, to 4 mm)
function loose(all) {
  const it = all.flatMap((q, id) => (q.k === 'tube' ? q.pts.slice(1).map((p, i) => ({ ...q, pts: [q.pts[i], p] })) : q.k === 'bolts' ? q.pts.map(p => ({ ...q, pts: [p] })) : [q]).map((s, i) => ({ id: q.k === 'bolts' ? id + ':' + i : id, q, b: box([s]) }))).sort((a, b) => a.b.lo[0] - b.b.lo[0]);
  const up = it.map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map();
  it.forEach((A, m) => {
    if (seen.has(A.id)) up[top(m)] = top(seen.get(A.id)); else seen.set(A.id, m);
    for (let n = m + 1; n < it.length && it[n].b.lo[0] <= A.b.hi[0] + 0.004; n++) if ([1, 2].every(c => A.b.lo[c] <= it[n].b.hi[c] + 0.004 && it[n].b.lo[c] <= A.b.hi[c] + 0.004)) up[top(m)] = top(n);
  });
  const down = new Set(it.map((A, i) => (A.b.lo[2] <= 0.05 ? top(i) : -1)));
  return it.filter((A, i) => !down.has(top(i))).map(A => A.q.k + ' ' + A.q.m);
}
for (const P of [{}, { un: 11, ohm: 6.35 }, { un: 20, ohm: 40 }, { un: 20, ohm: 500, mount: 'ins', sw: 'vc' }, { mount: 'ins', sw: 'iso' }, { sw: 'iso' }, { un: 6.6, sw: 'vc' }, { un: 11, sw: 'iso' }, { un: 132, ohm: 100 }, { un: 0.4, ohm: 1 }]) assert.deepEqual([...new Set(loose(solid(mk(P))))], [], 'hangs in the air ' + JSON.stringify(P));
