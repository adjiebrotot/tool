/* Roads and cable trenches as networks you draw, the way a city builder lays roads.

   Each road or trench item is one straight piece between two points (its ends; the item keeps
   them as a centre, a bearing and a length L, so older designs read unchanged). Pieces connect
   by where their ends are, and how they connect is worked out here every time the design is
   laid out, never typed in:

     an end on its own          a dead end: kerbed with rounded corners (a road), an end wall (a
                                trench); a road end at the edge of the land runs out through it
     two ends at one point      straight on, or a bend: a road turns on an arc whose inside kerb
                                radius is the smaller of the two pieces' R, a trench meets square
     an end on another piece    a branch (a T): the kerb opens and turns into the branch on two
                                fillets of half the branch's R; a trench stops at the other's wall
     three or more ends         the two most nearly in line run straight through, the others
                                branch off them; with no such pair, a plain paved square

   analyse() gives each piece what its build() needs, in the piece's own frame (x along it from
   the start end, y to its left). The editing helpers (snap, add, move an end, split) work on the
   design and keep the pieces joined: an end dragged moves every end it meets.               */

import { DEFS, resolveParams } from './library.js';

export const ROUTE_TYPES = ['road', 'trench'];
export const TOL = 0.3;                 // ends this close meet
export const KERB = 0.15;
const D2R = Math.PI / 180;
const R2 = v => Math.round(v * 100) / 100;
const isRoute = it => it && ROUTE_TYPES.includes(it.type);
const perp = u => [-u[1], u[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const crs = (a, b) => a[0] * b[1] - a[1] * b[0];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const addv = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ang = v => Math.atan2(v[1], v[0]);
// The short way from angle a0 to a1
const sweep = (a0, a1) => { let s = a1 - a0; while (s > Math.PI) s -= 2 * Math.PI; while (s <= -Math.PI) s += 2 * Math.PI; return [a0, a0 + s]; };

export function paramsOf(it) { return resolveParams(DEFS[it.type], it.P || {}, {}); }
export function minLen(type) { return type === 'road' ? 2 : 1; }

/* ---- Ends ------------------------------------------------------------------------------------ */
export function endsOf(it, P) {
  const L = (P || paramsOf(it)).L, a = (it.rot || 0) * D2R, c = Math.cos(a), s = Math.sin(a);
  return [[it.x - c * L / 2, it.y - s * L / 2], [it.x + c * L / 2, it.y + s * L / 2]];
}
// Put a piece between two points (rounded to the centimetre, its bearing to a hundredth of a degree)
export function setEnds(it, a, b) {
  const L = dist(a, b);
  it.x = R2((a[0] + b[0]) / 2); it.y = R2((a[1] + b[1]) / 2);
  it.rot = Math.round(((ang(sub(b, a)) / D2R) % 360 + 360) % 360 * 100) / 100;
  it.P = Object.assign({}, it.P, { L: R2(L) });
}

function segsOf(d, type) {
  return d.items.filter(i => i.type === type).map(it => {
    const P = paramsOf(it), [a, b] = endsOf(it, P), L = P.L, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    return { it, id: it.id, P, a, b, u, L, W: P.W, R: P.R || 0, hw: P.W / 2 + (type === 'road' ? KERB : 0), road: type === 'road' };
  }).filter(s => s.L > 0.01);
}

/* ---- Analysis -------------------------------------------------------------------------------- */
export function analyse(d) {
  const out = {};
  const site = d.site || { W: 1e9, D: 1e9 };
  for (const type of ROUTE_TYPES) {
    const segs = segsOf(d, type);
    const info = new Map();
    for (const s of segs) {
      const mk = () => ({ kind: 'dead', trim: 0, kt: { 1: null, '-1': null }, ct: null });
      info.set(s, { ends: [mk(), mk()], jn: [], fil: [], arcs: [], pads: [], links: [] });
    }
    const ends = [];
    for (const s of segs) { ends.push({ s, k: 0, p: s.a, out: s.u }); ends.push({ s, k: 1, p: s.b, out: [-s.u[0], -s.u[1]] }); }
    // Group the ends that meet
    const grp = ends.map((_, i) => i), find = i => grp[i] === i ? i : (grp[i] = find(grp[i]));
    for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++)
      if (ends[i].s !== ends[j].s && dist(ends[i].p, ends[j].p) < TOL) grp[find(i)] = find(j);
    const groups = new Map();
    ends.forEach((e, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(e); });
    const E = e => info.get(e.s).ends[e.k];
    const link = (a, b, how) => { info.get(a).links.push({ id: b.id, how }); };

    for (const G of groups.values()) {
      if (G.length === 1) {
        const e = G[0], h = hostOf(segs, e);
        if (h) { tee(e, h.s, null); link(e.s, h.s, 'branch'); link(h.s, e.s, 'side'); continue; }
        const p = e.p, edge = 1.5;
        E(e).kind = type === 'road' && (p[0] < edge || p[1] < edge || p[0] > site.W - edge || p[1] > site.D - edge) ? 'open' : 'dead';
        continue;
      }
      const N = G.reduce((a, e) => [a[0] + e.p[0] / G.length, a[1] + e.p[1] / G.length], [0, 0]);
      // Ends that meet on the side of another piece (a crossroads drawn across it) all branch off it
      const hs = G.map(e => hostOf(segs.filter(q => !G.some(f => f.s === q)), e));
      if (hs.every(Boolean) && hs.every(q => q.s === hs[0].s)) {
        for (const e of G) { tee(e, hs[0].s, null); link(e.s, hs[0].s, 'branch'); link(hs[0].s, e.s, 'side'); }
        for (const a of G) for (const b of G) if (a.s !== b.s) link(a.s, b.s, 'end');
        continue;
      }
      if (G.length === 2) {
        const [e1, e2] = G, c = dot(e1.out, e2.out);
        link(e1.s, e2.s, 'end'); link(e2.s, e1.s, 'end');
        if (c < -Math.cos(5 * D2R)) { E(e1).kind = E(e2).kind = 'through'; continue; }
        if (c < Math.cos(25 * D2R)) { bend(e1, e2, N); continue; }
      }
      // Three or more: the pair most nearly in line runs through, the rest branch off it
      let best = null;
      for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) {
        const c = dot(G[i].out, G[j].out);
        if (!best || c < best.c) best = { i, j, c };
      }
      for (const a of G) for (const b of G) if (a !== b && a.s !== b.s && !info.get(a.s).links.some(l => l.id === b.s.id)) link(a.s, b.s, 'end');
      if (G.length >= 3 && best.c < -Math.cos(25 * D2R)) {
        const A = G[best.i], B = G[best.j];
        E(A).kind = E(B).kind = 'through';
        // Not quite in line: a little paving fills the outside of the kink
        if (type === 'road' && best.c > -Math.cos(3 * D2R)) info.get(A.s).pads.push({ p: N, r: Math.max(A.s.W, B.s.W) / 2 });
        for (const e of G) if (e !== A && e !== B) tee(e, A.s, N, B.s);
        continue;
      }
      // A paved square where they meet
      const owner = G.map(e => e.s).sort((a, b) => a.id < b.id ? -1 : 1)[0];
      const wmax = Math.max(...G.map(e => e.s.W));
      for (const e of G) { E(e).kind = 'hub'; if (e.s.road) E(e).kt = { 1: wmax / 2 + 0.5, '-1': wmax / 2 + 0.5 }; else E(e).trim = -wmax / 2; }
      if (type === 'road') info.get(owner).pads.push({ p: N, r: wmax * 0.6 + 0.5 });
    }

    // A bend between two ends meeting at N
    function bend(e1, e2, N) {
      const s1 = e1.s, s2 = e2.s, owner = s1.id < s2.id ? e1 : e2, other = owner === e1 ? e2 : e1;
      E(e1).kind = E(e2).kind = 'bend';
      if (!s1.road) {   // trenches meet square: one runs on to cover the corner, the other stops at its wall
        E(owner).trim = -owner.s.W / 2;
        E(other).trim = owner.s.W / 2;
        return;
      }
      const theta = Math.acos(Math.max(-1, Math.min(1, dot(e1.out, e2.out)))), phi = Math.PI - theta, tn = Math.tan(phi / 2);
      const Wm = (s1.W + s2.W) / 2;
      let Rc = Math.min(s1.R, s2.R) + Wm / 2, t = Rc * tn;
      const tmax = 0.48 * Math.min(s1.L, s2.L);
      if (t > tmax) { t = tmax; Rc = t / tn; }
      E(e1).trim = E(e2).trim = t;
      const bis = norm2([e1.out[0] + e2.out[0], e1.out[1] + e2.out[1]]);
      const C = addv(N, bis, Rc / Math.cos(phi / 2));
      const [a0, a1] = sweep(ang(sub(addv(N, owner.out, t), C)), ang(sub(addv(N, other.out, t), C)));
      // Which side of the owner the inside of the turn is on, for one-sided kerbs
      const sIn = dot(sub(C, N), perp(owner.s.u)) > 0 ? 1 : -1;
      info.get(owner.s).arcs.push({ C, a0, a1, ri: Math.max(0, Rc - Wm / 2), ro: Rc + Wm / 2, rc: Rc, sIn });
    }

    // An end e branching off host h (at N where three meet; h2 the piece running on through N)
    function tee(e, h, N, h2) {
      const out = e.out, A0 = crs(h.u, out), sd = A0 > 0 ? 1 : -1, A = Math.abs(A0);
      if (A < 0.34) { E(e).kind = 'through'; return; }   // all but along it: no branch to make
      // Where the branch's centre line crosses the host's
      const s = N ? 0 : crs(h.u, sub(e.p, h.a)) / A0;
      const F = N || sub(e.p, [out[0] * s, out[1] * s]);
      const s0 = dot(sub(e.p, F), out);           // the branch end, measured out from F
      const n = perp(out), ph = perp(h.u), Bn = sd * dot(ph, n), half = h.W / 2;
      const bw = e.s.W / 2, en = E(e);
      en.kind = 'tee';
      if (!e.s.road) { en.trim = half / A - s0; return; }
      const r = Math.max(0, Math.min(9, e.s.R / 2));
      const tEdge = o => (half - o * Bn) / A;   // where a branch edge meets the host's kerb line
      en.trim = Math.min(tEdge(bw), tEdge(-bw)) - s0;
      en.ct = half / A - s0;
      // Which local side of the branch each edge is (+n is its left if F is at its start)
      const leftIsN = e.k === 0 ? 1 : -1;
      const hosts = h2 ? [h, h2] : [h];
      for (const o of [bw, -bw]) {
        const so = Math.sign(o), corner = addv(addv(F, out, tEdge(o)), n, o);
        let tk, hk;
        if (r >= 0.3) {
          const off = o + so * r, tq = (half + r - off * Bn) / A;
          const Q = addv(addv(F, out, tq), n, off);
          const onHost = sub(Q, [sd * ph[0] * r, sd * ph[1] * r]), onBr = sub(Q, [so * n[0] * r, so * n[1] * r]);
          tk = dot(sub(onBr, F), out); hk = onHost;
          const [a0, a1] = sweep(ang(sub(onHost, Q)), ang(sub(onBr, Q)));
          const fil = { C: Q, r, a0, a1, h: Math.max(0.3, dist(Q, corner) - r + 0.3), sd: 0 };
          // Drawn by the host piece the fillet's foot falls on
          const hh = hosts.find(q => { const x = dot(sub(onHost, q.a), q.u); return x > -0.05 && x < q.L + 0.05; }) || h;
          info.get(hh).fil.push(Object.assign(fil, { host: hh, side: sd * Math.sign(dot(ph, perp(hh.u))) }));
        } else { tk = tEdge(o); hk = corner; }
        en.kt[so * leftIsN] = tk - s0;
        for (const q of hosts) {
          const x = dot(sub(hk, q.a), q.u), side = sd * Math.sign(dot(ph, perp(q.u)));
          info.get(q).jn.push({ x, side, edge: true });
        }
      }
      // Pair the two edges of this branch into one kerb gap on each host
      for (const q of hosts) { const J = info.get(q).jn, b = J.pop(), a = J.pop(); J.push({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), side: a.side }); }
    }

    // Into each piece's own frame
    for (const s of segs) {
      const I = info.get(s), yaw = (s.it.rot || 0) * D2R, c = Math.cos(yaw), si = Math.sin(yaw);
      const loc = p => { const dx = p[0] - s.it.x, dy = p[1] - s.it.y; return [dx * c + dy * si, -dx * si + dy * c]; };
      for (const en of I.ends) { for (const k of [1, -1]) if (en.kt[k] == null) en.kt[k] = en.trim; if (en.ct == null) en.ct = en.trim; }
      out[s.id] = {
        ends: I.ends,
        gaps: I.jn.map(j => ({ x0: j.x0 - s.L / 2, x1: j.x1 - s.L / 2, side: j.side })),
        fil: I.fil.map(f => { const C = loc(f.C); return { cx: C[0], cy: C[1], r: f.r, a0: f.a0 - yaw, a1: f.a1 - yaw, h: f.h, side: f.side }; }),
        arcs: I.arcs.map(a => { const C = loc(a.C); return { cx: C[0], cy: C[1], ri: a.ri, ro: a.ro, rc: a.rc, a0: a.a0 - yaw, a1: a.a1 - yaw, sIn: a.sIn }; }),
        pads: I.pads.map(p => { const C = loc(p.p); return { x: C[0], y: C[1], r: p.r }; }),
        links: I.links,
      };
    }
  }
  return out;
}
function norm2(v) { const L = Math.hypot(v[0], v[1]) || 1; return [v[0] / L, v[1] / L]; }

// The piece an end lands on from the side: within its width, between its ends, not along it
function hostOf(segs, e) {
  let best = null;
  for (const h of segs) {
    if (h === e.s) continue;
    const t = dot(sub(e.p, h.a), h.u), dd = Math.abs(crs(h.u, sub(e.p, h.a)));
    if (t < 0.3 || t > h.L - 0.3 || dd > h.hw + 0.35) continue;
    if (Math.abs(crs(h.u, e.out)) < Math.sin(25 * D2R)) continue;
    if (!best || dd < best.dd) best = { s: h, dd };
  }
  return best;
}

/* ---- Snapping -------------------------------------------------------------------------------- */
/* The point a pointer at p (model metres) snaps to on the network of this type, within r: an
   end of a piece (a node) first, then a point on a piece's centre line. skip: ids to leave out.
   Gives back { p, kind: 'node' | 'line', id, P } or null. */
export function snapRoute(d, type, p, r, skip = []) {
  let best = null;
  const segs = segsOf(d, type).filter(s => !skip.includes(s.id));
  for (const s of segs) for (const q of [s.a, s.b]) {
    const dd = dist(p, q);
    if (dd < r && (!best || dd < best.dd)) best = { p: [R2(q[0]), R2(q[1])], kind: 'node', id: s.id, P: s.P, dd };
  }
  if (best) return best;
  for (const s of segs) {
    const t = dot(sub(p, s.a), s.u), dd = Math.abs(crs(s.u, sub(p, s.a)));
    if (t <= 0 || t >= s.L || dd > Math.max(r, s.W / 2)) continue;
    // On the centre line, at a whole half metre from its start where that is near enough
    const tr = Math.round(t * 2) / 2, tt = Math.abs(tr - t) * 3 < r ? tr : t;
    const q = addv(s.a, s.u, tt);
    if (!best || dd < best.dd) best = { p: [R2(q[0]), R2(q[1])], kind: 'line', id: s.id, P: s.P, dd };
  }
  return best;
}

/* ---- Editing --------------------------------------------------------------------------------- */
function nextDesig(d, base) { let n = 1; while (d.items.some(i => i.desig === base + n)) n++; return base + n; }
function nextId(d, p) { d.seq = (d.seq || 1) + 1; return p + d.seq; }

// Where segment a-b crosses segment c-e (strictly inside both), as [t along a-b, point, sin of the angle]
function crossing(a, b, c, e) {
  const r = sub(b, a), s = sub(e, c), den = crs(r, s);
  if (Math.abs(den) < 1e-9) return null;
  const t = crs(sub(c, a), s) / den, u = crs(sub(c, a), r) / den;
  const La = Math.hypot(r[0], r[1]), Lc = Math.hypot(s[0], s[1]);
  if (t * La < 0.5 || (1 - t) * La < 0.5 || u * Lc < 0.5 || (1 - u) * Lc < 0.5) return null;
  return { t: t * La, p: addv(a, r, t), sin: Math.abs(den) / (La * Lc) };
}

/* Draw a piece of road or trench from a to b. It takes its width (and a road its radius, a trench
   its depth) from a piece it starts or ends on, and its name too; where it crosses a piece of its
   own kind it is cut in two there, so both halves branch off it (a crossroads); where a trench
   crosses a road, the cables go under in a duct crossing. Gives back the ids it made. */
export function addRoute(d, type, a, b, opts = {}) {
  const L = dist(a, b);
  if (L < minLen(type) - 1e-6) return [];
  const segs = segsOf(d, type);
  const near = [snapRoute(d, type, a, TOL), snapRoute(d, type, b, TOL)].find(Boolean);
  const src = near ? d.items.find(i => i.id === near.id) : null;
  const P = {};
  if (src) { for (const k of type === 'road' ? ['W', 'R', 'kerb'] : ['W', 'D']) if (src.P && src.P[k] != null) P[k] = src.P[k]; }
  Object.assign(P, opts.P || {});
  const desig = src ? src.desig : nextDesig(d, type === 'road' ? 'RD' : 'W');
  if (src) P.tag = 'off';
  // Cut where it crosses its own kind
  const cuts = [];
  for (const s of segs) { const x = crossing(a, b, s.a, s.b); if (x) cuts.push(x.t); }
  cuts.sort((p, q) => p - q);
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], stops = [0, ...cuts, L], ids = [];
  for (let i = 0; i < stops.length - 1; i++) {
    if (stops[i + 1] - stops[i] < 0.3) continue;
    const it = { id: nextId(d, 'i'), type, x: 0, y: 0, rot: 0, desig, P: Object.assign({}, P) };
    if (ids.length) it.P.tag = 'off';
    setEnds(it, addv(a, u, stops[i]), addv(a, u, stops[i + 1]));
    const yd = nearestYard(d, it.x, it.y);
    if (yd) it.yard = yd;
    d.items.push(it); ids.push(it.id);
  }
  ductCrossings(d, ids);
  return ids;
}
function nearestYard(d, x, y) {
  let best = null, bd = Infinity;
  for (const yd of d.yards) { const dd = Math.hypot(yd.x - x, yd.y - y); if (dd < bd) { bd = dd; best = yd.id; } }
  return best;
}

/* Where a trench crosses a road, the trench stops either side and a duct crossing takes the
   cables under: for the pieces named in ids (new or moved), at any angle. */
export function ductCrossings(d, ids) {
  const touch = new Set(ids);
  for (let guard = 0; guard < 100; guard++) {
    let changed = false;
    const roads = segsOf(d, 'road'), trenches = segsOf(d, 'trench'), ducts = d.items.filter(i => i.type === 'duct');
    outer: for (const T of trenches) for (const Rd of roads) {
      if (!touch.has(T.id) && !touch.has(Rd.id)) continue;
      const x = crossing(T.a, T.b, Rd.a, Rd.b);
      if (!x || x.sin < 0.3) continue;
      if (ducts.some(q => Math.hypot(q.x - x.p[0], q.y - x.p[1]) < 1.5)) continue;
      const hs = (Rd.W / 2 + KERB) / x.sin + 0.3, c0 = Math.max(0, x.t - hs), c1 = Math.min(T.L, x.t + hs);
      const keep = [[0, c0], [c1, T.L]].filter(([p, q]) => q - p >= 0.5);
      const idx = d.items.indexOf(T.it);
      d.items.splice(idx, 1);
      keep.forEach(([p, q], i) => {
        const it = JSON.parse(JSON.stringify(T.it));
        if (i) { it.id = nextId(d, 'i'); it.P.tag = 'off'; }
        setEnds(it, addv(T.a, T.u, p), addv(T.a, T.u, q));
        d.items.push(it); touch.add(it.id);
      });
      const dc = { id: nextId(d, 'i'), type: 'duct', x: 0, y: 0, rot: 0, desig: nextDesig(d, 'DC'), P: { n: T.W >= 1.1 ? 6 : 4 } };
      setEnds(dc, addv(T.a, T.u, c0), addv(T.a, T.u, c1));
      if (T.it.yard) dc.yard = T.it.yard;
      d.items.push(dc);
      changed = true;
      break outer;
    }
    if (!changed) break;
  }
}

// The ends of pieces of this type at point p
function endsAt(d, type, p) {
  const out = [];
  for (const it of d.items) if (it.type === type) { const e = endsOf(it); for (const k of [0, 1]) if (dist(e[k], p) < TOL) out.push({ it, k, e }); }
  return out;
}
// Pieces too short to keep go, so a node dragged onto the far end of its piece merges them
function dropShort(d, type) { d.items = d.items.filter(i => i.type !== type || paramsOf(i).L >= minLen(type) - 0.01); }

/* Move the node at `from` (every end of this type there) to `to`. */
export function moveNode(d, type, from, to) {
  const hit = endsAt(d, type, from);
  for (const h of hit) { const e = endsOf(h.it); e[h.k] = to; setEnds(h.it, e[0], e[1]); }
  dropShort(d, type);
  ductCrossings(d, hit.map(h => h.it.id));
  return hit.length;
}

/* Split a piece at point p (put on its centre line) into two that meet there. Gives back the point. */
export function splitRoute(d, id, p) {
  const it = d.items.find(i => i.id === id);
  if (!isRoute(it)) return null;
  const [a, b] = endsOf(it), L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const t = Math.max(0.5, Math.min(L - 0.5, dot(sub(p, a), u))), m = addv(a, u, t);
  const two = JSON.parse(JSON.stringify(it));
  two.id = nextId(d, 'i'); two.P.tag = 'off';
  setEnds(it, a, m); setEnds(two, m, b);
  d.items.splice(d.items.indexOf(it) + 1, 0, two);
  return [m[0], m[1]];
}

/* Move a whole piece by dx, dy: the pieces it meets end to end stretch to follow, and branches
   that start on it slide with it. */
export function moveRoute(d, id, dx, dy) {
  const it = d.items.find(i => i.id === id);
  if (!isRoute(it)) return;
  const [a, b] = endsOf(it), segs = segsOf(d, it.type).filter(s => s.id !== id);
  const L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], hw = paramsOf(it).W / 2 + (it.type === 'road' ? KERB : 0) + 0.35;
  const move = [];
  for (const s of segs) {
    const e = [s.a, s.b];
    let hit = false;
    for (const k of [0, 1]) {
      const p = e[k], t = dot(sub(p, a), u);
      if (dist(p, a) < TOL || dist(p, b) < TOL || (t > 0.3 && t < L - 0.3 && Math.abs(crs(u, sub(p, a))) < hw)) { e[k] = [p[0] + dx, p[1] + dy]; hit = true; }
    }
    if (hit) move.push([s, e]);
  }
  it.x = R2(it.x + dx); it.y = R2(it.y + dy);
  for (const [s, e] of move) setEnds(s.it, e[0], e[1]);
  dropShort(d, it.type);
  ductCrossings(d, [id, ...move.map(m => m[0].id)]);
}
