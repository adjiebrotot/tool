/* Real shapes to build a part from, all in metres and 3D only: rolled steel sections with the
   makers' own table sizes, plates and lugs with rounded corners and holes, drilled terminal pads,
   contact fingers. Each draws an outline out along an axis (the ext primitive, geo.js). A part
   keeps a plain box or cylinder marked only2d for its arrangement drawings and draws the shape
   itself with these.

   An outline is a closed list of [x, y] points, anticlockwise, about the section's middle unless
   it says otherwise. steel(g, a, b, S, up, m) runs a section from a to b with its web standing
   along up. plate(g, c, n, outline, t, m, o) lays a plate t thick with its back on c, facing n. */

import { add, sub, norm, cross, dot, len } from '../geo.js';

const along = (p, a, d) => p.map((x, i) => x + a[i] * d);
const arc = (cx, cy, r, t0, t1, n) => Array.from({ length: n + 1 }, (_, i) => { const t = t0 + (t1 - t0) * i / n; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });

/* ---- Outlines ---- */
// A rectangle w by h with corners of radius r (n chords a corner)
export function rrect(w, h, r = 0, n = 3) {
  r = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5);
  if (!(r > 1e-5)) return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  const X = w / 2 - r, Y = h / 2 - r, q = Math.PI / 2;
  return [...arc(X, -Y, r, -q, 0, n), ...arc(X, Y, r, 0, q, n), ...arc(-X, Y, r, q, 2 * q, n), ...arc(-X, -Y, r, 2 * q, 3 * q, n)];
}
export const circle = (r, n = 16, cx = 0, cy = 0) => arc(cx, cy, r, 0, 2 * Math.PI * (1 - 1 / n), n - 1);
/* A lug: a bar w wide from x = 0 (square end) to a round end about [L, 0], with the pin's hole in
   it when hole is given: { pg, holes } */
export function lug(L, w, hole = 0, n = 8) {
  return { pg: [[0, -w / 2], ...arc(L, 0, w / 2, -Math.PI / 2, Math.PI / 2, n), [0, w / 2]], holes: hole ? [circle(hole, 10, L, 0)] : [] };
}
// A strip t thick laid along a path of [x, y] points (a bent bar, a spring finger, a folded sheet)
export function strip(path, t) {
  const n = path.length, U = path.slice(1).map((p, i) => { const x = p[0] - path[i][0], y = p[1] - path[i][1], d = Math.hypot(x, y) || 1; return [x / d, y / d]; });
  const side = s => path.map((p, i) => {
    // Mitred at a bend, so the strip keeps its thickness round it however long either leg is
    const u = U[Math.max(0, i - 1)], v = U[Math.min(n - 2, i)], m = [u[0] + v[0], u[1] + v[1]], d = Math.hypot(...m), k = Math.max(0.5, d / 2), w = d > 1e-9 ? [m[0] / d, m[1] / d] : u;
    return [p[0] + w[1] * s * t / 2 / k, p[1] - w[0] * s * t / 2 / k];
  });
  return [...side(1), ...side(-1).reverse()];
}
// Parallel flange beams (the root radius is left out)
export const I = (h, b, tw, tf) => [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, -h / 2 + tf], [tw / 2, -h / 2 + tf], [tw / 2, h / 2 - tf], [b / 2, h / 2 - tf], [b / 2, h / 2], [-b / 2, h / 2], [-b / 2, h / 2 - tf], [-tw / 2, h / 2 - tf], [-tw / 2, -h / 2 + tf], [-b / 2, -h / 2 + tf]];
// A channel, its web on x = 0 and its flanges out to x = b
export const U = (h, b, tw, tf) => [[0, -h / 2], [b, -h / 2], [b, -h / 2 + tf], [tw, -h / 2 + tf], [tw, h / 2 - tf], [b, h / 2 - tf], [b, h / 2], [0, h / 2]];
// An angle with its heel on [0, 0] and its legs along +x and +y
export const L = (w, h, t) => [[0, 0], [w, 0], [w, t], [t, t], [t, h], [0, h]];

/* ---- Steel tables (mm): the sections yards are built from ---- */
// EN 10365 IPE and HEB: h, b, web, flange. EN 10365 UPN: the same. EN 10056-1 equal angles: leg, t.
export const IPE = [[80, 46, 3.8, 5.2], [100, 55, 4.1, 5.7], [120, 64, 4.4, 6.3], [140, 73, 4.7, 6.9], [160, 82, 5, 7.4], [180, 91, 5.3, 8], [200, 100, 5.6, 8.5], [220, 110, 5.9, 9.2], [240, 120, 6.2, 9.8], [270, 135, 6.6, 10.2], [300, 150, 7.1, 10.7], [330, 160, 7.5, 11.5], [360, 170, 8, 12.7], [400, 180, 8.6, 13.5]];
export const HEB = [[100, 100, 6, 10], [120, 120, 6.5, 11], [140, 140, 7, 12], [160, 160, 8, 13], [180, 180, 8.5, 14], [200, 200, 9, 15], [220, 220, 9.5, 16], [240, 240, 10, 17], [260, 260, 10, 17.5], [280, 280, 10.5, 18], [300, 300, 11, 19]];
export const UPN = [[80, 45, 6, 8], [100, 50, 6, 8.5], [120, 55, 7, 9], [140, 60, 7, 10], [160, 65, 7.5, 10.5], [180, 70, 8, 11], [200, 75, 8.5, 11.5], [220, 80, 9, 12.5], [240, 85, 9.5, 13], [260, 90, 10, 14], [280, 95, 10, 15], [300, 100, 10, 16]];
export const ANGLE = [[40, 4], [45, 5], [50, 5], [60, 6], [70, 7], [80, 8], [90, 9], [100, 10], [120, 12], [150, 15], [200, 20]];
// The table's size nearest to h metres deep, as an outline
const nearest = (T, h) => T.reduce((a, r) => Math.abs(r[0] - h * 1000) < Math.abs(a[0] - h * 1000) ? r : a).map(v => v / 1000);
export const ipe = h => I(...nearest(IPE, h));
export const heb = h => I(...nearest(HEB, h));
export const upn = h => U(...nearest(UPN, h));
export const angle = w => { const [a, t] = nearest(ANGLE, w); return L(a, a, t); };
// A square or rectangular hollow section (EN 10219): { pg, holes }
export const rhs = (h, b, t) => ({ pg: rrect(b, h, 2 * t, 2), holes: [rrect(b - 2 * t, h - 2 * t, t, 2)] });

/* ---- Drawing them ---- */
const outline = S => Array.isArray(S) ? { pg: S } : S;
/* A section from a to b, its web (the outline's y) standing along up. The outline's x then points
   to the left seen from a looking to b. */
export function steel(g, a, b, S, up = [0, 0, 1], m = 'galv', o = {}) {
  const d = sub(b, a), ax = norm(d), y = norm(sub(up, ax.map(v => v * dot(up, ax)))), { pg, holes } = outline(S);
  // (the outline's y runs along axis x u, so u is y x axis)
  return g.ext(a, ax, len(d), pg, m, { u: cross(y, ax), ...(holes && holes.length ? { holes } : {}), ...o });
}
/* A plate: its back on c, facing n, t thick. The outline's x runs along o.u (default level), its
   y up the plate. holes: [[x, y, r], ...] drills round ones. */
export function plate(g, c, n, S, t, m = 'galv', o = {}) {
  const { u, holes, ...more } = o, { pg, holes: own } = outline(S), nn = norm(n);
  const hs = [...(own || []), ...(holes || []).map(([x, y, r]) => circle(r, 10, x, y))];
  return g.ext(c, nn, t, pg, m, { u: u || (Math.abs(nn[2]) > 0.9 ? [1, 0, 0] : [-nn[1], nn[0], 0]), ...(hs.length ? { holes: hs } : {}), ...more });
}
// A triangular rib between a base (along b from the corner c) and a column (along h), t thick
export function gusset(g, c, b, h, t, m = 'galv') {
  const lb = len(b), lh = len(h), u = norm(b), n = norm(cross(b, h)), k = Math.min(lb, lh) * 0.14;
  return g.ext(along(c, n, -t / 2), n, t, [[0, 0], [lb, 0], [lb, k], [k, lh], [0, lh]], m, { u });
}
/* A flat terminal pad, drilled on the usual pattern: DIN 43673 / IEC TR 62271-301 in 40 x 40 or
   50 x 50 mm, NEMA CC 1 in 44.5 mm. c the middle of its back edge, dir the way it reaches, n the
   face, nx by ny holes. Gives the hole centres on the face, for the bolts. */
export function pad(g, c, dir, n, L, w, t, m = 'alu', { nx = 2, ny = 2, p = 0.04, r = 0.007, back = 0 } = {}) {
  const u = norm(dir), nn = norm(n), v = cross(nn, u), holes = [], at = [];
  const x1 = L - Math.max(0.018, (w - (ny - 1) * p) / 2);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = x1 - i * p, y = (j - (ny - 1) / 2) * p;
    if (x < back + 0.012) continue;
    holes.push([x, y, r]);
    at.push(add(along(along(c, u, x), v, y), nn.map(q => q * t / 2)));
  }
  const c0 = along(c, nn, -t / 2), e = Math.min(0.008, w * 0.1);
  plate(g, c0, nn, [[0, -w / 2], [L - e, -w / 2], [L, -w / 2 + e], [L, w / 2 - e], [L - e, w / 2], [0, w / 2]], t, m, { u, holes });
  return at;
}
