import { hand, M, E, S0, C, layout, B } from './hand.mjs';
const P = await import(B + 'perimeter.js'), N = await import(B + 'net.js');
const h = hand('Twinstead 400/132 kV grid supply point'), { d } = h;
const X0 = 34, Y0 = 10, at = (x, y) => [Math.round((x + X0) * 100) / 100, Math.round((y + Y0) * 100) / 100];
h.did('Land and fence', () => { const back = P.holdPerimeter(d), s = d.site; s.W = 265; s.D = 72; s.land = [[-34, -10], [231, -10], [231, 62], [-34, 62]].map(p => at(...p));
  s.fenceLine = [[0, 0], [138.6, 0.5], [146.7, 4.5], [224.7, 4.9], [224.7, 51.4], [174.6, 51.4], [174.6, 41.3], [146.9, 41.2], [137.4, 37], [0, 36.5]].map(p => at(...p)); back(d); }, true, false);
for (const i of d.items.filter(i => i.type === 'fence')) h.el(i.id, { fill: 'pal', H: 2.4 });
for (const [a, b] of [[[73.9, 0.2], [73.9, 36.7]], [[147.1, 4.6], [147.1, 41.1]]]) h.did('Fence between the compounds', () => { for (const id of N.addRoute(d, 'fence', at(...a), at(...b))) Object.assign(h.f(id).item.P, { fill: 'pal', H: 2.4 }); }, false, false);
// 400 kV: no busbar, everything on its own ground
const y4 = h.did('New switchyard, 400 kV', () => E.addYard(d, 400, at(20, 45))), v4 = d.yards.find(v => v.id === y4);
h.did('Delete its busbar', () => E.removeAny(d, v4.buses[0].id), false, false); h.did('Own arrangement', () => E.setScheme(d, v4, 'own'), false, false); h.set('Figures', () => { v4.fig = { p: 4.9, W: 19 }; v4.LI = 1300; v4.SI = 950; v4.dsType = 'cb'; v4.name = '400 kV compounds'; });
const group = (name, Y, deg, y, eq, p) => { const [[t0, x0, o0 = {}], ...rest] = eq; const id = h.did(name + ': ' + t0, () => S0.addFree(d, Y, t0, at(x0, y), { deg, P: o0.P }), false, false), g = h.f(id).bay, yd = h.f(id).yard; const out = { [t0]: id };
  if (o0.rot) h.f(id).el.rot = 180; g.name = name; if (p) g.p = p;
  for (const [t, x, o = {}] of rest) { const e = h.did(name + ': ' + t, () => S0.joinFree(d, g, yd, t, { x: Math.round((x - x0) * 100) / 100, rot: o.rot, P: o.P }), false, false); if (o.dy) h.f(e).el.dy = o.dy; out[o.k || t] = e; } out.g = g; return out; };
const A = group('SGT1, 400 kV side', y4, 0, 22, [['cse', 14.3, { rot: 180 }], ['sa', 18], ['es', 22], ['cvt', 26.5], ['ds', 33, { P: { variant: 'db' } }], ['ct', 39.5], ['cb', 44.5], ['sa', 52, { k: 'sa2' }]], 4.9);
const G2 = group('SGT2, 400 kV side', y4, 0, 24.7, [['sa', 169], ['cb', 176.4], ['ct', 183], ['ds', 190, { P: { variant: 'db' } }]], 5);
const L = h.did('Line entry gantry, turned to the tower', () => S0.addFree(d, y4, 'gantry', at(206.8, 15.9), { deg: -61, P: { beamZ: 12.25, stub: 25 } }), false, false), Lg = h.f(L).bay; Lg.p = 4.87; Lg.W = 18.4; Lg.name = 'Line entry';
const Les = h.did('Line earth switch', () => S0.joinFree(d, Lg, v4, 'es', { x: -3.8 }), false, false), Lcv = h.did('Line CVT', () => S0.joinFree(d, Lg, v4, 'cvt', { x: 3.6 }), false, false);
// transformers
const tx = (n, x, y, o) => { const id = h.did(n, () => E.addItem(d, 'tx', ...at(x, y), { noCheck: true }), false, false); Object.assign(h.f(id).item, { x: at(x, y)[0], y: at(x, y)[1], desig: n, yard: y4 }); h.el(id, Object.assign({ mva: 240, hv: 400, lv: 132, W: 4.2, L: 9.6, H: 4.4, hvS: 4.1, lvS: 2.75, lvTerm: 'bush', bundM: 2 }, o.P), { rot: o.rot }); return id; };
const T1 = tx('SGT1', 59.8, 21.9, { rot: 180, P: { coolAt: 'r', coolGap: 1, radN: 3 } }), T2 = tx('SGT2', 161.3, 25.9, { rot: 0, P: { coolAt: 'l', coolGap: 1, radN: 3 } });
// 132 kV: one busbar between the two transformers, a disconnector in the middle of it
const y1 = h.did('New switchyard, 132 kV', () => E.addYard(d, 132, at(96.2, 22.1))), v1 = d.yards.find(v => v.id === y1);
h.set('Figures', () => { v1.fig = { p: 2.55, W: 9.4, bp: 3, busZ: 7.6 }; v1.busType = 'tubular'; v1.dsType = 'db'; v1.name = '132 kV compound'; });
const c1 = h.did('Cable bay 1', () => E.addBay(d, y1, 'cable', { side: 1, name: 'UKPN cable 1' })), c2 = h.did('Cable bay 2', () => E.addBay(d, y1, 'cable', { side: 1, name: 'UKPN cable 2' }));
const sc = h.did('Bus section', () => E.addBay(d, y1, 'coupler', { insert: 1 }), false, false);
h.did('Only a disconnector in it', () => { const b = h.f(sc).bay; b.W = 4; const [q1, , q2] = b.eq.slice().sort((p, q) => p.x - q.x); E.removeAny(d, b.eq.find(e => /^cb/.test(e.type)).id); E.removeAny(d, q2.id); q1.x = 2; }, false, false);
for (const [id, W, dy] of [[c1, 9.4, 0], [c2, 17, -2.2]]) h.did('Its posts and sealing ends', () => { const b = h.f(id).bay; b.W = W; const cs = b.eq.find(e => e.type === 'cse'); b.eq = [{ type: 'pi', id: M.nextId(d, 'e'), x: 5.1, desig: 'P1', P: {}, bus: b.eq.find(e => e.bus).bus }, cs]; cs.x = 9; if (dy) for (const e of b.eq) e.dy = dy; }, false, false);
// the two incomers stand in line at the busbar's ends
const inc = (n, end, T, xs) => { const id = h.did(n, () => E.addBay(d, y1, 'tx', { end, name: n, feeds: { item: T, w: 'lv' } }), false, false); if (!id) { h.miss('no', n); return; } h.did(n + ': its equipment', () => { const b = h.f(id).bay, q = b.eq.find(e => e.bus); q.x = xs[0]; b.eq = [q]; for (const [t, x, dy, des] of xs.slice(1)) b.eq.push(Object.assign({ type: t, id: M.nextId(d, 'e'), x, desig: des, P: {} }, dy ? { dy } : {})); }, false, false); return id; };
const bl = () => layout(d).yards.find(v => v.id === y1).buses.map(b => [b.id, b.u0, b.u1]);
const i1 = inc('SGT1 incomer', -1, T1, [2.2, ['ct', 8.8, 0, 'T1'], ['pi', 12.7, 0, 'P1'], ['ct', 19.7, 0, 'T2'], ['es', 25.2, 0, 'Q8'], ['sa', 28.1, 0, 'F1']]);
const u1 = Math.max(...bl().map(b => b[2])) + 96.2;
const k = x => Math.round((x - u1) * 100) / 100;
const i2 = inc('SGT2 incomer', 1, T2, [k(127.1), ['ct', k(133.6), 0, 'T1'], ['pi', k(137.6), 0, 'P1'], ['ct', k(144.6), 0, 'T2'], ['es', k(150), 4, 'Q8'], ['sa', k(152.8), 4, 'F1']]);
// conductors run by hand
const wire = (n, o1, t1, o2, t2) => h.did(n, () => { const Q = C.points(layout(d)), f = (o, t) => Q.find(p => p.o === o && p.t === t), a = f(o1, t1), z = f(o2, t2); if (!a || !z) { h.miss('no point', n, Q.filter(p => p.o === o1 || p.o === o2).map(p => p.o + p.t).join(' ')); return; } C.addWire(d, a, z); }, false, false);
wire('SGT1 HV', A.sa2, 't', T1, 'hv'); wire('SGT2 HV', T2, 'hv', G2.sa, 't'); wire('Line to SGT2', G2.ds, 'b', Les, 't');
// buildings, generator, roads, gates, trench
const bld = (n, x, y, L, W, H) => h.did(n, () => { const id = E.addItem(d, 'bld', ...at(x, y), { noCheck: true }); Object.assign(h.f(id).item, { x: at(x, y)[0], y: at(x, y)[1], P: { L, W, H, label: n } }); }, false, false);
bld('Control building', 210.2, 44.4, 23.5, 10, 4); bld('UKPN building', 119.9, 9.5, 10, 12, 4);
h.did('Diesel generator', () => { const id = E.addItem(d, 'dg', ...at(192, 48.2), { noCheck: true }); if (id) Object.assign(h.f(id).item, { x: at(192, 48.2)[0], y: at(192, 48.2)[1] }); }, false, false);
const road = (pts, W) => { for (let i = 0; i < pts.length - 1; i++) h.did('Road', () => { for (const id of N.addRoute(d, 'road', at(...pts[i]), at(...pts[i + 1]))) Object.assign(h.f(id).item.P, { W, kerb: 'none', cl: 'off', tag: 'off' }); }, false, false); };
road([[-31, 39.4], [132, 39.4], [146, 44.5], [172, 44.5]], 4.1); road([[51, 39.4], [51, 30]], 4); road([[112.7, 39.4], [112.7, 3.5]], 4); road([[151.3, 44.5], [151.3, 33]], 4);
const G = d.items.filter(i => i.type === 'gate'); if (G[1]) h.did('Delete the wicket gate', () => E.removeAny(d, G[1].id), false, false);
h.did('Gates', () => { P.putGate(d, P.gateTo(d, G[0].id, at(51, 36.6))); G[0].P = Object.assign({}, G[0].P, { W: 5, fill: 'pal' }); for (const [x, y] of [[112.7, 36.9], [151.3, 41.2]]) { const id = E.addItem(d, 'gate', ...at(x, y)); h.f(id).item.P = { kind: 'swing2', W: 5, fill: 'pal', H: 2.4 }; P.putGate(d, P.gateTo(d, id, at(x, y))); } }, false, false);
h.did('Cable trench', () => { N.addRoute(d, 'trench', at(20.2, 2.2), at(138, 2.2)); for (const x of [20.2, 38.2, 47.6, 76.5, 85.7, 95.3, 107]) N.addRoute(d, 'trench', at(x, 2.2), at(x, 13)); }, false, false);
export default h;
