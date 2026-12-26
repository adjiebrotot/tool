/* The synchronous condenser: what each of its ratings and choices does to the plant, in figures, that its
   bus keeps its distance and that nothing of it hangs in the air. Run by parts.mjs. */
import { make, solid, box, near, loose, assert, classOf } from './lib.mjs';
import { syPlan, syMachine, syFly, syBus, syCoolers, syAmps, syRpm, syTx, ownTx, machineKv } from '../../builder/js/parts/synchronous-condenser.js';
import { oilClearance, clearanceN } from '../../builder/js/classes.js';

const sc = (P = {}) => { const m = make('syncon', { hv: 220, ...P }); return { ...m, s: solid(m), O: syPlan(m.P) }; };
const ok = assert.ok, eq = assert.equal, d = sc(), of = (m, mat, k) => m.s.filter(q => q.m === mat && (!k || q.k === k));

// mvar and the defaults that follow it
eq(sc({ hv: 33 }).P.mvar, 20); eq(sc({ hv: 132 }).P.mvar, 60); eq(d.P.mvar, 125); eq(sc({ hv: 400 }).P.mvar, 250);
eq(d.P.tmva, 145); eq(d.P.mws, 750);
// Machine voltage: GE's ERCOT talk (2013) 13.8 kV from +25 to +175 Mvar and 18 kV at +332; Andritz (2026) 15.0 kV
// at 210 MVA, 15.5 at 250 and 18.0 at 330; Siemens Energy (2023) up to 20 kV at +500
for (const [q, kv] of [[60, 13.8], [125, 13.8], [175, 13.8], [210, 15], [250, 15], [330, 18], [500, 20]]) eq(sc({ mvar: q }).P.ug, kv, q + ' Mvar');
// Poles: GE's 4 and 6 pole machines and ABB's 4 pole ones end at 100 Mvar, and two poles go on from there
eq(sc({ mvar: 100 }).P.poles, '4'); eq(d.P.poles, '2'); eq(sc({ mvar: 400 }).P.poles, '2');
eq(d.P.start, 'sfc'); eq(sc({ mvar: 60 }).P.start, 'pony');
// The machine beside those whose makers or owners give a size
{
  const M = (mvar, poles) => syMachine(sc({ mvar, poles, mws: 0 }).P), within = (v, lo, hi, m) => ok(v >= lo && v <= hi, `${m}: ${v}, not ${lo} to ${hi}`);
  // Two poles, about 300 Mvar: Hoheneck 13 x 4 x 4 m and 360 t, Oberottmarshausen (+300 Mvar) 13 x 4.6 x 5.69 m and 268 t (Amprion)
  const a = M(300, '2'); within(a.L, 12.5, 13.5, 'length'); within(a.W, 4, 4.6, 'width'); within(a.H, 4, 5.69, 'height'); within(a.t, 268, 360, 'mass');
  // Two poles, 125 Mvar: ElectraNet's four, about 170 t each (ABC News, 2021)
  within(M(125, '2').t, 153, 187, 'mass');
  // Four poles, 60 MVA: 245 000 lb (SKM, synchronous condenser machine data)
  within(M(60, '4').t, 105, 117, 'mass');
  // Eight poles, 120 MVA at 750 rev/min: the lower half 110 t and the rotor 85 t (Transgrid, Buronga); 250 MVA: each half 150 t (Ararat)
  const e = M(120, '8'); ok(e.t > 110 + 85 + 60 && e.t < 110 * 2 + 85 + 15, 'mass ' + e.t); ok(M(250, '8').t > 300 + 85);
  // A tall square housing, the shaft a third of the way up it (Andritz's drawing)
  ok(e.H > 1.3 * e.W && e.H > 1.8 * e.Lb && e.tall); near(e.hs / e.H, 0.33, 0.01);
}
near(syAmps(d.P), 125e3 / Math.sqrt(3) / 13.8, 0.1);

// tr and hv: at up to 27 kV the machine may do without a transformer, over that it has its own
eq(sc({ hv: 22 }).P.tr, 'none');
{
  const own = sc({ hv: 22, tr: 'own' }), none = sc({ hv: 22 }), forced = sc({ tr: 'none' });
  ok(own.oil > 0 && own.bund && own.unit); ok(!none.oil && !none.bund && !none.unit); ok(ownTx(forced.P) && forced.oil > 0);
  eq(machineKv(none.P), 22); eq(machineKv(own.P), own.P.ug); ok(own.foot.x > none.foot.x + 4);
}
// The isolated phase bus: AZZ Calvert's standard cross sections, amperes, enclosure and spacing in mm
for (const [A, de, S] of [[3500, 562, 838], [5000, 613, 914], [8000, 714, 1067], [10000, 765, 1143], [12000, 870, 1295], [15000, 997, 1499]]) {
  const B = syBus({ ...d.P, ug: 13.8, mvar: A * 13.8 * Math.sqrt(3) / 1000 });
  near(B.de, de / 1000, 0.04, A + ' A'); near(B.S, S / 1000, 0.07, A + ' A');
}
// ug: more current, thicker tubes further apart; tmva: a bigger transformer
ok(syBus(sc({ ug: 11 }).P).de > syBus(sc({ ug: 20 }).P).de);
ok(sc({ tmva: 300 }).oil > d.oil * 1.5); eq(syTx(d.P).lv, 13.8); eq(syTx(d.P).vector, 'YNd1');
// poles: the speed, and a long slim machine or a short wide one
eq(syRpm({ poles: '4' }), 1500); eq(syRpm({ poles: '4' }, 60), 1800); eq(syRpm({ poles: '2' }), 3000);
{ const [two, four, six, eight] = ['2', '4', '6', '8'].map(poles => sc({ poles }).O.M); ok(two.L > four.L && four.L > six.L && six.L > eight.L); for (const k of ['W', 'H', 't']) ok(four[k] < six[k] && six[k] < eight[k], k); ok(two.W < four.W); }
// mws: E = m v2 / 4 of the disc, its rim within what the steel takes; 0 leaves it out
for (const [P, v] of [[{}, 325], [{ mws: 4000 }, 325], [{ poles: '4', mws: 4000 }, 200], [{ poles: '8' }, 200], [{ mvar: 20 }, 200]]) {
  const m = sc(P), F = syFly(m.P), om = 100 * Math.PI / (m.P.poles / 2);
  near(F.t * 1000 * (F.r * om) ** 2 / 4 / 1e6 / m.P.mws, 1, 0.03, JSON.stringify(P)); ok(F.r * om <= v + 1.5, 'rim ' + F.r * om);
}
{
  const F = (poles, mws) => syFly(sc({ poles, mws }).P);
  // Moneypoint: over 130 t and about 3500 MWs of the 4000 at 3000 rev/min (Siemens Energy)
  const m = F('2', 3500); ok(m.t >= 125 && m.t <= 145, 'Moneypoint ' + m.t);
  // Robertstown's at 125 Mvar: just under 6 m long with its bearings (Siemens Energy)
  const r = F('2', 750); ok(r.L > 5 && r.L < 6, 'Robertstown ' + r.L);
  // Lister Drive: 40 t, two sets with over 900 MWs between them, about 350 each in the wheel, four poles (ABB)
  const l = F('4', 350); ok(l.t >= 34 && l.t <= 46, 'Lister Drive ' + l.t);
  // Andritz's wheel of three discs, drawn about 5 m across
  near(F('8', 2800).r, 2.5, 0.1);
}
eq(syFly(sc({ mws: 0 }).P), null); ok(sc({ mws: 0 }).foot.x < d.foot.x - 1 && sc({ mws: 4000 }).foot.x > d.foot.x + 1);
// cool: fans enough for the losses (70 kW each), filters and ducts in their place, a gas store for hydrogen
{
  const K = syCoolers(d.P, d.O.L), fans = m => m.s.filter(q => q.k === 'rotor' && q.a[2] === -1).length;      // (the transformer's blow sideways)
  ok(K.fans * 70 >= 13 * 125 && K.n <= 9); eq(fans(d), K.fans); eq(fans(sc({ cool: 'air' })), 4);
  ok(d.O.K.fans < sc({ mvar: 300 }).O.K.fans);
  const bottles = m => of(m, 'valve', 'rev').filter(q => q.prof.some(p => p[0] > 1.6)).length;
  eq(bottles(sc({ cool: 'h2' })), 24); eq(bottles(d), 0); ok(sc({ cool: 'h2' }).O.M.h2);
}
// The coolers' air: 1.5 m to the hall, 3 m between rows, 1.8 m from end to end (Evapco, bulletin 320-E, V configuration)
for (const P of [{}, { hv: 400 }, { mvar: 500 }, { mvar: 25, poles: '6' }, { mvar: 350, cool: 'h2' }]) {
  const m = sc(P), K = m.O.K, units = m.s.filter(q => q.k === 'ext' && q.m === 'paint' && q.holes && q.holes.length === 2 * K.n).map(q => q.p), ys = [...new Set(units.map(p => p[1]))].sort((a, b) => a - b), at = JSON.stringify(P);
  eq(units.length, K.units, at); eq(ys.length, K.rows, at);
  ok(ys[0] - 1.15 - m.O.yb >= 1.5 - 1e-6, at); for (let i = 1; i < ys.length; i++) ok(ys[i] - ys[i - 1] - 2.3 >= 3 - 1e-6, at);
  for (const y of ys) { const xs = units.filter(p => p[1] === y).map(p => p[0]).sort((a, b) => a - b); for (let i = 1; i < xs.length; i++) ok(xs[i] - xs[i - 1] - K.len >= 1.8 - 1e-6, at); }
}
/* noise: none unless asked for, and then a screen on the coolers' far side, 0.5 to 0.7 m over them and solid to the
   ground (Sweco's report on Cilfynydd), 2.5 m off for their air (Kaltra, Mistral-W, 2 x 8 and 2 x 9 fans), open at
   both ends, on the plant's own ground, clear of the lane, the gas store and the trench's way in */
eq(d.P.noise, 'none'); eq(d.O.screen, undefined); eq(d.noise, 0);
assert.deepEqual(sc({ noise: 'cool', cool: 'air' }).prims, sc({ cool: 'air' }).prims);
for (const P of [{}, { hv: 400 }, { mvar: 500 }, { mvar: 25, poles: '6' }, { mvar: 60, house: 'open' }, { cool: 'h2', mvar: 250 }, { hv: 22 }]) {
  const m = sc({ noise: 'cool', ...P }), was = sc(P), at = JSON.stringify(P), S = m.O.screen, wall = m.s.filter(q => q.m === 'perf'), W = box(wall), fans = m.s.filter(q => q.k === 'rotor' && q.a[2] === -1),
    far = Math.max(...fans.map(q => q.c[1])) - 0.56 + 1.15;
  ok(wall.length && !was.s.some(q => q.m === 'perf'), at);
  ok(S.H - 2.35 >= 0.5 && S.H - 2.35 <= 0.7 && W.hi[2] <= S.H && W.lo[2] < 0.25, `${at}: ${S.H} over 2.35`);
  ok(W.lo[1] - far >= 2.5 - 0.02, `${at}: ${W.lo[1] - far} m for the air`);
  ok(W.lo[0] >= m.O.x0 - 0.1 && W.hi[0] <= m.O.x1 + 0.1 && W.lo[0] <= Math.min(...fans.map(q => q.c[0])) - 0.5 && W.hi[0] >= Math.max(...fans.map(q => q.c[0])) + 0.5, at + ': its length');
  ok(m.foot.y > was.foot.y && m.foot.x === was.foot.x && m.foot.y <= was.foot.y + 2.21, at); near(m.noise, S.L * S.H, 1e-9);
  // Its two ends are open: nothing in the 2.5 m behind it, as far as the plant's ground goes to the door side and past the hall to the lane's
  const inWay = m.s.filter(q => { const b = box([q]); return b.lo[0] < Math.min(m.O.x1 + 1.5, m.foot.x) && b.lo[1] < S.y - 0.3 && b.hi[1] > S.y - 2.3 && b.hi[2] > 0.13 && b.lo[2] < 2; });
  assert.deepEqual(inWay.map(q => q.m), [], at + ': the way out');
  assert.deepEqual(m.entry.at, was.entry.at.map((v, i) => i % 2 ? v + m.O.yc - was.O.yc : v).map(v => +v), at); eq(m.entry.round[0][3], m.foot.y);
  assert.deepEqual(loose(m.s), [], at);
}
// start: the pony motor takes 2.3 m more of the shaft line
near(sc({ start: 'pony' }).O.xe - sc({ start: 'pony' }).O.xEnd - (d.O.xe - d.O.xEnd), 2.3, 0.01);
// house and the hall's sizes: never smaller than what stands in it
{
  const open = sc({ house: 'open' }), tight = sc({ L: 10, W: 7, H: 5 }), wide = sc({ L: 40, W: 20, H: 16 });
  ok(!open.s.some(q => q.lid) && d.s.some(q => q.lid)); ok(open.foot.x < d.foot.x);
  for (const m of [d, tight, wide]) {
    const { O } = m, M = O.M;
    ok(O.xEnd > O.x0 + 1 && O.ya + 2 < -M.W / 2 && O.yb - 2 > M.W / 2 && O.H > O.zi + O.B.de / 2 + 1.5);
  }
  near(wide.O.L, 40, 1e-9); near(wide.O.W, 20, 1e-9); near(wide.O.H, 16, 1e-9);
  // About as wide as Hurlie's (18.8 m, SSEN Transmission) and Moffat's (30 x 20 m, 13 m to the ridge) at 250 Mvar
  { const q = sc({ hv: 400 }).O; ok(q.W >= 16.5 && q.W <= 20 && q.L <= 34 && q.H + q.W / 2 * Math.tan(Math.PI / 30) <= 14.5, `${q.L} x ${q.W} x ${q.H}`); }
  // Room to draw the rotor out by default
  ok(d.O.xEnd - d.O.x0 > d.O.M.L * 0.65);
}
// fire: the wall stands higher than the conservator and as long as the bund; without it G is kept to the hall
for (const hv of [66, 220, 500]) {
  const w = sc({ hv }), n = sc({ hv, fire: 'gap' }), T = n.O.T;
  ok(w.O.wall > w.O.G.consTop + 0.25); eq(n.O.wall, 0);
  ok(n.O.xt - T.W / 2 - n.O.x1 >= oilClearance(T.oil).other - 0.7, `G at ${hv} kV`);
}

/* The bus: three earthed tubes, clear of the transformer's HV terminals, its conservator and the hall's crane;
   the HV terminals face +x on the bay's centre line, phase A at -y as the transformer's */
for (const hv of [33, 66, 132, 220, 275, 330, 400, 500]) for (const mvar of [20, 125, 500]) {
  const m = sc({ hv, mvar, tr: 'own' }), O = m.O, c = classOf(hv), r = O.B.de / 2, hx = O.xt - O.T.W / 2 + 0.45, N = clearanceN(c.Um, c.LI, c.SI), t = m.term.hv, at = `${hv} kV ${mvar} Mvar`;
  const gap = Math.min(...t.map(p => Math.hypot(p[0] - hx, Math.max(0, Math.abs(p[1]) - O.B.S), Math.max(0, p[2] - O.zi)))) - r;
  ok(gap >= N.pe / 1000 - 0.05, `${at}: ${gap} m from a terminal to a tube, N ${N.pe}`);
  ok(O.zi - r > O.G.consTop + 0.25, at); near(t[1][1], 0, 1e-6); near(t[0][1], -t[2][1], 1e-6); ok(t.every(p => p[0] > O.xt) && t[0][1] < 0, at);
  near(m.bund.at[0], O.xt, 1e-9);
}

// Nothing hangs in the air, and all of it stands on its own ground, whatever is chosen
for (const P of [{}, { hv: 22 }, { hv: 33, tr: 'own', mvar: 10 }, { hv: 22, house: 'open', mvar: 10 }, { hv: 500, mvar: 500 }, { hv: 400, mvar: 500, cool: 'h2' }, { cool: 'air' }, { cool: 'air', poles: '2', house: 'open' },
  { cool: 'h2', house: 'open' }, { poles: '2' }, { poles: '8', mws: 2500 }, { start: 'pony', mws: 0 }, { poles: '6', mvar: 25 }, { poles: '8', mvar: 60, house: 'open' }, { poles: '4' }, { poles: '4', mws: 4000 }, { poles: '6', cool: 'air' }, { poles: '8', cool: 'air', house: 'open' }, { poles: '8', cool: 'h2', mvar: 300 },
  { fire: 'gap', house: 'open' }, { mws: 4000 }, { L: 10, W: 7, H: 5 }, { L: 70, W: 30, H: 20 }]) {
  const m = sc(P), b = box(m.s), at = JSON.stringify(P);
  assert.deepEqual(loose(m.s), [], at);
  for (const i of [0, 1]) { const f = [m.foot.x, m.foot.y][i]; ok(b.hi[i] <= f + 0.02 && b.lo[i] >= -f - 0.02, `${at}: past its ground, ${b.lo[i]} to ${b.hi[i]} of ${f}`); }
  ok(m.s.some(q => q.earthTail) && m.mb, at);
  ok(m.prims.every(q => JSON.stringify(q).indexOf('null') < 0), at + ': a figure that is no number');
}
