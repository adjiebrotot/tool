/* Circuit breaker (dead tank): what each parameter does, in figures, and that the tanks, the drive
   and the frame hold together (parts.mjs runs it). */
import { assert, make, solid, box, near, CLASSES } from './lib.mjs';
import { breaks, tankR, cabH, studR } from '../../builder/js/parts/breaker-dead-tank.js';

const E = (v, m) => assert.ok(v, m), T = 'cbdt';
const tanks = p => solid(p).filter(q => q.k === 'rev' && q.m === 'tank' && Math.abs(q.a[0]) > 0.99 && box([q]).size[0] > 1.5);
const shell = q => { const e = Math.max(...q.prof.map(v => v[0])); return Math.min(...q.prof.filter(v => Math.abs(v[0]) < e - 0.085).map(v => v[1])); };
const cabs = p => solid(p).filter(q => q.k === 'box' && q.m === 'cab' && q.s[2] > 0.3);
const ins = p => solid(p).filter(q => q.k === 'ins');
const housings = p => solid(p).filter(q => q.k === 'rev' && q.m === 'alu' && Math.max(...q.prof.map(v => v[1])) > 0.25 && q.prof[q.prof.length - 1][0] > 0.3);
const pads = p => solid(p).filter(q => q.k === 'ext' && q.m === 'alu' && Math.abs(q.a[2]) > 0.99 && q.holes && q.holes.length >= 4);
const n = (P, f, kv = 132) => solid(make(T, P, kv)).filter(f).length;
const dial = q => q.k === 'cyl' && q.m === 'sign' && q.r > 0.04, plinth = q => q.m === 'conc';

// frame and pp: one frame of four legs, one mechanism and one density monitor, or one of each a pole
{
  for (const [frame, k] of [['common', 1], ['pole', 3]]) for (const kv of [33, 132, 220]) {
    assert.equal(n({ frame }, plinth, kv), 4 * k, 'plinths'); assert.equal(cabs(make(T, { frame }, kv)).length, k, 'cabinets'); assert.equal(n({ frame }, dial, kv), k, 'density monitors');
  }
  assert.equal(make(T, {}, 220).P.frame, 'common'); assert.equal(make(T, {}, 275).P.frame, 'pole');
  const y = pp => Math.max(...tanks(make(T, { pp }, 132)).map(q => q.p[1]));
  near(y(0.85), 0.85); near(y(2), 2);
}
// tankZ: lifts the tanks, the terminals and the frame, and never the cabinet's handles out of reach
{
  const a = make(T, {}, 132), b = make(T, { tankZ: a.P.tankZ + 1 }, 132);
  near(b.term[1].a[2] - a.term[1].a[2], 1, 1e-9); near(tanks(b)[0].p[2] - tanks(a)[0].p[2], 1, 1e-9);
  for (const { kv } of CLASSES) for (const tankZ of [1, 1.5, 2, 3, 6]) for (const frame of ['common', 'pole']) for (const Isc of [1, 40, 125]) {
    const p = make(T, { tankZ, frame, Isc }, kv), c = box([cabs(p)[0]]), h = `${kv} kV ${frame} ${tankZ} m ${Isc} kA`;
    E(c.lo[2] > 0.25 && c.lo[2] <= 1.36 + 1e-9, h + ': cabinet floor at ' + c.lo[2]);
    E(box(solid(p).filter(q => q.m !== 'conc' && q.m !== 'cu' && !(q.k === 'cyl' && q.m === 'galv'))).lo[2] > -0.01, h + ': under the ground');
  }
}
// At its own height the cabinet hangs from the frame, and stands on legs only under low tanks
{
  const own = (P, kv) => n(P, q => q.k === 'box' && q.m === 'galv' && q.s[0] === 0.07 && q.s[1] === 0.07, kv);
  for (const { kv } of CLASSES) for (const Isc of [25, 40, 63]) assert.equal(own({ Isc }, kv), 0, `${kv} kV ${Isc} kA`);
  assert.equal(own({ tankZ: 1 }, 132), 4);
}
// bushL, tilt, lean: the terminals move as the bushing's axis does
{
  const L = p => ins(p)[0].len, a = make(T, {}, 132), rad = v => v * Math.PI / 180;
  near(L(make(T, { bushL: 2 }, 132)), 2, 1e-9);
  const x = P => make(T, { lean: 0, ...P }, 132).term[1].b[0], z = P => make(T, { lean: 0, ...P }, 132).term[1].b[2];
  near(x({ bushL: 2.4 }) - x({ bushL: 1.4 }), Math.sin(rad(22)), 1e-9); near(z({ bushL: 2.4, tilt: 0 }) - z({ bushL: 1.4, tilt: 0 }), 1, 1e-9);
  E(x({ tilt: 30 }) > x({ tilt: 14 }));
  near(make(T, { lean: 0 }, 132).term[2].a[1], a.P.pp, 1e-9); E(make(T, { lean: 30 }, 132).term[2].a[1] > a.P.pp + 1); near(make(T, { lean: 30 }, 132).term[1].a[1], 0, 1e-9);
  // The three terminals of a side are level: the middle pole's bushings are shorter by the lean's cosine
  const p = make(T, { lean: 30 }, 132), l = ins(p).map(q => q.len).sort((a, b) => a - b);
  near(p.term[1].a[2], p.term[2].a[2], 1e-9); near(l[5], p.P.bushL, 1e-9); near(l[0], p.P.bushL * Math.cos(rad(30)), 1e-9);
}
// mat: porcelain tapers, silicone is straight
{
  const t = mat => ins(make(T, { mat }, 132))[0];
  E(t('porc').tp[0] > t('porc').tp[1] * 1.15); assert.equal(t('poly').tp[0], t('poly').tp[1]);
}
// Ir: the stud, the pad's width and thickness, and eight holes on the largest; the pad's middle is the terminal
{
  const t = Ir => pads(make(T, { Ir }, 132))[0], w = Ir => box([t(Ir)]).size[1];
  assert.deepEqual([1250, 3150, 4000].map(I => t(I).holes.length), [4, 4, 8]);
  E(w(1250) < w(2000) && w(2000) < w(3150), 'width'); near(t(2000).len, 0.02, 1e-9); near(t(4000).len, 0.028, 1e-9);
  near(studR(2000), 0.0255, 1e-9); E(studR(4000) > 1.4 * studR(2000) && studR(12000) < 0.08, 'stud');
  for (const kv of [33, 132, 400]) for (const Ir of [50, 2000, 12000]) {
    const p = make(T, { Ir }, kv);
    for (const e of [p.term[2].a, p.term[2].b]) E(pads(p).map(q => box([q])).some(b => [0, 1].every(i => e[i] > b.lo[i] && e[i] < b.hi[i]) && e[2] >= b.lo[2] - 0.03 && e[2] <= b.hi[2] + 0.03), kv + ' kV: no pad at the terminal ' + e);
  }
}
// Isc: the tank, the cabinet and the number of breaks, and never the terminals
{
  const c = kv => make(T, {}, kv).c, r = (Isc, kv = 132) => tankR({ Isc }, c(kv));
  near(r(40), 0.257, 0.001); near(r(63), 0.285, 0.001, 'SPS2-145'); near(r(63, 330), 0.415, 0.02, 'SPS2-362'); near(r(63, 500), 0.53, 0.02, 'SPS2-550');
  for (const Isc of [25, 40, 63]) near(shell(tanks(make(T, { Isc }, 132))[0]), r(Isc), 0.007, 'drawn');
  near(cabH({ Isc: 40 }), 1, 1e-9); near(cabH({ Isc: 63 }), 1.19, 0.05, 'SPS2-145'); near(cabH({ Isc: 90 }), 1.25, 0.03, 'SPS2-245');
  near(cabs(make(T, { Isc: 63 }, 132))[0].s[2], cabH({ Isc: 63 }), 0.06, 'cabinet');
  assert.deepEqual([[132, 80], [330, 63], [330, 80], [400, 40], [500, 63]].map(([kv, Isc]) => breaks({ Isc }, c(kv))), [1, 1, 2, 2, 2]);
  for (const { kv } of CLASSES) assert.deepEqual(make(T, { Isc: 125 }, kv).term, make(T, { Isc: 12.5 }, kv).term);
  E(box([tanks(make(T, { Isc: 80 }, 330))[0]]).size[0] > box([tanks(make(T, { Isc: 63 }, 330))[0]]).size[0] + 0.4, 'two breaks lie in a longer tank');
}
// state and heat
{
  const flag = m => q => q.k === 'box' && q.m === m;
  assert.equal(n({}, flag('indC')), 1); assert.equal(n({}, flag('indO')), 0); assert.equal(n({ state: 'open' }, flag('indO'), 400), 3);
  const mats = (P, kv) => n(P, q => q.k === 'ext' && q.m === 'rubber' && q.len > 0.5, kv);
  assert.equal(mats({}, 132), 0); assert.equal(mats({ heat: 'yes' }, 132), 3); assert.equal(mats({ heat: 'yes' }, 400), 6);
}
// It holds together: necks rise from inside their tanks, housings clear their tanks, tanks clear each other,
// the feet stand on the beams, and the shaft goes into the cabinet
for (const { kv } of CLASSES) for (const P of [{}, { Isc: 63 }, { frame: 'pole' }, { tilt: 0 }, { tilt: 40 }, { lean: 30 }]) {
  const p = make(T, P, kv), h = kv + ' kV ' + JSON.stringify(P), r = tankR(p.P, p.c), z = p.P.tankZ;
  assert.equal(tanks(p).length, 3, h); assert.equal(ins(p).length, 6, h); assert.equal(housings(p).length, 6, h);
  const necks = solid(p).filter(q => q.k === 'rev' && q.m === 'tank' && q.a[2] > 0.5 && Math.abs(q.a[0]) + Math.abs(q.a[1]) + (P.tilt === 0 ? 1 : 0) > 0.05 && q.p[2] > z);
  for (const q of necks) { const f = q.p.map((v, i) => v + q.a[i] * q.prof[0][0]), y = tanks(p).map(t => t.p[1]).sort((a, b) => Math.abs(a - q.p[1]) - Math.abs(b - q.p[1]))[0]; if (q.prof[0][1] > 0.1 && Math.abs(q.p[0]) > 0.2) E(Math.hypot(f[1] - y, f[2] - z) + q.prof[0][1] * 0.2 < r, h + ': a neck starts outside its tank'); }
  const F = Math.max(...tanks(p)[0].prof.map(v => v[1])), ys = tanks(p).map(t => t.p[1]).sort((a, b) => a - b);
  E(ys[1] - ys[0] > 2 * F, h + ': the tanks touch');
  const feet = solid(p).filter(q => q.k === 'ext' && q.m === 'tank' && Math.abs(q.a[0]) > 0.99 && Math.abs(q.len - 0.1) < 1e-9 && q.p[2] < z - r);
  const beams = solid(p).filter(q => q.k === 'ext' && q.m === 'galv' && Math.abs(q.a[1]) > 0.99 && q.len > 0.7).map(q => box([q]));
  assert.equal(feet.length, 6, h + ': feet');
  for (const q of feet) { const b = box([q]); E(beams.some(e => Math.abs(e.hi[2] - b.lo[2]) < 0.002 && e.lo[1] < b.lo[1] && e.hi[1] > b.hi[1] && Math.abs((e.lo[0] + e.hi[0]) / 2 - (b.lo[0] + b.hi[0]) / 2) < 0.01), h + ': a foot off its beam'); }
  const shafts = solid(p).filter(q => q.k === 'rev' && q.m === 'tank' && Math.abs(q.a[1]) > 0.99).map(q => box([q]));
  for (const q of cabs(p)) { const b = box([q]); E(shafts.some(s => Math.abs(s.hi[1] - b.lo[1]) < 0.05 && s.lo[0] >= b.lo[0] - 0.01 && s.hi[0] <= b.hi[0] && s.lo[2] > b.lo[2]), h + ': the shaft misses the cabinet'); }
}
// At its defaults the terminals and the clearances are the yard's own, whatever the ratings
{
  const p = make(T, {}, 132);
  near(p.term[1].b[0], 1.776, 0.01); near(p.term[1].b[2], 4.26, 0.01); assert.equal(p.live.length, 3);
}
