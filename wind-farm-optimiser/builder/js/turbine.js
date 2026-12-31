/* One wind turbine for a rotor of 175 m, to be scaled to any other: its tower, its foot, its nacelle and its rotor,
   each at three levels of detail. The blade has real aerofoil sections, twisted, tapered and bent upwind; the
   nacelle its cooler, hatches and lights; the foot its door, stairs and holding down bolts. Metres; z up, the rotor's
   axis along +x, the way the wind comes from. The tower is one unit high, the rest at its own size. */
import { T, MAT } from '../../../substation-designer/builder/js/mesh.js';
import { Geo } from '../../../substation-designer/builder/js/geo.js';
import { Detail, bolts, boltCircle, face, hatch, placard } from '../../../substation-designer/builder/js/parts/detail.js';
import { rrect, steel, upn } from '../../../substation-designer/builder/js/parts/shapes.js';
import { meshed, painted } from '../../../farm-kit/plant.js';
import { loft } from '../../../farm-kit/view3d.js';

Object.assign(MAT, { tower: { c: 0xe6e8e8, r: 0.4 }, gel: { c: 0xeaecec, r: 0.32 }, seam: { c: 0xb9bfc3, r: 0.5 }, rail: { c: 0xe0a62c, r: 0.5, m: 0.1 }, lamp: { c: 0xd8331f, r: 0.25 } });
const WHITE = [0.79, 0.81, 0.81], LEAD = [0.55, 0.57, 0.58], TIP = 87.5, ROOT = 1.7;

/* ── The blade ── share of its length, chord, thickness over chord, twist, all as on a machine of this size */
const BLADE = [[0.02, 3.1, 1, 14], [0.055, 3.12, 0.98, 14], [0.1, 3.55, 0.72, 13.5], [0.15, 4.2, 0.5, 12.4], [0.2, 4.5, 0.39, 10.8], [0.27, 4.35, 0.33, 8.4], [0.36, 3.85, 0.285, 6], [0.47, 3.2, 0.25, 3.9], [0.58, 2.65, 0.225, 2.4], [0.7, 2.15, 0.205, 1.1], [0.81, 1.7, 0.19, 0.2], [0.9, 1.28, 0.18, -0.4], [0.955, 0.9, 0.18, -0.8], [0.985, 0.52, 0.18, -1], [1, 0.12, 0.2, -1]];
const smooth = (s, k) => {
  let i = 1; while (i < BLADE.length - 1 && BLADE[i][0] < s) i++;
  const a = BLADE[i - 1], b = BLADE[i], p = BLADE[Math.max(0, i - 2)], q = BLADE[Math.min(BLADE.length - 1, i + 1)], h = b[0] - a[0], t = Math.max(0, Math.min(1, (s - a[0]) / h));
  // (a cubic through the table, its slopes from the neighbours, so no kink shows in the reflection)
  const m0 = (b[k] - p[k]) / (b[0] - p[0] || 1) * h, m1 = (q[k] - a[k]) / (q[0] - a[0] || 1) * h;
  return a[k] * (1 + 2 * t) * (1 - t) ** 2 + m0 * t * (1 - t) ** 2 + b[k] * t * t * (3 - 2 * t) + m1 * t * t * (t - 1);
};
/* The section at a share of the length: n points round it, [across the disc, along the axis]. A circle at the root
   grows into a cambered aerofoil; its nose leads (+y at the top of a turn), its belly faces the wind (+x). */
function section(s, n) {
  const c = smooth(s, 1), tc = smooth(s, 2), tw = smooth(s, 3) * Math.PI / 180, round = Math.max(0, Math.min(1, (tc - 0.42) / 0.5)), pts = [];
  for (let i = 0; i < n; i++) {
    const th = i / n * 2 * Math.PI, x = (1 + Math.cos(th)) / 2, up = Math.sin(th) >= 0 ? 1 : -1;
    const half = 5 * tc * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4) * 1.02, camber = 0.035 * (x < 0.4 ? (0.8 * x - x * x) / 0.16 : (0.2 + 0.8 * x - x * x) / 0.36);
    const foil = [(0.3 - x) * c, (up * half - camber) * c * -1], ring = [-Math.cos(th) * c / 2, -Math.sin(th) * c * tc / 2];
    const y = foil[0] + (ring[0] - foil[0]) * round, z = foil[1] + (ring[1] - foil[1]) * round;
    pts.push([y * Math.cos(tw) - z * Math.sin(tw), y * Math.sin(tw) + z * Math.cos(tw)]);
  }
  return pts;
}
const bend = s => 3.4 * Math.max(0, s - 0.12) ** 2.1;
// wide: from far off a blade is drawn a little broader than it is, or it would break up into dashes
function blade(n, stations, serrated, wide = 1) {
  const P = [], C = [], I = [], m = stations.length;
  stations.forEach(s => { const f = section(s, n); f.forEach(([y, x], i) => { const nose = n > 6 && Math.abs(i / n - 0.5) < 0.09 && s > 0.62; P.push(x * wide + bend(s), y * wide, ROOT + (TIP - ROOT) * s); C.push(...(nose ? LEAD : WHITE)); }); });
  for (let k = 1; k < m; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = (k - 1) * n + i, b = (k - 1) * n + j, c = k * n + i, d = k * n + j; I.push(a, b, d, a, d, c); }
  const end = P.length / 3; P.push(bend(1), 0, TIP + 0.12); C.push(...WHITE); for (let i = 0; i < n; i++) I.push((m - 1) * n + i, (m - 1) * n + (i + 1) % n, end);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  // (which way round the outline runs decides which side is out)
  const N = g.attributes.normal, mid = n * (m >> 1); if (N.getX(mid + (n >> 2)) * (P[3 * (mid + (n >> 2))] - bend(stations[m >> 1])) < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.setIndex(I); g.computeVertexNormals(); }
  const out = [[g, C]];
  if (serrated) {
    // Noise serrations along the last third of the trailing edge
    const Q = [], n2 = 110;
    for (let i = 0; i < n2; i++) { const s = 0.68 + 0.29 * i / n2, d = 0.29 / n2, [y, x] = section(s, 4)[0], [v, u] = section(s + d, 4)[0], z = ROOT + (TIP - ROOT) * s, w = ROOT + (TIP - ROOT) * (s + d), t = 0.3 * smooth(s, 1) / 2; for (const f of [0, 1]) { const T3 = [[x + bend(s), y, z], [u + bend(s + d), v, w], [(x + u) / 2 + bend(s), (y + v) / 2 - t, (z + w) / 2]]; if (f) T3.reverse(); T3.forEach(p => Q.push(...p)); } }
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(Q, 3)); q.computeVertexNormals(); out.push([q, [0.42, 0.44, 0.45]]);
  }
  return out;
}
function rotor(level) {
  const parts = [], st = level === 0 ? Array.from({ length: 41 }, (_, i) => 0.012 + 0.988 * (i / 40) ** 1.05) : level === 1 ? [0.012, 0.06, 0.13, 0.2, 0.32, 0.48, 0.65, 0.82, 0.94, 1] : [0.012, 0.2, 0.6, 1];
  for (let k = 0; k < 3; k++) for (const [g, c] of blade([28, 12, 6][level], st, level === 0, level > 1 ? 1.3 : 1)) parts.push([g.rotateX(k * 2 * Math.PI / 3), c, 0.32]);
  // The spinner over the hub, a collar where each blade's bearing leaves it
  const nose = [[-1.95, 1.92], [-1.4, 2.02], [0, 2.05], [0.9, 1.92], [1.8, 1.55], [2.5, 1], [2.9, 0.45], [3.02, 0.02]], segs = [40, 20, 8][level];
  parts.push([loft(nose.filter((q, i) => level < 2 || i % 2 === 0).map(([x, r]) => ({ c: [x, 0, 0], w: 2 * r, h: 2 * r })), segs), WHITE, 0.36]);
  if (level < 2) for (let k = 0; k < 3; k++) {
    const a = k * 2 * Math.PI / 3, add = (r, z0, z1, c) => { const g = new T.CylinderGeometry(r, r, z1 - z0, level ? 16 : 36); g.rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2).rotateX(a); parts.push([g, c, 0.5]); };
    add(1.72, 1.35, 2.08, WHITE); add(1.6, 2.05, 2.2, [0.12, 0.13, 0.14]);
  }
  return [painted(parts)];
}

/* ── The nacelle ── its floor on the yaw ring, two metres under the shaft */
function nacelle(level) {
  if (level > 1) return [painted([[new T.BoxGeometry(13, 4.4, 4.2).translate(-3, 0, 0.35), WHITE], [new T.BoxGeometry(0.5, 3.6, 1.9).translate(-8.6, 0, 3.3), [0.2, 0.22, 0.24]]], 0.4)];
  const shell = [[-9.7, 3.1, 3, 5, 0.55], [-9.55, 3.8, 3.7, 6, 0.52], [-9.1, 4.2, 4.1, 7, 0.5], [-6, 4.45, 4.35, 7, 0.45], [0.5, 4.5, 4.4, 7, 0.4], [2.2, 4.4, 4.3, 5, 0.32], [3.1, 4.05, 4, 3.2, 0.2], [3.45, 3.7, 3.7, 2.4, 0.1]].map(([x, w, h, n, z]) => ({ c: [x, 0, z], w, h, n }));
  const body = [painted([[loft(level ? shell.filter((q, i) => i % 2 === 0 || i === 7) : shell, level ? 20 : 56), WHITE], [new T.CylinderGeometry(1.95, 1.85, 0.75, level ? 20 : 48).rotateX(Math.PI / 2).translate(0, 0, -1.95), LEAD], [new T.CylinderGeometry(1.72, 1.72, 0.5, level ? 16 : 40).rotateZ(Math.PI / 2).translate(3.5, 0, 0.02), [0.1, 0.11, 0.12]]], 0.4)];
  const g = new Geo(), d = new Detail(g), top = 2.58;
  // The cooler: a finned block standing across the back of the roof on two struts
  g.box(-8.3, 0, 2.55, 0.42, 3.9, 0.12, 'tower'); g.box(-8.3, 0, 4.42, 0.46, 3.9, 0.12, 'tower'); for (const s of [-1, 1]) { g.box(-8.3, s * 1.9, 2.55, 0.46, 0.12, 1.98, 'tower'); g.tube([[-8.15, s * 1.7, 4.2], [-6.7, s * 1.5, 2.55]], 0.05, 'galv'); }
  g.box(-8.3, 0, 2.67, 0.24, 3.7, 1.75, 'steelw'); if (!level) for (let i = 0; i < 46; i++) d.box(-8.3, -1.8 + i * 0.08, 2.68, 0.3, 0.012, 1.73, 'alu').fine = true; for (const y of [-0.62, 0.62]) d.box(-8.3, y, 2.67, 0.34, 0.06, 1.75, 'tower');
  if (level) return [...body, ...meshed(g.p, 1)];
  for (const s of [-1, 1]) {
    // Seams of the panels, louvres low at the back, and the handrail along the roof
    for (const x of [-6.6, -3.4, -0.2]) d.box(x, s * 2.232, -1.3, 0.035, 0.02, 3.3, 'seam'); d.box(-3, s * 2.238, 0.4, 11, 0.012, 0.03, 'seam');
    const V = face(g, [-7.9, s * 2.2, -0.75], [0, s, 0]); V.panel(0, 0, 1.9, 1.3, 0, 0.04, 'seam'); for (let i = 0; i < 13; i++) V.panel(0, 0.07 + i * 0.09, 1.76, 0.05, 0.04, 0.035, 'steelw');
    for (const z of [0.55, 1.05]) g.tube([[-7.6, s * 1.75, top + z - 0.06], [1.2, s * 1.75, top + z - 0.1], [1.7, s * 1.5, top + z - 0.14]], 0.024, 'rail'); for (let i = 0; i < 7; i++) d.cyl(-7.5 + i * 1.46, s * 1.75, top - 0.1, 0.026, 1.12, 'rail');
    // Wind sensors and the aviation lights stand clear over the cooler
    d.cyl(-8.3, s * 1.35, 4.5, 0.035, 1.05, 'galv'); d.cyl(-8.3, s * 1.35, 5.55, 0.07, 0.1, 'paintd'); for (let i = 0; i < 3; i++) { const a = i * 2.094; d.tube([[-8.3, s * 1.35, 5.7], [-8.3 + 0.2 * Math.cos(a), s * 1.35 + 0.2 * Math.sin(a), 5.7]], 0.01, 'steelw'); d.sph(-8.3 + 0.22 * Math.cos(a), s * 1.35 + 0.22 * Math.sin(a), 5.7, 0.055, 'steelw'); }
    d.cyl(-8.3, s * 0.45, 4.5, 0.16, 0.14, 'paintd'); d.cyl(-8.3, s * 0.45, 4.64, 0.15, 0.3, 'lamp', 0.11);
  }
  // Roof hatches with their hinges, the crane's trap in the floor, a ladder up to the cooler
  for (const [x, w] of [[-5.2, 1.5], [-1.6, 1.1]]) { d.box(x, 0, top - 0.02, w, 1.3, 0.09, 'tower'); d.box(x, 0, top + 0.065, w - 0.12, 1.18, 0.02, 'seam'); for (const y of [-0.4, 0.4]) d.box(x + w / 2, y, top + 0.02, 0.09, 0.14, 0.07, 'galv'); }
  d.box(-7, 0, -1.75, 2.2, 2.4, 0.05, 'seam'); d.box(-9.73, 0, -0.3, 0.03, 1.7, 1.7, 'seam'); for (let i = 0; i < 10; i++) d.box(-9.75, 0, -0.2 + i * 0.16, 0.05, 1.55, 0.08, 'steelw');
  bolts(g, Array.from({ length: 40 }, (_, i) => [2.02 * Math.cos(i * Math.PI / 20), 2.02 * Math.sin(i * Math.PI / 20), -2.32]), [0, 0, -1], 0.05);
  return [...body, ...meshed(g.p, 0)];
}

/* ── The tower ── one unit high; rings where its sections are bolted, finer ones at each plate's weld */
const taper = z => 2.7 - 0.95 * z ** 1.15;
function tower(level) {
  const segs = [64, 24, 8][level], cut = level === 2 ? [0, 1] : [0, 0.2, 0.45, 0.72, 1], parts = [];
  for (let i = 1; i < cut.length; i++) { const h = cut[i] - cut[i - 1], g = new T.CylinderGeometry(taper(cut[i]), taper(cut[i - 1]), h, segs, 1, true); g.rotateX(Math.PI / 2).translate(0, 0, (cut[i] + cut[i - 1]) / 2); parts.push([g, WHITE]); }
  if (level < 2) for (const z of cut.slice(1, -1)) parts.push([new T.CylinderGeometry(taper(z) + 0.03, taper(z) + 0.03, 0.0022, segs).rotateX(Math.PI / 2).translate(0, 0, z), [0.5, 0.53, 0.55]]);
  if (!level) for (let i = 1; i < 38; i++) { const z = i / 38; parts.push([new T.CylinderGeometry(taper(z) + 0.006, taper(z) + 0.006, 0.0004, segs, 1, true).rotateX(Math.PI / 2).translate(0, 0, z), [0.66, 0.68, 0.69]]); }
  return [painted(parts, 0.4)];
}
/* ── The foot ── the pedestal with its bolts, the door a metre up, and the stairs to it */
function foot(level) {
  const g = new Geo(), d = new Detail(g), R = 2.72;
  g.rev([0, 0, -1.4], [0, 0, 1], [[0, 4.6], [1.2, 3.75], [1.62, 3.7], [1.68, 3.6], [1.68, 0]], 'conc', level ? 24 : 48); g.rev([0, 0, 0.28], [0, 0, 1], [[0, 3.08], [0.1, 3.08], [0.1, 2.6]], 'steel', level ? 24 : 48);
  if (level) { g.box(R + 0.62, 0, 0.98, 1.3, 1.5, 0.08, 'galv'); g.box(R - 0.05, 0, 1.05, 0.16, 1.05, 2.3, 'tower'); g.ext([R + 1.25, 0, 0.55], [0, 1, 0], 1.1, [[0, 0.5], [0, 0.4], [1.25, -0.6], [1.35, -0.6]], 'galv', { u: [1, 0, 0] }); return meshed(g.p, 1); }
  boltCircle(g, [0, 0, 0.38], 2.96, 72, [0, 0, 1], 0.05); boltCircle(g, [0, 0, 0.28], 3.42, 48, [0, 0, 1], 0.045);
  // Door: a rounded frame proud of the shell, the leaf with its louvre, lock and signs
  g.ext([R - 0.16, 0, 2.2], [1, 0, 0], 0.24, rrect(1.24, 2.5, 0.42, 7), 'tower', { u: [0, 1, 0], holes: [rrect(1.02, 2.28, 0.34, 7).reverse()] }); g.ext([R - 0.1, 0, 2.2], [1, 0, 0], 0.1, rrect(1.02, 2.28, 0.34, 7), 'gel', { u: [0, 1, 0] });
  const F = face(g, [R, 0, 1.1], [1, 0, 0]); F.panel(0, 0.25, 0.62, 0.5, 0, 0.02, 'seam'); for (let i = 0; i < 7; i++) F.panel(0, 0.28 + i * 0.065, 0.54, 0.035, 0.02, 0.02, 'steelw'); F.panel(0.36, 1.05, 0.05, 0.2, 0, 0.05, 'steelw'); for (const z of [0.5, 1.75]) F.panel(-0.5, z, 0.06, 0.18, 0.02, 0.06, 'galv');
  placard(g, [R + 0.012, -0.12, 2.62], [1, 0, 0], 0.45, 0.3, 'hv'); placard(g, [R + 0.012, -0.12, 2.24], [1, 0, 0], 0.3, 0.2, 'keepout');
  d.box(R + 0.14, 0, 3.52, 0.26, 0.4, 0.07, 'steelw'); d.box(R + 0.16, 0, 3.49, 0.18, 0.3, 0.03, 'sign');
  // Landing and stairs: channel stringers, open grating treads, a rail each side with its kicking plate
  const lx = R + 0.05, L = 1.35, z = 1.05, w = 0.62, foot0 = lx + L, n = 5, run = 0.27;
  d.box(lx + L / 2, 0, z - 0.05, L, 2 * w, 0.05, 'cheq'); for (const s of [-1, 1]) {
    steel(g, [lx, s * w, z - 0.07], [foot0, s * w, z - 0.07], upn(0.14), [0, 0, 1], 'galv'); steel(g, [foot0 - 0.03, s * w, z - 0.07], [foot0 + n * run, s * w, 0.0], upn(0.16), [0, 0, 1], 'galv'); d.cyl(lx + L - 0.1, s * w, 0, 0.045, z - 0.1, 'galv');
    for (const h of [0.55, 1.08]) { g.tube([[lx + 0.05, s * w, z + h], [foot0, s * w, z + h], [foot0 + n * run, s * w, h + 0.02]], 0.022, 'rail'); } for (const [x, b] of [[lx + 0.05, z], [foot0, z], [foot0 + n * run, 0.02]]) d.cyl(x, s * w, b, 0.024, 1.08, 'rail'); d.box(lx + L / 2, s * w, z, L, 0.008, 0.12, 'rail');
  }
  for (let i = 1; i <= n - 1; i++) { const x = foot0 + (i - 0.5) * run, h = z - i * z / n; d.box(x, 0, h - 0.035, run + 0.03, 2 * w - 0.03, 0.035, 'cheq'); d.box(x + run / 2, 0, h - 0.04, 0.02, 2 * w - 0.03, 0.045, 'rail'); }
  g.box(foot0 + n * run + 0.45, 0, -0.35, 1.2, 1.7, 0.4, 'conc');
  // The cables' ducts and the earth tails into the ground
  for (const a of [2.2, 2.45, 2.7]) d.cylAx([3.3 * Math.cos(a), 3.3 * Math.sin(a), -0.2], [3.3 * Math.cos(a), 3.3 * Math.sin(a), 0.32], 0.09, 'duct'); for (const a of [0.7, 2.8, 4.9]) d.box(3.72 * Math.cos(a), 3.72 * Math.sin(a), -0.3, 0.05, 0.05, 0.55, 'cu', a);
  hatch(g, [3.3 * Math.cos(-0.9), 3.3 * Math.sin(-0.9), 0.4], [Math.cos(-0.9), Math.sin(-0.9), 0], 0.4, 0.5, 'paint');
  return meshed(g.p, 0);
}

let KIT = null;
// [near, across a field, far off], each { tower, foot, nacelle, rotor }: lists of { geometry, kind }
export const turbineKit = () => KIT || (KIT = [0, 1, 2].map(i => ({ tower: tower(i), foot: i > 1 ? [] : foot(i), nacelle: nacelle(i), rotor: rotor(i) })));
