/* Transmission tower (tower): one component of the library, in a file of its own (library.js
   gathers them). The first support of an overhead line outside the substation, or any support
   along it, sized for the line's voltage. What it shares with the yard's steelwork (strain strings,
   bundles, earthwire peaks, the line's catenary) is in structures.js.

   Local frame: x along the line, +x towards the line and -x back towards the substation; y across
   it (+y the left looking along +x); z up from ground. A terminal (dead-end) structure strains the
   line on its +x side and the slack span from the substation's gantry on its -x side, with a
   jumper loop under each crossarm; a suspension structure carries the line through on I strings.

   Forms, as lines are built at each voltage (the default follows the line's Um):
     pole  up to 52 kV: a spun concrete pole, a double crossarm with the phases flat on composite
           strain insulators, a stay to an anchor behind it, a small earthwire spike on top
     mono  66 kV class: a tapered steel monopole, two circuits vertical on tubular arms
     dc    110 to 400 kV: a four-legged lattice tower, two circuits vertical on three crossarms a
           side (stepped outwards to keep the phase order in plan), one
           earthwire to 170 kV, two on an earthwire arm above
     sc    single circuits and cable transitions from 66 kV: a lattice portal (two
           tapered legs and a girder), one circuit flat, two earthwire peaks above the outer phases

   Sizes are orders of size from the clearances, not one utility's tower: the vertical phase
   spacing and arm reach grow with the line's phase to phase and phase to earth clearances
   (IEC 60071-2 Annex A, as EN 50341-1 takes them) and the insulator string, the bottom crossarm
   stands high enough for the ground clearance under a span's sag, and the totals land where
   published towers do (a 132 kV double circuit tower about 33 m tall on a 7 m base, crossarms
   about 9 m apart on a 400 kV one). Every figure is a parameter. */

import { norm, sub, lerp, roundedRun } from '../geo.js';
import { Detail, bolt, boltCircle } from './detail.js';
import { def, Geo, r2, classOf, clearanceN, interp } from './common.js';
import { strainLen, strainString, bundleN, bundleParts, lineStub, earthPeak } from './structures.js';

// The form a line of this Um is usually built on (a single circuit takes a portal from 66 kV)
export function formFor(Um, single = false) { return Um <= 52 ? 'pole' : single ? 'sc' : Um <= 72.5 ? 'mono' : Um <= 420 ? 'dc' : 'sc'; }
export const isFlat = form => form === 'pole' || form === 'sc';

/* By Um: [Um, v, a, hb, b0, ewH]
   dc    v vertical phase spacing, a crossarm reach from the tower axis, hb bottom crossarm height,
         b0 base width (leg centres), ewH earthwire peak over the top crossarm
   mono  the same, b0 the pole's base diameter
   sc    v the flat phase spacing, a unused, hb girder underside, b0 leg base along the line
   pole  v the flat phase spacing, hb the pole's height                                      */
const DC = [[72.5, 3.0, 2.8, 15, 4.5, 3.2], [123, 3.6, 3.6, 19, 6.0, 4.0], [145, 4.0, 4.0, 20, 6.5, 4.5], [170, 4.3, 4.3, 21, 7.0, 4.8],
  [245, 5.5, 5.5, 23, 8.0, 5.5], [300, 6.3, 6.0, 25, 8.8, 6.0], [362, 7.5, 6.8, 27, 9.5, 7.0], [420, 8.5, 7.5, 28, 10.5, 7.5], [550, 10, 8.5, 30, 12, 8]];
const MONO = [[72.5, 2.8, 2.3, 15, 0.75, 3.0], [145, 4.0, 3.4, 19, 1.1, 4.0], [245, 5.2, 4.6, 23, 1.4, 5.0]];
const SC = [[72.5, 2.4, 0, 11, 2.2, 2.5], [145, 4.2, 0, 15, 3.0, 3.5], [245, 6.0, 0, 19, 4.0, 4.5], [300, 7.0, 0, 21, 4.8, 5.0], [420, 9.0, 0, 24, 6.0, 6.0], [550, 11, 0, 28, 7.5, 7.0]];
const POLE = [[36, 1.2, 0, 12.5, 0.36, 1.2], [72.5, 1.9, 0, 15.5, 0.5, 1.5]];
const TABLE = { dc: DC, mono: MONO, sc: SC, pole: POLE };
export function towerDims(form, Um) {
  const [v, a, hb, b0, ewH] = interp(TABLE[form] || DC, Um);
  return { v: r2(v), a: r2(a), hb: r2(hb), b0: r2(b0), ewH: r2(ewH) };
}
const umOf = kv => classOf(kv).Um;

def({
  type: 'tower', name: 'Transmission tower', short: 'Transmission tower', group: 'line', desig: 'TW1', kind: 'item',
  grips: { rot: true },
  params: [
    { k: 'kv', label: 'Line voltage', unit: 'kV', min: 11, max: 800, step: 1, def: c => c.kv || 132, tip: 'Sets the clearances, the insulator strings and the default form and sizes.' },
    { k: 'form', label: 'Structure', opts: [['pole', 'Concrete pole, one circuit flat'], ['mono', 'Steel monopole, two circuits'], ['dc', 'Lattice tower, two circuits'], ['sc', 'Lattice portal, one circuit flat']], def: (c, P) => formFor(umOf(P.kv)), tip: '', tipOpts: {
      pole: 'distribution and subtransmission to 52 kV: a spun concrete pole with a crossarm, stayed at a terminal.',
      mono: 'a tapered steel pole with three arms a side, usual at 66 kV and in towns up to 132 kV.',
      dc: 'four legs, three crossarms a side, the usual double circuit line from 110 to 400 kV.',
      sc: 'two legs and a girder carrying one circuit flat: 500 kV lines, and the cable to overhead transition from 66 kV.' } },
    { k: 'duty', label: 'Duty', opts: [['term', 'Terminal (dead end)'], ['susp', 'Suspension']], def: () => 'term', tip: '', tipOpts: {
      term: 'the line is strained off on tension strings, the slack span to the substation on the other side, jumpers under the arms.',
      susp: 'the line passes through on I strings, as at most towers along a route.' } },
    { k: 'circ', label: 'Circuits strung', opts: [['2', 'Both sides'], ['l', 'Left arms only'], ['r', 'Right arms only']], def: () => '2', when: P => !isFlat(P.form), tip: 'Left and right looking along the line, away from the substation. A double circuit tower is often strung one side first.' },
    { k: 'hb', label: 'Bottom crossarm height', unit: 'm', min: 6, max: 80, step: 0.5, def: (c, P) => towerDims(P.form, umOf(P.kv)).hb, tip: 'From ground to the underside of the lowest crossarm (the girder of a portal, the top of a pole). Sets the ground clearance under the span.' },
    { k: 'v', label: 'Phase spacing', unit: 'm', min: 0.6, max: 20, step: 0.1, def: (c, P) => towerDims(P.form, umOf(P.kv)).v, tip: 'Between crossarms up the tower, or between phases across a flat one.' },
    { k: 'a', label: 'Crossarm reach', unit: 'm', min: 1, max: 15, step: 0.1, def: (c, P) => towerDims(P.form, umOf(P.kv)).a, when: P => !isFlat(P.form), tip: 'From the tower axis to the insulator attachment. The middle and upper arms reach 15% and 30% further to separate the phases in plan.' },
    { k: 'ins', label: 'Insulator string length', unit: 'm', min: 0.3, max: 9, step: 0.05, def: (c, P) => strainLen(umOf(P.kv)), tip: 'With its fittings. Doubled strings from 300 kV.' },
    { k: 'ew', label: 'Earthwires', min: 0, max: 2, step: 1, def: (c, P) => P.form === 'sc' || (P.form === 'dc' && umOf(P.kv) > 170) ? 2 : 1, tip: 'Overhead shield wires on the peaks. The first kilometre or two out of a substation is shielded even where the rest of the line is not.' },
    { k: 'cable', label: 'Line connections', opts: [['no', 'Open-air conductors on both sides'], ['yes', 'Cable to overhead transition']], def: () => 'no', when: P => isFlat(P.form), tip: 'Three sealing ends and their arresters on the structure, the cable coming up out of the ground to them and jumpered up to the line.' },
    { k: 'mat', label: 'Insulators', opts: [['glass', 'Glass cap and pin discs'], ['porc', 'Porcelain discs'], ['poly', 'Composite long rods']], def: (c, P) => umOf(P.kv) <= 72.5 ? 'poly' : 'glass' },
    { k: 'span', label: 'Line shown beyond', unit: 'm', min: 0, max: 200, step: 1, def: () => 8, tip: 'Length of the line drawn on from the tower, towards the next one.' },
    { k: 'back', label: 'Line shown behind', unit: 'm', min: 0, max: 200, step: 1, def: (c, P) => isFlat(P.form) && P.cable === 'yes' ? 0 : 8, when: P => !isFlat(P.form) || P.cable !== 'yes', tip: 'On the substation side. A terminal tower near a substation takes the slack span from the gantry there.' },
  ],
  build(P, ctx = {}) {
    const g = new Geo(), dt = new Detail(g), Um = umOf(P.kv), k = classOf(P.kv), n = clearanceN(k.Um, k.LI, k.SI);
    const N = n.pe / 1000, Ls = Math.max(0.3, P.ins), nb = bundleN(Um), rc = (k.cond || 0.03) / 2;
    const term = { c1: [], c2: [], ew: [], cab: [] }, form = P.form, flat = isFlat(form), D = towerDims(form, Um);
    const strung = s => flat ? s === 1 : P.circ === '2' || (P.circ === 'l' ? s === 1 : s === -1);
    const trans = flat && P.cable === 'yes', tension = trans || P.duty !== 'susp';
    const put = (pts, tp, m = 'cond') => { for (const q of bundleParts(pts, nb, rc, Object.assign({ m }, tp || {}))) g.add(q); };
    // The pin sits under the crossarm, clear of its bottom chord. Match the slope of the
    // outgoing span and pull the other string towards its gantry, including the sag angle.
    const pin = form === 'sc' ? Math.max(1, 0.8 + 0.0015 * Um) / 2 : 0.2;
    const clamp = (p, target, sign) => {
      const d = target ? sub(target, p) : [sign, 0, 0];
      d[2] -= (target ? 0.1 : 0.16) * Math.hypot(d[0], d[1]);
      const u = norm(d);
      return p.map((v, i) => v + Ls * u[i]);
    };
    /* One phase at its attachment A (the underside of the arm tip, or of the girder): tension
       strings each way and a jumper loop under the arm, or an I string; the line on out of it
       towards +x (and back towards -x when shown). Gives the substation side point the slack
       span lands on (the dead end, or the clamp), and the line side dead end. */
    const phase = (A, list) => {
      const [x, y, z] = A;
      g.box(x, y, z - 0.1, 2 * pin + 0.06, 0.16, 0.14, 'steel');
      if (!tension) {
        const cl = [x, y, z - Ls];
        g.insAx([x, y, z - 0.15], [x, y, z - Ls + 0.2], 0.128, 0.03, P.mat);
        g.cylAx([x, y, z], [x, y, z - 0.15], 0.02, 'steel');
        g.cylAx(cl, [x, y, z - Ls + 0.2], 0.022, 'steel');
        g.cylAx([x - 0.2, y, cl[2]], [x + 0.2, y, cl[2]], 0.04, 'alu');     // suspension clamp
        if (P.span > 0) put(lineStub(cl, P.span, 1, 0));
        if (P.back > 0) put(lineStub(cl, P.back, 1, 0).map(p => [2 * cl[0] - p[0], p[1], p[2]]));
        list.push(cl);
        return { sub: cl, line: cl };
      }
      const frontPin = [x + pin, y, z - 0.08], rearPin = [x - pin, y, z - 0.08];
      const fwd = clamp(frontPin, null, 1);
      strainString(g, frontPin, fwd, Um, P.mat);
      if (P.span > 0) put(lineStub(fwd, P.span, 1, 0), { t0: 1.2, every: 12 });
      if (trans) { list.push(fwd); return { sub: fwd, line: fwd }; }
      const target = ctx.approach?.[list === term.c1 ? 'c1' : 'c2']?.[list.length];
      const back = clamp(rearPin, target, -1);
      strainString(g, rearPin, back, Um, P.mat);
      // The jumper joins both clamps in 3D, allowing for different string slopes and yaw.
      const sag = Math.max(0.6, N + 0.35 + Math.max(back[2], fwd[2]) - z);
      const jp = Array.from({ length: 19 }, (_, i) => {
        const t = i / 18, p = lerp(back, fwd, t);
        p[2] -= 4 * sag * t * (1 - t);
        return p;
      });
      put(jp, { t0: 0.6, t1: 0.6 });
      if (P.back > 0) put(lineStub(back, P.back, 1, 0).map(p => [2 * back[0] - p[0], p[1], p[2]]), { t0: 1.2, every: 12 });
      list.push(back);
      return { sub: back, line: fwd };
    };
    // Earthwire clamp at a peak: strained both ways at a terminal, on out with the line
    const shield = tip => {
      term.ew.push(tip);
      dt.cylAx([tip[0] - 0.35, tip[1], tip[2]], [tip[0] + 0.35, tip[1], tip[2]], 0.018, 'galv');
      if (P.span > 0) g.tube(lineStub(tip, P.span, 0.85, 0), 0.006, 'steelw');
      if (!trans && P.back > 0) g.tube(lineStub(tip, P.back, 0.85, 0).map(p => [2 * tip[0] - p[0], p[1], p[2]]), 0.006, 'steelw');
    };
    // A square pad and chimney under each leg, with its stub angle
    // The anti-climbing guard: a band of mesh panels round the body or the pole, wx by wy, h high
    const guard = (x, y, z, wx, wy, h) => {
      for (const s of [-1, 1]) { g.box(x + s * wx / 2, y, z, 0.03, wy, h, 'fence'); g.box(x, y + s * wy / 2, z, wx, 0.03, h, 'fence'); }
    };
    const footing = (x, y, w) => {
      g.box(x, y, -0.25, w, w, 0.25, 'conc');
      g.box(x, y, 0, w * 0.45, w * 0.45, 0.32, 'conc');
      dt.box(x, y, 0.32, 0.4 * w, 0.4 * w, 0.04, 'steel');
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(g, [x + sx * w * 0.14, y + sy * w * 0.14, 0.36]);
    };
    const out = { prims: g.p, term };

    if (form === 'pole') {
      // A spun concrete pole, a double crossarm of galvanised channels near its top, the phases
      // flat on composite strain insulators, a stay behind a terminal pole
      const H = P.hb, s = P.v, zc = H - 0.45, r0 = r2(0.13 + 0.0085 * H), rt = 0.1;
      // Offset the shaft between phases. A centred shaft cuts through the middle jumper.
      const yp = -s / 2;
      g.box(0, yp, -0.6, 0.9, 0.9, 0.6, 'conc');
      g.cyl(0, yp, 0, r0, H, 'conc', rt);
      for (const dx of [-0.13, 0.13]) {
        g.box(dx, 0, zc, 0.075, 2 * s + 0.6, 0.1, 'galv');
        for (const dy of [-0.42, 1.1]) {
          g.cylAx([dx, yp, zc - 0.8], [dx, yp + dy * s, zc], 0.026, 'galv');
          bolt(g, [dx, yp + dy * s, zc + 0.1]);
        }
      }
      for (const z of [zc - 0.85, zc]) g.cyl(0, yp, z, 0.145, 0.1, 'galv');
      [-s, 0, s].forEach(y => phase([0, y, zc], term.c1));
      if (P.ew === 1) {
        g.cyl(0, yp, H, 0.045, D.ewH, 'galv', 0.025);
        shield([0, yp, H + D.ewH]);
      } else if (P.ew > 1) {
        for (const y of [-s - 0.26, s + 0.26]) {
          const tip = [0, y, H + D.ewH];
          g.cylAx([0, yp, H], tip, 0.065, 'galv', 0.035);
          g.cylAx([0, y, zc + 0.1], tip, 0.035, 'galv');
          shield(tip);
        }
      }
      if (tension && (trans || P.back === 0)) {
        const anchor = [-0.75 * zc, yp, 0.3], eye = [-0.12, yp, zc - 0.8];
        g.tube([eye, anchor], 0.009, 'steelw');
        g.box(anchor[0], yp, -0.9, 0.5, 0.5, 0.9, 'conc');
        g.cyl(anchor[0], yp, 0, 0.012, 0.3, 'galv');
        g.cylAx(anchor, lerp(anchor, eye, 0.16), 0.045, 'warn');
      }
      if (trans) transition(-0.42, zc - Math.max(1.6, N + 1.3), [-s, 0, s], zc - N - 0.2, true);
      out.top = H + (P.ew > 0 ? D.ewH : 0);
      out.base = 0.9;
      out.foot = { x: 0.45, y: r2(s + 0.3) };
      return out;
    }

    const reach = i => P.a * (1 + 0.15 * i), shieldReach = reach(2) + Math.max(0.5, 0.12 * P.a);
    if (form === 'mono') {
      // A tapered steel pole on a bored pier; tubular arms three a side
      const zt = P.hb + 2 * P.v, Htop = zt + 0.6 + (P.ew > 0 ? D.ewH : 0), rb = D.b0 / 2, rt = Math.max(0.2, rb * 0.42);
      g.cyl(0, 0, -0.5, rb + 0.45, 0.8, 'conc');
      g.cyl(0, 0, 0.3, rb + 0.12, 0.05, 'steel');
      boltCircle(g, [0, 0, 0.35], rb + 0.06, 12, [0, 0, 1], 0.032);
      const rAt = z => rb + (rt - rb) * Math.min(1, z / Htop);
      // Slip joints between the tapered sections and collars at the arm roots.
      g.cyl(0, 0, 0.35, rb, Htop - 0.35, 'galv', rt);
      for (let z = 9; z < Htop - 2; z += 9) g.cyl(0, 0, z, rAt(z) + 0.025, 0.16, 'steel');
      for (let z = 3; z < zt; z += 0.4) dt.cylAx([-rAt(z), 0, z], [-rAt(z) - 0.18, 0, z], 0.012, 'steel');
      for (let i = 0; i < 3; i++) {
        const z = P.hb + i * P.v, a = reach(i);
        g.cyl(0, 0, z + 0.16, rAt(z) + 0.035, 0.35, 'steel');
        for (const s of [-1, 1]) {
          const r = rAt(z);
          g.cylAx([0, s * r * 0.8, z + 0.35], [0, s * a, z + 0.06], 0.15, 'galv', 0.07);
          g.cylAx([0, s * r * 0.8, z - 0.5], [0, s * a * 0.55, z + 0.2], 0.05, 'galv');
          if (strung(s)) phase([0, s * a, z], s > 0 ? term.c1 : term.c2);
        }
      }
      if (P.ew === 1) shield([0, 0, Htop]);
      else if (P.ew > 1) for (const y of [-shieldReach, shieldReach]) {
        const tip = [0, y, Htop];
        g.cylAx([0, 0, Htop - 0.1], tip, 0.11, 'galv', 0.05);
        g.cylAx([0, 0, Htop - 1.2], tip, 0.055, 'galv', 0.035);
        shield(tip);
      }
      guard(0, 0, 2.8, 2 * rAt(2.8) + 0.5, 2 * rAt(2.8) + 0.5, 0.3);   // anti-climb guard
      out.top = Htop;
      out.base = 2 * (rb + 0.45);
      out.foot = { x: rb + 0.45, y: r2(shieldReach + 0.1) };
      return out;
    }

    if (form === 'sc') {
      // A portal: two tapered lattice legs, a lattice girder across them carrying one circuit flat
      // (the middle phase between the legs), earthwire peaks above the outer phases
      const s = P.v, yl = r2(s * 0.5), gd = r2(Math.min(3, 1.2 + 0.003 * Um)), zb = P.hb, zg = zb + gd;
      const bw = D.b0, tw = r2(Math.max(1.0, 0.8 + 0.0015 * Um));
      for (const y of [-yl, yl]) {
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) footing(sx * bw / 2, y + sy * tw / 2, 1.2);
        g.lat([0, y, 0.35], [0, y, zb], bw, 'galv', { w2: tw, h: tw, h2: tw, br: 'x', hz: true, pan: tw * 1.6 });
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          dt.box(sx * tw / 2, y + sy * tw / 2, zb - 0.18, 0.12, 0.32, 0.36, 'steel');
        }
        if (P.ew > 1) shield(earthPeak(g, 0, Math.sign(y) * (s + 0.5), zg, D.ewH, tw, tw));
        guard(0, y, 2.6, bw * (1 - 2.6 / zg) + 0.6, tw + 0.6, 0.3);
      }
      if (P.ew === 1) shield(earthPeak(g, 0, 0, zg, D.ewH, tw, tw));
      const end = s + 0.5 + tw / 2;
      g.lat([0, -end, zb + gd / 2], [0, end, zb + gd / 2], tw, 'galv', { h: gd, br: 'z', hz: true, pan: gd * 0.65 });
      [-s, 0, s].forEach(y => phase([0, y, zb], term.c1));
      if (trans) transition(-Math.max(2.5, Ls + 1.2), Math.max(2.6, k.sup || 2.6), [-s, 0, s], zb - N - 0.3);
      out.top = zg + (P.ew > 0 ? D.ewH + 0.18 : 0);
      out.base = bw + 1.2;
      out.foot = { x: r2(out.base / 2), y: r2(s + 0.6 + tw / 2) };
      return out;
    }

    // Lattice, double circuit: a square tapered body to the bottom crossarm, a straighter one up
    // through the crossarms, crossarms tapering to their tips, the earthwire arm or peak on top
    const a3 = [0, 1, 2].map(reach), zs = [0, 1, 2].map(i => P.hb + i * P.v), b0 = D.b0;
    const bw = r2(Math.max(1.2, 0.8 + 0.25 * b0)), bt = r2(bw * 0.75), zTop = zs[2] + Math.min(2.2, 0.3 * P.v + 0.6);
    const wAt = z => z <= P.hb ? b0 + (bw - b0) * z / P.hb : bw + (bt - bw) * (z - P.hb) / (zTop - P.hb);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) footing(sx * b0 / 2, sy * b0 / 2, 1.0 + 0.04 * b0);
    // Cross-braced lower panels take the load to the four stubs. Above the waist
    // the panels shorten, with a horizontal tie at each change of bracing.
    const waist = P.hb * 0.55, midW = wAt(waist);
    g.lat([0, 0, 0.35], [0, 0, waist], b0, 'galv', { w2: midW, br: 'x', hz: true, pan: b0 * 0.55 });
    g.lat([0, 0, waist], [0, 0, P.hb], midW, 'galv', { w2: bw, br: 'k', pan: bw * 0.85 });
    g.lat([0, 0, P.hb], [0, 0, zTop], bw, 'galv', { w2: bt, h: bw, h2: bt, br: 'x', hz: true, pan: P.v / 2 });
    zs.forEach((z, i) => {
      const dA = r2(Math.min(2.6, 0.28 * a3[i] + 0.5));
      for (const s of [-1, 1]) {
        const w = wAt(z + dA / 2);
        g.lat([0, s * w / 2, z + dA / 2], [0, s * a3[i], z + 0.15], w, 'galv', { w2: 0.35, h: dA, h2: 0.3, br: 'z', hz: true, pan: 0.9 });
        if (strung(s)) phase([0, s * a3[i], z], s > 0 ? term.c1 : term.c2);
      }
    });
    if (P.ew > 1) {
      // An earthwire arm reaching over the outer phases, on a short peak
      const ze = zTop + D.ewH * 0.55, ye = shieldReach;
      g.lat([0, 0, zTop], [0, 0, ze], bt, 'galv', { w2: bt * 0.7, br: 'z' });
      g.lat([0, -ye, ze + 0.4], [0, ye, ze + 0.4], bt * 0.7, 'galv', { w2: bt * 0.7, h: 0.8, h2: 0.8, br: 'z' });
      for (const y of [-ye, ye]) shield([0, y, ze + 0.85]);
      out.top = ze + 0.85;
    } else if (P.ew > 0) {
      const tip = earthPeak(g, 0, 0, zTop, D.ewH, bt, bt);
      shield(tip);
      out.top = tip[2];
    } else out.top = zTop;
    // Anti-climbing guard round the body, step bolts up one leg, the number and danger plates
    guard(0, 0, 3.2, wAt(3.2) + 0.5, wAt(3.2) + 0.5, 0.35);
    for (let z = 3.8; z < P.hb; z += 0.45) { const w = wAt(z) / 2; dt.cylAx([-w, -w, z], [-w - 0.14, -w, z], 0.009, 'galv'); }
    g.box(-wAt(2.2) / 2 - 0.02, 0, 2.0, 0.02, 0.35, 0.45, 'sign');
    bolt(g, [-wAt(2.2) / 2 - 0.03, 0, 2.2], [-1, 0, 0], 0.012);
    out.base = b0 + 1.2;
    out.foot = { x: r2(out.base / 2), y: r2(Math.max(out.base / 2, shieldReach + 0.1)) };
    return out;

    /* Cable to overhead: a steel stand at x0 (-x of the structure) carrying three sealing ends at
       zp (their bases) under the phases ys, each with its arrester beside it; the cables rise out
       of the ground to them, and a jumper from each sealing end's top up to its phase's line side
       dead end, kept under zj (N clear of the steel above). */
    function transition(x0, zp, ys, zj, onPole) {
      const hT = r2(k.ins * 1.25), rT = 0.12 + 0.025 * hT, rCab = Math.max(0.025, (70 + 0.12 * Um) / 2000);
      const yLo = Math.min(...ys) - 0.7, yHi = Math.max(...ys) + 0.7;
      // On a pole: a crossarm under the line's, the arresters beside the sealing ends on it.
      // Else a stand: a deck on four legs with a handrail, the arresters behind the sealing ends
      const xa = onPole ? x0 : x0 - 0.9, dya = onPole ? 0.45 : 0;
      if (onPole) {
        g.box(x0 + 0.12, 0, zp - 0.1, 0.4, yHi - yLo, 0.1, 'galv');
        for (const dy of [-0.4, 0.4]) g.cylAx([-0.1, -P.v / 2, zp - 0.8], [x0 + 0.12, dy * 2, zp - 0.1], 0.022, 'galv');
      } else {
        g.box(x0 - 0.45, (yLo + yHi) / 2, zp - 0.12, 1.9, yHi - yLo, 0.1, 'galv');
        for (const xx of [x0 + 0.4, x0 - 1.3]) for (const yy of [yLo + 0.1, yHi - 0.1]) { g.box(xx, yy, -0.25, 0.7, 0.7, 0.4, 'conc'); g.box(xx, yy, 0.15, 0.14, 0.14, zp - 0.27, 'galv'); }
        g.box(x0 - 0.45, yLo + 0.1, zp + 1.0, 1.9, 0.05, 0.05, 'steel');
        g.box(x0 - 0.45, yHi - 0.1, zp + 1.0, 1.9, 0.05, 0.05, 'steel');
      }
      ys.forEach((y, i) => {
        const line = term.c1[i];
        // The sealing end: base plate, the cable gland under it, the insulator and its top fitting
        g.box(x0, y, zp - 0.02, 0.5, 0.5, 0.04, 'steel');
        g.cyl(x0, y, zp - 0.4, Math.max(0.08, rCab * 1.3), 0.38, 'alu');
        g.ins(x0, y, zp + 0.02, hT, rT * 1.6, rT, P.mat === 'poly' ? 'poly' : 'porc');
        const top = [x0, y, zp + 0.02 + hT + 0.12];
        g.cyl(x0, y, top[2] - 0.12, rT * 1.2, 0.12, 'alu');
        // Its arrester, behind it on the deck, teed to the sealing end's top
        const ha = r2(k.ins * 0.95 + 0.25), ya = y + dya;
        g.ins(xa, ya, zp + 0.02, ha, 0.11 + 0.02 * ha, 0.07, 'poly');
        g.tube([[xa, ya, zp + 0.02 + ha], [xa, ya, zp + 0.18 + ha], top], 0.012, 'cond');
        if (onPole) {
          // The cable down the back of the pole, in a steel guard over its last 3 m
          const yc = -P.v / 2 + (i - 1) * 0.11;
          g.tube([[x0, y, zp - 0.4], [x0, y, zp - 0.9], [-0.3, yc, zp - 1.6], [-0.3, yc, -1.2]], rCab, 'cable');
          term.cab.push([-0.3, yc, -1.2]);
          if (i === 1) g.box(-0.32, yc, 0, 0.26, 0.42, 3.0, 'steel');
          g.tube([[xa, ya, zp], [-0.2, ya * 0.3, zp - 0.3], [-0.2, ya * 0.3, 0.1]], 0.008, 'cu');
        } else {
          // The cable: up out of the ground in a guard to the gland, cleated to the leg
          g.tube([[x0, y, -1.2], [x0, y, zp - 0.4]], rCab, 'cable');
          g.box(x0, y, 0, 0.3, 0.3, Math.min(2.4, zp - 0.5), 'steel');
          g.tube([[xa, ya, zp], [xa - 0.3, ya, zp - 0.1], [xa - 0.3, ya, 0.1]], 0.008, 'cu');
          term.cab.push([x0, y, -1.2]);
        }
        // The jumper up to the line's dead end, under the steel
        if (line) {
          const zm = Math.min(zj, line[2] - 0.3);
          const bendZ = Math.max(top[2] + 0.18, zm);
          const pts = [top, [x0, y, bendZ], [line[0] - 0.6, y, bendZ], line];
          g.tube(roundedRun(pts, 0.5), rc, 'cond');
        }
      });
      term.c1 = [];   // nothing lands from the substation side: the cable comes in below
    }
  },
});
