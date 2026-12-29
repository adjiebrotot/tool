/* Walking the yard: what stands where, for the figure that walks the 3D model (view3d.js).

   One pass over the scene's primitives fills a grid of square cells over the land (a quarter of
   a metre, coarser on a very large site) with three figures per cell, so a step asks a handful
   of cells and never the meshes:

     fl   the top of what stands on the ground there (cm): a road or a trench cover is about 0,
          a plinth 0.2 m, a wall or a support column its height. The figure steps onto anything
          up to STEP above its feet and is stopped by anything taller.
     ov   the underside of what hangs over the cell (cm): a breaker's mechanism box on its frame,
          a door's lintel, a roof. The figure walks under it only with HEAD of room.
     occ  the top of what is solid enough to hide the figure from the eye (0.25 m steps): walls,
          tanks, cabinets, not a lattice or a fence. The eye stops in front of it.

   A part whose underside is below SPLIT stands on the ground; above it, it is overhead. A long
   or leaning member (a column, a lattice leg, a strut) is cut into short pieces so each piece
   counts where it is. Anything wholly above OVH_MAX can never touch a walking head and is left
   out, which leaves out most of a yard (conductors, busbars, gantry beams, insulators).
   Building doors are cut back open, so the figure can walk in (their leaves are drawn shut).
   The gates' leaves are not in the grid: they swing or slide (the walk opens them), so each is a
   segment from its hinge at its place of the moment, tested on its own (G.leaves, f open 0 to 1).

   The same pass gives each piece of equipment and each plant item its box, in its own frame
   (along and across it, as the bay or the item is turned), for the name card, the focus and
   the size the walk shows. No three.js here: the audit runs it in Node. */

const STEP = 0.4;          // m: the highest the figure steps up
const HEAD = 1.9;          // m: the room it needs over its floor (1.76 m and a helmet)
const SPLIT = 1.0;         // m: a part with its underside below this stands on the ground
const OVH_MAX = 4.1;       // m: a part with its underside above this is over the roof of a truck, and out of reach
const PIECE = 0.5;         // m: a long member is counted in pieces this long
const NONE = 65535;
export const WALK = { STEP, HEAD, R: 0.26, NONE };

// Tubes that are wires or cables: overhead, in a trench or too thin to stop anyone
const WIRE = new Set(['cond', 'cable', 'steelw', 'cu', 'duct']);
// See-through: never hides the figure
const CLEAR = new Set(['fence', 'chain', 'weld', 'weldf', 'glass', 'gate']);
// Items walked on or under, not shown as a thing to look at
const FLAT = new Set(['road', 'trench', 'duct']);

/* The grid for scene S (layout.js). Returns { cell, nx, ny, W, D, fl, ov, occ, owners }. */
export function walkGrid(S) {
  const st = S.site || {}, W = Math.max(4, +st.W || 0), D = Math.max(4, +st.D || 0);
  const cell = Math.max(0.25, Math.sqrt(W * D / 1.2e6));
  const nx = Math.ceil(W / cell), ny = Math.ceil(D / cell), n = nx * ny, h = cell / 2;
  const fl = new Uint16Array(n), ov = new Uint16Array(n).fill(NONE), occ = new Uint8Array(n);
  const cm = z => Math.max(0, Math.min(NONE - 1, Math.round(z * 100)));

  // What a cell is marked with: the rasterisers below call mark(k) for each cell a shape touches
  let mode = 0, val = 0, head = 0;
  const mark = k => {
    if (mode === 0) { if (fl[k] < val) fl[k] = val; }
    else if (mode === 1) { if (ov[k] > val) ov[k] = val; }
    else if (mode === 2) { if (occ[k] < val) occ[k] = val; }
    else { fl[k] = val; if (ov[k] < head) ov[k] = head; }   // 3: a doorway, its sill and its head
  };
  const cols = (x0, x1) => [Math.max(0, Math.floor(x0 / cell)), Math.min(nx - 1, Math.floor(x1 / cell))];
  const rows = (y0, y1) => [Math.max(0, Math.floor(y0 / cell)), Math.min(ny - 1, Math.floor(y1 / cell))];
  // An oriented rectangle: centre (x, y), half a along (c, s), half b across. Every cell it touches.
  function rect(x, y, a, b, c, s) {
    const ex = Math.abs(a * c) + Math.abs(b * s), ey = Math.abs(a * s) + Math.abs(b * c);
    const [i0, i1] = cols(x - ex, x + ex), [j0, j1] = rows(y - ey, y + ey);
    const p = h * (Math.abs(c) + Math.abs(s));   // half a cell, measured along either side of the rectangle
    for (let j = j0; j <= j1; j++) {
      const dy = (j + 0.5) * cell - y;
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * cell - x;
        if (Math.abs(dx * c + dy * s) <= a + p && Math.abs(dy * c - dx * s) <= b + p) mark(j * nx + i);
      }
    }
  }
  // A capsule: the segment (x0, y0)-(x1, y1) widened by r
  function capsule(x0, y0, x1, y1, r) {
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy;
    const [i0, i1] = cols(Math.min(x0, x1) - r, Math.max(x0, x1) + r), [j0, j1] = rows(Math.min(y0, y1) - r, Math.max(y0, y1) + r);
    const L = Math.sqrt(L2), reach = r + (L > 1e-6 ? h * (Math.abs(dx) + Math.abs(dy)) / L : h * Math.SQRT2);
    for (let j = j0; j <= j1; j++) {
      const py = (j + 0.5) * cell;
      for (let i = i0; i <= i1; i++) {
        const px = (i + 0.5) * cell;
        let t = L2 > 1e-12 ? ((px - x0) * dx + (py - y0) * dy) / L2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        if (Math.hypot(px - x0 - dx * t, py - y0 - dy * t) <= reach) mark(j * nx + i);
      }
    }
  }
  // A polygon: every cell whose middle is inside it (a slab: a road, a floor)
  function poly(pg) {
    let y0 = Infinity, y1 = -Infinity;
    for (const p of pg) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    const [j0, j1] = rows(y0, y1), xs = [];
    for (let j = j0; j <= j1; j++) {
      const yc = (j + 0.5) * cell;
      xs.length = 0;
      for (let k = 0; k < pg.length; k++) {
        const a = pg[k], b = pg[(k + 1) % pg.length];
        if ((a[1] <= yc) !== (b[1] <= yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil(xs[k] / cell - 0.5)), i1 = Math.min(nx - 1, Math.floor(xs[k + 1] / cell - 0.5));
        for (let i = i0; i <= i1; i++) mark(j * nx + i);
      }
    }
  }
  // A part from zb to zt, its footprint drawn by shape(): a floor or obstacle, or overhead
  function put(zb, zt, shape) {
    if (zt <= 0.02 || zb >= OVH_MAX) return;
    if (zb < SPLIT) { mode = 0; val = cm(zt); } else { mode = 1; val = cm(zb); }
    shape();
  }
  // A member from p to q, rA and rB its half widths at each end, cut into pieces; vz how much of
  // the half width it stands up and down from its axis (0 for an upright, 1 for a level one)
  function member(p, q, rA, rB, vz) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    if (Math.min(p[2], q[2]) - Math.max(rA, rB) * vz >= OVH_MAX) return;
    const m = Math.max(1, Math.ceil(L / PIECE));
    for (let k = 0; k < m; k++) {
      const t0 = k / m, t1 = (k + 1) / m;
      const ax = p[0] + (q[0] - p[0]) * t0, ay = p[1] + (q[1] - p[1]) * t0, az = p[2] + (q[2] - p[2]) * t0;
      const bx = p[0] + (q[0] - p[0]) * t1, by = p[1] + (q[1] - p[1]) * t1, bz = p[2] + (q[2] - p[2]) * t1;
      const r = Math.max(rA + (rB - rA) * t0, rA + (rB - rA) * t1);
      put(Math.min(az, bz) - r * vz, Math.max(az, bz) + r * vz, () => capsule(ax, ay, bx, by, r));
    }
  }
  const tilt = a => Math.sqrt(Math.max(0, 1 - a[2] * a[2]));

  /* Each piece of equipment and plant item: its frame, and the box it fills in that frame */
  const owners = new Map();
  for (const id of Object.keys(S.els || {})) {
    const R = S.els[id], yaw = R.F ? R.F.yaw || 0 : 0;
    owners.set(id, { o: id, kind: 'el', type: R.el.type, c: Math.cos(yaw), s: Math.sin(yaw), u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity, z0: Infinity, z1: -Infinity });
  }
  for (const id of Object.keys(S.items || {})) {
    const R = S.items[id];
    if (FLAT.has(R.item.type)) continue;
    const yaw = R.yaw || 0;
    owners.set(id, { o: id, kind: 'item', type: R.item.type, c: Math.cos(yaw), s: Math.sin(yaw), u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity, z0: Infinity, z1: -Infinity });
  }
  // Grow owner w's box by the point (x, y, z), padded rh across and rz up and down
  const grow = (w, x, y, z, rh, rz) => {
    const u = x * w.c + y * w.s, v = y * w.c - x * w.s;
    if (u - rh < w.u0) w.u0 = u - rh; if (u + rh > w.u1) w.u1 = u + rh;
    if (v - rh < w.v0) w.v0 = v - rh; if (v + rh > w.v1) w.v1 = v + rh;
    if (z - rz < w.z0) w.z0 = z - rz; if (z + rz > w.z1) w.z1 = z + rz;
  };
  const latR = q => Math.max(q.w || 0, q.w2 || 0, q.h || 0, q.h2 || 0) * 0.71;

  const doors = [];
  for (const q of S.prims) {
    if (q.planOnly || q.only2d || q.leaf != null || q.noWalk) continue;   // noWalk: a broad sloping shape a bar round its axis would misread
    const w = q.o != null ? owners.get(q.o) : null;
    if (q.k === 'box') {
      const zb = q.c[2] - q.s[2] / 2, zt = q.c[2] + q.s[2] / 2, c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), a = q.s[0] / 2, b = q.s[1] / 2;
      if (zt <= 0.02) continue;
      put(zb, zt, () => rect(q.c[0], q.c[1], a, b, c, s));
      if (zb < 2.2 && !CLEAR.has(q.m) && q.m !== 'door' && q.s[2] > 0.5 && Math.max(a, b) > 0.15) { mode = 2; val = Math.min(255, Math.ceil(zt / 0.25)); rect(q.c[0], q.c[1], a, b, c, s); }
      // A door leaf in a wall (wallRun, parts/buildings.js): 50 mm thick, a person's height
      const th = Math.min(q.s[0], q.s[1]);
      if (q.m === 'door' && q.s[2] >= 1.8 && th > 0.035 && th < 0.065 && Math.max(q.s[0], q.s[1]) >= 0.5) doors.push(q);
      if (w) for (const sx of [-1, 1]) for (const sy of [-1, 1]) grow(w, q.c[0] + sx * a * c - sy * b * s, q.c[1] + sx * a * s + sy * b * c, q.c[2], 0, q.s[2] / 2);
    } else if (q.k === 'cyl' || q.k === 'ins') {
      const r = Math.max(q.r, q.r2 == null ? 0 : q.r2), e = [q.p[0] + q.a[0] * q.len, q.p[1] + q.a[1] * q.len, q.p[2] + q.a[2] * q.len];
      if (Math.max(q.p[2], e[2]) + r <= 0.02) continue;
      member(q.p, e, r, r, tilt(q.a));
      if (q.k === 'cyl' && r >= 0.2 && Math.min(q.p[2], e[2]) < 2.2 && Math.abs(q.a[2]) > 0.9) { mode = 2; val = Math.min(255, Math.ceil(Math.max(q.p[2], e[2]) / 0.25)); capsule(q.p[0], q.p[1], e[0], e[1], r); }
      if (w) { const rz = r * tilt(q.a); grow(w, q.p[0], q.p[1], q.p[2], r, rz); grow(w, e[0], e[1], e[2], r, rz); }
    } else if (q.k === 'ring' && q.a && Math.abs(q.a[2]) < 0.9) {
      // Standing on edge (a fan's guard): as wide as the ring one way, as thick as its wire the other
      const h = Math.hypot(q.a[0], q.a[1]), dx = -q.a[1] / h * q.R, dy = q.a[0] / h * q.R;
      put(q.c[2] - q.R, q.c[2] + q.R, () => capsule(q.c[0] - dx, q.c[1] - dy, q.c[0] + dx, q.c[1] + dy, q.r));
      if (w) for (const s of [-1, 1]) grow(w, q.c[0] + s * dx, q.c[1] + s * dy, q.c[2], q.r, q.R);
    } else if (q.k === 'ext') {
      // A section or a plate: the bar its outline sweeps
      let R = 0;
      for (const v of q.pg) R = Math.max(R, Math.hypot(v[0], v[1]));
      const e = q.p.map((v, i) => v + q.a[i] * q.len);
      member(q.p, e, R, R, tilt(q.a));
      if (w) { const rz = R * tilt(q.a); grow(w, q.p[0], q.p[1], q.p[2], R, rz); grow(w, e[0], e[1], e[2], R, rz); }
    } else if (q.k === 'rev') {
      const z = q.prof.map(v => v[0]), r = Math.max(...q.prof.map(v => v[1])), at = t => q.p.map((v, i) => v + q.a[i] * t);
      member(at(Math.min(...z)), at(Math.max(...z)), r, r, tilt(q.a));
      if (w) for (const v of q.prof) { const e = at(v[0]); grow(w, e[0], e[1], e[2], v[1], v[1] * tilt(q.a)); }
    } else if (q.k === 'ring' || q.k === 'sph') {
      const R = q.k === 'ring' ? q.R + q.r : q.r;
      put(q.c[2] - q.r, q.c[2] + q.r, () => capsule(q.c[0], q.c[1], q.c[0], q.c[1], R));
      if (w) grow(w, q.c[0], q.c[1], q.c[2], R, q.r);
    } else if (q.k === 'lat') {
      const d = [q.q[0] - q.p[0], q.q[1] - q.p[1], q.q[2] - q.p[2]], L = Math.hypot(d[0], d[1], d[2]) || 1;
      const w0 = q.w || 0, w1 = q.w2 == null ? w0 : q.w2, h0 = q.h == null ? w0 : q.h, h1 = q.h2 == null ? h0 * (w0 > 0 ? w1 / w0 : 1) : q.h2;
      const vz = tilt([0, 0, d[2] / L]);
      member(q.p, q.q, Math.max(w0, h0) * 0.71, Math.max(w1, h1) * 0.71, vz);
      if (w) { const r = latR(q); grow(w, q.p[0], q.p[1], q.p[2], r, r * vz); grow(w, q.q[0], q.q[1], q.q[2], r, r * vz); }
    } else if (q.k === 'tube') {
      if (WIRE.has(q.m) || q.r < 0.012 || !q.pts || q.pts.length < 1) continue;
      if (q.pts.length === 1) { const p = q.pts[0]; put(p[2] - q.r, p[2] + q.r, () => capsule(p[0], p[1], p[0], p[1], q.r)); }
      for (let i = 0; i + 1 < q.pts.length; i++) {
        const p = q.pts[i], e = q.pts[i + 1], L = Math.hypot(e[0] - p[0], e[1] - p[1], e[2] - p[2]) || 1;
        member(p, e, q.r, q.r, tilt([0, 0, (e[2] - p[2]) / L]));
      }
      if (w) for (const p of q.pts) grow(w, p[0], p[1], p[2], q.r, q.r);
    } else if (q.k === 'slab') {
      const zt = q.z0 + q.h;
      if (zt <= 0.02 || !q.pg || q.pg.length < 3) continue;
      put(q.z0, zt, () => poly(q.pg));
      if (q.h > 0.5 && q.z0 < 2.2) { mode = 2; val = Math.min(255, Math.ceil(zt / 0.25)); poly(q.pg); }
      if (w) for (const p of q.pg) { grow(w, p[0], p[1], q.z0, 0, 0); grow(w, p[0], p[1], zt, 0, 0); }
    }
  }
  // Doorways: the leaf and its handles and hinges cut out, a little either side of the wall,
  // from the sill to the head
  for (const q of doors) {
    const along = q.s[0] >= q.s[1], c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0);
    const a = (along ? q.s[0] : q.s[1]) / 2 - 0.03, ux = along ? c : -s, uy = along ? s : c;
    mode = 3; val = cm(q.c[2] - q.s[2] / 2); head = cm(q.c[2] + q.s[2] / 2);
    rect(q.c[0], q.c[1], a, 0.42, ux, uy);
  }

  // The gates: their leaves as they hang, each gate its opening to look at
  const leaves = ((S.site && S.site.leaves) || []).map(L => ({ o: L.o, h: L.h, d: L.d, i: L.i, len: L.len, slide: L.slide || 0, f: 0, sg: Math.sign(L.d[0] * L.i[1] - L.d[1] * L.i[0]) || 1 }));
  for (const L of leaves) { const w = owners.get(L.o); if (w) for (const t of [0, L.len]) grow(w, L.h[0] + L.d[0] * t, L.h[1] + L.d[1] * t, 1, 0.15, 1); }

  const list = [];
  for (const w of owners.values()) {
    if (!(w.u1 > w.u0) || w.z1 < 0.3) continue;
    w.z0 = Math.max(0, w.z0);
    const uc = (w.u0 + w.u1) / 2, vc = (w.v0 + w.v1) / 2;
    w.cx = uc * w.c - vc * w.s; w.cy = uc * w.s + vc * w.c;
    list.push(w);
  }
  return { cell, nx, ny, W, D, fl, ov, occ, owners: list, leaves };
}
// Where a gate leaf stands at open fraction f: the end it hangs from (a sliding one's moves with it), its free end
export const leafFrom = (L, f = L.f) => L.slide ? [L.h[0] - L.d[0] * L.slide * f, L.h[1] - L.d[1] * L.slide * f] : L.h;
export function leafEnd(L, f = L.f) {
  if (L.slide) { const h = leafFrom(L, f); return [h[0] + L.len * L.d[0], h[1] + L.len * L.d[1]]; }
  const a = L.sg * f * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
  return [L.h[0] + L.len * (L.d[0] * c - L.d[1] * s), L.h[1] + L.len * (L.d[0] * s + L.d[1] * c)];
}
// Does a disc of radius r at (x, y) touch a gate leaf where it hangs now?
function onLeaf(G, x, y, r) {
  for (const L of G.leaves) {
    const h = leafFrom(L), e = leafEnd(L), dx = e[0] - h[0], dy = e[1] - h[1], l2 = dx * dx + dy * dy;
    let t = ((x - h[0]) * dx + (y - h[1]) * dy) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    if (Math.hypot(x - h[0] - dx * t, y - h[1] - dy * t) < r + 0.08) return true;
  }
  return false;
}

const idx = (G, x, y) => {
  const i = Math.floor(x / G.cell), j = Math.floor(y / G.cell);
  return i < 0 || j < 0 || i >= G.nx || j >= G.ny ? -1 : j * G.nx + i;
};

/* Can the figure, its feet at z, stand with its middle at (x, y)? Every cell under it must be
   no more than STEP over its feet, with HEAD of room over what it stands on. */
export function canStand(G, x, y, z, r = WALK.R) {
  const c = G.cell, lim = Math.round((z + STEP) * 100), feet = Math.round(z * 100), head = HEAD * 100;
  const i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((y - r) / c), j1 = Math.floor((y + r) / c);
  if (i0 < 0 || j0 < 0 || i1 >= G.nx || j1 >= G.ny) return false;
  const r2 = (r + c * 0.5) * (r + c * 0.5);
  for (let j = j0; j <= j1; j++) {
    const dy = (j + 0.5) * c - y;
    for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) * c - x;
      if (dx * dx + dy * dy > r2) continue;
      const k = j * G.nx + i, f = G.fl[k];
      if (f > lim || G.ov[k] < Math.max(f, feet) + head) return false;
    }
  }
  return !(G.leaves.length && onLeaf(G, x, y, r));
}
/* The floor under the figure at (x, y): the highest it stands on, in metres */
export function floorAt(G, x, y, r = WALK.R) {
  const c = G.cell, i0 = Math.max(0, Math.floor((x - r) / c)), i1 = Math.min(G.nx - 1, Math.floor((x + r) / c));
  const j0 = Math.max(0, Math.floor((y - r) / c)), j1 = Math.min(G.ny - 1, Math.floor((y + r) / c));
  const r2 = (r + c * 0.5) * (r + c * 0.5);
  let f = 0;
  for (let j = j0; j <= j1; j++) {
    const dy = (j + 0.5) * c - y;
    for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) * c - x, v = G.fl[j * G.nx + i];
      if (v > f && dx * dx + dy * dy <= r2) f = v;
    }
  }
  return f / 100;
}
/* The nearest spot to (x, y) the figure can stand on from the ground, searched outward in rings
   to `far` metres; null when there is none */
export function freeNear(G, x, y, far = 30) {
  const step = Math.max(G.cell, 0.25);
  for (let r = 0; r <= far; r += step) {
    const n = r ? Math.max(8, Math.ceil(2 * Math.PI * r / step)) : 1;
    for (let k = 0; k < n; k++) {
      const a = 2 * Math.PI * k / n, px = x + r * Math.cos(a), py = y + r * Math.sin(a);
      if (px < 1 || py < 1 || px > G.W - 1 || py > G.D - 1) continue;
      const z = floorAt(G, px, py);
      if (z <= STEP && canStand(G, px, py, z)) return [px, py, z];
    }
  }
  return null;
}
/* How far the eye can be from (x, y, z) along the unit direction (dx, dy, dz) before something
   solid stands between: up to far, with a margin off the face it meets */
export function clearTo(G, x, y, z, dx, dy, dz, far) {
  const st = G.cell * 0.5, flat = Math.hypot(dx, dy);
  if (flat < 1e-3) return far;
  let last = -1;
  for (let t = 0.35; t < far; t += st / flat) {
    const k = idx(G, x + dx * t, y + dy * t);
    if (k < 0 || k === last) continue;
    last = k;
    if (G.occ[k] * 0.25 > z + dz * t) return Math.max(0.4, t - 0.3);
  }
  return far;
}
/* What the figure at (x, y) is looking at, facing (fx, fy): the nearest owner within reach and
   in front of it, the one it stands inside (a gantry over it, a building it is in) left out */
export function focusOf(G, x, y, fx, fy, reach = 3) {
  let best = null, bs = Infinity;
  for (const w of G.owners) {
    const u = x * w.c + y * w.s, v = y * w.c - x * w.s;
    const du = u < w.u0 ? w.u0 - u : u > w.u1 ? u - w.u1 : 0, dv = v < w.v0 ? w.v0 - v : v > w.v1 ? v - w.v1 : 0;
    if (!du && !dv) continue;
    const d = Math.hypot(du, dv);
    if (d > reach) continue;
    // Toward the nearest point of its box
    const nu = Math.max(w.u0, Math.min(w.u1, u)), nv = Math.max(w.v0, Math.min(w.v1, v));
    const ax = nu * w.c - nv * w.s - x, ay = nu * w.s + nv * w.c - y, al = Math.hypot(ax, ay) || 1;
    const cos = (ax * fx + ay * fy) / al;
    if (cos < 0.25) continue;
    const sc = d + (1 - cos) * 2;
    if (sc < bs) { bs = sc; best = w; }
  }
  return best;
}
/* The grid as a small picture for the map: obstacles dark, raised floors faint, the rest clear.
   Returns { w, h, data } (RGBA, row 0 at the north), at most px pixels on its longer side. */
export function mapPixels(G, px, ink, soft) {
  const k = Math.max(1, Math.ceil(Math.max(G.nx, G.ny) / px)), w = Math.ceil(G.nx / k), h = Math.ceil(G.ny / k);
  const data = new Uint8ClampedArray(w * h * 4), lim = STEP * 100, head = HEAD * 100;
  for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
    const c = j * G.nx + i, f = G.fl[c], blocked = f > lim || G.ov[c] < f + head;
    const lvl = blocked ? 2 : f > 8 ? 1 : 0;
    if (!lvl) continue;
    const o = ((h - 1 - Math.floor(j / k)) * w + Math.floor(i / k)) * 4;
    if (data[o + 3] >= (lvl === 2 ? 255 : 1)) continue;
    const col = lvl === 2 ? ink : soft;
    data[o] = col[0]; data[o + 1] = col[1]; data[o + 2] = col[2]; data[o + 3] = lvl === 2 ? 255 : 110;
  }
  return { w, h, data };
}
