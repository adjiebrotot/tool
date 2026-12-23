/* The marshalling kiosk: what each parameter does, in figures, and that it holds together. */
import { make, solid, points, box, near, assert } from './lib.mjs';
import { kioskFit, kioskMass, KSHEET } from '../../builder/js/parts/marshalling-kiosk.js';

const mk = (P = {}) => make('kiosk', P), of = (o, f) => solid(o).filter(f), fit = P => kioskFit(mk(P).P), open = P => mk({ ...P, open: 'yes' });
const TB = q => q.k === 'ext' && Math.abs(q.len - 0.072) < 1e-9, strips = P => of(open(P), TB), flat = o => o.prims.filter(q => !q.only3d);
const leaves = P => mk(P).prims.filter(q => q.m === 'door' && q.only2d && Math.abs(q.s[1] - 0.02) < 1e-9);
const hinges = o => of(o, q => q.k === 'ext' && q.pg.length === 12 && q.a[2] === 1 && q.m === 'galv');

/* The outline drawing TSGENCO approved: 850 x 600 x 1500 mm with its 75 mm channel, doors front and
   rear, 3 mm painted steel, 160 kg; four rows of terminals to the rear; four hinges a door */
{ const P = { L: 0.85, W: 0.6, H: 1.425, access: 'both', sheet: 'ps' }, f = fit(P); assert.equal(f.rows, 4); assert.equal(f.nl, 1); near(f.mass, 160, 10, 'mass'); assert.equal(hinges(mk(P)).length, 8);
  near(f.zg - (0.6 - 0.1), 0.15, 1e-9, 'gland plate over the foot of the frame'); near(f.zb - f.zg, 0.25, 1e-9, 'room under the terminals'); }

// L: more rows, more leaves, more sections; no leaf of a pair over 0.8 m, none on its own over 0.9 m
{ assert.deepEqual([0.4, 0.85, 1.2].map(L => fit({ L }).rows), [1, 4, 6]); assert.deepEqual([0.8, 1.2, 1.7, 3, 6].map(L => leaves({ L }).length), [1, 2, 2, 4, 8]);
  for (let L = 0.4; L <= 6; L += 0.05) { const w = leaves({ L }).map(q => q.s[0]), f = fit({ L }); assert.ok(Math.max(...w) <= (f.nl === 2 ? 0.8 : 0.9), 'a leaf of ' + Math.max(...w)); } }
// H: more ways in a row, more hinges, nothing to work above reach; W: the swing frame from 0.8 m
{ const n = [0.5, 1, 1.5, 1.8].map(H => fit({ H }).face(0, -1).n); n.slice(1).forEach((v, i) => assert.ok(v > n[i])); assert.ok(hinges(mk({ H: 2 })).length > hinges(mk({ H: 1 })).length);
  for (const H of [1.5, 2.5, 3.5]) assert.ok(fit({ H }).top <= 2.15 + 1e-9); const lcd = P => of(open(P), q => q.m === 'glass').length; assert.equal(lcd({}), 0); assert.equal(lcd({ W: 0.8 }), 1); assert.equal(lcd({ W: 0.8, L: 3 }), 1, 'one a kiosk'); assert.equal(lcd({ W: 0.8, L: 0.6 }), 0, 'no room for 19 inches'); }
// base: lifts the gland plate and all above it
near(fit({ base: 1 }).zg - fit({}).zg, 0.4, 1e-9);
// access: a second row of doors, twice the rows, a ridge in the middle instead of a fall to the rear
{ const roof = P => of(mk(P), q => q.k === 'ext' && q.a[0] === 1 && q.len > 1.2)[0], z = (q, y) => Math.max(...q.pg.filter(p => Math.abs(p[0] - y) < 0.02).map(p => p[1])), a = roof({}), b = roof({ access: 'both' });
  assert.equal(leaves({ access: 'both' }).length, 2 * leaves({}).length); assert.equal(strips({ access: 'both' }).length, 12); assert.ok(z(a, -0.36) > z(a, 0.33) + 0.03); assert.ok(z(b, 0) > z(b, -0.36) + 0.03); }
// sheet: its finish, thickness and mass; aluminium the lightest, 3 mm steel twice the stainless
{ const m = k => kioskMass(mk({ sheet: k }).P), body = k => of(mk({ sheet: k }), q => q.k === 'ext' && q.a[2] === 1 && Math.abs(q.len - 1.5) < 1e-9)[0].m; assert.ok(m('al') < m('ss') && m('ss') < m('gs')); assert.equal(m('gs'), m('ps')); for (const k of Object.keys(KSHEET)) assert.equal(body(k), KSHEET[k].m); }
/* open: the drawings do not change; the terminals drawn are the ways counted, 25 mm clear of the
   ducts beside them and each row at least 150 mm from the next */
for (const P of [{}, { access: 'both' }, { L: 3, H: 2 }, { L: 0.4, W: 0.3, H: 0.5 }]) {
  assert.deepEqual(flat(open(P)), flat(mk(P))); const s = strips(P), f = fit(P); assert.equal(s.length, f.rows * f.nS * f.faces.length);
  assert.equal(s.reduce((a, q) => a + Math.round((Math.max(...q.pg.map(p => p[1])) - Math.min(...q.pg.map(p => p[1]))) / 0.0082), 0), f.ways);
  const c = box([s[0]]), duct = of(open(P), q => q.k === 'box' && q.m === 'paint' && Math.abs(q.s[0] - 0.04) < 1e-9 && Math.sign(q.c[1] + 1e-9) === Math.sign((c.lo[1] + c.hi[1]) / 2)).map(q => box([q]));
  assert.ok(duct.every(b => b.lo[0] > c.hi[0] + 0.025 - 1e-6 || b.hi[0] < c.lo[0] - 0.025 + 1e-6), 'clear of the ducts'); }

// An open leaf hangs on the hinges it had, and is inside nothing: clear of the cabinet, of the next leaf and of the canopy
for (const P of [{}, { access: 'both' }, { L: 3, access: 'both' }, { L: 1.7 }, { L: 0.4, W: 0.3, H: 0.5 }]) {
  const a = hinges(mk(P)), b = hinges(open(P)), seal = q => q.k === 'ext' && q.m === 'rubber' && q.len === 0.005 && q.holes, l = of(open(P), seal).map(points), { W, H, base } = mk(P).P;
  a.forEach((q, i) => near(Math.hypot(...q.p.map((v, k) => v - b[i].p[k])), 0, 1e-6, 'hinge'));
  assert.equal(l.length, leaves(P).length); for (const p of l) assert.ok(p.every(v => Math.abs(v[1]) > W / 2 - 0.012 && v[2] < base + H)); }
// Shut, nothing inside is drawn, and all stands clear of the padlock and the canopy's edge
assert.equal(of(mk(), TB).length, 0);
for (const P of [{}, { H: 3.5 }, { W: 3 }, { access: 'both', W: 3 }]) { const o = mk(P), c = of(o, q => q.k === 'ext' && q.a[0] === 1 && q.len > 1.2)[0]; assert.ok(Math.min(...c.pg.filter(p => p[0] < -o.P.W / 2 - 0.03).map(p => p[1])) > o.P.base + o.P.H - 0.05, 'the door passes under the drip edge'); assert.ok(box([c]).lo[1] <= -o.P.W / 2 - 0.06); }
// Its name can be read from the ground, however tall it is
for (const H of [1.5, 3.5]) { const q = mk({ H }).prims.find(q => q.pic === 'kiosk'); assert.ok(q.c[2] > 1.4 && q.c[2] < 2.8, 'name at ' + q.c[2]); }
// Two earth pads, one at each end, two bolts each
{ const e = of(mk(), q => q.earthTail); assert.equal(e.length, 2); assert.ok(e[0].c[0] * e[1].c[0] < 0); }

// Nothing hangs in the air: every piece reaches the ground through pieces that touch (their bounds, to 5 mm)
function loose(all) {
  const it = all.flatMap(q => (q.k === 'tube' ? q.pts.slice(1).map((p, i) => ({ ...q, pts: [q.pts[i], p] })) : [q]).map(s => ({ q, b: box([s]) }))), on = it.map(A => A.b.lo[2] <= 0.05), e = 0.005;
  for (let more = true; more;) { more = false; it.forEach((A, i) => { if (!on[i] && it.some((B, j) => on[j] && [0, 1, 2].every(c => A.b.lo[c] <= B.b.hi[c] + e && B.b.lo[c] <= A.b.hi[c] + e))) on[i] = more = true; }); }
  return it.filter((A, i) => !on[i]).map(A => A.q.k + ' ' + A.q.m + ' ' + box([A.q]).lo.map(v => v.toFixed(2)));
}
for (const P of [{}, { L: 0.4, W: 0.3, H: 0.5, base: 0.1 }, { L: 3, W: 3, H: 3.5, access: 'both' }, { L: 0.8, W: 0.8, H: 1.8 }, { L: 0.85, access: 'both' }, { W: 3 }]) for (const o of [mk(P), open(P)]) assert.deepEqual([...new Set(loose(solid(o)))], [], 'hangs in the air ' + JSON.stringify(P));
// Every size builds with sound figures
for (const L of [0.4, 0.75, 1.6, 6]) for (const W of [0.3, 0.8, 3]) for (const H of [0.5, 0.8, 1.2, 3.5]) for (const base of [0.1, 1.2]) for (const access of ['front', 'both']) for (const q of solid(open({ L, W, H, base, access }))) { assert.ok(points(q).every(p => p.every(Number.isFinite)), q.k); if (q.k === 'box') assert.ok(q.s.every(v => v > 0), 'box ' + q.m + ' ' + q.s + ' ' + JSON.stringify({ L, W, H, base })); }
