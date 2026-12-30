/* Gas-to-air bushings for GIS (gab): one component of the library, in a file of its own (library.js gathers
   them). The enclosures it stands on are in gas-duct.js; the duct from the panel to it in gasduct.js.

   Where an overhead line or an outdoor conductor meets gas-insulated switchgear: three SF6-to-air
   bushings on a steel support beside the hall, the switchgear's own busduct brought out to them.

     bushing      a hollow insulator full of the duct's gas over a cast conical foot; a shield round its
                  head, a stud up through it and a flat pad on the stud, drilled to NEMA CC 1. By voltage from
                  Passoni & Villa, PABS bushings 72.5 to 800 kV (GE Vernova, PTR-0236, June 2020, pages 6
                  to 8): arcing distance 600 mm at 72.5 kV, 1260 at 100 to 170, 1980 at 245, 2200 at 300,
                  2750 at 362, 3300 at 420, 3830 at 550 and 5000 at 800; insulator to the stud's top 288 to
                  335 mm; shield 240 to 610 mm across; from 420 kV a corona ring 750 mm across, 1100 at 800
     core         between the sheds 213 mm at 145 kV, 222 at 245 and 336 at 420, scaled off Siemens' own
                  drawings (8DN8, E50001-G620-A122, 2011; 8DN9 and 8DQ1, 2014). ABB draws 232 at 145
                  (ELK-04 C, 2015). The other classes go with the shields of PABS. 36 kV is judged
     foot         180 mm high over its flange: 166 to 211 on the same drawings, whatever the voltage
     dry air      the insulator a size up (INMR, on hollow insulators for gases other than SF6)
     creepage     by the sheds first: deeper ones on the same insulator to 3.7 times its length, a longer
                  insulator past that. PPC Insulators' catalogue of hollow insulators allows 3.5 to
                  pollution level 2 and 4 above it, and PABS reaches 4 at 800 kV
     fan          to 170 kV: one three-phase enclosure ends in a head with three necks, the middle
                  bushing upright and the outer two leaning 45 degrees, terminals 1.69 m apart at 145 kV
                  (8DN8, section C-C, scaled off its 12200 mm)
     row          three upright bushings at the yard's phase spacing, a duct of its own to each
     enclosures   sizes, dry air's extra width and the way they run: gas-duct.js
     steel        a portal under the incoming duct, a column under each outer turn. One earth lead at
                  each, the three enclosures of a circuit bonded to each other where they arrive
                  (IEC 62271-203: the return current runs in them)
     gas          a density monitor for each gas zone (POWERGRID GIS specification), within easy reach
                  (EirGrid OFS-SSS-413)

   Judged, no source found: where the gas piping runs, the monitors at eye level, the ring's tube.

   Own frame: +x towards the panel that feeds it (the gas inlet), the conductors leave towards -x; the
   phases across, y; ground 0. */

import { Detail, bolts, boltCircle, placard } from './detail.js';
import { def, r2, Geo, interp, classOf, clearanceN, pedestal } from './common.js';
import { pad as terminalPad } from './shapes.js';
import { palmW, termT, gasMonitor } from './breakers.js';
import { CREEP } from './instr.js';
import { studR } from './breaker-dead-tank.js';
import { hangPlate, columnPlates, NUMBER } from './number-plates.js';
import { place, rounded, norm, add } from '../geo.js';
import { AIRB, headR, ringR, liveR, ductOf, levels, gearH, exitZ, go, joint, pipe, cover, run, bond, column, portal, portalHalf, portalTop, setDown, LOWEST } from './gas-duct.js';

const Z = [0, 0, 1], flat = q => { if (q) q.only2d = true; return q; }, rad = a => a * Math.PI / 180;
// Insulator length between its castings (PABS: arcing distance; 36 kV judged), the radius of its core, and from its top to the pad on the stud
const ARC = [[36, 0.45], [72.5, 0.6], [100, 1.26], [170, 1.26], [245, 1.98], [300, 2.2], [362, 2.75], [420, 3.3], [550, 3.83], [800, 5]];
const CORE = [[36, 0.07], [72.5, 0.085], [100, 0.106], [170, 0.106], [245, 0.113], [300, 0.113], [362, 0.155], [420, 0.168], [550, 0.225], [800, 0.235]];
const TIP = [[72.5, 0.288], [100, 0.293], [170, 0.293], [245, 0.307], [300, 0.295], [362, 0.333], [420, 0.335], [800, 0.335]];
const FOOT = 0.18, CF = 3.7;        // the cast foot; creepage over arcing distance the sheds are let reach
export const insLen = (hv, creep) => { const Um = classOf(hv).Um; return r2(Math.max(interp(ARC, Um)[0], creep * Um / 1000 / CF)); };
// One enclosure for the three phases, and a fan of bushings on it, as built (never over 245 kV)
export const isThree = P => P.enc === 'three' && P.hv <= 230;
export const isFan = P => isThree(P) && P.arr === 'fan';

/* The set's own figures: D the duct that comes in, S one phase's, zs the heights of the incoming
   enclosures and zi the lowest, xi where the inlet's flanges are, xb the bushings' line, tilt of the outer
   two, Lh the necks of the head, base each foot's place and dir its axis */
export function setOf(P) {
  const { Um, LI, SI } = classOf(P.hv), three = isThree(P), fan = isFan(P), D = ductOf(Um, three, P.gas), S = ductOf(Um, false, P.gas);
  const tip = interp(TIP, Um)[0], Lb = 0.03 + FOOT + P.bushL + tip, hw = liveR(Um, P.gas), t = fan ? rad(P.tilt) : 0, top = three ? 0 : 2 * D.f;
  // The necks run out until the flanges of two clear each other and their terminals hold Npp
  const Npp = clearanceN(Um, LI, SI).pp / 1000;
  const Lh = fan ? Math.max(D.r + 0.1, S.R / Math.tan(t / 2) + 0.02, (Npp + 2 * hw) / 2 / Math.sin(t / 2) - Lb) : D.r + 0.1;
  const E = three ? Lh : D.e, pp = fan ? (Lh + Lb) * Math.sin(t) : Math.max(P.pp, 2 * D.e + 0.1);
  const stack = fan ? (Lh + Lb) * Math.cos(t) : top + E + Lb, foot = stack - (tip + P.bushL) * Math.cos(t);
  const zi = Math.max(P.termZ - stack, 2.5 - foot, D.r + LOWEST), zs = levels(D, zi);
  return { Um, three, fan, D, S, tip, Lb, hw, t, Lh, E, pp, stack, zi, zs, zf: zi + top + E, hl: Math.max(S.R + 0.05, 0.28), ...(three ? { xi: 2, xp: [0, 1.6] } : { xi: D.e + 1.15, xp: [D.e + 0.45] }) };
}
// Where the set brings its terminals with the duct at the clear height the reader gave
const termAt = P => { const s = setOf({ ...P, termZ: 0 }); return Math.ceil((P.ductZ + s.D.R + s.stack) * 20) / 20; };

/* One bushing from the flange at b along its axis d: the cast foot, the insulator, the shield round its head,
   the stud and the pad the conductors land on, level and out to -x. Gives the terminal. */
function bushing(g, b, d, P, s, k) {
  const { Um, tip, S } = s, hf = FOOT, ka = P.gas === 'air' ? AIRB : 1, poly = P.mat === 'poly', tp = poly ? [1, 1] : [1.06, 0.86], cf = P.creep * Um / 1000 / P.bushL;
  const rc = interp(CORE, Um)[0] * ka, proj = Math.max(0.025, Math.min(0.12, (cf - 1) * (P.shedPitch || 60) / 1000 / 1.62)), r = rc + proj;
  const end = L => Math.min(r, rc * 1.22) * L, foot = end(tp[0]), head = end(tp[1]), p1 = go(b, d, hf), p2 = go(p1, d, P.bushL), p3 = go(p2, d, tip), R = S.R;
  flat(g.cylAx(b, p1, R, 'alu', foot + 0.02));
  g.rev(b, d, rounded([[0, R], [0.03, R], [0.03, R - 0.045], [0.05, R - 0.05, 0.01], [hf - 0.035, foot + 0.02, 0.02], [hf - 0.03, foot + 0.03], [hf, foot + 0.03], [hf, foot - 0.01]], 3), 'alu', 32);
  const heads = boltCircle(g, go(b, d, 0.03), R - 0.02, 2 * Math.round(3 + R * 13), d, 0.011);
  if (heads) heads.fine = true;
  Object.assign(g.insAx(p1, p2, r, rc, P.mat), { bare: true, sh: 'slim', tp });
  // The head: a clamping flange inside a turned shield, round edged (D5 of PABS), the stud through its cover
  const rs = studR(P.Ir), Rs = headR(Um, P.gas), h0 = -0.035, h1 = 0.1;
  flat(g.cylAx(go(p2, d, h0), go(p2, d, h1), Rs, 'alu'));
  g.rev(p2, d, rounded([[-0.02, head - 0.006], [-0.02, head + 0.012], [h0, head + 0.014], [h0, Rs, 0.03], [h1, Rs, 0.03], [h1, rs + 0.045], [h1 + 0.015, rs + 0.03], [h1 + 0.015, rs], [tip, rs], [tip, 0]], 3), 'alu', 32);
  const w = palmW(P.Ir), t = termT(P.Ir), four = P.Ir > 3150, L0 = rs + 0.012, T = [p3[0] - 0.235, p3[1], p3[2]];   // (at the pad's outer edge, so a lug lies on its holes and a conductor going down clears it)
  const q = flat(g.box(p3[0] - 0.12, T[1], T[2] - t, 0.24, w, t, 'alu'));
  q.phase = k;
  const holes = terminalPad(g, [p3[0] + L0, p3[1], p3[2] - t / 2], [-1, 0, 0], Z, 0.24 + L0, w, t, 'alu', { nx: four ? 4 : 2, ny: 2, p: 0.0445, r: 0.0072, back: L0 + rs });
  bolts(g, holes, Z, 0.012);
  bolts(g, holes.map(v => [v[0], v[1], v[2] - t]), [0, 0, -1], 0.012);
  if (ringR(Um)) {   // the corona ring over the shield, on a cross of flat bar held on the stud
    const rr = interp([[550, 0.06], [800, 0.09]], Um)[0], Rr = ringR(Um) - rr, m = go(p2, d, h1 + rr);
    flat(g.ring(...m, Rr, rr));
    g.ringAx(m, d, Rr, rr, 'alu', [12, 36]);
    const R4 = Rr, e = 0.022, u = norm([0, d[2], -d[1]]), v = norm(add([1, 0, 0], u));   // (square to a leaning bushing too)
    g.ext(m, d, 0.008, [[e, e], [e, R4], [-e, R4], [-e, e], [-R4, e], [-R4, -e], [-e, -e], [-e, -R4], [e, -R4], [e, -e], [R4, -e], [R4, e]], 'alu', { u: v });
  }
  return T;
}

def({
  type: 'gab', name: 'Gas-to-air bushings', short: 'Gas-to-air bushings', group: 'line', desig: 'GAB1', kind: 'item',
  params: [
    { k: 'hv', label: 'Voltage', unit: 'kV', min: 1, max: 800, step: 1, def: c => c.kv || 132 },
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 50, max: 12000, step: 50, def: (c, P) => (P.hv >= 100 ? 3150 : 2000), tip: 'Sizes the stud and its pad.' },
    { k: 'enc', label: 'Enclosure', opts: [['three', 'One for three phases'], ['single', 'One per phase']], def: (c, P) => (P.hv <= 161 ? 'three' : 'single'), when: P => P.hv <= 230 },
    { k: 'arr', label: 'Arrangement', opts: [['fan', 'Fan, outer two leaning'], ['row', 'Upright, in a row']], def: (c, P) => (isThree(P) ? 'fan' : 'row'), when: isThree },
    { k: 'mat', label: 'Insulation', opts: [['poly', 'Composite (silicone)'], ['porc', 'Porcelain']], def: () => 'poly' },
    CREEP,
    { k: 'gas', label: 'Gas', opts: [['sf6', 'SF\u2086'], ['c4', 'Fluoronitrile mixture'], ['air', 'Dry air']], def: () => 'sf6', tipOpts: { air: 'Enclosures about a quarter wider than for SF\u2086.' } },
    { k: 'bushL', label: 'Insulator length', unit: 'm', min: 0.4, max: 9, step: 0.01, def: (c, P) => insLen(P.hv, P.creep) },
    { k: 'pp', label: 'Terminal spacing', unit: 'm', min: 0.8, max: 16, step: 0.1, def: (c, P) => classOf(P.hv).p, when: P => !isFan(P) },
    { k: 'tilt', label: 'Outer bushings lean', unit: '\u00b0', min: 35, max: 60, step: 1, def: 45, when: isFan },
    { k: 'ductZ', label: 'Clear height under duct', unit: 'm', min: 2.5, max: 12, step: 0.05, def: (c, P) => { const D = ductOf(classOf(P.hv).Um, isThree(P), P.gas); return r2(exitZ(D, gearH(classOf(P.hv).Um)) - D.R); }, tip: 'At least 3.5 m in the yard and 5.5 m over a road.' },
    { k: 'termZ', label: 'Terminal height', unit: 'm', min: 2.5, max: 24, step: 0.05, def: (c, P) => termAt(P) },
    { k: 'supStyle', label: 'Support steel', opts: [['lattice', 'Lattice'], ['tube', 'Tubular']], def: () => 'lattice' },
  ],
  build(P) {
    const w = new Geo(), s = setOf(P), { D, S, zi, zs, zf, xi, pp } = s, style = P.supStyle, hv = [], half = portalHalf(D, zs, style);
    for (const x of s.xp) portal(w, x, zs, D, { style });
    if (s.three) {
      // The head: a length of the three-phase enclosure closed at its far end, a neck on it for each phase
      const c = [0, 0, zi], { hl, Lh } = s;
      w.cylAx([-hl, 0, zi], [hl, 0, zi], D.r, 'paint');
      cover(w, [-hl, 0, zi], [-1, 0, 0], D, true);
      joint(w, [hl, 0, zi], [1, 0, 0], D);
      pipe(w, [hl, 0, zi], [xi, 0, zi], D);
      for (const k of [-1, 0, 1]) {
        const a = s.fan ? k * s.t : k * Math.PI / 2, d = [0, Math.sin(a), Math.cos(a)], b = go(c, d, Lh);
        w.cylAx(c, b, S.r, 'paint');
        joint(w, b, d, S);
        if (s.fan || !k) hv.push(bushing(w, go(b, d, 0.03), d, P, s, k + 1));
        else {
          run(w, [b, [0, k * pp, zi], [0, k * pp, zf]], S, { a: false, b: zf - zi > S.e + 0.07 });
          hv.push(bushing(w, [0, k * pp, zf + 0.03], Z, P, s, k + 1));
        }
      }
    } else for (const k of [-1, 0, 1]) {
      // One duct a phase: the highest turns up under the middle bushing, the two below it out to the sides
      const z = zs[k < 0 ? 0 : k ? 1 : 2], p = k ? [[xi, 0, z], [0, 0, z], [0, k * pp, z], [0, k * pp, zf]] : [[xi, 0, z], [0, 0, z], [0, 0, zf]];
      run(w, p, D, { b: k && zf - z > D.e + 0.07 });
      hv.push(bushing(w, [0, k * pp, zf + 0.03], Z, P, s, k + 1));
    }
    if (!s.three) bond(w, xi - 0.16, zs, D);
    // A column under each outer turn, where the portal's own posts leave room for one
    const side = s.three ? S : D, legs = s.fan ? [] : [-1, 1].map(k => ({ k, y: pp - side.e - 0.4, z: s.three ? zi : zs[k < 0 ? 0 : 1] })).filter(q => q.y > half + 0.75);
    for (const q of legs) setDown(w, 0, q.k * q.y, [0, q.k], h => column(h, q.z, side, { style }));
    joint(w, [xi, 0, zs[0]], [1, 0, 0], D);
    // The density monitors, one a gas zone, on a plate at eye level, and the pipes up to the enclosures
    const d = new Detail(w), x0 = s.xp[0], pw = style === 'lattice' ? 0.17 : 0.1, n = zs.length;
    const xf = x0 - pw - 0.12;
    d.box(xf + 0.055, -half, 1.2, 0.1, 0.03, 0.05, 'steel');
    d.box(xf, -half, 1.15, 0.01, 0.34, 0.25 * n + 0.24, 'galv');
    zs.forEach((z, i) => {
      const zm = 1.32 + 0.25 * i, y = -half - 0.1 - 0.025 * i, x = xf - 0.02;
      gasMonitor(w, xf - 0.005, -half, zm, -1);
      d.cylAx([xf - 0.09, -half, zm], [xf - 0.108, -half, zm], 0.012, 'brass');   // (the dial's stem)
      d.tube([[x, -half - 0.03, zm + 0.02], [x, y, zm + 0.06], [x, y, z - D.r * 0.5], [x + 0.02, -D.r * 0.85, z - D.r * 0.5]], 0.007, 'cu');
    });
    placard(w, [xf - 0.006, -half, 1.32 + 0.25 * n], [-1, 0, 0], 0.13, 0.09, 'np');
    // Its phases on the enclosures, each under its bushing (on a neck's flange, clear of the head's end), and its number on a post of the first portal
    for (const k of [-1, 0, 1]) {
      const E = s.three ? S : D, a = s.fan ? k * s.t : 0, l = s.three && (s.fan || !k) ? s.Lh + 0.02 : 0, z = l ? zi + l * Math.cos(a) : zf - 0.12, sz = E.r < 0.14 ? 0.15 : 0.225;
      hangPlate(w, -((l ? E.R : E.r) - 0.015), -(E.R + 0.012), l ? l * Math.sin(a) : k * pp, z, -1, ['phase', sz, sz], { ph: k + 1, wdg: 'hv' });
    }
    columnPlates(w, { x: x0, y: half, h: portalTop(D, zs), style }, null, { under: NUMBER });
    // The set stood about its middle: everything on the ground from the outer plinths, the live parts above
    const x1 = -Math.max(s.three ? s.hl + 0.15 : D.e + 0.1, 0.55, s.hw + 0.24), x2 = s.xp[s.xp.length - 1] + 0.55, xb = -(x1 + x2) / 2;
    const prims = place(w.p, [xb, 0, 0], 0);
    for (const q of prims) if (q.o === undefined) delete q.o;
    const at = v => [v[0] + xb, v[1], v[2]];
    return {
      prims, term: { hv: hv.map(at) }, land: { h: 0, d: termT(P.Ir) }, foot: { x: (x2 - x1) / 2, y: Math.max(pp + s.hw, half + 0.55) },
      duct: { x: xi + xb, zs, D, three: s.three },
    };
  }
});
