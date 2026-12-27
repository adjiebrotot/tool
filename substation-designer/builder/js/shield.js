/* Lightning shielding by the rolling sphere (IEEE 998, AS 1768 and the TNSP standards that follow
   them). A sphere of radius Rs rolls over the ground, the masts, the earthwires and the steel
   structures; a live conductor is shielded when the sphere cannot touch it without first touching
   an earthed object or the ground.

   A point P is exposed when some centre C = P + Rs·u keeps the sphere off the ground (C at least
   Rs up) and off every earthed object (each at least Rs from C). The test tries a fan of
   directions u over the upper half (and the lower half too for a point higher than Rs). No
   direction is more than ANG from one of the fan's, so a free centre the fan missed lies where
   the sphere was held off by less than Rs·ANG; round each such direction a branch and bound
   settles it to a centimetre (exposedAt). A study in a shielding program (CDEGS SESShield-3D or
   the like) still replaces it at detailed design.

   Earthed objects: lightning masts (a segment from the ground to the finial tip), the earthwires
   (tube prims in 'steelw'), the members of lattice structures, and the poles, peaks and box
   girders of tubular steel structures (up to 72.5 kV), each as its centre line, which errs on the
   safe side by the member's half width. Buildings are left out: their roofs carry an air terminal
   system of their own (IEC 62305). Live points: the busbar phases and the bays' overhead
   conductors, every couple of metres.

   The protected zone's surface (surface()) is what the views draw. Over a grid of columns, zf is
   the lowest a free centre can sit (Rs over bare ground, higher where an earthed object holds the
   sphere up); the surface at a point is the lowest underside of any sphere resting so within Rs
   of it. Below the surface nothing can be touched. */

const ANG = 0.1;   // no direction is further than this, in radians, from the fan's nearest (0.096 measured)

function fan(lower) {
  // About 380 directions over a half, in rings of elevation
  const out = [];
  for (let i = lower ? 1 : 0; i <= 14; i++) {
    const el = (Math.PI / 2) * (i / 14), n = i === 14 ? 1 : Math.max(6, Math.round(40 * Math.cos(el)));
    for (let k = 0; k < n; k++) {
      const az = 2 * Math.PI * (k + (i % 2) * 0.5) / n;
      out.push([Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), (lower ? -1 : 1) * Math.sin(el)]);
    }
  }
  return out;
}
const DIRS = fan(false), DIRS_ALL = DIRS.concat(fan(true));

/* The earthed objects of a laid-out design, as segments [a, b], each with its owner o
   (wire: the shield wire it is a piece of). */
const STEEL = new Set(['steel', 'galv']);
export function earthed(S) {
  const segs = [], masts = new Set(), put = (o, a, b, wire) => { const sg = [a, b]; sg.o = o; if (wire) sg.wire = wire; segs.push(sg); };
  for (const R of Object.values(S.items || {})) {
    if (R.item.type !== 'mast') continue;
    masts.add(R.item.id);
    put(R.item.id, [R.item.x, R.item.y, 0], [R.item.x, R.item.y, R.P.h]);
  }
  for (const p of S.prims || []) {
    if (p.L === 'tl') continue;   // the line's towers outside the fence (lines.js) shield the line, not the yard
    // (a shield wire, and the barbed wire on the earthed fence; not the small wires of a close view)
    if (p.k === 'tube' && p.m === 'steelw' && p.pts && (!p.only3d || p.L === 'site')) { for (let i = 0; i < p.pts.length - 1; i++) put(p.o, p.pts[i], p.pts[i + 1], p.L !== 'site' && p.pts.some(q => q[2] > 4) && p); continue; }
    // A mast is its axis to the finial tip, above; a building has its own air terminals
    if (masts.has(p.o) || p.L === 'bld') continue;
    if (p.k === 'lat' && p.p && p.q && Math.max(p.p[2], p.q[2]) > 4) put(p.o, p.p, p.q);
    else if (p.k === 'cyl' && STEEL.has(p.m) && p.r >= 0.08 && p.len >= 1.5) {
      // a tubular pole or its peak
      const q = [p.p[0] + p.a[0] * p.len, p.p[1] + p.a[1] * p.len, p.p[2] + p.a[2] * p.len];
      if (Math.max(p.p[2], q[2]) > 4) put(p.o, p.p, q);
    } else if (p.k === 'box' && STEEL.has(p.m) && p.c[2] + p.s[2] / 2 > 4) {
      // a box girder (or a box column): its centre line along its longest side
      const [sx, sy, sz] = p.s, L = Math.max(sx, sy, sz);
      if (L < 2) continue;
      const c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0);
      const u = sz === L ? [0, 0, 1] : sx === L ? [c, s, 0] : [-s, c, 0];
      put(p.o, [p.c[0] - u[0] * L / 2, p.c[1] - u[1] * L / 2, p.c[2] - u[2] * L / 2], [p.c[0] + u[0] * L / 2, p.c[1] + u[1] * L / 2, p.c[2] + u[2] * L / 2]);
    }
  }
  return segs;
}

/* The live runs to test: each busbar phase and each overhead conductor, with points every `step`
   metres along it, o the busbar or bay it belongs to and yard its switchyard. */
export function liveRuns(S, step = 2) {
  const runs = [];
  const along = (line, o, yard) => {
    const pts = [];
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.ceil(L / step));
      for (let j = 0; j < n; j++) { const t = j / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
    }
    if (line.length) pts.push(line[line.length - 1]);
    if (pts.length) runs.push({ o, yard, pts });
  };
  for (const yi of S.yards || []) for (const bus of yi.buses || []) for (const ph of bus.phases || []) along(ph, bus.id, yi.id);
  for (const b of S.bays || []) for (const cnd of b.conds || []) if (cnd.kind !== 'cable' && cnd.pts && cnd.pts.some(p => p[2] > 2)) along(cnd.pts, b.id, b.yardId);
  // A live conductor run by hand (conductors.js): each of its phases
  for (const R of Object.values(S.wires || {})) if ((R.P.kind === 'cond' || R.P.kind === 'tube')) for (const p of R.paths) along(p, R.item.id, R.item.yard || null);
  return runs;
}
/* The live points alone, in the same order */
export function livePoints(S, step = 2) { return liveRuns(S, step).flatMap(r => r.pts); }

/* The segments flattened for the inner loop: start, direction and 1/length², six numbers and one
   to a segment, so a distance is arithmetic with no arrays made. */
export function packSegs(segs) {
  const F = new Float64Array(segs.length * 7);
  segs.forEach((sg, i) => {
    const a = sg[0], b = sg[1], o = i * 7, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = dx * dx + dy * dy + dz * dz;
    F[o] = a[0]; F[o + 1] = a[1]; F[o + 2] = a[2]; F[o + 3] = dx; F[o + 4] = dy; F[o + 5] = dz; F[o + 6] = L > 0 ? 1 / L : 0;
  });
  return F;
}
function d2(F, o, x, y, z) {
  const ax = x - F[o], ay = y - F[o + 1], az = z - F[o + 2], dx = F[o + 3], dy = F[o + 4], dz = F[o + 5];
  let t = (dx * ax + dy * ay + dz * az) * F[o + 6];
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = ax - dx * t, ey = ay - dy * t, ez = az - dz * t;
  return ex * ex + ey * ey + ez * ez;
}

/* Can the sphere touch P? Gives back the centre it rests on, or null when P is shielded. segs is
   the list from earthed(), or the same packed once by packSegs() when many points are tested. */
export function exposedAt(P, Rs, segs) {
  const F = segs instanceof Float64Array ? segs : packSegs(segs);
  return rollAt(P, Rs, F, nearOf(P, Rs, F));
}
// Only objects within 2 Rs can touch a sphere that touches P
function nearOf(P, Rs, F) {
  const n = F.length / 7, R4 = 4 * Rs * Rs, near = [];
  for (let i = 0; i < n; i++) if (d2(F, i * 7, P[0], P[1], P[2]) < R4) near.push(i * 7);
  return near;
}
function rollAt(P, Rs, F, near) {
  // (an object a quarter of a percent inside the radius still lets the sphere by: a point exactly
  // on the protected zone's surface counts as exposed)
  const R2 = Rs * Rs * 0.995, Re = Math.sqrt(R2), zMin = Rs - P[2];
  // The last object that blocked a direction is tried first on the next, as neighbouring
  // directions are mostly blocked by it
  const dirs = zMin < 0 ? DIRS_ALL : DIRS, lim = -Rs * ANG;
  // The directions where the sphere came within Rs·ANG of free, by an upper bound on how far it
  // was held off (the object found first, not always the one holding it furthest)
  const cand = [];
  let last = -1;
  for (let k = 0; k < dirs.length; k++) {
    const u = dirs[k];
    let b;
    if (u[2] * Rs < zMin - 1e-6) b = u[2] * Rs - zMin;
    else {
      const cx = P[0] + u[0] * Rs, cy = P[1] + u[1] * Rs, cz = P[2] + u[2] * Rs;
      let dd = last >= 0 ? d2(F, last, cx, cy, cz) : R2;
      if (dd >= R2) {
        let hit = -1;
        for (let i = 0; i < near.length; i++) { const v = d2(F, near[i], cx, cy, cz); if (v < R2) { hit = near[i]; dd = v; break; } }
        if (hit < 0) return [cx, cy, cz];
        last = hit;
      }
      b = Math.sqrt(dd) - Re;
    }
    if (b >= lim) cand.push([b, u]);
  }
  if (!cand.length) return null;
  // Then each of them made sure of, by branch and bound: the directions within ANG of one are a
  // square on the plane touching the sphere of directions there, cut in four again and again. The
  // margin moves by no more than the centre does, so a square whose margin at its middle is under
  // minus the chord to its corners holds no free centre and is dropped; one whose margin is not
  // negative is a free centre. Squares stop at a centimetre of chord: what is still undecided
  // then is shielded to within it. The most hopeful candidates go first.
  cand.sort((p, q) => p[0] - q[0]);
  const stack = [];
  for (const [, u] of cand) stack.push(u, null, 0, 0, Math.tan(ANG));
  while (stack.length) {
    const h = stack.pop(), y = stack.pop(), x = stack.pop(), fr = stack.pop(), u = stack.pop();
    let w = u, r = Rs * ANG;
    if (fr) {
      const wx = u[0] + x * fr[0] + y * fr[3], wy = u[1] + x * fr[1] + y * fr[4], wz = u[2] + x * fr[2] + y * fr[5], l = Math.hypot(wx, wy, wz);
      w = [wx / l, wy / l, wz / l]; r = Rs * h * Math.SQRT2;
    }
    const cx = P[0] + w[0] * Rs, cy = P[1] + w[1] * Rs, cz = P[2] + w[2] * Rs;
    const m = margin(cx, cy, cz, Rs, Re, F, near, -r);
    if (m >= 0) return [cx, cy, cz];
    if (m < -r || (fr && r < LEAF)) continue;
    // (the four quarters, the most hopeful last onto the stack so it is looked at first)
    const f = fr || frame(u), q = (fr ? h : Math.tan(ANG)) / 2, x0 = fr ? x : 0, y0 = fr ? y : 0;
    for (const [sx, sy] of QUARTERS) stack.push(u, f, x0 + sx * q, y0 + sy * q, q);
  }
  return null;
}
const LEAF = 0.01, QUARTERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
// Two directions square to u and to each other: the plane its square of directions lies on
function frame(u) {
  const a = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let t = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]];
  const l = Math.hypot(t[0], t[1], t[2]); t = [t[0] / l, t[1] / l, t[2] / l];
  return [t[0], t[1], t[2], u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]];
}
/* How far the nearest earthed object or the ground stands outside a sphere centred at (x, y, z),
   none negative for a free centre; -Infinity as soon as it is plainly under thr. The object that
   puts it under goes to the front of near, as the next centre tried is mostly held off by it too. */
function margin(x, y, z, Rs, Re, F, near, thr) {
  let m = z - Rs + 1e-6;
  if (m < thr) return -Infinity;
  for (let i = 0; i < near.length; i++) {
    const o = near[i], v2 = d2(F, o, x, y, z);
    if (v2 >= (Re + m) * (Re + m)) continue;
    m = Math.sqrt(v2) - Re;
    if (m < thr) { if (i) { near[i] = near[0]; near[0] = o; } return -Infinity; }
  }
  return m;
}
/* The study of a laid-out design at radius Rs: every run with which of its points the sphere
   reaches (ex), the count, the exposed points, and the protected zone's surface on demand. Kept
   with the scene, so the checks and the views roll the sphere once per edit. */
const studies = new WeakMap();
/* A point's answer rests on its height, the radius and the objects near it, in their order, as
   they stand from it, and nothing else: the ground is level and the sphere rolls the same way
   anywhere along it. The answers of the study before are kept under those (to a micrometre), so
   an edit rolls the sphere again only at the points whose surroundings it changed, and a bay put
   in, which moves the bays after it along unchanged, leaves theirs as they were. */
let memo = new Map();
// Each segment's own shape (its height and its run), hashed once a study
function shapes(F) {
  const n = F.length / 7, H = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 7;
    let a = 0x811c9dc5;
    for (let j = 2; j < 6; j++) a = Math.imul(a ^ Math.round(F[o + j] * 1e6), 0x01000193);
    H[i] = a;
  }
  return H;
}
function pointKey(P, Rs, near, F, H) {
  let a = 0x811c9dc5, b = 0x9747b28c;
  const px = P[0], py = P[1];
  for (let i = 0; i < near.length; i++) {
    const o = near[i], h = H[o / 7], x = Math.round((F[o] - px) * 1e6), y = Math.round((F[o + 1] - py) * 1e6);
    a = Math.imul(a ^ h, 0x01000193); a = Math.imul(a ^ x, 0x01000193); a = Math.imul(a ^ y, 0x01000193);
    b = Math.imul(b ^ h, 0x5bd1e995); b ^= b >>> 13; b = Math.imul(b ^ x, 0x5bd1e995); b ^= b >>> 13; b = Math.imul(b ^ y, 0x5bd1e995); b ^= b >>> 13;
  }
  return Math.round(P[2] * 1e6) + ',' + Rs + '|' + near.length + ':' + (a >>> 0).toString(36) + ':' + (b >>> 0).toString(36);
}
export function study(S, Rs, step = 2) {
  let m = studies.get(S);
  if (!m) studies.set(S, m = new Map());
  const key = Rs + ':' + step;
  if (m.has(key)) return m.get(key);
  const segs = earthed(S), F = packSegs(segs), H = shapes(F), runs = liveRuns(S, step), exposed = [], seen = new Map();
  let n = 0;
  for (const r of runs) r.ex = r.pts.map(P => {
    n++;
    const near = nearOf(P, Rs, F), k = pointKey(P, Rs, near, F, H);
    let ex = seen.get(k);
    if (ex === undefined) ex = memo.get(k);
    if (ex === undefined) ex = !!rollAt(P, Rs, F, near);
    seen.set(k, ex);
    if (ex) exposed.push(P);
    return ex;
  });
  memo = seen;
  let surf = null;
  const st = { Rs, step, segs, runs, n, exposed, surface: () => surf || (surf = surface(segs, runs, Rs)) };
  m.set(key, st);
  return st;
}

/* The whole check: { n points tested, exposed [points], Rs }. */
export function rollingSphere(S, Rs, step = 2) {
  const s = study(S, Rs, step);
  return { n: s.n, exposed: s.exposed, Rs };
}

/* Where a segment's capsule of radius R (every point within R of it) crosses the vertical line
   at (x, y): [zlo, zhi], or null. The capsule is convex, so the crossing is one interval; its ends
   are the highest and lowest of z(t) ± √(R² − h(t)²) along the segment, h(t) the horizontal
   distance from the line to the segment's point t, found in closed form. */
const CZ = [0, 0];
function capsuleZ(F, o, x, y, R2) {
  const ax = F[o], ay = F[o + 1], az = F[o + 2], dx = F[o + 3], dy = F[o + 4], dz = F[o + 5];
  const A = dx * dx + dy * dy, B = (x - ax) * dx + (y - ay) * dy, C = (x - ax) * (x - ax) + (y - ay) * (y - ay);
  if (A < 1e-12) {
    if (C >= R2) return false;
    const s = Math.sqrt(R2 - C);
    CZ[0] = Math.min(az, az + dz) - s; CZ[1] = Math.max(az, az + dz) + s;
    return true;
  }
  const E = A * C - B * B, disc = A * R2 - E;
  if (disc <= 0) return false;
  const q = Math.sqrt(disc), lo = Math.max(0, (B - q) / A), hi = Math.min(1, (B + q) / A);
  if (lo > hi) return false;
  const u = Math.sqrt(dz * dz * disc / (A + dz * dz)) * (dz < 0 ? -1 : 1);
  const tH = Math.min(hi, Math.max(lo, (B + u) / A)), tL = Math.min(hi, Math.max(lo, (B - u) / A));
  const sH = R2 - (A * tH * tH - 2 * B * tH + C), sL = R2 - (A * tL * tL - 2 * B * tL + C);
  CZ[0] = az + tL * dz - (sL > 0 ? Math.sqrt(sL) : 0); CZ[1] = az + tH * dz + (sH > 0 ? Math.sqrt(sH) : 0);
  return true;
}

/* The protected zone's surface over a grid: { x0, y0, g (cell, m), nx, ny, zf, h, hmax, at(x, y) }.
   h is the surface's height at each node, 0 where the sphere reaches the ground. */
function surface(segs, runs, Rs) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = p => { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; };
  for (const s of segs) { grow(s[0]); grow(s[1]); }
  for (const r of runs) for (const p of r.pts) grow(p);
  if (!isFinite(x0)) return null;
  // Rs all round: past it no object holds the sphere up, and the surface is down on the ground
  x0 -= Rs; y0 -= Rs; x1 += Rs; y1 += Rs;
  const g = Math.max(1, Rs / 24, Math.sqrt((x1 - x0) * (y1 - y0) / 90000));
  const nx = Math.ceil((x1 - x0) / g) + 1, ny = Math.ceil((y1 - y0) / g) + 1, F = packSegs(segs), R2 = Rs * Rs;
  // (an object holds the sphere off by the radius less the quarter percent the point test allows)
  const Re2 = R2 * 0.995;
  // Each segment in the bins its capsule's plan reaches
  const BS = Math.max(4, Rs / 3), bnx = Math.ceil((x1 - x0) / BS) + 1, bny = Math.ceil((y1 - y0) / BS) + 1, bins = Array.from({ length: bnx * bny }, () => []);
  segs.forEach((s, i) => {
    const i0 = Math.max(0, Math.floor((Math.min(s[0][0], s[1][0]) - Rs - x0) / BS)), i1 = Math.min(bnx - 1, Math.floor((Math.max(s[0][0], s[1][0]) + Rs - x0) / BS));
    const j0 = Math.max(0, Math.floor((Math.min(s[0][1], s[1][1]) - Rs - y0) / BS)), j1 = Math.min(bny - 1, Math.floor((Math.max(s[0][1], s[1][1]) + Rs - y0) / BS));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) bins[j * bnx + k].push(i * 7);
  });
  // zf: the lowest free centre over a column, stepping up past every capsule it starts inside;
  // act: what holds the sphere there (a segment, or -1 for the ground)
  let LO = new Float64Array(64), HI = new Float64Array(64), WHO = new Int32Array(64), act = -1;
  const column = (x, y) => {
    const bin = bins[Math.min(bny - 1, Math.max(0, Math.floor((y - y0) / BS))) * bnx + Math.min(bnx - 1, Math.max(0, Math.floor((x - x0) / BS)))];
    let n = 0;
    for (const o of bin) {
      if (!capsuleZ(F, o, x, y, Re2) || CZ[1] <= Rs) continue;
      if (n === LO.length) { const l = new Float64Array(2 * n), h = new Float64Array(2 * n), w = new Int32Array(2 * n); l.set(LO); h.set(HI); w.set(WHO); LO = l; HI = h; WHO = w; }
      // (kept in order of their lower ends)
      let k = n++;
      while (k > 0 && LO[k - 1] > CZ[0]) { LO[k] = LO[k - 1]; HI[k] = HI[k - 1]; WHO[k] = WHO[k - 1]; k--; }
      LO[k] = CZ[0]; HI[k] = CZ[1]; WHO[k] = o;
    }
    let z = Rs;
    act = -1;
    for (let k = 0; k < n; k++) { if (LO[k] > z) break; if (HI[k] > z) { z = HI[k]; act = WHO[k]; } }
    return z;
  };
  const zf = new Float32Array(nx * ny), ac = new Int32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { zf[j * nx + i] = column(x0 + i * g, y0 + j * g); ac[j * nx + i] = act; }
  // Where what holds the sphere changes between two nodes (it comes off the ground onto an object,
  // or rolls from one object onto another), the lowest centres lie on that crease, mostly between
  // the nodes. It is found on each grid edge by halving (to g/1000) where the two tops cross, and
  // the free centre there kept as an extra one, on the lower side of a step
  const top = (o, x, y) => o < 0 ? Rs : capsuleZ(F, o, x, y, Re2) ? CZ[1] : -Infinity;
  const ex = [];
  const crease = (xa, ya, xb, yb, A, B) => {
    let lo = 0, hi = 1;
    for (let k = 0; k < 10; k++) {
      const t = (lo + hi) / 2, x = xa + (xb - xa) * t, y = ya + (yb - ya) * t;
      if (top(A, x, y) >= top(B, x, y)) lo = t; else hi = t;
    }
    const xl = xa + (xb - xa) * lo, yl = ya + (yb - ya) * lo, xh = xa + (xb - xa) * hi, yh = ya + (yb - ya) * hi, zl = column(xl, yl), zh = column(xh, yh);
    if (zl <= zh) ex.push(xl, yl, zl); else ex.push(xh, yh, zh);
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const p = j * nx + i, x = x0 + i * g, y = y0 + j * g;
    if (i + 1 < nx && ac[p] !== ac[p + 1]) crease(x, y, x + g, y, ac[p], ac[p + 1]);
    if (j + 1 < ny && ac[p] !== ac[p + nx]) crease(x, y, x, y + g, ac[p], ac[p + nx]);
  }
  // h: the lowest underside of the spheres resting within Rs, over a grid padded by Rs of bare
  // ground (a centre there sits at Rs)
  const kr = Math.ceil(Rs / g), pw = nx + 2 * kr, ph = ny + 2 * kr, zp = new Float32Array(pw * ph).fill(Rs);
  for (let j = 0; j < ny; j++) zp.set(zf.subarray(j * nx, (j + 1) * nx), (j + kr) * pw + kr);
  // (nearest first: every centre sits at Rs or higher, so once the lowest found is under what the
  // next ring could give over bare ground, no farther centre can go lower)
  const ker = [];
  for (let dj = -kr; dj <= kr; dj++) for (let di = -kr; di <= kr; di++) {
    const r2 = (di * di + dj * dj) * g * g;
    if (r2 < R2) ker.push([r2, dj * pw + di]);
  }
  ker.sort((a, b) => a[0] - b[0]);
  const nk = ker.length, OFF = Int32Array.from(ker, q => q[1]), KK = Float32Array.from(ker, q => Math.sqrt(R2 - q[0])), FL = Float32Array.from(KK, k => Rs - k);
  const h = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const p = j * nx + i;
    if (zf[p] <= Rs + 1e-4) continue;
    const base = (j + kr) * pw + i + kr;
    let m = Infinity;
    for (let k = 0; k < nk; k++) { if (m <= FL[k]) break; const v = zp[base + OFF[k]] - KK[k]; if (v < m) m = v; }
    if (m > 0) h[p] = m;
  }
  // and the crease centres, each lowering the nodes within Rs of it
  for (let e = 0; e < ex.length; e += 3) {
    const ex0 = ex[e], ey0 = ex[e + 1], ez = ex[e + 2];
    const ia = Math.max(0, Math.ceil((ex0 - Rs - x0) / g)), ib = Math.min(nx - 1, Math.floor((ex0 + Rs - x0) / g));
    const ja = Math.max(0, Math.ceil((ey0 - Rs - y0) / g)), jb = Math.min(ny - 1, Math.floor((ey0 + Rs - y0) / g));
    for (let j = ja; j <= jb; j++) {
      const yy = y0 + j * g - ey0;
      for (let i = ia; i <= ib; i++) {
        const p = j * nx + i;
        if (!(h[p] > 0)) continue;
        const xx = x0 + i * g - ex0, r2 = xx * xx + yy * yy;
        if (r2 >= R2) continue;
        const v = ez - Math.sqrt(R2 - r2);
        if (v < h[p]) h[p] = v > 0 ? v : 0;
      }
    }
  }
  let hmax = 0;
  for (let p = 0; p < h.length; p++) if (h[p] > hmax) hmax = h[p];
  // The crease centres by square of side Rs, for at()
  const eb = new Map();
  for (let e = 0; e < ex.length; e += 3) { const k = Math.floor((ex[e] - x0) / Rs) + ',' + Math.floor((ex[e + 1] - y0) / Rs); if (!eb.has(k)) eb.set(k, []); eb.get(k).push(e); }
  // The surface at any point, from the same free centres (a profile drawn finer than the grid)
  const at = (x, y) => {
    const ia = Math.ceil((x - Rs - x0) / g), ib = Math.floor((x + Rs - x0) / g), ja = Math.ceil((y - Rs - y0) / g), jb = Math.floor((y + Rs - y0) / g);
    let m = Infinity;
    for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) {
      const xx = x0 + i * g - x, yy = y0 + j * g - y, r2 = xx * xx + yy * yy;
      if (r2 >= R2) continue;
      const z = (i >= 0 && i < nx && j >= 0 && j < ny ? zf[j * nx + i] : Rs) - Math.sqrt(R2 - r2);
      if (z < m) m = z;
    }
    const bi = Math.floor((x - x0) / Rs), bj = Math.floor((y - y0) / Rs);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) for (const e of eb.get((bi + di) + ',' + (bj + dj)) || []) {
      const xx = ex[e] - x, yy = ex[e + 1] - y, r2 = xx * xx + yy * yy;
      if (r2 < R2) { const z = ex[e + 2] - Math.sqrt(R2 - r2); if (z < m) m = z; }
    }
    return m > 0 ? m : 0;
  };
  return { x0, y0, g, nx, ny, zf, h, hmax, at };
}

/* Lines of equal height on the surface (marching squares), as polylines of [x, y]; closed ones
   end on their first point. */
export function contour(sf, level) {
  const { nx, ny, h, x0, y0, g } = sf, segs = [];
  const v = (i, j) => h[j * nx + i];
  // Each crossing named by its edge: horizontal edge (i, j)-(i+1, j) is 2·id, vertical is 2·id+1
  const pt = new Map();
  const cross = (i, j, vert) => {
    const key = 2 * (j * nx + i) + (vert ? 1 : 0);
    if (!pt.has(key)) {
      const a = v(i, j), b = vert ? v(i, j + 1) : v(i + 1, j), t = (level - a) / (b - a);
      pt.set(key, vert ? [x0 + i * g, y0 + (j + t) * g] : [x0 + (i + t) * g, y0 + j * g]);
    }
    return key;
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = v(i, j) >= level, b = v(i + 1, j) >= level, c = v(i + 1, j + 1) >= level, d = v(i, j + 1) >= level;
    const idx = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
    if (idx === 0 || idx === 15) continue;
    const S = () => cross(i, j, false), E = () => cross(i + 1, j, true), N = () => cross(i, j + 1, false), W = () => cross(i, j, true);
    const mid = (v(i, j) + v(i + 1, j) + v(i + 1, j + 1) + v(i, j + 1)) / 4 >= level;
    switch (idx) {
      case 1: case 14: segs.push([W(), S()]); break;
      case 2: case 13: segs.push([S(), E()]); break;
      case 3: case 12: segs.push([W(), E()]); break;
      case 4: case 11: segs.push([E(), N()]); break;
      case 6: case 9: segs.push([S(), N()]); break;
      case 7: case 8: segs.push([W(), N()]); break;
      case 5: if (mid) { segs.push([W(), N()]); segs.push([S(), E()]); } else { segs.push([W(), S()]); segs.push([E(), N()]); } break;
      case 10: if (mid) { segs.push([W(), S()]); segs.push([E(), N()]); } else { segs.push([W(), N()]); segs.push([S(), E()]); } break;
    }
  }
  // Joined end to end
  const ends = new Map();
  segs.forEach((s, k) => { for (const e of s) { if (!ends.has(e)) ends.set(e, []); ends.get(e).push(k); } });
  const used = new Uint8Array(segs.length), out = [];
  for (let k = 0; k < segs.length; k++) {
    if (used[k]) continue;
    used[k] = 1;
    const line = [segs[k][0], segs[k][1]];
    for (const dir of [1, 0]) {
      for (;;) {
        const e = dir ? line[line.length - 1] : line[0], nxt = (ends.get(e) || []).find(q => !used[q]);
        if (nxt == null) break;
        used[nxt] = 1;
        const o = segs[nxt][0] === e ? segs[nxt][1] : segs[nxt][0];
        if (dir) line.push(o); else line.unshift(o);
      }
    }
    out.push(line.map(e => pt.get(e)));
  }
  return out;
}

/* The heights a plan and the 3D view mark the zone at: each outdoor switchyard's highest live
   point (busbar or conductor), to the 0.1 m above, those within half a metre of a higher one left
   to it. The zone inside that line keeps the sphere off everything up to that height. */
export function zoneLevels(S, st) {
  const top = new Map();
  for (const r of st.runs) {
    const z = Math.max(...r.pts.map(p => p[2]));
    if (!top.has(r.yard) || z > top.get(r.yard)) top.set(r.yard, z);
  }
  const hs = [...top.values()].map(z => Math.ceil(z * 10 - 1e-6) / 10).sort((a, b) => b - a), out = [];
  for (const z of hs) if (!out.some(q => q - z < 0.5)) out.push(z);
  return out;
}
