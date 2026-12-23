/* Buildings and secondary equipment: the control and relay building, the bay marshalling kiosks
   and the standby diesel generator.

   The control building is drawn as a building, not a box: external walls (250 mm) on a raised
   floor slab (finished floor level +0.30 unless its reader raises it), internal partitions (150 mm), rooms laid out from its
   length and width the way a secondary design engineer would: battery room with its own outside
   door and ventilation (IEC 62485-2), LVAC and DC distribution room, relay and control room with
   rows of panels and an equipment double door, telecom room, and an entry with pantry and WC
   where the length allows. Doors open outward on the escape route (IEC 61936-1 7.5). Cables come
   in from the yard through the front wall (local -y, the doors' side) into a floor trench; in a
   switchgear building they leave from the trench under the panel row through the back wall. A flat roof sits
   behind a 600 mm parapet, or a pitched steel one over the walls.

   Plan symbols: a wall over a door or window head is left out of the plan (noPlan), so the plan
   reads as a floor plan cut at about 1.2 m; door swings are drawn in the plan only (planOnly).

   Each component is in a file of its own (control-building.js, marshalling-kiosk.js, diesel-generator.js); this file
   holds the pieces they share. */

import { Detail, face } from './detail.js';
import { Geo, def, r2, riser } from './common.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const XY = (ax, u, v) => ax === 'x' ? [u, v] : [v, u];

/* A straight wall along ax ('x' or 'y') whose centre line is at c across it, from a to b along
   it, t thick, z0 to z1. ops: openings { a, b, type: 'door' | 'win', head, sill, leaves, side,
   hinge, m } where side (+1 or -1) is the way a door opens across the wall, hinge ('a' or 'b')
   the jamb a single leaf hangs on and m what fills a window (glass, or a louvre). hinges: 3 hangs
   a leaf on three. skin draws the wall in 3D as one piece with its openings cut out, so no joint
   shows where there is none; the drawings keep the plain pieces, and a core inside it stops the walk. */
export function wallRun(g, ax, c, a, b, t, z0, z1, ops = [], zf = 0.3, { skin = false } = {}) {
  const bx = (u0, u1, zA, zB, m, th = t, off = 0) => {
    if (u1 - u0 < 0.005 || zB - zA < 0.005) return null;
    const [x, y] = XY(ax, (u0 + u1) / 2, c + off), [dx, dy] = XY(ax, u1 - u0, th);
    return g.box(x, y, zA, dx, dy, zB - zA, m);
  };
  // A piece of the wall itself
  const part = (u0, u1, zA, zB) => {
    const q = bx(u0, u1, zA, zB, 'bld');
    if (q && skin) { q.only2d = true; const k = bx(u0 + 0.02, u1 - 0.02, zA + 0.02, zB - 0.02, 'bld', 0.05); if (k) k.only3d = true; }
    return q;
  };
  if (skin) {
    const l = ops.slice().sort((p, q) => p.a - q.a), P = ax === 'x' ? [[0, c + t / 2, 0], [0, -1, 0], [1, 0, 0]] : [[c - t / 2, 0, 0], [1, 0, 0], [0, 1, 0]];
    g.ext(P[0], P[1], t, [[a, z0], ...l.filter(o => o.type !== 'win').flatMap(o => [[o.a, z0], [o.a, o.head], [o.b, o.head], [o.b, z0]]), [b, z0], [b, z1], [a, z1]], 'bld',
      { u: P[2], noWalk: true, holes: l.filter(o => o.type === 'win').map(o => [[o.a, o.sill], [o.b, o.sill], [o.b, o.head], [o.a, o.head]]) });
  }
  let u = a;
  for (const o of ops.slice().sort((p, q) => p.a - q.a)) {
    part(u, o.a, z0, z1);
    const d = new Detail(g), side = o.side || 1;
    const trim = (u, z, w, h, off, depth, m) =>
      d.box(...XY(ax, u, c + side * off), z, ...XY(ax, w, depth), h, m);
    const start = o.type === 'win' ? o.sill : zf;
    for (const x of [o.a, o.b]) trim(x, start, 0.06, o.head - start, 0, t + 0.02, 'roof');
    trim((o.a + o.b) / 2, o.head - 0.04, o.b - o.a, 0.06, 0, t + 0.02, 'roof');
    if (o.type === 'win') {
      trim((o.a + o.b) / 2, o.sill, o.b - o.a, 0.05, 0, 0.12, 'roof');
      if (!o.m) {
        trim((o.a + o.b) / 2, o.sill, 0.05, o.head - o.sill, 0, 0.105, 'roof');
        trim((o.a + o.b) / 2, o.head - 0.3, o.b - o.a, 0.04, 0, 0.105, 'roof');
      }
      part(o.a, o.b, z0, o.sill);
      bx(o.a, o.b, o.sill, o.head, o.m || 'glass', o.m ? t * 0.6 : 0.06);
      const hd = part(o.a, o.b, o.head, z1); if (hd) hd.noPlan = 1;
      const sl = bx(o.a - 0.05, o.b + 0.05, o.sill - 0.05, o.sill, 'conc', t + 0.08, (o.side || 1) * 0.04); if (sl) sl.noPlan = 1;
    } else {
      const hd = part(o.a, o.b, o.head, z1); if (hd) hd.noPlan = 1;
      const n = o.leaves || 1, w = (o.b - o.a) / n;
      for (let i = 0; i < n; i++) {
        const sign = i || o.hinge === 'b' ? -1 : 1, u = o.a + (i + 0.5) * w;
        const latch = u + sign * (w / 2 - 0.11);
        trim(latch, zf + 0.91, 0.068, 0.23, 0.035, 0.021, 'steelw');
        trim(latch - sign * 0.05, zf + 1.06, 0.165, 0.024, 0.067, 0.05, 'alu');
        trim(u, zf + 0.04, w - 0.08, 0.19, 0.03, 0.012, 'galv');
        for (const z of o.hinges === 3 ? [zf + 0.23, (zf + o.head) / 2 - 0.075, o.head - 0.36] : [zf + 0.23, o.head - 0.36]) trim(u - sign * (w / 2 - 0.046), z, 0.054, 0.15, 0.04, 0.04, 'galv');
        const lf = bx(o.a + i * w + 0.01, o.a + (i + 1) * w - 0.01, zf, o.head, 'door', 0.05); if (lf) lf.noPlan = 1;
      }
      swing(g, ax, c, t, o, zf);
    }
    u = o.b;
  }
  part(u, b, z0, z1);
}
// Vent blades on the exterior face, along local u. Keep the plan clear.
export function louvres(g, ax, u, v, z, width, height) {
  const n = Math.max(2, Math.round(height / 0.075));
  for (let i = 0; i < n; i++) {
    g.box(...XY(ax, u, v), z + (i + 0.36) * height / n,
      ...XY(ax, width * 0.94, 0.025), 0.28 * height / n, 'galv').noPlan = 1;
  }
}
// The plan symbol of a door: each leaf drawn open at 90 degrees and the arc its edge sweeps.
export function swing(g, ax, c, t, o, zf) {
  const n = o.leaves || 1, w = (o.b - o.a) / n, s = o.side || 1, z = zf + 0.02;
  const hinges = n === 2 ? [[o.a, 1], [o.b, -1]] : o.hinge === 'b' ? [[o.b, -1]] : [[o.a, 1]];
  for (const [hu, dir] of hinges) {
    const v0 = c + s * t / 2;
    const [x, y] = XY(ax, hu + dir * 0.025, v0 + s * w / 2), [dx, dy] = XY(ax, 0.05, w);
    g.box(x, y, z, dx, dy, 0.02, 'steelw').planOnly = 1;
    const pts = [];
    for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 * i / 10; pts.push([...XY(ax, hu + dir * w * Math.sin(a), v0 + s * w * Math.cos(a)), z + 0.02]); }
    g.tube(pts, 0.006, 'steelw').planOnly = 1;
  }
}
// A row of n cabinets along ax, centred on (u, v), each w wide and d deep.
export function cabRow(g, ax, u, v, n, w, d, h, z, m = 'cab') {
  for (let i = 0; i < n; i++) {
    const [x, y] = XY(ax, u + (i - (n - 1) / 2) * w, v), [dx, dy] = XY(ax, w - 0.02, d);
    g.box(x, y, z, dx, dy, h, m);
  }
}

/* One panel: a 2.2 m cubicle with its front door on the -v side (the side the operator faces).
   The door and the vertical gap line are 3D detail; in plan the line a third of the way back
   marks the front door and the cable gland plate (planOnly symbol line, as on a maker's GA). */
export function panel(g, ax, u, v, w, d, h, z, m = 'cab', front = -1) {
  const [x, y] = XY(ax, u, v), [dx, dy] = XY(ax, w - 0.02, d);
  g.box(x, y, z, dx, dy, h, m);
  const [fx, fy] = XY(ax, u, v + front * (d / 2 + 0.005)), [fdx, fdy] = XY(ax, w - 0.08, 0.01);
  g.box(fx, fy, z + 0.1, fdx, fdy, h - 0.25, 'door').noPlan = 1;
  const { panel: insert } = face(g, [fx, fy, z], XY(ax, 0, front));
  insert(0, h * 0.62, w * 0.6, 0.32, 0.005, 0.03, 'steelw');
  insert(0, h * 0.67, w * 0.43, 0.15, 0.035, 0.008, 'glass');
  insert(0, h * 0.85, w * 0.56, 0.066, 0.005, 0.012, 'sign');
  for (const s of [-1, 1]) insert(s * 0.055, h * 0.48, 0.045, 0.045, 0.005, 0.023, s < 0 ? 'indC' : 'indO');
  const a = XY(ax, u - w / 2 + 0.03, v + front * d * 0.3), b = XY(ax, u + w / 2 - 0.03, v + front * d * 0.3);
  g.tube([[a[0], a[1], z + h + 0.01], [b[0], b[1], z + h + 0.01]], 0.004, 'sym').planOnly = 1;
}
// A circle in plan (a fan, a stack): a thin symbol line.
export function circle(g, x, y, z, r) {
  const pts = []; for (let i = 0; i <= 16; i++) pts.push([x + r * Math.cos(Math.PI * 2 * i / 16), y + r * Math.sin(Math.PI * 2 * i / 16), z]);
  g.tube(pts, 0.005, 'sym').planOnly = 1;
}
