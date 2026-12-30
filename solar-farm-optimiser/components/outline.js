/* Solar Farm Site Optimiser: the outline of each part, in metres. One drawing feeds the picture on a part's page and
 * its DXF, so the two cannot differ. Runs in the browser and in Node (_build/pages.mjs).
 *
 * A view is a list of plain shapes, x to the right and y up (north, or height above the ground at 0):
 *   ['r', x, y, w, h, c]  ['l', points, c]  ['p', points, c]  ['c', x, y, r, c]
 *   ['d', [x, y], [x, y], off, words]   a dimension, `off` metres to the left of the way it runs
 *   ['t', x, y, words, place]           a word; place 's', 'm' or 'e'
 * c: body, pale, box, pad, thin, dark, post, hid, ground, soil, wire
 * The sizes a farm uses come from the engine; the rest are typical. */
import { DEFAULTS, across, batterySize, yardSize } from '../sf-layout.js';
import { Dxf } from '../../farm-kit/dxf.js';

const J = DEFAULTS(), D = J.D, P = J.P, K = J.K, T = D.table, W = T.W, RAD = Math.PI / 180;
const f = (v, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('en-AU', { minimumFractionDigits: d, maximumFractionDigits: d }), m = (v, d = 2) => f(v, d) + ' m';
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)], move = (p, x, y) => p.map(q => [q[0] + x, q[1] + y]);
const slab = (x, y, w, t, a, c = 'body') => ['p', move([[-w / 2, 0], [w / 2, 0], [w / 2, t], [-w / 2, t]].map(q => rot(q[0], q[1], a * RAD)), x, y), c];
const ground = (a, b, y = 0) => ['l', [[a, y], [b, y]], 'ground'], box = (x, y, w, h, c = 'box') => ['r', x - w / 2, y, w, h, c], post = (x, h, deep = 1.4) => [['l', [[x, 0], [x, h]], 'post'], ['l', [[x, 0], [x, -deep]], 'hid']];
const cells = (x, y, w, h, n, along) => Array.from({ length: n - 1 }, (_, i) => ['l', along ? [[x + (i + 1) * w / n, y], [x + (i + 1) * w / n, y + h]] : [[x, y + (i + 1) * h / n], [x + w, y + (i + 1) * h / n]], 'thin']);
const plan = s => ({ name: 'Plan', s }), side = (s, name = 'From the side') => ({ name, s }), end = (s, name = 'From the end') => ({ name, s });

/* ── Panels ── */
const track = n => {
  const L = T.L * n / 36, np = Math.ceil(L / P.gap - 0.01), y = P.usual, H = y + W / 2 * Math.sin(D.limit * RAD), px = i => (i - (np - 1) / 2) * P.gap;
  return { size: [L, W, H], views: [
    plan([['r', -L / 2, -W / 2, L, W, 'body'], ...cells(-L / 2, -W / 2, L, W, n, true), ['l', [[-L / 2 - 0.4, 0], [L / 2 + 0.4, 0]], 'dark'], ['d', [-L / 2, -W / 2], [L / 2, -W / 2], -1.6, m(L)], ['d', [L / 2, -W / 2], [L / 2, W / 2], -1.2, f(W)]]),
    side([ground(-L / 2 - 1, L / 2 + 1), ['r', -L / 2, y, L, 0.16, 'body'], ...Array.from({ length: np }, (_, i) => post(px(i), y)).flat(), ['d', [px(0), 0], [px(1), 0], -2.6, m(P.gap)]]),
    end([ground(-2.6, 2.6), ...post(0, y), slab(0, y, W, 0.06, D.limit, 'hid'), slab(0, y, W, 0.06, -D.limit, 'hid'), slab(0, y, W, 0.09, 0), ['c', 0, y, 0.09, 'dark'], ['d', [-2, 0], [-2, y], 0.35, m(y)], ['t', 1.5, y + 0.75, `turns ${D.limit}° each way`, 's'], ['t', 1.5, y + 0.35, `posts show ${f(P.lo)} to ${m(P.hi)}`, 's']]) ] };
};
const fixed = rows => {
  const L = T.L, w = W * rows, t = 20, a = across({ ...D, table: { ...T, rows } }, 'fixed', t), lo = 0.9, hi = lo + w * Math.sin(t * RAD), two = rows > 1, at = q => lo + (q / a + 0.5) * (hi - lo), np = Math.ceil(L / P.gap - 0.01), px = i => (i - (np - 1) / 2) * P.gap;
  return { size: [L, a, hi], views: [
    plan([['r', -L / 2, -a / 2, L, a, 'body'], ...cells(-L / 2, -a / 2, L, a, 36, true), ...cells(-L / 2, -a / 2, L, a, rows), ['d', [-L / 2, -a / 2], [L / 2, -a / 2], -1.8, m(L)], ['d', [L / 2, -a / 2], [L / 2, a / 2], -1.2, f(a)]]),
    side([ground(-L / 2 - 1, L / 2 + 1), ['r', -L / 2, lo, L, hi - lo, 'body'], ...cells(-L / 2, lo, L, hi - lo, 36, true), ...Array.from({ length: np }, (_, i) => post(px(i), lo)).flat(), ['d', [px(0), 0], [px(1), 0], -2.6, m(P.gap)]], 'From the equator'),
    end([ground(-a / 2 - 1, a / 2 + 1.6), ...(two ? [...post(-a * 0.28, at(-a * 0.28)), ...post(a * 0.28, at(a * 0.28))] : post(0, at(0))), ['p', [[-a / 2, lo], [a / 2, hi], [a / 2 - 0.03, hi + 0.09], [-a / 2 - 0.03, lo + 0.09]], 'body'], ['d', [-a / 2, 0], [-a / 2, lo], 0.45, m(lo)], ['d', [a / 2, 0], [a / 2, hi], -0.45, m(hi)], ['t', 0, hi + 0.4, `tilt ${t}°`, 'm']]) ] };
};
const ew = t => {
  const L = T.L, a = across(D, 'ew', t), top = 1.5, lo = top - W * Math.sin(t * RAD), np = Math.ceil(L / P.gap - 0.01), px = i => (i - (np - 1) / 2) * P.gap, h = a / 2;
  return { size: [L, a, top + 0.09], views: [
    plan([['r', -L / 2, -h, L, a, 'body'], ...cells(-L / 2, -h, L, a, 36, true), ['l', [[-L / 2, 0], [L / 2, 0]], 'dark'], ['d', [-L / 2, -h], [L / 2, -h], -1.8, m(L)], ['d', [L / 2, -h], [L / 2, h], -1.2, f(a)]]),
    side([ground(-L / 2 - 1, L / 2 + 1), ['r', -L / 2, lo, L, top - lo + 0.09, 'body'], ...Array.from({ length: np }, (_, i) => post(px(i), lo)).flat(), ['d', [px(0), 0], [px(1), 0], -2.6, m(P.gap)]]),
    end([ground(-h - 1, h + 1), ...post(0, top), ...post(-h + 0.35, lo + 0.06), ...post(h - 0.35, lo + 0.06), ['p', [[-h, lo], [-0.05, top], [-0.05, top + 0.09], [-h, lo + 0.09]], 'body'], ['p', [[h, lo], [0.05, top], [0.05, top + 0.09], [h, lo + 0.09]], 'body'], ['d', [-h, 0], [-h, lo], 0.45, m(lo)], ['d', [h, 0], [h, top], -0.45, m(top)], ['t', -h / 2, top + 0.35, `tilt ${t}°`, 'm'], ['t', h / 2, top + 0.35, `tilt ${t}°`, 'm']]) ] };
};
const block = (rows, per) => {
  const p = 8.5, L = T.L, g = J.roads.gap, w = (rows - 1) * p + W, l = per * L + (per - 1) * g, x = i => (i - (rows - 1) / 2) * p, y = k => (k - (per - 1) / 2) * (L + g), n = Math.min(rows, 5), q = i => (i - (n - 1) / 2) * p;
  return { size: [l, w, P.usual + W / 2 * Math.sin(D.limit * RAD)], views: [
    plan([...Array.from({ length: rows * per }, (_, i) => { const r = Math.floor(i / per), k = i % per; return [['r', y(k) - L / 2, x(r) - W / 2, L, W, 'body'], ['l', [[y(k) - L / 2, x(r)], [y(k) + L / 2, x(r)]], 'thin']]; }).flat(), ['d', [y(0) - L / 2, x(0) - W / 2], [y(0) + L / 2, x(0) - W / 2], -5, m(L)], ['d', [l / 2, x(0)], [l / 2, x(1)], -3, m(p)], ...(per > 1 ? [['d', [y(0) + L / 2, x(0) - W / 2], [y(1) - L / 2, x(0) - W / 2], -5, m(g, 1)]] : [])]),
    end([ground(q(0) - 3, q(n - 1) + 3), ...Array.from({ length: n }, (_, i) => [...post(q(i), P.usual, 1), slab(q(i), P.usual, W, 0.14, 35)]).flat(), ['d', [q(0), 0], [q(1), 0], -1.9, m(p)]], n < rows ? 'From the end, the first five rows' : 'From the end') ] };
};

/* ── Inverters ── */
const skid = (l, w, units, note) => {
  const H = Math.max(...units.map(u => u[3])) + 0.12; let y = -units.reduce((s, u) => s + u[1], 0) / 2 - (units.length - 1) * 0.2; const at = units.map(u => { const c = y + u[1] / 2; y += u[1] + 0.4; return c; }), top = l / 2;
  return { size: [l, w, H], views: [
    plan([['r', -l / 2, -w / 2, l, w, 'pad'], ...units.map((u, i) => ['r', at[i] - u[1] / 2, -u[2] / 2, u[1], u[2], 'box']), ...units.map((u, i) => ['t', at[i], u[2] / 2 + 0.9, u[0], 'm', i % 2]), ['d', [-l / 2, -w / 2], [l / 2, -w / 2], -2, m(l, 1)], ['d', [top, -w / 2], [top, w / 2], -1.6, m(w, 1)]]),
    side([ground(-l / 2 - 2, l / 2 + 2), ['r', -l / 2, 0, l, 0.12, 'pad'], ...units.map((u, i) => ['r', at[i] - u[1] / 2, 0.12, u[1], u[3], 'box']), ['d', [at[0] - units[0][1] / 2, 0], [at[0] - units[0][1] / 2, H], 1.6, m(H)], ['d', [at[0] - units[0][1] / 2, 0], [at[at.length - 1] + units[units.length - 1][1] / 2, 0], -1.4, m(at[at.length - 1] + units[units.length - 1][1] / 2 - at[0] + units[0][1] / 2)]]),
    end([ground(-w / 2 - 2, w / 2 + 2), ['r', -w / 2, 0, w, 0.12, 'pad'], box(0, 0.12, units[0][2], units[0][3]), ['d', [-units[0][2] / 2, 0], [units[0][2] / 2, 0], -1.4, m(units[0][2])]]) ], note };
};
const station = mw => mw < 4 ? skid(20, 12, [['Inverter', 3, 2.5, 2.7], ['Transformer', 2.4, 2.2, 2], ['Switchgear', 2, 2.4, 2.4]]) : skid(K.padL, K.padW, [['Inverter', 6.1, 2.5, 2.7], ['Transformer', 3.2, 2.4, 2.3], ['Switchgear', 2, 2.4, 2.4]]);
const transformer = mva => mva < 4 ? skid(20, 12, [['Transformer', 2.4, 2.2, 2], ['Switchgear', 2.4, 2.4, 2.5]]) : skid(K.padL, K.padW, [['Transformer', 3, 2.4, 2.3], ['Switchgear', 2.6, 2.4, 2.5]]);
const string = kw => {
  const [w, d, h] = kw < 200 ? [0.9, 0.34, 0.65] : kw < 300 ? [1, 0.36, 0.7] : [1.1, 0.37, 0.85], y = 0.7, fan = [['c', -w / 4, y + h / 2, 0.09, 'thin'], ['c', w / 4, y + h / 2, 0.09, 'thin']];
  return { size: [w, d, y + h], views: [
    plan([['r', -w / 2, -d / 2, w, d, 'box'], ['r', -0.06, d / 2, 0.12, 0.1, 'dark'], ['d', [-w / 2, -d / 2], [w / 2, -d / 2], -0.2, m(w)], ['d', [w / 2, -d / 2], [w / 2, d / 2], -0.16, m(d)]]),
    side([ground(-1, 1), ...post(-w / 3, y + h * 0.7, 0.45), ...post(w / 3, y + h * 0.7, 0.45), box(0, y, w, h), ...fan, ['d', [-w / 2, 0], [-w / 2, y], 0.2, m(y)], ['d', [w / 2, 0], [w / 2, y + h], -0.2, m(y + h)]], 'From the front'),
    end([ground(-0.7, 0.7), ...post(0.1, y + h * 0.7, 0.45), box(-d / 2 + 0.05, y, d, h)], 'From the side') ] };
};

/* ── Batteries ── */
const battery = mwh => {
  const [l, w] = batterySize(mwh), n = Math.max(1, Math.round(w / 3.4)), x = i => -w / 2 + (i + 0.5) * w / n;
  return { size: [l, w, 3.02], views: [
    plan([['r', -w / 2, -l / 2, w, l, 'pad'], ...Array.from({ length: n }, (_, i) => ['r', x(i) - 1.2, -6.1, 2.4, 12.2, 'box']), ['d', [-w / 2, -l / 2], [w / 2, -l / 2], -1.6, m(w, 1)], ['d', [w / 2, -l / 2], [w / 2, l / 2], -1.4, m(l, 1)]]),
    end([ground(-w / 2 - 1.5, w / 2 + 1.5), ['r', -w / 2, 0, w, 0.12, 'pad'], ...Array.from({ length: n }, (_, i) => box(x(i), 0.12, 2.4, 2.9)), ['d', [w / 2 + 0.3, 0], [w / 2 + 0.3, 3.02], -0.6, m(3.02)]]),
    side([ground(-8, 8), ['r', -l / 2, 0, l, 0.12, 'pad'], box(0, 0.12, 12.2, 2.9), ...cells(-6.1, 0.12, 12.2, 2.9, 5, true), ['d', [-6.1, 0], [6.1, 0], -1.3, m(12.2)]]) ] };
};
const yard = mwh => {
  const [w, l] = yardSize(mwh), nx = Math.max(1, Math.floor((w - 4) / 8)), ny = Math.max(1, Math.floor((l - 4) / 5)), gx = i => -w / 2 + 2 + (i + 0.5) * (w - 4) / nx, gy = j => -l / 2 + 2 + (j + 0.5) * (l - 4) / ny, inv = (i, j) => (i * ny + j) % 6 === 5;
  return { size: [w, l, 2.95], views: [
    plan([['r', -w / 2, -l / 2, w, l, 'pad'], ...Array.from({ length: nx * ny }, (_, q) => { const i = Math.floor(q / ny), j = q % ny; return ['r', gx(i) - 3, gy(j) - 1.2, 6, 2.4, inv(i, j) ? 'dark' : 'box']; }), ['d', [-w / 2, -l / 2], [w / 2, -l / 2], -l * 0.09, m(w, 0)], ['d', [w / 2, -l / 2], [w / 2, l / 2], -w * 0.05, m(l, 0)]]),
    side([ground(-w / 2 - 2, w / 2 + 2), ['r', -w / 2, 0, w, 0.15, 'pad'], ...Array.from({ length: nx }, (_, i) => box(gx(i), 0.15, 6, 2.8)), ['d', [gx(0) - 3, 0], [gx(0) + 3, 0], -w * 0.05, m(6)], ['d', [w / 2, 0], [w / 2, 2.95], -w * 0.03, m(2.95)]]) ] };
};

/* ── Grid, cables and site ── */
const gantry = (x, h) => [['l', [[x, 0], [x, h]], 'post'], ['l', [[x - 0.9, h * 0.94], [x + 0.9, h * 0.94]], 'dark'], ['l', [[x - 0.7, h * 0.94], [x - 0.7, h * 0.84]], 'thin'], ['l', [[x + 0.7, h * 0.94], [x + 0.7, h * 0.84]], 'thin']];
const grid = (w, l) => ({ size: [w, l, 12], views: [
  plan([['r', -w / 2, -l / 2, w, l, 'pad'], ['r', -w * 0.36, -l * 0.3, w * 0.24, l * 0.3, 'box'], ['r', w * 0.03, -2, 5, 4, 'dark'], ...[0.3, 0.4].map(k => ['l', [[w * k, -l * 0.31], [w * k, l * 0.31]], 'dark']), ...[-1, 0, 1].map(i => ['l', [[w * 0.03 + 5, i * 1.2], [w * 0.3, i * l * 0.3 * 0.6], [w * 0.5, i * l * 0.3 * 0.6]], 'wire']), ['t', -w * 0.24, l * 0.04, 'Control building', 'm'], ['t', w * 0.07, l * 0.14, 'Transformer', 'm', 1], ['t', w * 0.35, l * 0.36, 'Gantries', 'm'], ['d', [-w / 2, -l / 2], [w / 2, -l / 2], -l * 0.09, m(w, 0)], ['d', [w / 2, -l / 2], [w / 2, l / 2], -w * 0.05, m(l, 0)]]),
  side([ground(-w / 2 - 3, w / 2 + 3), ['r', -w / 2, 0, w, 0.2, 'pad'], ['r', -w * 0.35, 0.2, w * 0.22, 3.6, 'box'], ['r', w * 0.03, 0.2, 5, 4.2, 'box'], ...gantry(w * 0.3, 9.2), ...gantry(w * 0.4, 12), ['l', [[w * 0.03 + 2.5, 5], [w * 0.3, 7.7], [w * 0.4, 10.1], [w * 0.5 + 3, 10.6]], 'wire'], ['d', [w * 0.4, 0], [w * 0.4, 12], -w * 0.07, m(12, 0)]]) ] });
const switching = (w, l) => ({ size: [w, l, 3.35], views: [
  plan([['r', -w / 2, -l / 2, w, l, 'pad'], ['r', -w * 0.35, -l * 0.3, w * 0.7, l * 0.6, 'box'], ...Array.from({ length: 6 }, (_, i) => ['r', -w * 0.29 + i * w * 0.1, -l * 0.12, w * 0.08, l * 0.24, 'pale']), ['t', 0, l * 0.36, 'Switchgear room', 'm'], ['d', [-w / 2, -l / 2], [w / 2, -l / 2], -l * 0.11, m(w, 0)], ['d', [w / 2, -l / 2], [w / 2, l / 2], -w * 0.05, m(l, 0)]]),
  side([ground(-w / 2 - 2, w / 2 + 2), ['r', -w / 2, 0, w, 0.15, 'pad'], ['r', -w * 0.35, 0.15, w * 0.7, 3.2, 'box'], ['r', -w * 0.31, 0.15, 1.6, 2.3, 'pale'], ['d', [w * 0.35, 0], [w * 0.35, 3.35], -w * 0.05, m(3.35)], ['d', [-w * 0.35, 0], [w * 0.35, 0], -w * 0.07, m(w * 0.7, 1)]]) ] });
const cable = n => {
  const w = 0.15 + 0.3 * n, d = 0.9, od = 0.045, at = i => (i - (n - 1) / 2) * 0.3, r = od / 2;
  return { size: [w, d, od], dims: `${m(w)} wide × ${m(d)} deep`, views: [
    { name: 'Across the trench', s: [ground(-w / 2 - 0.55, w / 2 + 0.75), ['p', [[-w / 2, 0], [-w / 2, -d], [w / 2, -d], [w / 2, 0]], 'soil'], ['r', -w / 2, -d, w, 0.3, 'pale'], ...Array.from({ length: n }, (_, i) => [[-r, -d + 0.1 + r], [r, -d + 0.1 + r], [0, -d + 0.1 + r + od * 0.87]].map(q => ['c', at(i) + q[0], q[1], r, 'dark'])).flat(), ['l', [[-w / 2 + 0.05, -0.35], [w / 2 - 0.05, -0.35]], 'wire'], ['t', w / 2 + 0.07, -0.37, 'warning tape', 's'], ['t', w / 2 + 0.07, -0.72, 'sand', 's'], ['d', [-w / 2, -d], [-w / 2, 0], 0.18, m(d)], ['d', [-w / 2, -d], [w / 2, -d], -0.16, m(w)]] },
    { name: 'Along it', s: [ground(-5, 5), ['l', [[-5, -d], [5, -d]], 'hid'], ['l', [[-5, -d + 0.12], [5, -d + 0.12]], 'dark'], ['l', [[-5, -0.35], [5, -0.35]], 'wire']] }] };
};
const road = w => ({ size: [w, 0.2, 0.2], dims: `${m(w, 1)} wide, 0.20 m of gravel`, views: [
  { name: 'Across the road', s: [['l', [[-w / 2 - 3, 0], [-w / 2 - 0.8, 0]], 'ground'], ['l', [[w / 2 + 0.8, 0], [w / 2 + 3, 0]], 'ground'], ['p', [[-w / 2 - 0.8, 0], [-w / 2, 0.1], [0, 0.1 + 0.03 * w / 2], [w / 2, 0.1], [w / 2 + 0.8, 0], [w / 2, -0.1], [-w / 2, -0.1]], 'soil'], ['l', [[-w / 2, 0.1], [0, 0.1 + 0.03 * w / 2], [w / 2, 0.1]], 'dark'], ['d', [-w / 2, 0], [w / 2, 0], -0.75, m(w)], ['t', 0, 0.55, 'falls 3% to each side', 'm']] },
  plan([['r', -14, -w / 2, 28, w, 'pad'], ['l', [[-14, 0], [14, 0]], 'thin'], ['d', [14, -w / 2], [14, w / 2], -1, m(w)]]) ] });
const fence = h => {
  const g = 6, bay = 3, xs = [-12, -9, -6, -3, 3, 6, 9, 12], mesh = (a, b) => Array.from({ length: Math.round((b - a) / 0.5) - 1 }, (_, i) => ['l', [[a + (i + 1) * 0.5, 0.05], [a + (i + 1) * 0.5, h - 0.3]], 'thin']);
  return { size: [24, 0.06, h], dims: `${m(h)} high, posts ${m(bay, 1)} apart, a ${m(g, 1)} gate`, views: [
    side([ground(-13, 13), ...xs.map(x => post(x, h, 0.7)).flat(), ...[[-12, -3], [3, 12]].flatMap(([a, b]) => [...mesh(a, b), ['l', [[a, h - 0.3], [b, h - 0.3]], 'dark'], ['l', [[a, h - 0.1], [b, h - 0.1]], 'thin'], ['l', [[a, h], [b, h]], 'thin'], ['l', [[a, 0.05], [b, 0.05]], 'dark']]), ...[[-2.95, -0.05], [0.05, 2.95]].flatMap(([a, b]) => [['r', a, 0.15, b - a, h - 0.35, 'pale'], ['l', [[a, 0.15], [b, h - 0.2]], 'thin']]), ['d', [-3, 0], [3, 0], -1.3, m(g)], ['d', [6, 0], [9, 0], -1.3, m(bay)], ['d', [12, 0], [12, h], -0.7, m(h)]]),
    plan([['l', [[-12, 0], [-3, 0]], 'dark'], ['l', [[3, 0], [12, 0]], 'dark'], ...xs.map(x => ['c', x, 0, 0.12, 'dark']), ['l', [[-3, 0], [-3, 3]], 'body'], ['l', [[3, 0], [3, 3]], 'body'], ['l', Array.from({ length: 13 }, (_, i) => [-3 + 3 * Math.sin(i * 7.5 * RAD), 3 * Math.cos(i * 7.5 * RAD)]), 'hid'], ['l', Array.from({ length: 13 }, (_, i) => [3 - 3 * Math.sin(i * 7.5 * RAD), 3 * Math.cos(i * 7.5 * RAD)]), 'hid']]) ] };
};
const weather = h => ({ size: [10, 10, h], views: [
  side([ground(-6, 6), ...post(0, h, 0.6), ['l', [[-1.2, h - 0.4], [1.2, h - 0.4]], 'dark'], ['c', -1.2, h - 0.2, 0.14, 'body'], ['l', [[1.2, h - 0.4], [1.2, h - 0.1], [1.55, h - 0.1]], 'dark'], ['r', 0.1, 1.4, 0.5, 0.6, 'box'], ['l', [[-3, 0], [-3, 1.6]], 'post'], ['l', [[-3.5, 1.6], [-2.5, 1.6]], 'dark'], ['c', -3.3, 1.7, 0.1, 'body'], ['c', -2.7, 1.7, 0.1, 'body'], ['t', -3, 2.1, 'sunlight', 'm'], ['t', 1.7, h - 0.3, 'wind', 's'], ['d', [3, 0], [3, h], -0.6, m(h, 0)]]),
  plan([['r', -5, -5, 10, 10, 'pad'], ['c', 0, 0, 0.25, 'dark'], ['l', [[-1.2, 0], [1.2, 0]], 'dark'], ['r', 0.1, -0.7, 0.5, 0.4, 'box'], ['c', -3, 0, 0.2, 'body'], ['l', [[-3.5, 0], [-2.5, 0]], 'dark'], ['d', [-5, -5], [5, -5], -0.9, m(10, 0)], ['d', [5, -5], [5, 5], -0.7, m(10, 0)]]) ] });

/* What the reader picks before taking a drawing, and what it draws. The first is the tool's own default. */
export const PICKS = {
  track: ['Panels on a table', [36, 18, 54, 72].map(n => [n, `${n} one-sided panels, ${f(T.kW * n / 36, T.kW * n / 36 % 1 ? 1 : 0)} kW`, () => track(n)])],
  fixed: ['Rows of panels', [1, 2, 3, 4].map(n => [n, `${n} ${n > 1 ? 'rows' : 'row'} of 36, ${T.kW * n} kW`, () => fixed(n)])],
  ew: ['Tilt of the two sides', [10, 5, 15].map(t => [t, `${t}°, 72 panels, ${2 * T.kW} kW`, () => ew(t)])],
  block: ['Tables in the block', [[10, 2], [5, 1], [20, 2]].map(([r, p]) => [`${r}x${p}`, `${r} rows of ${p}, ${f(r * p * T.kW / 1000)} MW`, () => block(r, p)])],
  station: ['Rating', [5, 2.5].map(v => [v, `${v} MW`, () => station(v)])],
  string: ['Rating', [250, 125, 350].map(v => [v, `${v} kW`, () => string(v)])],
  transformer: ['Rating', [5, 2.5].map(v => [v, `${v} MVA`, () => transformer(v)])],
  battery: ['Energy', [20, 10, 40].map(v => [v, `${v} MWh`, () => battery(v)])],
  yard: ['Energy', [100, 200, 400].map(v => [v, `${v} MWh`, () => yard(v)])],
  grid: ['Pad', [[60, 40], [80, 50], [100, 70]].map(([w, l]) => [w, `${w} × ${l} m`, () => grid(w, l)])],
  switching: ['Pad', [[20, 12], [30, 16]].map(([w, l]) => [w, `${w} × ${l} m`, () => switching(w, l)])],
  cable: ['Circuits in the trench', [1, 2, 3].map(n => [n, n === 1 ? 'One circuit' : `${n === 2 ? 'Two' : 'Three'} circuits`, () => cable(n)])],
  road: ['Width', [5, 4, 6].map(v => [v, `${v} m`, () => road(v)])],
  fence: ['Height', [2.1, 1.8, 2.4].map(v => [v, `${f(v, 1)} m`, () => fence(v)])],
  weather: ['Mast', [10, 3].map(v => [v, `${v} m`, () => weather(v)])]
};
export const drawingOf = (kind, v) => { const l = PICKS[kind][1], q = l.find(o => String(o[0]) === String(v)) || l[0]; return { ...q[2](), pick: q[1] }; };
export const sizeText = o => o.dims || `${f(o.size[0])} × ${f(o.size[1])} × ${m(o.size[2])}`;

/* ── The picture ── */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const reach = s => { const b = [Infinity, Infinity, -Infinity, -Infinity], hit = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }; for (const q of s) { if (q[0] === 'r') { hit(q[1], q[2]); hit(q[1] + q[3], q[2] + q[4]); } else if (q[0] === 'c') { hit(q[1] - q[3], q[2] - q[3]); hit(q[1] + q[3], q[2] + q[3]); } else if (q[0] === 'l' || q[0] === 'p') q[1].forEach(p => hit(...p)); else if (q[0] === 'd') { const [x, y] = off(q); for (const p of [q[1], q[2]]) hit(p[0] + x, p[1] + y); } } return b; };
const off = q => { const dx = q[2][0] - q[1][0], dy = q[2][1] - q[1][1], L = Math.hypot(dx, dy) || 1; return [-dy / L * q[3], dx / L * q[3]]; };
/* One view at `k` pixels a metre, its top left corner at (ox, oy). */
export function paint(s, b, k, ox, oy) {
  const n = v => +v.toFixed(1), X = x => n(ox + (x - b[0]) * k), Y = y => n(oy + (b[3] - y) * k), pts = l => l.map(p => `${X(p[0])},${Y(p[1])}`).join(' '), o = [];
  for (const q of s) {
    if (q[0] === 'r') o.push(`<rect class="o-${q[5]}" x="${X(q[1])}" y="${Y(q[2] + q[4])}" width="${n(q[3] * k)}" height="${n(Math.max(q[4] * k, 1.5))}"/>`);
    else if (q[0] === 'c') o.push(`<circle class="o-${q[4]}" cx="${X(q[1])}" cy="${Y(q[2])}" r="${n(Math.max(q[3] * k, 1.6))}"/>`);
    else if (q[0] === 'l') o.push(`<polyline class="o-${q[2]}" points="${pts(q[1])}"/>`); else if (q[0] === 'p') o.push(`<polygon class="o-${q[2]}" points="${pts(q[1])}"/>`);
    else if (q[0] === 't') o.push(`<text class="o-t${q[6] ? ' is-hi' : ''}" x="${X(q[1])}" y="${n(Y(q[2]) - (q[5] ? 15 : 0))}" text-anchor="${{ m: 'middle', e: 'end' }[q[4]] || 'start'}">${esc(q[3])}</text>`);
    else if (q[0] === 'd') {
      const [x, y] = off(q), a = [q[1][0] + x, q[1][1] + y], c = [q[2][0] + x, q[2][1] + y], up = Math.abs(a[0] - c[0]) < 1e-6, mx = (X(a[0]) + X(c[0])) / 2, my = (Y(a[1]) + Y(c[1])) / 2, tick = p => up ? `M${n(X(p[0]) - 4)} ${Y(p[1])}h8` : `M${X(p[0])} ${n(Y(p[1]) - 4)}v8`, right = up && x > 0;
      o.push(`<path class="o-d" d="M${X(a[0])} ${Y(a[1])}L${X(c[0])} ${Y(c[1])}${tick(a)}${tick(c)}"/><text class="o-n" x="${n(up ? mx + (right ? 8 : -8) : mx)}" y="${n(up ? my + 4.5 : my + 17)}" text-anchor="${up ? (right ? 'start' : 'end') : 'middle'}">${esc(q[4])}</text>`);
    }
  }
  return o.join('');
}
/* Every view of a part, one under the other, small ones side by side. */
export function picture(o, wide = 760) {
  const pad = [58, 34], out = []; let x = 0, y = 0, tall = 0;
  o.views.forEach(v => { const b = reach(v.s), w = b[2] - b[0], h = b[3] - b[1], k = Math.min((wide - 2 * pad[0]) / w, 210 / h, w < 8 ? 78 : 1e9, w < 2.6 ? 240 : 1e9), W1 = w * k + 2 * pad[0], H1 = h * k + 2 * pad[1]; if (x && x + W1 > wide) { y += tall; x = 0; tall = 0; } out.push(`<g><text class="o-h" x="${+(x + 14).toFixed(1)}" y="${+(y + 18).toFixed(1)}">${esc(v.name)}</text>${paint(v.s, b, k, x + pad[0], y + pad[1])}</g>`); x += W1; tall = Math.max(tall, H1); });
  return { w: wide, h: Math.round(y + tall), inner: out.join('') };
}
/* ── The DXF: the same views at 1:1 in metres, side by side ── */
const LAYER = { body: 'OUTLINE', pale: 'DETAIL', box: 'OUTLINE', pad: 'PAD', thin: 'DETAIL', dark: 'OUTLINE', post: 'STRUCTURE', hid: 'HIDDEN', ground: 'GROUND', soil: 'GROUND', wire: 'DETAIL' };
export function drawingDxf(o, title) {
  const d = new Dxf(0, 0); for (const [n, c, h] of [['OUTLINE', 5], ['DETAIL', 8], ['STRUCTURE', 7], ['PAD', 9], ['GROUND', 30], ['HIDDEN', 8, true], ['DIMENSIONS', 1], ['TEXT', 7]]) d.layer(n, c, h);
  let x = 0; const big = Math.max(...o.views.map(v => { const b = reach(v.s); return Math.max(b[2] - b[0], b[3] - b[1]); })), h = Math.max(0.05, big / 90);
  for (const v of o.views) {
    const b = reach(v.s), X = q => q - b[0] + x, at = p => [X(p[0]), p[1]];
    for (const q of v.s) {
      if (q[0] === 'r') d.poly(LAYER[q[5]], [[q[1], q[2]], [q[1] + q[3], q[2]], [q[1] + q[3], q[2] + q[4]], [q[1], q[2] + q[4]]].map(at), true); else if (q[0] === 'c') d.circle(LAYER[q[4]], X(q[1]), q[2], q[3]);
      else if (q[0] === 'l' || q[0] === 'p') d.poly(LAYER[q[2]], q[1].map(at), q[0] === 'p'); else if (q[0] === 't') d.text('TEXT', q[3], X(q[1]), q[2], h, 0, true);
      else if (q[0] === 'd') { const [dx, dy] = off(q), a = [q[1][0] + dx, q[1][1] + dy], c = [q[2][0] + dx, q[2][1] + dy], up = Math.abs(a[0] - c[0]) < 1e-6; d.poly('DIMENSIONS', [at(a), at(c)]); for (const p of [a, c]) d.poly('DIMENSIONS', (up ? [[p[0] - h / 2, p[1]], [p[0] + h / 2, p[1]]] : [[p[0], p[1] - h / 2], [p[0], p[1] + h / 2]]).map(at)); d.text('DIMENSIONS', q[4], X((a[0] + c[0]) / 2) + (up ? h : 0), (a[1] + c[1]) / 2 + (up ? 0 : h * 0.9), h, up ? 90 : 0, true); }
    }
    d.text('TEXT', v.name, X((b[0] + b[2]) / 2), b[3] + h * 3, h * 1.3, 0, true); x += b[2] - b[0] + big * 0.12 + h * 8;
  }
  d.text('TEXT', `${title}, ${o.pick}. Metres, 1:1. Typical outline: check it against the maker's drawing.`, 0, Math.min(...o.views.map(v => reach(v.s)[1])) - h * 4, h); return d.toString();
}
