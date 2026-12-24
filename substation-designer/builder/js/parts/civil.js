/* Civil works: roads, cable trenches and duct crossings.

   Road. A straight piece of carriageway (L along its local x, W kerb face to kerb face) with
   precast concrete kerbs on its edges, a sealed surface on a granular sub-base, and a centre
   line on the plan. Pieces are drawn on the plan end to end and join into a network: how each
   end looks (a bend, a branch, a dead end, the way out through the gate) comes from what it
   meets, worked out in net.js and handed to build() as ctx.net. A bend turns on an arc of inside
   kerb radius R; a branch opens the kerb of the road it meets and turns into it on two fillets
   of radius R / 2. Roads for transformer delivery are usually 5 to 6 m wide with 9 to 15 m inside
   radii, so a low loader can make the turn; inspection roads 3.5 to 4 m.

   Cable trench. Precast concrete U sections with loose covers: the covers' joints show on the
   plan and the U on a section. The covers stand a little proud of the finished surface so
   water runs off them. Trenches join the same way: an end wall only where a trench stops.

   Duct crossing. Where a trench meets a road the cables go under it in PVC ducts cast in a
   concrete surround, the trench stopping either side. On the plan the duct bank shows as hidden
   lines across the road.

   Each component is in a file of its own (road.js, cable-trench.js, duct-crossing.js); this file
   holds the pieces they share. */

import { Detail } from './detail.js';
import { Geo, def, r2 } from './common.js';

export const KERB = 0.15;                               // precast kerb width
export const only3d = p => { if (p) p.only3d = true; return p; }, noPlan = p => { if (p) p.noPlan = true; return p; };
export const KERB_UP = 0.15, KERB_D = 0.3;                     // its upstand, and depth below FGL
export const SURF = 0.25, SUBB = 0.2;                          // sealed surface and base; sub-base under it

// Points along an arc about (cx, cy), radius r, angles a0 to a1 (radians), about every step metres
export function arcPts(cx, cy, r, a0, a1, step = 0.35) {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * Math.max(r, 0.1) / step)), out = [];
  for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
  return out;
}
// A polyline moved k to its left (mitred at each turn)
export function offsetLine(pts, k) {
  const n = pts.length, nm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [-dy / L, dx / L]; };
  return pts.map((p, i) => {
    const n0 = i > 0 ? nm(pts[i - 1], p) : null, n1 = i < n - 1 ? nm(p, pts[i + 1]) : null;
    let v = n0 && n1 ? [n0[0] + n1[0], n0[1] + n1[1]] : (n0 || n1);
    const L = Math.hypot(v[0], v[1]) || 1, c = n0 && n1 ? Math.max(0.3, (v[0] * n0[0] + v[1] * n0[1]) / L) : 1;
    return [p[0] + v[0] / L * k / c, p[1] + v[1] / L * k / c];
  });
}
// Drop points closer than e to the one before
function dedupe(pts, e = 0.005) { return pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > e); }
/* A run of precast kerb along a path, face: the kerb's face on the road side, as a polyline; sb
   the side its back is on (1: to the left of the way the path runs, -1: to its right). On the
   plan it is its face and back as two continuous lines, so a curve stays a curve and no block
   joints tick across it; in 3D and the sections, a solid of that outline. up is its upstand and
   lean how far the face leans back over that height: 0 for an upright one, all of it for the 45
   degree face a vehicle rides over. */
export function kerbRun(g, face, sb, up = KERB_UP, lean = 0) {
  face = dedupe(face);
  if (face.length < 2) return;
  const back = offsetLine(face, sb * KERB), top = lean ? offsetLine(face, sb * lean) : face;
  // Units 0.9 m long, set out by distance round the return, a joint 6 mm wide between two of them,
  // flush with the kerb: a slice of its section
  const d = new Detail(g), mm = 0.0008;
  let next = 0.9;
  for (let i = 1; i < face.length; i++) {
    const a = face[i - 1], b = face[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (; up > 0.02 && next < length; next += 0.9) {
      const at = pts => pts[i - 1].map((x, k) => x + (pts[i][k] - x) * next / length);
      const t = [(b[0] - a[0]) / length * 0.003, (b[1] - a[1]) / length * 0.003], n = [-t[1] / 0.003 * sb * mm, t[0] / 0.003 * sb * mm];
      const cut = (f, q) => [[f[0] - t[0] - n[0], f[1] - t[1] - n[1]], [f[0] + t[0] - n[0], f[1] + t[1] - n[1]], [q[0] + t[0] + n[0], q[1] + t[1] + n[1]], [q[0] - t[0] + n[0], q[1] - t[1] + n[1]]];
      const j = d.slab(cut(at(face), at(back)), 0, up + mm, 'joint');
      if (lean) j.pgt = cut(at(top), at(back));
    }
    next -= length;
  }
  const solid = noPlan(g.slab(face.concat(back.slice().reverse()), -KERB_D, KERB_D + up, 'kerb'));
  if (lean) {     // (a section draws the band; the 3D view the leaning face, from the road's surface up)
    solid.only2d = true;
    d.slab(face.concat(back.slice().reverse()), 0, up, 'kerb').pgt = top.concat(back.slice().reverse());
  }
  for (const pts of [face, back]) { const t = g.tube(pts.map(p => [p[0], p[1], KERB_UP]), 0.01, 'kerb'); t.planOnly = true; t.only2d = true; t.dc = 'kerb'; }
}
/* What a road is built of, m the surface's material, t how thick it is (an asphalt road's with its
   base) and sub the sub-base under it. Asphalt is as it always was: 250 mm of asphalt and base on
   200 mm. A concrete slab is 200 mm on 150 mm (Endeavour Energy SDI 514, table 1), and 250 mm on a
   road 5 m wide or more, which carries a transformer's 20 t axles (TasNetworks): Westergaard's edge
   stress under half such an axle is 2.6 MPa there and 3.7 MPa in 200 mm, against a flexural strength
   of about 4.5 MPa. Unsealed crushed rock is the 300 mm TasNetworks gives as the least, base course
   and sub-base 150 mm each. */
export function pavement(surf, W) {
  if (surf === 'conc') return { m: 'rconc', t: W >= 5 ? 0.25 : 0.2, sub: 0.15, dc: 'conc' };
  if (surf === 'grav') return { m: 'fcr', t: 0.15, sub: 0.15, dc: 'stone' };
  return null;
}
/* The joints of a concrete slab W wide and t thick: n lanes side by side, none over 4.5 m, and
   crosswise ones no further apart than 20 times the thickness (ADB, A Practical Guide to Concrete
   Pavement Technology) or one and a half times a lane, so no panel is long and thin */
export function panels(W, t) {
  const n = Math.max(1, Math.ceil(W / 4.5 - 1e-6));
  return { n, s: Math.min(20 * t, 1.5 * W / n) };
}
// A sealed joint in a slab along a path: a 13 mm groove (SDI 514), a thin line on the plan
export function joint(g, pts) {
  const l = g.tube(pts.map(p => [p[0], p[1], 0.002]), 0.006, 'sym'); l.planOnly = l.only2d = true;
  return band(g, pts, 0.013, 0.0015, 'rubber');
}
// A thin band w wide laid on the road along a path, standing h over it (a painted line, a joint's
// sealant), in 3D only
export function band(g, pts, w, h, m) {
  const a = offsetLine(pts, w / 2), b = offsetLine(pts, -w / 2);
  return only3d(g.slab(a.concat(b.reverse()), h - 0.005, 0.005, m));
}
// The part of a path from a to b metres along it
export function cutLine(pts, a, b) {
  const out = [];
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), at = t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    if (l > 1e-9 && s + l > a && s < b) { if (!out.length) out.push(at(Math.max(0, a - s) / l)); out.push(at(Math.min(l, b - s) / l)); }
    s += l;
  }
  return out;
}
export const lengthOf = pts => pts.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
/* A road's sealed surface of any outline, with its sub-base under it (not on the plan); its area.
   lay (pavement above) is what it is built of, when that is not asphalt: the plan keeps the one
   fill every road has, which is also the outline the trenches are cut to (net.js). */
export function surface(g, pg, base = true, lay = null) {
  pg = dedupe(pg);
  if (pg.length > 2 && Math.hypot(pg[0][0] - pg[pg.length - 1][0], pg[0][1] - pg[pg.length - 1][1]) < 0.005) pg.pop();
  if (pg.length < 3) return 0;
  const top = g.slab(pg, -SURF, SURF, 'asph');
  if (lay) {
    top.planOnly = top.only2d = true;
    const q = noPlan(g.slab(pg, -lay.t, lay.t, lay.m));
    if (lay.dc) q.dc = lay.dc;
  }
  if (base) noPlan(lay ? g.slab(pg, -lay.t - lay.sub, lay.sub, 'base') : g.slab(pg, -SURF - SUBB, SUBB, 'base'));
  let a = 0;
  for (let i = 0; i < pg.length; i++) { const p = pg[i], q = pg[(i + 1) % pg.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}
/* Widening on the inside of a bend for the design vehicle V, l2 its sum l^2 and b its width: its
   outer front wheel kept 0.6 m off the outer kerb, the rest tracking inside it by
   R - sqrt(R^2 - sum l^2), and 0.6 m left to the inside kerb. A bend that turns less than 90
   degrees widens in proportion. low is a 24 m low loader (about 200 t on 20 t axles), 3 m wide
   with sum l^2 about 180 m^2 for the tractor and trailer. rigid is a truck or a mobile crane 2.5 m
   wide on a 7.6 m wheelbase, AASHTO's SU-40: its published turning radii, 47.4 ft on the centre
   line and 36.4 ft inside (TxDOT Roadway Design Manual, 4.3.3), give the same 58 m^2.
   The inside kerb becomes a wider arc tangent to the same two kerb lines, which leaves them further
   from the corner and cuts across it: { r its radius, e the width gained at the middle }. most is
   the largest radius the pieces either side have room for (net.js sets it out). */
export const VEH = { low: { l2: 180, b: 3 }, rigid: { l2: 58, b: 2.5 } };
export function bendWiden(A, W, V = VEH.low, most = Infinity) {
  const phi = Math.abs(A.a1 - A.a0), Rw = A.ro - 0.6;
  const ot = Rw * Rw > V.l2 ? Rw - Math.sqrt(Rw * Rw - V.l2) : Rw;
  const e = Math.min(1.5 * W, Math.max(0, (ot + V.b + 1.2 - W) * Math.min(1, phi / (Math.PI / 2))));
  if (e < 0.2) return null;
  const k = 1 / Math.cos(phi / 2) - 1, r = Math.min(A.ri + e / k, most);   // the middle moves k for every metre of radius
  return r - A.ri < 0.1 ? null : { r, e: (r - A.ri) * k };
}
// A centre line, a drawing convention: on the plan only
export function centreLine(g, pts) { const t = g.tube(pts.map(p => [p[0], p[1], 0.002]), 0.01, 'rdcl'); t.only2d = true; return t; }

// What a piece on its own (no network around it, as the part drawings show it) meets: nothing
export const ALONE = () => { const e = () => ({ kind: 'dead', trim: 0, kt: { 1: 0, '-1': 0 }, st: { 1: 0, '-1': 0 }, ct: 0 }); return { ends: [e(), e()], gaps: [], fil: [], arcs: [], pads: [] }; };
