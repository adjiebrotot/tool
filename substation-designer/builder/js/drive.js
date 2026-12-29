/* Driving the walk's vehicles (view3d.js, figures.js): how each stands and turns, and what stops it.

   A vehicle rolls, it never slides: its rear axles' middle, the origin here, follows the way it
   points, and it turns by its front wheels' angle over its wheelbase. A trailer hangs on a pin over
   the tractor's origin and its own axles follow the pin in the same way, so it cuts inside a corner
   and swings the other way in reverse, as a real one does.
   What it can pass is read off the walk's grid (walk.js) under its whole outline: a kerb or a trench
   cover it drives over, a plinth, a wall, a support or a closed gate stops it, and so does anything
   that hangs lower than its roof. No three.js here: the audit runs it in Node. */

import { floorAt, leafFrom, leafEnd } from './walk.js';

/* Metres from the origin: f and b, the front and the back of the body; w, half its width; h, its
   height; L, to the front axle; r, the wheels' radius. t: the trailer, L from its pin back to its
   axles' middle, f and b its ends, h its height. v and fast, cruising and with Shift, rev backward,
   m/s; acc and brk, m/s2; lock, the front wheels' greatest angle, and turn, how fast they get there,
   rad. eye: the point the view turns round, z up and x ahead of the origin (behind it, along the
   trailer), and how far back the eye starts and how near it may come. */
export const DRIVE = {
  car: { f: 3.9, b: 0.8, w: 0.94, h: 1.8, L: 3.0, r: 0.36, v: 5.5, fast: 11, rev: 2.8, acc: 3, brk: 7, lock: 0.62, turn: 1.9, eye: { z: 1.35, x: 0.3, far: 9.5, near: 5 } },
  truck: { f: 9.73, b: 2.32, w: 1.25, h: 3.8, L: 8.425, r: 0.5, v: 4.2, fast: 8.4, rev: 2, acc: 1.7, brk: 5, lock: 0.8, turn: 1.3, eye: { z: 2.4, x: 1, far: 20.5, near: 11 } },
  ctruck: { f: 4.85, b: 1.42, w: 1.25, h: 3.16, L: 3.5, r: 0.5, v: 4.2, fast: 8.4, rev: 1.8, acc: 1.4, brk: 5, lock: 0.8, turn: 1.3, t: { L: 9.06, f: 0.95, b: 11.26, h: 1.5 }, eye: { z: 2.2, x: -4.5, far: 25, near: 12 } },
};
const CLIMB = 0.2;         // m: the highest edge its wheels ride over
const JACK = 1.4;          // rad: the most a trailer folds round its tractor
const SIDE = 3;            // m/s2: how hard it corners
const EDGE = 0.4;          // m: kept in from the edge of the land
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// The way a figure at this yaw points (-y at 0, as every model does)
export const ahead = yaw => [Math.sin(yaw), -Math.cos(yaw)];

// Is the ground clear under a rectangle: from b behind to f ahead of (x, y) along yaw, w to each side?
function clear(G, x, y, yaw, f, b, w, h, z) {
  const [c, s] = ahead(yaw), mx = x + c * (f - b) / 2, my = y + s * (f - b) / 2, a = (f + b) / 2, k = G.cell;
  const ex = Math.abs(a * c) + Math.abs(w * s), ey = Math.abs(a * s) + Math.abs(w * c);
  if (mx - ex < EDGE || my - ey < EDGE || mx + ex > G.W - EDGE || my + ey > G.D - EDGE) return false;
  const lim = (z + CLIMB) * 100, top = h * 100, feet = z * 100, i0 = Math.floor((mx - ex) / k), i1 = Math.floor((mx + ex) / k), j0 = Math.floor((my - ey) / k), j1 = Math.floor((my + ey) / k);
  for (let j = j0; j <= j1; j++) {
    const dy = (j + 0.5) * k - my;
    for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) * k - mx;
      if (Math.abs(dx * c + dy * s) > a || Math.abs(dy * c - dx * s) > w) continue;
      const n = j * G.nx + i;
      if (G.fl[n] > lim || G.ov[n] < Math.max(G.fl[n], feet) + top) return false;
    }
  }
  // A gate leaf where it hangs now, cut to the rectangle
  for (const L of G.leaves) {
    const p = leafFrom(L), q = leafEnd(L), at = v => [(v[0] - mx) * c + (v[1] - my) * s, (v[1] - my) * c - (v[0] - mx) * s], u = at(p), v = at(q);
    let t0 = 0, t1 = 1;
    for (const [n, m] of [[0, a], [1, w]]) {
      const d = v[n] - u[n];
      if (Math.abs(d) < 1e-9) { if (Math.abs(u[n]) > m) t1 = -1; continue; }
      const p0 = (-m - u[n]) / d, p1 = (m - u[n]) / d;
      t0 = Math.max(t0, Math.min(p0, p1)); t1 = Math.min(t1, Math.max(p0, p1));
    }
    if (t0 <= t1) return false;
  }
  return true;
}
/* Has the vehicle D room at (x, y), its origin, pointing yaw, its trailer at yaw t? */
export function fits(G, D, x, y, yaw, t = yaw, z = 0) {
  return clear(G, x, y, yaw, D.f, D.b, D.w, D.h, z) && (!D.t || clear(G, x, y, t, D.t.f, D.t.b, D.w, D.t.h, z));
}
/* The nearest place to (x, y) with room for D: on a road, along it, the way nearer to yaw, and
   failing one, anywhere out to far metres. [x, y, yaw], or null. roads: [{ x, y, hl, yaw }]. */
export function placeFor(G, D, x, y, yaw, roads = [], far = 45) {
  const back = D.t ? D.t.b : D.b, mid = (D.f - back) / 2, half = (D.f + back) / 2;
  const at = (px, py, a) => { const [c, s] = ahead(a); return [px - c * mid, py - s * mid, a]; }, ok = q => fits(G, D, q[0], q[1], q[2], q[2], floorAt(G, q[0], q[1]));
  const list = [];
  for (const r of roads) {
    const c = Math.cos(r.yaw || 0), s = Math.sin(r.yaw || 0), n = Math.max(0, r.hl - half);
    for (let u = -n; u <= n + 1e-6; u += Math.max(0.5, Math.min(2, n))) {
      const px = r.x + c * u, py = r.y + s * u, d = Math.hypot(px - x, py - y);
      if (d < 2 * far) for (const a of [Math.atan2(c, -s), Math.atan2(-c, s)]) list.push([d + 3 * Math.abs(wrap(a - yaw)), px, py, wrap(a)]);
    }
  }
  list.sort((p, q) => p[0] - q[0]);
  for (const [, px, py, a] of list) { const q = at(px, py, a); if (ok(q)) return q; }
  for (let r = 0; r <= far; r += 1) for (let k = 0, n = r ? Math.ceil(2 * Math.PI * r / 1.5) : 1; k < n; k++) {
    const a = 2 * Math.PI * k / n, px = x + r * Math.cos(a), py = y + r * Math.sin(a);
    for (let t = 0; t < 8; t++) { const q = at(px, py, wrap(yaw + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * Math.PI / 4)); if (ok(q)) return q; }
  }
  return null;
}

// A vehicle at rest: where it is, its trailer's yaw t, its speed v, its front wheels' angle st, its height and slope
export const parked = (x, y, yaw, z = 0) => ({ x, y, yaw, t: yaw, v: 0, st: 0, z, up: 0 });
/* Drive V on by dt seconds: go, 1 forward to -1 back; turn, 1 left to -1 right; fast. V is moved,
   and how far it rolled is returned. Standing in something (an edit put it there, a gate leaf swung
   onto it) it drives out freely. */
export function drive(G, D, V, go, turn, fast, dt) {
  // The wheels: less lock the faster it goes, so it never corners harder than it holds the road
  const lock = Math.min(D.lock, Math.atan(SIDE * D.L / Math.max(0.01, V.v * V.v))), want = turn * lock, m = D.turn * dt;
  V.st += Math.max(-m, Math.min(m, want - V.st));
  // The speed: the brakes against the way it rolls, its engine alone when nothing is asked
  const goal = go > 0 ? go * (fast ? D.fast : D.v) : go * D.rev, against = goal * V.v < 0, less = Math.abs(goal) < Math.abs(V.v);
  const a = (against || (go && less) ? D.brk : less ? D.brk * 0.45 : D.acc) * dt, to = against ? 0 : goal;
  V.v += Math.max(-a, Math.min(a, to - V.v));
  let left = V.v * dt, rolled = 0;
  const n = Math.max(1, Math.ceil(Math.abs(left) / 0.1)), d = left / n, stuck = !fits(G, D, V.x, V.y, V.yaw, V.t, V.z);
  if (d) for (let i = 0; i < n; i++) {
    let yaw = wrap(V.yaw + d * Math.tan(V.st) / D.L), t = yaw;
    if (D.t) {
      t = wrap(V.t + d / D.t.L * Math.sin(V.yaw - V.t));
      const fold = wrap(yaw - t);
      // Folded as far as it goes: forward the driver eases the lock and holds the turn there, back it stops
      if (Math.abs(fold) > JACK && Math.abs(fold) > Math.abs(wrap(V.yaw - V.t))) {
        if (d < 0) { V.v = 0; break; }
        yaw = wrap(t + Math.sign(fold) * JACK); V.st = Math.atan(wrap(yaw - V.yaw) * D.L / d);
      }
    }
    const [c, s] = ahead(V.yaw + wrap(yaw - V.yaw) / 2), x = V.x + c * d, y = V.y + s * d;
    if (!stuck && !fits(G, D, x, y, yaw, t, V.z)) { V.v = 0; break; }
    V.x = x; V.y = y; V.yaw = yaw; V.t = t; rolled += d;
  }
  // Its height and slope, from the ground under its axles
  const [c, s] = ahead(V.yaw), axle = u => { const q = D.w * 0.8, X = V.x + c * u, Y = V.y + s * u; return (floorAt(G, X - s * q, Y + c * q, 0.2) + floorAt(G, X + s * q, Y - c * q, 0.2)) / 2; };
  const zb = Math.min(axle(0), V.z + CLIMB), zf = Math.min(axle(D.L), V.z + CLIMB), e = Math.min(1, dt * 12);
  V.z += (zb - V.z) * e; V.up += (Math.atan2(zf - zb, D.L) - V.up) * e;
  return rolled;
}
