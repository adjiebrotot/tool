/* The shunt reactor: what each of its ratings and choices does to it, in figures, and that what hangs
   on the tank touches it. Run by parts.mjs. */
import { make, solid, box, points, near, assert } from './lib.mjs';
import { reTaps, boxOf, boxWall } from '../../builder/js/parts/shunt-reactor.js';
import { reDims, reGrow, reLean, reOil, reactorOil, massOf } from '../../builder/js/parts/power.js';
import { breathers } from '../../builder/js/parts/tank.js';
import { classOf } from './lib.mjs';
import { clearanceN } from '../../builder/js/classes.js';

const re = (P = {}) => { const m = make('reactor', P); return { ...m, s: solid(m), D: reDims(m.P) }; };
const ok = assert.ok, eq = assert.equal, zt = m => 0.6 + m.D.H, zc = m => zt(m) + 0.1;
const of = (m, mat, k) => m.s.filter(q => q.m === mat && (!k || q.k === k));
const breath = m => of(m, 'glass', 'cyl').filter(q => q.a[2] === 1 && q.r > 0.05 && q.p[1] > -m.D.L / 2 - 0.2 && q.p[1] < m.D.L / 2 + 0.2);
// The tap changer's heads and the wall's stiffeners, as the drawings show them
const heads = m => m.prims.filter(q => q.only2d && q.k === 'cyl' && q.len === 0.18 && Math.abs(q.p[2] - zc(m)) < 1e-6);
const ribs = (m, s) => m.prims.filter(q => q.only2d && q.k === 'box' && q.m === 'tank' && Math.abs(q.s[2] - (m.D.H - 0.4)) < 1e-6 && Math.abs(q.c[0] - s * (m.D.W / 2 + boxOf(m.D.H).dp / 2)) < 1e-6);
const lean = { mvar: 120, hv: 400, bush: 'lean' };

const d = re(), big = re({ mvar: 120, hv: 400 }), small = re({ mvar: 5, hv: 33 }), out = re(lean);

// mvar: a longer, wider, higher tank, more oil and more radiators, on both ends from 60 Mvar
ok(big.D.L > d.D.L && d.D.L > small.D.L && big.D.W > d.D.W && big.D.H > d.D.H && big.P.oil > d.P.oil);
near(big.P.oil, 59900, 100); near(re({ mvar: 125 }).mass.total, 200, 6);
ok(small.D.radOne && d.D.radOne && !big.D.radOne);
// hv: taller porcelain further apart, and more breathers in series
const reach = m => m.term.hv[1][2] - zc(m);
ok(reach(big) > 1.8 * reach(d) && reach(d) > 1.8 * reach(small));
ok(big.term.hv[2][1] > d.term.hv[2][1] && d.term.hv[2][1] > small.term.hv[2][1]);
for (const hv of [33, 132, 400]) eq(breath(re({ hv })).length, breathers(hv), `breathers at ${hv} kV`);

// The stiffeners: wide, about a metre apart, in from the ends, and none where something has to stand
for (const L of [2.5, 6, 12]) {
  const { ribs: r, bays } = boxWall(L, 0.45, 0.6, 0.6);
  ok(r.length >= 1 && bays.length >= 1 && Math.abs(r[0]) <= L / 2 - 0.6);
  for (const b of bays) ok(r.every(y => Math.abs(b - y) > 0.3), `${L} m: a fitting on a stiffener`);
  for (let i = 1; i < r.length; i++) ok(r[i] - r[i - 1] > 0.8 && r[i] - r[i - 1] < 1.7, `${L} m: ${r[i] - r[i - 1]}`);
}
ok(boxWall(8, 0.45, 0.6, 0.6, [[-1, -0.4]]).ribs.every(y => y + 0.225 < -0.999 || y - 0.225 > -0.401));
near(boxOf(big.D.H).dp, 0.2, 0.001); near(boxOf(4).w, 0.45, 0.001);
for (const s of [-1, 1]) ok(ribs(d, s).length >= 3 && ribs(big, s).length > ribs(d, s).length);

// bush: leaning out, the terminals stay as far apart on a shorter tank; upright below 110 kV, and
// nothing moves by default
eq(d.P.bush, 'up');
ok(out.D.L < big.D.L - 3); near(out.D.L, 2 + 1.05 * Math.pow(120, 0.34), 0.06);
near(out.term.hv[2][1], big.term.hv[2][1], 0.005); near(out.term.hv[2][1], -out.term.hv[0][1], 1e-9);
{ const a = reLean(out.P).a * 180 / Math.PI; ok(a > 12 && a < 31); eq(reLean({ ...small.P, bush: 'lean' }), null); }
ok(out.term.hv[2][2] < out.term.hv[1][2] && out.term.hv[2][2] > out.term.hv[1][2] - 0.6);
{
  // The leaning porcelain points at its terminal, and its turret comes up through the cover
  const p = out.s.find(q => q.k === 'ins' && q.m === 'porc' && q.a[1] > 0.1 && q.len > 2), t = out.term.hv[2];
  const u = (t[1] - p.p[1]) * p.a[1] + (t[2] - p.p[2]) * p.a[2];
  near(p.p[1] + p.a[1] * u, t[1], 0.02); near(p.p[2] + p.a[2] * u, t[2], 0.02);
  const T = out.s.filter(q => q.k === 'cyl' && q.a[1] > 0.1 && q.m === 'tank');
  ok(T.length && Math.min(...T.map(q => q.p[2])) < zc(out));
}
// ... its neutral stands between the middle phase and an outer one, clear of both
{ const l = reLean(out.P), n = Math.abs(out.term.n[1]); near(n, l.y / 2, 1e-6); }
// ... and a fire wall at the end keeps the terminal's phase to earth clearance
for (const hv of [220, 400, 500]) {
  const m = re({ ...lean, hv, fw: 'both' }), c = classOf(hv), pe = clearanceN(c.Um, c.LI, c.SI).pe / 1000;
  ok(m.bund.by + 0.4 - m.term.hv[2][1] >= pe, `${hv} kV: the wall`);
}

// neut: solid, a copper bar down the tank to the grid; else a second reactor in its own bund past the
// end, its neutral arrester, and no bar
const ngr = re({ neut: 'ngr' }), bar = m => m.s.filter(q => q.k === 'tube' && q.m === 'cu' && q.r === 0.02).length;
eq(bar(d), 1); eq(bar(ngr), 0);
ok(box(ngr.s).lo[1] < box(d.s).lo[1] - 2);
const arrester = m => of(m, 'poly', 'ins').filter(q => q.r === 0.085).length;
eq(arrester(d), 0); eq(arrester(ngr), 1);
ok(ngr.term.n[2] > d.term.n[2]);
ok(d.s.some(q => q.earthTail && q.pts.some(p => Math.abs(p[1] - d.term.n[1]) < 1e-6)));
// ... by cable, with a sealing end, where a wall or a leaning bushing is in the way
const cab = m => m.s.filter(q => q.m === 'cable' && q.r === 0.03).length;
eq(cab(ngr), 0); ok(cab(re({ neut: 'ngr', fw: 'both' })) >= 1); eq(cab(re({ neut: 'ngr', fw: 'l' })), 0); ok(cab(re({ ...lean, neut: 'ngr' })) >= 1);
{ const m = re({ ...lean, neut: 'ngr' }); eq(arrester(m), 1); ok(of(m, 'poly', 'ins').some(q => q.r === 0.1 && q.len >= classOf(132).ins - 0.01)); }
// ... at the end without a wall
ok(re({ neut: 'ngr', fw: 'l' }).term.n[1] > 0 && ngr.term.n[1] < 0);

// reg: variable brings a tap changer: a head on the cover, a drive on the wall, its own oil and breather
const vsr = re({ reg: 'vsr' });
eq(heads(d).length, 0); eq(heads(vsr).length, 1); eq(breath(vsr).length, breath(d).length + 1);
near(vsr.D.L, d.D.L, 1e-9); near(vsr.D.W, d.D.W, 1e-9); eq(vsr.P.oil, d.P.oil);

// vmin: at its default the tank is the fixed one's. The turns go with 1 / sqrt(r), so a wider range is a
// wider, longer, heavier tank and a bigger tap changer, a narrower one the reverse. A fixed one has none
eq(reGrow(vsr.P), 0); eq(reGrow({ ...d.P, vmin: 20 }), 0); eq(re({ vmin: 20 }).D.L, d.D.L);
near(reGrow({ reg: 'vsr', vmin: 20 }), 0.05 * (1.23607 / 0.414214 - 1), 1e-4);
const wide = re({ reg: 'vsr', vmin: 20 }), slim = re({ reg: 'vsr', vmin: 90 });
ok(wide.D.W > vsr.D.W + 0.15 && wide.D.L > vsr.D.L + 0.5 && wide.P.oil > vsr.P.oil + 5000);
ok(slim.D.W < vsr.D.W && slim.D.L < vsr.D.L && slim.P.oil < vsr.P.oil);
{ const h = m => box(heads(m)).size[0]; ok(h(wide) > h(vsr) && h(vsr) > h(slim)); }
{ // Siemens for Amprion: 50 to 250 Mvar at 400 kV, 33 tappings, 367 t
  const P = { mvar: 250, hv: 400, reg: 'vsr', vmin: 20 }, t = reTaps(P); eq(t.n, 33); ok(t.step < 4500); near(t.step, 3990, 15);
  near(massOf(reactorOil(250) + reOil(P), true).total, 367, 6); }
eq(reTaps({ mvar: 50, hv: 132, vmin: 50 }).n, 17); eq(reTaps({ mvar: 200, hv: 33, vmin: 50 }).heads, 3);

// sound: panels between the stiffeners on both long walls and the free end, none by default, and the
// tank and what hangs on it where they were
const quiet = re({ sound: 'panels' }), pan = m => m.s.filter(q => q.k === 'box' && q.m === 'tank' && Math.min(q.s[0], q.s[1]) === 0.064);
eq(pan(d).length, 0); ok(pan(quiet).length >= 12);
for (const side of [q => q.c[0] > d.D.W / 2, q => q.c[0] < -d.D.W / 2, q => q.c[1] > d.D.L / 2]) ok(pan(quiet).some(side));
eq(quiet.s.length > d.s.length, true); assert.deepEqual(quiet.term, d.term);

// oil: bigger conservator; the masses go with it
{ const m = re({ oil: 60000 }), r = q => Math.max(...of(q, 'tank', 'cyl').filter(c => c.a[1]).map(c => c.r)); ok(r(m) > r(d) && m.mass.total > d.mass.total); }

// Holds together, over ratings, voltages and choices: every fitting between the ground and the tops of
// the bushings, no figure missing, what hangs on the walls within reach of them
for (const [mvar, hv] of [[1, 11], [5, 33], [20, 66], [50, 132], [80, 400], [250, 400], [200, 500], [300, 765]]) for (const P of [{}, { bush: 'lean' }, { reg: 'vsr', vmin: 20, bush: 'lean', neut: 'ngr', sound: 'panels' }, { reg: 'vsr', neut: 'ngr', fw: 'both' }]) {
  const m = re({ mvar, hv, ...P }), top = Math.max(...m.term.hv.map(t => t[2]));
  for (const q of m.prims) for (const p of points(q)) ok(p.every(Number.isFinite), `${mvar} Mvar ${hv} kV ${JSON.stringify(P)}: ${q.k} ${q.m}`);
  const b = box(m.s.filter(q => q.m !== 'conc')); ok(b.hi[2] <= Math.max(top, m.consTop + 0.3) + 0.6);
  for (const s of [-1, 1]) for (const q of ribs(m, s)) ok(Math.abs(q.c[1]) + q.s[1] / 2 <= m.D.L / 2, 'a stiffener past the end');
  // Turrets on the cover, and the tap changer's head clear of them
  for (const h of heads(m)) ok(Math.abs(h.p[1]) + h.r < m.D.L / 2 && Math.abs(h.p[0]) + h.r < m.D.W / 2, `${mvar} ${hv}: the head on the cover`);
}

/* A variable reactor saved before version 3 with its lowest rating set by hand keeps the tank it was
   drawn with, and the rating; one saved since is sized by it, and so is an old one given vwind */
{
  const { normalise } = await import('../../builder/js/model.js'), { DEFS, resolveParams } = await import('../../builder/js/library.js');
  const load = (v, P) => normalise({ v, items: [{ id: 'i1', type: 'reactor', x: 0, y: 0, P }] }).items[0].P;
  const full = P => { const p = resolveParams(DEFS.reactor, P, {}), o = DEFS.reactor.build(p, { c: {} }); return { oil: p.oil, foot: o.foot, term: o.term }; };
  const usual = full({ reg: 'vsr' }), old = load(2, { reg: 'vsr', vmin: 20 });
  assert.deepEqual(full(old), usual); eq(old.vmin, 20);
  assert.notDeepEqual(full(load(3, { reg: 'vsr', vmin: 20 })), usual);
  assert.deepEqual(full({ ...old, vwind: 20 }), full(load(3, { reg: 'vsr', vmin: 20 })));
  assert.deepEqual(load(2, { reg: 'vsr' }), { reg: 'vsr' }); assert.deepEqual(load(2, { vmin: 30 }), { vmin: 30 });
}
