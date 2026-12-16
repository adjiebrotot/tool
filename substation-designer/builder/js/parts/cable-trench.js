/* Cable trench (trench): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other civil works is in civil.js. */

import { def, r2, Geo } from './common.js';
import { ALONE, only3d, noPlan } from './civil.js';

def({
  type: 'trench', name: 'Cable trench', short: 'Cable trench', group: 'site', desig: 'W1', kind: 'item', route: true,
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 0.5, max: 400, step: 0.5, def: () => 20, hide: true },
    { k: 'W', label: 'Width', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.9, tip: 'Outside width of the precast section.' },
    { k: 'D', label: 'Depth', unit: 'm', min: 0.3, max: 2.5, step: 0.05, def: (c, P) => r2(Math.max(0.6, Math.min(1.5, 0.3 + 0.7 * P.W))), tip: 'Finished ground level to the underside of the base.' },
    { k: 'coverT', label: 'Cover thickness', unit: 'm', min: 0.05, max: 0.18, step: 0.01, def: () => 0.08 },
    { k: 'cv', label: 'Cover length', unit: 'm', min: 0.3, max: 2, step: 0.05, def: () => 0.75, tip: 'Length of each precast cover along the trench; a joint shows between them.' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: (c, P) => P.L >= 12 ? 'on' : 'off' }],
  build(P, ctx) {
    const g = new Geo(), W = P.W, D = P.D, t = Math.min(0.1, Math.max(0.06, W * 0.1)), base = 0.1, up = 0.05, ct = P.coverT;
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
    if (E0.kind === 'dead' || E0.wall) g.box(x0 + t / 2, 0, -D + base, t, W - 2 * t, hw, 'conc');
    if (E1.kind === 'dead' || E1.wall) g.box(x1 - t / 2, 0, -D + base, t, W - 2 * t, hw, 'conc');
    // Covers from where its own stop: at the covers of a trench it runs into
    const c0 = -P.L / 2 + (E0.ct == null ? E0.trim : E0.ct), c1 = P.L / 2 - (E1.ct == null ? E1.trim : E1.ct), CL = c1 - c0;
    const n = Math.max(1, Math.round(CL / P.cv)), cl = CL / n;
    if (CL > 0.05) for (let i = 0; i < n; i++) {
      const x = c0 + cl * (i + 0.5);
      g.box(x, 0, up - ct, cl - 0.01, W, ct, 'tcov');
      // Flush lifting sockets, a pair on each removable cover
      if (cl > 0.2) for (const side of [-1, 1]) {
        const y = side * W * 0.31;
        only3d(g.cyl(x, y, up, 0.027, 0.002, 'steelw'));
        only3d(g.cyl(x, y, up + 0.002, 0.02, 0.004, 'galv')).bore = 0.013;
        only3d(g.box(x, side * (W / 2 - 0.013), up, cl - 0.01, 0.024, 0.003, 'galv'));
      }
    }
    // A galvanised angle along each top edge, which the covers bed on and which takes the traffic's knocks
    if (W >= 0.5) for (const sd of [1, -1]) only3d(g.box(xm, sd * (W / 2 - 0.025), up - ct - 0.005, L, 0.05, 0.005, 'galv'));
    // Cables on the base, seen where a section cuts the trench: power cables spaced a diameter apart
    // and a small control cable; the covers hide them in the plan
    if (W >= 0.5 && D >= 0.5) {
      const cx = [], r = Math.min(0.04, W / 14);
      for (let y = -W / 2 + t + 0.06 + r; y < W / 2 - t - 0.04 - r && cx.length < 6; y += 2.6 * r) cx.push(y);
      const a = x0 + (E0.kind === 'dead' || E0.wall ? t : 0);
      const b = x1 - (E1.kind === 'dead' || E1.wall ? t : 0);
      if (b > a) for (const y of cx) noPlan(g.cylAx([a, y, -D + base + r], [b, y, -D + base + r], r, 'cable'));
    }
    return { prims: g.p, term: {}, nolabel: P.tag === 'off', run: L };
  },
});
