/* Capacitor bank (capbank): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js.

   An open rack shunt bank as the makers build it (Hitachi Energy QBank, Siemens Energy, GE Vernova,
   Eaton/Cooper, Arteche): single phase units (cans) in stainless steel cases about 350 mm wide and
   150 mm deep, standing in rows with their broad faces to each other, hung by brackets on their
   narrow ends from two rails. Each can has two porcelain bushings, since the racks float at line
   potential. A series group is a row of cans; two rows to a tier; tiers on tier (stacking)
   insulators; a stack on station post (base) insulators over a galvanised frame. Above a few tiers a
   phase is split into stacks side by side in series, kept low for wind and earthquake loads (PJM
   MAAC design standard V-G). With fuses (external or internal) the cans of a group are in parallel
   on two buses; fuseless cans are in series strings, bushing to bushing. An air core inrush reactor
   per phase, on a ring of post insulators, takes the line in; the neutral ends meet at the unbalance
   CT (double star) or a neutral bus (H-bridge). The bank stays charged after it is switched off (the
   cans' internal resistors take about 5 minutes), so its gate is key interlocked with its earthing
   switch. */

import { Detail, boltCircle, placard } from './detail.js';
import { def, r2, classOf, clearanceN, Geo, pad, insR, pedestal, riser } from './common.js';
import { capPlan, tierIns } from './power.js';

const CP = 0.3;        // can pitch along a row: a 150 mm deep case and 150 mm between cases
const STACK_TIERS = 5; // tiers to a stack before the phase is split into another stack

// One can for the bank's rating: the case grows with the kvar of a unit (Hubbell and GE unit sheets:
// about 0.4 m at 200 kvar to 0.9 m at 700 kvar), the bushing with the unit's voltage.
function canOf(P, plan, rw) {
  const kvar = P.mvar * 1000 / (3 * plan.ns * plan.np), uc = plan.uph / plan.ns;
  return { kvar, w: r2(Math.max(0.15, Math.min(0.35, rw * 0.5 - 0.1))), d: 0.15,
    h: r2(Math.max(0.38, Math.min(0.95, 0.25 + 0.001 * kvar))), hb: uc <= 15 ? 0.17 : 0.24 };
}

def({
  type: 'capbank', name: 'Capacitor bank', short: 'Capacitor bank', group: 'tx', desig: 'C1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [{ k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 400, step: 1, def: () => 20 },
    { k: 'kv', label: 'Voltage', unit: 'kV', min: 1, max: 800, step: 1, def: c => c.kv || 33, tip: 'Sets the series groups of cans, the insulators under the racks and between tiers, and the reactors at the entry.' },
    { k: 'conn', label: 'Connection', opts: [['dstar', 'Double star'], ['hbridge', 'H-bridge']], def: () => 'dstar', tip: '', tipOpts: {
      dstar: 'two equal star sections, an unbalance CT between their neutrals.',
      hbridge: 'each phase in two equal strings, a CT across their midpoints.' } },
    { k: 'L', label: 'Rack length', unit: 'm', min: 1.2, max: 30, step: 0.1, def: (c, P) => r2(Math.max(1.6, capPlan(P).np * CP + 1.0)), tip: 'The length of one stack. The default fits the cans in parallel in a series group, in two halves.' },
    { k: 'rw', label: 'Rack width (each phase)', unit: 'm', min: 0.5, max: 3, step: 0.05, def: () => 1.0, tip: 'Two rows of cans back to back, each can about 350 mm across its row.' },
    { k: 'fuse', label: 'Unit protection', opts: [['fuseless', 'Fuseless strings'], ['int', 'Internally fused'], ['ext', 'External fuses']], def: (c, P) => P.kv <= 35 ? 'ext' : 'fuseless', tip: '', tipOpts: {
      fuseless: 'cans in series strings, bushing to bushing, watched by the unbalance CT, usual above 35 kV.',
      int: 'a fuse on each element inside the can; the cans of a series group in parallel on two buses, at any voltage.',
      ext: 'an expulsion fuse on each can, usual up to 35 kV.' } },
    { k: 'tiers', label: 'Tiers', min: 1, max: 12, step: 1, def: (c, P) => capPlan(P).tiers, tip: 'Two series groups to a tier, all stacks of a phase together. The default holds the phase voltage on cans of up to 13.8 kV.' },
    { k: 'stacks', label: 'Stacks per phase', min: 1, max: 6, step: 1, def: (c, P) => Math.max(1, Math.ceil(P.tiers / STACK_TIERS)), tip: 'The tiers of a phase in stacks side by side along the phase, in series. The default keeps a stack to five tiers.' },
    { k: 'pitch', label: 'Phase spacing', unit: 'm', min: 0.8, max: 12, step: 0.05, def: (c, P) => { const k = classOf(P.kv); return r2(P.rw + clearanceN(k.Um, k.LI, k.SI).pp / 1000 + 0.1 + (P.fuse === 'ext' ? 0.25 : 0)); }, tip: 'Centre to centre of the phase racks. The default keeps the phase to phase clearance N between the racks, fuses included.' },
    { k: 'fenceM', label: 'Fence clearance', unit: 'm', min: 0.5, max: 6, step: 0.1, def: (c, P) => r2(Math.max(1.5, classOf(P.kv).ins + 0.8)), tip: 'From the racks to the fence round the bank. The bank stays charged after it is switched off, so its gate is interlocked with the earthing switch.' }],
  build(P) {
    const g = new Geo(), d = new Detail(g), L = P.L, rw = P.rw, n = Math.max(1, Math.round(P.tiers)), cl = classOf(P.kv), plan = capPlan(P);
    const S = Math.max(1, Math.min(n, Math.round(P.stacks || 1)));
    const pitch = P.pitch, Wt = 2 * pitch + rw, ys = [-pitch, 0, pitch];
    const can = canOf(P, plan, rw), hti = tierIns(plan.uph / n);
    const fuse = P.fuse === 'ext' ? 'ext' : P.fuse === 'int' ? 'int' : 'fuseless';
    const th = r2(Math.max(1.05, can.h + can.hb + 0.2 + (fuse === 'ext' ? 0.14 : 0) + hti));
    const hi = Math.max(0.45, Math.min(2.2, cl.ins)), z0 = 0.6 + hi + 0.1;

    // Stacks along x, in series; the tiers shared out; between stacks the gap for twice a stack's voltage
    const per = Array.from({ length: S }, (_, j) => Math.floor(n / S) + (j < n % S ? 1 : 0));
    const k2 = classOf(2 * plan.uph / S * Math.sqrt(3));
    const gs = S > 1 ? r2(Math.max(1.0, clearanceN(k2.Um, k2.LI, k2.SI).pe / 1000 + 0.3)) : 0;
    const Lt = S * L + (S - 1) * gs, xs = per.map((_, j) => -Lt / 2 + L / 2 + j * (L + gs));
    const first = []; per.reduce((a, b, j) => (first[j] = a, a + b), 0);
    // Where tier T of the phase sits: its stack and level. The string runs up the even stacks and
    // down the odd ones, so the stacks join top to top and bottom to bottom.
    const tierAt = T => {
      let j = 0; while (j < S - 1 && T >= first[j] + per[j]) j++;
      const k = T - first[j];
      return { j, x: xs[j], z: z0 + (j % 2 ? per[j] - 1 - k : k) * th };
    };
    const rowOff = Math.min(0.26, rw * 0.25);
    // Series group r: its tier, and the row it takes. A tier is entered on the side the tier below
    // left, so the link between tiers stays on one side of the rack.
    const rowOf = r => { const T = Math.floor(r / 2); return Object.assign(tierAt(T), { T, side: ((r % 2) ^ (T % 2)) ? 1 : -1 }); };
    const zstud = z => z + 0.1 + can.h + can.hb + 0.05;
    const half = Math.max(1, Math.min(Math.floor((L / 2 - 0.3 - CP / 2) / CP) + 1, plan.np / 2));   // cans in each half of a row
    const cx = i => 0.3 + CP / 2 + i * CP;   // centre of can i of a half, from the stack's centre
    // The buses of a row: inner (bushings towards the middle of the rack) and outer (outer bushings, or the fuse ends)
    const busOf = R => {
      const yy = R.y + R.side * rowOff, zs = zstud(R.z);
      const yIn = yy - R.side * can.w * 0.25, yOut = yy + R.side * can.w * 0.25;
      return fuse === 'ext' ? { yy, zs, yIn, yOut, yO: yy + R.side * (can.w / 2 + 0.13), zO: zs + 0.14 } : { yy, zs, yIn, yOut, yO: yOut, zO: zs };
    };

    // Base: plinths and a galvanised channel frame under the whole row of stacks, earthed at its corners
    for (const x of [-Lt / 2, Lt / 2]) for (const y of [-Wt / 2 - 0.1, Wt / 2 + 0.1]) { pad(g, x, y, 0.6); riser(g, x + 0.07, y, 0.25); }
    for (const s of [-1, 1]) g.box(0, s * (Wt / 2 + 0.1), 0.15, Lt + 0.2, 0.14, 0.2, 'steel');
    for (const x of [-Lt / 2, Lt / 2]) g.box(x, 0, 0.15, 0.14, Wt + 0.3, 0.2, 'steel');
    for (const y of ys) g.box(0, y, 0.15, Lt + 0.2, 0.14, 0.2, 'steel');
    const nk = Math.max(1, Math.round(L / 2.5)), rp = insR(hi), rt = insR(hti);
    for (let j = 0; j < S; j++) for (const y of ys) {
      // Station post (base) insulators under the stack
      for (let i = 0; i <= nk; i++) {
        const x = xs[j] - L / 2 + 0.2 + i * (L - 0.4) / nk;
        g.cyl(x, y, 0.35, 0.12, 0.25, 'steel');
        g.ins(x, y, 0.6, hi, rp.r, rp.rc);
        d.cyl(x, y, z0 - 0.1, rp.r, 0.035, 'galv');
        d.box(x, y, z0 - 0.065, 0.12, rw * 0.96, 0.065, 'steel');
      }
      // The tier frames: side channels, end and middle cross channels, the rails the cans hang from
      for (let t = 0; t <= per[j]; t++) {
        const z = z0 + t * th;
        for (const sy of [-1, 1]) g.box(xs[j], y + sy * rw * 0.45, z, L, 0.08, 0.08, 'steel');
        for (const sx of [-1, 0, 1]) g.box(xs[j] + sx * (L / 2 - 0.04), y, z, 0.08, rw * 0.98, 0.08, 'steel');
        if (t === per[j]) continue;
        for (const side of [-1, 1]) for (const e of [-1, 1]) d.box(xs[j], y + side * rowOff + e * (can.w / 2 + 0.03), z + 0.08 + can.h * 0.5, L - 0.12, 0.035, 0.03, 'galv');
        for (const side of [-1, 1]) for (const sx of [-1, 1]) d.box(xs[j] + sx * (L / 2 - 0.15), y + side * rowOff, z + 0.08, 0.05, can.w + 0.1, can.h * 0.5 + 0.03, 'galv');   // rail hangers
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          const x = xs[j] + sx * (L / 2 - 0.1), edge = y + sy * rw * 0.45;
          g.ins(x, edge, z + 0.08, hti, rt.r * 0.8, rt.rc);
          // Corner angles span the can height above each tier insulator.
          const seat = z + 0.08 + hti, rise = z + th - seat;
          d.box(x, edge, seat, 0.108, 0.108, 0.025, 'galv');
          d.box(x, edge, seat, 0.075, 0.012, rise, 'steel');
          d.box(x + sx * 0.031, edge, seat, 0.012, 0.075, rise, 'steel');
        }
      }
      // Lifting eyes on the top frame
      const top = z0 + per[j] * th + 0.08;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) d.ring(xs[j] + sx * (L / 2 - 0.3), y + sy * rw * 0.45, top + 0.05, 0.04, 0.01, 'galv');
    }

    // The cans, row by row, and how they are joined
    const rows = Math.min(plan.ns, 2 * n), term = { hv: [] }, ends = [], nsh = can.hb > 0.2 ? 3 : 2;
    for (const [k, y] of ys.entries()) {
      ends[k] = { neutral: [], line: [] };
      for (let r = 0; r < rows; r++) {
        const R = Object.assign(rowOf(r), { y }), B = busOf(R), z = R.z + 0.1;
        const N = r + 1 < rows ? Object.assign(rowOf(r + 1), { y }) : null, NB = N && busOf(N);
        const edge = r === 0 || r === rows - 1 || (N && N.j !== R.j) || (r > 0 && rowOf(r - 1).j !== R.j);
        for (const sx of [-1, 1]) {
          for (let i = 0; i < half; i++) {
            const x = R.x + sx * cx(i);
            g.box(x, B.yy, z, can.d, can.w, can.h, 'tank');
            for (const yb of [B.yIn, B.yOut]) {
              g.cyl(x, yb, z + can.h, 0.035, can.hb, 'porc').only2d = true;
              // Porcelain bushing: core and sheds as plain turned shapes, light enough for hundreds of cans
              d.cyl(x, yb, z + can.h, 0.021, can.hb - 0.02, 'porc');
              for (let i = 0; i < nsh; i++) d.cyl(x, yb, z + can.h + 0.03 + i * (can.hb - 0.07) / Math.max(1, nsh - 1), 0.042, 0.016, 'porc', 0.025);
              d.cyl(x, yb, z + can.h + can.hb - 0.02, 0.012, 0.07, 'brass');
            }
            d.box(x, B.yy, z + can.h - 0.02, can.d + 0.014, can.w + 0.014, 0.02, 'galv');   // the welded lid seam
            for (const e of [-1, 1]) d.box(x, B.yy + e * (can.w / 2 + 0.012), z + can.h * 0.5, 0.11, 0.024, 0.06, 'galv');   // hanger brackets on the narrow ends
            placard(g, [x, B.yy + R.side * (can.w / 2 + 0.001), z + can.h * 0.18 + 0.035], [0, R.side, 0], 0.1, 0.07, 'np');   // nameplate
            if (fuse === 'ext') {
              // Expulsion fuse: its tube from the outer bushing out and up to the fuse bus, the spring at its top
              g.cylAx([x, B.yOut, B.zs - 0.02], [x, B.yO, B.zO], 0.012, 'porc');
              d.cyl(x, B.yO, B.zO - 0.07, 0.018, 0.07, 'galv');
            }
            if (fuse === 'fuseless' && N) {
              // Strings: bushing to bushing across the tier, then up the outside to the tier above
              if (r % 2 === 0) d.tube([[x, B.yIn, B.zs], [x, (B.yIn + NB.yIn) / 2, B.zs + 0.08], [x, NB.yIn, NB.zs]], 0.007, 'alu');
              else if (N.j === R.j) {
                const yo = B.yy + R.side * (can.w / 2 + 0.07);
                d.tube([[x, B.yOut, B.zs], [x, yo, B.zs + 0.06], [x, yo, NB.zs - 0.06], [x, NB.yOut, NB.zs]], 0.007, 'alu');
              }
            }
          }
          // Buses along the half row: the cans of a group in parallel (fused), the string ends (fuseless)
          const xa = R.x + sx * cx(0), xb = R.x + sx * cx(half - 1), xe = R.x + sx * (cx(half - 1) + 0.12);
          if (fuse !== 'fuseless') {
            g.tube([[xa, B.yIn, B.zs], [xb, B.yIn, B.zs]], 0.01, 'alu');
            g.tube([[xa, B.yO, B.zO], [xb, B.yO, B.zO]], 0.01, 'alu');
          } else if (edge) g.tube([[xa, B.yO, B.zO], [xb, B.yO, B.zO]], 0.01, 'alu');
          // Series link to the next group, at the outer end of the half
          if (N && fuse !== 'fuseless' && N.j === R.j) {
            const xn = N.x + sx * cx(half - 1);
            if (r % 2 === 0) g.tube([[xb, B.yIn, B.zs], [xe, B.yIn, B.zs + 0.1], [xe, NB.yIn, NB.zs + 0.1], [xn, NB.yIn, NB.zs]], 0.01, 'alu');
            else g.tube([[xb, B.yO, B.zO], [xe, B.yO, B.zO + 0.05], [xe, NB.yO, NB.zO + 0.05], [xn, NB.yO, NB.zO]], 0.01, 'alu');
          }
          // From the last group of a stack to the first of the next, over the gap between them
          if (N && N.j !== R.j) {
            const room = R.z + th - Math.max(B.zO, NB.zO), xn = sx > 0 ? N.x + cx(0) : N.x - cx(half - 1), zu = Math.max(B.zO, NB.zO) + room * (sx > 0 ? 0.35 : 0.7);
            g.tube([[xb, B.yO, B.zO], [xb, B.yO, zu], [xn, NB.yO, zu], [xn, NB.yO, NB.zO]], 0.012, 'alu');
          }
          if (r === 0) ends[k].neutral.push({ sx, xi: xa, xo: xb, y: B.yO, z: B.zO, x: R.x });
          if (r === rows - 1) ends[k].line.push({ sx, xi: xa, xo: xb, y: B.yO, z: B.zO, x: R.x });
        }
        // Each tier frame bonded to its first group, so the rack floats at a known potential
        if (r % 2 === 0) d.tube([[R.x - L / 2 + 0.05, y + R.side * rw * 0.45, R.z + 0.08], [R.x - L / 2 + 0.05, B.yIn, B.zs + 0.04], [R.x - cx(half - 1), B.yIn, B.zs]], 0.006, 'cu');
      }
      if (P.conn === 'hbridge') {
        // H-bridge: the CT across the midpoints of the two strings of this phase, in the gap between the halves
        const Rm = rowOf(Math.max(0, Math.floor(rows / 2) - 1)), zm = Rm.z + 0.1 + can.h * 0.55;
        g.ins(Rm.x, y, zm - 0.42, 0.3, 0.06, 0.035);
        g.cyl(Rm.x, y, zm - 0.12, 0.14, 0.3, 'tank');
        d.box(Rm.x, y + 0.15, zm - 0.1, 0.12, 0.08, 0.14, 'tank');   // secondary terminal box
        for (const sx of [-1, 1]) g.tube([[Rm.x + sx * 0.14, y, zm], [Rm.x + sx * 0.33, y, zm]], 0.012, 'alu');
      }
    }

    // Inrush reactors (air core), one per phase, on a ring of post insulators over steel legs:
    // aluminium windings in epoxy, spider arms top and bottom, the line in at the top terminal and
    // out from the bottom one to the stacks. They grow with the bank's current.
    const I = P.mvar * 1000 / (Math.sqrt(3) * Math.max(1, P.kv));
    const rr = r2(Math.max(0.4, Math.min(0.75, 0.38 + I / 5000))), hr = r2(Math.max(0.5, Math.min(0.9, 0.45 + I / 4000)));
    const xr = Lt / 2 + 0.85 + rr, ri = insR(cl.ins), np = cl.kv >= 220 ? 6 : 4, rpo = rr * 0.72, zr = 1.8 + cl.ins;
    for (const [k, y] of ys.entries()) {
      pad(g, xr, y, 2 * rpo + 0.5, 0.2);
      const at = i => { const a = (i + 0.5) * 2 * Math.PI / np; return [xr + rpo * Math.cos(a), y + rpo * Math.sin(a)]; };
      for (let i = 0; i < np; i++) {
        const [px, py] = at(i), [qx, qy] = at(i + 1);
        g.box(px, py, 0.2, 0.2, 0.2, 0.02, 'steel');
        g.cyl(px, py, 0.22, 0.06, 1.55, 'steel', 0.05);
        g.box(px, py, 1.77, 0.18, 0.18, 0.03, 'steel');
        d.cylAx([px, py, 1.7], [qx, qy, 1.7], 0.03, 'steel');            // ring beam
        d.cylAx([px, py, 0.4], [qx, qy, 1.6], 0.018, 'steel');           // bracing
        g.ins(px, py, 1.8, cl.ins, ri.r * 0.75, ri.rc * 0.75);
      }
      riser(g, at(0)[0] + 0.07, at(0)[1], 0.45);
      g.cyl(xr, y, zr, rr, hr, 'coil').bore = rr - 0.09;
      for (let i = 1; i < Math.round(hr / 0.036); i++) d.cyl(xr, y, zr + i * 0.036, rr + 0.003, 0.007, 'steelw').bore = rr - 0.006;
      for (const z of [zr - 0.04, zr + hr]) for (let i = 0; i < np / 2; i++) d.box(xr, y, z, 2 * rr + 0.04, 0.06, 0.04, 'galv', (i + 0.5) * 2 * Math.PI / np);
      boltCircle(g, [xr, y, zr + hr], rr - 0.045, 6);
      g.cyl(xr, y, zr + hr, 0.1, 0.12, 'alu');
      d.box(xr - rr - 0.07, y, zr + 0.02, 0.14, 0.08, 0.012, 'alu');   // bottom terminal pad, towards the stacks
      term.hv.push([xr, y, zr + hr + 0.12]);
      // The two halves joined at the line end, then down from the reactor's bottom terminal
      const [a, b] = ends[k].line.sort((p, q) => p.sx - q.sx);
      if (a && b) {
        const zj = Math.max(a.z, b.z) + 0.12;
        g.tube([[a.xo, a.y, a.z], [a.xo, a.y, zj], [b.xo, b.y, zj], [b.xo, b.y, b.z]], 0.012, 'alu');
        g.tube([[xr - rr - 0.12, y, zr + 0.02], [xr - rr - 0.35, y, zr + 0.02], [b.xo + 0.25, b.y, zj], [b.xo, b.y, zj]], 0.015, 'cond');
      }
    }

    // The neutral: two stars joined through the unbalance CT, or one star on a neutral bus, carried
    // on short post insulators between the phases where they are far apart
    const xn = xs[0], zN = z0 + 0.12, rpn = insR(0.45);
    const nPost = (x0, y0) => { pad(g, x0, y0, 0.5, 0.2); g.cyl(x0, y0, 0.2, 0.06, zN - 0.85, 'steel'); g.ins(x0, y0, zN - 0.65, 0.6, rpn.r * 0.8, rpn.rc * 0.8); };
    if (P.conn === 'hbridge') {
      const xbn = xn - L / 2 - 0.2;
      g.tube([[xbn, -pitch, zN], [xbn, pitch, zN]], 0.02, 'cond');
      for (const [k, y] of ys.entries()) for (const e of ends[k].neutral) {
        if (e.sx < 0) g.tube([[e.xo, e.y, e.z], [xbn, e.y, e.z], [xbn, y, zN]], 0.01, 'alu');
        else g.tube([[e.xi, e.y, e.z], [e.xi, e.y, e.z + 0.12], [xbn, e.y, e.z + 0.12], [xbn, y, zN]], 0.01, 'alu');
      }
      if (pitch > 3) for (const y of [-pitch / 2, pitch / 2]) nPost(xbn, y);
    } else {
      const yc = -(pitch + rw / 2 + 1.0), zc = 0.6 + hi;
      pedestal(g, xn, yc, 0.6); g.ins(xn, yc, 0.6, hi, rp.r, rp.rc);
      g.cyl(xn, yc, zc, 0.22, 0.45, 'tank');
      d.box(xn, yc, zc - 0.02, 0.5, 0.5, 0.02, 'galv');                 // mounting flange
      d.cyl(xn, yc, zc + 0.45, 0.16, 0.06, 'tank');                     // head
      d.box(xn, yc - 0.24, zc + 0.06, 0.18, 0.1, 0.22, 'tank');        // secondary terminal box
      d.tube([[xn, yc - 0.29, zc + 0.08], [xn, yc - 0.29, 0.75], [xn + 0.15, yc - 0.3, 0.6]], 0.012, 'steelw');   // secondary cable down the post
      for (const sx of [-1, 1]) {
        const xx = xn + sx * 0.12;
        g.tube([[xx, pitch, zN], [xx, -pitch, zN], [xx, yc + 0.3, zN], [xn + sx * 0.22, yc, zc + 0.3]], 0.02, 'cond');
        for (const [k, y] of ys.entries()) for (const e of ends[k].neutral) if (e.sx === sx) g.tube([[e.xi, e.y, e.z], [xx, e.y, e.z], [xx, y, zN]], 0.01, 'alu');
      }
      if (pitch > 3) for (const y of [-pitch / 2, pitch / 2]) nPost(xn, y);
    }

    // Earthing switch by the gate: its post insulator, a blade on a hinge closing into a jaw, the
    // operating mechanism with the key interlock that frees the gate key only when the bank is earthed
    const ex = -Lt / 2 - 1.2, ey = -Wt / 2 - 0.4;
    g.box(ex, ey, 0, 0.3, 0.3, 0.15, 'conc'); g.ins(ex, ey, 0.15, 0.9, 0.07, 0.04, 'porc');
    g.tube([[ex, ey, 1.1], [ex, ey + 0.9, 1.1]], 0.02, 'steel');
    d.box(ex, ey + 0.95, 1.05, 0.1, 0.1, 0.12, 'alu');                    // fixed contact jaw
    d.cylAx([ex - 0.06, ey, 1.1], [ex + 0.06, ey, 1.1], 0.035, 'galv');   // hinge
    d.box(ex - 0.3, ey, 0.15, 0.22, 0.18, 0.4, 'cab');                    // operating mechanism
    d.box(ex - 0.3, ey - 0.095, 0.4, 0.09, 0.012, 0.09, 'brass');         // key interlock on its face
    d.cylAx([ex - 0.3, ey, 0.55], [ex - 0.06, ey, 1.08], 0.015, 'steel');   // drive rod to the hinge
    d.tube([[ex, ey, 0.15], [ex + 0.12, ey, 0.05], [ex + 0.12, ey, -0.6]], 0.008, 'cu');   // earth lead
    // Fence with posts, and a double gate on the -x side
    const m = P.fenceM, fx0 = -Lt / 2 - m - 0.6, fx1 = xr + rr + m * 0.8 - 0.45, fy = Wt / 2 + m + (P.conn === 'hbridge' ? 0 : 1.3), fh = 2.4, gw = Math.min(2 * fy - 1, 3.0);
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
    // The gate's lock: a key interlock lock that takes the key the earthing switch frees
    d.box(fx0 - 0.06, 0, 1.16, 0.036, 0.27, 0.09, 'steelw');
    d.box(fx0 - 0.085, -0.09, 1.07, 0.04, 0.09, 0.12, 'brass');
    // On the gate: danger, and the stored charge notice (wait, then earth)
    placard(g, [fx0 - 0.065, gw / 4, 1.36], [-1, 0, 0], 0.3, 0.2, 'hv', { back: 'sign' });
    placard(g, [fx0 - 0.065, gw / 4, 1.0], [-1, 0, 0], 0.3, 0.2, 'cap', { back: 'sign' });
    return { prims: g.p, term, foot: { x: Math.max(-fx0, fx1), y: fy }, gate: { x: fx0, w: gw }, plan: { series: plan.ns, parallel: plan.np, cans: 3 * plan.ns * plan.np, kvar: Math.round(can.kvar), stacks: S } };
  },
});
