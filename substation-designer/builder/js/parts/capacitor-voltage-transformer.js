/* Capacitor voltage transformer (cvt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other instrument transformers is in instr.js. */

import { Detail, bolt } from './detail.js';
import { def, SUPH, SUPPORT, MAT, Geo, support } from './common.js';
import { CREEP, cvtStack, cvtC, cvtDims, base, tbox, flange, marshal, casting, plate } from './instr.js';

def({
  type: 'cvt', name: 'Capacitor voltage transformer', short: 'Capacitor VT', group: 'instr', desig: 'T5', role: 'shunt', kind: 'bay',
  params: [SUPH, CREEP,
    { k: 'stackH', label: 'Capacitor stack height', unit: 'm', min: 0.4, max: 9, step: 0.05, def: (c, P) => cvtStack(c, P), tip: 'Makers\' unit lengths at 25 mm/kV, longer for heavier pollution. CVTs are made from 72.5 kV (IEC 61869-5); below it use an inductive VT.' },
    { k: 'units', label: 'Capacitor units', min: 1, max: 5, step: 1, def: (c, P) => Math.max(1, Math.min(5, Math.ceil(P.stackH / 1.45 - 0.02))), tip: 'Sealed divider sections stacked flange on flange. Makers build them up to about 1.4 m long, so the stack length sets how many: one to 170 kV, two to 362 kV, three above, one more on a long creepage stack.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' }, MAT,
    { k: 'hf', label: 'Carrier (HF) terminal', opts: [['no', 'None'], ['yes', 'Fitted on every phase'], ['L1L2', 'On L1 and L2'], ['L2L3', 'On L2 and L3'], ['L1L3', 'On L1 and L3'], ['L1', 'On L1'], ['L2', 'On L2'], ['L3', 'On L3']], def: () => 'no', tip: 'Couples power line carrier through the CVT\'s terminal box. Fit it on the phases with a line trap; a line bay drawn with a trap has it.' },
    { k: 'ratio', label: 'Ratio', text: true, def: c => `${c.kv}/√3 : 0.11/√3 : 0.11/√3 kV`, tip: 'Primary over the secondary windings, in kV.' },
    { k: 'cls', label: 'Class', text: true, def: () => '0.2/3P', tip: 'Metering class, then protection class.' },
    { k: 'C', label: 'Capacitance', unit: 'pF', min: 1000, max: 20000, step: 100, def: c => cvtC(c), tip: 'Of the whole divider. Sets the carrier coupling and the burden it can carry.' }],
  len: () => 1.2,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, term = [], n = Math.max(1, Math.round(P.units));
    const D = cvtDims(c, P), z0 = D.z0, top = D.top;
    const sup = support(g, ctx, P, [0], z0);
    /* Capacitor housings: every unit is a sealed divider section in its own insulator, a cast
       aluminium flange at each end (GE OTCF flanges 287 to 327 mm), so a joint between two units
       is a bolted pair of flanges. Each unit carries the same share of the stack. */
    const Rf = 0.13 + 0.00008 * c.Um, rc = Rf * 0.82, rs = rc + 0.055 + 0.00003 * c.Um;
    const uL = P.stackH / n, fh = Math.min(0.045, uL * 0.12);
    // The electromagnetic unit's cast tank: one size at every Um (it works at the divider's
    // intermediate voltage), on a 600 mm base plate bolted down on a 450 mm square (Pfiffner ECF)
    const T = 0.26, hf = k => P.hf !== 'no' && (P.hf === 'yes' || String(P.hf).includes('L' + (k + 1)));
    const bw = 0.28, xb = T + bw / 2;
    ctx.ph.forEach((y, k) => {
      const carrier = hf(k), d = new Detail(g);
      base(g, y, z0, 0.6);
      for (const u of [-0.225, 0.225]) for (const v of [-0.225, 0.225]) bolt(g, [u, y + v, z0 + 0.04]);
      g.box(0, y, z0 + 0.04, 2 * T, 2 * T, D.He - 0.05, 'tank');
      // Cover bolted on a lip all round, the divider's base flange on it
      g.box(0, y, z0 + D.He - 0.01, 2 * T + 0.05, 2 * T + 0.05, 0.05, 'tank');
      for (const u of [-1, 0, 1]) for (const s of [-1, 1]) {
        bolt(g, [u * T * 0.85, y + s * (T + 0.012), D.zb]);
        if (u) bolt(g, [s * (T + 0.012), y + u * T * 0.85, D.zb]);
      }
      // Lifting lugs either side under the cover, each with its eye
      for (const s of [-1, 1]) {
        g.box(0, y + s * (T + 0.015), z0 + D.He - 0.14, 0.1, 0.03, 0.12, 'tank');
        d.cylAx([0, y + s * (T + 0.002), z0 + D.He - 0.06], [0, y + s * (T + 0.032), z0 + D.He - 0.06], 0.022, 'steelw');
      }
      // Rear face (away from the terminal box): the EMU's oil sight glass, the oil sample plug
      // and drain valve near the bottom, and the main earth pad (GE OTCF, Arteche DFK)
      const zs = z0 + 0.04 + (D.He - 0.05) * 0.62;
      d.cylAx([-T, y + 0.1, zs], [-T - 0.018, y + 0.1, zs], 0.05, 'steelw');
      d.cylAx([-T - 0.018, y + 0.1, zs], [-T - 0.022, y + 0.1, zs], 0.036, 'glass');
      d.box(-T - 0.022, y + 0.1, zs - 0.004, 0.004, 0.05, 0.008, 'warn');
      d.cylAx([-T, y - 0.12, z0 + 0.11], [-T - 0.07, y - 0.12, z0 + 0.11], 0.02, 'brass');
      d.cylAx([-T - 0.07, y - 0.12, z0 + 0.11], [-T - 0.095, y - 0.12, z0 + 0.11], 0.026, 'steel').hex = true;
      d.cylAx([-T - 0.04, y - 0.12, z0 + 0.11], [-T - 0.04, y - 0.12, z0 + 0.17], 0.006, 'steelw');
      d.cylAx([-T, y + 0.12, z0 + 0.12], [-T - 0.03, y + 0.12, z0 + 0.12], 0.016, 'steel').hex = true;
      g.box(-T - 0.02, y - 0.12, z0 + 0.19, 0.04, 0.1, 0.12, 'steel');
      for (const v of [-0.03, 0.03]) bolt(g, [-T - 0.04, y - 0.12 + v, z0 + 0.25], [-1, 0, 0], 0.01);
      // Rating plate on the side
      plate(g, [0.04, y - T - 0.001, z0 + 0.185], [0, -1, 0], 0.18, 0.12);
      // Secondary terminal box on the front, warmed by the tank (no heater): the terminals, the
      // ferroresonance damping device under its sealed cover and, on a carrier phase, the drain
      // coil and its spark gap are inside. A larger box on a carrier phase.
      const hb = Math.min(0.5, D.He - 0.12), bd = carrier ? 0.5 : 0.42, zt = z0 + 0.1;
      tbox(g, xb, y, zt, bw, bd, hb);
      if (carrier) {
        /* Carrier (PLC) coupling: the divider's low voltage end comes out through a small carrier
           bushing on the box's side to the coaxial cable for the line matching unit, and the
           carrier earthing switch's padlockable lever is on the box face: down earths the
           carrier terminal (out of service), up is open, the way it stands in service. */
        const zh = zt + hb * 0.62, ye = y + bd / 2;
        g.insAx([xb + 0.04, ye, zh], [xb + 0.04, ye + 0.12, zh], 0.034, 0.018, 'porc');
        d.cylAx([xb + 0.04, ye + 0.12, zh], [xb + 0.04, ye + 0.16, zh], 0.009, 'brass');
        d.cylAx([xb + 0.04, ye + 0.14, zh], [xb + 0.04, ye + 0.15, zh], 0.016, 'brass').hex = true;
        g.tube([[xb + 0.04, ye + 0.16, zh], [xb + 0.04, ye + 0.19, zh - 0.04], [xb + 0.04, ye + 0.19, z0 - 0.1], [xb + 0.15, ye + 0.19, -0.1], [xb + 0.9, ye + 0.19, -0.3]], 0.011, 'cable');
        const xf = xb + bw / 2, zl = zt + hb * 0.28, yl = y - bd * 0.28;
        d.cylAx([xf, yl, zl], [xf + 0.035, yl, zl], 0.028, 'steelw');
        d.cylAx([xf + 0.035, yl, zl], [xf + 0.05, yl, zl], 0.018, 'steel');
        d.cylAx([xf + 0.045, yl, zl], [xf + 0.045, yl, zl + 0.17], 0.01, 'warn');
        d.cyl(xf + 0.045, yl, zl + 0.17, 0.016, 0.04, 'rubber');
        d.box(xf + 0.02, yl + 0.045, zl - 0.02, 0.03, 0.012, 0.05, 'steel');
        d.box(xf + 0.006, yl, zl + 0.05, 0.004, 0.07, 0.03, 'sign');
      }
      // The capacitor divider: the base flange on the cover, then the units
      let z = D.zb;
      flange(g, y, z, Rf * 1.06);
      z += 0.05;
      for (let i = 0; i < n; i++) {
        // One bolt circle per joint: the bolts run through both flanges
        if (i) flange(g, y, z, Rf, 'alu', fh); else g.cyl(0, y, z, Rf, fh, 'alu');
        const q = g.ins(0, y, z + fh, uL - 2 * fh, rs, rc, P.mat);
        q.sh = 'slim'; q.n = Math.max(3, Math.round((uL - 2 * fh) / (P.mat === 'poly' ? 0.05 : 0.058)));
        for (const [za, up] of [[z + fh, 1], [z + uL - fh, -1]]) d.rev([0, y, za], [0, 0, up], [[0, Rf * 1.0], [fh * 0.5, Rf * 1.02], [fh * 0.9, rc * 1.24], [fh * 0.9, rc]], 'alu', 24);
        g.cyl(0, y, z + uL - fh, Rf, fh, 'alu');
        z += uL;
        // Between units the two flanges meet on a gasket, bolted through both
        if (i < n - 1) d.cyl(0, y, z - 0.003, Rf * 0.98, 0.006, 'rubber');
      }
      /* The top: the cast housing over the last unit's stainless metal bellows (the oil
         expansion) and the compression spring, a domed cover, the oil level window facing the
         terminal box side, and the line terminal, a flat four-hole pad on a stem. */
      const Rh = Rf * 1.04, hh = 0.13;
      casting(g, y, z, [[0, Rh + 0.004], [0.022, Rh + 0.008, 0.004], [0.024, Rh], [hh - 0.014, Rh], [hh - 0.012, Rh + 0.012, 0.003], [hh + 0.006, Rh + 0.012, 0.003], [hh + 0.008, Rh * 0.98], [hh + 0.022, Rh * 0.96, 0.02], [hh + 0.06, Rh * 0.45, 0.03], [hh + 0.062, 0]], 'alu',
        [[0, hh, Rh], [hh, 0.06, Rh, Rh * 0.45]]);
      const zw = z + hh * 0.55;
      d.cylAx([Rh - 0.01, y, zw], [Rh + 0.012, y, zw], 0.034, 'steelw');
      d.cylAx([Rh + 0.012, y, zw], [Rh + 0.016, y, zw], 0.026, 'glass');
      d.box(Rh + 0.016, y, zw - 0.004, 0.003, 0.03, 0.008, 'warn');
      g.cyl(0, y, z + hh + 0.06, 0.035, 0.09, 'alu');
      g.box(0, y, z + D.cap + 0.1, 0.12, 0.12, 0.03, 'alu');
      for (const u of [-0.028, 0.028]) for (const v of [-0.028, 0.028]) d.cyl(u, y + v, z + D.cap + 0.13, 0.009, 0.006, 'steelw');
      /* A corona ring from 245 kV (GE fits an electrode from 245 kV, Pfiffner from 420 kV),
         round the top housing on three stays, a heavier tube from 420 kV */
      const Rg = 0.25 + 0.0004 * c.Um, rg = c.Um >= 245, rt = c.Um >= 420 ? 0.05 : 0.04, zr = z - 0.06;
      if (rg) {
        g.ring(0, y, zr, Rg, rt);
        for (let i = 0; i < 3; i++) { const a = i * 2 * Math.PI / 3 + 0.5; g.tube([[Math.cos(a) * Rh, y + Math.sin(a) * Rh, z + 0.06], [Math.cos(a) * Rg, y + Math.sin(a) * Rg, zr]], 0.015, 'alu'); }
      }
      term.push({ t: [0, y, z + D.cap + 0.12] });
      ctx.live.push({ k, lowZ: rg ? zr - rt : z, insBase: D.zb, halfW: rg ? Rg + rt : Math.max(0.22, rs) });
    });
    marshal(g, sup, ctx, xb, z0 + 0.06, z0);
    return { prims: g.p, term };
  },
});
