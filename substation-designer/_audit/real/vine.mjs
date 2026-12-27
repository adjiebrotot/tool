import { hand, M, E, ft, B } from './hand.mjs';
const P = await import(B + 'perimeter.js'), N = await import(B + 'net.js');
const h = hand('Vine 69/12 kV'), { d } = h;
const X = v => Math.round((v + 12.6) * 304.8) / 1000, Y = v => Math.round((v + 10) * 304.8) / 1000, at = (x, y) => [X(x), Y(y)];
h.did('Draw the land and the wall line', () => { const back = P.holdPerimeter(d); const s = d.site;
  s.land = [at(-12.6, -10), at(328.2, -10), at(328.2, 189.8), at(104.1, 189.8), at(-12.6, 178.5)]; s.W = X(328.2); s.D = Y(189.8);
  s.fenceLine = [at(0, 0), at(318, 0), at(318, 179.67), at(104.1, 179.67), at(28.8, 168.2), at(0, 166.25)]; back(d); }, true, false);
for (const i of d.items.filter(i => i.type === 'fence')) h.el(i.id, { fill: 'wall', H: ft(10), top: 'none' });
// 69 kV yard
const y = h.did('New switchyard, 69 kV', () => E.addYard(d, 69, at(108.9, 125.7))), yd = () => d.yards.find(v => v.id === y);
h.set('Yard figures', () => { const v = yd(); v.dsType = 'vb'; v.busType = 'strung'; v.fig = { p: ft(6), W: ft(30), busZ: ft(30), spanZ: ft(30) }; E.setBreakers(d, v, 'cbdt'); });
const bay = (kind, n, col, side) => { h.did(n, () => E.addBay(d, y, kind, { col, side, name: n })); };
bay('line', 'TL 1', 0, 1); bay('line', 'TL 2', 1, 1); bay('tx', 'Bank 31', 1, -1); bay('line', 'TL 4', 2, 1); bay('line', 'TL 5', 3, 1); bay('tx', 'Bank 32', 2, -1); bay('tx', 'Bank 33', 3, -1);
const sec = h.did('Bus section between columns 2 and 3', () => E.addBay(d, y, 'coupler', { insert: 2 }));
h.did('Length of the section', () => { h.f(sec).bay.W = ft(25); });
const FUT = new Set(['TL 1', 'TL 5', 'Bank 30']);   // (disconnectors on the rack only, their breakers to come)
for (const b of yd().bays) if (!b.inline) { const q = b.eq.find(e => e.bus), cb = b.eq.find(e => e.type === 'cbdt');
  h.did(b.name + ': disconnector on the rack over its breaker', () => { const f = h.f(b.id).bay; const D = f.eq.find(e => e.bus), K = f.eq.find(e => e.type === 'cbdt'); D.x = 4.57; D.P = Object.assign({}, D.P, { support: 'beam', supH: 6.4 }); K.x = 4.6;
    f.eq = f.eq.filter(e => e === D || (e === K && !FUT.has(b.name)) || (e.type === 'gantry' && !FUT.has(b.name))); const g = f.eq.find(e => e.type === 'gantry'); if (g) { g.x = 4.65; g.P = Object.assign({}, g.P, { beamZ: ft(25), strL: 0.9, peak: 0 }); } }, false, false); }
// the bays back in the drawing's columns (adding the transformers had moved them along)
const col = (n, c) => h.did(n + ' to column ' + (c + 1), () => { const b = yd().bays.find(v => v.name === n); if (b.col !== c) E.moveBay(d, b.id, c, b.side); }, true, false);
const s0 = yd().bays.find(b => b.inline); const c4 = s0.col + s0.span;
for (const [n, c] of [['TL 4', c4], ['Bank 32', c4], ['TL 5', c4 + 1], ['Bank 33', c4 + 1]]) col(n, c);
// transformers: tank and bund read off the plan
const trs = Object.fromEntries(yd().bays.filter(b => b.feeds).map(b => [b.name, b.feeds.item]));
const fwL = [];
for (const [n, x, L] of [['Bank 31', 155.9, 5.6], ['Bank 32', 208.4, 4.6], ['Bank 33', 240.6, 5.6]]) h.el(trs[n], { mva: 28, hv: 69, lv: 12, L, W: 2.4, H: 3.2, radN: 2, coolAt: 'r', bundM: 0.9, lvTerm: 'bush' }, { x: X(x), y: Y(97.8), desig: n });
for (const x of [136.7, 181.9, 221.8, 265.1]) h.did('Fire wall', () => { const id = E.addItem(d, 'fw', X(x), Y(96.8), { rot: 90, noCheck: true }); h.f(id).item.P = { L: ft(20.9), T: ft(1.2), H: 6 }; }, false, false);
// control shelter, capacitor and reactor enclosures
const bld = (n, x, yy, L, W, H, rot = 0) => h.did(n, () => { const id = E.addItem(d, 'bld', X(x), Y(yy), { rot, noCheck: true }); const it = h.f(id).item; it.P = { L: ft(L), W: ft(W), H, label: n, rooms: 'off', use: 'control' }; it.x = X(x); it.y = Y(yy); }, false, false);
bld('Control shelter', 20.65, 129.3, 40, 20, 3.6, 90);
bld('Capacitor bank B', 19.1, 15.5, 14, 7, 2.6); bld('Reactor bank D', 298.9, 44.8, 14, 7, 2.6); bld('Capacitor bank D', 298.9, 30, 14, 7, 2.6); bld('Capacitor bank C', 298.9, 15.5, 14, 7, 2.6);
// roads
const road = (pts, W, R) => { for (let i = 0; i < pts.length - 1; i++) h.did('Road', () => { for (const id of N.addRoute(d, 'road', at(...pts[i]), at(...pts[i + 1]))) Object.assign(h.f(id).item.P, { W: ft(W), R: ft(R), kerb: 'none', cl: 'off', tag: 'off' }); }, false, false); };
road([[318, 65.6], [54.1, 65.6], [54.1, 0]], 30, 17); road([[54.1, 65.6], [41.6, 82], [41.6, 148]], 14, 40);
// gates in the wall
const gates = () => d.items.filter(i => i.type === 'gate');
const G = gates(); if (G[1]) h.did('Delete the wicket gate', () => E.removeAny(d, G[1].id), false, false);
h.el(G[0].id, { kind: 'slide', W: ft(30), fill: 'sheet', H: ft(10) }); h.did('Gate to the east wall', () => P.putGate(d, P.gateTo(d, G[0].id, at(318, 65.6))), false, false);
h.did('A second gate, south', () => { const id = E.addItem(d, 'gate', ...at(54.1, 0)); h.f(id).item.P = { kind: 'slide', W: ft(30), fill: 'sheet', H: ft(10) }; P.putGate(d, P.gateTo(d, id, at(54.1, 0))); }, false, false);
for (const [x, yy] of [[3, 87.6], [168, 176.6], [315, 137], [315, 26], [167, 4]]) h.did('Floodlight stand', () => E.addItem(d, 'light', X(x), Y(yy), { noCheck: true }), false, false);
// the back of column 1: its disconnectors alone
h.did('Bank 30 (future), disconnectors only', () => { const id = E.addBay(d, y, 'cable', { col: 0, side: -1, name: 'Bank 30' }); const b = h.f(id).bay, D = b.eq.find(e => e.bus); b.eq = [D]; D.x = 4.57; D.P = Object.assign({}, D.P, { support: 'beam', supH: 6.4 }); b.kind = b.kind; }, true, false);
// 12 kV switchgear, each in its own enclosure
const { lineup } = await import(B + 'indoor.js');
const SW = [['Switchgear 31', 149.6, 'Bank 31'], ['Switchgear 32', 188.4, 'Bank 32'], ['Switchgear 33', 227.4, 'Bank 33']];
for (const [n, x, tr] of SW) { const id = h.did(n, () => E.addBoard(d, 12, at(x, 29.6)), true, false); const Yb = () => d.yards.find(v => v.id === id);
  h.did(n + ' panels', () => { for (const [k, nm] of [['cable', 'Feeder 1'], ['cable', 'Feeder 2'], ['tx', tr], ['cable', 'Feeder 3'], ['cable', 'Feeder 4'], ['vt', 'Cap and PT'], ['cable', 'Transfer'], ['cable', 'Bus tie'], ['cable', 'Storage']]) E.addBay(d, id, k, Object.assign({ name: nm }, k === 'tx' ? { feeds: { item: trs[tr], w: 'lv' } } : {})); }, true, false);
  h.set(n + ' figures', () => { const v = Yb(); v.name = n; v.rot = 180; v.fig = Object.assign({}, v.fig, { aisle: 2.1, rear: 0.5, end: 1.0, room: 2.4, ext: 0.1 }); const o = lineup(d, v).outer; v.x = X(x) + (o.u0 + o.u1) / 2; v.y = Y(29.6) + (o.s0 + o.s1) / 2; }); }
export default h;
