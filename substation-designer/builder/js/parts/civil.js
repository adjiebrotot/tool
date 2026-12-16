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
   joints tick across it; in 3D and the sections, a solid of that outline. */
export function kerbRun(g, face, sb) {
  face = dedupe(face);
  if (face.length < 2) return;
  const back = offsetLine(face, sb * KERB);
  // Precast block joints spaced by distance around the return, including bends.
  const d = new Detail(g);
  let next = 0.9;
  for (let i = 1; i < face.length; i++) {
    const a = face[i - 1], b = face[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (; next < length; next += 0.9) {
      const at = pts => pts[i - 1].map((x, k) => x + (pts[i][k] - x) * next / length);
      const p = at(face), q = at(back);
      d.tube([[...p, 0.005], [...p, KERB_UP], [...q, KERB_UP], [...q, 0.005]], 0.005, 'rubber');
    }
    next -= length;
  }
  noPlan(g.slab(face.concat(back.slice().reverse()), -KERB_D, KERB_D + KERB_UP, 'kerb'));
  for (const pts of [face, back]) { const t = g.tube(pts.map(p => [p[0], p[1], KERB_UP]), 0.01, 'kerb'); t.planOnly = true; t.only2d = true; t.dc = 'kerb'; }
}
// A road's sealed surface of any outline, with its sub-base under it (not on the plan); its area
export function surface(g, pg, base = true) {
  pg = dedupe(pg);
  if (pg.length > 2 && Math.hypot(pg[0][0] - pg[pg.length - 1][0], pg[0][1] - pg[pg.length - 1][1]) < 0.005) pg.pop();
  if (pg.length < 3) return 0;
  g.slab(pg, -SURF, SURF, 'asph');
  if (base) noPlan(g.slab(pg, -SURF - SUBB, SUBB, 'base'));
  let a = 0;
  for (let i = 0; i < pg.length; i++) { const p = pg[i], q = pg[(i + 1) % pg.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}
/* Widening on the inside of a bend for the design vehicle, a 24 m low loader (about 200 t on
   20 t axles): its outer front wheel kept 0.6 m off the outer kerb, the trailer tracking inside it
   by R - sqrt(R^2 - sum l^2), with sum l^2 about 180 m^2 for the tractor and trailer, 3 m wide and
   0.6 m off the inside kerb. A bend that turns less than 90 degrees widens in proportion. The
   inside kerb becomes a tighter arc tangent to the same kerb lines: { Ci, ri2, e, area }. */
export function bendWiden(A, W) {
  const phi = Math.abs(A.a1 - A.a0), Rw = A.ro - 0.6;
  const ot = Rw * Rw > 180 ? Rw - Math.sqrt(Rw * Rw - 180) : Rw;
  const e = Math.min(1.5 * W, Math.max(0, (ot + 3.6 - W) * Math.min(1, phi / (Math.PI / 2))));
  if (e < 0.2) return null;
  const sa = Math.cos(phi / 2), k = 1 / sa - 1;            // apex widening per metre the inside radius shrinks
  const d = Math.min(Math.max(0, A.ri - 3), k > 1e-6 ? e / k : 0), ri2 = A.ri - d;   // the inside kerb keeps a 3 m radius
  if (d < 0.1) return null;
  const am = (A.a0 + A.a1) / 2, off = d / sa;
  const Ci = [A.cx + Math.cos(am) * off, A.cy + Math.sin(am) * off];
  // Paved area added: the two corner regions' difference, r^2 (tan(phi/2) - phi/2) each
  const corner = r => r * r * (Math.tan(phi / 2) - phi / 2);
  return { Ci, ri2, e: d * k, area: corner(A.ri) - corner(ri2) };
}
// A centre line, a drawing convention: on the plan only
export function centreLine(g, pts) { const t = g.tube(pts.map(p => [p[0], p[1], 0.002]), 0.01, 'rdcl'); t.only2d = true; return t; }

// What a piece on its own (no network around it, as the part drawings show it) meets: nothing
export const ALONE = () => { const e = () => ({ kind: 'dead', trim: 0, kt: { 1: 0, '-1': 0 }, st: { 1: 0, '-1': 0 }, ct: 0 }); return { ends: [e(), e()], gaps: [], fil: [], arcs: [], pads: [] }; };
