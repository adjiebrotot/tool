/* The synchronous condenser: what each of its ratings and choices does to the plant, in figures, that its
   bus keeps its distance and that nothing of it hangs in the air. Run by parts.mjs. */
import { make, solid, box, near, loose, assert, classOf } from './lib.mjs';
import { syPlan, syMachine, syFly, syBus, syCoolers, syAmps, syRpm, syTx, ownTx, machineKv } from '../../builder/js/parts/synchronous-condenser.js';
import { oilClearance, clearanceN } from '../../builder/js/classes.js';

const sc = (P = {}) => { const m = make('syncon', { hv: 220, ...P }); return { ...m, s: solid(m), O: syPlan(m.P) }; };
const ok = assert.ok, eq = assert.equal, d = sc(), of = (m, mat, k) => m.s.filter(q => q.m === mat && (!k || q.k === k));

// mvar and the defaults that follow it
eq(sc({ hv: 33 }).P.mvar, 20); eq(sc({ hv: 132 }).P.mvar, 60); eq(d.P.mvar, 125); eq(sc({ hv: 400 }).P.mvar, 250);
eq(d.P.ug, 15); eq(d.P.tmva, 145); eq(d.P.mws, 750); eq(d.P.poles, '4'); eq(sc({ mvar: 400 }).P.poles, '2');
eq(d.P.start, 'sfc'); eq(sc({ mvar: 60 }).P.start, 'pony');
// ... ElectraNet's machines: 8 m long, over 5 m tall, over 170 t; SKM's 60 Mvar 111 t
{ const M = syMachine(d.P); near(M.L, 8, 0.01); ok(M.H >= 5); near(M.t, 170, 1); near(syMachine(sc({ mvar: 60 }).P).t, 111, 4); }
near(syAmps(d.P), 125e3 / Math.sqrt(3) / 15, 0.1);

// tr and hv: at up to 27 kV the machine may do without a transformer, over that it has its own
eq(sc({ hv: 22 }).P.tr, 'none');
{
  const own = sc({ hv: 22, tr: 'own' }), none = sc({ hv: 22 }), forced = sc({ tr: 'none' });
  ok(own.oil > 0 && own.bund && own.unit); ok(!none.oil && !none.bund && !none.unit); ok(ownTx(forced.P) && forced.oil > 0);
  eq(machineKv(none.P), 22); eq(machineKv(own.P), own.P.ug); ok(own.foot.x > none.foot.x + 4);
}
// ug: more current, thicker tubes further apart; tmva: a bigger transformer
ok(syBus(sc({ ug: 11 }).P).de > syBus(sc({ ug: 20 }).P).de);
ok(sc({ tmva: 300 }).oil > d.oil * 1.5); eq(syTx(d.P).lv, 15); eq(syTx(d.P).vector, 'YNd1');
// poles: the speed, and a long slim machine or a short wide one
eq(syRpm({ poles: '4' }), 1500); eq(syRpm({ poles: '4' }, 60), 1800); eq(syRpm({ poles: '2' }), 3000);
{ const two = sc({ poles: '2' }).O.M, eight = sc({ poles: '8' }).O.M; ok(two.L > d.O.M.L && d.O.M.L > eight.L && two.W < d.O.M.W && d.O.M.W < eight.W); }
// mws: E = m v2 / 4 of the disc, its rim within what the steel takes; 0 leaves it out
for (const [P, v] of [[{}, 260], [{ mws: 4000 }, 260], [{ poles: '2', mws: 2000 }, 300], [{ poles: '8' }, 260], [{ mvar: 20 }, 260]]) {
  const m = sc(P), F = syFly(m.P), om = 100 * Math.PI / (m.P.poles / 2);
  near(F.t * 1000 * (F.r * om) ** 2 / 4 / 1e6 / m.P.mws, 1, 0.03, JSON.stringify(P)); ok(F.r * om <= v + 1.5, 'rim ' + F.r * om);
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
  { cool: 'h2', house: 'open' }, { poles: '2' }, { poles: '8', mws: 2500 }, { start: 'pony', mws: 0 }, { fire: 'gap', house: 'open' }, { mws: 4000 }, { L: 10, W: 7, H: 5 }, { L: 70, W: 30, H: 20 }]) {
  const m = sc(P), b = box(m.s), at = JSON.stringify(P);
  assert.deepEqual(loose(m.s), [], at);
  for (const i of [0, 1]) { const f = [m.foot.x, m.foot.y][i]; ok(b.hi[i] <= f + 0.02 && b.lo[i] >= -f - 0.02, `${at}: past its ground, ${b.lo[i]} to ${b.hi[i]} of ${f}`); }
  ok(m.s.some(q => q.earthTail) && m.mb, at);
  ok(m.prims.every(q => JSON.stringify(q).indexOf('null') < 0), at + ': a figure that is no number');
}
