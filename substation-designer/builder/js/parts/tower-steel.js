/* The steelwork of a transmission tower and what is bolted to it: the panels of a lattice body, its
   gussets and leg splices, the footings, the anti-climbing guard, step bolts and plates. Used by
   transmission-tower.js, which says where each goes. Everything here but the lattice itself is 3D only.

   A lattice body is braced as line towers are (ADMIE 400 kV tower drawings TR-5/A and TR-5/B, 1:250):
   it stands on four legs with nothing between their feet, an inverted V on each face from the feet to
   the middle of the first horizontal, about three quarters as high as it is wide; a diamond above it
   where the face is too wide for a plain cross; then crossed panels that shorten with the width, close
   ones through the crossarms. The legs of the open panels are held about every 1.7 m by redundants. */

import { sub, cross } from '../geo.js';
import { Detail, placard } from './detail.js';
import { signSize } from './signs.js';
import { plate, steel, angle, rrect, strip } from './shapes.js';

const WIDE = 4.2;   // a face wider than this takes a diamond, not a plain cross (a proportion off those drawings)

/* The panels of a body H high, wAt(z) the width of its face z up from the foot: { at, brs, red, dia }
   as a lat takes them (geo.js) and tops, the heights of the horizontals the K bracing carries. */
export function panels(H, wAt) {
  const list = [['k', Math.min(0.75 * wAt(0), 0.7 * H)]];
  let z = list[0][1];
  while (list.length < 60) {
    const w = wAt(z), left = H - z;
    if (w > WIDE && left > 0.9 * w) { list.push(['v', 0.55 * w], ['k', 0.6 * w]); z += 1.15 * w; continue; }
    const h = 0.64 * w;
    if (left < 0.5 * h) break;
    list.push(['x', h]); z += h;
  }
  // (stretched or drawn in a little to end at H)
  const f = H / z, at = [0], brs = list.map(v => v[0]), red = [];
  for (const [b, h] of list) { at.push(at[at.length - 1] + h * f); red.push(b === 'x' ? 0 : Math.max(2, Math.min(8, Math.round(h * f / 1.7)))); }
  at[at.length - 1] = H;
  const dia = at.map((_, i) => i).filter(i => i > 0 && brs[i - 1] === 'k');
  return { at, brs, red, dia, tops: dia.map(i => at[i]) };
}

// Bolt heads gathered by the way they face and their size, drawn as one piece each
export class Heads {
  constructor(g) { this.d = new Detail(g); this.m = new Map(); }
  add(p, n, r = 0.015) { const k = [...n.map(v => v.toFixed(3)), r].join(); if (!this.m.has(k)) this.m.set(k, { n, r, pts: [] }); this.m.get(k).pts.push(p); }
  draw() { for (const { n, r, pts } of this.m.values()) this.d.bolts(pts, n, r); }
}

/* The joints of a square body: c [x, y] its axis, hx(z) and hy(z) half its widths, leg the size of its
   corner angles. */
export function joints(g, heads, c, hx, hy, leg) {
  const d = new Detail(g), t = leg * 0.1, N = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  // A point on the face looking along n, u from -1 to 1 across it, out from the plane of the leg by o
  const on = ([nx, ny], u, z, o = 0) => [c[0] + nx * (hx(z) + o) - ny * u * hx(z), c[1] + ny * (hy(z) + o) + nx * u * hy(z), z];
  const lay = (n, u, z, pg, o = {}) => { const p = on(n, u, z, -t - 0.007); plate(d, p, [n[0], n[1], 0], pg, 0.009, 'galv', o); return p; };
  return {
    on,
    // A gusset each side of every leg at z, where the bracing and the horizontal meet it
    nodes(z, both = true, faces = N) {
      const s = leg, up = both ? 1.5 : 0.5;
      for (const n of faces) for (const u of [-1, 1]) {
        lay(n, u, z, [[0.1, -1.5], [1.1, -1.5], [2.5, -0.5], [2.5, 0.5], [1.1, up], [0.1, up]].map(([x, y]) => [-u * x * s, y * s]));
        for (const [x, y] of [[0.55, -0.85], [0.55, both ? 0.85 : 0.15], [1.9, 0]]) this.bolt(n, u, z + y * s, -u * x * s, x < 1 ? 0 : -t);
      }
    },
    // The plate the diagonals meet on, at the middle of a horizontal: below it, and above where a V stands on it
    apex(z, above, faces = N) {
      const s = leg, pg = above ? [[-2.4, -0.4], [-1.3, -1.5], [1.3, -1.5], [2.4, -0.4], [2.4, 0.4], [1.3, 1.5], [-1.3, 1.5], [-2.4, 0.4]] : [[-2.4, -0.4], [-1.3, -1.5], [1.3, -1.5], [2.4, -0.4], [2.4, 0.4], [-2.4, 0.4]];
      for (const n of faces) {
        lay(n, 0, z, pg.map(([x, y]) => [x * s, y * s]));
        for (const x of [-1.75, 1.75]) this.bolt(n, 0, z, x * s, -t);
        for (const x of [-1, 1]) for (const y of above ? [-1, 1] : [-1]) this.bolt(n, 0, z + y * s * 0.95, x * s * 0.95, -t);
      }
    },
    // The bolts of crossed bracing between z0 and z1: one where the pair cross, two at each end of a pair
    crossed(z0, z1) {
      for (const n of N) {
        const w0 = n[0] ? hy(z0) : hx(z0), w1 = n[0] ? hy(z1) : hx(z1);
        this.bolt(n, 0, z0 + (z1 - z0) * w0 / (w0 + w1), 0, -t);
        for (const u of [-1, 1]) for (const [z, k] of [[z0, 1], [z1, -1]]) this.bolt(n, u, z + k * leg * 0.45, -u * leg * 0.6, 0);
      }
    },
    bolt(n, u, z, x, o) { const p = on(n, u, z, o + 0.002); heads.add([p[0] - n[1] * x, p[1] + n[0] * x, z], [n[0], n[1], 0], Math.max(0.012, Math.min(0.018, leg * 0.11))); },
    // The splice of the four legs just over the joint at z: a cover angle outside each, bolted through both flanges
    splice(z) {
      const L = Math.max(0.36, leg * 4), zz = [z + leg * 1.7, z + leg * 1.7 + L];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const p = zz.map(v => [c[0] + sx * (hx(v) + t), c[1] + sy * (hy(v) + t), v]), u = sx === sy ? [-sx, 0, 0] : [0, -sy, 0];
        d.ext(p[0], sub(p[1], p[0]), L, angle(leg), 'galv', { u });
        for (const f of [0.12, 0.37, 0.63, 0.88]) {
          const v = zz[0] + f * L;
          this.bolt([sx, 0], sy * sx, v, -sy * sx * leg * 0.55, t);
          this.bolt([0, sy], -sx * sy, v, sx * sy * leg * 0.55, t);
        }
      }
    },
  };
}

/* A leg's foundation: the stub angle cast into a chimney, its top standing 0.3 m or so out of the
   ground under a coping that sheds water (chimney 300 mm square or more, top 300 mm up: the tower
   specification of an Indian transmission tender, mea.gov.in), and the earth strip, 50 x 6 mm, bolted to
   the leg by two bolts, down the chimney and away in the ground as the counterpoise. (x, y) the leg's
   heel, w the pad's width, lean how far the leg runs in across the line for each metre up. The plain blocks are the drawings'. */
export function footing(g, heads, x, y, w, ox, oy, lean = 0) {
  const d = new Detail(g), cw = w * 0.45, k = [x - ox * 0.05, y - oy * 0.05];
  g.box(x, y, -0.25, w, w, 0.25, 'conc').only2d = true;
  g.box(x, y, 0, cw, cw, 0.32, 'conc').only2d = true;
  d.ext([...k, -0.15], [0, 0, 1], 0.41, rrect(cw, cw, 0.03, 2), 'conc', { s2: [0.96, 0.96] });
  d.ext([...k, 0.26], [0, 0, 1], 0.09, rrect(cw * 0.96, cw * 0.96, 0.03, 2), 'conc', { s2: [0.42, 0.42] });
  const at = z => -lean * z + 0.004, e = cw / 2 - 0.05, path = [[at(0.78), 0.78], [at(0.5), 0.5], [e * 0.6, 0.36], [e + 0.012, 0.25], [e + 0.02, 0.03], [e + 0.3, -0.12]];
  d.ext([x - ox * 0.035, y, 0], [-ox, 0, 0], 0.05, strip(path.map(([a, b]) => [a * oy, -b * ox]), 0.006), 'galv', { u: [0, 1, 0] });
  for (const z of [0.72, 0.62]) heads.add([x - ox * 0.06, y + oy * (at(z) + 0.004), z], [0, oy, 0], 0.013);
}

/* The anti-climbing guard, 3.5 to 6 m up (TasNetworks climbing barrier standard): at every corner two
   angles standing out from the steel, one level and one rising, five strands of barbed wire on each
   round the tower, and at the corner the step bolts climb a hatch that lifts, with its lock. corners
   [x, y, dx, dy]: the steel in plan and the way out; gate the climbing one, or -1. */
export function guard(g, corners, z, gate = -1, R = 0.72) {
  const d = new Detail(g), S = angle(0.05), n = corners.length, H = 0.34;
  const out = (c, t, up, side = 0) => [c[0] + c[2] * (0.03 + R * t * (up ? 0.72 : 1)) - c[3] * side, c[1] + c[3] * (0.03 + R * t * (up ? 0.72 : 1)) + c[2] * side, z + (up ? 0.12 + R * t * 0.72 : 0)];
  corners.forEach((c, i) => {
    const s0 = i === gate ? [-H, H] : [0];
    for (const s of s0) { const a = out(c, 0, true, s), b = out(c, 1, true, s); if (i === gate) a[2] = z; steel(d, a, b, S, [0, 0, 1]); }
    if (i !== gate) steel(d, out(c, -0.06, false), out(c, 1, false), S);
  });
  for (const up of [false, true]) for (let j = 1; j <= 4; j++) {
    const t = j / 4 - 0.02, pts = [];
    for (let i = 0; i <= n; i++) {
      const c = corners[((gate < 0 ? 0 : gate) + i) % n];
      pts.push(gate < 0 || (i > 0 && i < n) ? out(c, t, up) : out(c, t, up, i ? -H : H));
    }
    for (const p of pts) p[2] += 0.012;
    d.tube(pts, 0.004, 'steelw');
  }
  if (gate >= 0) {
    // The hatch: a frame of angle filled with mesh, hinged on the steel, its lock at the far edge
    const c = corners[gate], m = out(c, 0.5, false), yaw = Math.atan2(c[3], c[2]), w = 2 * H, L = R, u = [c[2], c[3], 0];
    d.ext([m[0], m[1], z - 0.02], [0, 0, 1], 0.03, rrect(L, w), 'galv', { u, holes: [rrect(L - 0.08, w - 0.08)] });
    d.box(m[0], m[1], z - 0.008, L - 0.08, w - 0.08, 0.006, 'fence', yaw);
    const e = out(c, 1.02, false); d.box(e[0], e[1], z - 0.06, 0.03, 0.05, 0.06, 'brass', yaw);
  }
}

/* A step bolt standing out of the steel at p along n: M16, 175 mm long under a button head 35 mm across
   (POWERGRID specification, section IV-C) */
export function stepBolt(d, p, n) { return d.rev(p, n, [[0, 0.016], [0.013, 0.016], [0.013, 0.008], [0.162, 0.008], [0.162, 0.0175], [0.175, 0.0155], [0.175, 0]], 'galv', 7); }

/* A plate standing on a face looking along s in x, its middle at (y), its top at z: a backing, the body
   and what it says (plates.js) at a sign's own size (signs.js), on the steel at x. */
export function sign(g, heads, x, y, z, w, h, kind, s, back) {
  const d = new Detail(g); [w, h] = signSize(kind, w, h);
  d.box(x + s * 0.004, y, z - h, 0.008, w, h, back || 'sign');
  placard(g, [x + s * 0.009, y, z - h / 2], [s, 0, 0], w, h, kind);
  for (const u of [-1, 1]) heads.add([x + s * 0.0095, y + u * (w / 2 - 0.02), z - 0.02], [s, 0, 0], 0.006);
}

/* A shackle on the pin at p, its bow out along e: a bent bar and the pin. n the way the pin lies. */
export function shackle(d, p, e, n, L = 0.1) {
  const w = cross(e, n), r = Math.min(0.036, L * 0.4), a = [];
  for (let i = 0; i <= 6; i++) { const t = -Math.PI / 2 + Math.PI * i / 6; a.push([L - r + r * Math.cos(t), r * Math.sin(t)]); }
  d.ext(p.map((v, i) => v - w[i] * 0.009), w, 0.018, strip([[-0.018, -r], ...a, [-0.018, r]], 0.018), 'galv', { u: e });
  d.cylAx(p.map((v, i) => v - n[i] * (r + 0.02)), p.map((v, i) => v + n[i] * (r + 0.02)), 0.0105, 'steel');
}
// A yoke plate from an outline [along e, along n] about p, t thick, square to the third way
export function yoke(d, p, e, n, pg, holes, t = 0.016) {
  const w = cross(e, n);
  return d.ext(p.map((v, i) => v - w[i] * t / 2), w, t, pg, 'galv', { u: e, ...(holes ? { holes } : {}) });
}
/* A Stockbridge damper: a clamp on the wire, and the messenger cable under it with a weight at each
   end, 0.37 to 0.52 m over all as the conductor thickens (PLP VSD-20 and VSD-40). p on the wire, u along it. */
export function damper(d, p, u, r) {
  const L = Math.min(0.62, Math.max(0.3, 0.25 + 11 * r)), h = L / 2, R = 0.022 + 0.6 * r, w = L * 0.24, drop = r + 0.05;
  const m = [p[0], p[1], p[2] - drop], side = [-u[1], u[0], 0];
  d.rev(m, u, [[-h, 0], [-h, R * 0.8], [-h + w * 0.25, R], [-h + w * 0.8, R * 0.85], [-h + w, 0.006], [h - w, 0.006], [h - w * 0.8, R * 0.85], [h - w * 0.25, R], [h, R * 0.8], [h, 0]], 'galv', 10);
  const c = Math.max(0.02, r + 0.008);
  d.ext(p.map((v, i) => v - u[i] * 0.024), u, 0.048, [[-c, 0.6 * c], [-c, -c * 0.6], [-0.013, -drop - 0.014], [0.013, -drop - 0.014], [c, -c * 0.6], [c, 0.6 * c], [c * 0.5, c], [-c * 0.5, c]], 'alu', { u: side });
}
