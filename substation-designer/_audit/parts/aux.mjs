/* The auxiliary transformer: what each parameter does, in figures, and that it holds together. */
import { make, solid, box, near, assert, loose } from './lib.mjs';
import { auxDims, auxMass } from '../../builder/js/parts/small-tank.js';
import { bundWall } from '../../builder/js/parts/auxiliary-transformer.js';

const mk = (P = {}) => make('aux', P), of = (o, f) => solid(o).filter(f), full = P => mk(P).P;
const fins = o => of(o, q => q.k === 'ext' && q.m === 'rad' && q.pg.length > 20), noses = o => fins(o).reduce((a, q) => a + (q.pg.length - 4) / 9, 0);
const wheels = o => of(o, q => q.k === 'rev' && q.m === 'steelw' && Math.abs(q.a[1]) === 1 && q.prof.length === 12).length;
const cables = o => of(o, q => q.k === 'tube' && q.m === 'cable').length, glands = o => of(o, q => q.m === 'glass' && q.k === 'cyl' && q.r === 0.04).length;
const base = mk();

/* Against the makers' tables. Fuji, 33 kV sealed: 500 kVA 1650 x 1500 x 900 mm (its height is to the
   bushings), 1900 kg, 500 L; 1000 kVA 3350 kg, 750 L; 2500 kVA 6600 kg, 1750 L. Ellevio's limits for a
   24 kV unit: 1070 x 740 x 1200 mm to 200 kVA, 1800 x 1000 x 2000 mm and 3500 kg at 1000 kVA */
for (const [kva, kg, oil] of [[500, 1900, 500], [1000, 3350, 750], [2500, 6600, 1750]]) assert.deepEqual(auxMass(full({ kva })), { kg, oil });
near(auxMass(full({ kva: 1000, hv: 22 })).kg, 3200, 100, 'Fuji 22 kV'); near(auxMass(full({ kva: 1000, tank: 'cons' })).kg, 3500, 1, 'conservator');
{ const D = auxDims(full()); near(D.Lo, 1.5, 0.25); near(D.Wo, 0.9, 0.05); const E = auxDims(full({ kva: 200, hv: 24 })); assert.ok(E.Lo < 1.25 && E.Wo < 0.8 && E.Hc < 1.2); }

// kva: a larger tank with more and deeper fins, heavier, more LV cables; each fitting from its rating
{ const k = [50, 250, 500, 1000, 2500].map(kva => mk({ kva })), D = k.map(o => auxDims(o.P)), M = k.map(o => auxMass(o.P));
  for (let i = 1; i < k.length; i++) assert.ok(D[i].Lo > D[i - 1].Lo && D[i].Hc >= D[i - 1].Hc && D[i].fd > D[i - 1].fd && M[i].kg > M[i - 1].kg && M[i].oil > M[i - 1].oil && noses(k[i]) > noses(k[i - 1]) && cables(k[i]) >= cables(k[i - 1]));
  assert.deepEqual(k.map(wheels), [0, 0, 0, 4, 4], 'wheels from 1000 kVA'); assert.deepEqual(k.map(glands), [0, 1, 1, 1, 1], 'the relay from 250 kVA');
  assert.ok(M[4].oil > 2.3 * M[3].oil); }
assert.ok(noses(base) > 40 && noses(base) === Math.round(noses(base)));
// hv: a wider and deeper HV cable box; longer bushings further apart; a conservator over 36 kV
{ const a = mk({ hv: 11 }), b = mk({ hv: 66 }), w = o => o.term.hv[2][1] - o.term.hv[0][1]; assert.ok(w(base) > w(a) && w(b) > w(base));
  const A = mk({ hv: 11, hvTerm: 'bush' }), B = mk({ hvTerm: 'bush' }), len = o => Math.max(...of(o, q => q.k === 'ins').map(q => q.len)), gap = o => Math.hypot(...[0, 1].map(i => o.term.hv[1][i] - o.term.hv[0][i]));
  near(len(A), 0.13 + 11 * 0.0085, 1e-9); assert.ok(len(B) > len(A) && gap(B) > gap(A) && gap(B) >= 0.32 + 0.16); assert.equal(auxDims(b.P).sealed, false); }
// hvTerm: dead front with cables from its box, or three bushings on the cover
{ const b = mk({ hvTerm: 'bush' }), z = 0.3 + auxDims(b.P).Hc; assert.ok(base.term.hvCable && !b.term.hvCable); assert.ok(b.term.hv.every(t => t[2] > z + 0.3)); assert.ok(base.term.hv.every(t => t[2] < z)); assert.equal(of(b, q => q.k === 'ins').length, 3); assert.equal(of(base, q => q.k === 'ins').length, 0); }
// tank: fins sealed; radiators, conservator, Buchholz and breather with a conservator; neither when dry
{ const c = mk({ tank: 'cons' }), d = mk({ tank: 'dry' }), s = mk({ kva: 5000, tank: 'sealed' });
  assert.ok(fins(base).length && !fins(c).length && !fins(d).length && fins(s).length && !fins(mk({ kva: 5000 })).length);
  assert.ok(of(c, q => q.m === 'silica').length || of(c, q => q.m === 'glass').length > of(base, q => q.m === 'glass').length);
  assert.equal(auxMass(d.P).oil, 0); near(box(solid(d).filter(q => q.m === 'cab')).lo[2], 0.4, 1e-6, 'the enclosure stands on its base');
  // Its louvres droop outwards and stand on the face of the doors, low and high
  const L = of(d, q => q.k === 'ext' && q.m === 'paint'), B = box(of(d, q => q.k === 'box' && q.m === 'cab' && q.s[2] > 1.2 && q.s[1] > 0.5)); assert.ok(L.length >= 8);
  for (const q of L) { const b = box([q]), s = Math.sign(b.lo[1]); near(s > 0 ? b.lo[1] : -b.hi[1], B.hi[1] + (s > 0 ? 0.004 : 0.018), 1e-6); }
  for (const t of [...d.term.hv, ...d.term.lv]) assert.ok(t.every((v, i) => v > B.lo[i] && v < B.hi[i]), 'live parts are in the enclosure'); }
// lvTerm: a cabinet that stands on the plinth against the tank; the terminal is in it. A pole's at working height
{ const c = mk({ lvTerm: 'cab' }), cb = of(c, q => q.k === 'box' && q.m === 'cab' && q.s[2] > 0.8)[0], b = box([cb]); near(b.lo[2], 0.4, 1e-6); assert.ok(c.term.lv[0].every((v, i) => v > b.lo[i] && v < b.hi[i]));
  assert.ok(c.foot.x >= -b.lo[0] + 0.25, 'on the plinth'); const wide = kva => of(mk({ kva, lvTerm: 'cab' }), q => q.k === 'box' && q.m === 'cab' && q.s[2] > 0.7)[0].s; assert.ok(wide(2000)[0] > wide(500)[0] && wide(2000)[1] > wide(500)[1]);
  const p = box(of(mk({ mount: 'pole', lvTerm: 'cab' }), q => q.k === 'box' && q.m === 'cab' && q.s[2] > 0.8)); assert.ok(p.lo[2] > 1 && p.hi[2] < 2.5); }
// bund: its walls hold 110 % of the oil below their top, with the plinth's own volume taken out
for (const P of [{}, { kva: 2500 }, { kva: 5000, hv: 66 }, { kva: 50 }]) {
  const a = mk(P), b = mk({ ...P, bund: 'wall' }), w = bundWall(b.P, a.foot.x, a.foot.y), hold = 4 * (w.bx * w.by - a.foot.x * a.foot.y) * (w.h - 0.05) * 1000;
  assert.ok(hold >= 1.1 * auxMass(b.P).oil, hold + ' L'); assert.ok(w.h >= 0.15 && w.h < 0.9, 'a wall to step over ' + w.h); assert.deepEqual(b.term, a.term);
  near(box(of(b, q => q.k === 'box' && q.m === 'conc' && q.s[0] === 0.12)).hi[2], w.h + 0.02, 1e-9); }
assert.equal(mk({ bund: 'wall', mount: 'pole' }).prims.length, mk({ mount: 'pole' }).prims.length); assert.equal(mk({ bund: 'wall', tank: 'dry' }).foot.x, mk({ tank: 'dry' }).foot.x);
// mount: up a pole, its tank over 4 m, drop-outs and arresters; hung to 315 kVA, on a platform above
{ const p = mk({ mount: 'pole' }), h = mk({ mount: 'pole', kva: 200 }), tank = o => box(of(o, q => q.k === 'ext' && q.m === 'tank' && q.a[2] === 1 && q.len > 0.4)); assert.ok(tank(p).lo[2] >= 4.2 && tank(h).lo[2] >= 4.2);
  for (const o of [p, h]) { assert.equal(of(o, q => q.k === 'ins' && q.m === 'poly').length, 3); assert.equal(o.term.hv.length, 3); assert.equal(o.term.lv.length, 4); }
  const strut = o => of(o, q => q.k === 'cyl' && q.m === 'galv' && q.r === 0.03 && Math.abs(q.a[1]) < 1e-9 && q.a[2] > 0.1 && q.a[2] < 0.9).length; assert.equal(strut(p), 2); assert.equal(strut(h), 0); }
// shedPitch
{ const n = o => of(o, q => q.k === 'ins').reduce((a, q) => a + q.n, 0); assert.ok(n(mk({ hvTerm: 'bush', shedPitch: 40 })) > n(mk({ hvTerm: 'bush', shedPitch: 120 }))); }
// A design saved before the new choices opens as it was
{ const { lvTerm, bund, tank } = base.P; assert.deepEqual([lvTerm, bund, tank], ['box', 'none', 'auto']); }

// Nothing stands past the plinth on the ground, and nothing hangs in the air
const bad = [];
for (const kva of [10, 100, 500, 1000, 5000]) for (const P of [{}, { hvTerm: 'bush' }, { tank: 'cons' }, { hv: 66 }, { tank: 'dry' }, { lvTerm: 'cab', bund: 'wall' }, { hv: 66, hvTerm: 'bush' }, { hv: 1 }]) {
  const o = mk({ kva, ...P }), b = box(solid(o).filter(q => q.m !== 'conc' && q.m !== 'cable')), n = JSON.stringify({ kva, ...P });
  if (!(b.hi[0] <= o.foot.x && -b.lo[0] <= o.foot.x && b.hi[1] <= o.foot.y && -b.lo[1] <= o.foot.y)) bad.push('past the plinth ' + n);
  const l = [...new Set(loose(solid(o)))]; if (l.length) bad.push(n + l);
}
for (const P of [{ kva: 25, hv: 11 }, { kva: 160, hv: 20, lvTerm: 'cab' }, { kva: 315 }, {}, { kva: 630, lvTerm: 'cab' }, { kva: 10, hv: 1 }]) { const l = [...new Set(loose(solid(mk({ mount: 'pole', ...P }))))]; if (l.length) bad.push('pole ' + JSON.stringify(P) + l); }
assert.equal(bad.length, 0, bad.join(' | '));
