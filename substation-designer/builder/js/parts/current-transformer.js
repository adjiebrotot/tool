/* Current transformer (ct): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other instrument transformers is in instr.js.

   The parts follow the makers' outdoor units (Pfiffner JOF and JGF, GE OSKF, Hitachi Energy IMB,
   Trench, Arteche), generalised:
   - Oil-paper units are hermetically sealed. A stainless steel bellows above the head takes up
     the oil's expansion, and a window in its cover shows where the bellows stands between the
     min and max marks. There is no gauge: a sealed oil unit has no pressure to read.
   - An SF6 top-core unit has no bellows. Its head carries a rupture disc under a cover, and its
     base a temperature-compensated density monitor beside the filling valve.
   - The primary changeover (1:2 or 1:2:4) is a link plate bolted on one side of the head, fitted
     only where the ratio's primary currents step that way; any other dual ratio is a secondary tap.
   - The primary terminals are sized by the rated primary current, not by voltage.
   - The base carries the secondary terminal box, the oil drain and sampling valve, two earthing
     terminals, the rating plate and the lifting lugs, and is bolted down at four corners. */

import { Detail, bolt, stays, dial, face, flangeDetail } from './detail.js';
import { def, SUPH, r2, SUPPORT, MAT, Geo, insR, support } from './common.js';
import { CREEP, ctInsH, ctTank, base, flange, bellows, ctHead, tbox, marshal } from './instr.js';

/* The primary currents in the ratio field, largest first ("2000-1000/1 A" gives [2000, 1000]).
   Empty where the field has none. */
export function ctPrimaries(ratio) {
  const head = String(ratio || '').split('/')[0];
  return head.split(/[-–:]/).map(s => parseFloat(s.replace(/[^\d.]/g, ''))).filter(v => v > 0).sort((a, b) => b - a);
}
// A primary changeover: two or three primary currents, each half the one before (1:2, 1:2:4)
export const ctReconnect = ip => ip.length >= 2 && ip.length <= 3 && ip.every((v, i) => !i || Math.abs(ip[i - 1] / v - 2) < 0.02);
/* Terminal size against rated current: about a 4-hole palm at 1250 A, a heavier stem and pad
   on the 3150 to 4000 A units, a lighter one below 800 A. */
export const ctTermK = I => Math.min(1.6, Math.max(0.8, Math.sqrt(I / 1250)));

/* Primary terminals P1 and P2: the stem through the head, its boss and sealing nut, a flat palm
   each side and the barrel the conductor clamp bolts to, with the P1/P2 plates beside them. The
   connection point stays at Rh + 0.33 whatever the size, so the conductors meet it as before. */
function terminals(g, y, zm, Rh, k) {
  const k1 = Math.min(k, 1.3), rs = 0.05 * k, rb = 0.07 * k, pw = 0.12 * k1, pt = 0.03 * Math.sqrt(k), br = 0.014 * k1;
  g.cylAx([-(Rh + 0.14), y, zm], [Rh + 0.14, y, zm], rs, 'alu');
  const d = new Detail(g);
  for (const s of [-1, 1]) {
    g.cylAx([s * Rh, y, zm], [s * (Rh + 0.12), y, zm], rb, 'alu');
    g.box(s * (Rh + 0.2), y, zm - pt / 2, 0.16, pw, pt, 'alu');
    for (const u of [-0.05, 0.05]) for (const v of [-0.3, 0.3]) bolt(g, [s * (Rh + 0.2) + u, y + v * pw, zm + pt / 2], undefined, br);
    g.cylAx([s * (Rh + 0.24), y, zm], [s * (Rh + 0.33), y, zm], 0.04 * k1, 'alu', 0.03 * k1);
    d.cylAx([s * (Rh + 0.04), y, zm], [s * (Rh + 0.07), y, zm], rb * 1.2, 'steel').hex = true;
    for (const v of [-0.3, 0.3]) d.cyl(s * (Rh + 0.2), y + v * pw, zm - pt / 2 - 0.045, br * 0.85, 0.045, 'steel');
    d.box(s * (Rh + 0.2), y, zm - pt / 2 - 0.012, 0.16, pw, 0.012, 'steel');
    const xp = s * Rh * 0.62;
    d.box(xp, y + Math.sqrt(Rh * Rh - xp * xp) + 0.002, zm + 0.02, 0.06, 0.004, 0.04, 'sign');
  }
}

/* Oil level indicator in the bellows cover: a framed window on the +y face, the float marker
   between the min and max ticks. r is the cover's radius, z0 and h its foot and height. */
function oilWindow(g, y, z0, r, h) {
  const { panel } = face(g, [0, y + r, z0 + h * 0.16], [0, 1, 0]);
  const wh = h * 0.64, ww = Math.min(0.08, r * 0.35);
  panel(0, 0, ww + 0.024, wh + 0.024, 0.004, 0.012, 'steelw');
  panel(0, 0.012, ww, wh, 0.016, 0.004, 'glass');
  for (const f of [0.12, 0.88]) panel(ww * 0.62, 0.012 + wh * f, ww * 0.4, 0.006, 0.02, 0.003, 'sign');
  panel(0, 0.012 + wh * 0.5, ww * 0.8, Math.max(0.01, wh * 0.08), 0.017, 0.006, 'indC');
}

/* The top of an SF6 unit's head, where an oil unit has its bellows: a domed cover and the rupture
   disc in its cap, vented at the sides so a burst blows sideways. Gives back its top. */
function sf6Top(g, y, z, Rh) {
  const rc = Rh * 0.55, rd = Math.min(0.12, rc * 0.45);
  g.cyl(0, y, z, rc, 0.06, 'alu', rc * 0.8);
  g.cyl(0, y, z + 0.06, rd * 1.25, 0.05, 'alu');
  flangeDetail(g, 0, y, z + 0.06, rd * 1.25, 0.05);
  g.cyl(0, y, z + 0.11, rd * 1.1, 0.06, 'alu', rd * 0.9);
  const d = new Detail(g);
  for (const t of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) d.box(Math.cos(t) * rd * 1.07, y + Math.sin(t) * rd * 1.07, z + 0.125, 0.03, 0.03, 0.02, 'steelw', t);
  return z + 0.17;
}

/* The CT's base fittings on a housing of radius R and height hb from z0: lifting lugs either
   side, two earthing terminals away from the box, the secondary terminal box at xb, the rating
   plate, and the oil drain and sampling valve (oil) or the density monitor and filling valve (SF6). */
function ctBase(g, y, z0, R, xb, hb, sf6) {
  for (const s of [-1, 1]) {
    g.box(0, y + s * R, z0 + hb * 0.85, 0.1, 0.03, 0.1, 'steel');
    bolt(g, [0, y + s * (R + 0.015), z0 + hb * 0.85 + 0.05], [0, s, 0]);
  }
  const at = f => [R * f, Math.sqrt(R * R - (R * f) ** 2)];
  for (const s of [-1, 1]) {
    const [xx, yy] = at(-0.85);
    g.box(xx - 0.01, y + s * yy, z0 + 0.06, 0.04, 0.08, 0.1, 'steel');
    for (const v of [0.085, 0.125]) bolt(g, [xx - 0.03, y + s * yy, z0 + v], [-1, 0, 0], 0.01);
  }
  tbox(g, xb, y, z0 + 0.1, 0.26, 0.4, Math.min(0.42, hb));
  const d = new Detail(g);
  { const [xx, yy] = at(-0.3); d.box(xx, y - yy - 0.003, z0 + hb * 0.38, 0.12, 0.004, 0.08, 'sign'); }
  const yf = y + R;
  if (sf6) {
    const zd = z0 + hb * 0.45;
    d.cylAx([0, yf - 0.02, zd], [0, yf + 0.05, zd], 0.012, 'steel');
    dial(g, [0, yf + 0.08, zd], [0, 1, 0], 0.06);
    const [xx, yy] = at(0.45);
    d.cylAx([xx, y + yy - 0.01, z0 + 0.1], [xx, y + yy + 0.05, z0 + 0.1], 0.018, 'brass').hex = true;
    d.cylAx([xx, y + yy + 0.05, z0 + 0.1], [xx, y + yy + 0.08, z0 + 0.1], 0.022, 'steelw');
  } else {
    d.cylAx([0, yf - 0.02, z0 + 0.07], [0, yf + 0.03, z0 + 0.07], 0.022, 'brass').hex = true;
    d.cylAx([0, yf + 0.03, z0 + 0.07], [0, yf + 0.07, z0 + 0.07], 0.014, 'brass');
    d.cylAx([0, yf + 0.07, z0 + 0.07], [0, yf + 0.095, z0 + 0.07], 0.02, 'steelw');
  }
}

// Hold-down bolts at the four corners of a base plate of side s
function holdDown(g, y, z0, s) {
  const e = s / 2 - 0.05;
  for (const u of [-e, e]) for (const v of [-e, e]) bolt(g, [u, y + v, z0 + 0.04], undefined, 0.016);
}

def({
  type: 'ct', name: 'Current transformer', short: 'Current transformer', group: 'instr', desig: 'T1', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Design', opts: [['head', 'Top core (head)'], ['tank', 'Hairpin (tank)']], def: () => 'head', tip: '' , tipOpts: {
      head: 'the cores sit in a head on top of the insulator, the primary terminals either side of it.',
      tank: 'the cores sit in a tank at the bottom; the primary runs down the insulator and back in a hairpin.' } },
    { k: 'medium', label: 'Insulation medium', opts: [['oil', 'Oil and paper'], ['sf6', 'SF6 gas']], def: () => 'oil', when: P => P.variant !== 'tank',
      tip: 'An oil unit has a bellows above the head and an oil level window. An SF6 unit has a rupture disc on the head and a gas density monitor at the base. Hairpin units are oil.' },
    SUPH, CREEP,
    { k: 'headD', label: 'Head diameter', unit: 'm', min: 0.2, max: 2, step: 0.05, def: (c, P) => r2(P.variant === 'tank' ? 0.4 + 0.0008 * c.Um : 0.45 + 0.001 * c.Um) },
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 7, step: 0.05, def: (c, P) => ctInsH(c, P), tip: 'Flange to flange. The default puts P1/P2 where the makers\' tables do at this voltage and creepage.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    // SF6 units come with composite insulators as standard
    { ...MAT, def: (c, P) => P.medium === 'sf6' && P.variant !== 'tank' ? 'poly' : 'porc' },
    { k: 'ratio', label: 'Ratio', text: true, def: c => { const I = c.Irf || 1250; return `${I}-${Math.round(I / 2)}/1 A`; }, tip: 'Primary current (A) and the tapping, over the 1 A secondary. Taps of 1:2 or 1:2:4 change the primary, with a link plate on the head; others are secondary taps. The largest primary current sizes the terminals.' },
    { k: 'cores', label: 'Cores', text: true, def: () => '5P20, 5P20, 0.5, 0.2S', tip: 'Class of each core: protection, then metering.' },
  ],
  len: P => P.headD + 0.9,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], Rh = P.headD / 2;
    const sf6 = P.medium === 'sf6' && P.variant !== 'tank';
    const ip = ctPrimaries(P.ratio), tk = ctTermK(ip[0] || c.Irf || 1250);
    // The hairpin's insulator is a hollow bushing round both legs of the U-shaped primary, so it
    // has a far larger bore than the top-core type's, which only carries the secondary leads
    const ri0 = insR(P.insH), ri = P.variant === 'tank' ? { r: ri0.r * 1.2, rc: ri0.rc * 1.55 } : ri0;
    const sup = support(g, ctx, P, [0], z0);
    const xbs = P.variant === 'tank' ? ctTank(c).Rt + 0.13 : 0.22 + 0.0004 * c.Um + 0.13;
    ctx.ph.forEach((y, k) => {
      let zb, zc, zm, ztop;
      if (P.variant === 'tank') {
        // Hairpin: the cores in an earthed tank at the bottom with the secondary terminal box,
        // a small head on top with the expansion bellows and P1/P2 side by side.
        const { Rt, Ht, Hh, hbl } = ctTank(c), bs = 2 * Rt + 0.1;
        base(g, y, z0, bs);
        holdDown(g, y, z0, bs);
        g.cyl(0, y, z0 + 0.04, Rt, Ht * 0.8, 'tank');
        g.ring(0, y, z0 + 0.04 + Ht * 0.4, Rt, 0.02, 'tank');
        g.cyl(0, y, z0 + 0.04 + Ht * 0.8, Rt, Ht * 0.2, 'tank', ri.rc * 2);
        ctBase(g, y, z0 + 0.04, Rt, Rt + 0.13, Ht * 0.8, false);
        zb = z0 + 0.04 + Ht;
        flange(g, y, zb, ri.rc * 1.7);
        g.ins(0, y, zb + 0.05, P.insH, ri.r, ri.rc, P.mat); zc = zb + 0.05 + P.insH;
        flange(g, y, zc, ri.rc * 1.7);
        g.cyl(0, y, zc + 0.05, ri.rc * 1.7, Hh * 0.25, 'alu', Rh);
        g.cyl(0, y, zc + 0.05 + Hh * 0.25, Rh, Hh * 0.75, 'alu');
        zm = zc + 0.05 + Hh * 0.5;
        ztop = bellows(g, y, zc + 0.05 + Hh, Rh * 0.7, hbl);
        oilWindow(g, y, zc + 0.05 + Hh, Rh * 0.7, hbl);
      } else {
        // Top core: an earthed base with the secondary terminal box, the insulator carrying the
        // secondary leads down, the core head with P1/P2 either side, and on top its bellows (oil)
        // or its rupture disc (SF6).
        const Rb = 0.22 + 0.0004 * c.Um, { Hb, Hh } = ctHead(c), bs = Math.max(0.6, r2(2 * Rb + 0.14));
        base(g, y, z0, bs);
        holdDown(g, y, z0, bs);
        g.cyl(0, y, z0 + 0.04, Rb, Hb, 'tank');
        g.ring(0, y, z0 + 0.04 + Hb * 0.5, Rb, 0.015, 'tank');
        ctBase(g, y, z0 + 0.04, Rb, Rb + 0.13, Hb, sf6);
        g.cyl(0, y, z0 + 0.04 + Hb, Rb, 0.12, 'tank', ri.rc * 1.9);
        zb = z0 + 0.16 + Hb;
        flange(g, y, zb, ri.rc * 1.7);
        g.ins(0, y, zb + 0.05, P.insH, ri.r, ri.rc, P.mat); zc = zb + 0.05 + P.insH;
        flange(g, y, zc, ri.rc * 1.7);
        const hb = Hh * 0.3, zh = zc + 0.05 + Hh;
        g.cyl(0, y, zc + 0.05, ri.rc * 1.6, hb, 'tank', Rh);
        g.cyl(0, y, zc + 0.05 + hb, Rh, Hh - hb, 'tank');
        g.ring(0, y, zc + 0.05 + hb + (Hh - hb) * 0.5, Rh, 0.015, 'tank');
        g.cyl(0, y, zh, Rh, 0.1, 'tank', Rh * 0.55);
        zm = zc + 0.05 + hb + (Hh - hb) * 0.5;
        // Lifting eyes on the head's shoulder, across the bay from the terminals
        for (const s of [-1, 1]) {
          g.box(0, y + s * Rh * 0.78, zh + 0.03, 0.02, 0.08, 0.07, 'alu');
          new Detail(g).cylAx([-0.013, y + s * Rh * 0.78, zh + 0.07], [0.013, y + s * Rh * 0.78, zh + 0.07], 0.018, 'steelw');
        }
        if (sf6) ztop = sf6Top(g, y, zh + 0.1, Rh);
        else {
          const hbl = 0.16 + 0.0004 * c.Um;
          ztop = bellows(g, y, zh + 0.1, Rh * 0.55, hbl);
          oilWindow(g, y, zh + 0.1, Rh * 0.55, hbl);
        }
      }
      terminals(g, y, zm, Rh, tk);
      if (ctReconnect(ip)) {
        // Primary changeover housing on the head flank, a link plate per step bolted on its face
        const three = ip.length === 3;
        g.box(0, y - Rh - 0.04, zm, 0.34, 0.1, 0.2, 'cab');
        for (const x of three ? [-0.11, 0, 0.11] : [-0.09, 0.09]) {
          g.box(x, y - Rh - 0.1, zm, three ? 0.08 : 0.1, 0.012, 0.12, 'alu');
          for (const v of [0.03, 0.09]) bolt(g, [x, y - Rh - 0.106, zm + v], [0, -1, 0], 0.011);
        }
      }
      // A ring on the head where the maker fits one: from 245 kV on the hairpin (small head,
      // field concentrates), from 362 kV on the top-core head
      const ringR = (P.variant === 'tank' ? c.Um >= 245 : c.Um >= 362) ? Rh * 0.85 : 0;
      if (ringR) stays(g, 0, y, ztop - 0.08, ztop - 0.1, ringR);
      if (ringR) g.ring(0, y, ztop - 0.1, ringR, 0.04);
      term.push({ a: [-(Rh + 0.33), y, zm], b: [Rh + 0.33, y, zm] });
      ctx.live.push({ k, lowZ: zc, insBase: zb, halfW: Math.max(Rh + 0.14, ringR ? ringR + 0.04 : 0) });
    });
    marshal(g, sup, ctx, xbs, z0 + 0.1, z0);
    return { prims: g.p, term };
  },
});
