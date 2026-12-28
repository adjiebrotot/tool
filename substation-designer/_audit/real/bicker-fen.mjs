import { hand, M, E, S0, C, B } from './hand.mjs';
const P = await import(B + 'perimeter.js'), N = await import(B + 'net.js');
const h = hand('Bicker Fen 400 kV'), { d } = h;
// frame: the aerial turned 44 degrees, metres (bk.png: x = px/6, y = (900-py)/6)
const PX = (px, py) => [px / 6, (900 - py) / 6];
const X = 23; // site x = frame x + 23
h.did('Land and fence', () => { const back = P.holdPerimeter(d), s = d.site; s.W = 374; s.D = 160; s.land = [[-23, 0], [318, 0], [351, 42], [351, 160], [-23, 160]].map(p => [p[0] + X, p[1]]); s.fenceLine = [[-17.5, 10.9], [312.7, 12], [343, 52], [343, 150.3], [-17.5, 150.3]].map(p => [p[0] + X, p[1]]); back(d); }, true, false);
for (const i of d.items.filter(i => i.type === 'fence')) h.el(i.id, { fill: 'pal', H: 2.4 });
const y = h.did('New switchyard, 400 kV', () => E.addYard(d, 400, [24.05 + X, 97.5])), yd = () => d.yards.find(v => v.id === y);
h.set('Yard figures', () => { const v = yd(); v.dsType = 'pg'; v.busType = 'tubular'; v.fig = { p: 5, W: 19.3, bp: 5, busZ: 12.225 }; v.LI = 1300; v.SI = 950; });
h.did('Second busbar', () => E.addBus(d, y)); h.did('Double busbar', () => E.setScheme(d, yd(), 'dbb'));
h.set('Busbars 22.5 m apart', () => { yd().buses[1].s = -22.5; });
const bay = (kind, n, col, side) => h.did(n, () => E.addBay(d, y, kind, { col, side, name: n }), true, false);
// from the south end, the columns one after another: back = south-east side
bay('cable', 'Cable 1', 0, -1); bay('tx', 'SGT1', 1, 1); bay('line', 'Line 1', 2, -1); bay('line', 'Line 2', 3, 1); bay('cable', 'Bus coupler 1, to busbar 1', 4, -1);
bay('line', 'Line 3', 5, -1); bay('line', 'Line 4', 6, 1); bay('tx', 'SGT2', 7, -1); bay('cable', 'Cable 2', 8, 1); bay('cable', 'Cable 3', 9, -1); bay('cable', 'Bus coupler 2, to busbar 1', 10, -1);
bay('cable', 'Bus coupler 2, to busbar 2', 11, -1); bay('cable', 'Bus coupler 1, to busbar 2', 12, -1); h.did('it to column 6', () => { const b = yd().bays.find(v => v.name === 'Bus coupler 1, to busbar 2'); E.removeAny(d, b.id); E.addBay(d, y, 'cable', { insert: 5, side: -1, name: 'Bus coupler 1, to busbar 2' }); }, true, false);
for (const i of [0, 1]) h.did('Bus section in busbar ' + (i + 1), () => E.addBay(d, y, 'coupler', { insert: 6, cut: E.busRows(yd())[i].id }), false, false);
// where the bays stand: a bay's own width puts its centre line where the aerial has it
const later = [], V = yd(), by = n => V.bays.find(b => b.name === n);
h.set('Bay widths', () => { for (const [n, W] of [['Cable 1', 19.3], ['SGT1', 19.3], ['Line 1', 19.3], ['Line 2', 19.3], ['Bus coupler 1, to busbar 1', 19.6], ['Bus coupler 1, to busbar 2', 21.4], ['Line 3', 19.3], ['Line 4', 19.3], ['SGT2', 20], ['Cable 2', 29.4], ['Cable 3', 38.6], ['Bus coupler 2, to busbar 1', 11.5], ['Bus coupler 2, to busbar 2', 27]]) by(n).W = W; for (const b of V.bays) if (b.inline) b.W = 29; });
h.set('Busbars 22.5 m apart', () => { for (const u of V.buses) if (Math.abs(u.s) > 1) u.s = -22.5; });
h.set('Origin', () => { V.x = 24.5 + X; V.y = 91.2; });
// each bay's equipment at the drawing's spacing, from the busbar nearest its end
const step = { cb: 15.2, ct: 20.4, ds: 26.9, cvt: 33.4, sa: 37.9, cse: 41.9 };
for (const b of V.bays) if (!b.inline && !/coupler/.test(b.name)) h.did(b.name + ': equipment to the drawing', () => {
  const off = b.side > 0 ? 0 : 22.5;
  for (const e of b.eq) { if (e.bus) { e.x = V.buses.find(u => u.id === e.bus).s * b.side; continue; } if (step[e.type] != null) e.x = Math.round((off + step[e.type]) * 100) / 100; }
  b.eq = b.eq.filter(e => e.type !== 'gantry' && e.type !== 'lt');
  const c1 = { type: 'ct', id: M.nextId(d, 'e'), x: off + 10, desig: 'T2', P: {} }; b.eq.push(c1);
  if (b.kind === 'line' || b.kind === 'cable') { if (!b.eq.some(e => e.type === 'cvt')) b.eq.push({ type: 'cvt', id: M.nextId(d, 'e'), x: off + 33.4, desig: 'T5', P: {} }); }
  if (b.kind === 'tx') { const sa = b.eq.find(e => e.type === 'sa'); sa.x = off + 29; }
  b.eq.sort((p, q) => p.x - q.x);
}, false, false);
for (const b of V.bays) for (const e of b.eq) if (e.type === 'ds' && e.desig === 'Q9') h.el(e.id, { variant: 'db' });
// the bus couplers: looped out in front of the busbars, the breaker standing across the bays
for (const n of ['Bus coupler 1', 'Bus coupler 2']) {
  const w = [[n + ', to busbar 1', 0], [n + ', to busbar 2', -22.5]].filter(([m]) => by(m)), ends = [];
  for (const [m, s0] of w) h.did(m + ': one pantograph and a post', () => { const b = by(m), D = b.eq.filter(e => e.bus), keep = D.find(e => Math.abs(V.buses.find(u => u.id === e.bus).s - s0) < 1); keep.x = V.buses.find(u => u.id === keep.bus).s * b.side; b.eq = [keep, { type: 'pi', id: M.nextId(d, 'e'), x: 22.5 + 11, desig: 'P1', P: {} }]; ends.push(b.eq[1].id); }, false, false);
  if (w.length < 2) continue;
  h.did('Its phases the other way round', () => { by(n + ', to busbar 2').flip = true; }, false, false);
  const g = h.did(n + ': breaker on its own', () => S0.addFree(d, y, 'cb', [(n === 'Bus coupler 1' ? 121.75 : 313.7) + X, n === 'Bus coupler 1' ? 49 : 50], { deg: 0 }), false, false), G = h.f(g).bay;
  h.did('its current transformers', () => { S0.joinFree(d, G, V, 'ct', { x: 5.2 }); S0.joinFree(d, G, V, 'ct', { x: -5.2 }); S0.placeFree(d, G.id, [(n === 'Bus coupler 1' ? 121.75 : 313.7) + X, n === 'Bus coupler 1' ? 49 : 50], 0); }, false, false);
  const cts = G.eq.filter(e => e.type === 'ct').sort((a, b) => a.x - b.x);
  later.push(() => { const S = layout(d), Q = points(S), at = (o, t) => Q.find(p => p.o === o && p.t === t); for (const [e, c, t] of [[ends[0], cts[0].id, 'a'], [ends[1], cts[1].id, 'b']]) { const a = at(e, 't'), z = at(c, t); if (a && z) addWire(d, a, z); else h.miss('no point', e, c); } });
}
// transformers
const T = n => by(n).feeds.item;
h.el(T('SGT1'), { mva: 240, hv: 400, lv: 132, coolAt: 'l', coolGap: 0.8, radN: 2, L: 9.5, W: 4 }, { x: 52.5 + X, y: 131 }); h.el(T('SGT2'), { mva: 240, hv: 400, lv: 132, coolAt: 'r', coolGap: 0.8, radN: 2, L: 9.5, W: 4 }, { x: 218.5 + X, y: 29.5 });
// line gantries, each turned towards its tower
const { points, addWire } = await import(B + 'conductors.js'); const { layout } = await import(B + 'layout.js');
for (const [n, x, yy, deg] of [['Line 1', 75.8, 32, -52], ['Line 2', 95.8, 131, 51], ['Line 3', 177.5, 34, -125], ['Line 4', 198.3, 130, 123]]) {
  const g = h.did('Gantry for ' + n + ', on its own and turned', () => S0.addFree(d, y, 'gantry', [x + X, yy], { deg }), false, false);
  h.el(g, { beamZ: 15, stub: 20 }); const b = h.f(g).bay; b.p = 6.5; b.W = 21;
  h.did('Conductors to it', () => { const S = layout(d), P2 = points(S), sa = by(n).eq.find(e => e.type === 'sa'), a = P2.find(p => p.o === sa.id && p.t === 't'), z = P2.find(p => p.o === g && p.t === 't'); if (!a || !z) { h.miss('no point', n, !!a, !!z); return; } addWire(d, a, z); }, false, false);
}
for (const f of later) h.did('Coupler conductors', f, false, false);
// (the section breakers stand 6 m apart along the busbars)
h.did('Section in busbar 1', () => { for (const e of V.bays.find(b => b.inline).eq) e.x -= e.type === 'ds' ? 0 : 6; }, false, false);
// buildings read off the aerial
const bld = (n, x, yy, L, W, rot = 90) => h.did(n, () => { const id = E.addItem(d, 'bld', x + X, yy, { rot, noCheck: true }); Object.assign(h.f(id).item, { x: x + X, y: yy, P: { L, W, H: 3.2, label: n, rooms: 'off' } }); }, false, false);
[[32, 108, 11.5, 6.5], [64.8, 103, 8.5, 4.6], [80.8, 103, 8.5, 4.6], [142, 110, 8.5, 4.6], [183, 103, 8.5, 4.6], [227.8, 111, 9.5, 5], [48.5, 50, 9, 4.8], [60, 57, 8.5, 4.6], [95.8, 50.5, 9, 4.8], [146.5, 50.5, 9, 4.8], [167, 57, 8.5, 4.6], [205.7, 57.5, 8.5, 4.6], [255, 51.5, 12, 6.5], [296, 31, 9, 5]].forEach((q, i) => bld('Relay room ' + (i + 1), ...q));
const v = yd();
export default h;
