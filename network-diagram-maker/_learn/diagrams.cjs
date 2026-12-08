/* Writes the diagrams on the Learn pages (activity-on-node/, activity-on-arrow/) with the tool's
   own engine and drawing (project-kit/engine.js, draw.js), so a page shows exactly what the tool
   draws. Colours become the theme's CSS variables, so a diagram follows light and dark.
     node network-diagram-maker/_learn/diagrams.cjs        # rewrites the <!--diagram:NAME--> blocks
     node network-diagram-maker/_learn/diagrams.cjs --print aon-house   # one diagram's SVG
   in both pages' index.html. Run it after changing the engine's drawing or the examples below. */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
global.PS_PAGE = { tool: 'network-diagram-maker' };
const PS = require(path.join(ROOT, 'project-kit/engine.js')); global.PSched = PS;
const PR = require(path.join(ROOT, 'project-kit/presets.js'));
require(path.join(ROOT, 'project-kit/draw.js')); const D = globalThis.PSDraw;

const TOK = ['text', 'muted', 'border', 'panel', 'bg', 'card-bg', 'input-bg', 'line-a', 'negative', 'caution', 'caution-ink', 'negative-em',
  'positive-em', 'warning-text', 'warning-bg', 'chart-grid', 'chart-text', 'accent', 'accent-strong', 'text-inv', 'bg-subtle'];
const C = {}, BACK = {};
TOK.forEach((t, i) => { const hex = '#0000' + (i + 16).toString(16).padStart(2, '0'); C[t] = hex; BACK[hex] = t; });
C.dark = false;

// A project from a Quick Start, or from rows [name, duration, predecessors by row number].
function project(spec) {
  if (typeof spec === 'string') return PR.build(spec);
  const p = { v: 3, name: spec.name, start: '', status: '', cal: { mode: 'calendar' }, weightBy: 'duration', cur: '', rows: [], links: [], res: [], nextId: 1 };
  spec.rows.forEach((r, i) => p.rows.push({ id: i + 1, lvl: 0, name: r[0], deadline: '', dur: r[1], ms: false, asg: [], col: false }));
  spec.rows.forEach((r, i) => String(r[2] || '').split(',').filter(Boolean).forEach(k => p.links.push({ from: +k, to: i + 1, type: 'FS', lag: 0 })));
  p.nextId = spec.rows.length + 1;
  return p;
}

// One element's colour attributes become one style, so the drawing takes the theme's colours.
function themed(svg, label) {
  svg = svg.replace(/<(\w+)([^>]*?)(\/?)>/g, (m, tag, attrs, close) => {
    const st = [];
    attrs = attrs.replace(/\s(fill|stroke)="(#0000[0-9a-f]{2})"/g, (x, a, hex) => { st.push(a + ':var(--' + BACK[hex] + ')'); return ''; });
    attrs = attrs.replace(/\s(data-k|class)="[^"]*"/g, '');
    return '<' + tag + attrs + (st.length ? ' style="' + st.join(';') + '"' : '') + close + '>';
  });
  return svg.replace(/^<svg ([^>]*?) width="[^"]*" height="[^"]*"/, '<svg $1 class="lx-svg" role="img" aria-label="' + label + '"');
}

function draw(spec, kind, label, hl) {
  if (process.env.PASSES) { const S0 = PS.schedule(project(spec)); console.error(S0.rows.map(r => [r.name, r.es - S0.startW, r.ef - S0.startW, r.ls - S0.startW, r.lf - S0.startW, r.tf].join(' ')).join('\n')); }
  const proj = project(spec), S = PS.schedule(proj), A = kind === 'arrow' ? PS.aoa(S) : PS.aon(S);
  // A page is read any day: the key names D0 as the first day, not a date, and shows no status date.
  S.ddW = null;
  const fmt = PS.fmt; PS.fmt = () => 'Start of day 1';
  let out;
  try { out = kind === 'arrow' ? D.arrow(A, S, proj, { gran: 'day' }, C) : D.node(A, S, proj, { gran: 'day' }, C); }
  finally { PS.fmt = fmt; }
  const scene = hl ? highlight(kind, A, S, proj, out, hl) : out.scene || out;
  return themed(D.toSvg(scene, { page: true }), label);
}

// ── Highlighted copies, for "How to analyse" ──
// A drawing's shapes are put in groups as the engine adds them (an event, an activity's arrow and
// label, a dummy, a box, a link), so a question can light up its part and fade the rest:
//   on    groups kept at full strength (the ones below are added); everything else fades
//   glow  [g or { g, col }]: a soft halo of the theme colour col (accent by default) behind g
//   ring  [{ g, t }]: an outline round one figure: an event's 'e' (earliest) or 'l' (latest) time,
//         a box's 'es', 'dur', 'ef', 'ls', 'tf' or 'lf' cell
//   notes [{ g, s, pos, dx, dy, col }]: a pill of words by g (pos below, above, left, right or mid, on its centre)
// Group names: an event 'e7', an activity or box 'a:Fit-out', a dummy 'd2-3' (by event numbers), a
// node diagram's link 'l:Foundations>Fit-out'. The key is cropped away: the page shows it once above.
function groups(kind, A, S, proj, sc) {
  const R = S.rows, nm = r => R[r].name, num = {};
  A.nodes.forEach(N => { num[N.key] = N.num; });
  const items = sc.items, g = new Array(items.length).fill(null);
  g[0] = 'bg';
  if (kind === 'arrow') {
    let i = 1;
    A.arrows.forEach(a => {
      const name = a.kind === 'act' ? 'a:' + nm(a.row) : 'd' + num[a.from] + '-' + num[a.to];
      g[i++] = name; g[i++] = name;
    });
    let cur = null;
    for (; i < items.length; i++) {
      const o = items[i];
      if (o.t === 'text' && cur === null && o.k != null) { g[i] = 'a:' + nm(o.k); if (items[i + 1] && items[i + 1].t === 'text' && items[i + 1].k == null) g[++i] = 'a:' + nm(o.k); continue; }
      if (o.t === 'circle' && typeof o.k === 'string' && o.k[0] === 'n') cur = 'e' + o.k.slice(1);
      else if (o.t === 'circle' && o.k == null && cur && !o.op) cur = 'key';
      g[i] = cur || 'label';
    }
  } else {
    let i = 1, cur = 'key';
    const link = {};
    A.arrows.forEach(a => { const L = proj.links[a.src]; if (L) link['l' + a.src] = 'l:' + nm(proj.rows.findIndex(r => r.id === L.from)) + '>' + nm(proj.rows.findIndex(r => r.id === L.to)); });
    for (; i < items.length; i++) {
      const o = items[i];
      if (o.t === 'path' && typeof o.k === 'string' && link[o.k]) { g[i] = link[o.k]; g[i + 1] = link[o.k]; i++; cur = 'tag'; continue; }
      if (o.t === 'rect' && typeof o.k === 'number') cur = 'a:' + nm(o.k);
      g[i] = cur;
    }
  }
  return g;
}

function nums(d) { const n = (d.match(/-?\d+(\.\d+)?/g) || []).map(Number), p = []; for (let i = 0; i + 1 < n.length; i += 2) p.push([n[i], n[i + 1]]); return p; }
function box(o) {
  if (o.t === 'circle') return [o.cx - o.r, o.cy - o.r, o.cx + o.r, o.cy + o.r];
  if (o.t === 'rect') return [o.x, o.y, o.x + o.w, o.y + o.h];
  if (o.t === 'line') return [Math.min(o.x1, o.x2), Math.min(o.y1, o.y2), Math.max(o.x1, o.x2), Math.max(o.y1, o.y2)];
  if (o.t === 'path' || o.t === 'poly') { const p = o.t === 'path' ? nums(o.d) : o.pts; const xs = p.map(q => q[0]), ys = p.map(q => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
  if (o.t === 'text') { const w = String(o.s).length * o.size * 0.6, x0 = o.anchor === 'middle' ? o.x - w / 2 : o.anchor === 'end' ? o.x - w : o.x; return [x0, o.y - o.size, x0 + w, o.y + 3]; }
  return null;
}

// ── Drawing by hand, stage by stage ──
// A figure of the hand-drawing steps shows the network as it stands at that step:
//   plain   no red: the critical path is not known until the last step
//   blank   figures not worked out yet, left empty: a box's 'es', 'ef', 'ls', 'tf', 'lf';
//           an event's 'num', 'e' (earliest) or 'l' (latest)
//   drop    group names, or name prefixes ending in '*', left off the drawing ('l:*' every link)
//   keepKey keep the key: it shows the box or the circle to copy
//   whole   fade nothing: the step's notes and halos point, the rest of the drawing stays readable
function stage(kind, g, items, hl) {
  const drop = (hl.drop || []).map(d => d.endsWith('*') ? (n => n && n.startsWith(d.slice(0, -1))) : (n => n === d));
  const blank = new Set(hl.blank || []), out = [];
  const seen = {};
  items.forEach((o, i) => {
    const name = g[i];
    if (drop.some(f => f(name))) return;
    if (blank.size && name && (name.startsWith('a:') || /^e\d/.test(name)) && o.t === 'text') {
      seen[name] = seen[name] || { n: 0, c: null };
      const z = seen[name];
      if (kind === 'node' && o.mono && o.anchor === 'middle') {
        const cell = ['es', 'dur', 'ef', 'ls', 'tf', 'lf'][z.n++];
        if (blank.has(cell)) return;
      } else if (kind === 'arrow' && name[0] === 'e') {
        if (!o.mono && blank.has('num')) return;
        if (o.mono) { const c = items.slice(0, i).reverse().find(x => x.t === 'circle'); if (blank.has(o.x < c.cx ? 'e' : 'l')) return; }
      }
    }
    if (hl.plain) {
      const crit = C.negative, base = kind === 'arrow' && name && name.startsWith('a:') ? C['line-a'] : C['chart-text'];
      if (o.stroke === crit) {
        o.stroke = base;
        if (o.t === 'rect') o.sw = 1.2; else if (o.t === 'circle') o.sw = 1.4;
        else if (o.t === 'path') o.sw = kind === 'arrow' ? (o.dash ? 1.2 : 1.6) : 1.3;
      }
      if (o.fill === crit) o.fill = o.t === 'text' ? (kind === 'arrow' && o.size === 9 ? C.muted : C['chart-text']) : base;
    }
    out.push([o, name]);
  });
  return out;
}

function highlight(kind, A, S, proj, out, hl) {
  const sc = out.scene, g0 = groups(kind, A, S, proj, sc);
  const kept = stage(kind, g0, sc.items, hl), items = kept.map(x => x[0]), g = kept.map(x => x[1]);
  const lit = new Set(hl.on || []);
  const glow = (hl.glow || []).map(x => typeof x === 'string' ? { g: x } : x);
  glow.forEach(x => lit.add(x.g)); (hl.ring || []).forEach(x => lit.add(x.g)); (hl.notes || []).forEach(x => lit.add(x.g));
  const of = name => items.filter((o, i) => g[i] === name);
  const under = [], over = [];
  // Halos go under the drawing.
  glow.forEach(x => {
    const col = C[x.col || 'accent'], its = of(x.g);
    if (!its.length) throw new Error('no group ' + x.g);
    if (x.g[0] === 'e') { const c = its.find(o => o.t === 'circle'); under.push({ t: 'circle', cx: c.cx, cy: c.cy, r: c.r + 9, fill: col, op: 0.2 }, { t: 'circle', cx: c.cx, cy: c.cy, r: c.r + 9, stroke: col, sw: 1.6, op: 0.75 }); }
    else if (kind === 'node' && x.g.startsWith('a:')) { const b = its.find(o => o.t === 'rect'); under.push({ t: 'rect', x: b.x - 8, y: b.y - 8, w: b.w + 16, h: b.h + 16, rx: 11, fill: col, op: 0.18, stroke: col, sw: 1.6 }); }
    else { const p = its.find(o => o.t === 'path'); under.push({ t: 'path', d: p.d, stroke: col, sw: 11, op: 0.28, cap: 'round' }); }
  });
  // Outlines round one figure.
  (hl.ring || []).forEach(x => {
    const its = of(x.g), col = C[x.col || 'accent'];
    if (kind === 'arrow') {
      const c = its.find(o => o.t === 'circle'), ts = its.filter(o => o.t === 'text' && o.mono);
      const t = ts.find(o => x.t === 'e' ? o.x < c.cx : o.x > c.cx), w = String(t.s).length * 6 + 8;
      over.push({ t: 'rect', x: t.x - w / 2, y: t.y - 10, w: w, h: 14, rx: 4, stroke: col, sw: 1.8 });
    } else {
      const b = its.find(o => o.t === 'rect'), cw = b.w / 3, band = D.NB.band;
      const col0 = { es: 0, dur: 1, ef: 2, ls: 0, tf: 1, lf: 2 }[x.t], top = ['es', 'dur', 'ef'].includes(x.t);
      over.push({ t: 'rect', x: b.x + col0 * cw + 2, y: top ? b.y + 1.5 : b.y + b.h - band + 1, w: cw - 4, h: band - 2.5, rx: 4, stroke: col, sw: 1.8 });
    }
  });
  // Pills of words.
  (hl.notes || []).forEach(x => {
    const its = of(x.g); let bb = null;
    its.forEach(o => { const b = box(o); if (!b || o.op === 0.2) return; bb = bb ? [Math.min(bb[0], b[0]), Math.min(bb[1], b[1]), Math.max(bb[2], b[2]), Math.max(bb[3], b[3])] : b; });
    if (x.g[0] === 'e' || x.g[0] === 'd' || (kind === 'node' && x.g.startsWith('a:'))) {
      const c = its.find(o => o.t === 'circle' || o.t === 'rect' || o.t === 'path'), b = box(c); bb = b;
    }
    if (kind === 'arrow' && x.g.startsWith('a:')) { const ts = its.filter(o => o.t === 'text'); bb = ts.map(box).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]); }
    const w = D.measure(x.s, 11.5, 700) + 18, h = 21, pos = x.pos || 'below', cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
    let px = pos === 'left' ? bb[0] - 10 - w : pos === 'right' ? bb[2] + 10 : cx - w / 2;
    let py = pos === 'above' ? bb[1] - 10 - h : pos === 'below' ? bb[3] + 10 : cy - h / 2;
    if (pos === 'mid') px = cx - w / 2;
    px += x.dx || 0; py += x.dy || 0;
    const col = C[x.col || 'accent'];
    over.push({ t: 'rect', x: px, y: py, w: w, h: h, rx: 10.5, fill: col }, { t: 'text', x: px + w / 2, y: py + 14.6, s: x.s, size: 11.5, weight: 700, anchor: 'middle', fill: x.col === 'caution' ? C['caution-ink'] : C['text-inv'] });
  });
  // Fade what the question is not about, and drop the key.
  const keep = [];
  items.forEach((o, i) => {
    if (i === 0 || (g[i] === 'key' && !hl.keepKey)) return;
    if (lit.size && !hl.whole && !lit.has(g[i])) o.op = (o.op == null ? 1 : o.op) * 0.22;
    keep.push(o);
  });
  const body = under.concat(keep, over);
  let bb = null;
  body.forEach(o => { const b = box(o); if (!b) return; bb = bb ? [Math.min(bb[0], b[0]), Math.min(bb[1], b[1]), Math.max(bb[2], b[2]), Math.max(bb[3], b[3])] : b; });
  const pad = 14, x0 = Math.floor(bb[0] - pad), y0 = Math.floor(bb[1] - pad), W = Math.ceil(bb[2] + pad) - x0, H = Math.ceil(bb[3] + pad) - y0;
  body.forEach(o => shift(o, -x0, -y0));
  const ns = new D.Scene(W, H);
  ns.add({ t: 'rect', x: 0, y: 0, w: W, h: H, fill: C.panel });
  body.forEach(o => ns.add(o));
  return ns;
}
function shift(o, dx, dy) {
  if (o.t === 'circle') { o.cx += dx; o.cy += dy; }
  else if (o.t === 'rect' || o.t === 'text' || o.t === 'image') { o.x += dx; o.y += dy; }
  else if (o.t === 'line') { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; }
  else if (o.t === 'poly') o.pts = o.pts.map(p => [p[0] + dx, p[1] + dy]);
  else if (o.t === 'path') { let k = 0; o.d = o.d.replace(/-?\d+(\.\d+)?/g, n => String(Math.round((+n + (k++ % 2 ? dy : dx)) * 100) / 100)); }
}

// The worked example of both pages: a small prefabricated house, the logic of the textbook A to G
// exercise with real work (keep it in step with the pages' tables and their #load links).
const HOUSE = { name: 'Small house build', rows: [['Foundations', 4], ['Prefab frames', 3], ['Site services', 5, '1'],
  ['Frame and roof', 6, '1,2'], ['Driveway', 3, '3'], ['Fit-out', 3, '3,4'], ['Handover', 2, '5,6']] };
// Four activities that need one dummy on arrows and none on nodes.
const SMALL = { name: 'Dummy example', rows: [['Foundations', 3], ['Order windows', 2], ['Lay drains', 4, '1'], ['Build walls', 2, '1,2']] };
// The house with some durations changed: { 'Fit-out': 2 }.
function house(d) { return { name: HOUSE.name, rows: HOUSE.rows.map(r => r[0] in d ? [r[0], d[r[0]], r[2]] : r) }; }
const CRIT = ['a:Foundations', 'a:Frame and roof', 'a:Fit-out', 'a:Handover'];
const ALL = {
  'aoa-house': () => draw(HOUSE, 'arrow', 'Activity on arrow diagram of a small house build: 7 events, 2 dummies, critical path Foundations, Frame and roof, Fit-out, Handover in 15 days'),
  'aon-house': () => draw(HOUSE, 'node', 'Activity on node diagram of a small house build: a box per activity, critical path Foundations, Frame and roof, Fit-out, Handover in 15 days'),
  'aoa-dummy': () => draw(SMALL, 'arrow', 'A dummy activity: Lay drains waits for Foundations only, Build walls waits for Foundations and Order windows'),
  'aon-dummy': () => draw(SMALL, 'node', 'The same four activities on nodes: no dummy needed'),
  // How to analyse: the house again, the part each question reads lit up.
  'aoa-q-length': () => draw(HOUSE, 'arrow', 'The end event, event 7, with its earliest time D15 ringed: the project takes 15 days',
    { glow: ['e7'], ring: [{ g: 'e7', t: 'e' }], notes: [{ g: 'e7', s: 'Event 7 at D15: 15 days', pos: 'below', dx: -40 }] }),
  'aoa-q-critical': () => draw(HOUSE, 'arrow', 'The critical path lit up: Foundations, the dummy 2-3, Frame and roof, Fit-out and Handover',
    { on: ['e1', 'e2', 'e3', 'e5', 'e6', 'e7'], glow: CRIT.concat('d2-3'), notes: [{ g: 'd2-3', s: 'Critical dummy', pos: 'mid', dx: -55, dy: 12 }] }),
  'aoa-q-window': () => draw(HOUSE, 'arrow', 'Event 4 can happen from D9 to D10; the Driveway may start on D9 and must be done by D13',
    { glow: ['e4', 'a:Driveway'], on: ['e6'], ring: [{ g: 'e4', t: 'e' }, { g: 'e4', t: 'l' }, { g: 'e6', t: 'l' }],
      notes: [{ g: 'e4', s: 'Window D9 to D10', pos: 'below' }, { g: 'a:Driveway', s: 'Start from D9, done by D13', pos: 'above' }] }),
  'aoa-q-float': () => draw(HOUSE, 'arrow', 'Prefab frames, Site services and Driveway each have 1 day of total float; Site services has no free float',
    { glow: ['a:Prefab frames', 'a:Site services', 'a:Driveway'], on: ['e1', 'e2', 'e3', 'e4', 'e6'],
      notes: [{ g: 'a:Prefab frames', s: 'Total 1, free 1', pos: 'below' }, { g: 'a:Site services', s: 'Total 1, free 0', pos: 'above', col: 'caution' },
        { g: 'a:Driveway', s: 'Total 1, free 1', pos: 'above' }] }),
  'aoa-q-risk': () => draw(HOUSE, 'arrow', 'Merge events 3, 5 and 6, where delays pile up, and burst events 1, 2 and 4, which spread a slip to every branch',
    { glow: [{ g: 'e3', col: 'caution' }, { g: 'e5', col: 'caution' }, { g: 'e6', col: 'caution' }, 'e1', 'e2', 'e4'],
      notes: [{ g: 'e3', s: 'merge', pos: 'below', col: 'caution' }, { g: 'e5', s: 'merge', pos: 'below', col: 'caution' }, { g: 'e6', s: 'merge', pos: 'above', col: 'caution' },
        { g: 'e1', s: 'burst', pos: 'below' }, { g: 'e2', s: 'burst', pos: 'above' }, { g: 'e4', s: 'burst', pos: 'above' }] }),
  'aoa-q-short-0': () => draw(HOUSE, 'arrow', 'Before: Fit-out 3 days and Handover 2 days, the project ends at D15',
    { glow: ['a:Fit-out', 'a:Handover'], on: ['e5', 'e6'], ring: [{ g: 'e7', t: 'e' }], notes: [{ g: 'e7', s: 'D15', pos: 'below' }] }),
  'aoa-q-short-1': () => draw(house({ 'Fit-out': 2, Handover: 1 }), 'arrow', 'After: Fit-out 2 days and Handover 1 day, the project ends at D13 with two critical paths',
    { glow: ['a:Fit-out', 'a:Handover'], on: ['e5', 'e6'], ring: [{ g: 'e7', t: 'e' }],
      notes: [{ g: 'a:Fit-out', s: '3d to 2d', pos: 'below' }, { g: 'a:Handover', s: '2d to 1d', pos: 'below' }, { g: 'e7', s: 'D13', pos: 'below' }] }),
  'aoa-q-late-1': () => draw(house({ 'Site services': 6 }), 'arrow', 'Site services a day late: event 4 moves to D10 and the end stays at D15',
    { glow: ['a:Site services'], on: ['e2', 'e4', 'a:Driveway', 'e6'], ring: [{ g: 'e4', t: 'e' }, { g: 'e7', t: 'e' }],
      notes: [{ g: 'a:Site services', s: '1 day late', pos: 'above' }, { g: 'e7', s: 'Still D15', pos: 'below', dx: -20 }] }),
  'aoa-q-late-2': () => draw(house({ 'Site services': 7 }), 'arrow', 'Site services two days late: one day beyond its float, so the end moves to D16',
    { glow: [{ g: 'a:Site services', col: 'caution' }], on: ['e2', 'e4', 'a:Driveway', 'e6'], ring: [{ g: 'e4', t: 'e', col: 'caution' }, { g: 'e7', t: 'e', col: 'caution' }],
      notes: [{ g: 'a:Site services', s: '2 days late', pos: 'above', col: 'caution' }, { g: 'e7', s: 'Now D16', pos: 'below', col: 'caution', dx: -20 }] }),

  // How to draw it by hand: the house, as it stands after each step.
  'aon-hand-boxes': () => draw(HOUSE, 'node', 'Step 2: seven empty boxes in four columns, each with its name and duration only',
    { plain: true, whole: true, keepKey: true, drop: ['l:*'], blank: ['es', 'ef', 'ls', 'tf', 'lf'],
      notes: [{ g: 'a:Foundations', s: 'Column 1: no predecessor', pos: 'above' }, { g: 'a:Handover', s: 'Last column', pos: 'below' }] }),
  'aon-hand-links': () => draw(HOUSE, 'node', 'Step 3: the same boxes joined by eight arrows, one per predecessor',
    { plain: true, whole: true, blank: ['es', 'ef', 'ls', 'tf', 'lf'],
      notes: [{ g: 'a:Frame and roof', s: '2 arrows in: waits for both', pos: 'below' }, { g: 'a:Site services', s: '2 arrows out', pos: 'above' }] }),
  'aon-hand-forward': () => draw(HOUSE, 'node', 'Step 4, the forward pass: ES and EF filled in left to right; where arrows meet, the larger EF wins',
    { plain: true, whole: true, blank: ['ls', 'tf', 'lf'],
      glow: ['l:Foundations>Frame and roof', 'l:Frame and roof>Fit-out', 'l:Fit-out>Handover'],
      ring: [{ g: 'a:Foundations', t: 'ef' }, { g: 'a:Frame and roof', t: 'es' }, { g: 'a:Fit-out', t: 'es' }, { g: 'a:Handover', t: 'es' }, { g: 'a:Handover', t: 'ef', col: 'negative' }],
      notes: [{ g: 'a:Foundations', s: '0 + 4 = 4', pos: 'above' }, { g: 'a:Frame and roof', s: 'ES = max(4, 3) = 4', pos: 'below' },
        { g: 'a:Fit-out', s: 'ES = max(9, 10) = 10', pos: 'below' }, { g: 'a:Handover', s: 'ES = max(12, 13) = 13', pos: 'above' },
        { g: 'a:Handover', s: 'EF 15: the project length', pos: 'below', col: 'negative' }] }),
  'aon-hand-backward': () => draw(HOUSE, 'node', 'Step 5, the backward pass: LF and LS filled in right to left; where arrows split, the smaller LS wins',
    { plain: true, whole: true, blank: ['tf'],
      glow: ['l:Foundations>Frame and roof', 'l:Site services>Driveway', 'l:Site services>Fit-out'],
      ring: [{ g: 'a:Handover', t: 'ls' }, { g: 'a:Site services', t: 'lf' }, { g: 'a:Foundations', t: 'lf' }, { g: 'a:Foundations', t: 'ls', col: 'negative' }],
      notes: [{ g: 'a:Handover', s: '15 − 2 = 13', pos: 'below' }, { g: 'a:Site services', s: 'LF = min(10, 10) = 10', pos: 'above' },
        { g: 'a:Foundations', s: 'LF = min(5, 4) = 4', pos: 'above' }, { g: 'a:Foundations', s: 'LS back to 0: correct', pos: 'below', col: 'negative' }] }),
  'aon-hand-float': () => draw(HOUSE, 'node', 'Step 6: total float LS − ES in the middle of each bottom row; the boxes with 0 make the critical path, in red',
    { whole: true, ring: ['Foundations', 'Prefab frames', 'Site services', 'Frame and roof', 'Driveway', 'Fit-out', 'Handover'].map(n => ({ g: 'a:' + n, t: 'tf' })),
      notes: [{ g: 'a:Prefab frames', s: '1 − 0 = 1', pos: 'below' }, { g: 'a:Site services', s: '5 − 4 = 1', pos: 'above' },
        { g: 'a:Driveway', s: '10 − 9 = 1', pos: 'above' }, { g: 'a:Handover', s: 'Critical: 0 float', pos: 'below', col: 'negative' }] }),

  'aoa-hand-events': () => draw(HOUSE, 'arrow', 'Step 2: seven empty circles, one for each set of activities something waits for',
    { plain: true, whole: true, drop: ['a:*', 'd*'], blank: ['num', 'e', 'l'],
      notes: [{ g: 'e1', s: 'Start', pos: 'below' }, { g: 'e2', s: 'Foundations done', pos: 'above' },
        { g: 'e3', s: 'Foundations + Prefab frames done', pos: 'below', dx: -50 }, { g: 'e4', s: 'Site services done', pos: 'above' },
        { g: 'e5', s: 'Site services + Frame and roof done', pos: 'below', dx: 70, dy: 8 }, { g: 'e6', s: 'Driveway + Fit-out done', pos: 'above' },
        { g: 'e7', s: 'End', pos: 'below' }] }),
  'aoa-hand-arrows': () => draw(HOUSE, 'arrow', 'Step 3: an arrow for each activity between its events, and two dashed dummies where an activity waits for two sets',
    { plain: true, whole: true, blank: ['num', 'e', 'l'], glow: ['d2-3', 'd4-5'],
      notes: [{ g: 'd2-3', s: 'Dummy', pos: 'mid', dx: -40, dy: 14 }, { g: 'd4-5', s: 'Dummy', pos: 'mid', dx: 40, dy: -12 }] }),
  'aoa-hand-numbers': () => draw(HOUSE, 'arrow', 'Step 4: events numbered 1 to 7 so every arrow runs from a lower number to a higher one',
    { plain: true, whole: true, keepKey: true, blank: ['e', 'l'] }),
  'aoa-hand-forward': () => draw(HOUSE, 'arrow', 'Step 5, the forward pass: earliest times in the left half, left to right; where arrows meet, the larger wins',
    { plain: true, whole: true, blank: ['l'], glow: ['d2-3', 'a:Frame and roof', 'a:Fit-out'],
      ring: [{ g: 'e3', t: 'e' }, { g: 'e5', t: 'e' }, { g: 'e6', t: 'e' }, { g: 'e7', t: 'e', col: 'negative' }],
      notes: [{ g: 'e2', s: '0 + 4 = 4', pos: 'above' }, { g: 'e3', s: 'max(0 + 3, 4 + 0) = 4', pos: 'below' },
        { g: 'e5', s: 'max(4 + 6, 9 + 0) = 10', pos: 'below', dx: 40 }, { g: 'e6', s: 'max(9 + 3, 10 + 3) = 13', pos: 'above' },
        { g: 'e7', s: '15 days', pos: 'below', col: 'negative' }] }),
  'aoa-hand-backward': () => draw(HOUSE, 'arrow', 'Step 6, the backward pass: latest times in the right half, right to left; where arrows split, the smaller wins',
    { plain: true, whole: true, glow: ['a:Foundations', 'd2-3', 'd4-5'],
      ring: [{ g: 'e4', t: 'l' }, { g: 'e2', t: 'l' }, { g: 'e1', t: 'l', col: 'negative' }],
      notes: [{ g: 'e6', s: '15 − 2 = 13', pos: 'above' }, { g: 'e4', s: 'min(13 − 3, 10 − 0) = 10', pos: 'above' },
        { g: 'e2', s: 'min(10 − 5, 4 − 0) = 4', pos: 'above', dx: -30 }, { g: 'e1', s: 'Back to 0: correct', pos: 'below', col: 'negative' }] }),
  'aoa-hand-float': () => draw(HOUSE, 'arrow', 'Step 7: only event 4 has slack; the arrows with 0 float make the critical path, in red',
    { whole: true, ring: [{ g: 'e4', t: 'e' }, { g: 'e4', t: 'l' }],
      notes: [{ g: 'e4', s: 'Slack 10 − 9 = 1', pos: 'above' }, { g: 'e7', s: 'Critical path: 15 days', pos: 'below', col: 'negative', dx: -50 }] }),

  'aon-q-length': () => draw(HOUSE, 'node', 'Handover, the last box, finishes at D15: the project takes 15 days',
    { glow: ['a:Handover'], ring: [{ g: 'a:Handover', t: 'ef' }], notes: [{ g: 'a:Handover', s: 'EF D15: 15 days', pos: 'below' }] }),
  'aon-q-critical': () => draw(HOUSE, 'node', 'The boxes with 0 total float, in red: Foundations, Frame and roof, Fit-out and Handover',
    { glow: CRIT, on: ['l:Foundations>Frame and roof', 'l:Frame and roof>Fit-out', 'l:Fit-out>Handover'], ring: CRIT.map(g => ({ g, t: 'tf' })) }),
  'aon-q-float': () => draw(HOUSE, 'node', 'Prefab frames, Site services and Driveway each have 1 day of total float; Site services has no free float',
    { glow: ['a:Prefab frames', 'a:Site services', 'a:Driveway'], ring: ['a:Prefab frames', 'a:Site services', 'a:Driveway'].map(g => ({ g, t: 'tf' })),
      notes: [{ g: 'a:Prefab frames', s: 'Free float 1', pos: 'below' }, { g: 'a:Site services', s: 'Free float 0', pos: 'below', col: 'caution' }, { g: 'a:Driveway', s: 'Free float 1', pos: 'below' }] }),
  'aon-q-merge': () => draw(HOUSE, 'node', 'Merge points Frame and roof, Fit-out and Handover, where delays pile up, and burst points Foundations and Site services',
    { glow: [{ g: 'a:Frame and roof', col: 'caution' }, { g: 'a:Fit-out', col: 'caution' }, { g: 'a:Handover', col: 'caution' }, 'a:Foundations', 'a:Site services'],
      notes: [{ g: 'a:Frame and roof', s: 'merge', pos: 'below', col: 'caution' }, { g: 'a:Fit-out', s: 'merge', pos: 'above', col: 'caution' }, { g: 'a:Handover', s: 'merge', pos: 'above', col: 'caution' },
        { g: 'a:Foundations', s: 'burst', pos: 'above' }, { g: 'a:Site services', s: 'burst', pos: 'above' }] }),
  'aon-q-short-0': () => draw(HOUSE, 'node', 'Before: Fit-out 3 days and Handover 2 days, Handover finishes at D15',
    { glow: ['a:Fit-out', 'a:Handover'], ring: [{ g: 'a:Fit-out', t: 'dur' }, { g: 'a:Handover', t: 'dur' }, { g: 'a:Handover', t: 'ef' }] }),
  'aon-q-short-1': () => draw(house({ 'Fit-out': 2, Handover: 1 }), 'node', 'After: Fit-out 2 days and Handover 1 day, Handover finishes at D13 and two paths are critical',
    { glow: ['a:Fit-out', 'a:Handover'], ring: [{ g: 'a:Fit-out', t: 'dur' }, { g: 'a:Handover', t: 'dur' }, { g: 'a:Handover', t: 'ef' }],
      notes: [{ g: 'a:Handover', s: 'Ends D13', pos: 'below' }] }),
  'aon-q-late-1': () => draw(house({ 'Site services': 6 }), 'node', 'Site services a day late: the Driveway starts a day later and Handover still finishes at D15',
    { glow: ['a:Site services'], on: ['a:Driveway', 'l:Site services>Driveway'], ring: [{ g: 'a:Site services', t: 'ef' }, { g: 'a:Driveway', t: 'es' }, { g: 'a:Handover', t: 'ef' }],
      notes: [{ g: 'a:Site services', s: '1 day late', pos: 'below' }, { g: 'a:Handover', s: 'Still D15', pos: 'below' }] }),
  'aon-q-late-2': () => draw(house({ 'Site services': 7 }), 'node', 'Site services two days late: one day beyond its float, so Handover finishes at D16',
    { glow: [{ g: 'a:Site services', col: 'caution' }], on: ['a:Driveway', 'l:Site services>Driveway'],
      ring: [{ g: 'a:Site services', t: 'ef', col: 'caution' }, { g: 'a:Driveway', t: 'es', col: 'caution' }, { g: 'a:Handover', t: 'ef', col: 'caution' }],
      notes: [{ g: 'a:Site services', s: '2 days late', pos: 'below', col: 'caution' }, { g: 'a:Handover', s: 'Now D16', pos: 'below', col: 'caution' }] }),
};

if (process.argv[2] === '--print') { console.log(ALL[process.argv[3]]()); process.exit(0); }
for (const page of ['activity-on-node', 'activity-on-arrow']) {
  const file = path.join(ROOT, 'network-diagram-maker', page, 'index.html');
  if (!fs.existsSync(file)) continue;
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<!--diagram:([\w-]+)-->[\s\S]*?<!--\/diagram-->/g, (m, name) => {
    if (!ALL[name]) throw new Error(page + ': no diagram named ' + name);
    return '<!--diagram:' + name + '-->' + ALL[name]() + '<!--/diagram-->';
  });
  fs.writeFileSync(file, html);
  console.log('wrote', page);
}
