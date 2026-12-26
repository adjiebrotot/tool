/* The fence, its gates, the lighting poles and the cameras: ordinary items (parts/fence.js, gate.js,
   light.js, cctv.js), and what they make together.

   A fence item is one straight run between two points, joined to others by where their ends are, as
   roads are (net.js). A gate is an item of its own that stands on a fence's line: the fence leaves a
   gap for it and closes again when it goes, so nothing has to be cut or mended.

   The items are the truth. What the rest of the builder asks about "the fence" (where it runs, where
   the gate is, how high) is read off them into d.site by mirror(), under the keys designs had before
   the items (fenceLine, gateSide, gateEdge, gatePos, gateW, fenceH). The other way round:

     lay(d)            the items made from those keys: an older design opened, or one just generated
                       (d.site.raw, true while the generator works on keys alone)
     holdPerimeter(d)  before a change of the land through those keys; what it gives back, called
                       after, brings the items to the new line with their places, names and settings
     placeWatch(d, S)  lighting poles and cameras placed round a yard by the rules, as items        */

import { DEFS, resolveParams } from './library.js';
import { postOf } from './parts/gate.js';
import { endsOf, setEnds, bendsOf } from './net.js';
import { meet, gateAt, setGate } from './grips.js';
import { groundOf, overlapArea } from './rules.js';
import { PLANT } from './model.js';
import { area, segNear, sdist, pip, selfCross, fenceOf, offset, centroid, gateEdgeOf, isPoly, compass, GATE_SIDES } from './plot.js';

const D2R = Math.PI / 180, TOL = 0.3, ON = 0.5, LINE = Math.sin(10 * D2R);
const R2 = v => Math.round(v * 100) / 100, mm = v => Math.round(v * 1000) / 1000;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, u, t = 1) => [a[0] + u[0] * t, a[1] + u[1] * t];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1], crs = (a, b) => a[0] * b[1] - a[1] * b[0], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const deg = u => R2(((Math.atan2(u[1], u[0]) / D2R) % 360 + 360) % 360);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/* The pieces of the site's own security. PERIMETER, its line; WATCH, what looks over it. A design with
   nothing but its line in it is an empty one. */
export const PERIMETER = new Set(['fence', 'gate']), WATCH = new Set(['light', 'cctv']);
export const isSecurity = it => !!it && (PERIMETER.has(it.type) || WATCH.has(it.type));
export const isEmpty = d => !d.yards.length && !d.items.some(it => !PERIMETER.has(it.type));

const P_ = it => resolveParams(DEFS[it.type], it.P || {}, {});

/* ---- What stands there ------------------------------------------------------------------------ */
export function segsOf(d) {
  return d.items.filter(i => i.type === 'fence').map(it => {
    const P = P_(it), [a, b] = endsOf(it, P), L = dist(a, b);
    return { it, id: it.id, P, a, b, L, u: L > 0 ? [(b[0] - a[0]) / L, (b[1] - a[1]) / L] : [1, 0] };
  }).filter(s => s.L > 0.05);
}
/* The gates, on the ground: a and b their posts (a the left one from outside), u along, n into the site */
export function gatesOf(d) {
  return d.items.filter(i => i.type === 'gate').map(it => {
    const P = P_(it), t = (it.rot || 0) * D2R, u = [Math.cos(t), Math.sin(t)], p = [it.x, it.y];
    return { it, id: it.id, P, W: P.W, H: P.H, ped: P.kind === 'ped', p, u, n: [-u[1], u[0]], a: add(p, u, -P.W / 2), b: add(p, u, P.W / 2) };
  });
}
// Where gate g comes along fence s, or null where it is not on its line
function along(s, g) {
  if (Math.abs(crs(s.u, g.u)) > LINE || Math.abs(crs(s.u, sub(g.p, s.a))) > ON) return null;
  const t = dot(sub(g.p, s.a), s.u), x0 = Math.max(0, t - g.W / 2), x1 = Math.min(s.L, t + g.W / 2);
  return x1 - x0 > 0.02 ? { t, x0: t - g.W / 2, x1: t + g.W / 2 } : null;
}
// The fence a gate stands on, and how far along it
export function hostOf(d, g, segs = segsOf(d)) {
  let best = null;
  for (const s of segs) { const at = along(s, g); if (at && at.t > -0.1 && at.t < s.L + 0.1 && (!best || Math.abs(crs(s.u, sub(g.p, s.a))) < best.off)) best = { s, t: at.t, off: Math.abs(crs(s.u, sub(g.p, s.a))) }; }
  return best;
}

/* ---- The line it makes ------------------------------------------------------------------------ */
/* The fence's line round the site: { pg, state, gap }. pg runs anticlockwise; state 'closed', 'open' (the
   longest run there is, closed straight across gap [a, b]) or 'none' (no fence that goes round anything). */
export function fenceLoop(d) {
  const segs = segsOf(d), gates = gatesOf(d), none = { pg: null, state: 'none', gap: null };
  if (!segs.length) return none;
  const nodes = [], node = p => { let i = nodes.findIndex(q => dist(p, q) < TOL); if (i < 0) i = nodes.push(p) - 1; return i; };
  let edges = [];
  const put = (i, j) => { if (i !== j && !edges.some(e => (e.i === i && e.j === j) || (e.i === j && e.j === i))) edges.push({ i, j, L: dist(nodes[i], nodes[j]) }); };
  for (const s of segs) { s.i = node(s.a); s.j = node(s.b); }
  const own = gates.filter(g => !segs.some(s => along(s, g)));   // (gates between two fences' ends)
  const ends = own.map(g => [g.a, g.b].map(p => { const i = nodes.findIndex(q => dist(p, q) < TOL + 0.05); return i < 0 ? node(p) : i; }));
  // A piece is cut where another ends on it
  for (const s of segs) {
    const on = nodes.map((p, i) => ({ i, t: dot(sub(p, s.a), s.u), off: Math.abs(crs(s.u, sub(p, s.a))) })).filter(q => q.i !== s.i && q.i !== s.j && q.off < TOL && q.t > TOL && q.t < s.L - TOL).sort((p, q) => p.t - q.t);
    let k = s.i;
    for (const q of on) { put(k, q.i); k = q.i; }
    put(k, s.j);
  }
  for (const [i, j] of ends) put(i, j);
  const all = edges, at = i => edges.filter(e => e.i === i || e.j === i);
  // Spurs and runs that close nothing are taken off; what is left goes round
  for (let n = -1; n !== edges.length;) { n = edges.length; edges = edges.filter(e => at(e.i).length > 1 && at(e.j).length > 1); }
  let best = null;
  for (const left = new Set(edges); left.size;) {
    const [e0] = left, part = new Set([e0]);
    for (const e of part) for (const f of left) if (!part.has(f) && [f.i, f.j].some(k => k === e.i || k === e.j)) part.add(f);
    for (const e of part) left.delete(e);
    // Round the outside: from the lowest point, always the first turn to the right
    const has = [...new Set([...part].flatMap(e => [e.i, e.j]))], from = has.reduce((a, b) => (nodes[b][1] < nodes[a][1] - 1e-9 || (Math.abs(nodes[b][1] - nodes[a][1]) < 1e-9 && nodes[b][0] < nodes[a][0]) ? b : a));
    const pg = [];
    let k = from, back = -Math.PI / 2, guard = 0;
    do {
      pg.push(nodes[k]);
      let nx = null, turn = Infinity;
      for (const e of part) if (e.i === k || e.j === k) {
        const q = e.i === k ? e.j : e.i, v = sub(nodes[q], nodes[k]);
        let t = Math.atan2(v[1], v[0]) - back; while (t <= 1e-9) t += 2 * Math.PI;
        if (t < turn) { turn = t; nx = q; }
      }
      const v = sub(nodes[k], nodes[nx]); back = Math.atan2(v[1], v[0]); k = nx;
    } while (k !== from && ++guard < 2000);
    if (pg.length > 2 && !selfCross(pg) && (!best || Math.abs(area(pg)) > Math.abs(area(best)))) best = pg;
  }
  if (best && Math.abs(area(best)) >= 25) return { pg: straight(area(best) < 0 ? best.reverse() : best), state: 'closed', gap: null };
  // Nothing goes round: the longest run from one end to another
  edges = all;
  const go = (k, seen, L, path) => { let m = { L, path }; for (const e of at(k)) { const q = e.i === k ? e.j : e.i; if (!seen.has(q)) { const r = go(q, new Set(seen).add(q), L + e.L, [...path, q]); if (r.L > m.L) m = r; } } return m; };
  const tips = nodes.map((_, i) => i).filter(i => at(i).length === 1).slice(0, 40);
  let run = { L: 0, path: [] };
  for (const k of tips) { const r = go(k, new Set([k]), 0, [k]); if (r.L > run.L) run = r; }
  const pg = run.path.map(i => nodes[i]);
  if (pg.length < 3 || selfCross(pg) || Math.abs(area(pg)) < 25 || 3 * dist(pg[0], pg.at(-1)) > 2 * run.L) return none;
  const gap = [pg.at(-1), pg[0]];
  return { pg: straight(area(pg) < 0 ? pg.reverse() : pg), state: 'open', gap };
}
// An outline without the points its sides run straight through
function straight(pg) {
  let out = pg.map(p => p.slice());
  for (let i = 0; i < out.length && out.length > 3;) {
    const n = out.length, s = segNear(out[i], out[(i + n - 1) % n], out[(i + 1) % n]);
    if (s.d < 0.03) out.splice(i, 1); else i++;
  }
  return out;
}

/* What each fence and gate needs to know of the others to be built (parts/fence.js, gate.js), by id */
export function fenceNet(d) {
  const segs = segsOf(d), gates = gatesOf(d), out = {};
  if (!segs.length && !gates.length) return out;
  const pg = segs.length ? fenceLoop(d).pg : null;
  const norm = s => [-s.u[1], s.u[0]];
  // Which way is out: away from the yard, or as it was drawn where the piece is no part of the fence round it
  for (const s of segs) {
    const m = lerp(s.a, s.b, 0.5), n = norm(s), on = pg && Math.abs(sdist(m, pg)) < 0.6;
    s.out = on && pip(add(m, n, -0.7), pg) && !pip(add(m, n, 0.7), pg) ? -1 : 1;
    s.gaps = [];
  }
  for (const s of segs) for (const g of gates) { const at = along(s, g); if (at) s.gaps.push([at.x0 - s.L / 2, at.x1 - s.L / 2]); }
  for (const s of segs) {
    const links = [], ends = [0, 1].map(k => {
      const p = k ? s.b : s.a, e = k ? s.u : [-s.u[0], -s.u[1]], x = k ? s.L / 2 : -s.L / 2;
      if (s.gaps.some(g => x >= g[0] - 0.06 && x <= g[1] + 0.06) || gates.some(g => dist(g.a, p) < TOL || dist(g.b, p) < TOL)) return { kind: 'gate', own: false, mit: 0 };
      const met = [];
      for (const q of segs) if (q !== s) for (const j of [0, 1]) if (dist(j ? q.b : q.a, p) < TOL) met.push({ q, w: j ? [-q.u[0], -q.u[1]] : q.u });
      for (const m of met) links.push({ id: m.q.id, how: 'end' });
      if (!met.length) {
        const host = segs.find(q => q !== s && Math.abs(crs(q.u, sub(p, q.a))) < TOL && dot(sub(p, q.a), q.u) > TOL && dot(sub(p, q.a), q.u) < q.L - TOL);
        if (host) links.push({ id: host.id, how: 'branch' });
        return { kind: host ? 'tee' : 'dead', own: true, mit: 0 };
      }
      // One post for them all: the tallest piece's, then the first's
      const own = met.every(m => s.P.H > m.q.P.H + 1e-6 || (Math.abs(s.P.H - m.q.P.H) < 1e-6 && s.id < m.q.id));
      // The piece this one goes on as: the one that keeps the same side out and turns least
      const nx = met.slice().sort((a, b) => dot(b.w, e) - dot(a.w, e))[0], c = Math.max(-1, Math.min(1, dot(nx.w, e)));
      if (c > Math.cos(3 * D2R)) return { kind: 'through', own, mit: 0 };
      const n = norm(s), away = -s.out * dot(nx.w, n), th = Math.acos(c);
      return { kind: 'corner', own, mit: mm(Math.max(-2, Math.min(2, (away < 0 ? 1 : -1) * Math.tan(th / 2)))) };
    });
    out[s.id] = { out: s.out, ends, gaps: s.gaps.map(g => g.map(mm)), links };
  }
  // Two gates side by side stand on one post between them: the wider one's (share: how thick that is)
  for (const g of gates) {
    const share = [0, 1].map(k => { const o = gates.find(q => q !== g && [q.a, q.b].some(p => dist(p, k ? g.b : g.a) < 0.12) && (q.W > g.W + 1e-6 || (Math.abs(q.W - g.W) < 1e-6 && q.id < g.id))); return o ? postOf(o.P) : 0; });
    out[g.id] = { share, links: [], loose: !segs.some(s => along(s, g) || [s.a, s.b].some(p => dist(p, g.a) < TOL || dist(p, g.b) < TOL)) };
  }
  return out;
}

/* ---- Read into the site's own keys, and laid from them ---------------------------------------- */
// How far apart two outlines are: the farthest a corner of either is from the other
const apart = (p, q) => Math.max(...p.map(v => Math.abs(sdist(v, q))), ...q.map(v => Math.abs(sdist(v, p))));
export function inset(site) { const { fenceLine, ...s } = site; return fenceOf(s).pg; }

/* The keys kept true to the items. The gate they speak of is the main one: the first vehicle gate on
   the line, or with none the first of all. */
export function mirror(d) {
  const s = d.site;
  if (!s || s.raw) return d;
  const F = fenceLoop(d), base = inset(s);
  if (F.pg && !(F.pg.length === base.length && apart(F.pg, base) < 0.06)) s.fenceLine = F.pg.map(p => [R2(p[0]), R2(p[1])]);
  else delete s.fenceLine;
  const H = d.items.filter(i => i.type === 'fence').map(i => P_(i).H);
  if (H.length) s.fenceH = Math.min(...H);
  const g = mainGate(d);
  s.gateW = g ? g.W : 0;
  if (!isPoly(s)) delete s.gateEdge;
  if (g) {
    const pg = fenceOf(s).pg;
    let b = null;
    pg.forEach((a, i) => { const q = segNear(g.p, a, pg[(i + 1) % pg.length]), L = dist(a, pg[(i + 1) % pg.length]); if (!b || q.d < b.d) b = { d: q.d, i, t: L ? dist(q.q, a) / L : 0 }; });
    if (b.d > 1) s.gateW = 0;
    if (isPoly(s)) s.gateEdge = b.i; else s.gateSide = GATE_SIDES[b.i];
    s.gatePos = Math.round(b.t * 1e5) / 1e5;
  }
  return d;
}
export function mainGate(d) {
  const G = gatesOf(d);
  return G.find(g => !g.ped) || G[0] || null;
}

// The next name of a kind: F1, G2, LP7
const named = (d, base) => { let n = 1; while (d.items.some(i => i.desig === base + n)) n++; return base + n; };
const fresh = d => { d.seq = (d.seq || 1) + 1; return 'i' + d.seq; };
const isDef = (type, k, v) => { const P = resolveParams(DEFS[type], {}, {}); return P[k] === v; };
const lean = (type, P) => Object.fromEntries(Object.entries(P).filter(([k, v]) => v !== undefined && !isDef(type, k, v)));

/* The gate the keys ask for: the middle of its opening, its width, the way along its side of the fence and
   how much fence is left on either side of it (ground.js gateOf reads the same) */
export function rawGate(s) {
  const F = fenceOf(s).pg, e = gateEdgeOf(s, F.length), a = F[e], b = F[(e + 1) % F.length], L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const W = Math.max(0, Math.min(+s.gateW || 0, L - 1)), t = Math.max(W / 2 + 0.5, Math.min(L - W / 2 - 0.5, s.gatePos * L));
  return { a, u, L, t, W, e, p: add(a, u, t) };
}
const PED = 1.3;    // the pedestrian gate, m between its posts

/* The items the keys describe: a piece of fence on every side, the gate, and beside it, where there is
   room, a gate to walk in by. Whatever was there of the kind goes (keep: but for the gates). */
export function lay(d, keep = false) {
  const s = d.site;
  delete s.raw;
  d.items = d.items.filter(i => (keep ? i.type !== 'fence' : !PERIMETER.has(i.type)));
  const pg = fenceOf(s).pg, pts = pg.filter((p, i) => dist(p, pg[(i + pg.length - 1) % pg.length]) >= 0.6), H = +s.fenceH || 2.5;
  pts.forEach((a, i) => {
    const it = { id: fresh(d), type: 'fence', x: 0, y: 0, rot: 0, desig: 'FN1', P: lean('fence', { H }) };
    setEnds(it, a, pts[(i + 1) % pts.length]);
    d.items.push(it);
  });
  if (keep) return mirror(d);
  const g = rawGate(s);
  if (g.W > 0.9) {
    const r0 = g.t - g.W / 2, r1 = g.L - g.t - g.W / 2, dir = r1 >= r0 ? 1 : -1, ped = Math.max(r0, r1) >= PED + 1.5;
    const put = (W, p, P) => d.items.push({ id: fresh(d), type: 'gate', x: R2(p[0]), y: R2(p[1]), rot: deg(g.u), desig: named(d, 'GT'), P: Object.assign(lean('gate', { H }), { W: mm(W) }, P) });
    put(g.W, g.p, { kind: 'swing2', board: ped && dir < 0 ? 'r' : 'l' });
    if (ped) put(PED, add(g.p, g.u, dir * (g.W + PED) / 2), { kind: 'ped', hand: dir > 0 ? 'r' : 'l' });
  }
  return mirror(d);
}

// A new fence on the land's own inset, with the gates there are or one of its own
export function fenceRound(d) {
  const any = d.items.some(i => i.type === 'gate');
  delete d.site.fenceLine;
  if (!any && !(d.site.gateW > 0)) d.site.gateW = 6;
  return lay(d, any);
}

/* ---- Carried through a change of the land ----------------------------------------------------- */
// Whether a piece of the line must stay where it stands (pins.js)
export const lineHeld = d => d.items.some(i => PERIMETER.has(i.type) && (i.pin || i.st === 'ex'));

/* Before a change made through the site's keys (the land grown, an outline drawn, the fence set back):
   what is given back, called after it, takes every piece to the new line. A side's pieces keep their
   share of it, the main gate goes where the keys have it with whatever stands against it, any other gate
   stays on its road or keeps its share of its side, and the lights and cameras along the fence keep
   their distance from it. */
export function holdPerimeter(d) {
  if (!d.site || d.site.raw || !d.items.some(i => i.type === 'fence')) return D => (D.site.raw ? D : mirror(D));
  mirror(d);
  const F = fenceLoop(d), first = d.items.find(i => i.type === 'fence'), at0 = [first.x, first.y];
  const old = (F.pg || inset(d.site)).map(p => p.slice()), raw0 = JSON.stringify([d.site.fenceLine, d.site.land, d.site.W, d.site.D, d.site.fence, d.site.gateSide, d.site.gateEdge, d.site.gatePos, d.site.gateW]);
  // The keys count the fence's sides as fenceOf gives them: the same start for the outline read off the items
  const same = fenceOf(d.site).pg, base = same.length === old.length && apart(same, old) < 0.1 ? same : old;
  const main = mainGate(d), id0 = main && main.id;
  return D => {
    const s = D.site, f1 = D.items.find(i => i.id === first.id), mv = f1 ? [f1.x - at0[0], f1.y - at0[1]] : [0, 0];
    if (raw0 === JSON.stringify([s.fenceLine, s.land, s.W, s.D, s.fence, s.gateSide, s.gateEdge, s.gatePos, s.gateW]) && !mv[0] && !mv[1]) return mirror(D);
    return carry(D, base.map(p => add(p, mv)), fenceOf(s).pg, id0);
  };
}
function sides(pg) { return pg.map((a, i) => { const b = pg[(i + 1) % pg.length], L = dist(a, b) || 1e-9, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { i, a, b, L, u, n: [-u[1], u[0]] }; }); }
function carry(d, P0, P1, mainId) {
  const A = sides(P0), B = sides(P1), one = A.length === B.length;
  // Which new side an old one became: the same one in the order, or the one that lies along it most
  const near = (E, p, u) => E.reduce((m, e) => { const k = segNear(p, e.a, e.b).d + (u ? 40 * (1 - Math.abs(dot(e.u, u))) : 0); return !m || k < m.k ? { e, k } : m; }, null).e;
  const to = A.map(e => (one ? B[e.i] : near(B, lerp(e.a, e.b, 0.5), e.u))), from = B.map(e => (one ? A[e.i] : near(A, lerp(e.a, e.b, 0.5), e.u)));
  const sideOf = p => A.reduce((m, e) => { const q = segNear(p, e.a, e.b); return !m || q.d < m.d ? { e, d: q.d, t: Math.max(0, Math.min(1, dot(sub(p, e.a), e.u) / e.L)) } : m; }, null);
  const goal = p => { const q = sideOf(p), e = to[q.e.i]; return one || q.t < 0.01 || q.t > 0.99 ? lerp(e.a, e.b, q.t) : segNear(p, e.a, e.b).q; };

  const segs = segsOf(d), G = gatesOf(d), roads = d.items.filter(i => i.type === 'road').map(i => endsOf(i));
  const lights = d.items.filter(i => WATCH.has(i.type)).map(it => ({ it, p: [it.x, it.y] }));
  // The pieces that make the line, by side, and the others (a spur, a fence inside the yard)
  const mine = A.map(() => []), rest = [];
  for (const g of segs) {
    const m = sideOf(lerp(g.a, g.b, 0.5));
    if (m.d < 0.3 && Math.abs(crs(m.e.u, g.u)) < LINE) {
      const t = [g.a, g.b].map(p => Math.max(0, Math.min(1, dot(sub(p, m.e.a), m.e.u) / m.e.L)));
      mine[m.e.i].push({ g, t0: Math.min(...t), t1: Math.max(...t), flip: t[0] > t[1] });
    } else rest.push(g);
  }
  for (const v of mine) v.sort((p, q) => p.t0 - q.t0);

  // The gates first, as they were on the old line
  const gone = new Map();
  for (const g of G) { const m = sideOf(g.p); if (m.d < 1) gone.set(g.id, { g, e: m.e, t: dot(sub(g.p, m.e.a), m.e.u) }); }
  const placed = new Map(), M = gone.get(mainId), raw = d.site.gateW > 0 ? rawGate(d.site) : null;
  const clamp = (e, W, t) => (e.L < W + 1 ? e.L / 2 : Math.max(W / 2 + 0.5, Math.min(e.L - W / 2 - 0.5, t)));
  const put = (q, e, t) => { placed.set(q.g.id, [e.i, t, q.g.W]); const p = add(e.a, e.u, t), way = dot(q.g.u, q.e.u) < 0 ? -1 : 1; q.g.it.x = R2(p[0]); q.g.it.y = R2(p[1]); q.g.it.rot = deg([e.u[0] * way, e.u[1] * way]); };
  if (M && raw && raw.W > 0) {
    // ...the main one where the keys have it, and those that stand against it
    const set = [M];
    for (const q of set) for (const v of gone.values()) if (!set.includes(v) && v.e === q.e && Math.abs(v.t - q.t) < (v.g.W + q.g.W) / 2 + 0.6) set.push(v);
    const e = B[raw.e], lo = Math.min(...set.map(q => q.t - q.g.W / 2)), hi = Math.max(...set.map(q => q.t + q.g.W / 2));
    let t = raw.t;
    if (Math.abs(raw.W - M.g.W) > 0.01 && Math.abs(raw.W - Math.max(0, Math.min(M.g.W, e.L - 1))) > 0.01) M.g.it.P = Object.assign({}, M.g.it.P, { W: mm(raw.W) });
    if (e.L > hi - lo + 1) t = Math.max(M.t - lo + 0.5, Math.min(e.L - (hi - M.t) - 0.5, t));
    for (const q of set) put(q, e, t + q.t - M.t);
  }
  for (const q of gone.values()) if (!placed.has(q.g.id)) {
    const on = roads.some(([a, b]) => segNear(q.g.p, a, b).d < q.g.W / 2), e = to[q.e.i];
    put(q, e, clamp(e, q.g.W, on ? dot(sub(segNear(q.g.p, e.a, e.b).q, e.a), e.u) : q.t / q.e.L * e.L));
  }

  // The fence, side by side: its own pieces, or a copy of the nearest where the line has a new side
  const used = new Set();
  for (const e of B) {
    let src = mine[from[e.i].i].filter(v => !used.has(v.g.id));
    const like = (mine[from[e.i].i][0] || {}).g;
    if (!src.length) {
      // (a side that had none, or was closed over, stays without)
      if (one || !mine[from[e.i].i].length) continue;
      const it = JSON.parse(JSON.stringify(like.it));
      it.id = fresh(d); delete it.pin;
      d.items.push(it);
      src = [{ g: { id: it.id, it }, t0: 0, t1: 1 }];
    }
    src.forEach((v, k) => {
      used.add(v.g.id);
      // (its ends as shares of the side; one that nearly met the corner meets it)
      const t = [k ? v.t0 : Math.min(v.t0, v.t0 < 0.02 ? 0 : 1), k < src.length - 1 ? v.t1 : v.t1 > 0.98 ? 1 : v.t1].map((q, j) => (one ? q : k === 0 && !j ? 0 : k === src.length - 1 && j ? 1 : q)), p = t.map(q => lerp(e.a, e.b, q));
      if (dist(p[0], p[1]) > 0.3) setEnds(v.g.it, ...(v.flip ? [p[1], p[0]] : p)); else used.delete(v.g.id);
    });
  }
  d.items = d.items.filter(i => i.type !== 'fence' || used.has(i.id) || rest.some(g => g.id === i.id));
  // A spur's end that met the line meets it still
  for (const g of rest) { const e = [g.a, g.b].map(p => (sideOf(p).d < TOL ? goal(p) : p)); if (dist(e[0], g.a) + dist(e[1], g.b) > 0.01 && dist(e[0], e[1]) > 0.5) setEnds(g.it, e[0], e[1]); }

  // The lights and cameras along it, as far from it as they were
  const ways = d.items.filter(i => i.type === 'road' || i.type === 'trench').map(it => ({ e: endsOf(it), hw: P_(it).W / 2 + 0.8 }));
  for (const { it, p } of lights) {
    if (it.pin || it.st === 'ex' || !pip(p, P0)) continue;
    // (beside a gate, it goes with the gate)
    const by = [...gone.values()].find(q => placed.has(q.g.id) && Math.abs(dot(sub(p, q.g.p), q.g.u)) < q.g.W / 2 + 4 && dist(p, q.g.p) < q.g.W / 2 + 6);
    if (by) {
      const v = sub(p, by.g.p), t = (by.g.it.rot || 0) * D2R, u = [Math.cos(t), Math.sin(t)], n = [-u[1], u[0]], x = dot(v, by.g.u), y = dot(v, by.g.n);
      it.rot = R2((((it.rot || 0) + (t - Math.atan2(by.g.u[1], by.g.u[0])) / D2R) % 360 + 360) % 360);
      it.x = R2(by.g.it.x + u[0] * x + n[0] * y); it.y = R2(by.g.it.y + u[1] * x + n[1] * y);
      continue;
    }
    const close = A.map(e => ({ e, q: segNear(p, e.a, e.b) })).filter(v => v.q.d < 6).sort((a, b) => a.q.d - b.q.d);
    if (!close.length) continue;
    const E = close[0], other = close.slice(1).find(v => (v.e.i + 1) % A.length === E.e.i || (E.e.i + 1) % A.length === v.e.i), e = to[E.e.i];
    let q, turn;
    if (other) {
      // In a corner: off both its sides as it was
      const v = to[other.e.i], c = Math.abs(crs(e.u, v.u)) < 0.05 ? null : (() => { const a = add(e.a, e.n, E.q.d), b = add(v.a, v.n, other.q.d), t = crs(sub(b, a), v.u) / crs(e.u, v.u); return add(a, e.u, t); })();
      q = c || add(goal(E.q.q), e.n, E.q.d);
    } else q = add(goal(E.q.q), e.n, E.q.d);
    turn = Math.atan2(crs(E.e.u, e.u), dot(E.e.u, e.u));
    // (along the fence out of the way of a road or a trench)
    const stop = w => ways.some(r => segNear(w, r.e[0], r.e[1]).d < r.hw);
    if (stop(q) && !stop(p)) for (const k of [1, -1, 2, -2, 3, -3, 4, -4, 6, -6]) { const w = add(q, e.u, k * 1.5); if (!stop(w) && sdist(w, P1) > 1) { q = w; break; } }
    it.x = R2(q[0]); it.y = R2(q[1]);
    if (Math.abs(turn) > 1e-3) it.rot = R2((((it.rot || 0) + turn / D2R) % 360 + 360) % 360);
  }
  return mirror(d);
}

/* The line brought back onto the land's own inset after the whole arrangement was turned with it */
export function lineToLand(d) {
  if (d.site.raw || !d.items.some(i => i.type === 'fence')) return mirror(d);
  const F = fenceLoop(d), g = mainGate(d);
  return F.pg ? carry(d, F.pg, inset(d.site), g && g.id) : mirror(d);
}
// What stands with the line: the fence, its gates, and the lights and cameras within 6 m of it inside
export function ofLine(d) {
  const pg = fenceOf(d.site).pg;
  return new Set(d.items.filter(i => PERIMETER.has(i.type) || (WATCH.has(i.type) && Math.abs(sdist([i.x, i.y], pg)) < 6)).map(i => i.id));
}

/* A change of the fence's own pieces (a corner dragged, a side moved): the gates on it go with the piece
   where it moved whole, and otherwise keep their place on it */
export function holdGates(d, change) {
  const S0 = segsOf(d), on = gatesOf(d).map(g => ({ g, h: hostOf(d, g, S0) })).filter(v => v.h);
  const r = change(), S1 = segsOf(d);
  for (const { g, h } of on) {
    if (g.it.pin || g.it.st === 'ex') continue;
    const now = S1.find(s => s.id === h.s.id), da = now && sub(now.a, h.s.a), db = now && sub(now.b, h.s.b);
    let p = g.p, s = now;
    if (now && dist(da, db) < 0.02) p = add(p, da);
    // (cut in two, or merged away: the nearest piece that runs the same way)
    const fit = v => segNear(p, v.a, v.b).d;
    if (!s || fit(s) > ON) s = S1.filter(v => Math.abs(crs(v.u, g.u)) < 0.5).sort((a, b) => fit(a) - fit(b))[0] || now;
    if (!s || (fit(s) > 8 && s !== now)) continue;
    const W = g.W, t = s.L < W + 0.6 ? s.L / 2 : Math.max(W / 2 + 0.3, Math.min(s.L - W / 2 - 0.3, dot(sub(p, s.a), s.u))), q = add(s.a, s.u, t), way = dot(g.u, s.u) < 0 ? -1 : 1;
    // (a gate in line across two pieces that still are stays as it is)
    if (dist(q, g.p) > 0.02 && !(fit(s) < 0.02 && dist(q, p) > 0.02 && S1.some(v => v !== s && Math.abs(crs(v.u, s.u)) < 0.01 && fit(v) < 0.5 + W / 2))) { g.it.x = R2(q[0]); g.it.y = R2(q[1]); }
    g.it.rot = deg([s.u[0] * way, s.u[1] * way]);
  }
  return r;
}

/* Where a gate W wide put down at m goes: on the fence within r, square to it with the yard behind it, its
   posts clear of the corners, on a half metre along it. Null away from any fence. */
export function gateSpot(d, m, W, { r = 3, skip = null } = {}) {
  const segs = segsOf(d), F = fenceLoop(d);
  let best = null;
  for (const s of segs) { const q = segNear(m, s.a, s.b); if (q.d <= r && (!best || q.d < best.d)) best = { s, d: q.d, t: dot(sub(q.q, s.a), s.u) }; }
  if (!best) return null;
  const { s } = best, lo = W / 2 + 0.3, hi = s.L - W / 2 - 0.3;
  if (hi < lo) return null;
  let t = Math.max(lo, Math.min(hi, Math.round(best.t * 2) / 2));
  // Against another gate of the same fence, post to post
  for (const g of gatesOf(d)) {
    if (g.id === skip) continue;
    const at = along(s, g); if (!at) continue;
    const need = (g.W + W) / 2, dt = best.t - at.t;
    if (Math.abs(dt) < need + 0.8) { const v = at.t + (dt < 0 ? -need : need); if (v >= lo && v <= hi) t = v; }
  }
  const p = add(s.a, s.u, t), n = [-s.u[1], s.u[0]], out = F.pg && pip(add(p, n, 0.7), F.pg) === false && pip(add(p, n, -0.7), F.pg);
  return { id: s.id, P: s.P, p: [R2(p[0]), R2(p[1])], rot: deg(out ? [-s.u[0], -s.u[1]] : s.u), t, L: s.L };
}
/* Where gate id goes when it is taken to m: onto the fence there, or loose where there is none, on a half metre
   (fine: to the centimetre, and only onto a fence right by it). P: the design's parameters of it, made already */
export function gateTo(d, id, m, fine = false, P = null) {
  const it = d.items.find(i => i.id === id), W = (P || P_(it || { type: 'gate' })).W, to = gateSpot(d, m, W, { r: fine ? 0.4 : 4, skip: id });
  const rot = to ? to.rot : (it && it.rot) || 0, p = to ? to.p : fine ? [R2(m[0]), R2(m[1])] : [Math.round(m[0] * 2) / 2, Math.round(m[1] * 2) / 2];
  const u = [Math.cos(rot * D2R), Math.sin(rot * D2R)], n = [-u[1], u[0]], north = (d.site && d.site.north) || 0;
  // (on the west fence, 12.5 m from its north end: the end nearest it)
  let label = 'In no fence';
  if (to) { const near = to.t <= to.L / 2, s = segsOf(d).find(v => v.id === to.id), w = near ? [-s.u[0], -s.u[1]] : s.u; label = 'In the ' + compass(-n[0], -n[1], north) + ' fence, ' + (near ? to.t : to.L - to.t).toFixed(1) + ' m from its ' + compass(w[0], w[1], north) + ' end'; }
  return { id, p, rot, W, a: add(p, u, -W / 2), b: add(p, u, W / 2), in: n, on: to && to.id, like: to && to.P, label };
}
export function putGate(d, g) {
  const it = d.items.find(i => i.id === g.id);
  if (it) Object.assign(it, { x: g.p[0], y: g.p[1], rot: g.rot });
}
/* After a change: a gate made wider or narrower takes the gates against its posts along with them, and the
   site's keys are read again */
export function settleLine(d, was) {
  if (was && d.items.some(i => i.type === 'gate')) {
    const G0 = gatesOf(was), G1 = gatesOf(d), done = new Set();
    for (const g of G1) {
      const o = G0.find(v => v.id === g.id);
      if (!o || Math.abs(o.W - g.W) < 1e-6 || Math.abs(dot(o.u, g.u)) < 0.999) continue;
      // (post by post outward, each neighbour as far as the post it stood against went)
      const go = (post0, post1, from) => {
        const v = sub(post1, post0);
        if (Math.hypot(v[0], v[1]) < 0.005) return;
        for (const q of G0) {
          if (q.id === from || q.id === g.id || done.has(q.id)) continue;
          const k = dist(q.a, post0) < 0.15 ? 0 : dist(q.b, post0) < 0.15 ? 1 : -1, now = k >= 0 && G1.find(w => w.id === q.id);
          if (!now || now.it.pin || now.it.st === 'ex' || dist(now.p, q.p) > 0.01 || Math.abs(now.W - q.W) > 1e-6) continue;
          done.add(q.id);
          now.it.x = R2(q.p[0] + v[0]); now.it.y = R2(q.p[1] + v[1]);
          const far = k ? q.a : q.b;
          go(far, add(far, v), q.id);
        }
      };
      go(o.a, g.a, g.id); go(o.b, g.b, g.id);
    }
  }
  return mirror(d);
}
/* A road (its pieces, ids) that goes out through the fence: where it crosses a piece with no vehicle gate
   there; null where it does not */
export function crossing(d, ids) {
  const G = gatesOf(d).filter(g => !g.ped), F = fenceLoop(d).pg;
  for (const s of segsOf(d)) for (const it of d.items) {
    if (it.type !== 'road' || !ids.includes(it.id)) continue;
    const e = endsOf(it), p = meet(e[0], e[1], s.a, s.b);
    if (p && !G.some(g => segNear(p, g.a, g.b).d < 0.3) && (!F || Math.abs(sdist(p, F)) < 0.6)) return { p, it, s };
  }
  return null;
}
/* A gate for a road where it goes out: the main gate, where no road uses it yet, or else one more, a metre
   wider than the paving. The gate's id. */
export function gateForRoad(d, ids, more = false) {
  const x = crossing(d, ids);
  if (!x) return null;
  const g = mainGate(d), used = g && d.items.some(i => i.type === 'road' && !ids.includes(i.id) && meet(...endsOf(i), g.a, g.b));
  if (g && !g.ped && !used && !more && !g.it.pin && g.it.st !== 'ex') {
    const at = gateAt(d.site, x.p);
    if (at) { const line = holdPerimeter(d); setGate(d.site, at); line(d); if (!crossing(d, ids)) return g.id; }
  }
  const W = Math.ceil((P_(x.it).W + 1) * 2) / 2, to = gateSpot(d, x.p, W);
  if (!to) return null;
  const it = { id: fresh(d), type: 'gate', x: to.p[0], y: to.p[1], rot: to.rot, desig: named(d, 'GT'), P: Object.assign(gateLike(to.P), { W }) };
  d.items.push(it);
  mirror(d);
  return it.id;
}
/* A gate of the fence it stands on: as high, and filled as it is */
export function gateLike(P) {
  const o = {};
  if (P.H !== 2.5) o.H = P.H;
  if (P.fill !== 'chain') o.fill = P.fill === 'wall' ? 'sheet' : P.fill;
  if (P.top === 'none') o.barb = 'no';
  return o;
}

// Every piece of the fence and the gates in it made as piece id is
export function alike(d, id) {
  const s0 = d.items.find(i => i.id === id && i.type === 'fence');
  if (!s0) return;
  const { L, ...P } = s0.P || {}, full = P_(s0), like = gateLike(full);
  for (const it of d.items) {
    if (it.pin || it.st === 'ex' || it === s0) continue;
    if (it.type === 'fence') it.P = Object.assign(JSON.parse(JSON.stringify(P)), { L: (it.P || {}).L });
    else if (it.type === 'gate' && gateTo(d, it.id, [it.x, it.y], true).on) { const { H, fill, barb, ...G } = it.P || {}; it.P = Object.assign(G, like); }
  }
}

/* ---- Lighting and cameras --------------------------------------------------------------------- */
/* Lighting poles and cameras for the yard as it stands (S, its layout), as items: gives back those added.

   Lighting. Floodlight masts of 10 m stand 1.1 m behind the kerb of each long road, about 40 m apart and
   on alternate sides, two floodlights on each aimed over the road into the yard. Poles of 4 m, about
   25 m apart and 3 m inside the fence, light its line and the plant near it: 2.5 to 4 lux over all
   the equipment is the utility target.
   Cameras. A 6 m pole inside each corner and one by the gate, 3 m from the fence, looking over the yard.
   Nothing stands within 3 m of the fence, where it would help someone over it, and none goes where
   plant, a building, a road or a trench is in the way. What stands there already counts. */
export function placeWatch(d, S, { lights = true, cameras = true } = {}) {
  const made = [], FP = fenceOf(d.site).pg, C = centroid(FP), yaw = v => R2((v / D2R % 360 + 360) % 360);
  const put = (type, base, x, y, a, P) => { const it = { id: fresh(d), type, x: R2(x), y: R2(y), rot: yaw(a), desig: named(d, base), P }; d.items.push(it); made.push(it); };
  const lamps = d.items.filter(i => i.type === 'light').map(i => [i.x, i.y]), cams = d.items.filter(i => i.type === 'cctv').map(i => [i.x, i.y]);
  const { clear, under, swing, rects, inRect, onBend } = openGround(d, S);
  const inside = (x, y, m) => sdist([x, y], FP) > m, off = (list, x, y, m) => !list.some(l => Math.hypot(l[0] - x, l[1] - y) < m);
  const free = (x, y, m, h) => inside(x, y, 2.9) && clear(x, y, m) && !rects.some(q => inRect(q, x, y, 0.8)) && !onBend(x, y, 1.0) && !swing(x, y) && !under(x, y, h);
  const fr = offset(FP, -3).pg || [];
  if (lights) {
    // Floodlight masts
    for (const r of rects) {
      if (r.it.type !== 'road' || r.it.P.cl === 'off' || r.b - r.a < 12) continue;
      const L = r.b - r.a, n = Math.max(1, Math.round((L - 10) / 40));
      for (let k = 0; k < n; k++) {
        const lx = n === 1 ? (r.a + r.b) / 2 : r.a + 6 + (L - 12) * k / (n - 1);
        for (const sd of k % 2 ? [-1, 1] : [1, -1]) {
          const ly = sd * (r.hw + 1.1), x = r.x + lx * r.c - ly * r.s, y = r.y + lx * r.s + ly * r.c;
          if (!inside(x, y, 3.0) || !clear(x, y, 1.2) || !off(lamps, x, y, 15) || !off(cams, x, y, 2)) continue;
          if (rects.some(q => q !== r && inRect(q, x, y, 0.8)) || onBend(x, y, 1.2) || swing(x, y) || under(x, y, 10.5)) continue;
          lamps.push([x, y]);
          put('light', 'LP', x, y, Math.atan2(-sd * r.c, sd * r.s), {});
          break;
        }
      }
    }
    // Along the fence, a floodlight on each aimed into the yard
    for (let i = 0; i < fr.length; i++) {
      const a = fr[i], b = fr[(i + 1) % fr.length], L = dist(a, b);
      if (L < 8) continue;
      const tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L, n = Math.max(1, Math.round(L / 25));
      for (let k = 0; k <= n; k++) {
        const t0 = L * k / n;
        for (const dt of [0, 2, -2, 4, -4]) {
          const t = Math.max(0, Math.min(L, t0 + dt)), x = a[0] + tx * t, y = a[1] + ty * t;
          if (!free(x, y, 0.8, 4.3) || !off(lamps, x, y, 12) || !off(cams, x, y, 2)) continue;
          lamps.push([x, y]);
          put('light', 'LP', x, y, Math.atan2(tx, -ty), { H: 4 });
          break;
        }
      }
    }
  }
  if (cameras) {
    // (on an outline, only the corners the fence really turns at, 30 degrees or more, 15 m apart)
    const spots = (isPoly(d.site) ? realCorners(fr, 30, 15) : fr).map(p => [p[0], p[1], 'corner']), g = mainGate(d);
    if (g) for (const sd of [-1, 1]) { const p = add(add(g.p, g.n, 3), g.u, sd * (g.W / 2 + 2)); spots.push([p[0], p[1], 'gate']); }
    let gateCam = !!g && !off(cams, g.p[0], g.p[1], 8);
    for (const [x0, y0, kind] of spots) {
      if (kind === 'gate' && gateCam) continue;
      if (kind === 'corner' && !off(cams, x0, y0, 8)) continue;
      let at = null;
      for (const dd of [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6]) for (const ee of kind === 'corner' ? [0, 1.5, 3, 4.5, 6] : [0]) {
        const x = x0 + dd, y = y0 + (kind === 'corner' ? ee * Math.sign(C[1] - y0) : 0);
        if (!at && free(x, y, 0.6, 6.3) && off(lamps, x, y, 2) && off(cams, x, y, 2)) at = [x, y];
      }
      if (!at) continue;
      if (kind === 'gate') gateCam = true;
      cams.push(at);
      put('cctv', 'CAM', at[0], at[1], Math.atan2(C[1] - at[1], C[0] - at[0]), {});
    }
  }
  return made;
}
/* An older design as it is opened (model.js marks it): its lighting and cameras, drawn round it by the rules
   until now, stand on it as items from here on. lay: the layout of a design (layout.js) */
export function settleWatch(d, layout) {
  if (!d.site.watch) return d;
  delete d.site.watch;
  if (!isEmpty(d)) try { placeWatch(d, layout(d)); } catch (e) { console.error(e); }
  return d;
}
/* What takes the ground a pole would stand on. clear(x, y, m): nothing the items drew comes within m; swing: in
   the way of a gate's leaves; under(x, y, h): a pole h high would come too near a conductor */
function openGround(d, S) {
  // Rough ground footprints (circles) of everything drawn...
  const busy = [], air = [], own = new Set(d.items.filter(isSecurity).map(i => i.id)), N = Math.max(0.5, ...(S.yards || []).map(y => (y.sf ? y.sf.N / 1000 : 0)));
  for (const q of S.prims) {
    if (q.k === 'tube' && !q.only2d && !q.planOnly && (q.m === 'cond' || (q.L === 'bus' && q.m === 'alu'))) {
      for (let i = 1; i < q.pts.length; i++) { const a = q.pts[i - 1], b = q.pts[i], n = Math.max(1, Math.ceil(dist(a, b))); for (let k = 0; k <= n; k++) air.push([...lerp(a, b, k / n), N + 0.6, a[2] + (b[2] - a[2]) * k / n]); }
      continue;
    }
    if (q.only3d || q.L === 'site' || own.has(q.o) || q.m === 'cond' || q.m === 'steelw' || q.m === 'cable') continue;
    if (q.k === 'box' && q.c[2] - q.s[2] / 2 < 3) busy.push([q.c[0], q.c[1], Math.hypot(q.s[0], q.s[1]) / 2]);
    else if ((q.k === 'cyl' || q.k === 'ins') && q.p[2] < 3) busy.push([q.p[0], q.p[1], Math.max(q.r, q.r2 || 0)]);
  }
  // ...in a grid of 5 m cells, so a spot asks only the circles near it
  const CELL = 5, key = (i, j) => i * 65536 + j;
  const grid = list => {
    const cells = new Map();
    for (const b of list) for (let i = Math.floor((b[0] - b[2]) / CELL); i <= Math.floor((b[0] + b[2]) / CELL); i++) for (let j = Math.floor((b[1] - b[2]) / CELL); j <= Math.floor((b[1] + b[2]) / CELL); j++) {
      const k = key(i, j); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(b);
    }
    return (x, y, m, hit = () => true) => {
      for (let i = Math.floor((x - m) / CELL); i <= Math.floor((x + m) / CELL); i++) for (let j = Math.floor((y - m) / CELL); j <= Math.floor((y + m) / CELL); j++) {
        const c = cells.get(key(i, j));
        if (c) for (const b of c) if (Math.hypot(b[0] - x, b[1] - y) < b[2] + m && hit(b)) return true;
      }
      return false;
    };
  };
  const on = grid(busy), over = grid(air), gates = gatesOf(d), pits = [];
  // (a pole stands on nothing of a piece of plant's own ground, open or not: a STATCOM's yard, a condenser's lane)
  const plots = Object.values(S.items).filter(R => PLANT.includes(R.item.type)).map(groundOf);
  // (the soakaway, the oil separator before it, and the pipe between the two)
  const ways = groundWays(d, S), D = S.site ? S.site.drain : drainOf(d, S), two = D ? [D.soakaway, D.separator].filter(Boolean) : [];
  if (two.length) {
    const lo = k => Math.min(...two.map(q => q[k] - q[k + 2] / 2)), hi = k => Math.max(...two.map(q => q[k] + q[k + 2] / 2));
    pits.push([(lo(0) + hi(0)) / 2, (lo(1) + hi(1)) / 2, hi(0) - lo(0), hi(1) - lo(1)]);
  }
  return Object.assign(ways, {
    clear: (x, y, m) => !on(x, y, m) && !plots.some(pg => sdist([x, y], pg) > -0.35) && !pits.some(q => Math.abs(x - q[0]) < q[2] / 2 + m && Math.abs(y - q[1]) < q[3] / 2 + m), under: (x, y, h) => over(x, y, 0, b => b[3] < h + N),
    swing: (x, y) => gates.some(g => { const v = sub([x, y], g.p); return Math.abs(dot(v, g.u)) < g.W / 2 + 0.5 && Math.abs(dot(v, g.n)) < (g.P.kind === 'slide' ? 1 : g.P.kind === 'swing2' ? g.W / 2 : g.W) + 0.8; }),
  });
}
/* The lights and cameras a change left something standing on, or a road laid over, moved to the nearest open
   ground, up to 40 m off, a machine hall being that deep (d0, S0: before the change, S: after). One in the way of something before stays. */
export function clearWatch(d, S, d0, S0) {
  const list = d.items.filter(i => WATCH.has(i.type) && !i.pin && i.st !== 'ex');
  if (!list.length) return [];
  const FP = fenceOf(d.site).pg, G = openGround(d, S), G0 = S0 && openGround(d0, S0), out = [];
  const bad = (g, x, y, h, m = 0.3) => !g.clear(x, y, m) || g.rects.some(q => q.it.type === 'road' && g.inRect(q, x, y, m)) || g.under(x, y, h);
  for (const it of list) {
    const h = P_(it).H, o = d0 && d0.items.find(i => i.id === it.id);
    // (two carried along with the fence onto the same ground: one of them goes)
    const share = (l, v) => l.some(i => i.id !== v.id && WATCH.has(i.type) && Math.hypot(i.x - v.x, i.y - v.y) < 0.8), both = share(d.items, it) && !(o && share(d0.items, o));
    if (!both && (!bad(G, it.x, it.y, h) || (G0 && o && bad(G0, o.x, o.y, h)))) continue;
    const alone = (x, y) => !d.items.some(i => i !== it && WATCH.has(i.type) && Math.hypot(i.x - x, i.y - y) < 2), home = sdist([it.x, it.y], FP) > 0;
    let to = null;
    for (let r = 1; r <= 40 && !to; r++) for (let k = 0; k < 16 && !to; k++) {
      const x = it.x + r * Math.cos(k * Math.PI / 8), y = it.y + r * Math.sin(k * Math.PI / 8);
      if (!bad(G, x, y, h, 0.8) && !G.rects.some(q => G.inRect(q, x, y, 0.8)) && !G.onBend(x, y, 1) && !G.swing(x, y) && alone(x, y) && (!home || sdist([x, y], FP) > 2.9)) to = [x, y];
    }
    if (to) { it.x = R2(to[0]); it.y = R2(to[1]); out.push(it.id); }
  }
  return out;
}
const inRect = (r, x, y, m) => { const dx = x - r.x, dy = y - r.y, u = dx * r.c + dy * r.s, v = -dx * r.s + dy * r.c; return Math.abs(u) <= r.hl + m && Math.abs(v) <= r.hw + m; };
// Whether a road runs over an outline on the site: its straight run, its bends and where a branch turns in, kerb and all
export function paving(d, S) {
  const pgs = groundWays(d, S).rects.filter(r => r.it.type === 'road').flatMap(r => {
    const N = (S.net && S.net[r.it.id]) || {}, on = (u, v) => [r.x + u * r.c - v * r.s, r.y + u * r.s + v * r.c], out = r.b > r.a ? [[on(r.a, -r.hw), on(r.b, -r.hw), on(r.b, r.hw), on(r.a, r.hw)]] : [];
    for (const A of N.arcs || []) for (let k = 0; k < 6; k++) {
      const p = [k, k + 1].map(i => A.a0 + (A.a1 - A.a0) * i / 6), at = (q, a) => on(A.cx + q * Math.cos(a), A.cy + q * Math.sin(a)), ri = A.ri - (A.wide ? A.wide.e : 0) - 0.15, ro = A.ro + 0.15;
      out.push([at(ri, p[0]), at(ro, p[0]), at(ro, p[1]), at(ri, p[1])]);
    }
    return N.fil ? out.concat(bendsOf(r.it, N)) : out;
  });
  return pg => pgs.some(q => overlapArea(pg, q) > 0.005);
}
/* Where the yard's drain goes to ground: the soakaway (sx, sy, sw by sh), in the corner farthest from the gate
   (on an outline, the farthest it fits in), and the oil separator before it, on its side sgn towards the
   middle of the yard; far, the drain's corner it leaves from. Off the roads and their bends (paving). Null on a
   site too small for them. */
export function drainOf(d, S) {
  const s = d.site, W = s.W, D = s.D, FP = isPoly(s) ? fenceOf(s).pg : null, C = FP ? centroid(FP) : [W / 2, D / 2], di = s.fence + 1.2, DR = FP ? offset(FP, -1.2).pg : null;
  const roomy = FP ? !!DR && Math.abs(area(DR)) > 400 && Math.min(...[0, 1].map(k => Math.max(...DR.map(p => p[k])) - Math.min(...DR.map(p => p[k])))) > 12 : W - 2 * di > 12 && D - 2 * di > 12;
  if (!roomy) return null;
  const main = s.raw || !gatesOf(d).length ? null : mainGate(d), gt = main ? main.p : null, sw = 4, sh = 2.4, off = sh / 2 + 2.2, ow = 3, oh = 1.6;
  const corners = FP ? DR : [[di, di], [W - di, di], [W - di, D - di], [di, D - di]];
  // (whether a road runs over it there, or over its separator, on the side v of it)
  const road = paving(d, S), box = (x, y, w, h) => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
  const paved = (x, y, v) => [box(x, y, sw, sh), box(x, y + v * off, ow, oh)].some(road);
  let far, sx, sy;
  if (!FP) {
    far = gt ? corners.reduce((a, c) => Math.hypot(c[0] - gt[0], c[1] - gt[1]) > Math.hypot(a[0] - gt[0], a[1] - gt[1]) ? c : a) : corners[2];
    const ix = far[0] < W / 2 ? 1 : -1, iy = far[1] < D / 2 ? 1 : -1, x0 = far[0] + ix * 3.4, y0 = far[1] + iy * 3;
    sx = x0; sy = y0;
    // (off a road that goes by that corner: along the fence or in from it, to the nearest open ground)
    if (paved(x0, y0, iy)) {
      const on = [...Object.values(S.items).filter(R => PLANT.includes(R.item.type) || R.item.type === 'bld' || R.item.type === 'kiosk').map(groundOf), ...(S.bays || []).map(b => b.strip), ...(S.yards || []).map(y => y.house)].filter(Boolean);
      const open = (x, y) => !paved(x, y, iy) && !on.some(pg => overlapArea(pg, box(x, y, sw, sh)) + overlapArea(pg, box(x, y + iy * off, ow, oh)) > 0.02);
      find: for (let t = 0.5; t < 30; t += 0.5) for (const [u, v] of [[1, 0], [0, 1], [1, 1]]) if (open(x0 + ix * u * t, y0 + iy * v * t)) { sx = x0 + ix * u * t; sy = y0 + iy * v * t; break find; }
    }
  } else {
    const ref = gt || C, byFar = corners.slice().sort((a, c) => Math.hypot(c[0] - ref[0], c[1] - ref[1]) - Math.hypot(a[0] - ref[0], a[1] - ref[1]));
    const fits = (x, y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([u, v]) => sdist([x + u * sw / 2, y + v * sh / 2], FP) > 1.5)
      && [[-1, 1], [1, 1]].every(([u, v]) => sdist([x + u * 1.5, y + Math.sign(C[1] - y) * off + v * 0.8], FP) > 1.5);
    for (const any of [false, true]) for (const c of far ? [] : byFar) {
      const ux = C[0] - c[0], uy = C[1] - c[1], L = Math.hypot(ux, uy) || 1;
      for (let t = 3; t < Math.min(40, L); t += 1) {
        const x = c[0] + ux / L * t, y = c[1] + uy / L * t;
        if (fits(x, y) && (any || !paved(x, y, C[1] >= y ? 1 : -1))) { far = c; sx = x; sy = y; break; }
      }
      if (far) break;
    }
    if (!far) { far = byFar[0]; sx = C[0]; sy = C[1]; }
  }
  // (on an outline the separator goes toward the middle of the yard, as it does on a rectangle)
  const sgn = FP ? (C[1] >= sy ? 1 : -1) : (far[1] < D / 2 ? 1 : -1);
  return { far, sx, sy, sw, sh, sgn, soakaway: [sx, sy, sw, sh], separator: [sx, sy + sgn * off, ow, oh] };
}
/* The roads, trenches and ducts as they lie: rects, oriented rectangles, a and b where the straight run of each
   starts and ends; onBend, whether a point is within m of a bend or of the corner a branch turns in on */
export function groundWays(d, S) {
  const rects = [], bends = [], corners = [];
  for (const it of d.items) {
    const N = S.net && S.net[it.id], R = S.items[it.id];
    if (!['road', 'trench', 'duct'].includes(it.type) || !R) continue;
    const P = R.P, yaw = (it.rot || 0) * D2R, L = P.L, Wd = it.type === 'duct' ? (R.out.foot ? R.out.foot.y * 2 : 1) : P.W;
    // (a road stops short of a bend it turns at)
    const a = N?.ends ? -L / 2 + Math.max(0, N.ends[0].trim, N.ends[0].wt || 0) : -L / 2, b = N?.ends ? L / 2 - Math.max(0, N.ends[1].trim, N.ends[1].wt || 0) : L / 2;
    rects.push({ it, x: it.x, y: it.y, c: Math.cos(yaw), s: Math.sin(yaw), hl: L / 2, hw: Wd / 2 + (it.type === 'road' ? 0.15 : 0), yaw, a, b });
    if (!N) continue;
    for (const A of N.arcs || []) { const c = R.toWorld([A.cx, A.cy, 0]); bends.push([c[0], c[1], A.wide ? Math.max(0, A.ri - A.wide.e) : A.ri, A.ro]); }
    for (const F of N.fil || []) if (F.K) {
      const k = R.toWorld([F.K[0], F.K[1], 0]), T = Math.hypot(F.K[0] - F.cx - F.r * Math.cos(F.a0), F.K[1] - F.cy - F.r * Math.sin(F.a0));
      corners.push([k[0], k[1], T + 0.5]);
    }
  }
  const onBend = (x, y, m) => bends.some(q => { const r = Math.hypot(x - q[0], y - q[1]); return r > q[2] - m && r < q[3] + m; }) || corners.some(q => Math.hypot(x - q[0], y - q[1]) < q[2] + m);
  return { rects, inRect, onBend };
}
// The corners of an outline that it really turns at (by deg or more), no two within gap of each other
function realCorners(pg, turn, gap) {
  const out = [], n = pg.length;
  for (let i = 0; i < n; i++) {
    const a = pg[(i + n - 1) % n], b = pg[i], c = pg[(i + 1) % n];
    let tr = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])); if (tr > Math.PI) tr = 2 * Math.PI - tr;
    if (tr / D2R >= turn && !out.some(q => dist(q, b) < gap)) out.push(b);
  }
  return out;
}
