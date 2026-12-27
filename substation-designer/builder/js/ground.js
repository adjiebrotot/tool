/* How the works in the ground meet, worked out over the whole site and handed to each piece as it is
   built, so that none is drawn through another:

     cable trench   stops at the outside of a transformer's or reactor's bund. A trench through the
                    wall would let the oil out along the cables, so they go on in sealed ducts, and
                    its last pit stands clear of the wall
     kerbs          dropped to the road through a gate, as far in as its leaves swing
     apron          a building's paving stops at the back of a road's kerb and follows it round a bend
     earth straps   a kiosk's go down beside the trench that runs in under it, not through its covers

   analyse() (net.js) says how the trenches and roads join each other; this adds to what it says. */

import { fenceOf, gateEdgeOf, isPoly } from './plot.js';
import { gatesOf } from './perimeter.js';
import { KERB } from './parts/civil.js';
import { WT } from './parts/power.js';

const D2R = Math.PI / 180, mm = v => Math.round(v * 1000) / 1000;
const frame = it => { const a = (it.rot || 0) * D2R, c = Math.cos(a), s = Math.sin(a); return { in: p => { const x = p[0] - it.x, y = p[1] - it.y; return [x * c + y * s, -x * s + y * c]; }, out: p => [it.x + p[0] * c - p[1] * s, it.y + p[0] * s + p[1] * c], c, s }; };
// A direction given in frame A, in frame B
const turned = (A, B, [x, y]) => { const X = x * A.c - y * A.s, Y = x * A.s + y * A.c; return [X * B.c + Y * B.s, -X * B.s + Y * B.c]; };

// The square cover over the end of a trench w wide
export const pitSize = w => Math.max(1.2, w + 0.3);

/* The gate: g0 and g1 the ends of the gap in the fence, u along it and n into the site, gw its width;
   and the side of the fence it is in: a its first corner, L how long it is, at how far along it the
   middle of the gate comes, P a point so far along it */
export function gateOf(s) {
  const f = s.fence, F = isPoly(s) ? fenceOf(s).pg : [[f, f], [s.W - f, f], [s.W - f, s.D - f], [f, s.D - f]], e = gateEdgeOf(s, F.length);
  const a = F[e], b = F[(e + 1) % F.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const gw = Math.max(0, Math.min(s.gateW, L - 1)), at = Math.max(gw / 2 + 0.5, Math.min(L - gw / 2 - 0.5, s.gatePos * L)), P = t => [a[0] + u[0] * t, a[1] + u[1] * t];
  return { a, L, at, P, g0: P(at - gw / 2), g1: P(at + gw / 2), u, n: [-u[1], u[0]], gw };
}

/* What each piece needs to know of the others, by id: { drop, apron, strap }, and the trenches' ends in
   net trimmed. solve(it): a piece's own values; out(it): what it built (for a bund's size). */
export function fitGround(d, net, solve, out) {
  const fit = {}, of = (...t) => d.items.filter(i => t.includes(i.type)), add = (id, o) => { fit[id] = Object.assign(fit[id] || {}, o); };
  const roads = of('road').filter(i => net[i.id]).map(it => ({ it, P: solve(it), F: frame(it), N: net[it.id] }));
  const trenches = of('trench').filter(i => net[i.id]).map(it => ({ it, P: solve(it), F: frame(it), N: net[it.id] }));

  for (const tx of trenches.length ? of('tx', 'tx3', 'pst', 'reactor') : []) {
    const B = (out(tx) || {}).bund, F = frame(tx);
    if (!B) continue;
    const o = [B.bx + WT, B.by + WT], mid = B.at || [0, 0];
    for (const { P, F: T, N } of trenches) for (const k of [0, 1]) {
      const E = N.ends[k], q = F.in(T.out([(k ? 1 : -1) * P.L / 2, 0])).map((v, i) => v - (mid[i] || 0)), u = turned(T, F, [k ? -1 : 1, 0]);
      if (E.kind !== 'dead' || Math.abs(q[0]) >= o[0] || Math.abs(q[1]) >= o[1]) continue;
      const way = Math.min(...[0, 1].map(i => (Math.abs(u[i]) < 1e-6 ? Infinity : (Math.sign(u[i]) * o[i] - q[i]) / u[i])));
      const trim = mm(way + pitSize(P.W) / 2 + 0.05), most = P.L - N.ends[1 - k].trim;
      // (a spur too short to stop clear of the wall is ducts from the trench it leaves)
      E.trim = E.ct = trim < most - 0.6 ? trim : most;
    }
  }

  const s = d.site, G0 = s && s.raw && s.gateW > 0 ? gateOf(s) : null;
  const gates = G0 ? [{ m: [0, 1].map(i => (G0.g0[i] + G0.g1[i]) / 2), n: G0.n, gw: G0.gw, in: G0.gw / 2 }]
    : gatesOf(d).filter(g => !g.ped).map(g => ({ m: g.p, n: g.n, gw: g.W, in: g.P.open === 'out' || g.P.kind === 'slide' ? 0.3 : g.P.kind === 'swing' ? g.W : g.W / 2, out: g.P.open === 'out' ? (g.P.kind === 'swing' ? g.W : g.W / 2) : 0 }));
  for (const G of gates) for (const { it, P, F } of roads) {
    const p = F.in(G.m), n = turned({ c: 1, s: 0 }, F, G.n), side = Math.sign(n[0]);
    if (Math.abs(n[0]) < 0.87 || Math.abs(p[1]) > (P.W + G.gw) / 2 || Math.abs(p[0]) > P.L / 2 + G.gw) continue;
    const drop = [p[0] - side * Math.max(0.6, (G.out || 0) + 0.3), p[0] + side * (G.in + 0.3)].sort((a, b) => a - b).map(mm), was = fit[it.id] && fit[it.id].drop;
    add(it.id, { drop: [...(was || []), drop] });
  }

  for (const b of of('bld')) { const pg = apron(solve(b), frame(b), roads); if (pg) add(b.id, { apron: pg }); }

  for (const k of trenches.length ? of('kiosk') : []) {
    const P = solve(k), F = frame(k), y = Math.min(P.W * 0.25, Math.max(0.04, P.W / 2 - 0.07) - 0.065);
    const over = p => trenches.some(({ P: Q, F: T, N }) => { const q = T.in(F.out(p)), l = Q.L / 2, near = N.ends.some((E, i) => { const t = i ? l : -l, e = F.in(T.out([t, 0])); return E.kind === 'dead' && Math.abs(q[0] - t) < 1.8 && (Math.abs(e[0]) > P.L / 2 + 0.15 || Math.abs(e[1]) > P.W / 2 + 0.15); }); return Math.abs(q[0]) < l + 0.7 && Math.abs(q[1]) < (near ? pitSize(Q.W) : Q.W) / 2 + 0.06; });
    // (1 where it always is, -1 on the other side of the middle, 0 none at this end)
    const strap = [-1, 1].map(e => (!over([e * (P.L / 2 + 0.154), y]) ? 1 : !over([e * (P.L / 2 + 0.154), -y]) ? -1 : 0));
    if (strap.some(v => v < 1) && strap.some(Boolean)) add(k.id, { strap });
  }
  return fit;
}

/* A building's apron where roads come close to it, as an outline in its own frame: 1 m of paving round
   the walls, each side drawn back to the kerb of a road along it, and a corner that would lie in a bend
   (or in the turn of a branch) rounded along the back of its kerb. Null where nothing is in the way. */
function apron(P, F, roads) {
  const in0 = [P.L / 2 + 0.05, P.W / 2 + 0.05], x = [-P.L / 2 - 1, P.L / 2 + 1], y = [-P.W / 2 - 1, P.W / 2 + 1], bends = [];
  let cut = false;
  for (const { P: R, F: T, N } of roads) {
    const h = R.W / 2 + (R.kerb === 'none' ? 0 : KERB), u = turned(T, F, [1, 0]), ends = N.ends.map((E, i) => F.in(T.out([(i ? 1 : -1) * (R.L / 2 - Math.max(0, E.trim)), 0])));
    for (const [i, own, other] of [[1, y, x], [0, x, y]]) {
      // (i the way across the road)
      if (Math.abs(u[i]) > 0.02) continue;
      const lo = Math.min(ends[0][1 - i], ends[1][1 - i]), hi = Math.max(ends[0][1 - i], ends[1][1 - i]), c = (ends[0][i] + ends[1][i]) / 2;
      if (Math.min(hi, other[1]) - Math.max(lo, other[0]) < 0.3) continue;
      if (c > 0 && c - h < own[1]) { own[1] = Math.max(in0[i], c - h); cut = true; }
      if (c < 0 && c + h > own[0]) { own[0] = Math.min(-in0[i], c + h); cut = true; }
    }
    const back = R.kerb === 'none' ? 0 : KERB;
    for (const A of N.arcs || []) { const w = A.wide || { cx: A.cx, cy: A.cy, r: A.ri }; bends.push({ c: F.in(T.out([w.cx, w.cy])), r: w.r - back }); }
    for (const A of N.fil || []) bends.push({ c: F.in(T.out([A.cx, A.cy])), r: A.r - back });
  }
  const pg = [];
  for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const k = [x[i], y[j]], s = [i ? 1 : -1, j ? 1 : -1];
    // The bend whose centre lies on the building's side of the corner, and whose kerb passes inside it
    const B = bends.find(({ c, r }) => { const v = [(k[0] - c[0]) * s[0], (k[1] - c[1]) * s[1]]; return r > 0.5 && v[0] > 0 && v[1] > 0 && v[0] <= r + 0.02 && v[1] <= r + 0.02 && Math.hypot(...v) > r + 0.01; });
    if (!B) { pg.push(k); continue; }
    cut = true;
    const dx = k[0] - B.c[0], dy = k[1] - B.c[1], a = Math.atan2(dy, Math.sqrt(Math.max(0, B.r * B.r - dy * dy)) * s[0]), b = Math.atan2(Math.sqrt(Math.max(0, B.r * B.r - dx * dx)) * s[1], dx);
    // (a where it meets the side along x, b the one along y: anticlockwise, the lower left corner is come to by b)
    const t0 = i === j ? b : a, t = (i === j ? a : b) - t0, t1 = t0 + (t < 0 ? t + 2 * Math.PI : t);
    for (let n = 0; n <= 10; n++) { const t = t0 + (t1 - t0) * n / 10; pg.push([B.c[0] + B.r * Math.cos(t), B.c[1] + B.r * Math.sin(t)]); }
  }
  return cut ? pg.map(p => p.map(mm)) : null;
}
