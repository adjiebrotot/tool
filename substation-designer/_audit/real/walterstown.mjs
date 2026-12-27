import { hand, M, E, S0, C, layout, B } from './hand.mjs';
const P = await import(B + 'perimeter.js'), N = await import(B + 'net.js');
const mm = v => Math.round(v * 100) / 100, MX = 6, MY = 6, at = (x, y) => [mm(x + MX), mm(y + MY)];   // x, y: metres from the south-west corner of the fence, x along its south side
const h = hand('Walterstown 110 kV GIS substation'), { d } = h;
h.did('Land and fence', () => { const back = P.holdPerimeter(d), s = d.site; s.W = 74 + 2 * MX; s.D = 74 + 2 * MY; s.fence = 6; s.north = 6; s.gateSide = 'e'; s.gatePos = (68.5 + MY) / (74 + 2 * MY); s.gateW = 6; back(d); }, true, false);
const board = (n, kv, um, x, y, rot, fig, gear) => { const id = h.did(n, () => E.addBoard(d, kv, at(x, y)), false, false), v = d.yards.find(q => q.id === id); h.set(n + ': figures', () => { Object.assign(v, { name: n, rot, x: at(x, y)[0], y: at(x, y)[1] }); v.fig = fig; if (gear) v.indoor = gear; }); return v; };
// The 110 kV hall: panel fronts to the west, the line-up from north to south
const y = h.did('New switchboard, 110 kV', () => E.addBoard(d, 110, at(58.57, 49.87)), false, false), v = d.yards.find(q => q.id === y);
h.set('Hall figures', () => { Object.assign(v, { name: '110 kV GIS', rot: 270, x: at(58.57, 0)[0], y: at(0, 49.87)[1] }); v.fig = { aisle: 3.47, rear: 4, end: 10.88, ext: 3.44, deep: 6, busF: 1, base: 3.81, room: 6.27 }; });
const kinds = [['Coupler A', 'vt'], ['H7'], ['H5'], ['H3', 'tx'], ['H1'], ['H2'], ['H4', 'tx'], ['H6'], ['H8'], ['Coupler B', 'vt']];
const id = {};
for (const n of ['H7', 'H5', 'H3', 'H1', 'H2', 'H4', 'H6', 'H8']) id[n] = h.did('Bay ' + n, () => E.addBay(d, y, 'cable', { name: n }), false, false);
h.did('Second busbar', () => E.addBus(d, y), false, false);
const rows = v.buses.map(b => b.id);
id.S1 = h.did('Section of busbar 1', () => E.addBay(d, y, 'coupler', { insert: 4, cut: rows[0], name: 'Section 1' }), false, false);
id.S2 = h.did('Section of busbar 2', () => E.addBay(d, y, 'coupler', { insert: 4, cut: rows[1], name: 'Section 2' }), false, false);
id.CB = h.did('Coupler of the second half', () => E.addBay(d, y, 'coupler', { name: 'Coupler B' }), false, false);
id.CA = h.did('Coupler of the first half', () => E.addBay(d, y, 'coupler', { insert: 0, name: 'Coupler A' }), false, false);
for (const [n, g] of Object.entries({ H7: 1.33, H5: 0.8, H3: 0.8, H1: 1.34, S1: 0.3, S2: 0.1, H2: 0.06, H4: 0.84, H6: 1.3, H8: 0.8, CB: 0.83 })) h.set('Space before ' + n, () => { h.f(id[n]).bay.gap = g; });
h.set('Section length', () => { h.f(id.S1).bay.W = 4.4; });
// Transformers and what stands by them
const item = (n, type, x, yy, rot, PP, o = {}) => { const i = h.did(n, () => E.addItem(d, type, ...at(x, yy), { noCheck: true }), false, false); if (i) Object.assign(h.f(i).item, { x: at(x, yy)[0], y: at(x, yy)[1], rot, desig: n, P: Object.assign({}, h.f(i).item.P, PP) }, o); return i; };
const T1 = item('T1', 'tx', 32.6, 59.1, 0, { mva: 63, hv: 110, lv: 38, L: 5.6, W: 2.6, bundM: 0.8, fw: 'none' }), T2 = item('T2', 'tx', 32.5, 14.3, 0, { mva: 63, hv: 110, lv: 38, L: 5.6, W: 2.6, bundM: 0.8, fw: 'none' });
const T3 = item('T3', 'tx', 32.6, 46.1, 0, { mva: 10, hv: 38, lv: 20, L: 3, W: 1.7, hvTerm: 'cable', lvTerm: 'cable', bundM: 1.4, fw: 'none' }), T4 = item('T4', 'tx', 32.6, 27.2, 0, { mva: 10, hv: 38, lv: 20, L: 3, W: 1.7, hvTerm: 'cable', lvTerm: 'cable', bundM: 1.4, fw: 'none' });
item('FW1', 'fw', 32.05, 51.86, 0, { L: 5.7, T: 0.4, H: 6 }); item('FW2', 'fw', 32.05, 21.7, 0, { L: 5.7, T: 0.4, H: 6 });
for (const [n, x, yy] of [['L1', 9.1, 24.4], ['L2', 9.1, 16.25], ['L3', 9.2, 8.1]]) item(n, 'ner', x, yy, 0, { dev: 'coil', un: 38, amps: 100, entry: 'bush' });
item('NER1', 'ner', 31.8, 40.2, 0, { un: 20, ohm: 12, entry: 'cable' }); item('NER2', 'ner', 32.3, 33.2, 180, { un: 20, ohm: 12, entry: 'cable' });
for (const [n, x, yy] of [['LM1', 40.7, 51.9], ['LM2', 40.7, 21.5], ['LM3', 9.7, 2.5]]) item(n, 'mast', x, yy, 0, { h: 15 });
// The 38 kV board in the other building, and the two 20 kV boards face to face in its north room
const b38 = board('38 kV GIS', 38, 40.5, 6.98, 36.7, 90, { end: 2.35, ext: 0.13, aisle: 3.54, rear: 2, room: 3.6 }, 'gis');
const add = (vv, list) => { for (const [n, k, f] of list) id[vv.name + n] = h.did(vv.name + ': panel ' + n, () => E.addBay(d, vv.id, k, Object.assign({ name: n }, f ? { feeds: f } : {})), false, false); };
add(b38, ['P13', 'P11', 'P9', 'P7', 'P5'].map(n => [n, 'cable']).concat([['P3', 'tx', { item: T3, w: 'hv' }], ['P1', 'tx', { item: T1, w: 'lv' }], ['P2', 'tx', { item: T2, w: 'lv' }], ['P4', 'tx', { item: T4, w: 'hv' }]], ['P6', 'P8', 'P10', 'P12', 'P14'].map(n => [n, 'cable'])));
h.did('P0 and P0A', () => E.addBay(d, b38.id, 'coupler', { insert: 7, name: 'P0, P0A' }), false, false);
const mvw = board('20 kV board A', 20, 24, 5.70, 53.4, 90, { end0: 1.26, end: 1.26, ext: 1.87, aisle: 1.26, rear: 1.1, room: 3.6, face: 1 }, 'gis');
const mve = board('20 kV board B', 20, 24, 8.22, 59.6, 270, { end0: 3.13, end: 1.26, ext: 0.1, aisle: 1.26, rear: 1.06, room: 3.6, face: 1 }, 'gis');
add(mvw, [['E10A', 'cable'], ['E12', 'cable'], ['E14', 'cable'], ['E16', 'tx', { item: T3, w: 'lv' }], ['E18', 'cable'], ['E20', 'cable'], ['E22', 'cable'], ['E24', 'cable'], ['E26', 'cable']]);
add(mve, [['E25', 'cable'], ['E23', 'cable'], ['E21', 'cable'], ['E19', 'cable'], ['E17', 'cable'], ['E15', 'tx', { item: T4, w: 'lv' }], ['E13', 'cable'], ['E11', 'cable'], ['E10', 'cable']]);
for (const n of ['20 kV board AE10A', '20 kV board AE16', '20 kV board BE15', '20 kV board BE10']) h.set('Rated current', () => { const q = h.f(id[n]).bay.eq.find(e => e.type === 'cb'); q.P = Object.assign({}, q.P, { Ir: 2000 }); });
// 110 kV feeders to the transformers
for (const [b, t] of [['H1', T1], ['H2', T2]]) h.set(b + ' to its transformer', () => { const q = h.f(id[b]).bay; q.kind = 'tx'; q.feeds = { item: t, w: 'hv' }; });
item('Lobby', 'bld', 6.9, 50.95, 90, { L: 3.4, W: 7.9, H: 3.9, label: 'Lobby and store' });
// Roads: one along the gate, two between the plant, one across the south
const road = (pts, W, R) => { for (let i = 0; i < pts.length - 1; i++) h.did('Road', () => { for (const q of N.addRoute(d, 'road', at(...pts[i]), at(...pts[i + 1]))) Object.assign(h.f(q).item.P, { W, R, kerb: 'none', cl: 'off', tag: 'off' }); }, false, false); };
road([[80, 68.5], [0.5, 68.5]], 4.9, 3); road([[20.5, 68.5], [20.5, 5.2]], 4.9, 3); road([[48.1, 68.5], [48.1, 5.2]], 4.4, 3); road([[18.05, 5.2], [72.8, 5.2]], 4.8, 3);
h.set('Road edges', () => { for (const i of d.items) if (i.type === 'road') Object.assign(i.P, { kerb: 'none', cl: 'off', tag: 'off' }); });
const G = d.items.filter(i => i.type === 'gate'); if (G[1]) h.did('Delete the wicket gate', () => E.removeAny(d, G[1].id), false, false);
h.did('Gate on the road', () => P.putGate(d, P.gateTo(d, G[0].id, at(74, 68.5))), false, false);
export default h;
