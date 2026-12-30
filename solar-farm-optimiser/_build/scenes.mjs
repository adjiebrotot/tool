/* Where each part stands: a small plan and a side view of a farm, to scale, the part itself in green. Shapes are the
 * ones of components/outline.js, metres, y up. hi is a green area, hil a green line. */
import { paint, reach } from '../components/outline.js';
import { batterySize, yardSize } from '../sf-layout.js';
const RAD = Math.PI / 180, W = 2.38, rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const slab = (x, y, w, t, a, c) => ['p', [[-w / 2, 0], [w / 2, 0], [w / 2, t], [-w / 2, t]].map(q => rot(q[0], q[1], a * RAD)).map(q => [q[0] + x, q[1] + y]), c], post = (x, h, c = 'post') => ['l', [[x, -0.35], [x, h]], c], ground = (a, b) => ['l', [[a, 0], [b, 0]], 'ground'];

/* ── From the side ── */
const tracker = (x, hi) => [post(x, 1.7), slab(x, 1.62, W, 0.18, 35, hi ? 'hi' : 'panel'), ['c', x, 1.75, 0.13, 'pin']];
const fixedT = (x, hi) => [post(x, 1.3), slab(x, 1.24, W, 0.16, 20, hi ? 'hi' : 'panel')];
const roof = (x, hi) => [post(x, 1.45), post(x - 2.1, 1.1), post(x + 2.1, 1.1), slab(x - 1.2, 1.26, W, 0.14, 10, hi ? 'hi' : 'panel'), slab(x + 1.2, 1.26, W, 0.14, -10, hi ? 'hi' : 'panel')];
const cabin = (x, hi) => [['r', x - 1.6, 0, 3.2, 2.7, hi ? 'hi' : 'box'], ['l', [[x - 0.5, 0], [x - 0.5, 2.7]], hi ? 'hil' : 'dark'], ['l', [[x + 0.6, 0], [x + 0.6, 2.7]], hi ? 'hil' : 'dark']];
const boxes = (x, n, hi, w = 2.4, h = 2.9) => Array.from({ length: n }, (_, i) => ['r', x + (i - (n - 1) / 2) * (w + 1) - w / 2, 0, w, h, hi ? 'hi' : 'box']);
const gantry = (x, h, hi) => [['l', [[x, 0], [x, h]], hi ? 'hil' : 'post'], ['l', [[x - 1.3, h - 0.7], [x + 1.3, h - 0.7]], hi ? 'hil' : 'dark']];
const sub = (x, hi) => [['r', x - 10, 0, 6, 3.4, hi ? 'hi' : 'box'], ['r', x - 1.5, 0, 4, 3.6, hi ? 'hi' : 'box'], ...gantry(x + 7, 8, hi), ...gantry(x + 12, 10, hi), ['l', [[x + 0.5, 3.9], [x + 7, 7.2], [x + 12, 9.2], [x + 19, 9.6]], 'wire']];
const word = (x, y, t, hi) => ['t', x, y, t, 'm', 0, hi], row = (f, xs, hi) => xs.flatMap(x => f(x, x === hi));
const T8 = [-25.5, -17, -8.5, 0, 8.5], S = (a, b, ...s) => [ground(a, b), ...s.flat()];
export const PLACE = {
  track: S(-32, 34, row(tracker, T8, -8.5), cabin(17), tracker(25.5), [word(-8.5, 3.9, 'Tracker table', 1), word(17, 3.5, 'Inverter station')]),
  fixed: S(-24, 28, row(fixedT, [-18.4, -13.8, -9.2, -4.6, 0, 4.6], -4.6), cabin(12), fixedT(19.4), [word(-4.6, 3.2, 'Fixed table', 1), word(12, 3.4, 'Inverter station')]),
  ew: S(-29, 33, row(roof, [-23.8, -17, -10.2, -3.4, 3.4], -10.2), cabin(12.5), roof(21), roof(27.8), [word(-10.2, 2.7, 'East-west table', 1), word(12.5, 3.4, 'Inverter station')]),
  block: S(-34, 38, tracker(-29), [-17, -8.5, 0, 8.5, 17].flatMap(x => tracker(x, 1)), tracker(27), tracker(35.5), [word(0, 4, 'Block of tables', 1)]),
  station: S(-34, 34, row(tracker, [-25.5, -17, -8.5]), cabin(0, 1), row(tracker, [8.5, 17, 25.5]), [word(0, 3.5, 'Central inverter station', 1)]),
  string: S(-14, 14, tracker(-8.5), tracker(0), tracker(8.5), [post(0.95, 1.3), ['r', 0.5, 0.55, 1, 0.72, 'hi'], word(1.2, 3.5, 'String inverter', 1)]),
  transformer: S(-34, 34, row(tracker, [-25.5, -17, -8.5]), [['r', -1.3, 0, 2.6, 2.5, 'hi'], ['r', 1.7, 0, 2.4, 2.4, 'hi']], row(tracker, [8.5, 17, 25.5]), [word(1.2, 3.4, 'Transformer station', 1)]),
  battery: S(-30, 36, row(tracker, [-25.5, -17, -8.5]), cabin(-1), boxes(8, 3, 1), row(tracker, [17, 25.5, 34]), [word(-1, 3.5, 'Inverter station'), word(8, 3.7, 'Battery', 1)]),
  yard: S(-42, 34, row(tracker, [-38, -29.5]), boxes(-11, 4, 1, 6, 2.8), sub(15), [word(-11, 3.7, 'Battery yard', 1), word(13, 4.7, 'Grid connection')]),
  grid: S(-36, 32, row(tracker, [-32, -23.5, -15]), sub(12, 1), [word(6, 4.6, 'Grid connection', 1)]),
  switching: S(-34, 36, row(tracker, [-29, -20.5, -12]), [['r', -5, 0, 10, 3.3, 'hi'], ...[-9, -7, 7, 9].map(x => ['l', [[x, -0.9], [x < 0 ? -3 : 3, -0.9], [x < 0 ? -3 : 3, 0]], 'wire'])], row(tracker, [13.5, 22, 30.5]), [word(0, 4, 'Switching station', 1)]),
  cable: S(-16, 16, row(tracker, [-12.75, -4.25, 4.25, 12.75]), [['p', [[-0.4, 0], [-0.4, -1], [0.4, -1], [0.4, 0]], 'soil'], ['c', -0.13, -0.8, 0.13, 'hi'], ['c', 0.13, -0.8, 0.13, 'hi'], ['c', 0, -0.58, 0.13, 'hi'], word(0, -1.75, 'Medium voltage cable', 1)]),
  road: S(-22, 22, row(tracker, [-17.5, -9]), [['p', [[-3.2, 0], [-2.5, 0.22], [2.5, 0.22], [3.2, 0]], 'hi'], ['r', -1.25, 0.6, 2.5, 2.5, 'pale'], ['c', -0.85, 0.5, 0.3, 'dark'], ['c', 0.85, 0.5, 0.3, 'dark'], word(0, 3.7, 'Access road', 1)], row(tracker, [9, 17.5])),
  fence: S(-10, 34, [['l', [[-6, -0.3], [-6, 1.1]], 'hid'], ['l', [[-3, -0.35], [-3, 2.1]], 'hil'], ['l', [[-3, 2.1], [-3.35, 2.4]], 'hil'], word(-6.4, 1.6, 'Boundary'), word(-1.6, 3, 'Fence', 1)], row(tracker, [10.2, 18.7, 27.2])),
  weather: S(-34, 34, row(tracker, [-29, -20.5, -12]), [['l', [[0, 0], [0, 10]], 'hil'], ['l', [[-1.4, 9.5], [1.4, 9.5]], 'hil'], ['c', -1.4, 9.8, 0.25, 'hi'], ['l', [[-4, 0], [-4, 1.7]], 'hil'], ['l', [[-4.7, 1.7], [-3.3, 1.7]], 'hil'], word(6.5, 8.5, 'Weather station', 1)], row(tracker, [12, 20.5, 29]))
};

/* ── On the plan ── */
const L = 41, col = (x, y = 0, hi, w = W, l = L) => ['r', x - w / 2, y - l / 2, w, l, hi ? 'hi' : 'body'], cols = (xs, ys = [0], skip = () => 0) => xs.flatMap(x => ys.filter(y => !skip(x, y)).map(y => col(x, y))), X = n => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * 8.5), two = [-22.5, 22.5];
const station = (x, y, hi, l = 28, w = 16) => [['r', x - w / 2, y - l / 2, w, l, hi ? 'hi' : 'pad'], ['r', x - 1.4, y - 5, 2.8, 10, hi ? 'hi' : 'box']];
const yard = yardSize(100), bat = batterySize(20);
export const ONPLAN = {
  track: [...cols([-17, -8.5, 8.5, 17]), col(0, 0, 1)],
  fixed: [-9.2, -4.6, 0, 4.6, 9.2].map(y => ['r', -L / 2, y - 1.12, L, 2.24, y ? 'body' : 'hi']),
  ew: [-13.6, -6.8, 0, 6.8, 13.6].flatMap(x => [col(x, 0, !x, 4.79), ['l', [[x, -L / 2], [x, L / 2]], x ? 'thin' : 'hil']]),
  block: X(10).flatMap(x => two.map(y => col(x, y, 1))),
  station: [...cols(X(7), two, (x, y) => Math.abs(x) < 9 && y > 0), ...station(0, 22.5, 1)],
  string: [...cols([-8.5, 0, 8.5]), ...[-8.5, 8.5].map(x => ['r', x - 1, -24.2, 2, 1.8, 'box']), ['r', -1.4, -24.6, 2.8, 2.4, 'hi']],
  transformer: [...cols(X(7), two, (x, y) => Math.abs(x) < 9 && y > 0), ...station(0, 22.5, 1)],
  battery: [...cols(X(8), two, (x, y) => x > -14 && x < 22 && y > 0), ...station(-4, 22.5), ['r', 7, 22.5 - bat[0] / 2, bat[1], bat[0], 'hi'], ...[0, 1, 2].map(i => ['r', 7.6 + i * 3.2, 22.5 - 6.1, 2.4, 12.2, 'hi'])],
  yard: [['r', -52, -yard[1] / 2, yard[0], yard[1], 'hi'], ...Array.from({ length: 20 }, (_, i) => ['r', -49 + (i % 5) * 8.4, -12.5 + Math.floor(i / 5) * 7, 6, 2.6, 'hi']), ['r', 0, -20, 60, 40, 'pad'], ['r', 8, -9, 14, 12, 'box'], ['l', [[48, -13], [48, 13]], 'dark'], ['l', [[53, -13], [53, 13]], 'dark']],
  grid: [...cols([-44, -35.5, -27], [0]), ['r', -18, -20, 60, 40, 'hi'], ['r', -10, -9, 14, 12, 'hi'], ['l', [[30, -13], [30, 13]], 'hil'], ['l', [[35, -13], [35, 13]], 'hil'], ['l', [[-60, -26], [-20, -26], [-20, 26], [-60, 26]], 'hid']],
  switching: [...cols(X(8), two, (x, y) => Math.abs(x) < 15 && y > 0), ['r', -10, 16.5, 20, 12, 'hi'], ...[[-6, -1], [-2, 1], [2, 1], [6, -1]].map(([x, y]) => ['l', [[x, 16.5], [x, y], [x < 0 ? -38 : 38, y]], 'wire'])],
  cable: [...cols([-21.25, -12.75, -4.25, 4.25, 12.75, 21.25], two, (x, y) => Math.abs(x) > 20 && y < 0), ['r', -26, -34, 9, 16, 'box'], ['l', [[-17, -26], [-17, 0], [0, 0], [0, 46]], 'hil']],
  road: [...cols(X(7), [-26, 26]), ['r', -30, -2.5, 60, 5, 'hi']],
  fence: [...cols([12, 20.5, 29], [0]), ['l', [[-3, -26], [-3, 26], [36, 26]], 'hid'], ['l', [[0, -26], [0, -10]], 'hil'], ['l', [[0, -4], [0, 23], [36, 23]], 'hil'], ['l', [[0, -10], [5, -7]], 'hil'], ['l', [[0, -4], [5, -7]], 'hil']],
  weather: [...cols(X(5), two, (x, y) => Math.abs(x) < 9 && y > 0), ['r', -5, 12, 10, 10, 'hi'], ['c', 0, 17, 0.9, 'hi']]
};
const draw = (s, w, h, pad) => { const b = reach(s), k = Math.min((w - 2 * pad[0]) / (b[2] - b[0]), (h - 2 * pad[1]) / (b[3] - b[1])); return paint(s, b, k, (w - (b[2] - b[0]) * k) / 2, (h - (b[3] - b[1]) * k) / 2 + (pad[2] || 0)); };
export const planOf = k => `<svg class="sfp-draw" viewBox="0 0 220 170" aria-hidden="true" focusable="false">${draw(ONPLAN[k], 220, 170, [14, 10])}</svg>`;
export function placeOf(k, words) { const s = PLACE[k], b = reach(s), top = Math.max(b[3], ...s.filter(q => q[0] === 't').map(q => q[2] + 0.6)), low = Math.min(b[1], ...s.filter(q => q[0] === 't').map(q => q[2] - 0.6)), z = 1060 / (b[2] - b[0]), H = Math.round((top - low) * z + 24); return `<svg class="sfp-draw" viewBox="0 0 1100 ${H}" role="img" aria-label="${words}">${paint(s, [b[0], low, b[2], top], z, 20, 12)}</svg>`; }
