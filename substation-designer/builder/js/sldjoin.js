/* The conductors drawn by hand, on the single line diagram.

   The diagram draws a bay in line, one station after the next, and the feeds from the bays to the
   plant. Everything else the designer joins (a busbar to a busbar, a bay to the bay beside it, a
   winding to a breaker) is a join: a line between the two points on the diagram, square to it,
   round the symbols and their words, with the conductor's own tag. A conductor of a bay taken out
   with nothing in its place is a gap with an open end each side.

   sld.js draws the bays and says where each connection point is as it goes (port); drawJoins then
   runs the joins between them. The points are the ones the plan has (conductors.js points): a
   busbar anywhere along it, a piece's two sides or its top, a winding. */

import { wiresOf, kindOf } from './conductors.js';
import { onSld } from './parts/connection.js';

// (a gantry's or a sealing end's far side is the same conductor as its near one)
const T1 = t => t === 'end' ? 't' : t;
// (one tapped off a strung span is joined, on the diagram, to the gantry the span ends on)
export const liveWires = d => {
  const bars = new Set(d.yards.flatMap(y => y.buses.map(b => b.id))), end = e => e && e.t === 'u' && !bars.has(e.o) ? { o: e.o, t: 't' } : e;
  return wiresOf(d).filter(w => onSld(kindOf(w))).map(w => [w.a, w.b].some(e => e && e.t === 'u' && !bars.has(e.o)) ? Object.assign({}, w, { a: end(w.a), b: end(w.b) }) : w);
};

/* ---- What is joined in line ------------------------------------------------------------------ */
/* The terminals of a piece of equipment, [towards the busbar, away from it], met going along the
   bay's own way (way 1) or back along it (-1, a circuit past the first busbar). */
export function sidesOf(S, id, way = 1) {
  const R = S.els[id], T = R ? (R.term || []).filter(t => t && t.a && t.b) : [];
  if (!T.length) return ['t', 't'];
  if (R.defn.reachesBus && R.defn.reachesBus(R.P)) return ['a', 'b'];
  const mean = k => T.reduce((s, t) => s + t[k][0], 0);
  return (mean('a') <= mean('b')) === (way > 0) ? ['a', 'b'] : ['b', 'a'];
}
/* How two points next to each other on the diagram are joined: null by the bay's own conductor, a
   conductor's id where one drawn by hand is there, 'cut' where the bay's was taken out and nothing
   put in. a and b: { o: the piece's id, t: its terminal } (a busbar: { o, t: 'u' }). */
export function linkOf(X, bay, a, b) {
  const is = (e, p) => e && e.o === p.o && (p.t === 'u' || T1(e.t) === T1(p.t));
  const w = X.wires.find(v => (is(v.a, a) && is(v.b, b)) || (is(v.a, b) && is(v.b, a)));
  if (w) { X.inline.add(w.id); return w.id; }
  const own = p => t => (t.startsWith('bus:') ? t.slice(4) : t.split('.')[0]) === p.o;
  for (const [key, v] of Object.entries((bay && bay.runs) || {})) if (v.off) {
    const [p, q] = key.split('>');
    if ((own(a)(p) && own(b)(q)) || (own(b)(p) && own(a)(q))) return 'cut';
  }
  return null;
}
// Whether a conductor drawn by hand is on this point
export const wired = (X, o, t) => X.wires.some(w => [w.a, w.b].some(e => e && e.o === o && T1(e.t) === T1(t)));

/* ---- The connection points on the diagram ------------------------------------------------------ */
// loose: nothing else on it yet, so a join there needs no dot. (No X: a symbol in the key.)
export function port(X, o, t, x, y, loose = false) {
  const k = o + '.' + T1(t);
  if (X && !X.ports.has(k)) X.ports.set(k, { o, t: T1(t), x, y, loose });
}

/* ---- The joins --------------------------------------------------------------------------------- */
/* sc: the diagram so far. segs: its busbars [{ bus, x0, x1, y, at }], at(u) where a place along the
   busbar comes on it. words: { tag(w), to(ref) } what a conductor and an end on something
   the diagram does not draw (a tower) are called. textBox: the box a line of text takes. */
export function drawJoins(sc, { segs, words, textBox, cls, cable }) {
  const X = sc.X, list = X.wires.filter(w => !X.inline.has(w.id) && !X.feeds.has(w.id));
  if (!list.length) return;
  const at = e => {
    if (!e || !e.o) return null;
    const s = segs.filter(q => q.bus === e.o);
    if (s.length) return { bus: s[0], x: s[0].at(e.u || 0) };
    return X.ports.get(e.o + '.' + T1(e.t)) || null;
  };
  const jobs = list.map(w => ({ w, a: at(w.a), b: at(w.b) })).filter(j => j.a || j.b);
  // The short ones first: the long ones go round them
  const span = j => !j.a || !j.b ? 0 : j.a.bus && j.b.bus ? 1e3 : Math.abs(j.a.x - j.b.x) + Math.abs((j.a.bus || j.a).y - (j.b.bus || j.b).y);
  jobs.sort((p, q) => span(p) - span(q));
  const G = field(sc, textBox);
  for (const j of jobs) {
    const o = j.w.id, c = kindOf(j.w) === 'cable' ? cable : cls;
    let pts;
    if (j.a && j.b) pts = run(G, j.a, j.b);
    else {
      // One end off the diagram (a tower, a loose end): a stub from the other, and what it goes to
      const p = j.a || j.b, from = p.bus ? [Math.min(Math.max(p.x, p.bus.x0 + 2), p.bus.x1 - 2), p.bus.y] : [p.x, p.y];
      const s = stub(G, from), to = words.to(j.a ? j.w.b : j.w.a);
      pts = [from, s.end];
      if (to) { sc.fill(s.arrow, 'sd-lvl', o); sc.txt(s.text[0], s.text[1], 'To ' + to, 2.1, 'sd-s', s.anchor, o); }
      else sc.circ([s.end[0] + s.u[0] * 0.8, s.end[1] + s.u[1] * 0.8], 0.8, c, o);
    }
    sc.pl(pts, c, o);
    for (let i = 1; i < pts.length; i++) sc.pick(Math.min(pts[i - 1][0], pts[i][0]) - 1.2, Math.min(pts[i - 1][1], pts[i][1]) - 1.2, Math.max(pts[i - 1][0], pts[i][0]) + 1.2, Math.max(pts[i - 1][1], pts[i][1]) + 1.2, o);
    // (a dot where it meets something already joined)
    [[j.a, pts[0]], [j.b, pts[pts.length - 1]]].forEach(([p, q]) => { if (p && (p.bus || !p.loose)) sc.dot(q, o); if (p) p.loose = false; });
    G.line(pts);
    const t = tagAt(G, pts, words.tag(j.w), textBox);
    sc.txt(t.x, t.y, words.tag(j.w), 2.1, 'sd-s', t.anchor, o);
    G.box(t.box, 25);
  }
}

/* The diagram as a field a line is routed over, a unit to a cell: base what stands in each cell
   (words and symbols dear to cross, never shut), v and h the lines already going up and across. */
function field(sc, textBox) {
  const M = 26;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const boxes = [], lines = [], grow = b => { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); };
  const of = pts => pts.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
  for (const p of sc.prims) {
    if (p.t === 'pk') continue;
    const wire = /sd-(cond|bus|cable)\b/.test(p.cls || '');
    if (p.t === 'tx') { const b = textBox(p); boxes.push([b, 25]); grow(b); }
    else if (p.t === 'c') { const b = [p.c[0] - p.r, p.c[1] - p.r, p.c[0] + p.r, p.c[1] + p.r]; if (/sd-dot/.test(p.cls)) boxes.push([b, 5]); else boxes.push([b, 20]); grow(b); }
    else { const b = of(p.pts); grow(b); if (wire) lines.push(p.pts); else if (!/sd-thin/.test(p.cls || '')) boxes.push([b, 20]); }
  }
  x0 = Math.floor(x0 - M); y0 = Math.floor(y0 - M);
  const W = Math.ceil(x1 + M - x0) + 1, H = Math.ceil(y1 + M - y0) + 1;
  const base = new Float32Array(W * H), v = new Uint8Array(W * H), h = new Uint8Array(W * H);
  const cx = x => Math.min(W - 1, Math.max(0, Math.round(x - x0))), cy = y => Math.min(H - 1, Math.max(0, Math.round(y - y0)));
  const G = {
    x0, y0, W, H, base, v, h, cx, cy,
    box(b, cost) { for (let j = cy(b[1] - 0.3); j <= cy(b[3] + 0.3); j++) for (let i = cx(b[0] - 0.3); i <= cx(b[2] + 0.3); i++) { const k = j * W + i; if (base[k] < cost) base[k] = cost; } },
    line(pts) {
      for (let n = 1; n < pts.length; n++) {
        const [a, b] = [pts[n - 1], pts[n]], up = Math.abs(a[0] - b[0]) < Math.abs(a[1] - b[1]);
        const ia = cx(Math.min(a[0], b[0])), ib = cx(Math.max(a[0], b[0])), ja = cy(Math.min(a[1], b[1])), jb = cy(Math.max(a[1], b[1]));
        if (up) for (let j = ja; j <= jb; j++) v[j * W + ia] = 1; else for (let i = ia; i <= ib; i++) h[ja * W + i] = 1;
      }
    },
    // Whether nothing stands in a box
    clear(b) { for (let j = cy(b[1]); j <= cy(b[3]); j++) for (let i = cx(b[0]); i <= cx(b[2]); i++) { const k = j * W + i; if (base[k] || v[k] || h[k]) return false; } return true; },
  };
  for (const [b, c] of boxes) G.box(b, c);
  for (const p of lines) G.line(p);
  return G;
}

const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/* The cheapest square line from one point to the other: its length, a little for each corner, dear
   through a symbol or a word and along another line, cheap across one. On a busbar it may start or
   end anywhere along it, a little dearer the further from its place there, and leaves it square. */
function run(G, A, B) {
  const { W, H, base, v, h, cx, cy } = G;
  // (from the point to the busbar, or between two points)
  if (A.bus && !B.bus) return run(G, B, A).reverse();
  const N = W * H, cost = new Float32Array(N * 4).fill(Infinity), from = new Int32Array(N * 4).fill(-1), done = new Uint8Array(N * 4);
  const goal = B.bus ? { j: cy(B.bus.y), a: cx(B.bus.x0 + 1.5), b: cx(B.bus.x1 - 1.5), x: B.x } : { j: cy(B.y), a: cx(B.x), b: cx(B.x), x: null };
  const left = (i, j) => Math.abs(j - goal.j) + (i < goal.a ? goal.a - i : i > goal.b ? i - goal.b : 0);
  const heap = heapOf();
  const push = (s, c, p) => { if (c < cost[s] - 1e-4) { cost[s] = c; from[s] = p; const k = s >> 2; heap.push(c + left(k % W, (k / W) | 0), s); } };
  if (A.bus) {
    const j = cy(A.bus.y);
    for (let i = cx(A.bus.x0 + 1.5); i <= cx(A.bus.x1 - 1.5); i++) for (const d of [1, 3]) push((j * W + i) * 4 + d, Math.abs(i - cx(A.x)) * 0.35, -1);
  } else for (let d = 0; d < 4; d++) push((cy(A.y) * W + cx(A.x)) * 4 + d, 0, -1);
  let end = -1;
  for (let s; (s = heap.pop()) !== undefined;) {
    if (done[s]) continue;
    done[s] = 1;
    const k = s >> 2, d = s & 3, i = k % W, j = (k / W) | 0;
    if (j === goal.j && i >= goal.a && i <= goal.b && from[s] >= 0 && (!B.bus || d === 1 || d === 3)) { end = s; break; }
    for (let e = 0; e < 4; e++) {
      if ((e ^ 2) === d) continue;
      const first = from[s] < 0;
      if (first && e !== d) continue;
      const ni = i + DIR[e][0], nj = j + DIR[e][1];
      if (ni < 1 || nj < 1 || ni >= W - 1 || nj >= H - 1) continue;
      const n = nj * W + ni, up = e === 1 || e === 3, along = up ? v : h, across = up ? h : v, step = up ? 1 : W;
      const last = nj === goal.j && ni >= goal.a && ni <= goal.b;
      let c = 1 + (last ? (goal.x == null ? 0 : Math.abs(ni - cx(goal.x)) * 0.35) : base[n] + (along[n] ? 14 : 0) + (across[n] ? 2.5 : 0));
      // (and clear of a line it runs beside)
      if (!last) for (let q = 1; q <= 4; q++) if (along[n - q * step] || along[n + q * step]) { c += [9, 5, 2.5, 1.2][q - 1]; break; }
      if (e !== d) c += 3 + (v[k] || h[k] ? 12 : 0);   // (no corner on another line: it would read as a joint)
      push(n * 4 + e, cost[s] + c, s);
    }
  }
  if (end < 0) return [[A.x, A.bus ? A.bus.y : A.y], [B.x, B.bus ? B.bus.y : B.y]];
  // Back along it, its corners, and its ends on the points themselves
  const cells = [];
  for (let s = end; s >= 0; s = from[s]) { const k = s >> 2; cells.push([k % W + G.x0, ((k / W) | 0) + G.y0]); }
  cells.reverse();
  const pts = cells.filter((p, i) => !i || i === cells.length - 1 || (p[0] - cells[i - 1][0]) * (cells[i + 1][1] - p[1]) !== (p[1] - cells[i - 1][1]) * (cells[i + 1][0] - p[0]));
  const put = (i, j, P) => {
    // (the first length keeps its way: only the corner after it moves with the point)
    const up = pts[i][0] === pts[j][0], n = pts.length;
    if (P.bus) pts[i][1] = P.bus.y;
    else { if (n > 2) pts[j][up ? 0 : 1] = up ? P.x : P.y; pts[i] = [P.x, P.y]; }
  };
  put(0, 1, A); put(pts.length - 1, pts.length - 2, B);
  if (pts.length === 2 && pts[0][0] !== pts[1][0] && pts[0][1] !== pts[1][1]) {
    const [p, q] = pts;
    if (Math.abs(p[0] - q[0]) < Math.abs(p[1] - q[1])) { if (A.bus) p[0] = q[0]; else if (B.bus) q[0] = p[0]; else { const m = (p[1] + q[1]) / 2; pts.splice(1, 0, [p[0], m], [q[0], m]); } }
    else { const m = (p[0] + q[0]) / 2; pts.splice(1, 0, [m, p[1]], [m, q[1]]); }
  } else if (pts.length === 3 && !A.bus && !B.bus) pts[1] = pts[0][0] === pts[1][0] ? [pts[0][0], pts[2][1]] : [pts[2][0], pts[0][1]];
  return pts;
}
// A binary heap of numbers by a cost
function heapOf() {
  const K = [], V = [];
  return {
    push(k, v) { let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; },
    pop() {
      if (!K.length) return undefined;
      const top = V[0], k = K.pop(), v = V.pop(), n = K.length;
      if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; }
      return top;
    },
  };
}
// A stub out from a point, the way with the most room
function stub(G, p) {
  const room = DIR.map(([dx, dy]) => { let s = 0; for (let n = 1; n < 16; n++) { const k = G.cy(p[1] + dy * n) * G.W + G.cx(p[0] + dx * n); s += G.base[k] + (G.v[k] || G.h[k] ? 8 : 0); } return s; });
  const u = DIR[room.indexOf(Math.min(...room))], n = [-u[1], u[0]], L = 7, end = [p[0] + u[0] * L, p[1] + u[1] * L], tip = [end[0] + u[0] * 2.3, end[1] + u[1] * 2.3];
  return { u, end, arrow: [[end[0] + n[0] * 1.2, end[1] + n[1] * 1.2], [end[0] - n[0] * 1.2, end[1] - n[1] * 1.2], tip],
    anchor: u[0] > 0 ? 'start' : u[0] < 0 ? 'end' : 'middle', text: [tip[0] + u[0] * 1.2, tip[1] + (u[1] > 0 ? 3 : u[1] < 0 ? -1.4 : 0.75)] };
}
/* Where a join's tag stands: beside its longest length that has room for it, above one that goes
   across, right (then left) of one that goes up; else over the middle of the longest. */
function tagAt(G, pts, s, textBox) {
  const legs = [];
  for (let i = 1; i < pts.length; i++) legs.push([pts[i - 1], pts[i], Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1])]);
  legs.sort((a, b) => b[2] - a[2]);
  let first = null;
  for (const [a, b] of legs) for (const t of [0.5, 0.3, 0.7, 0.15, 0.85]) {
    const m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], up = Math.abs(a[0] - b[0]) < Math.abs(a[1] - b[1]);
    for (const [x, y, anchor] of up ? [[m[0] + 1.4, m[1] + 0.75, 'start'], [m[0] - 1.4, m[1] + 0.75, 'end']] : [[m[0], m[1] - 1.2, 'middle'], [m[0], m[1] + 2.9, 'middle']]) {
      const q = { x, y, anchor, box: textBox({ t: 'tx', x, y, s, size: 2.1, anchor }) };
      first = first || q;
      if (G.clear(q.box)) return q;
    }
  }
  return first;
}
