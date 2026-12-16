/* Capacitor bank (capbank): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js. */

import { Detail, boltCircle, placard } from './detail.js';
import { def, r2, classOf, clearanceN, Geo, pad, insR, pedestal } from './common.js';
import { capPlan, capRw, tierIns } from './power.js';

def({
  type: 'capbank', name: 'Capacitor bank', short: 'Capacitor bank', group: 'tx', desig: 'C1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [{ k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 400, step: 1, def: () => 20 },
    { k: 'kv', label: 'Voltage', unit: 'kV', min: 6, max: 500, step: 1, def: c => c.kv || 33, tip: 'Sets the series groups of cans, the insulators under the racks and between tiers, and the reactors at the entry.' },
    { k: 'conn', label: 'Connection', opts: [['dstar', 'Double star'], ['hbridge', 'H-bridge']], def: () => 'dstar', tip: '', tipOpts: {
      dstar: 'two equal star sections, an unbalance CT between their neutrals.',
      hbridge: 'each phase in two equal strings, a CT across their midpoints.' } },
    { k: 'L', label: 'Rack length', unit: 'm', min: 1.2, max: 30, step: 0.1, def: (c, P) => r2(Math.max(1.6, capPlan(P).np * 0.42 + 1.1)), tip: 'The default fits the cans in parallel in a series group, in two halves.' },
    { k: 'rw', label: 'Rack width (each phase)', unit: 'm', min: 0.5, max: 3, step: 0.05, def: capRw },
    { k: 'fuse', label: 'Unit protection', opts: [['fuseless', 'Fuseless strings'], ['ext', 'External fuses']], def: (c, P) => P.kv <= 35 ? 'ext' : 'fuseless', tip: 'External fuses: one expulsion fuse on each can, usual up to 35 kV. Fuseless: cans in series strings, watched by the unbalance CT, usual above 35 kV.' },
    { k: 'tiers', label: 'Tiers', min: 1, max: 12, step: 1, def: (c, P) => capPlan(P).tiers, tip: 'Two series groups to a tier. The default holds the phase voltage on cans of up to 13.8 kV.' },
    { k: 'pitch', label: 'Phase spacing', unit: 'm', min: 0.8, max: 12, step: 0.05, def: (c, P) => { const k = classOf(P.kv); return r2(P.rw + clearanceN(k.Um, k.LI, k.SI).pp / 1000 + 0.1 + (P.fuse === 'ext' ? 0.25 : 0)); }, tip: 'Centre to centre of the phase racks. The default keeps the phase to phase clearance N between the racks, fuses included.' },
    { k: 'fenceM', label: 'Fence clearance', unit: 'm', min: 0.5, max: 6, step: 0.1, def: (c, P) => r2(Math.max(1.5, classOf(P.kv).ins + 0.8)), tip: 'From the racks to the fence round the bank. The bank stays charged after it is switched off, so its gate is interlocked with the earthing switch.' }],
  build(P) {
    // Three phase racks across y, at the phase spacing. Each rack: tiers of capacitor units on
    // tier insulators, in two halves along x, the whole on station post insulators over a steel
    // base frame. A damping reactor per phase at the +x end takes the connection in to the top
    // tier; the neutral ends are at the bottom tier. A fence with its own gate goes round it all.
    const g = new Geo(), L = P.L, rw = P.rw, n = Math.max(1, Math.round(P.tiers)), cl = classOf(P.kv), plan = capPlan(P);
    const pitch = P.pitch, Wt = 2 * pitch + rw, ys = [-pitch, 0, pitch];
    const ut = plan.uph / n, hti = tierIns(ut), th = Math.max(1.05, 0.9 + hti);
    const hi = Math.max(0.45, Math.min(2.2, cl.ins)), z0 = 0.6 + hi + 0.1;
    for (const x of [-L / 2, L / 2]) for (const y of [-Wt / 2 - 0.1, Wt / 2 + 0.1]) pad(g, x, y, 0.6);
    for (const s of [-1, 1]) g.box(0, s * (Wt / 2 + 0.1), 0.15, L + 0.2, 0.14, 0.2, 'steel');
    for (const x of [-L / 2, L / 2]) g.box(x, 0, 0.15, 0.14, Wt + 0.3, 0.2, 'steel');
    for (const y of ys) g.box(0, y, 0.15, L + 0.2, 0.14, 0.2, 'steel');
    const d = new Detail(g);
    const nk = Math.max(1, Math.round(L / 2.5)), rp = insR(hi);
    for (const y of ys) for (let i = 0; i <= nk; i++) {
      const x = -L / 2 + 0.2 + i * (L - 0.4) / nk;
      g.cyl(x, y, 0.35, 0.12, 0.25, 'steel');
      g.ins(x, y, 0.6, hi, rp.r, rp.rc);
      d.cyl(x, y, z0 - 0.1, rp.r, 0.035, 'galv');
      d.box(x, y, z0 - 0.065, 0.12, rw * 0.96, 0.065, 'steel');
    }
    const half = Math.max(1, Math.min(14, Math.floor((L / 2 - 0.55) / 0.42) + 1, plan.np / 2));   // cans in each half of a row
    const rt = insR(hti), top = z0 + n * th + 0.08;
    for (const y of ys) {
      for (let t = 0; t <= n; t++) {
        const z = z0 + t * th;
        for (const sy of [-1, 1]) g.box(0, y + sy * rw * 0.45, z, L, 0.08, 0.08, 'steel');
        for (const sx of [-1, 0, 1]) g.box(sx * (L / 2 - 0.04), y, z, 0.08, rw * 0.98, 0.08, 'steel');
        if (t < n) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          const x = sx * (L / 2 - 0.1), edge = y + sy * rw * 0.45;
          g.ins(x, edge, z + 0.08, hti, rt.r * 0.8, rt.rc);
          // Corner angles span the can height above each tier insulator.
          const seat = z + 0.08 + hti, rise = z + th - seat;
          d.box(x, edge, seat, 0.108, 0.108, 0.025, 'galv');
          d.box(x, edge, seat, 0.075, 0.012, rise, 'steel');
          d.box(x + sx * 0.031, edge, seat, 0.012, 0.075, rise, 'steel');
        }
      }
      // Series groups: two rows a tier, the cans of each row in two halves either side of x = 0
      for (let r = 0; r < Math.min(plan.ns, 2 * n); r++) {
        const t = Math.floor(r / 2), yy = y + (r % 2 ? 1 : -1) * rw * 0.22, z = z0 + t * th + 0.1;
        g.box(0, yy, z - 0.02, L - 0.1, 0.05, 0.05, 'steel');
        for (const sx of [-1, 1]) for (let i = 0; i < half; i++) {
          const x = sx * (0.35 + i * 0.42);
          g.box(x, yy, z, 0.34, 0.15, 0.55, 'tank');
          g.cyl(x, yy, z + 0.55, 0.035, 0.14, 'porc').only2d = true;
          d.box(x, yy, z + 0.53, 0.354, 0.164, 0.02, 'galv');
          d.ins(x, yy, z + 0.55, 0.12, 0.044, 0.021);
          d.cyl(x, yy, z + 0.67, 0.014, 0.047, 'brass');
          d.box(x, yy + Math.sign(yy - y) * 0.078, z + 0.35, 0.17, 0.008, 0.095, 'sign');
          if (P.fuse === 'ext') d.cylAx([x, yy, z + 0.707], [x + 0.036, yy, z + 0.72], 0.016, 'cu');
          if (P.fuse === 'ext') g.cylAx([x + 0.02, yy, z + 0.72], [x + 0.2, yy + Math.sign(yy - y) * 0.12, z + 0.6], 0.012, 'porc');   // expulsion fuse tube
        }
      }
      if (P.conn === 'hbridge') {
        // H-bridge: the CT across the midpoints of the two strings of this phase, in the gap at mid height
        const zm = z0 + (Math.floor(n / 2) + 0.5) * th;
        g.ins(0, y, zm - 0.42, 0.3, 0.06, 0.035);
        g.cyl(0, y, zm - 0.12, 0.14, 0.3, 'tank');
        for (const sx of [-1, 1]) g.tube([[sx * 0.14, y, zm], [sx * 0.33, y, zm]], 0.012, 'cond');
      }
    }
    // Damping reactors (air core) on post insulators, one per phase: the connection comes in here
    const xr = L / 2 + 1.3, ri = insR(cl.ins), term = { hv: [] };
    for (const y of ys) {
      pedestal(g, xr, y, 1.8);
      g.ins(xr, y, 1.8, cl.ins, ri.r, ri.rc);
      const zr = 1.8 + cl.ins;
      g.cyl(xr, y, zr, 0.45, 0.55, 'coil').bore = 0.355;
      for (let i = 1; i < 15; i++) d.cyl(xr, y, zr + i * 0.036, 0.453, 0.007, 'steelw').bore = 0.444;
      for (const z of [zr, zr + 0.51]) for (let i = 0; i < 3; i++) d.box(xr, y, z, 0.9, 0.047, 0.04, 'galv', i * Math.PI / 3);
      boltCircle(g, [xr, y, zr + 0.55], 0.405, 6);
      g.cyl(xr, y, zr + 0.55, 0.1, 0.12, 'alu');
      g.tube([[xr, y, zr], [L / 2, y, top], [-L / 2 + 0.1, y, top]], 0.02, 'cond');
      term.hv.push([xr, y, zr + 0.67]);
    }
    if (P.conn === 'hbridge') {
      // One star: a neutral bus along the -x end of the bottom tier
      g.tube([[-L / 2 - 0.15, -pitch, z0 + 0.12], [-L / 2 - 0.15, pitch, z0 + 0.12]], 0.02, 'cond');
    } else {
      // Two stars: a neutral bus for each half, joined through the unbalance CT on its own post
      const yc = -(pitch + rw / 2 + 1.0);
      pedestal(g, 0, yc, 0.6); g.ins(0, yc, 0.6, hi, rp.r, rp.rc);
      g.cyl(0, yc, 0.6 + hi, 0.22, 0.45, 'tank');
      for (const sx of [-1, 1]) g.tube([[sx * 0.12, pitch, z0 + 0.12], [sx * 0.12, -pitch, z0 + 0.12], [sx * 0.12, yc + 0.3, z0 + 0.12], [sx * 0.22, yc, 0.6 + hi + 0.3]], 0.02, 'cond');
    }
    // Earthing switch by the gate: its post insulator, hinged blade and earth lead
    g.box(-L / 2 - 1.2, -Wt / 2 - 0.4, 0, 0.3, 0.3, 0.15, 'conc'); g.ins(-L / 2 - 1.2, -Wt / 2 - 0.4, 0.15, 0.9, 0.07, 0.04, 'porc');
    g.tube([[-L / 2 - 1.2, -Wt / 2 - 0.4, 1.1], [-L / 2 - 1.2, -Wt / 2 + 0.5, 1.1]], 0.02, 'steel');
    // Fence with posts, and a double gate on the -x side
    const m = P.fenceM, fx0 = -L / 2 - m - 0.6, fx1 = xr + m * 0.8, fy = Wt / 2 + m + (P.conn === 'hbridge' ? 0 : 1.3), fh = 2.4, gw = Math.min(2 * fy - 1, 3.0);
    const sides = [[[fx0, -fy], [fx1, -fy]], [[fx1, -fy], [fx1, fy]], [[fx1, fy], [fx0, fy]], [[fx0, fy], [fx0, gw / 2]], [[fx0, -gw / 2], [fx0, -fy]]];
    for (const [a, b] of sides) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.1) continue;
      const k = Math.max(1, Math.round(len / 2.5));
      for (let i = 0; i <= k; i++) g.cyl(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k, 0, 0.04, fh, 'steel');
      g.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.05, Math.abs(b[0] - a[0]) || 0.03, Math.abs(b[1] - a[1]) || 0.03, fh - 0.1, 'fence');
    }
    for (const s of [-1, 1]) {
      const x = fx0 - 0.02, y = s * gw / 4, w = gw / 2 - 0.08;
      g.box(x, y, 0.1, 0.05, w, fh - 0.2, 'gate').only2d = true;
      d.box(x, y, 0.1, 0.018, w, fh - 0.2, 'fence');
      for (const z of [0.1, fh / 2, fh - 0.15]) d.box(x, y, z, 0.06, w, 0.05, 'gate');
      for (const side of [-1, 1]) d.box(x, y + side * (w / 2 - 0.022), 0.1, 0.06, 0.044, fh - 0.2, 'gate');
      d.cylAx([x, y + s * w / 2, 0.15], [x, y - s * w / 2, fh - 0.15], 0.019, 'gate');
      for (const h of [0.32, fh - 0.45]) d.cyl(x, s * (gw / 2 - 0.03), h, 0.044, 0.12, 'steelw');
    }
    d.box(fx0 - 0.06, 0, 1.16, 0.036, 0.27, 0.09, 'steelw');
    d.box(fx0 - 0.058, gw / 4, 1.22, 0.38, 0.01, 0.28, 'sign', Math.PI / 2);
    placard(g, [fx0 - 0.065, gw / 4, 1.36], [-1, 0, 0], 0.38, 0.28, 'voltageSign');
    return { prims: g.p, term, foot: { x: Math.max(-fx0, fx1), y: fy }, gate: { x: fx0, w: gw }, plan: { series: plan.ns, parallel: plan.np, cans: 3 * plan.ns * plan.np, kvar: Math.round(P.mvar * 1000 / (3 * plan.ns * plan.np)) } };
  },
});
