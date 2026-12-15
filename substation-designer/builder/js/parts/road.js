/* Road (road): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other civil works is in civil.js. */

import { def, Geo } from './common.js';
import { ALONE, SURF, ringSurface, kerbArc, KERB, KERB_D, KERB_UP, noPlan, SUBB, filletSurface, bendWiden, centreLine } from './civil.js';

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
