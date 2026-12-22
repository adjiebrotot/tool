/* The land and the fence as outlines of any shape. A site is a rectangle W by D (the land) with
   the fence set in from it by site.fence, as it always was, unless it carries its own outline:

     site.land       [[x, y], ...]  the land boundary, in metres, anticlockwise
     site.fenceLine  [[x, y], ...]  the security fence, drawn by hand (else the land set in by fence)
     site.gateEdge   which side of the fence the gate is on, counted from the fence's first corner
                     (on a rectangle the sides run south, east, north, west, as gateSide names them)
     site.geo        { lat, lon, a }: where the plan's origin is on the earth and the angle (degrees,
                     anticlockwise) from east to the plan's x axis, for a plot drawn on the map

   The land's extent starts at 0, 0 (settleLand), so W and D stay the land's width and depth and
   everything that frames the site with them keeps working. Everything here is plain geometry:
   no part of it reads the design beyond the site. */

const r2 = v => Math.round(v * 100) / 100;
const D2R = Math.PI / 180;

export function area(pg) {
  let a = 0;
  for (let i = 0, n = pg.length; i < n; i++) { const p = pg[i], q = pg[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}
export const ccw = pg => (area(pg) < 0 ? pg.slice().reverse() : pg.slice());
export function perimeter(pg) { let L = 0; for (let i = 0; i < pg.length; i++) { const p = pg[i], q = pg[(i + 1) % pg.length]; L += Math.hypot(q[0] - p[0], q[1] - p[1]); } return L; }
export function centroid(pg) {
  const A = area(pg);
  if (Math.abs(A) < 1e-9) return [pg.reduce((s, p) => s + p[0], 0) / pg.length, pg.reduce((s, p) => s + p[1], 0) / pg.length];
  let cx = 0, cy = 0;
  for (let i = 0; i < pg.length; i++) { const p = pg[i], q = pg[(i + 1) % pg.length], c = p[0] * q[1] - q[0] * p[1]; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c; }
  return [cx / (6 * A), cy / (6 * A)];
}
export function bbox(pg) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pg) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return { x0, y0, x1, y1 };
}
export function pip(p, pg) {
  let c = false;
  for (let i = 0, n = pg.length, j = n - 1; i < n; j = i++) {
    const a = pg[i], b = pg[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
// The nearest point of segment a-b to p: its distance, the fraction along, the point
export function segNear(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  const q = [a[0] + dx * t, a[1] + dy * t];
  return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), t, q };
}
// The side of an outline nearest p: its index i, the fraction t along it, the point q and the distance
export function edgeNear(p, pg) {
  let best = null;
  for (let i = 0; i < pg.length; i++) {
    const s = segNear(p, pg[i], pg[(i + 1) % pg.length]);
    if (!best || s.d < best.d) best = Object.assign(s, { i });
  }
  return best;
}
// Distance from p to the outline, plus inside and minus outside
export function sdist(p, pg) { const e = edgeNear(p, pg); return pip(p, pg) ? e.d : -e.d; }

/* The outline moved out by d (in, for d < 0), each side parallel to its own: corners mitred, a
   side too short to survive the move dropped and its neighbours met. src[i] is the side of the
   original that side i of the result came from. */
export function offset(pg, d) {
  pg = ccw(pg);
  let lines = pg.map((p, i) => {
    const q = pg[(i + 1) % pg.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L;
    return { p: [p[0] + uy * d, p[1] - ux * d], u: [ux, uy], src: i };
  }).filter((l, i) => Math.hypot(pg[(i + 1) % pg.length][0] - pg[i][0], pg[(i + 1) % pg.length][1] - pg[i][1]) > 1e-6);
  const meet = (A, B) => {
    const den = A.u[0] * B.u[1] - A.u[1] * B.u[0];
    if (Math.abs(den) < 1e-9) return [(A.p[0] + B.p[0]) / 2, (A.p[1] + B.p[1]) / 2];
    const t = ((B.p[0] - A.p[0]) * B.u[1] - (B.p[1] - A.p[1]) * B.u[0]) / den;
    return [A.p[0] + A.u[0] * t, A.p[1] + A.u[1] * t];
  };
  for (let guard = 0; guard < 400 && lines.length >= 3; guard++) {
    // Two neighbouring sides on one line are one side
    const same = lines.findIndex((l, i) => { const m = lines[(i + 1) % lines.length]; return Math.abs(l.u[0] * m.u[1] - l.u[1] * m.u[0]) < 1e-9 && l.u[0] * m.u[0] + l.u[1] * m.u[1] > 0 && Math.abs((m.p[0] - l.p[0]) * l.u[1] - (m.p[1] - l.p[1]) * l.u[0]) < 1e-6; });
    if (same >= 0 && lines.length > 3) { lines.splice((same + 1) % lines.length, 1); continue; }
    const n = lines.length, v = lines.map((l, i) => meet(lines[(i - 1 + n) % n], l));
    let drop = -1;
    for (let i = 0; i < n; i++) {
      const a = v[i], b = v[(i + 1) % n], u = lines[i].u;
      if ((b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1] < 1e-6) { drop = i; break; }
    }
    if (drop < 0) {
      const out = v.map(p => [p[0], p[1]]);
      if (out.length < 3 || area(out) * Math.sign(area(pg)) <= 0) return { pg: null, src: [] };
      return { pg: out, src: lines.map(l => l.src) };
    }
    lines.splice(drop, 1);
  }
  return { pg: null, src: [] };
}
export const grow = (pg, d) => offset(pg, d).pg;

// Where the segment a-b runs inside the outline: a list of [p, q]
export function clipSeg(a, b, pg) {
  const dx = b[0] - a[0], dy = b[1] - a[1], ts = [0, 1];
  for (let i = 0; i < pg.length; i++) {
    const p = pg[i], q = pg[(i + 1) % pg.length], ex = q[0] - p[0], ey = q[1] - p[1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / den, u = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / den;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
  }
  ts.sort((x, y) => x - y);
  const out = [];
  for (let k = 0; k < ts.length - 1; k++) {
    const t0 = ts[k], t1 = ts[k + 1];
    if (t1 - t0 < 1e-9) continue;
    const m = [a[0] + dx * (t0 + t1) / 2, a[1] + dy * (t0 + t1) / 2];
    if (pip(m, pg)) {
      const s = [a[0] + dx * t0, a[1] + dy * t0], e = [a[0] + dx * t1, a[1] + dy * t1];
      const last = out[out.length - 1];
      if (last && Math.hypot(last[1][0] - s[0], last[1][1] - s[1]) < 1e-6) last[1] = e; else out.push([s, e]);
    }
  }
  return out;
}
// The first side a ray from o along dir meets: its distance t, the side i, the fraction u along it, the point
export function rayHit(o, dir, pg) {
  let best = null;
  for (let i = 0; i < pg.length; i++) {
    const p = pg[i], q = pg[(i + 1) % pg.length], ex = q[0] - p[0], ey = q[1] - p[1];
    const den = dir[0] * ey - dir[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((p[0] - o[0]) * ey - (p[1] - o[1]) * ex) / den, u = ((p[0] - o[0]) * dir[1] - (p[1] - o[1]) * dir[0]) / den;
    if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9 && (!best || t < best.t)) best = { t, i, u: Math.max(0, Math.min(1, u)), p: [o[0] + dir[0] * t, o[1] + dir[1] * t] };
  }
  return best;
}
// Does any side cross another (a figure of eight)?
export function selfCross(pg) {
  const n = pg.length;
  const cross = (a, b, c, d) => {
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b) && o(a, b, c) !== 0 && o(a, b, d) !== 0;
  };
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (cross(pg[i], pg[(i + 1) % n], pg[j], pg[(j + 1) % n])) return true;
  }
  return false;
}
// Corners that turn by less than tol metres off the straight line between their neighbours go
export function simplify(pg, tol = 1) {
  const out = pg.slice();
  for (let changed = true; changed && out.length > 3;) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
      if (segNear(b, a, c).d < tol) { out.splice(i, 1); changed = true; break; }
    }
  }
  return out;
}
/* The directions a yard could be squared to: each long straight side of the outline (after small
   kinks are smoothed out), weighted by the length of outline that runs that way or square to it,
   and the outline's smallest bounding rectangle. Angles in radians, 0 to pi/2. */
export function mainDirs(pg, max = 4) {
  const sp = simplify(ccw(pg), Math.max(1, Math.sqrt(Math.abs(area(pg))) * 0.02)), per = perimeter(sp);
  const norm = a => ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
  const cand = [];
  for (let i = 0; i < sp.length; i++) {
    const p = sp[i], q = sp[(i + 1) % sp.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L > 0.08 * per) cand.push(norm(Math.atan2(q[1] - p[1], q[0] - p[0])));
  }
  // The smallest bounding rectangle's turn
  let best = null;
  for (let i = 0; i < sp.length; i++) {
    const p = sp[i], q = sp[(i + 1) % sp.length], a = Math.atan2(q[1] - p[1], q[0] - p[0]), b = bbox(turn(sp, -a)), A = (b.x1 - b.x0) * (b.y1 - b.y0);
    if (!best || A < best.A) best = { A, a };
  }
  if (best) cand.push(norm(best.a));
  const diff = (a, b) => { const d = Math.abs(a - b) % (Math.PI / 2); return Math.min(d, Math.PI / 2 - d); };
  const weight = a => {
    let w = 0;
    for (let i = 0; i < sp.length; i++) {
      const p = sp[i], q = sp[(i + 1) % sp.length];
      if (diff(Math.atan2(q[1] - p[1], q[0] - p[0]), a) < 4 * D2R) w += Math.hypot(q[0] - p[0], q[1] - p[1]);
    }
    return w;
  };
  const out = [];
  for (const a of cand) if (!out.some(o => diff(o.a, a) < 3 * D2R)) out.push({ a, w: weight(a) });
  out.sort((x, y) => y.w - x.w);
  return out.slice(0, max);
}
export function turn(pg, a, o = [0, 0]) {
  const c = Math.cos(a), s = Math.sin(a);
  return pg.map(p => [o[0] + (p[0] - o[0]) * c - (p[1] - o[1]) * s, o[1] + (p[0] - o[0]) * s + (p[1] - o[1]) * c]);
}

/* ---- The site's outlines ---- */
export const isPoly = site => !!(site && (site.land || site.fenceLine));
export function rectOf(W, D) { return [[0, 0], [W, 0], [W, D], [0, D]]; }
export function landOf(site) { return site.land ? site.land.map(p => p.slice()) : rectOf(site.W, site.D); }
// The fence and, for each of its sides, the side of the land it was set in from (null when drawn)
export function fenceOf(site) {
  if (site.fenceLine) return { pg: site.fenceLine.map(p => p.slice()), src: null };
  const f = Math.max(0, +site.fence || 0);
  if (!site.land) return { pg: [[f, f], [site.W - f, f], [site.W - f, site.D - f], [f, site.D - f]], src: [0, 1, 2, 3] };
  if (f < 1e-6) return { pg: site.land.map(p => p.slice()), src: site.land.map((_, i) => i) };
  const o = offset(site.land, -f);
  return o.pg ? o : { pg: site.land.map(p => p.slice()), src: site.land.map((_, i) => i) };
}
// The side of the fence the gate is on
export const GATE_SIDES = ['s', 'e', 'n', 'w'];
export function gateEdgeOf(site, n) {
  if (!isPoly(site)) return Math.max(0, GATE_SIDES.indexOf(site.gateSide));
  const e = Math.round(+site.gateEdge || 0);
  return Math.max(0, Math.min(n - 1, e));
}
/* The land's extent made to start at 0, 0, the whole design moved with it, and W and D its width
   and depth. A design with a rectangular site is left as it is. */
export function settleLand(d) {
  const s = d.site;
  if (!s.land) return d;
  const b = bbox(s.land), dx = -b.x0, dy = -b.y0;
  if (Math.abs(dx) > 1e-6 || Math.abs(dy) > 1e-6) {
    const mv = p => [r2(p[0] + dx), r2(p[1] + dy)];
    s.land = s.land.map(mv);
    if (s.fenceLine) s.fenceLine = s.fenceLine.map(mv);
    for (const y of d.yards || []) { y.x = r2(y.x + dx); y.y = r2(y.y + dy); }
    for (const it of [...(d.items || []), ...(d.wires || [])]) { it.x = r2(it.x + dx); it.y = r2(it.y + dy); }
    if (s.geo) s.geo = Object.assign({}, s.geo, moveGeo(s.geo, -dx, -dy));
  }
  const e = bbox(s.land);
  s.W = Math.max(1, r2(e.x1)); s.D = Math.max(1, r2(e.y1));
  return d;
}
// An outline read from a file: points as numbers, repeats and a closing copy of the first left out,
// anticlockwise. Null when it is not an outline (under 3 corners, no area, sides that cross).
export function cleanPg(v, max = 400) {
  if (!Array.isArray(v) || v.length < 3 || v.length > max) return null;
  const out = [];
  for (const p of v) {
    if (!Array.isArray(p) || p.length < 2 || p[0] === null || p[1] === null || !isFinite(+p[0]) || !isFinite(+p[1])) return null;
    const q = [r2(+p[0]), r2(+p[1])], l = out[out.length - 1];
    if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.05) out.push(q);
  }
  while (out.length > 3 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.05) out.pop();
  if (out.length < 3 || Math.abs(area(out)) < 25 || selfCross(out)) return null;
  return ccw(out);
}

/* ---- The earth: latitude and longitude to the plan and back ----
   A local plane through the plot's middle (the lengths of a degree there, WGS84), turned by a
   (degrees, anticlockwise from east to the plan's x). Over a few hundred metres it is true to a
   millimetre or two. */
export function degLen(lat) {
  const f = lat * D2R;
  return { ky: 111132.92 - 559.82 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f), kx: 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) };
}
export function llToXY(ll, g) {
  const { kx, ky } = degLen(g.lat), c = Math.cos((g.a || 0) * D2R), s = Math.sin((g.a || 0) * D2R);
  return ll.map(([lat, lon]) => { const e = (lon - g.lon) * kx, n = (lat - g.lat) * ky; return [e * c + n * s, -e * s + n * c]; });
}
export function xyToLL(pts, g) {
  const { kx, ky } = degLen(g.lat), c = Math.cos((g.a || 0) * D2R), s = Math.sin((g.a || 0) * D2R);
  return pts.map(([x, y]) => { const e = x * c - y * s, n = x * s + y * c; return [g.lat + n / ky, g.lon + e / kx]; });
}
// A traced plot's outline as plotfit.js takes it: east and north metres from its first point,
// cleaned and anticlockwise (null where it is no plot)
export function plotXY(ll) {
  if (!Array.isArray(ll) || ll.length < 3 || !ll.every(p => Array.isArray(p) && isFinite(+p[0]) && isFinite(+p[1]))) return null;
  return cleanPg(llToXY(ll.map(p => [+p[0], +p[1]]), { lat: +ll[0][0], lon: +ll[0][1], a: 0 }));
}
/* The sides of a traced plot, which the Quick Builder's lines and cables cross (ui/circuits.js,
   generator.js planCircuits): the outline cleaned as plotfit.js takes it, run clockwise, a new
   side where the boundary turns 12° or more from the way the side began (a straight run drawn in
   several pieces is one side), the first the one facing nearest north. Each side: its ends a and b
   (east and north metres from the outline's first point), its length and the true bearing it
   faces outward. Null for an outline the builder cannot use. */
export function plotSides(ll) {
  const pg = plotXY(ll);
  if (!pg) return null;
  const cw = pg.slice().reverse(), n = cw.length;
  const dirOf = i => { const a = cw[i % n], b = cw[(i + 1) % n]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const turn = (x, y) => { let t = Math.abs(x - y) % (2 * Math.PI); return t > Math.PI ? 2 * Math.PI - t : t; };
  // (begun at the sharpest corner, so no side is split where the outline happens to start)
  let i0 = 0;
  for (let i = 1; i < n; i++) if (turn(dirOf(i), dirOf(i - 1)) > turn(dirOf(i0), dirOf(i0 - 1 + n))) i0 = i;
  const ends = [i0];
  let d0 = dirOf(i0);
  for (let k = 1; k < n; k++) {
    const i = (i0 + k) % n;
    if (turn(dirOf(i), d0) >= 12 * D2R) { ends.push(i); d0 = dirOf(i); }
  }
  const sides = ends.map((i, k) => {
    const a = cw[i], b = cw[ends[(k + 1) % ends.length]], dx = b[0] - a[0], dy = b[1] - a[1];
    return { a, b, len: Math.hypot(dx, dy), bear: Math.round(((Math.atan2(-dy, dx) / D2R) % 360 + 360) % 360 * 10) / 10 };
  }).filter(s => s.len > 0.05);
  if (sides.length < 3) return null;
  const off = b => Math.min(b, 360 - b), k0 = sides.reduce((m, s, k) => off(s.bear) < off(sides[m].bear) - 1e-6 ? k : m, 0);
  return sides.slice(k0).concat(sides.slice(0, k0));
}

// The geo reference of a plan whose origin moves by (dx, dy) in plan metres
export function moveGeo(g, dx, dy) { const ll = xyToLL([[dx, dy]], g)[0]; return { lat: ll[0], lon: ll[1], a: g.a || 0 }; }

// A direction on the plan as a compass word, with the north arrow turned `north` degrees clockwise
export function compass(dx, dy, north = 0) {
  const b = ((Math.atan2(dx, dy) / D2R - north) % 360 + 360) % 360;
  return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(b / 45) % 8];
}
