/* Civil works: roads, cable trenches and duct crossings.

   Road. A straight piece of carriageway (L along its local x, W kerb face to kerb face) with
   precast concrete kerbs on its edges, a sealed surface on a granular sub-base, and a centre
   line on the plan. Pieces are drawn on the plan end to end and join into a network: how each
   end looks (a bend, a branch, a dead end, the way out through the gate) comes from what it
   meets, worked out in net.js and handed to build() as ctx.net. A bend turns on an arc of inside
   kerb radius R; a branch opens the kerb of the road it meets and turns into it on two fillets
   of radius R / 2. Roads for transformer delivery are usually 5 to 6 m wide with 9 to 15 m inside
   radii, so a low loader can make the turn; inspection roads 3.5 to 4 m.

   Cable trench. Precast concrete U sections with loose covers: the covers' joints show on the
   plan and the U on a section. The covers stand a little proud of the finished surface so
   water runs off them. Trenches join the same way: an end wall only where a trench stops.

   Duct crossing. Where a trench meets a road the cables go under it in PVC ducts cast in a
   concrete surround, the trench stopping either side. On the plan the duct bank shows as hidden
   lines across the road.                                                                      */

import { Geo, def, r2 } from './common.js';

export const KERB = 0.15;                               // precast kerb width
const only3d = p => { if (p) p.only3d = true; return p; }, noPlan = p => { if (p) p.noPlan = true; return p; };
const KERB_UP = 0.15, KERB_D = 0.3;                     // its upstand, and depth below FGL
const SURF = 0.25, SUBB = 0.2;                          // sealed surface and base; sub-base under it

// A chain of kerb blocks along an arc about (cx, cy), radius rk, angles a0 to a1 (radians)
function kerbArc(g, cx, cy, rk, a0, a1) {
  const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) * rk / 1.2));
  for (let i = 0; i < n; i++) {
    const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n, tm = (t0 + t1) / 2;
    const ch = 2 * rk * Math.sin(Math.abs(t1 - t0) / 2) + 0.02;
    g.box(cx + rk * Math.cos(tm), cy + rk * Math.sin(tm), -KERB_D, ch, KERB, KERB_D + KERB_UP, 'kerb', tm + Math.PI / 2);
  }
}
// Surface over the ring r0 to r1 about (cx, cy), angles a0 to a1: blocks radial to the arc
function ringSurface(g, cx, cy, r0, r1, a0, a1, m = 'asph', z0 = -SURF, dz = SURF, np = false) {
  const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) * r1 / 0.8));
  const dl = Math.abs(a1 - a0) / n;
  for (let i = 0; i < n; i++) {
    const tm = a0 + (a1 - a0) * (i + 0.5) / n;
    const ri = r0 * Math.cos(dl / 2), ro = r1 / Math.cos(dl / 2);
    const rc = (ri + ro) / 2, ch = 2 * ro * Math.tan(dl / 2) + 0.02;
    const b = g.box(cx + rc * Math.cos(tm), cy + rc * Math.sin(tm), z0, ro - ri, ch, dz, m, tm);
    if (np) b.noPlan = true;
  }
}
// The surface between a fillet arc (centre c, radius r, a0 to a1) and the corner it rounds:
// blocks standing on the arc's chords, outward from its centre
function filletSurface(g, cx, cy, r, a0, a1, h = 0.45 * r + 0.3) {
  const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) * r / 0.8)), dl = Math.abs(a1 - a0) / n;
  for (let i = 0; i < n; i++) {
    const tm = a0 + (a1 - a0) * (i + 0.5) / n, rc = r * Math.cos(dl / 2) + h / 2;
    g.box(cx + rc * Math.cos(tm), cy + rc * Math.sin(tm), -SURF, h, 2 * (r + h) * Math.tan(dl / 2) + 0.02, SURF, 'asph', tm);
  }
}
/* Widening on the inside of a bend for the design vehicle, a 24 m low loader (about 200 t on
   20 t axles): its outer front wheel kept 0.6 m off the outer kerb, the trailer tracking inside it
   by R - sqrt(R^2 - sum l^2), with sum l^2 about 180 m^2 for the tractor and trailer, 3 m wide and
   0.6 m off the inside kerb. A bend that turns less than 90 degrees widens in proportion. The
   inside kerb becomes a tighter arc tangent to the same kerb lines: { Ci, ri2, e, area }. */
function bendWiden(A, W) {
  const phi = Math.abs(A.a1 - A.a0), Rw = A.ro - 0.6;
  const ot = Rw * Rw > 180 ? Rw - Math.sqrt(Rw * Rw - 180) : Rw;
  const e = Math.min(1.5 * W, Math.max(0, (ot + 3.6 - W) * Math.min(1, phi / (Math.PI / 2))));
  if (e < 0.2) return null;
  const sa = Math.cos(phi / 2), k = 1 / sa - 1;            // apex widening per metre the inside radius shrinks
  const d = Math.min(Math.max(0, A.ri - 3), k > 1e-6 ? e / k : 0), ri2 = A.ri - d;   // the inside kerb keeps a 3 m radius
  if (d < 0.1) return null;
  const am = (A.a0 + A.a1) / 2, off = d / sa;
  const Ci = [A.cx + Math.cos(am) * off, A.cy + Math.sin(am) * off];
  // Paved area added: the two corner regions' difference, r^2 (tan(phi/2) - phi/2) each
  const corner = r => r * r * (Math.tan(phi / 2) - phi / 2);
  return { Ci, ri2, e: d * k, area: corner(A.ri) - corner(ri2) };
}
// A centre line, a drawing convention: on the plan only
function centreLine(g, pts) { const t = g.tube(pts.map(p => [p[0], p[1], 0.002]), 0.01, 'rdcl'); t.only2d = true; return t; }

// What a piece on its own (no network around it, as the part drawings show it) meets: nothing
const ALONE = () => { const e = () => ({ kind: 'dead', trim: 0, kt: { 1: 0, '-1': 0 }, ct: 0 }); return { ends: [e(), e()], gaps: [], fil: [], arcs: [], pads: [] }; };

def({
  type: 'road', name: 'Road', short: 'Road', group: 'site', desig: 'RD1', kind: 'item', route: true,
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 2, max: 600, step: 0.5, def: () => 30, hide: true },
    { k: 'W', label: 'Width', unit: 'm', min: 2, max: 15, step: 0.1, def: () => 4.5, tip: 'Kerb face to kerb face. 5 to 6 m for transformer delivery, 3.5 to 4 m for inspection.' },
    { k: 'R', label: 'Corner radius', unit: 'm', min: 1, max: 40, step: 0.5, def: () => 12, tip: 'Inside kerb radius where it turns a corner; a branch off another road turns in on half of it. 9 to 15 m lets a low loader carrying a transformer turn.' },
    { k: 'widen', label: 'Bend widening', opts: [['auto', 'For a 24 m low loader, on a road 5 m wide or more'], ['off', 'None']], def: () => 'auto', tip: 'A low loader\'s trailer runs inside its tractor on a bend. The inside of each bend is paved out to its swept path: 3 m wide, 0.6 m clear of each kerb.' },
    { k: 'kerb', label: 'Kerbs', opts: [['both', 'Both sides'], ['l', 'Left side only'], ['r', 'Right side only'], ['none', 'None']], def: () => 'both' },
    { k: 'cl', label: 'Centre line', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'on' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'on' }],
  build(P, ctx) {
    const g = new Geo(), L = P.L, W = P.W, N = (ctx && ctx.net) || ALONE(), [E0, E1] = N.ends;
    const x0 = -L / 2 + E0.trim, x1 = L / 2 - E1.trim, kerbs = P.kerb !== 'none';
    const kerbOn = sd => !(P.kerb === 'none' || (P.kerb === 'l' && sd < 0) || (P.kerb === 'r' && sd > 0));
    let area = 0;
    // A dead end has radiused corners, as a hammerhead or turning head is built: rk is the corner
    // radius, the surface there a strip across and a quarter fan at each corner
    const rk = Math.min(2, W * 0.3), kd = kerbs && rk >= 0.5;
    const r0 = kd && E0.kind === 'dead' ? rk : 0, r1 = kd && E1.kind === 'dead' ? rk : 0;
    if (x1 - x0 > 0.05) {
      g.box((x0 + r0 + x1 - r1) / 2, 0, -SURF, x1 - x0 - r0 - r1, W, SURF, 'asph');
      for (const [r, xe, se] of [[r0, x0, 1], [r1, x1, -1]]) {
        if (!r) continue;
        g.box(xe + se * r / 2, 0, -SURF, r, W - 2 * r, SURF, 'asph');
        for (const sd of [1, -1]) {
          const cx = xe + se * r, cy = sd * (W / 2 - r);
          const a0 = se > 0 ? (sd > 0 ? Math.PI / 2 : Math.PI) : (sd > 0 ? 0 : -Math.PI / 2);
          ringSurface(g, cx, cy, 0, r, a0, a0 + Math.PI / 2);
          kerbArc(g, cx, cy, r + KERB / 2, a0, a0 + Math.PI / 2);
        }
        g.box(xe - se * KERB / 2, 0, -KERB_D, KERB, W - 2 * r, KERB_D + KERB_UP, 'kerb');
      }
      noPlan(g.box((x0 + x1) / 2, 0, -SURF - SUBB, x1 - x0, W + 2 * KERB, SUBB, 'base'));   // under the surface: not on the plan
      area += (x1 - x0) * W;
    }
    // Kerbs, opened where a branch comes in
    for (const sd of [1, -1]) {
      if (!kerbOn(sd)) continue;
      const a0 = -L / 2 + E0.kt[sd], b0 = L / 2 - E1.kt[sd];
      const gaps = N.gaps.filter(q => q.side === sd).map(q => [q.x0, q.x1]).sort((p, q) => p[0] - q[0]);
      let x = a0;
      const runs = [];
      for (const [a, b] of gaps) { if (a > x) runs.push([x, Math.min(a, b0)]); x = Math.max(x, b); }
      if (x < b0) runs.push([x, b0]);
      for (let [a, b] of runs) {
        if (Math.abs(a - a0) < 1e-6) a = r0 ? x0 + r0 : E0.kind === 'dead' ? a - KERB : a;
        if (Math.abs(b - b0) < 1e-6) b = r1 ? x1 - r1 : E1.kind === 'dead' ? b + KERB : b;
        if (b - a < 0.05) continue;
        g.box((a + b) / 2, sd * (W / 2 + KERB / 2), -KERB_D, b - a, KERB, KERB_D + KERB_UP, 'kerb');
      }
    }
    if (kerbs && !r0 && E0.kind === 'dead') g.box(x0 - KERB / 2, 0, -KERB_D, KERB, W, KERB_D + KERB_UP, 'kerb');
    if (kerbs && !r1 && E1.kind === 'dead') g.box(x1 + KERB / 2, 0, -KERB_D, KERB, W, KERB_D + KERB_UP, 'kerb');
    // The fillets where a branch turns in
    for (const f of N.fil) {
      filletSurface(g, f.cx, f.cy, f.r, f.a0, f.a1, f.h);
      if (kerbOn(f.side)) kerbArc(g, f.cx, f.cy, f.r - KERB / 2, f.a0, f.a1);
    }
    // A bend at an end: an arc about a centre on the inside of the turn
    const cls = [];
    for (const A of N.arcs) {
      ringSurface(g, A.cx, A.cy, A.ri, A.ro, A.a0, A.a1);
      ringSurface(g, A.cx, A.cy, Math.max(0, A.ri - KERB), A.ro + KERB, A.a0, A.a1, 'base', -SURF - SUBB, SUBB, true);
      const wd = P.widen !== 'off' && W >= 5 ? bendWiden(A, W) : null;
      if (wd) {
        // The widened inside: paving out to a tighter inside kerb, tangent to the same kerb lines
        const { Ci, ri2 } = wd, n = Math.max(4, Math.ceil(Math.abs(A.a1 - A.a0) * A.ri / 0.6)), dl = Math.abs(A.a1 - A.a0) / n;
        for (let i = 0; i < n; i++) {
          const tm = A.a0 + (A.a1 - A.a0) * (i + 0.5) / n, ux = Math.cos(tm), uy = Math.sin(tm);
          const bx = Ci[0] - A.cx, by = Ci[1] - A.cy, b = ux * bx + uy * by, cc = bx * bx + by * by - A.ri * A.ri;
          const far = -b + Math.sqrt(Math.max(0, b * b - cc)) + 0.05, near = ri2 * Math.cos(dl / 2);
          if (far - near < 0.02) continue;
          const rc = (far + near) / 2, ch = 2 * far * Math.tan(dl / 2) + 0.02;
          g.box(Ci[0] + rc * ux, Ci[1] + rc * uy, -SURF, far - near, ch, SURF, 'asph', tm);
        }
        if (kerbOn(A.sIn)) {
          if (ri2 > 0.2) kerbArc(g, Ci[0], Ci[1], ri2 - KERB / 2, A.a0, A.a1);
          for (const a of [A.a0, A.a1]) {
            const u = [Math.cos(a), Math.sin(a)], r = (A.ri + ri2) / 2 - KERB / 2;
            const p = [A.cx + u[0] * (A.ri - KERB / 2), A.cy + u[1] * (A.ri - KERB / 2)], q = [Ci[0] + u[0] * (ri2 - KERB / 2), Ci[1] + u[1] * (ri2 - KERB / 2)];
            const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
            if (len > 0.05 && r > -1) g.box((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, -KERB_D, len + KERB, KERB, KERB_D + KERB_UP, 'kerb', Math.atan2(q[1] - p[1], q[0] - p[0]));
          }
        }
        area += wd.area;
      } else if (A.ri > 0.2 && kerbOn(A.sIn)) kerbArc(g, A.cx, A.cy, A.ri - KERB / 2, A.a0, A.a1);
      if (kerbOn(-A.sIn)) kerbArc(g, A.cx, A.cy, A.ro + KERB / 2, A.a0, A.a1);
      const pts = [];
      for (let i = 0; i <= 16; i++) { const t = A.a0 + (A.a1 - A.a0) * i / 16; pts.push([A.cx + A.rc * Math.cos(t), A.cy + A.rc * Math.sin(t)]); }
      cls.push(pts);
      area += Math.abs(A.a1 - A.a0) * A.rc * (A.ro - A.ri);
    }
    // A paved square where pieces meet at no clear through road
    for (const q of N.pads) { ringSurface(g, q.x, q.y, 0, q.r, 0, 2 * Math.PI); area += Math.PI * q.r * q.r / 2; }
    const c0 = -L / 2 + E0.ct, c1 = L / 2 - E1.ct;
    if (c1 - c0 > 0.5) cls.unshift([[c0, 0], [c1, 0]]);
    if (P.cl !== 'off' && L > 3) for (const pts of cls) centreLine(g, pts);
    return { prims: g.p, term: {}, nolabel: P.tag === 'off', area, run: Math.max(0, x1 - x0) };
  },
});

def({
  type: 'trench', name: 'Cable trench', short: 'Cable trench', group: 'site', desig: 'W1', kind: 'item', route: true,
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 400, step: 0.5, def: () => 20, hide: true },
    { k: 'W', label: 'Width', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.9, tip: 'Outside width of the precast section.' },
    { k: 'D', label: 'Depth', unit: 'm', min: 0.3, max: 2.5, step: 0.05, def: (c, P) => r2(Math.max(0.6, Math.min(1.5, 0.3 + 0.7 * P.W))), tip: 'Finished ground level to the underside of the base.' },
    { k: 'cv', label: 'Cover length', unit: 'm', min: 0.3, max: 2, step: 0.05, def: () => 0.75, tip: 'Length of each precast cover along the trench; a joint shows between them.' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: (c, P) => P.L >= 12 ? 'on' : 'off' }],
  build(P, ctx) {
    const g = new Geo(), W = P.W, D = P.D, t = Math.min(0.1, Math.max(0.06, W * 0.1)), base = 0.1, up = 0.05, ct = 0.08;
    const N = (ctx && ctx.net) || ALONE(), [E0, E1] = N.ends;
    const x0 = -P.L / 2 + E0.trim, x1 = P.L / 2 - E1.trim, L = x1 - x0, xm = (x0 + x1) / 2;
    if (L < 0.05) return { prims: g.p, term: {}, nolabel: true, run: 0 };
    const hw = D - base + up - ct;
    g.box(xm, 0, -D, L, W, base, 'conc');
    for (const sd of [1, -1]) g.box(xm, sd * (W / 2 - t / 2), -D + base, L, t, hw, 'conc');
    // An end wall only where the trench stops; where it meets another it runs open into it
    if (E0.kind === 'dead') g.box(x0 + t / 2, 0, -D + base, t, W - 2 * t, hw, 'conc');
    if (E1.kind === 'dead') g.box(x1 - t / 2, 0, -D + base, t, W - 2 * t, hw, 'conc');
    const n = Math.max(1, Math.round(L / P.cv)), cl = L / n;
    for (let i = 0; i < n; i++) g.box(x0 + cl * (i + 0.5), 0, up - ct, cl - 0.01, W, ct, 'tcov');
    // A galvanised angle along each top edge, which the covers bed on and which takes the traffic's knocks
    if (W >= 0.5) for (const sd of [1, -1]) only3d(g.box(xm, sd * (W / 2 - 0.025), up - ct - 0.005, L, 0.05, 0.005, 'galv'));
    // Cables on the base, seen where a section cuts the trench: power cables spaced a diameter apart
    // and a small control cable; the covers hide them in the plan
    if (W >= 0.5 && D >= 0.5) {
      const cx = [], r = Math.min(0.04, W / 14);
      for (let y = -W / 2 + t + 0.06 + r; y < W / 2 - t - 0.04 - r && cx.length < 6; y += 2.6 * r) cx.push(y);
      for (const y of cx) noPlan(g.cylAx([x0 + t, y, -D + base + r], [x1 - t, y, -D + base + r], r, 'cable'));
    }
    return { prims: g.p, term: {}, nolabel: P.tag === 'off', run: L };
  },
});

def({
  type: 'duct', name: 'Duct crossing', short: 'Duct crossing', group: 'site', desig: 'DC1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 60, step: 0.5, def: () => 8 },
    { k: 'n', label: 'Ducts', unit: '', min: 1, max: 24, step: 1, def: () => 4 },
    { k: 'd', label: 'Duct diameter', unit: 'm', min: 0.05, max: 0.3, step: 0.01, def: () => 0.15 },
    { k: 'c', label: 'Cover to the ducts', unit: 'm', min: 0.3, max: 2, step: 0.05, def: () => 0.75, tip: 'Finished ground level to the top of the upper ducts. HV cables want at least 0.75 m of cover (TransGrid), more under a heavy haul road.' }],
  build(P) {
    const g = new Geo(), L = P.L, n = Math.max(1, Math.round(P.n)), d = P.d, r = d / 2;
    const rows = n > 3 ? 2 : 1, per = Math.ceil(n / rows), pitch = d + 0.06;
    const bw = per * pitch + 0.15, bh = rows * pitch + 0.15, zt = -P.c + 0.075;
    g.box(0, 0, zt - bh, L, bw, bh, 'trench');
    let k = 0;
    for (let i = 0; i < rows; i++) for (let j = 0; j < per && k < n; j++, k++) {
      const y = -bw / 2 + 0.075 + pitch * (j + 0.5), z = zt - 0.075 - pitch * (i + 0.5);
      g.cylAx([-L / 2, y, z], [L / 2, y, z], r, 'duct');
    }
    // On the plan: the duct bank as hidden lines over whatever crosses it
    const m = g.box(0, 0, KERB_UP + 0.01, L, bw, 0.001, 'hid'); m.only2d = true;
    return { prims: g.p, term: {}, nolabel: true, foot: { x: L / 2, y: bw / 2 } };
  },
});
