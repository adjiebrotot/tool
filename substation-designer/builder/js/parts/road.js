/* Road (road): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other civil works is in civil.js. */

import { def, Geo } from './common.js';
import { ALONE, arcPts, kerbRun, surface, bendWiden, centreLine } from './civil.js';

def({
  type: 'road', name: 'Road', short: 'Road', group: 'site', desig: 'RD1', kind: 'item', route: true,
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 2, max: 600, step: 0.5, def: () => 30, hide: true },
    { k: 'W', label: 'Width', unit: 'm', min: 2, max: 15, step: 0.1, def: () => 4.5, tip: 'Kerb face to kerb face. 5 to 6 m for transformer delivery, 3.5 to 4 m for inspection.' },
    { k: 'veh', label: 'Tallest vehicle', unit: 'm', min: 1.5, max: 8, step: 0.1, def: () => 4.5, tip: 'The height the checks keep clear of live parts over and beside this road: the vehicle with its load, 4.5 m for a low loader, about 2.5 to 3 m for an inspection vehicle.' },
    { k: 'R', label: 'Corner radius', unit: 'm', min: 1, max: 40, step: 0.5, def: () => 12, tip: 'Inside kerb radius where it turns a corner; a branch off another road turns in on half of it. 9 to 15 m lets a low loader carrying a transformer turn.' },
    { k: 'widen', label: 'Bend widening', opts: [['off', 'None: one width all round the bend'], ['auto', 'For a 24 m low loader, on a road 5 m wide or more']], def: () => 'off', tip: '', tipOpts: {
      off: 'the kerbs are arcs about one centre, the corner radius inside and that plus the width outside.',
      auto: 'the inside of the bend is paved out to the low loader\'s swept path.' } },
    { k: 'kerb', label: 'Kerbs', opts: [['both', 'Both sides'], ['l', 'Left side only'], ['r', 'Right side only'], ['none', 'None']], def: () => 'both' },
    { k: 'cl', label: 'Centre line', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'on' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'on' }],
  build(P, ctx) {
    const g = new Geo(), L = P.L, W = P.W, w = W / 2, N = (ctx && ctx.net) || ALONE(), [E0, E1] = N.ends, PI = Math.PI;
    const x0 = -L / 2 + E0.trim, x1 = L / 2 - E1.trim, kerbs = !ctx?.outlineOnly && P.kerb !== 'none';
    const kerbOn = sd => kerbs && !((P.kerb === 'l' && sd < 0) || (P.kerb === 'r' && sd > 0));
    const st = (E, sd) => E.st ? E.st[sd] : E.trim;
    let area = 0;
    // A dead end has radiused corners, as a hammerhead or turning head is built (rk the radius)
    const ends = Number(E0.kind === 'dead') + Number(E1.kind === 'dead');
    const rk = Math.min(2, W * 0.3, Math.max(0, x1 - x0) / Math.max(1, ends)), kd = P.kerb !== 'none' && rk >= 0.5;
    const r0 = kd && E0.kind === 'dead' ? rk : 0, r1 = kd && E1.kind === 'dead' ? rk : 0;
    // The surface: one outline from end to end, square across where it meets another piece, its
    // edges run on to the kerb line of a road it branches off, rounded at a dead end
    if (x1 - x0 > 0.05) {
      const pg = [];
      if (r0) pg.push(...arcPts(x0 + r0, w - r0, r0, PI / 2, PI), ...arcPts(x0 + r0, -w + r0, r0, PI, 1.5 * PI));
      else pg.push([-L / 2 + st(E0, 1), w], [-L / 2 + st(E0, -1), -w]);
      if (r1) pg.push(...arcPts(x1 - r1, -w + r1, r1, -PI / 2, 0), ...arcPts(x1 - r1, w - r1, r1, 0, PI / 2));
      else pg.push([L / 2 - st(E1, -1), -w], [L / 2 - st(E1, 1), w]);
      area += surface(g, pg);
    }
    // Kerbs along each side, opened where a branch comes in
    for (const sd of [1, -1]) {
      if (!kerbOn(sd)) continue;
      const a0 = -L / 2 + E0.kt[sd], b0 = L / 2 - E1.kt[sd];
      const gaps = N.gaps.filter(q => q.side === sd).map(q => [q.x0, q.x1]).sort((p, q) => p[0] - q[0]);
      let x = a0;
      const runs = [];
      for (const [a, b] of gaps) { if (a > x) runs.push([x, Math.min(a, b0)]); x = Math.max(x, b); }
      if (x < b0) runs.push([x, b0]);
      for (let [a, b] of runs) {
        if (Math.abs(a - a0) < 1e-6 && r0) a = x0 + r0;
        if (Math.abs(b - b0) < 1e-6 && r1) b = x1 - r1;
        if (b - a < 0.05) continue;
        kerbRun(g, [[a, sd * w], [b, sd * w]], sd);
      }
    }
    // Round a dead end: one kerb from the last of one side, round the corners and across, to the other
    if (kerbs && E0.kind === 'dead' && x1 - x0 > 0.05) kerbRun(g, r0 ? [...arcPts(x0 + r0, w - r0, r0, PI / 2, PI), ...arcPts(x0 + r0, -w + r0, r0, PI, 1.5 * PI)] : [[x0, w], [x0, -w]], -1);
    if (kerbs && E1.kind === 'dead' && x1 - x0 > 0.05) kerbRun(g, r1 ? [...arcPts(x1 - r1, -w + r1, r1, -PI / 2, 0), ...arcPts(x1 - r1, w - r1, r1, 0, PI / 2)] : [[x1, -w], [x1, w]], -1);
    // The fillets where a branch turns in: paving from the corner of the two kerb lines out to the
    // arc, and the kerb round the arc, meeting the kerbs of both roads where they stop
    for (const f of N.fil) {
      const arc = arcPts(f.cx, f.cy, f.r, f.a0, f.a1);
      area += surface(g, [f.K, ...arc]);
      if (kerbOn(f.side)) kerbRun(g, arc, f.a1 > f.a0 ? 1 : -1);
    }
    // A bend at an end: an arc about a centre on the inside of the turn
    const cls = [];
    for (const A of N.arcs) {
      const ccw = A.a1 > A.a0 ? 1 : -1, outer = arcPts(A.cx, A.cy, A.ro, A.a0, A.a1);
      const wd = P.widen !== 'off' && W >= 5 ? bendWiden(A, W) : null;
      // The inside edge: the tight arc, or (widened for a low loader) the kerb lines run on to a
      // tighter arc tangent to both
      let inner;
      if (wd) {
        const P0 = [A.cx + A.ri * Math.cos(A.a0), A.cy + A.ri * Math.sin(A.a0)], P1 = [A.cx + A.ri * Math.cos(A.a1), A.cy + A.ri * Math.sin(A.a1)];
        inner = [P0, ...arcPts(wd.Ci[0], wd.Ci[1], wd.ri2, A.a0, A.a1), P1];
      } else inner = A.ri > 0.05 ? arcPts(A.cx, A.cy, A.ri, A.a0, A.a1) : [[A.cx, A.cy]];
      area += surface(g, [...outer, ...inner.slice().reverse()]);
      if (kerbOn(A.sIn) && A.ri > 0.2) kerbRun(g, inner, ccw);
      if (kerbOn(-A.sIn)) kerbRun(g, outer, -ccw);
      cls.push(arcPts(A.cx, A.cy, A.rc, A.a0, A.a1, 0.6));
    }
    // A paved square where pieces meet at no clear through road
    for (const q of N.pads) area += surface(g, arcPts(q.x, q.y, q.r, 0, 2 * PI, 0.4)) / 2;
    const c0 = -L / 2 + E0.ct, c1 = L / 2 - E1.ct;
    if (c1 - c0 > 0.5) cls.unshift([[c0, 0], [c1, 0]]);
    if (!ctx?.outlineOnly && P.cl !== 'off' && L > 3) for (const pts of cls) centreLine(g, pts);
    return { prims: g.p, term: {}, nolabel: P.tag === 'off', area, run: Math.max(0, x1 - x0) };
  },
});
