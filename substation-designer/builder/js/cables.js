/* Cables in the trenches. The trenches and duct crossings on the plan are a network the cables run
   in; this works out which cables the design needs, routes each one along that network by the
   shortest way, and gives every trench piece the cables it carries and how full that leaves it.

   The cables a design implies (a concept-stage list, one entry per run of like cables):
     control   each marshalling kiosk to the control building, four multicores for every bay it
               serves (CT, VT, breaker and disconnector circuits); each transformer's marshalling
               box, four; each switchgear building or indoor board, two for every panel
     LV power  each auxiliary transformer and standby generator to the control building (the
               station's LVAC board); a transformer whose LV winding is cabled (its cable box), three
               cables a phase group to the switchgear building or board its LV side feeds
     drawn     every power, neutral or control cable run by hand lies in the trenches it runs along
               (conductors.js), and is counted in their fill

   A cable leaves the network where it reaches the plant it serves: the plant must stand within
   REACH of a trench or duct (its footprint to the trench's), else the cable has no route. The
   fill of a piece is the sum of its cables' squared diameters over its clear section (the width
   between its walls by its depth below the covers), a square packing; FULL is the most a trench
   is filled at concept stage, leaving room for cables added later and for heat to get away.

   Findings (rules.js): a cable with no route (cable-route), one run by hand outside the trenches
   (cable-off), a trench filled past FULL (trench-full).
   What a trench carries shows in its Properties and in the cable schedule. */

import { endsOf, paramsOf, wallT } from './net.js';
import { feedsOf } from './model.js';
import { isTx, windsOf, isLow, mvaOf, twoEnded } from './windings.js';
import { inTrench } from './parts/connection.js';

export const REACH = 3;           // plant this close to a trench (m) has its cables pulled in
export const FULL = 0.4;          // fill of a trench's clear section at concept stage
// (a metre of cable laid outside a trench counts as this many inside one: a cable takes the trench
// that reaches its plant before one that passes near it)
const OUT = 10;
const TOL = 1.0;   // ends this close meet (a stub set to one side of the trench it runs into)
export const CABLE_D = { ctrl: 0.025, lv: 0.05, mv: 0.07, hv: 0.11 };

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function projOn(p, a, b) {
  const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2));
  return { t, q: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] };
}
// The least distance from a polygon (or a point) to a segment
function polySeg(pg, a, b) {
  let m = Infinity;
  for (const p of pg) m = Math.min(m, dist(p, projOn(p, a, b).q));
  if (pg.length > 2) {
    let inside = false;
    for (const p of [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]) {
      let c = false;
      for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) { const [xi, yi] = pg[i], [xj, yj] = pg[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c; }
      if (c) inside = true;
    }
    if (inside) return 0;
    for (let i = 0; i < pg.length; i++) { const e = pg[i], f = pg[(i + 1) % pg.length]; for (const p of [a, b]) m = Math.min(m, dist(p, projOn(p, e, f).q)); }
  }
  return m;
}

/* The network: pieces (trench or duct, with ends a, b and half width), the points on each in
   order along it (its ends and where others join it), merged into nodes; edges between neighbours. */
export function network(d) {
  const pieces = [];
  for (const it of d.items) {
    if (it.type !== 'trench' && it.type !== 'duct') continue;
    const P = paramsOf(it), [a, b] = endsOf(it, P), L = dist(a, b);
    if (L < 0.05) continue;
    const W = it.type === 'trench' ? P.W : Math.max(0.3, (P.n > 3 ? Math.ceil(P.n / 2) : P.n) * (P.d + P.gap));
    pieces.push({ it, a, b, L, hw: W / 2, W, P });
  }
  const nodes = [], nodeAt = p => {
    for (let i = 0; i < nodes.length; i++) if (dist(nodes[i], p) < TOL) return i;
    nodes.push(p); return nodes.length - 1;
  };
  const links = [];   // an end that joins another piece from the side, to the point on it
  for (const s of pieces) {
    const on = [{ t: 0, p: s.a }, { t: s.L, p: s.b }];
    for (const o of pieces) {
      if (o === s) continue;
      for (const p of [o.a, o.b]) {
        const { t, q } = projOn(p, s.a, s.b);
        if (t > 0.001 && t < 0.999 && dist(p, q) <= s.hw + 1.0) { on.push({ t: t * s.L, p: q }); links.push([p, q]); }
      }
    }
    on.sort((x, y) => x.t - y.t);
    s.pts = on.map(x => ({ t: x.t, n: nodeAt(x.p) }));
  }
  const lk = links.map(([p, q]) => [nodeAt(p), nodeAt(q), dist(p, q)]);
  const adj = nodes.map(() => []);
  for (const [i, j, w] of lk) if (i !== j) { adj[i].push({ n: j, w, s: null }); adj[j].push({ n: i, w, s: null }); }
  for (const s of pieces) for (let i = 0; i < s.pts.length - 1; i++) {
    const A = s.pts[i], B = s.pts[i + 1], w = B.t - A.t;
    if (A.n === B.n) continue;
    adj[A.n].push({ n: B.n, w, s, t0: A.t, t1: B.t });
    adj[B.n].push({ n: A.n, w, s, t0: B.t, t1: A.t });
  }
  return { pieces, nodes, adj };
}

// Where plant joins the network: every piece within REACH of its footprint, the point on it nearest
// the plant's centre and the gap to it (the cable runs that far outside the trench)
function attach(N, foot, reach = REACH, from = null) {
  const out = [], c = from || foot.reduce((a, p) => [a[0] + p[0] / foot.length, a[1] + p[1] / foot.length], [0, 0]);
  for (const s of N.pieces) {
    const g = Math.max(0, polySeg(foot, s.a, s.b) - s.hw);
    if (g > reach) continue;
    const { t, q } = projOn(c, s.a, s.b);
    out.push({ g, s, t: t * s.L, q });
  }
  return out;
}

// The shortest way between two plant's attach points, as the pieces it uses and its length (null if none)
function route(N, As, Bs) {
  if (!As.length || !Bs.length) return null;
  // A virtual start and end, joined to the nodes either side of each attach point on its piece
  const n0 = N.nodes.length, n1 = n0 + 1, adj = N.adj.map(l => l.slice());
  adj.push([], []);
  let best = null;
  for (const A of As) for (const B of Bs) if (A.s === B.s) { const L = Math.abs(A.t - B.t) + OUT * (A.g + B.g); if (!best || L < best.len) best = { len: L, ids: [A.s.it.id], pts: [A.q, B.q] }; }
  const hook = (X, v, out) => {
    const pts = X.s.pts;
    for (let i = 0; i < pts.length - 1; i++) if (X.t >= pts[i].t - 1e-6 && X.t <= pts[i + 1].t + 1e-6) {
      for (const P of [pts[i], pts[i + 1]]) {
        const w = Math.abs(P.t - X.t) + OUT * X.g;
        if (out) adj[v].push({ n: P.n, w, s: X.s, q: X.q }); else adj[P.n].push({ n: v, w, s: X.s, q: X.q });
      }
      break;
    }
  };
  for (const A of As) hook(A, n0, true);
  for (const B of Bs) hook(B, n1, false);
  const D = new Array(adj.length).fill(Infinity), prev = new Array(adj.length).fill(null), done = new Array(adj.length).fill(false);
  D[n0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < D.length; i++) if (!done[i] && D[i] < Infinity && (u < 0 || D[i] < D[u])) u = i;
    if (u < 0 || u === n1) break;
    done[u] = true;
    for (const e of adj[u]) if (D[u] + e.w < D[e.n]) { D[e.n] = D[u] + e.w; prev[e.n] = { u, s: e.s, q: e.q }; }
  }
  if (D[n1] < Infinity && (!best || D[n1] < best.len)) {
    const ids = new Set(), pts = [];
    for (let v = n1; prev[v]; v = prev[v].u) { if (prev[v].s) ids.add(prev[v].s.it.id); if (prev[v].q) pts.push(prev[v].q); if (prev[v].u < n0) pts.push(N.nodes[prev[v].u]); }
    best = { len: D[n1], ids: [...ids], pts: pts.reverse() };
  }
  return best;
}

/* The way between two places along the trenches, for a cable drawn from one to the other (its ends
   within BY of a trench, laid in the ground up to it; an end off the site, far[i], from wherever
   the trenches come nearest it): { pts, ids }, or null where none leads there. */
const BY = 15;
export function along(N, a, b, far = []) {
  const by = (p, i) => { const l = attach(N, [p], far[i] ? Infinity : BY); return far[i] ? l.sort((x, y) => x.g - y.g).slice(0, 1) : l; };
  const r = route(N, by(a, 0), by(b, 1));
  return r && r.pts && (far.some(Boolean) || r.len < 6 * dist(a, b) + 60) ? { ids: r.ids, pts: r.pts.filter((p, i, l) => !i || dist(p, l[i - 1]) > 0.02) } : null;
}

/* Whether the trenches lead from one place to another with both within REACH of one: a, b each
   { foot, p }, the outline it is reached by and where on it the cable goes. */
export function served(N, a, b) {
  return !!route(N, attach(N, a.foot, REACH, a.p), attach(N, b.foot, REACH, b.p));
}
export const reaches = (N, a) => attach(N, a.foot, REACH, a.p).length > 0;
/* How far a cable runs outside the trenches, past what it needs to reach one at each end: free(p)
   says where it may (its own plant's ground, outside the fence). */
export function outside(N, path, free) {
  let run = 0, off = 0;
  const L = path.slice(1).reduce((s, q, i) => s + dist(path[i], q), 0);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], l = dist(a, b), n = Math.max(1, Math.ceil(l / 0.5));
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], at = run + l * t;
      if (at < REACH || L - at < REACH || free(p) || N.pieces.some(s => dist(p, projOn(p, s.a, s.b).q) <= s.hw + 0.6)) continue;
      off += l / n;
    }
    run += l;
  }
  return off;
}

const isSw = it => it.type === 'bld' && /switchgear/i.test(String((it.P && it.P.label) || ''));

/* The cables of the design, each routed. foot(R) gives an item's plan outline (rules.js itemFoot);
   S the layout. Gives { list, byPiece } where list holds { from, to, ids (owners), kind, n, D, len,
   via (piece ids), ok } and byPiece { [trench id]: { n, fill, cables: [index in list] } }. */
export function cableRoutes(d, S, foot) {
  const N = network(d), list = [];
  const R = id => S.items && S.items[id];
  const roots = d.items.filter(i => i.type === 'bld' && !isSw(i) && R(i.id));
  const root = roots[0] || null;
  const footOf = it => { try { return foot(R(it.id)); } catch (e) { return [[it.x, it.y]]; } };
  const add = (from, to, kind, n, why) => list.push({ from, to, kind, n, D: CABLE_D[kind], why });
  const rootRef = root ? { id: root.id, name: root.desig || 'B1', foot: footOf(root) } : null;
  const ref = it => ({ id: it.id, name: it.desig || it.type, foot: footOf(it) });
  if (rootRef) {
    for (const it of d.items) {
      if (!R(it.id)) continue;
      if (it.type === 'kiosk') add(ref(it), rootRef, 'ctrl', 4 * Math.max(1, (it.bays || []).length), 'Bay control and protection');
      else if (isTx(it.type) || twoEnded(it.type)) add(ref(it), rootRef, 'ctrl', 4, 'Transformer marshalling');
      else if (isSw(it)) add(ref(it), rootRef, 'ctrl', 16, 'Switchgear control');
      else if (it.type === 'aux') add(ref(it), rootRef, 'lv', 1, 'LVAC supply');
      else if (it.type === 'syncon') add(ref(it), rootRef, 'ctrl', 8, 'Condenser control and protection');
      else if (it.type === 'dg') add(ref(it), rootRef, 'lv', 1, 'Standby supply');
    }
    for (const yi of S.yards || []) if (yi.house) add({ id: yi.id, name: yi.yard.name, foot: yi.house }, rootRef, 'ctrl', 2 * Math.max(1, yi.yard.bays.length), 'Switchgear control');
  }
  // A cabled LV winding to the switchgear its LV side feeds (a board's house, or a switchgear building)
  for (const it of d.items) for (const w of windsOf(it.type).filter(isLow)) {
    const Rt = R(it.id);
    if (!Rt || !(Rt.out && Rt.out.cable && Rt.out.cable[w])) continue;
    // (fed by a cable run by hand: that is counted with the drawn ones)
    if ((S.yards || []).some(yi => yi.yard.bays.some(b => feedsOf(b).some(f => f.item === it.id && f.w === w && f.by)))) continue;
    let to = null;
    for (const yi of S.yards || []) if (yi.house && yi.yard.bays.some(b => feedsOf(b).some(f => f.item === it.id && f.w === w))) to = { id: yi.id, name: yi.yard.name, foot: yi.house };
    if (!to) { const sw = d.items.find(i => isSw(i) && R(i.id)); if (sw) to = ref(sw); }
    // (a cable a phase for each 0.7 kA at medium voltage, 1 kA above it, as single cores are rated)
    const kv = +Rt.P[w] || 33, kA = (mvaOf(Rt.P, w) || 60) / (Math.sqrt(3) * kv), hv = kv > 36;
    if (to) add(ref(it), to, hv ? 'hv' : 'mv', 3 * Math.max(1, Math.ceil(kA / (hv ? 1 : 0.7))), 'Transformer ' + w.toUpperCase() + ' cables');
  }
  // A cabled HV winding fed from an indoor board (a GIS hall): the HV cables from the hall to it
  for (const it of d.items) {
    const Rt = R(it.id);
    if (!isTx(it.type) || !Rt) continue;
    for (const yi of S.yards || []) if (yi.house && yi.yard.bays.some(b => feedsOf(b).some(f => f.item === it.id && f.w === 'hv' && !f.by)))
      add({ id: yi.id, name: yi.yard.name, foot: yi.house }, ref(it), 'hv', 3, 'Transformer HV cables');
  }
  for (const c of list) {
    const A = attach(N, c.from.foot), B = attach(N, c.to.foot), r = route(N, A, B);
    c.ok = !!r; c.len = r ? Math.round(r.len) : null; c.via = r ? r.ids : [];
    c.miss = !A.length ? c.from : !B.length ? c.to : null;
  }
  // Drawn cables, in the pieces they run along: those the engine routed them by, and for one bent by
  // hand every piece its way follows
  for (const Rw of Object.values(S.wires || {})) {
    const it = Rw.item;
    if (!inTrench(Rw.P.kind)) continue;
    const via = Rw.via || N.pieces.filter(s => Rw.bends.some((q, i, l) => i && dist(l[i - 1], q) > 0.3 && [l[i - 1], q, [(l[i - 1][0] + q[0]) / 2, (l[i - 1][1] + q[1]) / 2]].every(p => dist(p, projOn(p, s.a, s.b).q) <= s.hw + 0.05))).map(s => s.it.id);
    const one = Rw.P.kind !== 'cable', n = one ? 1 : (Rw.P.ph === '1' ? 1 : 3) * Rw.P.n;
    const nm = i => (Rw.ends[i] ? Rw.ends[i].label : 'loose end').replace(/, (cable|base|cable entry|marshalling box|terminal box|switchgear cables)$/, '');
    list.push({ from: { id: it.id, name: nm(0) }, to: { id: it.id, name: nm(1) }, kind: one ? Rw.P.kind : 'mv', n, D: Rw.P.d / 1000, why: it.desig || 'Drawn cable', drawn: true, via, ok: true, len: Math.round(Rw.out.run) });
  }
  const byPiece = {};
  for (const s of N.pieces) {
    const Wi = s.it.type === 'trench' ? Math.max(0.1, s.W - 2 * wallT(s.W)) : s.W, Di = s.it.type === 'trench' ? Math.max(0.1, s.P.D - 0.1 - s.P.coverT) : 1;
    byPiece[s.it.id] = { n: 0, fill: 0, cables: [], area: Wi * Di, duct: s.it.type === 'duct' };
  }
  list.forEach((c, i) => {
    for (const id of c.via) { const B = byPiece[id]; if (!B) continue; B.n += c.n; B.fill += c.n * c.D * c.D / B.area; B.cables.push(i); }
  });
  for (const B of Object.values(byPiece)) B.fill = Math.round(B.fill * 1000) / 1000;
  // A short joint piece (under 1.5 m) between two pieces that carry cables carries them too
  for (const sp of N.pieces) {
    const B = byPiece[sp.it.id];
    if (B.n || sp.L >= 1.5) continue;
    const touches = o => [o.a, o.b].some(p => [sp.a, sp.b].some(q => dist(p, q) < TOL) || dist(p, projOn(p, sp.a, sp.b).q) < sp.hw + 1) || [sp.a, sp.b].some(q => dist(q, projOn(q, o.a, o.b).q) < o.hw + 1);
    const nb = N.pieces.filter(o => o !== sp && byPiece[o.it.id].n && touches(o));
    if (nb.length) { const m = nb.reduce((a, o) => byPiece[o.it.id].n > byPiece[a.it.id].n ? o : a); B.n = byPiece[m.it.id].n; B.fill = byPiece[m.it.id].fill; B.cables = byPiece[m.it.id].cables.slice(); B.joint = true; }
  }
  return { list, byPiece };
}

export const KIND_WORD = { ctrl: 'Control multicore', lv: 'LV power', neu: 'Neutral cable', mv: 'Power cable', hv: 'HV power cable' };
