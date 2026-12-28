import { hand, M, E, S0, C, layout, B } from './hand.mjs';
const P = await import(B + 'perimeter.js'), N = await import(B + 'net.js');
const h = hand('Triton 115/12 kV'), { d } = h, R2 = v => Math.round(v * 100) / 100, at = (x, y) => [R2(x + 8), R2(y + 8)];
// the wall, read off the aerial
h.did('Land and wall', () => { const back = P.holdPerimeter(d), s = d.site; s.W = 127; s.D = 115; s.north = 7.2; s.land = [[0, 0], [127, 0], [127, 115], [0, 115]]; s.fenceLine = [at(12.7, -1.7), at(89, -1.7), at(112.8, 16), at(113.2, 93.9), at(108.6, 98.9), at(12.5, 98.9)]; back(d); }, true, false);
for (const i of d.items.filter(i => i.type === 'fence')) h.el(i.id, { fill: 'wall', H: 2.44, top: 'none' });
// 115 kV rack: eight positions of 30 ft, the operating bus on the east and the transfer bus past the bays on the west
const XM = 48.8, W = 9.17, y = h.did('New switchyard, 115 kV', () => E.addYard(d, 115, at(XM, 8.2))), v = d.yards.find(q => q.id === y);
h.did('Main and transfer busbar, the transfer busbar past the bays', () => { E.setScheme(d, v, 'mtb'); E.setTransfer(d, v, true); }, false, false);
h.set('Figures', () => { v.rot = 90; v.name = '115 kV switchrack'; v.dsType = 'vb'; v.busType = 'stacked'; v.fig = { p: 3.05, W, busZ: 5.5, spanZ: 8.84 }; E.setBreakers(d, v, 'cbdt'); });
const X = x => R2(XM - x), bays = {};   // (a place east to its place along the bay)
const add = (k, n, col, o = {}) => { const id = h.did(n, () => E.addBay(d, y, k, Object.assign({ name: n, col }, o))); bays[n] = id; return h.f(id).bay; };
const move = (b, n, to) => h.did(n + ': pieces where the aerial shows them', () => { for (const [k, x] of Object.entries(to)) { const e = b.eq.find(q => q.desig === k); if (!e) { h.miss('no', n, k); continue; } if (x == null) b.eq = b.eq.filter(q => q !== e); else e.x = X(x); } }, false, false);
const BAY = { Q1: 44.4, Q0: 40, Q9: 34.1, Q7: 28.7 }, girder = 30.98, one = { style: 'tubular', beamZ: 8.69, peak: 0 };
h.did('Transfer busbar to its place', () => { v.buses[1].s = X(24.3); }, false, false);
const L1 = add('line', 'Line 1', 0), T1 = add('line', 'Bank 1', 1), L2 = add('line', 'Line 2', 2), TIE = add('coupler', 'Bus tie', 3), T2 = add('line', 'Bank 2', 4), CB = add('line', 'Capacitor bank', 7);
h.did('Vacant positions 6 and 7', () => { v.buses.forEach(b => { b.from = 0; b.to = 7; b.s = b === v.buses[0] ? 0 : X(24.3); }); }, false, false);
h.did('Columns', () => { [[L1, 0], [T1, 1], [L2, 2], [TIE, 3], [T2, 4], [CB, 7]].forEach(([b, c]) => { b.col = c; b.side = 1; }); }, false, false);
for (const [b, n] of [[L1, 'Line 1'], [L2, 'Line 2']]) { move(b, n, { ...BAY, F1: null, T5: null, G1: girder }); h.did(n + ' lands on the girder over the tee', () => { const g = b.eq.find(e => e.desig === 'G1'); delete g.link; g.P = { ...one }; }, false, false); }
for (const [b, n] of [[T1, 'Bank 1'], [T2, 'Bank 2']]) { move(b, n, { ...BAY, F1: null, T5: null, G1: 74.2 }); h.did(n + ': span back over the rack to a pole', () => { const g = b.eq.find(e => e.desig === 'G1'); g.rot = 180; g.link = { from: b.eq.find(e => e.desig === 'Q9').id, len: 74.2 - girder }; g.P = { ...one, stub: 0, cols: 'one', style: 'tubular', beamZ: 11.6 }; b.kind = 'tx'; }, false, false); }
move(TIE, 'Bus tie', { Q1: 44.4, Q0: 40, Q2: 33.8 });
move(CB, 'Capacitor bank', { Q1: 44.4, Q0: 39.7, Q9: null, Q7: null, F1: null, T5: null, G1: 54.3 });
h.did('Capacitor bank: posts, then a span back over the rack', () => { const p = M.newEl(d, 'pi', X(33.7), { desig: 'S1' }); CB.eq.push(p); const g = CB.eq.find(e => e.desig === 'G1'); g.rot = 180; g.link = { from: p.id, len: 54.3 - girder }; g.P = { ...one, stub: 0, beamZ: 10 }; CB.kind = 'tx'; }, false, false);
// each bank: a disconnector on its own under the span, tapped off it, then the transformer; a second place for a spare past it
const wire = (n, a, b, P) => h.did(n, () => { const L = layout(d), Q = C.points(L), f = e => Array.isArray(e) ? (e[1] === 'u' ? C.pointOf(L, { o: e[0], t: 'u', u: 0 }) : Q.find(p => p.o === e[0] && p.t === e[1])) : null; let p = f(a), q = f(b); if (!p || !q) return h.miss('no point', n, !!p, !!q, Q.filter(z => z.o === a[0] || z.o === b[0]).map(z => z.o + z.t).join(' ')); if (a[1] === 'u') p = C.pointOf(L, { o: a[0], t: 'u', u: C.alongBus(p.bus, q.p).u }); C.addWire(d, p, q, P ? { P } : {}); C.syncFeeds(d); }, false, false);
const bank = {};
for (const [n, b, ty, sy] of [['Bank 1', T1, 29.3, 26], ['Bank 2', T2, 56.8, 53.5]]) {
  const t = h.did(n + ' transformer', () => E.addItem(d, 'tx', ...at(60.2, ty + 0.6), { rot: 90, noCheck: true }), false, false); bank[n] = t;
  h.el(t, { mva: 28, hv: 115, lv: 12, L: 4.4, W: 2.2, H: 3, radN: 1, coolAt: 'r', fill: 'none' }, { x: at(60.2, 0)[0], y: at(0, ty + 0.6)[1], desig: n === 'Bank 1' ? 'TR1' : 'TR2' });
  const span = b.eq.find(e => e.desig === 'G1').id;
  for (const [k, x] of [['HV disconnector', 60.2], ['spare place', 69.5]]) { const q = h.did(n + ', ' + k, () => S0.addFree(d, y, 'ds', at(x, sy), { deg: 90, P: { variant: 'vb' } }), false, false), g = h.f(q).bay; g.name = n + ', ' + k; g.p = 2.6; g.W = 6.6;
    if (k !== 'spare place') { wire(n + ': tap off the span', [span, 'u'], [q, 'a']); wire(n + ': to the transformer', [q, 'b'], [t, 'hv']); } else wire(n + ': tap for the spare place', [span, 'u'], [q, 'a']); }
}
// bus voltage transformers on the operating bus, behind Line 1
h.did('Bus VTs', () => { const q = S0.addFree(d, y, 'ds', at(52.5, 12.8), { deg: 0, P: { variant: 'vb' } }), g = h.f(q).bay; g.name = 'Bus VTs'; g.p = 3.05; g.W = 9; bank.vt = [q, S0.joinFree(d, g, v, 'vt', { x: 2.5 })]; }, false, false);
wire('Bus VTs to the operating bus', [v.buses[0].id, 'u'], [bank.vt[0], 'a']);
// 115 kV capacitor bank with its reactors in a fenced pen, posts in front of it
const cap = h.did('115 kV capacitor bank', () => E.addItem(d, 'capbank', ...at(63.7, 77), { rot: 180, noCheck: true }), false, false);
h.el(cap, { mvar: 46, kv: 115, L: 5.2, rw: 1.6, pitch: 4 }, { x: at(63.7, 0)[0], y: at(0, 77)[1], desig: 'C1' });
wire('Capacitor bank to its span', [CB.eq.find(e => e.desig === 'G1').id, 'u'], [cap, 'hv']);
// the open 12 kV rack: ten positions of 9 ft on one steel frame, operating bus east, transfer bus west
const y2 = h.did('New switchyard, 12 kV', () => E.addYard(d, 12, at(95.7, 37.1)), false, false), r2 = d.yards.find(q => q.id === y2);
h.did('Main and transfer on one frame', () => { E.setScheme(d, r2, 'mtb'); E.setTransfer(d, r2, true); r2.rot = 90; r2.name = '12 kV switchrack'; r2.dsType = 'vb'; r2.busType = 'rack'; r2.fig = { p: 0.76, W: 2.75, bp: 0.6, ins: 0.25, pitch: 1.2, sup: 2.4, busZ: 4.7, spanZ: 5.2, cond: 0.02, tube: 0.06 }; E.setBreakers(d, r2, 'cbdt'); }, false, false);
const X2 = x => R2(95.7 - x);
['Feeder 1', 'Incomer 1', 'Feeder 2', 'Capacitor bank C3', 'Bus tie', 'Feeder 3', 'Capacitor bank C2', 'Feeder 4', 'Incomer 2', 'Feeder 5'].forEach((n, i) => { const k = /tie/.test(n) ? 'coupler' : 'cable', id = h.did(n, () => E.addBay(d, y2, k, { name: n, col: i }), false, false), b = h.f(id).bay;
  h.did(n + ': pieces on the frame', () => { b.col = i; b.side = 1; const to = { Q1: 94.3, Q0: 92.3, Q9: 90.3, X1: 89.2, Q7: 88.2, Q2: 88.2 }; b.eq = b.eq.filter(e => to[e.desig]); for (const e of b.eq) { e.x = X2(to[e.desig]); if (e.desig === 'X1') delete e.link; if (e.desig === 'Q0') e.P = { pp: 0.5 }; } }, false, false); });
h.did('Transfer busbar', () => { r2.buses[1].s = X2(87.1); r2.buses.forEach(b => { b.from = 0; b.to = 9; }); }, false, false);
const B12 = n => r2.bays.find(b => b.name === n);
for (const [n, t] of [['Incomer 1', 'Bank 1'], ['Incomer 2', 'Bank 2']]) h.did(n + ' fed by ' + t, () => { const b = B12(n); b.kind = 'tx'; b.feeds = { item: bank[t], w: 'lv' }; }, false, false);
// control room (MEER), 12 kV capacitor banks
const bld = (n, x, yy, L, W2, H, rot = 0) => h.did(n, () => { const id = E.addItem(d, 'bld', ...at(x, yy), { rot, noCheck: true }), i = h.f(id).item; i.P = { L, W: W2, H, label: n, rooms: 'off', use: 'control' }; [i.x, i.y] = at(x, yy); }, false, false);
bld('MEER', 99.6, 78.7, 11.3, 6.5, 3.66, 90);
for (const [n, x, yy] of [['C2', 91.6, 70.3], ['C3', 91.7, 24.3]]) { const id = h.did('12 kV capacitor bank ' + n, () => E.addItem(d, 'capbank', ...at(x, yy), { rot: 0, noCheck: true }), false, false); h.el(id, { mvar: 5, kv: 12, fenceM: 0.6 }, { x: at(x, 0)[0], y: at(0, yy)[1], desig: n }); h.did('Capacitor bank ' + n + ' on its feeder', () => { const b = B12('Capacitor bank ' + n); b.kind = 'tx'; b.feeds = { item: id, w: 'hv' }; }, false, false); }
// roads, gate, trenches, lights
const road = (pts, w, R) => { for (let i = 0; i < pts.length - 1; i++) h.did('Road', () => { for (const id of N.addRoute(d, 'road', at(...pts[i]), at(...pts[i + 1]))) Object.assign(h.f(id).item.P, { W: w, R, kerb: 'none', cl: 'off', tag: 'off' }); }, false, false); };
road([[12.7, 4], [79, 4]], 5.2, 12); road([[79, 4], [79, 94.4]], 7.4, 8); road([[59.5, 94.4], [89, 94.4]], 7.8, 4);
const G = d.items.filter(i => i.type === 'gate'); if (G[1]) h.did('Delete the wicket gate', () => E.removeAny(d, G[1].id), false, false);
h.did('Gate, west', () => { G[0].P = Object.assign({}, G[0].P, { kind: 'slide', W: 7 }); P.putGate(d, P.gateTo(d, G[0].id, at(12.6, 4.6))); }, false, false);
const tr = (...pts) => { for (let i = 0; i < pts.length - 1; i++) h.did('Trench', () => N.addRoute(d, 'trench', at(...pts[i]), at(...pts[i + 1])), false, false); };
tr([43, 9.5], [43, 86.5], [74.5, 86.5], [84, 75.5], [84, 36]); tr([61.5, 61.7], [84, 61.7]); tr([61.5, 34.4], [84, 34.4]);
for (const p of [[19.2, 7.8], [89.4, 88.8], [102.4, 88.6], [103.2, 69], [69.4, 85.6], [64.5, 28.4], [64.5, 55.8]]) h.did('Lighting pole', () => { const id = E.addItem(d, 'light', ...at(...p), { noCheck: true }); if (id) [h.f(id).item.x, h.f(id).item.y] = at(...p); }, false, false);
export default h;
