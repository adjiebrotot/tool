/* Cable trench (trench): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other civil works is in civil.js.

   A concrete U with loose covers lying across its walls, their top 50 mm over the finished ground so
   surface water stays out. The figures:
     covers   concrete 50 mm thick over a 0.25 m trench, 60 mm over 0.9 m, 75 mm over 1.4 m (OPTCL);
              900 x 600 x 65 mm pressed slabs for 5 kN/m2, one in six with two lifting sockets and light
              enough for two people (EirGrid XDS-GFS-13-001, 5.8.1); composite 50 mm deep for people,
              75 mm for light vehicles, 100 mm for trucks (Fibrelite); chequer plate on angles (OPTCL)
     racks    50 x 50 x 6 mm galvanised angle, tiers 200 to 300 mm apart: 2 in a trench 0.55 m deep
              inside, 3 in 1.08 m, 4 in 1.28 m; arms of 450 mm with a shorter top one of 300 mm, on one
              wall up to 0.9 m wide inside and on both at 1.4 m (OPTCL, table in 12.8); a frame each
              750 mm, power on the top tier and control below it, a 50 x 6 mm earthing flat along the top
              welded to every frame, trefoils three diameters apart and cleated (POWERGRID C/ENGG/SPEC/SE)
     floor    falls 1 in 500 to a sump (OPTCL, EirGrid), too little to draw
   The racks show in 3D only where covers are lifted off; a section shows the tiers and the cables. */

import { def, r2, Geo } from './common.js';
import { ALONE, only3d, noPlan } from './civil.js';
import { angle, circle, plate, rrect, steel } from './shapes.js';

const only2d = p => { if (p) p.only2d = true; return p; };
const UP = 0.05, BASE = 0.1, RACK = 0.75, SECTION = 3;   // cover top over FGL, base, rack spacing, a precast section's length
const DENSITY = 2400;                                    // reinforced concrete, kg/m3

/* The racks a trench hi deep and wi wide inside has room for: the walls they stand on, an arm's
   length, and each tier's height over the floor. A narrow trench is reached into from above, so its
   arms take most of it; a wide one keeps a way through 0.45 to 0.5 m wide. */
export function rackOf(wi, hi) {
  if (hi < 0.35 || wi < 0.2) return null;
  const sides = wi >= 1.2 ? [1, -1] : [1], low = 0.3 * Math.min(1, hi), top = Math.min(0.36, hi / 3), room = hi - low - top;
  const n = Math.min(5, 1 + Math.max(0, Math.floor(room / 0.2 + 0.02))), gap = n > 1 ? Math.max(0.2, Math.min(0.3, room / (n - 1))) : 0;
  const arm = sides.length > 1 ? Math.min(0.6, (wi - 0.5) / 2) : wi < 0.45 ? 0.8 * wi : Math.max(0.3, Math.min(0.45, wi / 2));
  return { sides, arm, tiers: Array.from({ length: n }, (_, i) => low + i * gap) };
}

def({
  type: 'trench', name: 'Cable trench', short: 'Cable trench', group: 'site', desig: 'W1', kind: 'item', route: true,
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 0.5, max: 400, step: 0.5, def: () => 20, hide: true },
    { k: 'W', label: 'Width', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.9, tip: 'Outside width of the precast section. From 1.4 m there are cable racks on both walls.' },
    { k: 'D', label: 'Depth', unit: 'm', min: 0.3, max: 2.5, step: 0.05, def: (c, P) => r2(Math.max(0.6, Math.min(1.5, 0.3 + 0.7 * P.W))), tip: 'Finished ground level to the underside of the base. A deeper trench has more tiers of racks, 200 to 300 mm apart.' },
    { k: 'cover', label: 'Cover type', opts: [['conc', 'Precast concrete'], ['steel', 'Chequer plate'], ['grp', 'Composite (GRP)']], def: () => 'conc', tip: 'Composite and chequer plate covers are lifted by hand. Concrete ones often need a lifter.' },
    { k: 'coverT', label: 'Cover thickness', unit: 'm', min: 0.05, max: 0.18, step: 0.01, def: () => 0.08, tip: 'Concrete 50 to 75 mm thick carries people. A cover for vehicles is 100 mm or more, and a concrete one then has steel edges.' },
    { k: 'cv', label: 'Cover length', unit: 'm', min: 0.3, max: 2, step: 0.05, def: () => 0.75, tip: 'Length of each cover along the trench; a joint shows between them. Concrete covers over 90 kg all have lifting sockets, lighter ones one in six.' },
    { k: 'open', label: 'Covers lifted', min: 0, max: 6, step: 1, def: () => 0, tip: 'Covers taken off in the middle of the trench and stacked beside it, to show the racks and cables in 3D. The drawings show it closed.' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: (c, P) => P.L >= 12 ? 'on' : 'off' }],
  build(P, ctx) {
    const g = new Geo(), W = P.W, D = P.D, t = Math.min(0.1, Math.max(0.06, W * 0.1)), base = BASE, up = UP, ct = P.coverT;
    const N = (ctx && ctx.net) || ALONE(), [E0, E1] = N.ends;
    const x0 = -P.L / 2 + E0.trim, x1 = P.L / 2 - E1.trim, L = x1 - x0, xm = (x0 + x1) / 2;
    if (L < 0.05) return { prims: g.p, term: {}, nolabel: true, run: 0 };
    const hw = D - base + up - ct;
    g.box(xm, 0, -D, L, W, base, 'conc');
    // Side walls, opened where another trench runs in through them
    for (const sd of [1, -1]) {
      const gaps = N.gaps.filter(q => q.side === sd).map(q => [q.x0, q.x1]).sort((p, q) => p[0] - q[0]);
      let x = x0;
      for (const [a, b] of gaps.concat([[x1, x1]])) {
        const e = Math.min(a, x1);
        if (e - x > 0.02) g.box((x + e) / 2, sd * (W / 2 - t / 2), -D + base, e - x, t, hw, 'conc');
        x = Math.max(x, b);
      }
    }
    // An end wall where the trench stops, and where it runs on past a corner; where it meets
    // another straight on or runs into one it is open
    const shut = E => E.kind === 'dead' || E.wall;
    if (shut(E0)) g.box(x0 + t / 2, 0, -D + base, t, W - 2 * t, hw, 'conc');
    if (shut(E1)) g.box(x1 - t / 2, 0, -D + base, t, W - 2 * t, hw, 'conc');
    // Covers from where its own stop: at the covers of a trench it runs into
    const c0 = -P.L / 2 + (E0.ct == null ? E0.trim : E0.ct), c1 = P.L / 2 - (E1.ct == null ? E1.trim : E1.ct), CL = c1 - c0;
    const n = CL > 0.05 ? Math.max(1, Math.round(CL / P.cv)) : 0, cl = n ? CL / n : 0;
    const off = Math.min(n, Math.round(P.open)), i0 = Math.floor((n - off) / 2), lifted = i => i >= i0 && i < i0 + off;
    const kg = P.cover === 'conc' ? DENSITY * W * cl * ct : 0, sockets = [];
    for (let i = 0; i < n; i++) {
      const x = c0 + cl * (i + 0.5);
      only2d(g.box(x, 0, up - ct, cl - 0.01, W, ct, 'tcov'));
      if (!lifted(i)) cover(g, [x, 0, up], cl - 0.01, W, ct, P.cover, kg > 90 || i % 6 === 0 ? kg : 0, sockets);
    }
    // The galvanised angle the covers bed on, cast into the top of each wall; it bridges the opening
    // where another trench runs in
    if (W >= 0.5) for (const s of [1, -1]) g.ext([x0, s * (W / 2 - t - 0.002), up - ct + 0.002], [1, 0, 0], L, angle(0.05).map(([a, b]) => [a, -s * b]), 'galv', { u: [0, s, 0] });

    // Racks and cables. Power lies on the top tier near the wall and control below it; with one tier
    // or none, control lies on the open side of a barrier
    const f0 = -D + base, wi = W - 2 * t, R = rackOf(wi, hw), runs = [], xa = x0 + (shut(E0) ? t : 0), xb = x1 - (shut(E1) ? t : 0);
    const rp = Math.max(0.013, Math.min(0.025, W / 45)), rc = 0.012, T = R ? R.tiers : [0], room = R ? R.arm - 0.02 : wi - 0.04;
    const top = T.length > 2 ? Math.max(0.2, room * 2 / 3) : room, split = T.length > 1 ? 0 : Math.max(0.06 + 4 * rp, room * 0.45);
    const row = (s, z, from, to, fit) => { for (let y = from + rc, k = 0; y + rc <= to && k < fit; y += 3.4 * rc, k++) runs.push({ y: s * (wi / 2 - y), z: f0 + z + rc, r: rc, tier: z }); };
    const tre = [];
    for (const s of R ? R.sides : [1]) {
      const zt = T.at(-1);
      for (let y = 0.06 + 2 * rp, k = 0; k < 2 && y + 2 * rp <= (split || top) + 0.02; y += 6 * rp, k++) {
        const yc = s * (wi / 2 - y), z = f0 + zt + rp;
        tre.push([yc, z + rp * 0.577]);
        for (const [a, b] of [[-rp, 0], [rp, 0], [0, rp * 1.732]]) runs.push({ y: yc + a, z: z + b, r: rp });
      }
      if (split) row(s, zt, split + 0.03, room, 5);
      else for (const z of T.slice(0, -1)) row(s, z, 0.07, room, 5);
    }
    // What a section shows where it cuts the trench: a line for each tier's arm and the cables on it,
    // a trefoil as one circle. The view draws the cables themselves only where covers are off.
    if (R) for (const s of R.sides) T.forEach((z, i) => noPlan(only2d(g.box(xm, s * (wi / 2 - armAt(R, i) / 2), f0 + z - 0.012, L, armAt(R, i), 0.012, 'galv'))));
    if (xb > xa) {
      const lay = (y, z, r) => noPlan(g.cylAx([xa, y, z], [xb, y, z], r, 'cable'));
      for (const [y, z] of tre) only2d(lay(y, f0 + T.at(-1) + 2 * rp, 2 * rp));
      for (const c of runs) if (c.tier == null) { if (off) only3d(lay(c.y, c.z, c.r)); } else { const q = lay(c.y, c.z, c.r); if (!off) only2d(q); }
    }

    if (off) {
      const w0 = c0 + cl * i0, w1 = w0 + cl * off;
      // What the view cuts out of the ground (view3d.js), never drawn itself: the opening, and on under
      // the covers beside it as far as anyone could see in
      const e = 0.004, d0 = Math.max(c0, x0, w0 - 3) + e, d1 = Math.min(c1, x1, w1 + 3) - e, hy = W / 2 - e;
      Object.assign(g.slab([[d0, -hy], [d1, -hy], [d1, hy], [d0, hy]], -D, D, 'conc'), { only2d: true, only3d: true, dig: true });
      inside(g, { t, lip: up - ct, xa, xb, w0, w1, wi, hw, f0, R, T, N, runs, tre, rp, rc, split, x0, x1, ends: [shut(E0) && !E0.wall, shut(E1) && !E1.wall] });
      // The covers, stacked on timber beside the opening
      const y = W + 0.3, x = (w0 + w1) / 2;
      for (let i = 0; i < off; i++) {
        const z = i * (ct + 0.05);
        for (const s of [-1, 1]) only3d(g.box(x + s * cl * 0.3, y, z, 0.05, W * 0.9, 0.05, 'timber'));
        cover(g, [x, y, z + 0.05 + ct], cl - 0.01, W, ct, P.cover, kg > 90 || (i0 + i) % 6 === 0 ? kg : 0, sockets, true);
      }
    }
    if (sockets.length) {
      Object.assign(g.bolts(sockets.map(([x, y, z]) => [x, y, z - 0.0247]), [0, 0, 1], 0.027, 'galv'), { plain: true });
      Object.assign(g.bolts(sockets.map(([x, y, z]) => [x, y, z - 0.0123]), [0, 0, 1], 0.015, 'rubber'), { plain: true });
    }
    return { prims: g.p, term: {}, nolabel: P.tag === 'off', run: L };
  },
});

// The top arm is two thirds of the others from three tiers up, so what lies under it can be reached
const armAt = (R, i) => (R.tiers.length > 2 && i === R.tiers.length - 1 ? Math.max(0.2, R.arm * 2 / 3) : R.arm);

/* One cover, l long, w wide and ct thick, the middle of its top at c. kg: what a concrete one weighs
   when it has lifting sockets (two, or four over 300 kg), else 0; they go in the list sockets. */
function cover(g, c, l, w, ct, kind, kg, sockets, under) {
  const [x, y, z] = c, x0 = x - l / 2, on = (pg, m, a = x0, len = l) => g.ext([a, y, z], [1, 0, 0], len, pg, m, { u: [0, 1, 0] });
  const H = w / 2;
  if (kind === 'conc') {
    const k = 0.008;
    on([[-H, -ct], [H, -ct], [H, -k], [H - k, 0], [k - H, 0], [-H, -k]], 'conc');
    if (kg && l > 0.2) for (const s of [-1, 1]) for (const e of kg > 300 ? [-l * 0.3, l * 0.3] : [0]) sockets.push([x + e, y + s * w * 0.31, z]);
    // A cover vehicles cross has its long edges capped in steel
    if (ct >= 0.1) for (const s of [-1, 1]) only3d(g.box(x, y + s * (H - 0.013), z - 0.001, l, 0.026, 0.003, 'galv'));
    return;
  }
  if (kind === 'steel') {
    // 6 mm chequer plate folded down its long edges; under it an angle at each end and every 0.3 m or so
    const p = 0.006;
    on([[-H, -ct], [p - H, -ct], [p - H, -p], [H - p, -p], [H - p, -ct], [H, -ct], [H, 0], [-H, 0]], 'cheq');
    if (under) for (let i = 0, k = Math.max(1, Math.round(l / 0.3)); i <= k; i++) {
      const a = Math.min(0.05, ct - 0.008), s = i < k ? 1 : -1;
      steel(g, [x0 + l * i / k, y - H + p, z - p], [x0 + l * i / k, y + H - p, z - p], angle(a).map(([u, v]) => [-s * u, -v]), [0, 0, 1]);
    }
  } else {
    // A moulded composite panel: its sides draw in below the rim
    const k = Math.min(0.03, w * 0.05);
    on([[k - H, -ct], [H - k, -ct], [H, -ct * 0.55], [H, -0.004], [H - 0.004, 0], [0.004 - H, 0], [-H, -0.004], [-H, -ct * 0.55]], 'grp');
  }
  // A slot by each end for the lifting handle
  for (const s of [-1, 1]) only3d(g.box(x, y + s * (H - Math.min(0.09, w * 0.15)), z - 0.001, Math.min(0.09, l * 0.3), 0.022, 0.0016, 'rubber'));
}

/* What shows where covers are off, w0 to w1: the racks on their wall, the earthing flat, cleats, ties
   and tags on the cables, a grated sump, the joints between precast sections and, near an end wall,
   the sealed ducts the cables leave through. */
function inside(g, o) {
  const { wi, hw, f0, R, T, N, runs, tre, rp, rc, split, xa, xb, w0, w1 } = o, X = [1, 0, 0], a = Math.max(xa, w0 - 0.6), b = Math.min(xb, w1 + 0.6);
  const zt = f0 + T.at(-1), racks = [];
  for (let x = xa + RACK / 2; x < xb; x += RACK) if (x > a && x < b) racks.push(x);
  if (R) for (const s of R.sides) {
    const at = racks.filter(x => !N.gaps.some(q => q.side === s && x > q.x0 - 0.05 && x < q.x1 + 0.05)), y = s * wi / 2, S = angle(0.05), z1 = zt + 0.13, pts = [];
    for (const x of at) {
      // The upright's one leg is on the wall; the arms are welded to the other
      g.ext([x, y, f0 + T[0] - 0.12], [0, 0, 1], z1 - f0 - T[0] + 0.12, S.map(([u, v]) => [u, v]), 'galv', { u: s > 0 ? [0, -1, 0] : X });
      T.forEach((z, i) => steel(g, [x, y - s * 0.004, f0 + z], [x, y - s * armAt(R, i), f0 + z], S.map(([u, v]) => [s * u, -v])));
      for (const z of [f0 + T[0] - 0.08, z1 - 0.03]) pts.push([x + s * -0.028 + (s > 0 ? 0.056 : 0), y - s * 0.006, z]);
    }
    if (pts.length) g.bolts(pts, [0, -s, 0], 0.01);
    // The earthing flat, along the top of the uprights and bonded to each
    if (at.length) { only3d(g.box((a + b) / 2, y - s * 0.053, z1 - 0.07, b - a, 0.006, 0.05, 'galv')); g.bolts(at.map(x => [x + (s > 0 ? 0.003 : 0.003), y - s * 0.056, z1 - 0.045]), [0, -s, 0], 0.008); }
  }
  // Trefoil cleats on every other rack, and ties round each layer of control cables at the rest
  racks.forEach((x, i) => {
    if (i % 2 === 0) for (const [y, z] of tre) {
      const r = rp * 1.35, k = rp * 1.155;
      const pg = [-90, 30, 150].flatMap(d => { const t = (d + 180) * Math.PI / 180, cx = k * Math.cos(t), cy = k * Math.sin(t); return [-60, -20, 20, 60].map(e => { const q = t + e * Math.PI / 180; return [cx + r * Math.cos(q), cy + r * Math.sin(q)]; }); });
      g.ext([x + 0.005, y, z], X, 0.04, pg, 'alu', { u: [0, 1, 0] });
    } else for (const z of new Set(runs.filter(c => c.tier != null).map(c => c.z))) {
      for (const s of R ? R.sides : [1]) {
        const l = runs.filter(c => c.tier != null && c.z === z && (!R || R.sides.length < 2 || c.y * s > 0)).map(c => c.y);
        if (l.length) only3d(g.box(x + 0.025, (Math.min(...l) + Math.max(...l)) / 2, z + rc, 0.006, Math.max(...l) - Math.min(...l) + 2 * rc, 0.002, 'rubber'));
      }
    }
  });
  // Each control cable's tag
  runs.filter(c => c.tier != null && c.z > zt - 0.32).forEach((c, i) => { const x = (w0 + w1) / 2 + (i % 3 - 1) * 0.07; if (x > xa && x < xb) only3d(g.box(x, c.y, c.z + rc - 0.001, 0.05, 0.018, 0.002, 'sign')); });
  // One tier, or none: a sheet barrier between power and control
  if (split) only3d(g.box((a + b) / 2, wi / 2 - split - 0.012, zt, b - a, 0.003, Math.min(0.12, hw - T[0] - 0.02), 'galv'));
  // A sump with a grating in the floor, on the open side
  const gw = Math.min(0.3, wi * 0.42), ys = R && R.sides.length > 1 ? 0 : -(wi / 2 - gw / 2 - 0.02), xs = (w0 + w1) / 2;
  if (gw > 0.1 && xs - gw / 2 > xa && xs + gw / 2 < xb && (R || hw > 0.3)) {
    only3d(g.box(xs, ys, f0, gw, gw, 0.002, 'rubber'));
    const k = Math.max(3, Math.round(gw / 0.045)), p = (gw - 0.03) / k;
    plate(g, [xs, ys, f0 + 0.002], [0, 0, 1], { pg: rrect(gw, gw), holes: Array.from({ length: k }, (_, i) => rrect(gw - 0.05, p - 0.014).map(([u, v]) => [u, v - gw / 2 + 0.015 + p * (i + 0.5)])) }, 0.01);
  }
  // The gravel's edge against the walls, where they stand a little lower than the covers did
  if (o.lip < -0.012) for (const s of [-1, 1]) only3d(g.box((w0 + w1) / 2, s * (wi / 2 + o.t - 0.012), o.lip, w1 - w0, 0.016, -0.01 - o.lip, 'stone'));
  // Joints between precast sections, up both walls and across the floor
  for (let x = o.x0 + SECTION; x < o.x1 - 0.5; x += SECTION) if (x > a && x < b) {
    only3d(g.tube([[x, wi / 2 - 0.001, f0 + hw - 0.05], [x, wi / 2 - 0.001, f0 + 0.001], [x, 0.001 - wi / 2, f0 + 0.001], [x, 0.001 - wi / 2, f0 + hw - 0.05]], 0.004, 'rubber'));
  }
  // At an end wall the cables leave through ducts, each sealed round its cable
  o.ends.forEach((dead, k) => {
    const x = k ? xb : xa, s = k ? -1 : 1;
    if (!dead || (k ? b < xb - 0.01 : a > xa + 0.01)) return;
    for (const [y, z] of tre) sleeve(g, [x, y, z], s, rp * 2.5);
    for (const c of runs) if (c.tier != null) sleeve(g, [x, c.y, c.z], s, rc * 1.55);
  });
}
function sleeve(g, [x, y, z], s, r) {
  const e = r * 1.12 + 0.002, ring = { pg: circle(e, 12), holes: [circle(r, 12)] };
  g.ext([x, y, z], [s, 0, 0], 0.02, ring.pg, 'duct', { holes: ring.holes });
  only3d(g.cylAx([x, y, z], [x + s * 0.012, y, z], r, 'rubber'));
}
