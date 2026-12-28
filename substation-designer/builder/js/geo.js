/* A small builder for the primitives every component is drawn from. One list of primitives
   feeds all three views: the plan and the elevation project it (project.js), the 3D view
   meshes it (view3d.js). Coordinates are metres, z up.

   box   { c: centre, s: size [dx, dy, dz], yaw }
   cyl   { p: base centre, a: unit axis, len, r, r2 (top radius) }
   ins   { p, a, len, r (shed radius), rc (core radius), n (sheds) }    an insulator
   ring  { c, R, r }                                                    a horizontal torus
   sph   { c, r }
   lat   { p, q, w, w2, h, h2, br, pan, hz }                            a lattice member (see latMembers);
                                                                        leg, bl, e, open give its steel (latFit); a
                                                                        plain number for leg or bar is the width of
                                                                        its corner angles or bracing, and trim cuts the
                                                                        bracing off inside them (view3d.js)
   tube  { pts, r, bar }                                                a conductor or a pipe; with bar, a flat
                                                                        bar 2r high whose outer face (the right
                                                                        of the way it runs) stands r out from the
                                                                        path and which is bar deep (3D only)
   slab  { pg: [[x, y], ...], z0, h }                                   a flat slab of any outline
                                                                        (a road surface), z0 its underside;
                                                                        dig marks an opening to cut in the
                                                                        3D view's ground, drawn nowhere;
                                                                        pgt the outline of its top in 3D,
                                                                        point for point, where a face leans
   rev   { p, a, prof: [[z, r], ...] }                                  a turned or cast shape: the profile
                                                                        swept round the axis a from p. 3D only
   rotor { c, a, r, rh, n, w, ph }                                      a fan's hub and blades (r the tip, rh
                                                                        the hub, n blades, w deep along the axis
                                                                        a, which points at the side the air comes
                                                                        from). 3D only: the view turns it
   ext   { p, a, u, len, pg: [[x, y], ...], holes, s2 }                  a section of any outline drawn out
                                                                        along a from p: a rolled steel
                                                                        section, a terminal pad, a contact
                                                                        finger, a gusset. The outline's x runs
                                                                        along u, its y along a x u; s2 [kx, ky]
                                                                        scales it at the far end (a tapered
                                                                        arm); flat keeps the edges of a many
                                                                        sided pole. 3D only (parts/shapes.js has
                                                                        the outlines and the steel tables)
   bolts { pts, a, r }                                                  bolt heads (hexagon on a washer), all
                                                                        facing a, r half a head's width. 3D only
                                                                        (plain: true, the hexagon alone)
   A ring is level unless it carries an axis a (a fan's guard, a pipe's flange: 3D only then), and
   may carry sg, its segments [round the wire, round the ring].
   A box can carry bores ([local y, local z, radius] along local x).
   A cylinder may have a bore (inside radius) or a hex head. An insulator may carry sh: 'slim'
   for the thin drooping sheds of a bushing, and tp [foot, top], how much wider than r and rc it
   is at either end, or [foot, top, middle] for a barrel. A bore and a hex head are
   mesh details. The drawings still use the external envelope.
   A tube of a stranded conductor carries st [strands round it, their lay in metres] and is drawn at
   its own size with them on it; trim [start, end] says how many metres of it are inside its end
   fittings (3D only: the drawings run it to the terminal). fine true or false, on a 3D only
   primitive, says whether it is drawn near the eye alone, whatever its size.
   Every primitive carries m (material) and, once placed, o (the owner's id) and L (layer). */

export class Geo {
  constructor() { this.p = []; }
  add(o) { this.p.push(o); return o; }
  box(cx, cy, z0, dx, dy, dz, m, yaw = 0) { return this.add({ k: 'box', c: [cx, cy, z0 + dz / 2], s: [dx, dy, dz], yaw, m }); }
  cyl(x, y, z0, r, h, m, r2) { return this.add({ k: 'cyl', p: [x, y, z0], a: [0, 0, 1], len: h, r, r2: r2 == null ? r : r2, m }); }
  cylAx(p, q, r, m, r2) {
    const d = sub(q, p), L = len(d);
    if (L < 1e-6) return null;
    return this.add({ k: 'cyl', p: p.slice(), a: d.map(v => v / L), len: L, r, r2: r2 == null ? r : r2, m });
  }
  ins(x, y, z0, h, r, rc, m = 'porc') { return this.add({ k: 'ins', p: [x, y, z0], a: [0, 0, 1], len: h, r, rc, n: sheds(h), m }); }
  insAx(p, q, r, rc, m = 'porc') {
    const d = sub(q, p), L = len(d);
    if (L < 1e-6) return null;
    return this.add({ k: 'ins', p: p.slice(), a: d.map(v => v / L), len: L, r, rc, n: sheds(L), m });
  }
  ring(x, y, z, R, r, m = 'alu') { return this.add({ k: 'ring', c: [x, y, z], R, r, m }); }
  // A ring about any axis (a unit vector), for what stands on edge
  ringAx(c, a, R, r, m = 'alu', sg) { return this.add(Object.assign({ k: 'ring', c: c.slice(), a: a.slice(), R, r, m, only3d: true }, sg ? { sg } : {})); }
  rev(p, a, prof, m, sg) { return this.add(Object.assign({ k: 'rev', p: p.slice(), a: a.slice(), prof, m, only3d: true }, sg ? { sg } : {})); }
  rotor(c, a, o, m = 'fan') { return this.add(Object.assign({ k: 'rotor', c: c.slice(), a: a.slice(), m, only3d: true }, o)); }
  // o: { u, holes, s2, m, ... }; u is squared up to the axis, so a rough direction will do
  ext(p, a, len, pg, m, o = {}) {
    if (!(len > 1e-6)) return null;
    const { u, ...more } = o, ax = norm(a), g = u || (Math.abs(ax[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]), k = dot(g, ax);
    return this.add(Object.assign({ k: 'ext', p: p.slice(), a: ax, u: norm(g.map((v, i) => v - ax[i] * k)), len, pg, m, only3d: true }, more));
  }
  bolts(pts, a, r = 0.014, m = 'galv') { return pts.length ? this.add({ k: 'bolts', pts: pts.map(v => v.slice()), a: norm(a), r, m, only3d: true }) : null; }
  sph(x, y, z, r, m) { return this.add({ k: 'sph', c: [x, y, z], r, m }); }
  /* A lattice member from p to q: four angle chords with bracing between them. w is the width
     across one pair of faces at p, h across the other (default w); w2 and h2 the same at q, for
     a member that tapers (default: no taper). br is the bracing pattern on every face: 'z' a
     single warren of alternate diagonals (the default), 'n' single diagonals with horizontals,
     'x' cross bracing, 'k' K bracing (diagonals meeting at the middle of each horizontal). pan
     is the panel length (default: about the local width, so diagonals run near 45 degrees); hz
     adds horizontals at every panel point. o may also carry yaw, which turns a vertical member.
     A tower's body names its own panels instead: at, the panel points in metres from p; brs, a
     pattern for each panel, with 'v' for K bracing the other way up (from the middle of the
     horizontal below out to the chords); hz a list of the panel points that have a horizontal
     besides those the K bracing needs; open 1 for none at p (nothing joins a tower's feet), 2 for
     none at q. 3D only: red, for each K panel the lengths its redundants divide the chord into;
     dia, the panel points with plan bracing; leg and bar, the sizes of the angles. plumb keeps the
     ends of a member that is not level upright, as a crossarm's root lies against the tower. */
  lat(p, q, w, m = 'steel', o) { return this.add(Object.assign({ k: 'lat', p: p.slice(), q: q.slice(), w, m }, o || {})); }
  tube(pts, r, m = 'cond') { return this.add({ k: 'tube', pts: pts.map(v => v.slice()), r, m }); }
  slab(pg, z0, h, m) { return this.add({ k: 'slab', pg: pg.map(v => [v[0], v[1]]), z0, h, m }); }
}

export function sheds(h, pitch = 110) {
  return Math.max(3, Math.min(120, Math.round((h - 2 * collar(h)) * 1000 / pitch)));
}
const collar = L => Math.min(0.06, L * 0.06);

// [axial distance, radius] in metres. A rounded lip, sloping upper face
// and recessed underside drain water away from the core. Glass discs are uniform.
export function insProfile(L, r, rc, n, material, shape) {
  if (shape && (shape.sh || shape.tp)) return bushingProfile(L, r, rc, n, material, shape);
  const f = collar(L), end = Math.min(r, rc * 1.22), pitch = (L - 2 * f) / n;
  const points = [[0, end], [f, end], [f, rc]];
  for (let i = 0; i < n; i++) {
    const z = f + pitch * (i + 0.5);
    const R = material === 'glass' || i % 2 === 0 ? r : rc + (r - rc) * 0.72;
    const t = Math.min(pitch * 0.42, material === 'poly' ? 0.021 : 0.042);
    points.push([z - t, rc], [z - t * 0.35, R], [z, R], [z + t, rc]);
  }
  points.push([L - f, rc], [L - f, end], [L, end]);
  return points;
}
// How much wider than its r and rc an insulator is a part u of the way along (tp, below)
export const widthAt = (tp, u) => (tp ? tp[0] + (tp[1] - tp[0]) * u + (tp.length > 2 ? (tp[2] - (tp[0] + tp[1]) / 2) * 4 * u * (1 - u) : 0) : 1);
/* The housing of a bushing or an instrument transformer, seen close: thin sheds that droop, one
   long then one short, each with a rounded drip edge and a nearly flat underside, so the core
   shows between them (IEC 60815 profiles: about 20 mm at the root, 6 to 8 mm at the edge). tp
   widens the foot and narrows the top, the way a tall hollow porcelain is turned. */
function bushingProfile(L, r, rc, n, material, { tp }) {
  const f = collar(L), pitch = (L - 2 * f) / n, poly = material === 'poly';
  const k = z => widthAt(tp, z / L);
  const points = [[0, Math.min(r, rc * 1.22) * k(0)], [f, Math.min(r, rc * 1.22) * k(f)], [f, rc * k(f)]];
  for (let i = 0; i < n; i++) {
    const z = f + pitch * (i + (poly ? 0.3 : 0.34)), c = rc * k(z);
    const R = c + (r - rc) * (i % 2 === 0 ? 1 : poly ? 0.62 : 0.7);
    const root = Math.min(pitch * (poly ? 0.3 : 0.46), poly ? 0.014 : 0.03), droop = Math.min(pitch * 0.16, (R - c) * 0.2), lip = root * 0.3;
    points.push([z, c], [z - droop, R - lip * 0.2], [z - droop + lip, R], [z + root, c]);
  }
  const end = Math.min(r, rc * 1.22) * k(L);
  points.push([L - f, rc * k(L - f)], [L - f, end], [L, end]);
  return points;
}
/* A string of cap and pin discs (glass, or porcelain marked disc; IEC 60305 U70BL to U160BL: 254 to 280 mm across, 146 mm apart), 3D
   only: each shell a dome that falls from its cap to a rounded rim, hollow under it with two ribs.
   A string that hangs opens downwards; one that lies along a span opens to its live end. */
export function discProfile(q) {
  const { len: Ls, r, rc, n } = q, f = collar(Ls), pitch = (Ls - 2 * f) / n, down = q.a[2] > 0.3 ? -1 : 1, prof = [[0, rc]], shell = [];
  // One shell about its middle, from the cap side to the pin side
  const d = Math.min(pitch * 0.42, 0.055);
  shell.push([-d * 0.75, rc], [-d * 0.2, rc + (r - rc) * 0.74], [d * 0.3, r], [d * 0.46, r * 0.95], [d * 0.05, r * 0.8], [d * 0.58, r * 0.62], [d * 0.2, rc]);
  for (let i = 0; i < n; i++) { const z = f + pitch * (i + 0.5), s = shell.map(([u, v]) => [z + u * down, v]); prof.push(...(down > 0 ? s : s.reverse())); }
  prof.push([Ls, rc]);
  return prof;
}
/* A profile with its corners rounded, as castings and pressed covers are: points [z, r] or
   [z, r, f], f the radius the corner there is rounded to. */
export function rounded(prof, n = 4) {
  const out = [];
  prof.forEach((q, i) => {
    const a = prof[i - 1], b = prof[i + 1], f = q[2] || 0;
    if (!f || !a || !b) { out.push([q[0], q[1]]); return; }
    const la = Math.hypot(a[0] - q[0], a[1] - q[1]), lb = Math.hypot(b[0] - q[0], b[1] - q[1]);
    const ua = [(a[0] - q[0]) / la, (a[1] - q[1]) / la], ub = [(b[0] - q[0]) / lb, (b[1] - q[1]) / lb];
    const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2;
    if (half > 1.55 || half < 0.02) { out.push([q[0], q[1]]); return; }
    // How far back along each side the arc starts: no further than the sides allow
    const t = Math.min(f / Math.tan(half), la * (a[2] ? 0.49 : 0.98), lb * (b[2] ? 0.49 : 0.98)), r = t * Math.tan(half);
    const m = [ua[0] + ub[0], ua[1] + ub[1]], lm = Math.hypot(...m), k = r / Math.sin(half) / lm, c = [q[0] + m[0] * k, q[1] + m[1] * k];
    const t0 = Math.atan2(q[1] + ua[1] * t - c[1], q[0] + ua[0] * t - c[0]);
    let dt = Math.atan2(q[1] + ub[1] * t - c[1], q[0] + ub[0] * t - c[0]) - t0;
    if (dt > Math.PI) dt -= 2 * Math.PI; else if (dt < -Math.PI) dt += 2 * Math.PI;
    for (let j = 0; j <= n; j++) out.push([c[0] + r * Math.cos(t0 + dt * j / n), Math.max(0, c[1] + r * Math.sin(t0 + dt * j / n))]);
  });
  return out;
}
export function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
export function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
export function len(d) { return Math.hypot(d[0], d[1], d[2]); }
export function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
export function norm(a) { const L = len(a) || 1; return a.map(x => x / L); }
export function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// Shed and core radii a station post insulator of height h (m) has, roughly.
export function insR(h) { return { r: 0.095 + 0.028 * h, rc: 0.045 + 0.013 * h }; }

/* A flexible span from p to q that sags by ratio x its horizontal length: points on a parabola.
   Short or steep connections come back straight. */
export function span(p, q, ratio = 0.03, n = 10) {
  const dh = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (dh < 4 || ratio <= 0) return [p, q];
  const sag = dh * ratio, out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, pt = lerp(p, q, t);
    pt[2] -= 4 * sag * t * (1 - t);
    out.push(pt);
  }
  return out;
}

/* A conductor strained between two tension strings. a and b are the strings' pins on the steel, e and
   f the places in plan of the clamps at their live ends. The strings hang on the conductor's own
   curve: a string carries its weight and half the span's, so it can lie no flatter than the
   conductor leaves its clamp. The span's lowest point is where clamps at the heights given and a sag
   of ratio x the span between them put it. Returns the clamps (e, f) and the conductor (pts). */
export function strained(a, e, f, b, ratio, n = 12) {
  const run = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]), h = run(e, f), L = run(a, e) + h + run(f, b), t0 = run(a, e) / L, t1 = 1 - run(f, b) / L;
  const D = Math.max(0.8 * ratio * h, (a[2] + b[2] - e[2] - f[2]) / 2 + ratio * h), z = t => a[2] + (b[2] - a[2]) * t - 4 * D * t * (1 - t);
  const pts = Array.from({ length: n + 1 }, (_, i) => { const p = lerp(e, f, i / n); p[2] = z(t0 + (t1 - t0) * i / n); return p; });
  return { e: pts[0].slice(), f: pts[n].slice(), pts };
}

/* A short lead from b, the top of a bushing, down to a: stiff enough at the lug to leave level, clear of
   the bushing's corona ring, before it falls to a from above. Where b is not well above a it is null. */
export function arch(a, b, n = 14) {
  const h = [a[0] - b[0], a[1] - b[1]], L = Math.hypot(...h), D = b[2] - a[2];
  if (D < 0.35 * L || L < 0.3) return null;
  const P = [b, [b[0] + h[0] * 0.6, b[1] + h[1] * 0.6, b[2] + 0.06 * L], [a[0] - h[0] * 0.05, a[1] - h[1] * 0.05, a[2] + 0.55 * D], a];
  return Array.from({ length: n + 1 }, (_, i) => { const t = 1 - i / n, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1, 2].map(j => P.reduce((s, p, q) => s + p[j] * w[q], 0)); });
}

/* A slack conductor under its own weight, leg by leg along a route of points. A flexible
   connection is cut a little longer than the straight line between its clamps (slack, as a
   fraction of that length) and hangs in a true catenary of that length, so an inclined or
   steep jumper or downlead bows under its chord as it does in the yard, not only a level one.
   The deepest it may hang off its chord is dmax. No point comes below zMin (the least height of
   live parts) unless an end already sits there: the slack is then let out less. A leg that is
   all but vertical (a dropper) stays straight. */
export function catenary(p, q, s, n = 12) {
  const h = Math.hypot(q[0] - p[0], q[1] - p[1]), v = q[2] - p[2], L = Math.hypot(h, v);
  if (h < 0.3 || L < 1 || s <= 0) return null;
  const S = L * (1 + s), T = Math.sqrt(S * S - v * v), r = T / h;
  // sinh(u)/u = r, for u = h / 2a
  let lo = 1e-6, hi = 1;
  while (Math.sinh(hi) / hi < r && hi < 60) hi *= 2;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (Math.sinh(m) / m < r) lo = m; else hi = m; }
  const u = (lo + hi) / 2, a = h / (2 * u), x1 = h / 2 - a * Math.atanh(v / S);
  const z0 = a * Math.cosh(x1 / a), out = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n, x = h * t, pt = lerp(p, q, t);
    pt[2] = p[2] + a * Math.cosh((x - x1) / a) - z0;
    out.push(pt);
  }
  return out;
}
/* A short stiff bend from p, leaving along tp, to q, arriving along tq (unit vectors): a cubic
   Hermite curve, for where a conductor leaves a clamp's pad and turns into the way it hangs. */
export function bend(p, tp, q, tq, n = 8) {
  const m = len(sub(q, p)), out = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n, t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
    out.push([0, 1, 2].map(i => h00 * p[i] + h10 * m * tp[i] + h01 * q[i] + h11 * m * tq[i]));
  }
  return out;
}
/* A downlead off a line's dead end on a gantry, as it hangs in the yard, in the frame of the bay
   (x along it, z up): the jumper leaves the clamp's pad at b heading back to the gantry, turns
   down over a short stiff bend and hangs from there to the terminal E as a catenary. As on a
   utility's line bay elevation (NGED 145 kV standard GCS0019-2), it is a slack drop: steep, all
   but plumb where the terminal is close under the clamp, easing onto the terminal at about ten
   degrees so it puts no pull on its pad, and never hanging below it (nor under zMin unless the
   terminal is). Where that is not enough to pass under the girder (gx its centre along the bay,
   face its half width, zBot its underside) need m clear of the steel, it is cut slacker still.
   Returns the bend (b to q, where it joins the hanging part along tq) and the hanging part (q to
   E), or null where E is not out in the bay below the clamp. */
// The way in plan from P to Q, both off a pole at the origin, that keeps R clear of the pole: the straight
// lines that touch that circle and the arc between them. Null where the straight line is clear already,
// (or one end stands at the pole). An end nearer than R brings the circle in to it. Gives the point a
// share u along it, or the y level with x
export function roundPole(P, Q, clear) {
  const v = [Q[0] - P[0], Q[1] - P[1]], L = Math.hypot(...v), p = Math.hypot(P[0], P[1]), q = Math.hypot(Q[0], Q[1]), R = Math.min(clear, p, q);
  const t = Math.max(0, Math.min(1, -(P[0] * v[0] + P[1] * v[1]) / (L * L || 1)));
  if (L < 1e-6 || R < 0.5 * clear || Math.hypot(P[0] + v[0] * t, P[1] + v[1] * t) >= R - 1e-6) return null;
  const x = v[1] * P[0] - v[0] * P[1], s = Math.abs(x) > 1e-6 ? Math.sign(x) : P[0] > Q[0] ? 1 : -1, reach = d => Math.acos(Math.min(1, R / d));
  const a = Math.atan2(P[1], P[0]) + s * reach(p);
  let w = s * (Math.atan2(Q[1], Q[0]) - s * reach(q) - a);
  w = ((w % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  if (w > Math.PI) w = 0;
  const pts = [[P[0], P[1]]], n = Math.max(2, Math.ceil(w / 0.15));
  for (let i = 0; i <= n; i++) pts.push([R * Math.cos(a + s * w * i / n), R * Math.sin(a + s * w * i / n)]);
  pts.push([Q[0], Q[1]]);
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const mix = (i, f) => [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
  return {
    along: u => { const d = u * at[at.length - 1]; let i = 0; while (i < pts.length - 2 && at[i + 1] < d) i++; return mix(i, at[i + 1] > at[i] ? (d - at[i]) / (at[i + 1] - at[i]) : 0); },
    level: x => { for (let i = 0; i < pts.length - 1; i++) { const l = pts[i][0], h = pts[i + 1][0]; if ((x - l) * (x - h) <= 0 && Math.abs(h - l) > 1e-9) return mix(i, (x - l) / (h - l))[1]; } return null; },
  };
}
export function downleadPath(b, E, o) {
  const { gx, gy = 0, face, zBot, need, zMin = -Infinity, Um } = o;
  const into = Math.sign(gx - b[0]) || 1;
  if ((E[0] - b[0]) * into < 0.5 || E[2] > b[2] - 0.3) return null;
  const room = p => Math.hypot(Math.max(0, Math.abs(p[0] - gx) - face), Math.max(0, zBot - p[2]));
  const pad = [into * 0.985, 0, -0.17];
  // The pad and the conductor's own stiffness carry it about half a metre out of the clamp (a
  // little more on the heavier conductors) before it hangs free
  const Lp = Math.max(0.2, Math.min(0.3 * (Math.abs(b[0] - gx) - face), 0.35 + 0.001 * Um));
  const b1 = b.map((v, i) => v + pad[i] * Lp);
  const floor = Math.min(E[2], Math.max(zMin, E[2] - 0.05));
  // (round a gantry's one column, which stands on this phase's line)
  const past = o.round ? roundPole([b[0] - gx, b[1] - gy], [E[0] - gx, E[1] - gy], o.round) : null;
  const aside = L => {
    if (!past) return L;
    const to = p => { const y = past.level(p[0] - gx); return y == null ? p : [p[0], y + gy, p[2]]; };
    const bd = L.bend.map(to), hangs = L.hang.map(to);
    return { ...L, bend: bd, hang: hangs, q: hangs[0], tq: norm(sub(hangs[1], bd[bd.length - 2])) };
  };
  let last = null;
  for (let s = 0.01; s <= 0.4 + 1e-9; s *= 1.12) {
    const cat = catenary(b1, E, s, 48);
    if (!cat) break;
    const low = Math.min(...cat.map(p => p[2]));
    if (low < floor - 1e-6) break;
    // The bend joins the hanging conductor a little way along it, matching its slope there
    let run = 0, i = 1;
    for (; i < cat.length - 2; i++) { run += len(sub(cat[i], cat[i - 1])); if (run >= 0.5 * Lp) break; }
    const q = cat[i], tq = norm(sub(cat[i + 1], cat[i - 1]));
    const bd = bend(b, pad, q, tq, 10), hangs = cat.slice(i);
    const clear = Math.min(...bd.concat(hangs).map(room));
    const p = hangs[hangs.length - 2], arrive = Math.atan2(p[2] - E[2], Math.hypot(E[0] - p[0], E[1] - p[1])) * 180 / Math.PI;
    last = { bend: bd, hang: hangs, q, tq, pad, clear, arrive };
    if (clear >= need - 1e-6 && arrive <= 10) return aside(last);
  }
  return last && aside(last);
}
export function hang(pts, o = {}) {
  const s0 = o.slack == null ? 0.015 : o.slack, dmax = o.dmax == null ? 0.9 : o.dmax;
  const zMin = o.zMin == null ? -Infinity : o.zMin, n0 = o.n || 8;
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1], h = Math.hypot(q[0] - p[0], q[1] - p[1]), L = Math.hypot(h, q[2] - p[2]);
    const n = Math.max(n0, Math.min(24, Math.round(L / 0.4)));
    // o.floor: a height it keeps above (the earthed base of the equipment it lands on, plus N),
    // as far as its ends allow
    const floor = Math.max(Math.min(zMin, p[2], q[2]), o.floor == null ? -Infinity : Math.min(o.floor, p[2], q[2]));
    // How deep a shape hangs off its chord (square to it), and its lowest point
    const fit = s => {
      const c = catenary(p, q, s, n);
      if (!c) return null;
      let dev = 0, low = Infinity;
      for (let j = 0; j <= n; j++) { const t = j / n; dev = Math.max(dev, (p[2] + (q[2] - p[2]) * t - c[j][2]) * h / L); low = Math.min(low, c[j][2]); }
      return { c, ok: dev <= dmax + 1e-9 && low >= floor - 1e-9 };
    };
    let f = fit(s0);
    if (f && !f.ok) {
      let a = 0, b = s0, best = null;
      for (let k = 0; k < 30; k++) { const m = (a + b) / 2, g = fit(m); if (g && g.ok) { a = m; best = g; } else b = m; }
      f = best;
    }
    if (!f) { out.push(q); continue; }
    out.push(...f.c.slice(1));
  }
  return out;
}

/* Place: apply a frame (origin o, yaw in radians, optional mirror of local y) to a primitive
   list, giving a new list. Every primitive is copied; the source is left alone. */
export function place(prims, o, yaw, owner, layer) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = v => [o[0] + v[0] * c - v[1] * s, o[1] + v[0] * s + v[1] * c, o[2] + v[2]];
  const A = v => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
  const out = [];
  for (const q of prims) {
    const n = Object.assign({}, q);
    if (q.mv) n.mv = mapMv(q.mv, P, A);
    if (q.c) n.c = P(q.c);
    if (q.p && q.k !== 'lat') n.p = P(q.p);
    if (q.a) n.a = A(q.a);
    if (q.k === 'box') n.yaw = (q.yaw || 0) + yaw;
    if (q.k === 'lat') { n.p = P(q.p); n.q = P(q.q); n.yaw = (q.yaw || 0) + yaw; }
    if (q.u) n.u = A(q.u);
    if (q.pts) n.pts = q.pts.map(P);
    if (q.k === 'slab') { n.pg = q.pg.map(v => P([v[0], v[1], 0]).slice(0, 2)); if (q.pgt) n.pgt = q.pgt.map(v => P([v[0], v[1], 0]).slice(0, 2)); n.z0 = q.z0 + o[2]; }
    if (owner != null && n.o == null) n.o = owner;
    if (layer != null && n.L == null) n.L = layer;
    out.push(n);
  }
  return out;
}

export function xf(o, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return v => [o[0] + v[0] * c - v[1] * s, o[1] + v[0] * s + v[1] * c, o[2] + (v[2] || 0)];
}

/* The members of a lattice primitive in 3D, for the drawings and the 3D view alike:
   { chords: [[a, b] x4], faces: [{ n (outward normal), br: [[a, b]...] bracing and horizontals }],
     ends: [corners at p, corners at q], taper: bool, u (unit axis), L, ks (panel points),
     sec: [[a, b, n]...] redundants and plan bracing, which the drawings leave out }.
   The faces are numbered so that opposite faces carry the same pattern, so a face seen square
   on hides the one behind it in a drawing, as a draughtsman draws a tower face. */
export function latMembers(q) {
  const p = q.p, d = [q.q[0] - p[0], q.q[1] - p[1], q.q[2] - p[2]], L = Math.hypot(d[0], d[1], d[2]);
  if (L < 0.05) return null;
  const u = d.map(x => x / L);
  let v;
  if (Math.abs(u[2]) > 0.95) v = [Math.cos(q.yaw || 0), Math.sin(q.yaw || 0), 0];
  else { v = [-u[1], u[0], 0]; const n = Math.hypot(v[0], v[1]); v = v.map(x => x / n); }
  const w = q.plumb ? [0, 0, 1] : [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const w0 = q.w, w1 = q.w2 == null ? q.w : q.w2, h0 = q.h == null ? q.w : q.h;
  const h1 = q.h2 == null ? h0 * (w0 > 0 ? w1 / w0 : 1) : q.h2;
  const A = k => (w0 + (w1 - w0) * k / L) / 2, B = k => (h0 + (h1 - h0) * k / L) / 2;
  const C = (s, t, k) => { const a = A(k) * s, b = B(k) * t; return [p[0] + u[0] * k + v[0] * a + w[0] * b, p[1] + u[1] * k + v[1] * a + w[1] * b, p[2] + u[2] * k + v[2] * a + w[2] * b]; };
  const br = q.br || 'z';
  // Panel points: about one local width apart (cross bracing a little longer), so a tapered
  // member's panels shorten towards its narrow end
  const f = br === 'x' ? 1.25 : 1;
  const c0 = Math.max(0.3, Math.max(w0, h0) * f), c1 = Math.max(0.3, Math.max(w1, h1) * f);
  const ks = [0];
  if (q.at) ks.push(...q.at.slice(1));
  else if (q.pan > 0 || Math.abs(c1 - c0) < 1e-3) {
    const n = Math.max(1, Math.round(L / (q.pan > 0 ? q.pan : c0)));
    for (let i = 1; i <= n; i++) ks.push(L * i / n);
  } else {
    const n = Math.max(1, Math.round(L * Math.log(c1 / c0) / (c1 - c0)));
    for (let i = 1; i <= n; i++) ks.push(L * (c0 * Math.pow(c1 / c0, i / n) - c0) / (c1 - c0));
  }
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const chords = cs.map(([s, t]) => [C(s, t, 0), C(s, t, L)]);
  // Faces: t fixed (normal -w, +w) and s fixed (normal -v, +v), each running from -1 to +1
  const pat = i => (q.brs ? q.brs[i] : br), level = i => (q.brs ? pat(i - 1) === 'k' || pat(i) === 'v' || (Array.isArray(q.hz) && q.hz.includes(i)) : q.hz || br === 'k' || br === 'n');
  const mid = (a, b, t = 0.5) => a.map((x, i) => x + (b[i] - x) * t), sec = [];   // sec: the light members, [from, to, face normal]
  const faces = [[0, -1, w, -1], [1, 1, v, 1], [0, 1, w, 1], [1, -1, v, -1]].map(([sFixed, val, nv, sg]) => {
    const P = (x, k) => sFixed ? C(val, x, k) : C(x, val, k);
    const segs = [];
    for (let i = 0; i < ks.length - 1; i++) {
      const k0 = ks[i], k1 = ks[i + 1], br = pat(i), [e0, e1] = [P(-1, k0), P(1, k0)], wd = Math.hypot(e1[0] - e0[0], e1[1] - e0[1], e1[2] - e0[2]);
      // (the narrow side of an oblong body: a K there would stand too steep, so crosses one over another)
      const nx = q.brs && br !== 'x' && k1 - k0 > 1.8 * wd ? Math.round((k1 - k0) / (1.1 * wd)) : 0;
      for (let j = 0; j < nx; j++) { const a = k0 + (k1 - k0) * j / nx, b = k0 + (k1 - k0) * (j + 1) / nx; segs.push([P(-1, a), P(1, b)], [P(1, a), P(-1, b)]); }
      if (nx) { /* braced already */ }
      else if (br === 'x') { segs.push([P(-1, k0), P(1, k1)], [P(1, k0), P(-1, k1)]); }
      else if (br === 'k') { const a = P(-1, k1), b = P(1, k1), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; segs.push([P(-1, k0), m], [P(1, k0), m]); }
      else if (br === 'v') { const m = mid(P(-1, k0), P(1, k0)); segs.push([m, P(-1, k1)], [m, P(1, k1)]); }
      else if (br === 'n') segs.push([P(-1, k0), P(1, k1)]);
      else segs.push(i % 2 ? [P(1, k0), P(-1, k1)] : [P(-1, k0), P(1, k1)]);
      if (i > 0 && level(i)) segs.push([P(-1, k0), P(1, k0)]);
      // Redundants: from the chord to the diagonal beside it and back, up from where the two meet
      const n = !nx && q.red && (br === 'k' || br === 'v') ? q.red[i] : 0, [a, b] = br === 'v' ? [k1, k0] : [k0, k1];
      for (const s of n > 1 ? [-1, 1] : []) for (let j = 1; j < n; j++) {
        const o = P(s, a), c = P(s, b), m = mid(P(-1, b), P(1, b)), e = mid(o, m, j / n);
        sec.push([mid(o, c, j / n), e, nv.map(x => x * sg)], [e, mid(o, c, (j + 1) / n), nv.map(x => x * sg)]);
      }
    }
    if (!(q.open & 1)) segs.push([P(-1, 0), P(1, 0)]);
    if (!(q.open & 2)) segs.push([P(-1, L), P(1, L)]);
    return { n: nv.map(x => x * sg), br: segs };
  });
  // Plan bracing: a diamond between the middles of the horizontals
  for (const i of q.dia || []) { const c = cs.map(([s, t]) => C(s, t, ks[i])), m = c.map((v, j) => mid(v, c[(j + 1) % 4])); m.forEach((v, j) => sec.push([v, m[(j + 1) % 4], u.map(x => -x)])); }
  const ends = [0, L].map(k => cs.map(([s, t]) => C(s, t, k)));
  return { chords, faces, ends, taper: Math.abs(w1 - w0) > 0.01 || Math.abs(h1 - h0) > 0.01, u, L, ks, sec };
}

/* ---- A switch's moving parts --------------------------------------------------------------
   A prim that moves when its switch operates carries mv: how it goes from the closed pose
   (f = 0) to the open one (f = 1), and at, the pose it was built in. Either a turn about the
   axis a through p by ang radians (a blade on its column or hinge), a chain of such turns
   (seq, below), or a pantograph joint translating along the horizontal and vertical axes of
   the linkage. movePrim(q, mv, from, to) gives the prim moved from pose from to pose to; the
   3D view eases between them to animate the switch, and the parts build their open pose from
   the closed one with it.

   seq is a linkage: steps, outermost first, each a turn { p, a, ang } (or a shift { d }) that
   runs over its own part of the stroke, t0 to t1 (default 0 to 1). A part on a link carries
   the turns of every joint between it and the ground, so a pantograph's upper arm turns about
   its knee while the knee turns about the base, and a contact jaw can open before the arms
   move. Every point is given in the closed pose. */
const stepAt = (st, f) => {
  const t0 = st.t0 || 0, t1 = st.t1 == null ? 1 : st.t1;
  return Math.min(1, Math.max(0, (f - t0) / (t1 - t0)));
};
function turn(p, a, th) {
  const k = norm(a), co = Math.cos(th), si = Math.sin(th);
  return v => { const w = sub(v, p), kv = dot(k, w), kx = cross(k, w); return add(p, [0, 1, 2].map(i => w[i] * co + kx[i] * si + k[i] * kv * (1 - co))); };
}
function seqAt(steps, f, inverse) {
  const fs = steps.map(st => {
    const u = stepAt(st, f) * (inverse ? -1 : 1);
    return st.d ? (v => add(v, st.d.map(x => x * u))) : turn(st.p, st.a, st.ang * u);
  });
  if (inverse) return v => fs.reduce((w, g) => g(w), v);           // undo the outermost first
  return v => fs.reduceRight((w, g) => g(w), v);                     // the innermost joint first
}
// The same motion seen in another frame (a placed part, a shifted bay): P maps points, A directions.
export function mapMv(mv, P, A) {
  const n = Object.assign({}, mv);
  if (mv.p) n.p = P(mv.p);
  if (mv.a) n.a = A(mv.a);
  if (mv.ax) n.ax = mv.ax.map(A);
  if (mv.steps) n.steps = mv.steps.map(st => Object.assign({}, st, st.p ? { p: P(st.p) } : {}, st.a ? { a: A(st.a) } : {}, st.d ? { d: A(st.d) } : {}));
  return n;
}
export function movePrim(q, mv, from, to) {
  const n = Object.assign({}, q);
  if (from === to) return n;
  let F, D;
  if (mv.k === 'seq') {
    const back = seqAt(mv.steps, from, true), fwd = seqAt(mv.steps, to, false);
    F = v => fwd(back(v));
    if (q.k === 'box') for (const st of mv.steps) if (st.a && Math.abs(norm(st.a)[2]) > 0.999)
      n.yaw = (n.yaw || 0) + (stepAt(st, to) - stepAt(st, from)) * st.ang * Math.sign(st.a[2]);
  } else if (mv.k === 'rot') {
    const th = (to - from) * mv.ang, k = norm(mv.a), co = Math.cos(th), si = Math.sin(th);
    D = v => { const kv = dot(k, v), kx = cross(k, v); return [0, 1, 2].map(i => v[i] * co + kx[i] * si + k[i] * kv * (1 - co)); };
    F = v => add(mv.p, D(sub(v, mv.p)));
    // A box turns with a turn about the vertical only (its yaw); a horizontal ring keeps level the same way
    if (q.k === 'box' && Math.abs(k[2]) > 0.999) n.yaw = (q.yaw || 0) + th * Math.sign(k[2]);
  } else if (mv.k === 'lin') {
    F = v => v.map((x, i) => x + mv.a[i] * (to - from));   // (along a straight line: a sliding gate)
  } else if (mv.k === 'scissor') {
    // height is the pin-to-pin height, width the offset of one knee. Each link
    // has length hypot(width, height/2), even between the two end stops.
    const height = f => mv.height + (mv.folded - mv.height) * f;
    const width = f => Math.sqrt(mv.width ** 2 + (mv.height ** 2 - height(f) ** 2) / 4);
    const dz = height(to) - height(from), dx = (width(to) - width(from)) * mv.side;
    const shift = (v, joint) => v.map((x, i) => x + (i === 2 ? dz * joint / 2 : 0)
      + (joint === 1 ? dx * mv.ax[0][i] : 0));
    if (q.k === 'tube') {
      n.pts = q.pts.map(shift); // lower pin, knee, upper pin
      return n;
    }
    F = v => shift(v, mv.joint); // rigid pins and contact head
  } else {
    const ax = mv.ax || [[1, 0, 0], [0, 1, 0], [0, 0, 1]], fac = i => (1 + (mv.s[i] - 1) * to) / (1 + (mv.s[i] - 1) * from);
    F = v => { const d = sub(v, mv.p); let r = mv.p.slice(); for (let i = 0; i < 3; i++) r = add(r, ax[i].map(x => x * dot(d, ax[i]) * fac(i))); return r; };
  }
  // A direction goes as the difference of two points does
  const turned = (v, at) => norm(sub(F(add(at, v)), F(at)));
  if (q.k === 'ext') n.u = turned(q.u, q.p);
  if (q.k === 'bolts') n.a = turned(q.a, q.pts[0]);
  if (q.a && (q.k === 'rev' || q.k === 'ring')) n.a = turned(q.a, q.p || q.c);
  if (q.pts) n.pts = q.pts.map(F);
  if (q.c) n.c = F(q.c);
  if (q.q) n.q = F(q.q);
  if (q.p && q.a && q.len != null) {
    // A cylinder or insulator: move both its ends, so a stretched rod keeps reaching its pivots
    const e = F(add(q.p, q.a.map(x => x * q.len))), p0 = F(q.p), d = sub(e, p0), L = len(d);
    n.p = p0;
    if (L > 1e-9) { n.a = d.map(x => x / L); n.len = L; }
  } else if (q.p) n.p = F(q.p);
  return n;
}

// Round a cable or conduit at its waypoints, keeping both gland positions fixed.
// Limit the take-up on each leg so adjacent bends cannot overlap.
export function roundedRun(points, radius = 0.12) {
  const length = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const pts = points.filter((p, i) => !i || length(p, points[i - 1]) > 1e-6);
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], inset = q => lerp(p, q, Math.min(0.45, radius / length(p, q)));
    const a = inset(pts[i - 1]), b = inset(pts[i + 1]);
    for (let j = 0; j <= 5; j++) {
      const t = j / 5;
      out.push(lerp(lerp(a, p, t), lerp(p, b, t), t));
    }
  }
  out.push(pts.at(-1));
  return out;
}

/* The same member as its steel is cut and bolted, for a lattice that says its sizes: q.leg [w, t]
   the corner angles, q.bl [w, t] the bracing, q.e [e0, e1] how far in from either end the first
   bracing sits (clear of a shoe or a gusset), q.open [true, true] an end with no bars square across
   it (the next length has them). Each brace is one bolt gauge in from the corner's heel
   and set off along it, so neighbours at a node do not foul; single bracing goes inside the corner
   angles, and the second of a crossed pair outside them, back to back at the crossing. Gives
   { chords, faces, br: [{ a, b, v, n }], bolts: [{ a, pts }] }: v along a brace's flat leg, n along
   its free one, bolts by the way they face. */
export function latFit(q) {
  const M = latMembers(q);
  if (!M) return null;
  const [lw, lt] = q.leg, [bw, bt] = q.bl || q.leg, [e0, e1] = q.e || [0, 0], open = q.open || [], X = q.br === 'x', br = [], heads = [];
  const go = (p, d, k) => p.map((x, i) => x + d[i] * k), st = p => dot(sub(p, q.p), M.u);
  for (const F of M.faces) {
    const [lo, hi] = F.br.slice(-2), s = norm(sub(lo[1], lo[0])), up = [0, 1].map(i => norm(sub(hi[i], lo[i])));
    let N = norm(cross(s, up[0]));
    if (dot(N, F.n) < 0) N = N.map(x => -x);
    const pts = [];
    F.br.forEach(([a, b], j) => {
      const ka = st(a), kb = st(b), flat = Math.abs(ka - kb) < 0.02;
      if (flat && (ka < 0.02 && open[0] || ka > M.L - 0.02 && open[1])) return;
      const out = X && !flat && j % 2 === 1;
      // The bolt at one end: in from the heel, and along the corner towards the brace's other end
      const at = (p, k, to) => {
        const i = dot(sub(p, lo[0]), s) > dot(sub(lo[1], lo[0]), s) / 2 ? 1 : 0, foot = k < 0.02, head = k > M.L - 0.02;
        const way = flat ? (foot ? 1 : -1) : Math.sign(to - k), end = foot ? e0 : head ? e1 : 0;
        const off = foot || head ? end + (flat ? bw / 2 + 0.005 : open[foot ? 0 : 1] ? 0.7 * bw : 1.4 * bw + 0.02) : X || flat ? 0 : 0.7 * bw + 0.1 * lw;
        return go(go(p, s, (i ? -1 : 1) * 0.52 * lw), up[i], way * off);
      };
      const pa = at(a, ka, kb), pb = at(b, kb, ka), d = sub(pb, pa), L = len(d);
      if (L < 0.12 || !flat && (kb - ka) * dot(d, M.u) <= 0) return;
      const u = d.map(x => x / L), n = out ? N : N.map(x => -x), v = cross(n, u), ex = Math.min(0.03, 0.3 * lw), z = out ? 0 : lt;
      const o = n.map((x, i) => x * z - v[i] * bw / 2);
      br.push({ a: go(go(pa, u, -ex), o, 1), b: go(go(pb, u, ex), o, 1), v, n });
      for (const [p, w] of [[pa, 1], [pb, -1]]) for (let i = 0; i < (bw >= 0.08 ? 2 : 1); i++) pts.push(go(go(p, u, w * i * 0.05), N, out ? bt : 0));
      if (out) pts.push(go(pa.map((x, i) => (x + pb[i]) / 2), N, bt));
    });
    heads.push({ a: N, pts });
  }
  return { ...M, br, bolts: heads };
}
