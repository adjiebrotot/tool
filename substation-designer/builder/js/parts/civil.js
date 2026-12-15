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

import { Geo, def, r2 } from './common.js';

export const KERB = 0.15;                               // precast kerb width
export const only3d = p => { if (p) p.only3d = true; return p; }, noPlan = p => { if (p) p.noPlan = true; return p; };
export const KERB_UP = 0.15, KERB_D = 0.3;                     // its upstand, and depth below FGL
export const SURF = 0.25, SUBB = 0.2;                          // sealed surface and base; sub-base under it

// A chain of kerb blocks along an arc about (cx, cy), radius rk, angles a0 to a1 (radians)
export function kerbArc(g, cx, cy, rk, a0, a1) {
  const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) * rk / 1.2));
  for (let i = 0; i < n; i++) {
    const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n, tm = (t0 + t1) / 2;
    const ch = 2 * rk * Math.sin(Math.abs(t1 - t0) / 2) + 0.02;
    g.box(cx + rk * Math.cos(tm), cy + rk * Math.sin(tm), -KERB_D, ch, KERB, KERB_D + KERB_UP, 'kerb', tm + Math.PI / 2);
  }
}
// Surface over the ring r0 to r1 about (cx, cy), angles a0 to a1: blocks radial to the arc
export function ringSurface(g, cx, cy, r0, r1, a0, a1, m = 'asph', z0 = -SURF, dz = SURF, np = false) {
  const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) * r1 / 0.8));
  const dl = Math.abs(a1 - a0) / n;
  for (let i = 0; i < n; i++) {
    const tm = a0 + (a1 - a0) * (i + 0.5) / n;
    const ri = r0 * Math.cos(dl / 2), ro = r1 / Math.cos(dl / 2);
    const rc = (ri + ro) / 2, ch = 2 * ro * Math.tan(dl / 2) + 0.02;
    const b = g.box(cx + rc * Math.cos(tm), cy + rc * Math.sin(tm), z0, ro - ri, ch, dz, m, tm);
    if (np) b.noPlan = true;
  }
}
// The surface between a fillet arc (centre c, radius r, a0 to a1) and the corner it rounds:
// blocks standing on the arc's chords, outward from its centre
export function filletSurface(g, cx, cy, r, a0, a1, h = 0.45 * r + 0.3) {
  const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) * r / 0.8)), dl = Math.abs(a1 - a0) / n;
  for (let i = 0; i < n; i++) {
    const tm = a0 + (a1 - a0) * (i + 0.5) / n, rc = r * Math.cos(dl / 2) + h / 2;
    g.box(cx + rc * Math.cos(tm), cy + rc * Math.sin(tm), -SURF, h, 2 * (r + h) * Math.tan(dl / 2) + 0.02, SURF, 'asph', tm);
  }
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
export const ALONE = () => { const e = () => ({ kind: 'dead', trim: 0, kt: { 1: 0, '-1': 0 }, ct: 0 }); return { ends: [e(), e()], gaps: [], fil: [], arcs: [], pads: [] }; };
