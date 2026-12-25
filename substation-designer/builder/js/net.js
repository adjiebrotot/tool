/* Roads, cable trenches and fences as networks you draw, the way a city builder lays roads.

   Each road, trench or fence item is one straight piece between two points (its ends; the item keeps
   them as a centre, a bearing and a length L, so older designs read unchanged). Pieces connect
   by where their ends are, and how they connect is worked out here every time the design is
   laid out, never typed in:

     an end on its own          a dead end: kerbed with rounded corners (a road), an end wall (a
                                trench); a road end at the edge of the land runs out through it
     two ends at one point      straight on, or a bend: a road turns on an arc whose inside kerb
                                radius is the smaller of the two pieces' R, a trench meets square
                                (a road widened for a vehicle, P.widen, has a second, wider arc
                                inside it: wide in the arc, and wt how far back it starts)
     an end on another piece    a branch (a T): the kerb opens and turns into the branch on two
                                fillets of half the branch's R; a trench stops at the other's wall
     three or more ends         the two most nearly in line run straight through, the others
                                branch off them; with no such pair, a plain paved square

   analyse() gives each piece what its build() needs, in the piece's own frame (x along it from
   the start end, y to its left); how the pieces of a fence meet is in perimeter.js. The editing helpers (snap, add, move an end, split) work on the
   design and keep the pieces joined: an end dragged moves every end it meets.               */

import { DEFS, resolveParams } from './library.js';
import { sdist } from './plot.js';
import { VEH, bendWiden } from './parts/civil.js';
import { fenceNet, holdGates } from './perimeter.js';

export const ROUTE_TYPES = ['road', 'trench', 'fence'];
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

// How wide a piece is on the ground (a fence has no width of its own)
export const wideOf = (type, P) => type === 'fence' ? 0.1 : P.W;
function segsOf(d, type) {
  return d.items.filter(i => i.type === type).map(it => {
    const P = paramsOf(it), [a, b] = endsOf(it, P), L = P.L, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    return { it, id: it.id, P, a, b, u, L, W: wideOf(type, P), R: P.R || 0, hw: wideOf(type, P) / 2 + (type === 'road' ? KERB : 0), road: type === 'road' };
  }).filter(s => s.L > 0.01);
}

/* The paving inside the bends and the turnings of the roads, past the roads' own rectangles: a triangle
   for each, from the corner of the two kerb lines to where the arc meets them (generator.js). */
const turnsOf = n => n.fil.map(f => [f.cx, f.cy, f.r, f.a0, f.a1]).concat(n.arcs.filter(q => q.ri > 0).map(q => [q.cx, q.cy, q.ri, q.a0, q.a1]));
const onSite = it => { const t = it.rot * Math.PI / 180; return (x, y) => [it.x + x * Math.cos(t) - y * Math.sin(t), it.y + x * Math.sin(t) + y * Math.cos(t)]; };
export function roadCorners(d) {
  const N = analyse(d), out = [];
  for (const it of d.items) {
    if (it.type !== 'road' || !N[it.id]) continue;
    const on = onSite(it);
    for (const [x, y, r, a0, a1] of turnsOf(N[it.id])) {
      const m = (a0 + a1) / 2, k = r / Math.max(0.2, Math.cos((a1 - a0) / 2));
      out.push([on(x + k * Math.cos(m), y + k * Math.sin(m)), on(x + r * Math.cos(a0), y + r * Math.sin(a0)), on(x + r * Math.cos(a1), y + r * Math.sin(a1))]);
    }
  }
  return out;
}

/* The same paving of one road, to its curve and its kerb: narrow triangles from the corner of the two
   kerb lines to the arc. n: what analyse has for the road */
export function bendsOf(it, n) {
  const out = [], on = onSite(it);
  for (const [x, y, r, a0, a1] of turnsOf(n)) {
    const m = (a0 + a1) / 2, k = r / Math.max(0.2, Math.cos((a1 - a0) / 2)), K = on(x + k * Math.cos(m), y + k * Math.sin(m)), s = Math.max(0, r - KERB), c = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.13));
    for (let i = 0; i < c; i++) { const p = a0 + (a1 - a0) * i / c, q = a0 + (a1 - a0) * (i + 1) / c; out.push([K, on(x + s * Math.cos(p), y + s * Math.sin(p)), on(x + s * Math.cos(q), y + s * Math.sin(q))]); }
  }
  return out;
}

/* ---- Analysis -------------------------------------------------------------------------------- */
export function analyse(d) {
  const out = {};
  const site = d.site || { W: 1e9, D: 1e9 };
  for (const type of ['road', 'trench']) {
    const segs = segsOf(d, type);
    const info = new Map();
    for (const s of segs) {
      const mk = () => ({ kind: 'dead', trim: 0, kt: { 1: null, '-1': null }, st: { 1: null, '-1': null }, ct: null, wall: false });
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
        // A road that ends at the boundary runs on out of the site (on an outline, its end within 1.5 m
        // of it or past it: the nearer kerb corner, as a road meeting a slanting side stops short)
        const n = perp(e.s.u), atLand = () => Math.min(...[0, 1, -1].map(k => sdist(addv(p, n, k * e.s.hw), site.land))) < edge;
        E(e).kind = type === 'road' && (site.land ? atLand() : p[0] < edge || p[1] < edge || p[0] > site.W - edge || p[1] > site.D - edge) ? 'open' : 'dead';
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
      if (!s1.road) {
        // Trenches meet square: one runs on past the corner to the far face of the other, and is
        // closed there by an end wall; the other runs into it through an opening in its side wall
        const so = owner.s, sx = other.s, A = Math.max(0.34, Math.abs(crs(so.u, sx.u)));
        E(owner).trim = -sx.W / 2 / A; E(owner).wall = true; E(owner).ct = -sx.W / 2 / A;
        E(other).trim = (so.W / 2 - wallT(so.W)) / A; E(other).ct = so.W / 2 / A;
        const xN = dot(sub(N, so.a), so.u), hw = (sx.W / 2 - wallT(sx.W)) / A, side = dot(other.out, perp(so.u)) > 0 ? 1 : -1;
        info.get(so).jn.push({ x0: xN - hw, x1: xN + hw, side });
        return;
      }
      const theta = Math.acos(Math.max(-1, Math.min(1, dot(e1.out, e2.out)))), phi = Math.PI - theta, tn = Math.tan(phi / 2);
      const Wm = (s1.W + s2.W) / 2;
      let Rc = Math.min(s1.R, s2.R) + Wm / 2, t = Rc * tn;
      // The arc ends short of the far end of either piece, and short of a road branching off either
      // one near the corner (its kerb returns need straight kerb to meet)
      const room = e => {
        // (all of a piece that ends free, half of one that goes on)
        const far = ends.find(f => f.s === e.s && f.k !== e.k), on = !far || ends.some(g => g.s !== e.s && dist(g.p, far.p) < TOL) || hostOf(segs, far);
        let r = on ? 0.48 * e.s.L : e.s.L - e.s.W / 2 - 0.5;
        for (const f of ends) {
          if (f.s === s1 || f.s === s2) continue;
          const h = hostOf(segs, f);
          if (!h || h.s !== e.s) continue;
          // The branch's near edge meets this piece's kerb (W/2)/sin off its centre line, and its
          // fillet runs on along the kerb by r/tan(half the corner); the bend stops short of both
          const x = dot(sub(f.p, N), e.out), sn = Math.max(0.34, Math.abs(crs(e.s.u, f.s.u)));
          const al = Math.asin(Math.min(1, sn)), fr = f.s.road ? Math.max(0, Math.min(9, f.s.R / 2)) : 0;
          if (x > 0) r = Math.min(r, x - (f.s.W / 2 + KERB) / sn - fr / Math.tan(al / 2) - 0.5);
        }
        return Math.max(0, r);
      };
      const tmax = Math.min(room(e1), room(e2));
      if (t > tmax) { t = tmax; Rc = t / tn; }
      E(e1).trim = E(e2).trim = t;
      const bis = norm2([e1.out[0] + e2.out[0], e1.out[1] + e2.out[1]]);
      const C = addv(N, bis, Rc / Math.cos(phi / 2));
      const [a0, a1] = sweep(ang(sub(addv(N, owner.out, t), C)), ang(sub(addv(N, other.out, t), C)));
      // Which side of the owner the inside of the turn is on, for one-sided kerbs
      const sIn = dot(sub(C, N), perp(owner.s.u)) > 0 ? 1 : -1;
      const arc = { C, a0, a1, ri: Math.max(0, Rc - Wm / 2), ro: Rc + Wm / 2, rc: Rc, sIn, rq: Math.min(s1.R, s2.R) };
      info.get(owner.s).arcs.push(arc);
      // Widened inside for the longer vehicle either piece asks for: the inside kerb leaves both
      // pieces' kerb lines further back, as far as they have room for, so theirs stop there (kt)
      const V = [s1, s2].map(s => s.P.widen === 'rigid' ? VEH.rigid : s.P.widen === 'auto' && s.W >= 5 ? VEH.low : null).reduce((a, b) => !a || (b && b.l2 > a.l2) ? b : a);
      const wd = V && bendWiden(arc, Wm, V, tmax / tn - Wm / 2);
      if (wd) {
        const back = (wd.r + Wm / 2) * tn;
        arc.wide = { C: addv(N, bis, (wd.r + Wm / 2) / Math.cos(phi / 2)), r: wd.r, e: wd.e };
        for (const e of [e1, e2]) { E(e).wt = back; E(e).kt[dot(sub(C, N), perp(e.s.u)) > 0 ? 1 : -1] = back; }
      }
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
      const hosts = h2 ? [h, h2] : [h];
      en.kind = 'tee';
      // Which local side of the branch each edge is (+n is its left if F is at its start)
      const leftIsN = e.k === 0 ? 1 : -1;
      const tEdge = o => (half - o * Bn) / A;     // where the line o off the branch's centre line meets the host's face
      if (!e.s.road) {
        // A trench runs in through an opening in the host's side wall to its inner face; its covers
        // stop at the host's covers
        const th = wallT(h.W), tb = wallT(e.s.W);
        en.trim = (half - th) / A - s0; en.ct = half / A - s0;
        for (const q of hosts) {
          const xs = [bw - tb, -(bw - tb)].map(o => dot(sub(addv(addv(F, out, tEdge(o)), n, o), q.a), q.u));
          info.get(q).jn.push({ x0: Math.min(...xs), x1: Math.max(...xs), side: sd * Math.sign(dot(ph, perp(q.u))) });
        }
        return;
      }
      const r = Math.max(0, Math.min(9, e.s.R / 2));
      en.ct = half / A - s0;
      en.trim = Math.min(tEdge(bw), tEdge(-bw)) - s0;
      const xs = [];
      for (const o of [bw, -bw]) {
        const so = Math.sign(o), side = so * leftIsN, tk0 = tEdge(o);
        // K: the corner where this edge of the branch meets the host's kerb line. The branch's
        // surface runs to it on this side, so nothing is left unpaved however the branch leans
        const K = addv(addv(F, out, tk0), n, o);
        en.st[side] = tk0 - s0;
        // The fillet rounds the corner between the branch edge running out (v1) and the host's kerb
        // line running away from the branch (v2): tangent to both, T from K along each
        const v1 = out, v2 = dot(h.u, n) * so > 0 ? h.u : [-h.u[0], -h.u[1]];
        const al = Math.acos(Math.max(-1, Math.min(1, dot(v1, v2))));
        let rr = r, T = rr / Math.tan(al / 2);
        // Room for it: along the branch to its far end, and along the host to the far end of the
        // piece it runs on to (roomTo); two fillets facing each other meet at most, never cross
        const dB = e.s.L - (tk0 - s0);
        let dH = Infinity, qH = null;
        for (const q of hosts) {
          const x = dot(sub(K, q.a), q.u), fwd = dot(v2, q.u) > 0;
          if (fwd ? x > q.L - 0.05 : x < 0.05) continue;
          qH = q; dH = Math.abs(dot(sub(fwd ? q.b : q.a, K), v2));
          break;
        }
        const Tmax = Math.max(0, Math.min(roomTo(e.s, e.k ? e.s.a : e.s.b, dB), qH ? roomTo(qH, dot(v2, qH.u) > 0 ? qH.b : qH.a, dH) : Infinity, 20));
        if (T > Tmax) { T = Tmax; rr = T * Math.tan(al / 2); }
        let tk = tk0, Th = K;
        if (rr >= 0.3) {
          const bis = norm2(addv(v1, v2)), Q = addv(K, bis, rr / Math.sin(al / 2));
          Th = addv(K, v2, T); const Tb = addv(K, v1, T);
          tk = dot(sub(Tb, F), out);
          const [a0, a1] = sweep(ang(sub(Th, Q)), ang(sub(Tb, Q)));
          // Drawn by the host piece the fillet's foot falls on
          const hh = hosts.find(q => { const x = dot(sub(Th, q.a), q.u); return x > -0.05 && x < q.L + 0.05; }) || h;
          info.get(hh).fil.push({ C: Q, r: rr, a0, a1, K, side: sd * Math.sign(dot(ph, perp(hh.u))), surf: e.s.P.surf, W: e.s.W });   // paved as the branch is
        }
        en.kt[side] = tk - s0;
        xs.push(Th);
      }
      // One kerb gap on each host, between the feet of the two fillets
      for (const q of hosts) {
        const x = xs.map(p => dot(sub(p, q.a), q.u));
        info.get(q).jn.push({ x0: Math.min(...x), x1: Math.max(...x), side: sd * Math.sign(dot(ph, perp(q.u))) });
      }
    }

    // How far along piece q, toward its end `far` (dd from where it is measured), a fillet may run:
    // most of the way to a free end, on into a piece carrying straight on, and half the way, less
    // the half width of what joins there, to another junction
    function roomTo(q, far, dd) {
      const at = segs.filter(t => t !== q && (dist(t.a, far) < TOL || dist(t.b, far) < TOL));
      const on = segs.filter(t => t !== q && !at.includes(t) && Math.abs(crs(t.u, sub(far, t.a))) < t.hw && dot(sub(far, t.a), t.u) > 0 && dot(sub(far, t.a), t.u) < t.L);
      const cross = [...at, ...on].filter(t => Math.abs(dot(t.u, q.u)) < Math.cos(5 * D2R));
      if (!cross.length) return at.length ? dd + 0.45 * at[0].L : 0.9 * dd - 1;
      return 0.5 * (dd - Math.max(...cross.map(t => t.hw)));
    }

    // Into each piece's own frame
    for (const s of segs) {
      const I = info.get(s), yaw = (s.it.rot || 0) * D2R, c = Math.cos(yaw), si = Math.sin(yaw);
      const loc = p => { const dx = p[0] - s.it.x, dy = p[1] - s.it.y; return [dx * c + dy * si, -dx * si + dy * c]; };
      for (const en of I.ends) { for (const k of [1, -1]) { if (en.kt[k] == null) en.kt[k] = en.trim; if (en.st[k] == null) en.st[k] = en.trim; } if (en.ct == null) en.ct = en.trim; }
      out[s.id] = {
        ends: I.ends,
        gaps: I.jn.map(j => ({ x0: j.x0 - s.L / 2, x1: j.x1 - s.L / 2, side: j.side })),
        fil: I.fil.map(f => { const C = loc(f.C); return { cx: C[0], cy: C[1], r: f.r, a0: f.a0 - yaw, a1: f.a1 - yaw, K: loc(f.K), side: f.side, surf: f.surf, W: f.W }; }),
        arcs: I.arcs.map(a => { const C = loc(a.C), w = a.wide, Cw = w && loc(w.C); return { cx: C[0], cy: C[1], ri: a.ri, ro: a.ro, rc: a.rc, rq: a.rq, a0: a.a0 - yaw, a1: a.a1 - yaw, sIn: a.sIn, ...(w ? { wide: { cx: Cw[0], cy: Cw[1], r: w.r, e: w.e } } : {}) }; }),
        pads: I.pads.map(p => { const C = loc(p.p); return { x: C[0], y: C[1], r: p.r }; }),
        links: I.links,
      };
    }
  }
  // Keep the drawn line intact. Derive buried lengths again after every edit,
  // including a change to the radius or width of a neighbouring road.
  const trenches = segsOf(d, 'trench');
  if (trenches.length || d.items.some(i => i.type === 'duct')) {
    const paving = segsOf(d, 'road').flatMap(r => {
      const { prims } = DEFS.road.build(r.P, { net: out[r.id], outlineOnly: true });
      const origin = [r.it.x, r.it.y], normal = perp(r.u);
      return prims.filter(q => q.m === 'asph' && q.k === 'slab')
        .map(q => q.pg.map(([x, y]) => addv(addv(origin, r.u, x), normal, y)));
    });
    for (const t of trenches) out[t.id].ducts = buriedIntervals(t.it, t.P, paving);
    for (const it of d.items) if (it.type === 'duct') {
      const P = paramsOf(it);
      out[it.id] = { blocked: buriedIntervals(it, { L: P.L, W: 0.9 }, paving) };
    }
  }
  return Object.assign(out, fenceNet(d));
}
// Project the part of each paved polygon within a pit-width strip onto
// the trench axis. Edge projections plus the filled centre-line intervals
// also handle concave bends that enter the strip more than once.
function buriedIntervals(it, P, paving) {
  const yaw = (it.rot || 0) * D2R, u = [Math.cos(yaw), Math.sin(yaw)];
  const half = P.L / 2, margin = Math.max(0.6, P.W / 2 + 0.15) + KERB + 0.15;
  const spans = [];
  function include(x, y) {
    const a = Math.min(x, y) - margin, b = Math.max(x, y) + margin;
    if (a < half && b > -half) spans.push([Math.max(-half, a), Math.min(half, b)]);
  }
  for (const pg of paving) {
    const local = pg.map(p => {
      const v = sub(p, [it.x, it.y]);
      return [dot(v, u), crs(u, v)];
    });
    const hits = [];
    for (let i = 0; i < local.length; i++) {
      const [x, y] = local[i], [X, Y] = local[(i + 1) % local.length];
      if (Math.min(y, Y) > margin || Math.max(y, Y) < -margin) continue;
      const at = h => x + (X - x) * (h - y) / (Y - y);
      if ((y > 0) !== (Y > 0)) hits.push(at(0));
      include(Math.abs(y) <= margin ? x : at(Math.sign(y) * margin),
        Math.abs(Y) <= margin ? X : at(Math.sign(Y) * margin));
    }
    hits.sort((a, b) => a - b);
    for (let i = 1; i < hits.length; i += 2) include(hits[i - 1], hits[i]);
  }
  const merged = [];
  for (const [a, b] of spans.sort((p, q) => p[0] - q[0])) {
    const prev = merged.at(-1);
    if (prev && a - prev[1] < 2 * margin) prev[1] = Math.max(prev[1], b);
    else merged.push([a, b]);
  }
  return merged;
}

// A trench's wall thickness (as cable-trench.js builds it)
export const wallT = W => Math.min(0.1, Math.max(0.06, W * 0.1));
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

/* Draw a piece of road, trench or fence from a to b. It takes its width (and a road its radius and surface, a
   trench its depth, a fence its height and what fills it) from a piece it starts or ends on, and its name too; where it crosses a piece of its
   own kind it is cut in two there, so both halves branch off it (a crossroads); where a trench
   crosses a road, the cables go under in a duct crossing. Gives back the ids it made. */
const COPIED = { road: ['W', 'R', 'kerb', 'surf'], trench: ['W', 'D', 'cover', 'coverT', 'cv'], fence: ['H', 'fill', 'top', 'plinth', 'signs'] };
export function addRoute(d, type, a, b, opts = {}) {
  const L = dist(a, b);
  if (L < minLen(type) - 1e-6) return [];
  const segs = segsOf(d, type);
  const near = [snapRoute(d, type, a, TOL), snapRoute(d, type, b, TOL)].find(Boolean);
  const src = near ? d.items.find(i => i.id === near.id) : null;
  const P = {};
  if (src) { for (const k of COPIED[type]) if (src.P && src.P[k] != null) P[k] = src.P[k]; }
  Object.assign(P, opts.P || {});
  const desig = src ? src.desig : nextDesig(d, type === 'road' ? 'RD' : type === 'fence' ? 'F' : 'W');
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
  knit(d, type, ids);
  return ids;
}
function nearestYard(d, x, y) {
  let best = null, bd = Infinity;
  for (const yd of d.yards) { const dd = Math.hypot(yd.x - x, yd.y - y); if (dd < bd) { bd = dd; best = yd.id; } }
  return best;
}

// The ends of pieces of this type at point p
function endsAt(d, type, p) {
  const out = [];
  for (const it of d.items) if (it.type === type) { const e = endsOf(it); for (const k of [0, 1]) if (dist(e[k], p) < TOL) out.push({ it, k, e }); }
  return out;
}
// Pieces too short to keep go, so a node dragged onto the far end of its piece merges them
function dropShort(d, type) { d.items = d.items.filter(i => i.type !== type || i.P?.L == null || i.P.L >= (type === 'road' ? 2 : 0.5)); }

/* Move the node at `from` (every end of this type there) to `to`. */
export function moveNode(d, type, from, to) {
  if (type === 'fence') return holdGates(d, () => shiftNode(d, type, from, to));
  return shiftNode(d, type, from, to);
}
// Every node at pts moved by dx, dy, one after another
export function moveNodes(d, type, pts, dx, dy) {
  const go = () => { for (const p of pts) shiftNode(d, type, p, [R2(p[0] + dx), R2(p[1] + dy)]); };
  if (type === 'fence') holdGates(d, go); else go();
}
function shiftNode(d, type, from, to) {
  const hit = endsAt(d, type, from);
  for (const h of hit) { const e = endsOf(h.it); e[h.k] = to; setEnds(h.it, e[0], e[1]); }
  dropShort(d, type);
  const ids = hit.map(h => h.it.id).filter(id => d.items.some(i => i.id === id));
  knit(d, type, ids);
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

/* Keep the network joined the way a city builder does. Where an end of a piece lands on the
   centre line of another of its kind, that other is cut there too, and where two pieces cross both
   are: every junction becomes a node the pieces share, so moving it moves them all, and a road
   drawn across another makes a crossroads that stays one. ids: the pieces that changed (all of
   this kind if none are given). Gives back the ids of the pieces it made. */
export function knit(d, type, ids) {
  const want = ids ? new Set(ids) : null, made = [];
  const cut = (s, p) => { const two = splitAt(d, s.it, p); if (two) { made.push(two.id); if (want && want.has(s.id)) want.add(two.id); } return !!two; };
  for (let guard = 0; guard < 400; guard++) {
    const segs = segsOf(d, type);
    let did = false;
    outer: for (const s of segs) for (const h of segs) {
      if (s === h || (want && !want.has(s.id) && !want.has(h.id))) continue;
      if (Math.abs(crs(h.u, s.u)) < Math.sin(10 * D2R)) continue;    // all but along it
      // An end of s on h's centre line, between h's ends
      for (const p of [s.a, s.b]) {
        const t = dot(sub(p, h.a), h.u);
        if (Math.abs(crs(h.u, sub(p, h.a))) < TOL && t > 0.5 && t < h.L - 0.5) { did = cut(h, addv(h.a, h.u, t)); if (did) break outer; }
      }
      // s and h crossing
      const x = crossing(s.a, s.b, h.a, h.b);
      if (x) { did = cut(s, x.p); did = cut(h, x.p) || did; if (did) break outer; }
    }
    if (!did) break;
  }
  return made;
}
// Cut a piece in two at p (on its centre line, rounded to the centimetre): the second half is a new item
function splitAt(d, it, p) {
  const [a, b] = endsOf(it), L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], t = dot(sub(p, a), u);
  if (t < 0.5 || t > L - 0.5) return null;
  const m = [R2(a[0] + u[0] * t), R2(a[1] + u[1] * t)], two = JSON.parse(JSON.stringify(it));
  two.id = nextId(d, 'i'); two.P.tag = 'off';
  setEnds(it, a, m); setEnds(two, m, b);
  d.items.splice(d.items.indexOf(it) + 1, 0, two);
  return two;
}

/* Move a whole piece by dx, dy: the pieces it meets end to end stretch to follow, and branches
   that start on it slide with it. */
export function moveRoute(d, id, dx, dy) {
  const it = d.items.find(i => i.id === id);
  if (!isRoute(it)) return;
  if (it.type === 'fence') holdGates(d, () => shiftRoute(d, it, dx, dy)); else shiftRoute(d, it, dx, dy);
}
function shiftRoute(d, it, dx, dy) {
  const id = it.id, [a, b] = endsOf(it), segs = segsOf(d, it.type).filter(s => s.id !== id);
  const L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], hw = wideOf(it.type, paramsOf(it)) / 2 + (it.type === 'road' ? KERB : 0) + 0.35;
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
  const ids = [id, ...move.map(m => m[0].id)].filter(q => d.items.some(i => i.id === q));
  knit(d, it.type, ids);
}
