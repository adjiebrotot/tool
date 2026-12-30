/* Every part, described once in metres. The part pages draw it as SVG, component.js redraws it for the size
   picked, and the DXF is made from the same lines, so a page and its file can't disagree.
   Used by the browser and by _build/pages.mjs (Node). y goes up. The builder draws the same sizes in 3D
   (builder/js/view3.js). */
import { yardFor } from '../builder/js/parts/battery-yard.js';
const L = (p, layer, o) => ({ t: 'l', p, layer, ...o }), box = (x, y, w, h, layer, o) => L([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], layer, { shut: true, ...o });
const C = (x, y, r, layer, o) => ({ t: 'c', x, y, r, layer, ...o }), D = (a, b, off, s) => ({ t: 'd', a, b, off, s }) /* off: 1 stands it left of a line going up or above one going right, -1 on the other side, 0 on the line itself; words after | go under the figure */, T = (x, y, s, o) => ({ t: 't', x, y, s, ...o });
export const n1 = v => (Math.round(v * 10) / 10).toLocaleString('en-AU', { maximumFractionDigits: 1 }), m = v => n1(v) + ' m';
const PI2 = Math.PI * 2, turnBy = (p, a, x = 0, y = 0) => p.map(q => [x + q[0] * Math.cos(a) - q[1] * Math.sin(a), y + q[0] * Math.sin(a) + q[1] * Math.cos(a)]);
const grass = (x0, x1, y = 0) => L([[x0, y], [x1, y]], 'C-TOPO-FNSH', { ground: true });

/* ── The turbine: a rotor of 175 m, scaled ── */
const CHORD = [[0.03, 1.55], [0.1, 1.9], [0.21, 2.6], [0.4, 1.95], [0.62, 1.4], [0.82, 0.95], [0.97, 0.45], [1, 0.1]];
const blade = (R, k) => CHORD.map(q => [-q[1] * k * 0.35, q[0] * R]).concat(CHORD.slice().reverse().map(q => [q[1] * k * 0.65, q[0] * R]));
function front(t, H, x = 0, o = {}) {
  const k = t.rotor / 175, R = t.rotor / 2, W = 'E-WTUR', a0 = o.turn || 0, out = [L([[x - 2.7 * k, 0], [x - 1.8 * k, H - 2 * k], [x + 1.8 * k, H - 2 * k], [x + 2.7 * k, 0]], W, { shut: true, fill: 1 }), C(x, H, R, 'E-WTUR-ROTR', { thin: true })];
  [0, 1, 2].forEach(i => out.push(L(turnBy(blade(R, k), a0 + i * PI2 / 3, x, H), W, { shut: true, fill: 2 }))); out.push(C(x, H, 2 * k, W, { fill: 3 })); return out;
}
function side(t, H, x = 0) {
  const k = t.rotor / 175, R = t.rotor / 2, W = 'E-WTUR', hx = x + 5.4 * k; // the rotor stands 5.4 m ahead of the tower and tilts back 5°
  return [L([[x - 2.7 * k, 0], [x - 1.8 * k, H - 2 * k], [x + 1.8 * k, H - 2 * k], [x + 2.7 * k, 0]], W, { shut: true, fill: 1 }), L([[x - 9.5 * k, H - 1.6 * k], [x - 9.5 * k, H + 2.6 * k], [x + 3.6 * k, H + 2.4 * k], [x + 3.6 * k, H - 1.9 * k]], W, { shut: true, fill: 1 }),
    L(turnBy([[-0.9 * k, 2 * k], [-1.6 * k, 0.12 * R], [-0.5 * k, R], [0.2 * k, R], [0.9 * k, 0.12 * R], [1.2 * k, 2 * k]], -5 * Math.PI / 180, hx, H), W, { shut: true, fill: 2 }), L(turnBy([[-0.9 * k, -2 * k], [-1.6 * k, -0.06 * R], [-0.6 * k, -R / 2], [0.2 * k, -R / 2], [0.9 * k, -0.06 * R], [1.2 * k, -2 * k]], -5 * Math.PI / 180, hx, H), W, { shut: true, fill: 2 }),
    L([[hx - 1.9 * k, H - 2 * k], [hx - 1.9 * k, H + 2 * k], [hx + 1.6 * k, H + 1.6 * k], [hx + 3 * k, H], [hx + 1.6 * k, H - 1.6 * k]], W, { shut: true, fill: 3 })];
}

/* ── What each page offers to pick, and its views ── */
export const PARTS = {
  'wind-turbine': {
    pick: cat => [{ id: 'type', label: 'Turbine type', of: cat.map(t => [t.id, t.name]), at: 'nrel-5.5-175' }, { id: 'H', label: 'Hub height', of: [100, 120, 140, 160].map(h => [h, h + ' m']), at: 140 }],
    size: (o, cat) => { const t = cat.find(q => q.id === o.type); return `${n1(t.rotor)} m rotor × ${n1(+o.H + t.rotor / 2)} m tip`; },
    views: (o, cat) => {
      const t = cat.find(q => q.id === o.type), H = +o.H, R = t.rotor / 2, k = t.rotor / 175;
      return [{ name: 'Front', list: [grass(-R, R), ...front(t, H), D([-R, 0], [-R, H + R], 1, n1(H + R) + ' m|to the tip'), D([R, 0], [R, H], -1, m(H) + '|to the hub'), D([R * 0.55, 0], [R * 0.55, H - R], 0, n1(H - R) + ' m|clear'), L([[0, H - R], [R * 0.6, H - R]], 'G-ANNO-DIMS', { dash: true, thin: true })] },
        { name: 'Side', file: true, list: [grass(-24, 24), ...side(t, H), D([24, 0], [24, H - R], -1, n1(H - R) + ' m|clear')] },
        { name: 'Plan', file: true, list: [C(0, 0, R, 'E-WTUR-ROTR', { thin: true }), C(0, 0, 2.7 * k, 'E-WTUR'), box(-9.5 * k, -2.2 * k, 13.1 * k, 4.4 * k, 'E-WTUR'), L([[5.4 * k, -R], [5.4 * k, R]], 'E-WTUR'), C(0, 0, 12, 'S-FNDN', { dash: true })] }];
    },
  },
  'row-of-turbines': {
    pick: () => [{ id: 'n', label: 'Turbines in the row', of: [3, 4, 6].map(n => [n, String(n)]), at: 4 }, { id: 'k', label: 'Spacing', of: [3, 4, 5].map(n => [n, `${n} rotors, ${n * 175} m`]), at: 3 }],
    size: o => `${o.n} turbines, ${n1((o.n - 1) * o.k * 175)} m from first to last`,
    views: o => { const s = o.k * 175, R = 87.5, out = [L([[-R, -30], [(o.n - 1) * s + R, -30]], 'C-ROAD', { wide: 5 })]; for (let i = 0; i < +o.n; i++) out.push(C(i * s, 0, R, 'E-WTUR-ROTR', { thin: true }), C(i * s, 0, 5, 'E-WTUR', { fill: 3 }), box(i * s + 14, -27, 60, 40, 'C-PADS', { fill: 1 }), T(i * s, R + 22, 'T0' + (i + 1), { b: true })); out.push(D([0, -R], [s, -R], -1, `${n1(s)} m`)); return [{ name: 'Plan', list: out }]; },
  },
  'turbine-own-hub-height': {
    pick: () => [{ id: 'H', label: 'Hub height, the farm and this one', of: [['100-140', '100 m and 140 m'], ['120-160', '120 m and 160 m'], ['140-160', '140 m and 160 m']], at: '100-140' }],
    size: o => { const [a, b] = o.H.split('-').map(Number); return `${b - a} m taller, ${n1(b + 87.5)} m to the tip`; },
    views: o => { const [a, b] = o.H.split('-').map(Number), t = { rotor: 175 }; return [{ name: 'Front', list: [grass(-92, 332), ...front(t, a), ...front(t, b, 240, { turn: 0.5 }), D([-90, 0], [-90, a], 1, m(a)), D([330, 0], [330, b], -1, m(b)), L([[0, a], [240, a]], 'G-ANNO-DIMS', { dash: true, thin: true })] }]; },
  },
  'turbine-transformer': {
    pick: () => [], size: () => '6 × 4 m plinth, 2.5 m high',
    views: () => [{ name: 'Front', list: [grass(-4.4, 4.4), box(-3, 0, 6, 0.2, 'S-FNDN', { fill: 1, solid: true }), box(-1.3, 0.2, 2.6, 2.3, 'E-GRID', { fill: 2 }), L([[-0.05, 0.2], [-0.05, 2.5]], 'E-GRID', { thin: true }), D([-3, 0], [3, 0], -1, '6 m'), D([4.4, 0], [4.4, 2.5], -1, '2.5 m')] },
      { name: 'Side', list: [grass(-3.4, 3.4), box(-2, 0, 4, 0.2, 'S-FNDN', { fill: 1, solid: true }), box(-1.1, 0.2, 2.2, 2.3, 'E-GRID', { fill: 2 }), box(-1.6, 0.4, 0.5, 1.7, 'E-GRID', { fill: 1 }), box(1.1, 0.4, 0.5, 1.7, 'E-GRID', { fill: 1 }), D([-2, 0], [2, 0], -1, '4 m')] },
      { name: 'Plan', list: [box(-3, -2, 6, 4, 'S-FNDN', { fill: 1, solid: true }), box(-1.3, -1.1, 2.6, 2.2, 'E-GRID', { fill: 2 }), box(-1.1, 1.1, 2.2, 0.5, 'E-GRID', { fill: 1 }), box(-1.1, -1.6, 2.2, 0.5, 'E-GRID', { fill: 1 })] }],
  },
  'switching-station': {
    pick: () => [{ id: 's', label: 'Yard', of: [['30x20', '30 × 20 m'], ['50x30', '50 × 30 m'], ['70x40', '70 × 40 m']], at: '50x30' }],
    size: o => o.s.replace('x', ' × ') + ' m yard, one switch room',
    views: o => { const [l, w] = o.s.split('x').map(Number), x = -l / 2 + 3; return [{ name: 'Plan', list: [box(-l / 2, -w / 2, l, w, 'C-PADS', { fill: 1 }), box(-l / 2 + 0.75, -w / 2 + 0.75, l - 1.5, w - 1.5, 'C-FENC', { fence: true }), box(x, -w / 4 - 3.5, 16, 7, 'E-GRID', { fill: 2 }), T(x + 8, -w / 4 - 0.6, 'Switch room'), D([-l / 2, -w / 2], [l / 2, -w / 2], -1, m(l)), D([l / 2, -w / 2], [l / 2, w / 2], -1, m(w))] },
      { name: 'Front', list: [grass(-l / 2 - 3, l / 2 + 3), ...fence(-l / 2 + 0.75, l / 2 - 0.75, 2.4), box(x, 0, 16, 3.6, 'E-GRID', { fill: 2 }), box(x - 0.4, 3.6, 16.8, 0.35, 'E-GRID', { fill: 3 }), box(x + 3.4, 0, 1.2, 2.2, 'E-GRID', { thin: true })] }]; },
  },
  'grid-connection': {
    pick: () => [], size: () => '70 × 46 m yard, 12 m gantry',
    views: () => [{ name: 'Plan', list: [box(-35, -23, 70, 46, 'C-PADS', { fill: 1 }), box(-34.25, -22.25, 68.5, 44.5, 'C-FENC', { fence: true }), box(-32, -15, 16, 7, 'E-GRID', { fill: 2 }), T(-24, -12.1, 'Switch room'), box(-2.75, -11.42, 9.5, 7.5, 'S-FNDN', { solid: true }), box(-1.2, -9.4, 6.4, 3.4, 'E-GRID', { fill: 2 }), T(2, -14.6, 'Transformer'), L([[26, -17], [26, 17]], 'E-GRID', { wide: 1.4 }), T(24.4, 18.6, 'Gantry'), ...[-3, 0, 3].map(y => L([[2, -7], [21, y], [35, y]], 'E-CABL', { thin: true })), D([-35, -23], [35, -23], -1, '70 m'), D([35, -23], [35, 23], -1, '46 m')] },
      { name: 'Front', list: [grass(-39, 39), ...fence(-34.25, 34.25, 2.4), box(-32, 0, 16, 3.6, 'E-GRID', { fill: 2 }), box(-1.2, 0.4, 6.4, 3.4, 'E-GRID', { fill: 2 }), ...[-1.6, 0, 1.6].map(d => L([[2 + d, 3.8], [2 + d, 6.2]], 'E-GRID')), L([[25.3, 0], [25.6, 12], [26.4, 12], [26.7, 0]], 'E-GRID', { shut: true, thin: true }), ...[0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].map((z, i) => L([[i % 2 ? 26.6 : 25.4, z], [i % 2 ? 25.4 : 26.6, z + 1.5]], 'E-GRID', { thin: true })), L([[21, 0], [21, 5.6]], 'E-GRID'), L([[2, 6.2], [21, 5.6], [26, 11], [39, 12.4]], 'E-CABL', { thin: true }), D([39, 0], [39, 12], -1, '12 m')] }],
  },
  'battery-yard': {
    pick: () => [{ id: 's', label: 'Size', of: [['50-100', '50 MW, 100 MWh'], ['50-200', '50 MW, 200 MWh'], ['100-400', '100 MW, 400 MWh']], at: '50-200' }],
    size: o => { const [mw, mwh] = o.s.split('-').map(Number), [l, w] = yardFor(mwh); return `${mwh / mw} hours, ${Math.ceil(mwh / 4)} containers on ${l} × ${w} m`; },
    views: o => { const mwh = +o.s.split('-')[1], [l, w] = yardFor(mwh), n = Math.ceil(mwh / 4), units = []; let k = 0; for (let y = -w / 2 + 6; y < w / 2 - 5 && k < n; y += 5.4) for (let x = -l / 2 + 6.5; x < l / 2 - 5 && k < n; x += 7.6, k++) units.push(box(x - 3.03, y - 1.22, 6.06, 2.44, 'E-BATT', { fill: 2 })); const row = []; for (let x = -l / 2 + 6.5; x < l / 2 - 5; x += 7.6) row.push(box(x - 3.03, 0.2, 6.06, 2.9, 'E-BATT', { fill: 2 }), box(x + 1.05, 3.1, 1.7, 0.28, 'E-BATT', { fill: 3 }), box(x - 2.75, 3.1, 1.7, 0.28, 'E-BATT', { fill: 3 }));
      return [{ name: 'Plan', list: [box(-l / 2, -w / 2, l, w, 'C-PADS', { fill: 1 }), box(-l / 2 + 0.75, -w / 2 + 0.75, l - 1.5, w - 1.5, 'C-FENC', { fence: true }), ...units, D([-l / 2, -w / 2], [l / 2, -w / 2], -1, m(l)), D([l / 2, -w / 2], [l / 2, w / 2], -1, m(w))] }, { name: 'Front', list: [grass(-l / 2 - 3, l / 2 + 3), ...fence(-l / 2 + 0.75, l / 2 - 0.75, 2.4), ...row] }]; },
  },
  'battery-inverter': {
    pick: () => [], size: () => '7.2 m long, 2.4 m wide, 2.6 m high',
    views: () => [{ name: 'Front', list: [grass(-5.4, 4.6), box(-3, 0, 6, 2.6, 'E-BATT', { fill: 2 }), box(-4.2, 0, 1.2, 2, 'E-GRID', { fill: 1 }), ...[-1, 1].map(x => L([[x, 0], [x, 2.6]], 'E-BATT', { thin: true })), T(0, 1.15, 'Inverter'), D([-4.2, 0], [3, 0], -1, '7.2 m'), D([4.6, 0], [4.6, 2.6], -1, '2.6 m')] }, { name: 'Side', list: [grass(-2.4, 2.4), box(-1.2, 0, 2.4, 2.6, 'E-BATT', { fill: 2 }), D([-1.2, 0], [1.2, 0], -1, '2.4 m')] },
      { name: 'Plan', list: [box(-3, -1.2, 6, 2.4, 'E-BATT', { fill: 2 }), box(-4.2, -1, 1.2, 2, 'E-GRID', { fill: 1 })] }],
  },
  'crane-pad': {
    pick: () => [{ id: 's', label: 'Slope of the ground', of: [2, 5, 10].map(s => [s, s + '%']), at: 5 }],
    size: () => '60 × 40 m, level, sides 1 in 4',
    views: o => { const s = o.s / 100, w = 20, z = x => s * x, cut = q => { // the side slope from the pad's edge to the ground, 1 in 4 up or down
        const e = z(q * w), run = Math.abs(e) / (0.25 + (q > 0 ? -s : -s)); return q * (w + run); }, x0 = cut(-1), x1 = cut(1), out = 46;
      return [{ name: 'Section across the pad, heights doubled', ky: 2, own: 175, list: [L([[0, 0], [w, 0], [x1, z(x1)]], 'C-ERTH-CUTT', { shut: true, fill: 'cut' }), L([[0, 0], [-w, 0], [x0, z(x0)]], 'C-ERTH-FILL', { shut: true, fill: 'fill' }), L([[-out, z(-out)], [out, z(out)]], 'C-TOPO-EXST', { dash: true }), L([[-out, z(-out)], [x0, z(x0)], [-w, 0], [w, 0], [x1, z(x1)], [out, z(out)]], 'C-TOPO-FNSH', { ground: true }), T(w * 0.72, -1.7, 'Cut'), T(-w * 0.72, -z(w) - 1.7, 'Fill'), D([-w, 0], [w, 0], 0.72, '40 m, level')] },
        { name: 'Plan', own: 270, list: [L([[-30, -w], [-30, x0], [30, x0], [30, -w]], 'C-ERTH-FILL', { shut: true, fill: 'fill' }), L([[-30, w], [-30, x1], [30, x1], [30, w]], 'C-ERTH-CUTT', { shut: true, fill: 'cut' }), box(-30, -w, 60, 40, 'C-PADS', { fill: 1 }), C(-20, -w - 14, 12, 'S-FNDN', { dash: true }), C(-20, -w - 14, 2.7, 'E-WTUR', { fill: 3 }), D([-30, x1], [30, x1], 1, '60 m'), D([30, -w], [30, w], -1, '40 m')] }]; },
  },
  foundation: {
    pick: () => [{ id: 'w', label: 'Width', of: [20, 24, 28].map(w => [w, w + ' m']), at: 24 }],
    size: o => `${o.w} m wide, 3 m deep, ${Math.round(Math.PI / 4 * o.w * o.w * 3).toLocaleString('en-AU')} m³ dug`,
    views: o => { const w = +o.w; return [{ name: 'Section', list: [L([[-w / 2, -3], [w / 2, -3], [w / 2, -2.4], [3.4, -0.9], [2.9, 0.3], [-2.9, 0.3], [-3.4, -0.9], [-w / 2, -2.4]], 'S-FNDN', { shut: true, fill: 2, solid: true }), L([[-w / 2, 0], [-w / 2, -3], [w / 2, -3], [w / 2, 0]], 'C-ERTH-CUTT', { dash: true }), grass(-w / 2 - 6, -2.9), grass(2.9, w / 2 + 6), L([[-2.7, 0.3], [-2.55, 8]], 'E-WTUR'), L([[2.7, 0.3], [2.55, 8]], 'E-WTUR'), T(0, 4.4, 'Tower'), D([-w / 2, -3], [w / 2, -3], -1, m(w)), D([w / 2 + 6, -3], [w / 2 + 6, 0], -1, '3 m')] }, { name: 'Plan', list: [C(0, 0, w / 2, 'S-FNDN', { fill: 1, solid: true }), C(0, 0, 2.9, 'S-FNDN', { fill: 2, solid: true }), C(0, 0, 2.7, 'E-WTUR')] }]; },
  },
  'access-road': {
    pick: () => [{ id: 'w', label: 'Width', of: [4.5, 5, 6].map(w => [w, w + ' m']), at: 5 }],
    size: o => `${o.w} m wide, 2° across, sides 1 in 4`,
    views: o => { const w = +o.w, s = 0.09, z = x => s * x, k = Math.tan(2 * Math.PI / 180), top = x => k * x, edge = q => { const x = q * w / 2, d = Math.abs(z(x) - top(x)); return [x + q * d / (0.25 - s), 0]; }, a = edge(-1)[0], b = edge(1)[0], out = w / 2 + 4.5, R = 40;
      const arc = (r, a0, a1) => { const p = []; for (let i = 0; i <= 24; i++) { const t = (a0 + (a1 - a0) * i / 24) * Math.PI / 180; p.push([r * Math.cos(t), r * Math.sin(t)]); } return p; };
      return [{ name: 'Section', own: 120, list: [L([[0, 0], [w / 2, top(w / 2)], [b, z(b)]], 'C-ERTH-CUTT', { shut: true, fill: 'cut' }), L([[0, 0], [-w / 2, top(-w / 2)], [a, z(a)]], 'C-ERTH-FILL', { shut: true, fill: 'fill' }), L([[-out, z(-out)], [out, z(out)]], 'C-TOPO-EXST', { dash: true }), L([[-out, z(-out)], [a, z(a)], [-w / 2, top(-w / 2)], [w / 2, top(w / 2)], [b, z(b)], [out, z(out)]], 'C-TOPO-FNSH', { ground: true }), D([-w / 2, 0], [w / 2, 0], 1, m(w)), T(out, z(out) - 0.85, 'Dashed: before', { a: 'end' })] },
        { name: 'Tightest bend', own: 250, list: [L([...arc(R + w / 2, 0, 90), [-22, R + w / 2], [-22, R - w / 2], ...arc(R - w / 2, 90, 0), [R - w / 2, -14], [R + w / 2, -14]], 'C-ROAD', { shut: true, fill: 1 }), L([[-22, R], ...arc(R, 90, 0), [R, -14]], 'C-ROAD', { dash: true, thin: true }), D([0, 0], [R * Math.SQRT1_2, R * Math.SQRT1_2], 0, '40 m'), C(0, 0, 0.8, 'C-ROAD', { fill: 3 })] }]; },
  },
  'medium-voltage-cable': {
    pick: () => [{ id: 'n', label: 'Circuits in the trench', of: [1, 2, 3].map(n => [n, String(n)]), at: 2 }],
    size: o => `${o.n} × 33 kV, up to ${o.n * 33} MW`,
    views: o => { const n = +o.n, w = 0.45 + (n - 1) * 0.3, r = 0.05, list = [grass(-w / 2 - 1, -w / 2), grass(w / 2, w / 2 + 1), L([[-w / 2, 0], [-w / 2, -1], [w / 2, -1], [w / 2, 0]], 'E-CABL', { shut: true, fill: 1 }), L([[-w / 2, -1], [w / 2, -1], [w / 2, -0.68], [-w / 2, -0.68]], 'E-CABL', { shut: true, thin: true, dash: true }), L([[-w / 2, -0.4], [w / 2, -0.4]], 'E-CABL', { dash: true }), T(w / 2 + 0.12, -0.44, 'Warning tape', { a: 'start' }), T(w / 2 + 0.12, -0.9, 'Bedding sand', { a: 'start' }), D([-w / 2 - 0.2, -0.8], [-w / 2 - 0.2, 0], 1, '0.8 m')];
      for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.3; [[-r, 0], [r, 0], [0, r * 1.73]].forEach(q => list.push(C(x + q[0], -0.9 + q[1], r, 'E-CABL', { fill: 3 }))); } return [{ name: 'Section', list }]; },
  },
  'wind-mast': {
    pick: () => [{ id: 'h', label: 'Height', of: [80, 100, 120].map(h => [h, h + ' m']), at: 100 }],
    size: o => `${o.h} m high, guys ${n1(o.h * 0.45)} m out`,
    views: o => { const h = +o.h, g = h * 0.45, V = 'E-MAST', out = [grass(-g - 8, g + 8), L([[-0.5, 0], [-0.5, h], [0.5, h], [0.5, 0]], V, { shut: true, fill: 2 })]; [0.35, 0.68, 0.98].forEach(f => out.push(L([[-g, 0], [0, h * f], [g, 0]], V, { thin: true }))); [0.5, 0.75, 1].forEach(f => out.push(L([[-2.2, h * f], [2.2, h * f]], V), C(-2.2, h * f + 0.7, 0.7, V, { fill: 3 }), C(2.2, h * f + 0.7, 0.7, V, { fill: 3 }))); out.push(D([g + 8, 0], [g + 8, h], -1, m(h)), D([0, 0], [g, 0], -1, m(g)));
      return [{ name: 'Front', list: out }, { name: 'Plan', list: [C(0, 0, 0.7, V, { fill: 3 }), ...[90, 210, 330].map(a => L([[0, 0], [g * Math.cos(a * Math.PI / 180), g * Math.sin(a * Math.PI / 180)]], V, { thin: true })), ...[90, 210, 330].map(a => box(g * Math.cos(a * Math.PI / 180) - 1.5, g * Math.sin(a * Math.PI / 180) - 1.5, 3, 3, 'S-FNDN', { fill: 2, solid: true }))] }]; },
  },
  'fence-and-gate': {
    pick: () => [{ id: 'g', label: 'Gate', of: [4, 6, 8].map(g => [g, g + ' m']), at: 6 }],
    size: o => `${o.g} m gate, fence 2.4 m high`,
    views: o => { const g = +o.g, h = 2.4, list = [grass(-g / 2 - 7.5, g / 2 + 7.5), ...fence(-g / 2 - 6, -g / 2, h, 3), ...fence(g / 2, g / 2 + 6, h, 3)]; [-1, 1].forEach(s => { const x = s < 0 ? -g / 2 : 0; list.push(box(x + 0.06, 0.12, g / 2 - 0.12, h - 0.2, 'C-FENC', { mesh: true }), L([[x + 0.06, 0.12], [x + g / 2 - 0.06, h - 0.08]], 'C-FENC', { thin: true })); }); list.push(D([-g / 2, 0], [g / 2, 0], -1, m(g)), D([g / 2 + 7.5, 0], [g / 2 + 7.5, h], -1, '2.4 m')); return [{ name: 'Front', list }]; },
  },
};
function fence(a, b, h, step = 3) { const out = [box(a, 0, b - a, h, 'C-FENC', { mesh: true })], n = Math.max(1, Math.round((b - a) / step)); for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; out.push(L([[x, 0], [x, h + 0.1]], 'C-FENC')); } return out; }

/* ── Drawn: every view of a part at one scale, side by side, in one SVG ── */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), f1 = v => (Math.round(v * 10) / 10).toString();
export function bounds(list) { let a = [Infinity, Infinity, -Infinity, -Infinity]; const add = (x, y) => { a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)]; }; list.forEach(q => { if (q.t === 'l') q.p.forEach(p => add(p[0], p[1])); else if (q.t === 'c') { add(q.x - q.r, q.y - q.r); add(q.x + q.r, q.y + q.r); } else if (q.t === 'd') [q.a, q.b].forEach(p => add(p[0], p[1])); }); return a; }
const words = s => s.split('|'), wide = s => Math.max(...words(s).map(t => t.length)) * 6.5, isUp = q => Math.abs(q.a[0] - q.b[0]) < 1e-6, stand = q => (isUp(q) ? 14 + wide(q.s) / 2 : 22) * Math.abs(q.off); // px from the part to its dimension line
export function svg(views, o = {}) {
  const V = views.filter(v => !v.file), W = o.w || 640, H = o.h || 380, own = V.some(v => v.own), named = V.length > 1, head = named ? 24 : 8;
  // What each view takes: its size in metres, and the px its dimensions add at each side
  const N = V.map(v => { const b = bounds(v.list), e = { l: 4, r: 4, t: 4, b: 6 }; v.list.forEach(q => { if (q.t === 't' && q.b) e.t = 20; if (q.t !== 'd') return; const up = isUp(q), d = stand(q) + (up ? wide(q.s) / 2 + 2 : 10), k = q.off > 0 ? (up ? 'l' : 't') : q.off < 0 ? (up ? 'r' : 'b') : up ? 'l' : 't'; if (!up && q.off > 0 && b[3] > q.a[1] + 0.2 && own) return; e[k] = Math.max(e[k], d); }); return { v, b, e, w: b[2] - b[0], h: (b[3] - b[1]) * (v.ky || 1) }; });
  const sum = (f, a = N) => a.reduce((s, n) => s + f(n), 0), max = f => Math.max(...N.map(f)), gap = 30, vgap = 20;
  const kSide = Math.min((W - sum(n => n.e.l + n.e.r) - gap * (N.length - 1)) / sum(n => n.w), (H - head - max(n => n.e.t) - max(n => n.e.b)) / max(n => n.h)), kStack = Math.min((W - max(n => n.e.l) - max(n => n.e.r)) / max(n => n.w), (H - sum(n => head + n.e.t + n.e.b) - vgap * (N.length - 1)) / sum(n => n.h)), stack = N.length > 1 && (own || kStack > kSide * 1.15);
  let out = '', used = 0, x = 0; if (!stack) x = (W - sum(n => n.w * kSide + n.e.l + n.e.r) - gap * (N.length - 1)) / 2;
  N.forEach((n, i) => {
    const k = own ? Math.min((W - n.e.l - n.e.r) / n.w, (n.v.own || 200) / n.h) : stack ? kStack : kSide, ky = k * (n.v.ky || 1), mL = own ? n.e.l : max(q => q.e.l), mR = own ? n.e.r : max(q => q.e.r), left = stack ? mL + (W - mL - mR - n.w * k) / 2 : x + n.e.l, top = stack ? used + (i ? vgap : 0) : 0, base = stack ? top + head + n.e.t + n.h * ky / (n.v.ky || 1) : head + max(q => q.e.t) + max(q => q.h) * k;
    const X = q => left + (q - n.b[0]) * k, Y = q => base - (q - n.b[1]) * ky, P = p => f1(X(p[0])) + ' ' + f1(Y(p[1])); let g = '';
    n.v.list.forEach(q => {
      const c = ['o', q.fill ? 'f' + q.fill : '', q.thin ? 'is-thin' : '', q.dash ? 'is-dash' : '', q.ground ? 'is-ground' : '', q.fence ? 'is-fence' : '', q.mesh ? 'is-mesh' : ''].filter(Boolean).join(' ');
      if (q.t === 'l') g += `<path class="${c}" d="M${q.p.map(P).join('L')}${q.shut ? 'Z' : ''}"${q.wide ? ` style="stroke-width:${f1(Math.max(2.5, q.wide * k))}"` : ''}/>`;
      else if (q.t === 'c') g += `<circle class="${c}" cx="${f1(X(q.x))}" cy="${f1(Y(q.y))}" r="${f1(Math.max(q.fill === 3 ? 2.2 : 0.6, q.r * k))}"/>`;
      else if (q.t === 't') g += `<text x="${f1(X(q.x))}" y="${f1(Y(q.y))}" text-anchor="${q.a || 'middle'}"${q.b ? ' class="is-b"' : ''}>${esc(q.s)}</text>`;
      else { // a dimension: its line, a tick at each end, and the figure in a gap of the line
        const up = isUp(q), s = stand(q) * Math.sign(q.off), a = [X(q.a[0]) - (up ? s : 0), Y(q.a[1]) - (up ? 0 : s)], e = [X(q.b[0]) - (up ? s : 0), Y(q.b[1]) - (up ? 0 : s)], l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, u = [(e[0] - a[0]) / l, (e[1] - a[1]) / l], T2 = words(q.s), mid = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], open = up ? 4 + 7 * T2.length : wide(q.s) / 2 + 5, fits = l > 2 * open + 8, ln = (p, r) => `<path class="o is-dim" d="M${f1(p[0])} ${f1(p[1])}L${f1(r[0])} ${f1(r[1])}"/>`;
        g += fits ? ln(a, [mid[0] - u[0] * open, mid[1] - u[1] * open]) + ln([mid[0] + u[0] * open, mid[1] + u[1] * open], e) : ln(a, e); [a, e].forEach(p => { g += ln([p[0] - u[1] * 5, p[1] + u[0] * 5], [p[0] + u[1] * 5, p[1] - u[0] * 5]); });
        T2.forEach((t, j) => { g += `<text${j ? '' : ' class="is-b"'} x="${f1(mid[0] + (!fits && up ? 9 : 0))}" y="${f1(mid[1] + (!fits && !up ? 17 : 4.5) + (j - (T2.length - 1) / 2) * 14)}" text-anchor="${!fits && up ? 'start' : 'middle'}">${esc(t)}</text>`; });
      }
    });
    if (named) g += `<text class="is-name" x="${f1(left + n.w * k / 2)}" y="${f1(top + 13)}" text-anchor="middle">${esc(n.v.name)}</text>`;
    out += g; if (stack) used = base + n.e.b; else { used = Math.max(used, base + n.e.b); x += n.w * k + n.e.l + n.e.r + gap; }
  });
  return `<svg class="wp-draw" viewBox="0 0 ${W} ${Math.ceil(used + 2)}" role="img" aria-label="${esc(o.label || 'Outline drawing')}">${out}</svg>`;
}

/* ── The same as a DXF, in metres, through the drawings' own writer (farm-kit/drawings.js) ── */
export async function dxf(views, title) {
  const { dxf: write } = await import('../../farm-kit/drawings.js'), all = views.map(v => bounds(v.list)), big = Math.max(...all.map(b => Math.max(b[2] - b[0], b[3] - b[1]))), k = big / 220, h = 2.6, sheets = []; let x0 = 0;
  views.forEach((v, i) => {
    const b = all[i], list = [], X = x => (x - b[0]) / k, Y = y => y / k, P = p => [X(p[0]), Y(p[1])], dim = { layer: 'G-ANNO-DIMS' };
    v.list.forEach(q => {
      const o = { layer: q.layer || 'G-ANNO-TEXT', ...(q.dash ? { dash: [3, 1.2] } : {}) }; if (o.layer === 'S-FNDN' && q.solid) o.layer = 'S-CONC';
      if (q.t === 'l') list.push({ t: 'l', p: q.p.map(P), shut: !!q.shut, ...o }); else if (q.t === 'c') list.push({ t: 'c', x: X(q.x), y: Y(q.y), r: q.r / k, ...o }); else if (q.t === 't') list.push({ t: 't', x: X(q.x), y: Y(q.y), s: q.s, a: q.a || 'middle', cap: h });
      else { const o = q.off * 9, a0 = P(q.a), e0 = P(q.b), flat = Math.hypot(e0[0] - a0[0], e0[1] - a0[1]) || 1, by = [-(e0[1] - a0[1]) / flat * o, (e0[0] - a0[0]) / flat * o], a = [a0[0] + by[0], a0[1] + by[1]], e = [e0[0] + by[0], e0[1] + by[1]], up = Math.abs(a[0] - e[0]) < 0.01, l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, u = [(e[0] - a[0]) / l, (e[1] - a[1]) / l]; list.push({ t: 'l', p: [a, e], ...dim }); [a, e].forEach(p => list.push({ t: 'l', p: [[p[0] - u[1] * 1.5, p[1] + u[0] * 1.5], [p[0] + u[1] * 1.5, p[1] - u[0] * 1.5]], ...dim })); list.push({ t: 't', x: (a[0] + e[0]) / 2 + (up ? 1.2 : 0), y: (a[1] + e[1]) / 2 + (up ? 0 : 1), s: q.s.replace('|', ' '), a: up ? 'start' : 'middle', cap: h, ...dim }); }
    });
    list.push({ t: 't', x: (b[2] - b[0]) / k / 2, y: Y(Math.min(...all.map(q => q[1]))) - 12, s: v.name, a: 'middle', cap: 3.5 }); const at = x0; sheets.push({ S: { list }, k, at: (x, y) => [at + x * k, y * k] }); x0 += b[2] - b[0] + 60 * k;
  });
  sheets[0].S.list.push({ t: 't', x: 0, y: Math.min(...all.map(q => q[1])) / k - 21, s: title, a: 'start', cap: 3.5 }); return write(sheets);
}

/* ── The power curve of a turbine record, W by H px ── */
export function curve(t, W = 270, H = 330) {
  const x0 = 20, y0 = 34, w = W - x0 - 22, h = H - y0 - 44, top = t.mw * 1000, X = v => x0 + v / 26 * w, Y = kw => y0 + h - kw / top * h, pts = [[0, 0], [t.v[0], 0]].concat(t.v.map((v, i) => [v, t.kw[i]]), [[25, 0]]); let ticks = '';
  for (let v = 0; v <= 25; v += 5) ticks += `<text x="${f1(X(v))}" y="${H - 26}" text-anchor="middle">${v}</text>`;
  return `<svg class="wp-curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Power by wind speed: ${esc(t.name)} reaches ${n1(t.mw)} MW and stops above 25 m/s"><text class="is-name" x="${x0}" y="15">Power by wind speed</text><path class="o is-axis" d="M${x0} ${y0 - 6}V${y0 + h}H${f1(X(26))}"/><path class="o is-axis is-grid" d="M${x0} ${f1(Y(top / 2))}H${f1(X(26))}"/><text x="${x0 + 5}" y="${f1(Y(top / 2) - 5)}">${n1(t.mw / 2)} MW</text><path class="wp-line" d="M${pts.map(p => f1(X(p[0])) + ' ' + f1(Y(p[1]))).join('L')}"/><text class="is-b" x="${f1(X(25))}" y="${f1(Y(top) - 9)}" text-anchor="end">${n1(t.mw)} MW</text>${ticks}<text x="${f1(X(12.5))}" y="${H - 7}" text-anchor="middle">m/s at the hub</text><g class="wp-at" hidden><path class="o is-dim" d="M0 ${y0}V${y0 + h}"/><circle r="4.5"/></g></svg>`;
}
