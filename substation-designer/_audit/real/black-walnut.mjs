import { hand, M, E, S0, C, layout, B } from './hand.mjs';
const P = await import(B + 'perimeter.js'), N = await import(B + 'net.js');
const K = 15.21, mm = v => Math.round(v * 100) / 100, X = px => mm((px - 180) / K), Y = py => mm((1450 - py) / K), sy = py => mm((1203 - py) / K); // px, py: the drawing at 15.21 px/m, its three strips put together
const h = hand('Black Walnut 230 kV switching station'), { d } = h, MX = 8, MY = 8, at = (x, y) => [mm(x + MX), mm(y + MY)];
h.did('Land and fence', () => { const back = P.holdPerimeter(d), s = d.site; s.W = 73.3 + 2 * MX; s.D = 91.45 + 2 * MY; s.fence = 8; back(d); }, true, false);
const y = h.did('New switchyard, 230 kV', () => E.addYard(d, 230, at(X(634) - 8.71, Y(1203)))), v = d.yards.find(q => q.id === y);
h.set('Figures', () => { v.fig = { p: 4, W: 17.42, bp: 4, busZ: 8 }; v.busType = 'tubular'; v.dsType = 'vb'; v.nb = 2; v.name = '230 kV ring'; });
h.did('Ring', () => E.setScheme(d, v, 'ring'), false, false);
const D = ['Left side', 'Right side'].map(n => h.did(n, () => E.addBay(d, y, 'line', { name: n })));
h.did('Dead tank breakers', () => E.setBreakers(d, v, 'cbdt'));
h.set('Bus 2 to its place', () => { v.x = at(X(634) - 8.71, 0)[0]; v.y = at(0, Y(1203))[1]; v.buses[0].s = 0; v.buses[1].s = sy(331); });
const put = { Q11: 1079, Q0: 986, Q01: 986, Q12: 892, Q21: 642, Q02: 552, Q22: 456 };
h.did('Right side: two breakers', () => { const b = h.f(D[1]).bay; b.eq = b.eq.filter(e => put[e.desig]); for (const e of b.eq) e.x = sy(put[e.desig]); b.name = 'Ring, east side'; }, false, false);
h.did('Left side: one breaker and tube', () => { const b = h.f(D[0]).bay; b.eq = b.eq.filter(e => ['Q11', 'Q01', 'Q12'].includes(e.desig)); for (const e of b.eq) e.x = sy(put[e.desig]); b.name = 'Ring, west side';
  [[828, null], [707, null], [549, null], [365, v.buses[1].id]].forEach(([p, bus], i) => b.eq.push(Object.assign({ type: 'pi', id: M.nextId(d, 'e'), x: sy(p), desig: 'P' + (i + 1), P: {} }, bus ? { bus } : {}))); }, false, false);
// the generator's circuit goes on in line from the top corner, the station service transformers from two others
const end = (n, e, bi, kind, list) => { const id = h.did(n, () => E.addBay(d, y, kind, { end: e, bus: v.buses[bi].id, name: n }), false, false), b = h.f(id).bay; h.did(n + ': equipment', () => { const q = b.eq.find(x => x.bus); b.eq = [q]; q.x = list[0]; for (const [t, x, g, P] of list.slice(1)) b.eq.push({ type: t, id: M.nextId(d, 'e'), x, desig: g, P: P || {} }); }, false, false); return id; };
const L = layout(d).yards[0].buses;
const x0 = X(634) - 8.71 + L[1].u0, x1 = X(634) - 8.71 + L[1].u1;
end('Generator tie', -1, 1, 'line', [mm(x0 - X(369)), ['ct', mm(x0 - X(465)), 'T1'], ['cvt', mm(x0 - X(430)), 'T5'], ['pi', mm(x0 - X(203)), 'P1']]);
end('Station service 1', 1, 1, 'vt', [mm(X(1047) - x1), ['vt', mm(X(1104) - x1), 'T5']]);
end('Station service 2', -1, 0, 'vt', [mm(x0 - X(490)), ['vt', mm(x0 - X(430)), 'T5']]);
// the two lines land on one H-frame over the east side
const ln = (n, deg, list) => { const id = h.did(n, () => S0.addFree(d, y, 'gantry', at(X(899), Y(986)), { deg, P: { beamZ: 16 } }), false, false), g = h.f(id).bay; g.name = n; g.W = 11.6; g.p = 5.5; const o = [id]; for (const [t, x] of list) o.push(h.did(n + ': ' + t, () => S0.joinFree(d, g, v, t, { x: mm(x) }), false, false)); return o; };
const n1 = ln('Line north', 90, [['sa', (986 - 775) / K]]), n2 = ln('Line south', -90, [['sa', (1152 - 986) / K]]);
const wire = (n, a, ta, b, tb) => h.did(n, () => { const Q = C.points(layout(d)), f = (o, t) => Q.find(p => p.o === o && p.t === t), p = f(a, ta), q = f(b, tb); if (!p || !q) return h.miss('no point', n, Q.filter(z => z.o === a || z.o === b).map(z => z.o + z.t).join(' ')); C.addWire(d, p, q); }, false, false);
const R = id => h.f(D[1]).bay.eq.find(e => e.desig === id).id;
wire('Line north to the ring', n1[1], 't', R('Q12'), 'b'); wire('Line south to the ring', n2[1], 't', R('Q11'), 'a');
h.did('Control enclosure', () => { const id = E.addItem(d, 'bld', ...at(X(388), Y(760)), { noCheck: true }), i = h.f(id).item; Object.assign(i, { x: at(X(388), 0)[0], y: at(0, Y(760))[1], rot: 90, P: { L: 12.19, W: 7.32, H: 3.6, label: 'Control enclosure' } }); }, false, false);
for (const [a, b] of [[420, 87], [230, 1377]]) h.did('Lightning mast', () => { const id = E.addItem(d, 'mast', ...at(X(a), Y(b)), { noCheck: true }); if (id) Object.assign(h.f(id).item, { x: at(X(a), 0)[0], y: at(0, Y(b))[1] }); }, false, false);
const road = (pts, Rr) => { for (let i = 0; i < pts.length - 1; i++) h.did('Road', () => { for (const id of N.addRoute(d, 'road', at(...pts[i]), at(...pts[i + 1]))) Object.assign(h.f(id).item.P, { W: 4.3, R: Rr, kerb: 'none', cl: 'off', tag: 'off' }); }, false, false); };
const xa = X(257), xb = X(1237), xm = X(757), ya = Y(155), yb = Y(1404); road([[xb, -6], [xb, yb]], 12); road([[xb, yb], [xb, ya], [xa, ya], [xa, yb], [xb, yb]], 12); road([[xm, ya], [xm, yb]], 12);
const G = d.items.filter(i => i.type === 'gate'); if (G[1]) h.did('Delete the wicket gate', () => E.removeAny(d, G[1].id), false, false);
h.did('Gate', () => { G[0].P = Object.assign({}, G[0].P, { W: 7 }); P.putGate(d, P.gateTo(d, G[0].id, at(xb, 0))); }, false, false);
h.did('Trench', () => N.addRoute(d, 'trench', at(X(455), Y(737)), at(X(980), Y(737))), false, false);
export default h;
