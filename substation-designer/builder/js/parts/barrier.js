/* Internal barrier fence (barrier): one component of the library, in a file of its own (library.js
   gathers them).

   An enclosure round equipment whose live parts stand lower than H, or whose insulation starts
   under 2.25 m: existing plant on short supports, a capacitor bank's neutral CT, a transformer's
   open LV bushings. Inside it nobody walks while the plant is live, so the height rules of
   IEC 61936-1 clause 7.2.4 give way to the distance the barrier stands off (clause 7.2.3; fencing.js
   checks it):

     mesh   chain-link or welded mesh on posts, at least 1.8 m high: N + 80 mm up to 52 kV, N + 100 mm above
     solid  sheeted panels with no openings, at least 1.8 m high: N
     rail   an obstacle, a chain or rail 1.2 to 1.4 m up, for closed electrical operating areas only:
            N + 300 mm, at least 600 mm

   The posts stand at most 2.5 m apart on their own footings, the whole of it bonded to the earth
   grid; a gate with a lock is in the side chosen, with a danger plate on every side. */

import { def, Geo, riser } from './common.js';
import { placard } from './detail.js';

const GW = 1.0;     // the gate's clear width
def({
  type: 'barrier', name: 'Barrier fence', short: 'Barrier fence', group: 'site', desig: 'BF1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'W', z: { k: 'H' }, rot: true },
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 200, step: 0.1, def: () => 8 },
    { k: 'W', label: 'Width', unit: 'm', min: 1, max: 200, step: 0.1, def: () => 6 },
    { k: 'kind', label: 'Barrier', opts: [['mesh', 'Wire mesh on posts'], ['solid', 'Solid panels'], ['rail', 'Chain or rail']], def: () => 'mesh', tip: '', tipOpts: {
      mesh: 'live parts stay N + 80 mm away up to 52 kV and N + 100 mm above it, behind a fence at least 1.8 m high.',
      solid: 'with no openings, so live parts may come as near as N. At least 1.8 m high.',
      rail: 'an obstacle that warns rather than stops: N + 300 mm and never under 600 mm, 1.2 to 1.4 m high, inside a closed operating area only.' } },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 6, step: 0.05, def: (c, P) => P.kind === 'rail' ? 1.2 : 1.8 },
    { k: 'gate', label: 'Gate', opts: [['s', 'In the front'], ['n', 'In the back'], ['w', 'In the left side'], ['e', 'In the right side'], ['none', 'None: a panel unbolts']], def: () => 's' }],
  build(P) {
    const g = new Geo(), hx = P.L / 2, hy = P.W / 2, H = P.H, rail = P.kind === 'rail', m = P.kind === 'solid' ? 'alu' : 'fence';
    const only3d = q => { if (q) q.only3d = true; return q; };
    const sides = [['s', [-hx, -hy], [hx, -hy]], ['e', [hx, -hy], [hx, hy]], ['n', [hx, hy], [-hx, hy]], ['w', [-hx, hy], [-hx, -hy]]];
    const post = (x, y) => { g.cyl(x, y, 0, 0.03, H + (rail ? 0 : 0.03), 'galv'); only3d(g.cyl(x, y, 0, 0.12, 0.03, 'conc')); };
    for (const [k, a, b] of sides) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, yaw = Math.atan2(uy, ux), at = t => [a[0] + ux * t, a[1] + uy * t];
      const gated = P.gate === k && L > GW + 0.4, runs = gated ? [[0, (L - GW) / 2], [(L + GW) / 2, L]] : [[0, L]];
      for (const [t0, t1] of runs) {
        const n = Math.max(1, Math.ceil((t1 - t0) / 2.5 - 1e-6));
        // (each corner's post belongs to the side that starts there)
        for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; if (t < L - 1e-6) post(...at(t)); }
        const c = at((t0 + t1) / 2), w = t1 - t0;
        if (rail) { for (const z of [H, H * 0.55]) { const p = at(t0), q = at(t1); g.tube([[p[0], p[1], z], [q[0], q[1], z]], 0.02, 'warn'); } continue; }
        g.box(c[0], c[1], 0.08, w, P.kind === 'solid' ? 0.03 : 0.02, H - 0.1, m, yaw);
        for (const z of [H - 0.02, 0.1]) { const p = at(t0), q = at(t1); only3d(g.tube([[p[0], p[1], z], [q[0], q[1], z]], 0.02, 'galv')); }
        // A danger plate on the outside of each run
        placard(g, [c[0] + uy * 0.03, c[1] - ux * 0.03, Math.min(1.5, H - 0.25)], [uy, -ux, 0], 0.3, 0.22, 'warn');
      }
      if (gated) {
        const h = at((L - GW) / 2 + 0.04), e = at((L + GW) / 2 - 0.04), c = at(L / 2), ox = uy, oy = -ux;
        if (rail) g.tube([[h[0], h[1], H], [e[0], e[1], H]], 0.02, 'warn');
        else {
          g.box(c[0], c[1], 0.1, GW - 0.08, 0.02, H - 0.14, m, yaw);
          for (const [p, q] of [[[...h, 0.1], [...e, 0.1]], [[...h, H - 0.04], [...e, H - 0.04]], [[...h, 0.1], [...h, H - 0.04]], [[...e, 0.1], [...e, H - 0.04]]]) only3d(g.tube([p, q], 0.018, 'gate'));
          only3d(g.box(e[0] - ux * 0.08 + ox * 0.03, e[1] - uy * 0.08 + oy * 0.03, H * 0.52, 0.1, 0.05, 0.14, 'steel', yaw));    // the lock
        }
        // Its swing on the plan, outwards, so somebody inside can push it open
        const pts = [];
        for (let i = 0; i <= 10; i++) { const w = i / 10 * Math.PI / 2; pts.push([h[0] + (GW - 0.08) * (ux * Math.cos(w) + ox * Math.sin(w)), h[1] + (GW - 0.08) * (uy * Math.cos(w) + oy * Math.sin(w)), 0.01]); }
        g.tube(pts, 0.01, 'sym').planOnly = true;
        g.tube([[h[0], h[1], 0.01], pts[10]], 0.01, 'sym').planOnly = true;
      }
    }
    if (!rail) for (const s of [-1, 1]) riser(g, s * (hx - 0.08), s * (hy - 0.08), 0.4, -s, 0);
    return { prims: g.p, term: {}, foot: { x: hx, y: hy } };
  },
});
