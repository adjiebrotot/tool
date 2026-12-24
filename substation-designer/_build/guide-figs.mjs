// The small single line diagrams of the how-to guides: each shows one state of a busbar scheme,
// what is live in the accent colour, what is dead in grey dashes and what has faulted in red. Drawn
// here as inline SVG so they follow the page's theme (the colours are in guides/howto.css).
const r1 = v => Math.round(v * 10) / 10;
const line = (c, ...p) => `<path class="${c}" d="M${p.map(q => q.map(r1).join(' ')).join('L')}"/>`;
const bus = (c, x1, x2, y) => `<path class="${c} b" d="M${x1} ${y}H${x2}"/>`;
const vbar = (c, x, y1, y2) => line(c, [x, y1], [x, y2]);
const brk = (c, x, y, open) => `<rect class="${c} k${open ? ' o' : ''}" x="${x - 6}" y="${y - 6}" width="12" height="12" rx="1.5"/>`;
const arr = (c, x, y, d) => `<path class="${c} a" d="M${x} ${y}l-5 ${-9 * d}h10z"/>`;                        // d: 1 down, -1 up
const arrR = (c, x, y) => `<path class="${c} a" d="M${x} ${y}l-9 -5v10z"/>`;
const tx = (c, x, y) => `<circle class="${c}" cx="${x}" cy="${y - 5}" r="8"/><circle class="${c}" cx="${x}" cy="${y + 5}" r="8"/>`;
const t = (x, y, s, a = 'middle', c = '') => `<text x="${x}" y="${y}" text-anchor="${a}"${c ? ` class="${c}"` : ''}>${s}</text>`;
const fault = (x, y) => `<path class="z" d="M${x + 3} ${y - 17}l-9 17h7l-4 15 12 -19h-7l5 -13z"/>`;
const dot = (c, x, y) => `<circle class="${c} a" cx="${x}" cy="${y}" r="2.6"/>`;
const svg = (h, alt, ...p) => `<svg class="ht-sld" viewBox="0 0 320 ${h}" role="img" aria-label="${alt}">${p.flat().join('')}</svg>`;
// A circuit going up (d -1) or down (1) from a busbar at y: its breaker, then its arrow and name
const feeder = (c, x, y, d, name, o = {}) => [vbar(c, x, y, y + d * (o.len || 52)), brk(c, x, y + d * (o.k || 20), o.open), arr(c, x, y + d * ((o.len || 52) + 5), d), name ? t(x, y + d * ((o.len || 52) + 5) + (d < 0 ? -5 : 14), name) : ''];

/* Two transformers, an LV busbar in two sections; with TR1 out the bus section closes */
function pair(out, board) {
  const X1 = board ? 118 : 90, X2 = board ? 202 : 230, H = 58, V = 172, a = out ? 'd' : 'l', p = [];
  p.push(bus('l', 46, 284, H), t(40, H + 4, board ? '66 kV' : '132 kV', 'end'));
  for (const [x, n] of [[board ? 118 : 110, 'Line 1'], [board ? 202 : 210, 'Line 2']]) p.push(feeder('l', x, H, -1, n, { len: 34, k: 16 }));
  for (const [x, c, n, side] of [[X1, a, 'TR1', -1], [X2, 'l', 'TR2', 1]]) {
    p.push(vbar(c, x, H, 95), vbar(c, x, 121, V), brk(c, x, 76, out && c === 'd'), tx(c, x, 108), brk(c, x, 146, out && c === 'd'), t(x + side * 16, 112, n, side < 0 ? 'end' : 'start', c === 'd' ? 'x' : 's'));
  }
  p.push(bus('l', 38, 146, V), bus('l', 174, 286, V), line('l', [146, V], [174, V]), brk('l', 160, V, !out), t(160, V - 12, out ? 'closed' : 'open', 'middle', 's'), t(33, V + 4, board ? '11 kV' : '33 kV', 'end'));
  for (const x of board ? [46, 70, 94, 226, 250, 274] : [50, 90, 130, 190, 230, 270]) p.push(feeder('l', x, V, 1, '', { len: 40 }));
  if (board) p.push('<rect class="h" x="1" y="130" width="298" height="78" rx="4"/>', t(2, 124, 'switchroom', 'start', 'x'));
  return svg(228, out ? 'Single line diagram with one transformer out of service, the bus section closed and the other transformer feeding every feeder' : 'Single line diagram with two transformers, each feeding its own section of the LV busbar, and the bus section open', p);
}
/* Six circuits on a single busbar, whole or in two sections */
function sect(kind) {
  const Y = 118, p = [], dead = kind === 'single', half = kind === 'fault', up = [[60, 'L1'], [112, 'L2'], [208, 'L3'], [260, 'L4']], dn = [[86, 'TR1'], [234, 'TR2']];
  const st = x => dead || half && x < 160 ? 'd' : 'l';
  for (const [x, n] of up) p.push(feeder(st(x), x, Y, -1, n, { open: st(x) === 'd', len: 60, k: 24 }));
  for (const [x, n] of dn) { const c = st(x); p.push(vbar(c, x, Y, 163), brk(c, x, Y + 24, c === 'd'), tx(c, x, 176), t(x + 14, 180, n, 'start')); }
  if (dead) p.push(bus('f', 32, 288, Y), fault(160, Y));
  else {
    p.push(bus(half ? 'f' : 'l', 32, 142, Y), bus('l', 178, 288, Y), line(half ? 'd' : 'l', [142, Y], [178, Y]), brk(half ? 'd' : 'l', 160, Y, half), t(160, Y + 22, 'bus section', 'middle', 's'));
    p.push(t(32, Y + 16, '1', 'start', 'x'), t(288, Y + 16, '2', 'end', 'x'));
    if (half) p.push(fault(136, Y));
  }
  return svg(200, { single: 'Single busbar with a fault: every circuit is out', normal: 'Sectionalised busbar in normal service, the bus section breaker closed', fault: 'Sectionalised busbar with a fault on section 1: section 2 stays in service' }[kind], p);
}
/* Main and transfer: four circuits and the coupler */
function mtb(kind) {
  const M = 164, T = 82, p = [], dead = kind === 'fault', on = kind === 'maint';
  p.push(bus(dead ? 'f' : 'l', 52, 314, M), bus(on ? 'l' : 'd', 52, 314, T), t(46, M + 4, 'Main', 'end'), t(46, T + 4, 'Transfer', 'end', 's'));
  for (const [x, n] of [[70, 'L1'], [124, 'L2'], [236, 'TR1'], [288, 'TR2']]) {
    const c = dead ? 'd' : 'l', moved = on && n === 'L1', cc = moved ? 'd' : c;
    p.push(vbar(cc, x, M, 62), vbar(c, x, moved ? 48 : 62, 26), moved ? vbar('l', x, 62, 48) : '', brk(cc, x, 138, moved || dead), arr(c, x, 20, -1), t(x, 14, n));
    // The bypass: from above the breaker to the transfer busbar, its disconnector open or closed
    p.push(dot(c, x, 48), line(moved ? 'l' : c, [x, 48], [x + 16, 48], [x + 16, 54]), moved ? vbar('l', x + 16, 54, T) : line(c, [x + 16, 70], [x + 25, 57]), moved ? '' : vbar(on ? 'l' : 'd', x + 16, 70, T));
    if (moved) p.push(t(x + 10, 142, 'out', 'start', 'x'));
  }
  const k = on ? 'l' : 'd';
  p.push(vbar(dead ? 'd' : 'l', 180, M, 128), vbar(k, 180, 116, T), brk(k, 180, 122, !on), t(180, M + 18, 'coupler', 'middle', 's'));
  if (dead) p.push(fault(150, M));
  return svg(192, { normal: 'Main and transfer busbar in normal service: every circuit on the main busbar, the transfer busbar dead', maint: 'Line 1 fed through the coupler and the transfer busbar while its own breaker is out', fault: 'A fault on the main busbar takes every circuit out' }[kind], p);
}
/* Breaker and a half: three diameters */
function bh(kind) {
  const A = 30, B = 206, p = [], f = kind === 'fault', m = kind === 'maint';
  p.push(bus(f ? 'f' : 'l', 34, 306, A), bus('l', 34, 306, B), t(28, A + 4, '1', 'end'), t(28, B + 4, '2', 'end'));
  for (const [i, x] of [70, 164, 258].entries()) {
    p.push(vbar(f ? 'd' : 'l', x, A, 54), vbar('l', x, 54, B), brk(f ? 'd' : 'l', x, 54, f), brk('l', x, 118, m && i === 0), brk('l', x, 182));
    for (const [y, n] of [[86, 'L' + (i + 1)], [150, ['TR1', 'TR2', 'L4'][i]]]) p.push(dot('l', x, y), line('l', [x, y], [x + 26, y]), arrR('l', x + 32, y), t(x + 36, y + 4, n, 'start'));
    if (m && i === 0) p.push(t(x - 11, 122, 'out', 'end', 'x'));
  }
  if (f) p.push(fault(118, A));
  if (kind === 'normal') p.push('<rect class="h" x="50" y="42" width="40" height="152" rx="4"/>', t(46, 122, 'diameter', 'middle', 'x v'));
  return svg(222, { normal: 'Breaker-and-a-half scheme with three diameters of three breakers between two live busbars, two circuits on each', fault: 'A fault on busbar 1 opens three breakers and every circuit stays in service', maint: 'The middle breaker of a diameter out for maintenance with both of its circuits still in service' }[kind], p);
}

// name: [svg, heading, caption]
export const FIGS = {
  'n1-normal': [pair(false), 'Both in service', 'Each transformer feeds its own section of the 33 kV busbar.'],
  'n1-out': [pair(true), 'TR1 out', 'The bus section closes and TR2 carries all six feeders.'],
  board: [pair(false, true), 'Both in service', 'Each transformer feeds three of the six feeders.'],
  'board-out': [pair(true, true), 'TR1 out', 'The bus section closes and TR2 carries all six.'],
  'sect-single': [sect('single'), 'Single busbar, one fault', 'All six circuits are out.'],
  'sect-normal': [sect('normal'), 'Sectionalised, in service', 'The bus section breaker is closed and the load is shared.'],
  'sect-fault': [sect('fault'), 'Sectionalised, the same fault', 'The bus section opens. L3, L4 and TR2 stay on.'],
  'mtb-normal': [mtb('normal'), 'In service', 'The coupler is open and the transfer busbar is dead.'],
  'mtb-maint': [mtb('maint'), 'L1’s breaker out', 'L1 is fed through the coupler and the transfer busbar.'],
  'mtb-fault': [mtb('fault'), 'Main busbar fault', 'Every circuit trips. The transfer busbar does not help here.'],
  'bh-normal': [bh('normal'), 'In service', 'Every breaker is closed and both busbars are live.'],
  'bh-fault': [bh('fault'), 'Busbar 1 faults', 'Three breakers open. All six circuits stay on.'],
  'bh-maint': [bh('maint'), 'A breaker out', 'L1 is fed from busbar 1 and TR1 from busbar 2.'],
};
