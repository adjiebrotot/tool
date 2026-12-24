/* The duct crossing: what each parameter does, in figures, and that its open pits hold together. */
import { assert, make, near, box, solid } from './lib.mjs';
import { ductWall, ductUse } from '../../builder/js/parts/duct-crossing.js';
import { blankDesign } from '../../builder/js/model.js';
import { layout } from '../../builder/js/layout.js';
import { project } from '../../builder/js/project.js';

const mk = (P = {}, ctx) => make('duct', P, 132, ctx), mats = (o, m) => o.prims.filter(q => q.m === m);
const flat = o => o.prims.filter(q => !q.only3d), base = mk();
const bankOf = o => o.prims.find(q => q.k === 'box' && q.bores), ducts = o => o.prims.filter(q => q.k === 'cyl' && q.len > 0.5 && ['duct', 'hdpe', 'galv'].includes(q.m) && !q.only2d);

/* Walls against the makers' tables, outside over inside (mm) */
for (const [od, id] of [[88.9, 82], [110, 102], [125, 117], [160, 150], [180, 169], [200, 188], [225, 213], [250, 237]]) near(ductWall(od / 1000, 'conc'), (od - id) / 2000, 0.0005, 'uPVC ' + od);
for (const [od, id] of [[63, 50], [110, 94], [118, 100], [145, 125], [160, 137], [178, 150], [268, 225]]) near(ductWall(od / 1000, 'sand'), (od - id) / 2000, 0.0019, 'twin wall ' + od);
for (const [od, w] of [[60.3, 4.5], [88.9, 4.85], [114.3, 5.4], [165.1, 5.4]]) near(ductWall(od / 1000, 'steel'), w / 1000, 1e-9, 'steel ' + od);

// L: the bank and its ducts, end to end
for (const L of [1, 8, 60]) { const o = mk({ L }); near(bankOf(o).s[0], L); ducts(o).forEach(q => near(q.len, L)); near(o.foot.x, L / 2); }
// n: two rows from four up, a wider bank; the concrete has a hole for each
{ const w = n => bankOf(mk({ n })).s; near(w(3)[2], 0.3); near(w(4)[2], 0.51); assert.ok(w(24)[1] > w(6)[1]); for (const n of [1, 3, 7, 24]) assert.equal(bankOf(mk({ n })).bores.length, n); }
// d and gap: the pitch, and 75 mm of concrete outside the outer ducts
for (const P of [{}, { d: 0.3, gap: 0.03 }, { d: 0.05, gap: 0.3 }]) {
  const o = mk(P), y = [...new Set(ducts(o).map(q => +q.p[1].toFixed(6)))], b = bankOf(o); near(Math.abs(y[1] - y[0]), o.P.d + o.P.gap, 1e-5);
  near(b.s[1] / 2 - Math.max(...y) - o.P.d / 2, 0.075, 1e-5); ducts(o).forEach(q => near(q.r - q.bore, ductWall(o.P.d, 'conc')));
}
// c: cover to the top of the upper ducts; bars under 0.75 m of it, steel plates at 0.45 m and less
{ const bars = o => mats(o, 'steel').length, plates = o => o.prims.filter(q => q.m === 'galv' && q.k === 'box' && Math.abs(q.s[2] - 0.006) < 1e-9).length;
  for (const c of [0.3, 0.75, 2]) near(Math.max(...ducts(mk({ c })).map(q => q.p[2] + q.r)), -c);
  assert.deepEqual([0.9, 0.75, 0.7, 0.45].map(c => [bars(mk({ c })), plates(mk({ c }))]), [[0, 0], [0, 0], [4, 0], [4, 1]]); assert.ok(bars(mk({ c: 0.6, n: 24 })) > 8);
  assert.equal(bars(mk({ c: 0.6, bed: 'sand' })), 0);
  // The tape stays below a road's 0.45 m of layers, 0.1 to 0.3 m over the bank, where there is room
  const tape = o => o.prims.find(q => q.m === 'warn' && q.s && q.s[2] === 0.001).c[2];
  for (const c of [0.75, 1, 2]) { const o = mk({ c }), t = tape(o), top = bankOf(o).c[2] + bankOf(o).s[2] / 2; assert.ok(t < -0.45 && t - top > 0.1 && t - top < 0.3011, c + ' ' + t); } }
// bed: the same outline whatever it is made of; tiles over sand
{ const o = ['conc', 'steel', 'sand'].map(bed => mk({ bed })); assert.deepEqual(o.map(q => ducts(q)[0].m), ['duct', 'galv', 'hdpe']); o.forEach(q => assert.deepEqual(q.foot, base.foot));
  assert.equal(bankOf(o[2]).m, 'sand'); assert.ok(o[2].prims.some(q => q.m === 'warn' && q.s[2] === 0.012) && !base.prims.some(q => q.m === 'warn' && q.s[2] === 0.012)); }

/* The cables: never over two fifths of the bore (one cable alone, 53%), a spare from two ducts up */
for (const d of [0.05, 0.08, 0.11, 0.16, 0.3]) for (const n of [1, 2, 4, 9, 24]) {
  const bore = d / 2 - ductWall(d, 'conc'), U = ductUse(n, d, bore); assert.equal(U.length, n); assert.ok(n < 2 || U.at(-1) === null); assert.ok(U[0]);
  for (const u of U) if (u) { assert.ok(u.at.length * u.r ** 2 <= (u.at.length > 1 ? 0.4 : 0.53) * bore ** 2 + 1e-12); assert.ok(u.b < bore); for (const [a, b] of u.at) assert.ok(Math.hypot(a, b) + u.r <= u.b + 1e-9);
    u.at.forEach(([a, b], i) => u.at.slice(i + 1).forEach(([x, y]) => assert.ok(Math.hypot(a - x, b - y) >= 2 * u.r - 1e-9, 'cables side by side'))); }
}

// ends: posts and pits, and nothing else on the drawings
{ const post = mk({ ends: 'post' }), open = mk({ ends: 'open' });
  assert.equal(mats(post, 'sign').length, 4); assert.equal(post.out, undefined); assert.deepEqual(open.open, [true, true]); assert.equal(base.open, undefined);
  const view = o => JSON.stringify(project(flat(o).filter(q => q.m !== 'warn' || q.k !== 'box' || q.s[2] < 0.02), { mode: 'elev', o: [0, 0], h: [0, -1], dmin: -99, dmax: 99 }));
  assert.equal(view(open), view(base)); assert.equal(view(post), view(base)); }
for (const P of [{}, { n: 1, d: 0.05, c: 0.3 }, { n: 24, d: 0.3, gap: 0.03, c: 2, L: 20 }, { bed: 'sand', n: 7 }, { L: 2 }]) {
  const o = mk({ ...P, ends: 'open' }), b = box(solid(o)), L = o.P.L, dig = o.prims.filter(q => q.dig); near(b.lo[0], -L / 2, 1e-6); near(b.hi[0], L / 2, 1e-6);   // a pit never leaves the crossing's length
  assert.equal(dig.length, 2); assert.ok(dig.every(q => q.only2d && q.only3d));
  const bells = o.prims.filter(q => q.k === 'rev'), U = ductUse(o.P.n, o.P.d, o.P.d / 2 - ductWall(o.P.d, o.P.bed)), cab = mats(o, 'cable'), end = ducts(o)[0];
  assert.equal(bells.length, 2 * o.P.n); assert.equal(cab.length, 2 * U.reduce((s, u) => s + (u ? u.at.length : 0), 0));
  bells.forEach((q, i) => { const c = ducts(o)[i % o.P.n]; near(q.p[1], c.p[1]); near(q.p[2], c.p[2]); assert.ok(q.prof[0][1] < (o.P.d + o.P.gap) / 2); near(q.prof.at(-1)[1], c.bore); });   // each on its duct, clear of the next
  assert.ok(Math.abs(bells.at(-1).p[0]) > Math.abs(end.p[0]) && Math.abs(bells.at(-1).p[0]) - 0.064 < Math.abs(end.p[0]) + 0.04);
  // Each cable starts inside its duct, clears the floor and leaves through the far wall no steeper than 15 diameters lets it
  for (const q of cab) { const p0 = q.pts[0], p1 = q.pts.at(-1), floor = b.lo[2]; assert.ok(Math.min(p0[2], p1[2]) - q.r > floor && p1[2] >= p0[2]); assert.ok(ducts(o).some(c => Math.hypot(p0[1] - c.p[1], p0[2] - c.p[2]) + q.r <= c.bore + 1e-6)); near(Math.abs(p1[0]), L / 2 - 0.08, 1e-6);
    const big = Math.max(...cab.map(c => 2 * c.r)), run = Math.abs(p1[0] - p0[0]); assert.ok(p1[2] - p0[2] <= run * run / (60 * big)); }
}
// Step irons only in a pit deeper than 1.2 m
{ const irons = c => mk({ ends: 'open', c }).prims.filter(q => q.k === 'tube' && q.m === 'galv').length; assert.equal(irons(0.5), 0); assert.ok(irons(2) > irons(0.8) && irons(0.8) > 0); }

/* On a site: an end under the road gets no pit, one beside it keeps clear of the kerb, and the site's
   own lid stays on the plan only */
{ const site = (L, x) => { const d = blankDesign(); d.items.push({ id: 'r', type: 'road', x: 0, y: 0, rot: 90, P: { L: 30, W: 5 } }, { id: 'q', type: 'duct', x, y: 0, rot: 0, P: { L, ends: 'open' } }); return layout(d); };
  const A = site(8, 0), O = A.items.q.out, lids = S => S.site.pits.filter(p => p[2] === 'draw').length;
  assert.deepEqual(O.open, [true, true]); assert.equal(lids(A), 2);
  for (const q of O.prims.filter(p => p.dig)) assert.ok(Math.min(...q.pg.map(p => Math.abs(p[0]))) > 2.5 + 0.15 + 0.05, 'clear of the kerb');
  const B = site(8, 3); assert.deepEqual(B.items.q.out.open, [false, true]); assert.equal(lids(B), 1);
  assert.equal(site(4, 0).items.q.out.open, undefined); }
