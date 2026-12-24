/* Small fittings in metres, kept off the arrangement drawings. Write into
   the parent's list so placement, ownership and switch motion apply to them. */
import { Geo, add, cross, norm } from '../geo.js';
import { signSize } from './signs.js';

export class Detail extends Geo {
  constructor(parent) { super(); this.p = parent.p; }
  add(q) { q.only3d = true; return super.add(q); }
}

const along = (p, a, d) => p.map((x, i) => x + (a[i] ?? 0) * d);
const up = [0, 0, 1];

// The axis points out from the face, including on inclined bushings. bolts() takes every head of
// a joint at once: one piece, however many there are.
export function bolts(g, pts, a = up, r = 0.014) { return new Detail(g).bolts(pts, a, r); }
export function bolt(g, p, a = up, r = 0.014) { return bolts(g, [p], a, r); }

export function boltCircle(g, p, radius, count = 6, a = up, r = 0.014) {
  const u = norm(cross(a, Math.abs(a[2]) > 0.9 ? [0, 1, 0] : up)), v = cross(a, u), pts = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) * 2 * Math.PI / count;
    pts.push(along(along(p, u, radius * Math.cos(t)), v, radius * Math.sin(t)));
  }
  return bolts(g, pts, a, r);
}

export function flangeDetail(g, x, y, z, r, h) {
  const d = new Detail(g), size = Math.min(0.015, r * 0.11);
  d.cyl(x, y, z + h * 0.42, r + 0.002, h * 0.16, 'steelw');
  boltCircle(g, [x, y, z + h], r - 1.45 * size, r > 0.15 ? 8 : 4, up, size);
}

export function stays(g, x, y, base, z, radius) {
  const d = new Detail(g);
  for (let i = 0; i < 3; i++) {
    const t = i * Math.PI * 2 / 3 + Math.PI / 6;
    d.cylAx([x, y, base], [x + radius * Math.cos(t), y + radius * Math.sin(t), z], 0.012, 'alu');
  }
}

// A vertical working face. Horizontal offsets run to the observer's right.
export function face(g, p, normal) {
  const d = new Detail(g), right = [-normal[1], normal[0], 0];
  const at = (u, z, depth) => add(along(along(p, right, u), normal, depth), [0, 0, z]);
  const panel = (u, z, w, h, depth, t, m) => {
    const [x, y, base] = at(u, z, depth + t / 2);
    return d.box(x, y, base, w, t, h, m, Math.atan2(right[1], right[0]));
  };
  return { at, panel };
}

// A crimped bezel with an enamel scale, ticks, pivot and pointer.
export function dial(g, p, normal, r) {
  const d = new Detail(g), { at } = face(g, p, normal);
  const disc = (a, b, radius, m) => d.cylAx(at(0, 0, a * r), at(0, 0, b * r), radius * r, m);
  disc(-0.25, 0.1, 1, 'steelw');
  disc(0.1, 0.16, 0.91, 'alu');
  disc(0.16, 0.18, 0.82, 'sign');
  const mark = (t, f) => at(r * f * Math.sin(t), r * f * Math.cos(t), r * 0.21);
  for (let i = -4; i <= 4; i++) d.cylAx(mark(i * 0.5, 0.57), mark(i * 0.5, 0.77), r * 0.035, i >= 3 ? 'indC' : 'steelw');
  d.cylAx(mark(-0.55, -0.2), mark(-0.55, 0.61), r * 0.048, 'rubber');
  disc(0.18, 0.3, 0.11, 'steelw');
}

// Weather seal, folded door, hinge barrels, latch and drain slots.
export function hatch(g, p, normal, w, h, m = 'paint') {
  const d = new Detail(g), { panel, at } = face(g, p, normal);
  panel(0, 0, w, h, 0, 0.009, 'steelw');
  panel(0, 0.01, w - 0.02, h - 0.02, 0.009, 0.018, m);
  for (const f of [0.14, 0.75]) {
    const [x, y, z] = at(-w * 0.48, h * f, 0.025);
    d.cyl(x, y, z, 0.012, h * 0.11, 'galv');
  }
  panel(w * 0.35, h * 0.4, 0.04, h * 0.21, 0.027, 0.012, 'steelw');
  panel(w * 0.35, h * 0.43, 0.022, h * 0.16, 0.039, 0.017, 'alu');
  for (let i = 0; i < 3; i++) panel(0, h * (0.12 + i * 0.05), w * 0.48, 0.009, 0.027, 0.005, 'steelw');
}

export function gland(g, x, y, z, r) {
  const d = new Detail(g);
  d.cyl(x, y, z - 1.1 * r, 1.65 * r, 1.1 * r, 'brass').hex = true;
  d.cyl(x, y, z - 2.2 * r, r * 1.2, r * 1.1, 'rubber', r * 1.48);
}

/* A sign or a rating plate: a printed face centred on centre, looking along normal. kind is what it
   says (plates.js draws it from the design: a danger sign, an operating label, the maker's rating
   plate). w by h is the room it has: a sign takes the largest standard size of its kind that fits
   (signs.js), so it keeps its proportions whatever the piece's size; a plate fills w by h. o.back
   (a material) puts a backing plate behind it, a little larger; anything else in o rides along
   to plates.js (a door sign's room, say). Gives the size it took. */
export function placard(g, centre, normal, w, h, kind, o = {}) {
  const d = new Detail(g), [sw, sh] = signSize(kind, w, h), yaw = Math.atan2(normal[0], -normal[1]);
  const { back, ...more } = o;
  if (back) {
    const e = Math.min(0.01, sw * 0.03), t = 0.004;
    d.box(centre[0] - normal[0] * t / 2, centre[1] - normal[1] * t / 2, centre[2] - sh / 2 - e, sw + 2 * e, t, sh + 2 * e, back, yaw);
  }
  const q = d.box(centre[0] + normal[0] * 0.001, centre[1] + normal[1] * 0.001, centre[2] - sh / 2, sw, 0.001, sh, 'sign', yaw);
  Object.assign(q, more, { plate: true, pic: kind });
  return { w: sw, h: sh, q };
}
