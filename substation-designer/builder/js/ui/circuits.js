/* The Quick Builder's lines and cables, on a diagram of the land (generator.js planCircuits).
   Each circuit crosses one side of the plot, at the higher or the lower voltage, an overhead line
   or a cable; which way power flows in it changes nothing in the layout, so it has no direction.
   The diagram draws each where it crosses, a stroke over the boundary with a dot where it lands;
   a click on a side adds one there, the Add row adds one to the side it names, and the list below
   changes or removes each. A side's circuits are spread evenly along it in the order of the list.

   The land is the plot the reader traced on the map where there is one, north up as they drew it,
   each of its own sides lettered clockwise from the one facing north (plot.js plotSides); else a
   rectangle with its four compass sides, by its width and depth where the reader gave them.

   A form saved before the circuits existed has only counts and line directions: it shows the
   circuits they stand for (circuitsFrom) and still builds from its counts, exactly as it did,
   until the reader changes the list. */

import { h, select, group, iconBtn } from './fields.js';
import { circuitsFrom, spreadCircuits, planCircuits, sidesOf, edgeOf, pointOf, COMPASS } from '../generator.js';
import { plotXY } from '../plot.js';

const SIDES = [['n', 'North'], ['e', 'East'], ['s', 'South'], ['w', 'West']];
const NAME = { n: 'north', e: 'east', s: 'south', w: 'west' };
export const circuitsOf = qb => Array.isArray(qb.circuits) ? qb.circuits : circuitsFrom(qb);
// The options with the counts the circuits stand for, for the sketches and the summary
export function countsOf(qb) {
  return Array.isArray(qb.circuits) ? planCircuits(Object.assign({}, qb, { circuits: qb.circuits.map(c => Object.assign({}, c)) })) : qb;
}

// The next circuit to add, as the reader last set it while the page is open (bear: the way the side
// faces, which finds the side of a traced plot nearest it)
const pick = { v: 'hv', type: 'ohl', side: 'w', bear: 270 };

// A traced plot's sides: A, B, C… clockwise (A2, B2… past Z), and the way each faces
const letter = k => String.fromCharCode(65 + k % 26) + (k >= 26 ? Math.floor(k / 26) + 1 : '');
const WORDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const facing = B => WORDS[Math.round((((B % 360) + 360) % 360) / 45) % 8];
const sideOpts = sides => sides.map((S, k) => [String(k), letter(k) + ' · ' + facing(S.bear)]);
// The side of a traced plot a circuit is on: its own, or for one saved without (by its compass
// side, before plots had sides of their own) the side facing nearest that
const edgeIn = (c, sides) => { const k = edgeOf(c, sides); return k != null ? k : edgeOf(c, sides, COMPASS[c.side] != null ? COMPASS[c.side] : 270); };
// A circuit put on side k of a traced plot, with the way it faces and the compass point nearest
const onEdge = (c, sides, k) => Object.assign(c, { edge: k, bear: sides[k].bear, side: pointOf(sides[k].bear) });

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f1 = v => Math.round(v * 10) / 10;

// Each circuit: from outside the land over the boundary at p (nrm: the way out), a dot where it
// lands on the bays, its number beyond
function circuitMark(o, c, i, p, nrm, lvOn) {
  const out = [p[0] + nrm[0] * 22, p[1] + nrm[1] * 22], inn = [p[0] - nrm[0] * 16, p[1] - nrm[1] * 16];
  const cls = 'sdb-cir-arw sdb-cir-' + (c.v === 'lv' ? 'lv' : 'hv') + (c.type === 'cable' ? ' sdb-cir-cab' : '') + (c.v === 'lv' && !lvOn ? ' sdb-cir-off' : '');
  o.push('<g class="' + cls + '"><line x1="' + f1(out[0]) + '" y1="' + f1(out[1]) + '" x2="' + f1(inn[0]) + '" y2="' + f1(inn[1]) + '"/>' +
    '<circle cx="' + f1(inn[0]) + '" cy="' + f1(inn[1]) + '" r="3"/></g>');
  const t = [p[0] + nrm[0] * 29, p[1] + nrm[1] * 29 + 3.5];
  o.push('<text class="sdb-cir-num" x="' + f1(t[0]) + '" y="' + f1(t[1]) + '" text-anchor="middle">' + (i + 1) + '</text>');
}

/* The diagram of a traced plot: its outline north up, scaled into the box, each side a band to click
   with its letter inside the land, clear of the circuits on it */
function plotDiagram(list, sides, pg, lvOn) {
  const VW = 320, m = 36, xs = pg.map(p => p[0]), ys = pg.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const k = Math.min((VW - 2 * m) / Math.max(1, maxX - minX), 300 / Math.max(1, maxY - minY));
  const w = (maxX - minX) * k, hh = (maxY - minY) * k, VH = Math.round(hh + 2 * m);
  const x0 = (VW - w) / 2;
  const P = q => [x0 + (q[0] - minX) * k, m + (maxY - q[1]) * k];
  // (outward, on the screen: east right, north up)
  const out = B => [Math.sin(B * Math.PI / 180), -Math.cos(B * Math.PI / 180)];
  const o = [];
  o.push('<svg class="sdb-cir-svg" viewBox="0 0 ' + VW + ' ' + VH + '" role="img" aria-label="The plot you drew, with the lines and cables that cross its sides">');
  o.push('<path class="sdb-cir-plot" d="M' + pg.map(q => P(q).map(f1).join(' ')).join('L') + 'Z"/>');
  // North: an arrow in the corner, the letter above it
  o.push('<g class="sdb-cir-north" aria-hidden="true"><path d="M' + (VW - 14) + ' 13L' + (VW - 10) + ' 27L' + (VW - 14) + ' 24L' + (VW - 18) + ' 27Z"/>' +
    '<text x="' + (VW - 14) + '" y="10" text-anchor="middle">N</text></g>');
  const shown = list.map(c => edgeIn(c, sides));
  sides.forEach((S, j) => {
    const A = P(S.a), B = P(S.b), n = out(S.bear), d = 9;
    const band = [[A[0] - n[0] * d, A[1] - n[1] * d], [B[0] - n[0] * d, B[1] - n[1] * d], [B[0] + n[0] * d, B[1] + n[1] * d], [A[0] + n[0] * d, A[1] + n[1] * d]];
    o.push('<polygon class="sdb-cir-hit" data-edge="' + j + '" data-x1="' + f1(A[0]) + '" data-y1="' + f1(A[1]) + '" data-x2="' + f1(B[0]) + '" data-y2="' + f1(B[1]) + '" points="' +
      band.map(q => q.map(f1).join(',')).join(' ') + '"><title>Add here, on side ' + letter(j) + ' (' + facing(S.bear) + ', ' + Math.round(S.len) + ' m)</title></polygon>');
    // (the letter where the side has the most room between its circuits)
    const ats = list.filter((c, i) => shown[i] === j).map(c => c.at != null ? +c.at : 0.5);
    const t = [0.5, 0.3, 0.7, 0.15, 0.85].reduce((b, t) => { const gap = u => Math.min(1, ...ats.map(a => Math.abs(a - u))); return gap(t) > gap(b) + 1e-9 ? t : b; }, 0.5);
    const L = [A[0] + t * (B[0] - A[0]) - n[0] * 10, A[1] + t * (B[1] - A[1]) - n[1] * 10 + 3.5];
    o.push('<text class="sdb-cir-edge" x="' + f1(L[0]) + '" y="' + f1(L[1]) + '" text-anchor="middle">' + letter(j) + '</text>');
  });
  list.forEach((c, i) => {
    const S = sides[shown[i]], A = P(S.a), B = P(S.b), t = c.at != null ? +c.at : 0.5;
    circuitMark(o, c, i, [A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])], out(S.bear), lvOn);
  });
  if (!list.length) o.push('<text class="sdb-cir-empty" x="' + f1(x0 + w / 2) + '" y="' + f1(m + hh / 2 + 4) + '" text-anchor="middle">Click a side to add a circuit there</text>');
  o.push('</svg>');
  return o.join('');
}

/* The diagram of land sized to fit or given by its width and depth: a rectangle (by that width and
   depth, else 4 by 3) with its compass sides, each circuit an arrow across its side */
function rectDiagram(list, qb, lvOn) {
  let ratio = 4 / 3;
  if (qb.siteMode === 'fixed' && +qb.W > 0 && +qb.D > 0) ratio = Math.max(0.6, Math.min(1.8, +qb.W / +qb.D));
  const VW = 320, m = 32, w = VW - 2 * m, hh = Math.round(w / ratio), VH = hh + 2 * m;
  const x0 = m, y0 = m, x1 = m + w, y1 = m + hh;
  // A point along a side, clockwise round the plot, and the outward normal there
  const at = (side, t) => side === 'n' ? [[x0 + t * w, y0], [0, -1]] : side === 'e' ? [[x1, y0 + t * hh], [1, 0]] : side === 's' ? [[x1 - t * w, y1], [0, 1]] : [[x0, y1 - t * hh], [-1, 0]];
  const o = [];
  o.push('<svg class="sdb-cir-svg" viewBox="0 0 ' + VW + ' ' + VH + '" role="img" aria-label="The plot with the lines and cables that cross its sides">');
  o.push('<rect class="sdb-cir-plot" x="' + x0 + '" y="' + y0 + '" width="' + w + '" height="' + hh + '" rx="3"/>');
  // The compass in the middle of the plot, clear of the arrows and their numbers at the sides
  const cx = VW / 2, cy = VH / 2, cr = 22;
  o.push('<path class="sdb-cir-rose" d="M' + cx + ' ' + (cy - 13) + 'V' + (cy + 13) + 'M' + (cx - 13) + ' ' + cy + 'H' + (cx + 13) + '"/>');
  const lab = { n: [cx, cy - cr + 4], s: [cx, cy + cr + 4], e: [cx + cr, cy + 4], w: [cx - cr, cy + 4] };
  for (const [k, name] of SIDES) {
    // (a click on a side adds a circuit there)
    const [p] = at(k, 0), [q] = at(k, 1);
    // (a band 16 wide along the side, which names the side's two ends)
    const hx = Math.min(p[0], q[0]) - 8, hy = Math.min(p[1], q[1]) - 8, bw = Math.abs(q[0] - p[0]) + 16, bh = Math.abs(q[1] - p[1]) + 16;
    o.push('<rect class="sdb-cir-hit" data-side="' + k + '" data-x1="' + p[0] + '" data-y1="' + p[1] + '" data-x2="' + q[0] + '" data-y2="' + q[1] + '" x="' + hx + '" y="' + hy + '" width="' + bw + '" height="' + bh + '"><title>Add here, on the ' + name.toLowerCase() + ' side</title></rect>');
    o.push('<text class="sdb-cir-cmp" x="' + lab[k][0] + '" y="' + lab[k][1] + '" text-anchor="middle">' + name.charAt(0) + '</text>');
  }
  list.forEach((c, i) => {
    const [p, nrm] = at(COMPASS[c.side] != null ? c.side : 'w', c.at != null ? c.at : 0.5);
    circuitMark(o, c, i, p, nrm, lvOn);
  });
  if (!list.length) o.push('<text class="sdb-cir-empty" x="' + cx + '" y="' + (cy + cr + 24) + '" text-anchor="middle">Click a side to add a circuit there</text>');
  o.push('</svg>');
  return o.join('');
}

/* A form's circuits on a plot traced anew: each on the side of the new plot facing nearest the way
   its side faced (or its compass side), spread along it again. sides: null for a rectangle, where
   each keeps its compass side. */
export function circuitsOnto(qb, sides) {
  if (!Array.isArray(qb.circuits)) return qb.circuits;
  const list = qb.circuits.filter(c => c && typeof c === 'object').map(c => Object.assign({}, c));
  if (sides) for (const c of list) {
    const B = c.bear !== '' && c.bear != null && Number.isFinite(+c.bear) ? +c.bear : COMPASS[c.side] != null ? COMPASS[c.side] : 270;
    onEdge(c, sides, edgeOf(c, sides, B));
  }
  return spreadCircuits(list, !!sides);
}

/* The group. set(k, v) changes the form; inHV: an indoor substation, its circuits underground */
export function circuitsGroup(qb, set, { inHV }) {
  const sides = sidesOf(qb), pg = sides && plotXY(qb.plot.ll);
  const list = circuitsOf(qb).map(c => Object.assign({}, c));
  // (back on a rectangle from a traced plot: each compass side's circuits spread along it again)
  if (!sides && list.some(c => Number.isInteger(c.edge))) spreadCircuits(list);
  const lvOn = qb.txs > 0 && qb.lvMode !== 'none';
  const vOpts = [['hv', qb.kv + ' kV'], ['lv', qb.lv + ' kV']];
  const typeOpts = [['ohl', 'Line'], ['cable', 'Cable']];
  // The side each is on, the compass one or the traced plot's own
  const sideOf = c => sides ? 'e' + edgeIn(c, sides) : c.side;
  // (on a traced plot every circuit keeps the side it is shown on, with the way that side faces)
  const put = next => {
    if (sides) for (const c of next) onEdge(c, sides, edgeIn(c, sides));
    set('circuits', spreadCircuits(next, !!sides));
  };
  // Added after the last of its side's circuits, or where a click on the diagram put it
  const add = (c, t) => {
    const next = list.slice();
    let k = next.length;
    if (t != null) {
      const same = next.map((x, i) => [x, i]).filter(([x]) => sideOf(x) === sideOf(c));
      const after = same.filter(([x]) => (x.at != null ? x.at : 0.5) <= t);
      k = after.length ? after[after.length - 1][1] + 1 : same.length ? same[0][1] : k;
    }
    next.splice(k, 0, c);
    put(next);
  };
  // The next one, on the side the Add row names
  const fresh = () => {
    const c = { v: pick.v, type: pick.type, side: pick.side };
    return sides ? onEdge(c, sides, edgeOf(c, sides, pick.bear)) : c;
  };
  if (pick.v === 'lv' && !lvOn) pick.v = 'hv';

  const fig = h('div', { class: 'sdb-cir-fig', html: sides ? plotDiagram(list, sides, pg, lvOn) : rectDiagram(list, qb, lvOn) });
  fig.addEventListener('click', e => {
    const ln = e.target.closest && e.target.closest('.sdb-cir-hit');
    if (!ln) return;
    const svg = fig.querySelector('svg'), r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    const x = (e.clientX - r.left) * vb.width / r.width, y = (e.clientY - r.top) * vb.height / r.height;
    const x1 = +ln.dataset.x1, y1 = +ln.dataset.y1, x2 = +ln.dataset.x2, y2 = +ln.dataset.y2;
    const L2 = (x2 - x1) ** 2 + (y2 - y1) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / L2));
    const c = { v: pick.v, type: pick.type, side: ln.dataset.side };
    add(sides ? onEdge(c, sides, +ln.dataset.edge) : c, t);
  });
  const key = h('div', { class: 'sdb-cir-key', 'aria-hidden': 'true' },
    h('span', { class: 'sdb-cir-k sdb-cir-k-hv', text: qb.kv + ' kV' }),
    lvOn ? h('span', { class: 'sdb-cir-k sdb-cir-k-lv', text: qb.lv + ' kV' }) : null,
    h('span', { class: 'sdb-cir-k', text: 'Overhead line' }),
    h('span', { class: 'sdb-cir-k sdb-cir-k-cab', text: 'Cable' }));

  // The Add row: what the next one is, and where
  const sel = (label, k, opts) => select({ label, value: pick[k], opts, onChange: v => { pick[k] = v; } });
  const sideSel = sides
    ? select({ label: 'Side', value: String(edgeOf({}, sides, pick.bear)), opts: sideOpts(sides), onChange: v => { pick.bear = sides[+v].bear; pick.side = pointOf(pick.bear); } })
    : select({ label: 'Side', value: pick.side, opts: SIDES, onChange: v => { pick.side = v; pick.bear = COMPASS[v]; } });
  const addRow = h('div', { class: 'sdb-cir-add' },
    sel('Voltage', 'v', lvOn ? vOpts : vOpts.slice(0, 1)), sel('Type', 'type', typeOpts), sideSel,
    h('button', { type: 'button', class: 'btn-secondary sdb-cir-addbtn', text: 'Add', onclick: () => add(fresh()) }));

  // The list: each circuit's own choices, and a button to take it out
  const rows = h('ol', { class: 'sdb-cir-list' });
  list.forEach((c, i) => {
    const change = (k, v) => {
      const next = list.slice(), d = Object.assign({}, c);
      // (a traced plot's side by its letter; a compass side drops the side of a plot traced before)
      if (k === 'edge') onEdge(d, sides, +v);
      else { d[k] = v; if (k === 'side') { delete d.edge; delete d.bear; } }
      next[i] = d;
      put(next);
    };
    const mini = (label, k, opts, value) => {
      const s = h('select', { 'aria-label': label + ', circuit ' + (i + 1) });
      for (const [v, l] of opts) s.appendChild(h('option', { value: v, text: l }));
      s.value = value;
      if (s.selectedIndex < 0) s.selectedIndex = 0;
      s.addEventListener('change', () => change(k, s.value));
      return s;
    };
    const lvGone = c.v === 'lv' && !lvOn;
    rows.appendChild(h('li', { class: 'sdb-cir-row' + (lvGone ? ' sdb-cir-row-off' : ''), title: lvGone ? 'Not built: there is no lower voltage side' : null },
      h('span', { class: 'sdb-cir-no', text: String(i + 1) }),
      mini('Voltage', 'v', vOpts, c.v), mini('Type', 'type', typeOpts, c.type),
      sides ? mini('Side', 'edge', sideOpts(sides), String(edgeIn(c, sides))) : mini('Side', 'side', SIDES, c.side),
      iconBtn('trash', 'Remove circuit ' + (i + 1), () => put(list.filter((x, j) => j !== i)), 'sdb-cir-del')));
  });

  const nH = list.filter(c => c.v !== 'lv').length, nL = list.length - nH;
  const count = !list.length ? 'No circuits yet: a substation of transformers alone.'
    : nH + (nH === 1 ? ' circuit' : ' circuits') + ' at ' + qb.kv + ' kV' + (nL ? ' and ' + nL + ' at ' + qb.lv + ' kV' + (lvOn ? '' : ', not built without a lower voltage side') : '') + '.';
  const sub = inHV ? 'An indoor substation takes its lines and cables underground into the hall, so the sides only name them.'
    : 'The higher voltage bays face the side of the land most of their lines and cables cross. On a single busbar, the first circuit on a side square to that one stands in line at that end of the busbar, the way a line passes straight into it. Lower voltage circuits on square sides, more than the ends can take, turn the lower voltage yard to face them: an L, or a T with circuits on both sides.';
  // (one row for the form: the field in focus is found again in it after the form is rebuilt)
  return group('Lines and cables', h('div', { class: 'sdb-cir', 'data-k': 'circuits' },
    h('p', { class: 'field-sub sdb-cir-sub', text: sub }),
    h('div', { class: 'sdb-cir-wrap' }, fig, key),
    addRow,
    list.length ? rows : null,
    h('p', { class: 'field-sub sdb-cir-count', text: count })));
}
