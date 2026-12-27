import { hand, M, E, S0, C, layout, B } from './hand.mjs';
const P = await import(B + 'perimeter.js'), N = await import(B + 'net.js');
const h = hand('Neerabup Terminal 330 kV'), { d } = h, W = 21.87, XE = 175.8, sx = px => Math.round((1055 - px) / 6 * 100) / 100, xy = (px, py) => [px / 6, (1410 - py) / 6];
h.did('Land and fence', () => { const back = P.holdPerimeter(d), s = d.site; s.W = 235; s.D = 235; s.land = [[0, 0], [235, 0], [235, 235], [0, 235]]; s.fenceLine = [xy(88, 1310), xy(158, 1310), xy(170, 1285), xy(1302, 1285), xy(1302, -10), xy(88, -10)].map(p => p.map(v => Math.min(234.5, Math.round(v * 10) / 10))); back(d); }, true, false);
const y = h.did('New switchyard, 330 kV', () => E.addYard(d, 330, [XE, 46.4 - W / 2])), v = d.yards.find(q => q.id === y);
h.did('Breaker and a half', () => E.setScheme(d, v, 'bh'), false, false);
h.set('Turned, figures', () => { v.rot = 90; v.name = '330 kV switchyard'; v.fig = { p: 5, W, bp: 4.5, busZ: 10.4, spanZ: 18 }; v.busType = 'tubular'; v.dsType = 'cb'; });
const D = []; for (let i = 0; i < 2; i++) D.push(h.did('Diameter ' + (i + 1), () => E.addBay(d, y, 'line', { name: i ? 'Diameter 2 (Line 3)' : 'Diameter 1 (Line 1, Line 2)' })));
for (const id of D) h.did('Its second circuit', () => E.diameterCircuit(d, v, h.f(id).bay, 'line', diaB(id)));
function diaB(id) { const s = E.diameterSides(h.f(id).bay); return s.A ? 'B' : 'A'; }
h.did('Second busbar to its place', () => E.moveBus ? E.moveBus(d, v.buses[1].id, 105.8) : (v.buses[1].s = 105.8));
h.did('Diameters to their columns', () => { h.f(D[1]).bay.col = 5; h.f(D[0]).bay.col = 1; v.buses.forEach(b => { b.from = 0; b.to = 5; }); }, false, false);
h.set('Busbar', () => { v.buses[1].s = 105.8; v.buses[0].s = 0; });
const at = { Q11: 985, Q01: 945, T11: 905, Q12: 850, Q21: 808, Q02: 765, T12: 725, Q22: 665, Q31: 625, T13: 570, Q03: 535, Q32: 487, F1A: 1190, T5A: 1210, G1: 1155, G2: 340, F1B: 285, T5B: 258 };
h.did('Equipment where the aerial shows it', () => { for (const e of h.f(D[0]).bay.eq) if (at[e.desig]) e.x = sx(at[e.desig]); }, false, false);
h.did('Diameter 2: one breaker so far', () => { const b = h.f(D[1]).bay, keep = { Q21: 815, Q02: 765, T12: 725, Q22: 665, G1: 1155, G2: 340, F1B: 285, T5B: 365 }; b.eq = b.eq.filter(e => keep[e.desig]); for (const e of b.eq) { if (keep[e.desig]) e.x = sx(keep[e.desig]); } }, false, false);
h.did('Line spans end on the middle gantry', () => { for (const [i, n, px] of [[0, 'G1', 1155], [0, 'G2', 340]]) { const e = h.f(D[i]).bay.eq.find(q => q.desig === n); e.link.len = Math.abs(sx(745) - e.x); } const b = h.f(D[1]).bay, a = b.eq.find(q => q.desig === 'Q21'), c = b.eq.find(q => q.desig === 'Q22'); for (const [n, f] of [['G1', a], ['G2', c]]) { const g = b.eq.find(q => q.desig === n); g.link = { from: f.id, len: Math.abs(sx(745) - g.x) }; } }, false, false);
// the bay south of diameter 1: a line landing gantry on the east with its CVTs and arresters, no breakers yet
const g3 = h.did('Line gantry of the bay to come', () => S0.addFree(d, y, 'gantry', xy(1155, 1130), { deg: 0, P: { beamZ: 18 } }), false, false);
if (g3) { const b = h.f(g3).bay; b.name = 'Bay to the south, first half'; b.W = W; b.p = 5; for (const [t, x] of [['cvt', 35 / 6], ['sa', 55 / 6]]) h.did('its ' + t, () => S0.joinFree(d, b, v, t, { x: Math.round(x * 100) / 100 }), false, false); }
const g4 = h.did('Middle gantry of that bay', () => S0.addFree(d, y, 'gantry', xy(745, 1130), { deg: 180, P: { beamZ: 18, stub: 0 } }), false, false); if (g4) { const b = h.f(g4).bay; b.name = 'Middle gantry'; b.W = W; b.p = 5; }
h.did('Control building', () => { const id = E.addItem(d, 'bld', ...xy(752, 815), { noCheck: true }); Object.assign(h.f(id).item, { x: xy(752, 815)[0], y: xy(752, 815)[1], P: { L: 25.5, W: 16, H: 4.5, label: 'Control building' } }); }, false, false);
for (const p of [[254, 408], [566, 410], [915, 412], [1243, 425], [566, 932], [912, 932], [1243, 932], [1240, 1195]]) h.did('Lightning mast', () => { const id = E.addItem(d, 'mast', ...xy(...p), { noCheck: true }); if (id) Object.assign(h.f(id).item, { x: xy(...p)[0], y: xy(...p)[1] }); }, false, false);
h.set('Diameter names', () => { h.f(D[0]).bay.name = 'Diameter 1 (Line 1, Line 2)'; h.f(D[1]).bay.name = 'Diameter 2 (Line 3, Line 4)'; });
export default h;
