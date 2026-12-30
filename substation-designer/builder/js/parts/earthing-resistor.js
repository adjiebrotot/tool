/* Neutral earthing resistor (ner): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js.

   Checked against an approved 33 kV, 64 ohm, 300 A, 10 s unit (URJA drawing UTIPL-GA-1847 for POWERGRID):
   a body 2150 x 1500 x 1975 mm on 100 x 50 channels, angle pillars with bolted 2 mm covers that stand
   proud of them, a sloped canopy with four M16 lifting eyes, banks of plates hung on rods and stacked on
   insulators, the lowest on two 22 kV standoffs in series, 40 x 3 mm copper between them, a terminal
   chamber on one end and two M12 earthing bolts at opposite corners. BHEL PE-TS-417-506 and Saudi
   Electricity 57-SDMS-01 give the louvres with mesh behind them, the canopy over an air gap, the enclosure
   on insulators 2.5 m up that is not earthed, and the earth terminal. Danotherm gives the tiers. */

import { pad } from './auxiliary-transformer.js';
import { auxDims, auxMass } from './small-tank.js';
import { roundedRun, insR } from '../geo.js';
import { Detail, hatch, gland, bolt, bolts, placard } from './detail.js';
import { def, Geo, anchors, classOf } from './common.js';
import { nerCable, bushing } from './power.js';
import { steel, plate, gusset, strip, rrect, upn, angle, L as LEG } from './shapes.js';

/* How big a resistor of this rating is. The elements take the whole fault energy as heat for the
   time rating (IEEE C57.32 and ENWL ES350: 10 s, stainless steel up to 760 °C), so the steel, and so
   the enclosure, grows with phase voltage × current × time. Makers build them from modules of
   element packs stacked in tiers about 170 mm apart, a module about 1.1 m wide, two to nine tiers
   high (Danotherm's one, two and three module enclosures, 1.19 to 2.38 m high); a module of nine
   tiers takes an 11 kV, 1000 A, 10 s duty (about 65 MJ), which ENWL fits in a 1.1 m wide body.
   More energy is more modules side by side, then a second row. Clearances inside, and the
   standoff insulators under the packs, grow with the phase voltage the elements rise to in a
   fault.

   The steel follows from heat alone, none of it lost in a few seconds: E / (0.5 kJ/kgK x 760 K)
   kilograms, and the conductor's section from the current, I x sqrt(t rho / (d c 760)) or
   0.0178 mm2 for each ampere root second (rho 0.95 microohm metre, stainless steel's mean from cold
   to hot). So 23 A for 10 s is a wire of 1.3 mm2 wound on ceramic, 100 A a strip of 5.6 mm2 wound on
   edge, and 1000 A 56 mm2 of plate, stamped into a zigzag 20 mm wide and up to 3 mm thick. */
const TIER = 0.17, MOD = 1.1, PACK = 0.55, MJ_TIER = 7.5, MAX_TIERS = 9, MAX_MODS = 10;
const PH = 0.12, PL = MOD - 0.2, HEAT = 0.5 * 760 / 1000, RHO = 0.95e-6, DENS = 7900;
/* An arc suppression (Petersen) coil in its place: an oil-filled reactor from the neutral to earth,
   tuned to the network's capacitance so that an earth fault's current is all but cancelled and the
   arc goes out by itself (IEC 60076-6). It is rated by the inductive current it gives at the phase
   voltage, for hours on end or two hours by custom, and most are adjusted while live by a motor that
   moves the core. Its tank is a small transformer's of the same kVA (small-tank.js). */
export const isCoil = P => P.dev === 'coil';
export const coilKva = P => Math.max(50, Math.round(P.un / Math.sqrt(3) * P.amps));
const asTank = P => ({ kva: coilKva(P), hv: P.un, mount: 'pad', hvTerm: nerCable(P) ? 'cable' : 'bush', tank: 'cons', bund: P.bund, noLv: true, one: true });
export const coilMass = P => auxMass(asTank(P));
// What the current to earth through it is limited to, and what limits it, in ohms
export const nerOhm = P => isCoil(P) ? Math.round(P.un * 1000 / Math.sqrt(3) / P.amps * 10) / 10 : +P.ohm;
export function nerSize(P) {
  const uph = P.un / Math.sqrt(3), amps = uph * 1000 / P.ohm, sec = P.sec || 10, mj = uph * amps * sec / 1000;
  const tiers = Math.max(2, Math.ceil(mj / MJ_TIER));
  const n = Math.min(MAX_MODS, Math.ceil(tiers / MAX_TIERS)), rows = n > 4 ? 2 : 1, cols = Math.ceil(n / rows);
  const f = Math.min(MAX_TIERS, Math.max(2, Math.ceil(tiers / (rows * cols))));
  const clr = 0.08 + 0.005 * uph, insH = 0.12 + 0.004 * uph;
  // The elements: kg of steel, mm2 of conductor, metres of it, and the plates of a pack
  const kg = mj / HEAT, mm2 = amps * Math.sqrt(sec * RHO / (DENS * HEAT * 1e6)) * 1e6, len = kg / DENS / (mm2 * 1e-6);
  const kind = mm2 < 1.7 ? 'wire' : mm2 < 8.5 ? 'coil' : 'grid';
  /* A plate holds five runs of 20 mm strip across the pack; as many plates side by side as keep each
     under 1.6 mm, so the pack's pitch is near 25 mm. No more than 20 are drawn, each then thicker. */
  const par = Math.max(1, Math.ceil(mm2 / 32)), tier = kg / (rows * cols * f);
  const plates = Math.max(10, Math.min(20, Math.round(len / (rows * cols * f) * par / (5 * (PACK - 0.06)))));
  const t = Math.max(0.0015, Math.min(0.55 * (PL - 0.1) / plates, tier / (plates * PH * (PACK - 0.06) * 0.8 * DENS)));
  return { uph, amps, mj, cols, rows, f, clr, insH, kg, mm2, len, kind, plates, t,
    L: cols * MOD + 2 * clr, W: rows * (PACK + 0.25) + 2 * clr, H: 0.55 + insH + f * TIER + clr };
}
/* Its mass, kg: the elements with their rods and insulators, and an enclosure of about 50 kg a square
   metre with its frame. URJA's 57.6 MJ unit is 1320 kg; its 235 kg of elements in its
   own body give 1350. */
export const nerMass = P => { if (isCoil(P)) return coilMass(P).kg; const z = nerSize(P); return 1.3 * z.kg + 50 * 2 * ((z.L + z.W) * z.H + z.L * z.W); };

/* The neutral switch's compartment, between the resistor and the terminal end: a gap to earth all
   round a single pole, so it grows with the voltage */
export const nerSwitch = P => (P.sw === 'iso' || P.sw === 'vc' ? 0.7 + 0.01 * P.un / Math.sqrt(3) : 0);
export const nerRaised = P => P.mount === 'ins' && !nerCable(P) && !isCoil(P);
const STAND = 2.5;    // the lowest insulation of a raised unit over the ground (BHEL 5.2.5)

/* Hot surface, ISO 7010 W017: a yellow triangle with three waves over a bar. It has no words. */
export function hotSign(g, c, n, s) {
  const u = [-n[1], n[0], 0], h = s * 0.866, tri = k => [[-s / 2 * k, -h / 3 * k], [s / 2 * k, -h / 3 * k], [0, h * 2 / 3 * k]], out = v => c.map((x, i) => x + n[i] * v);
  plate(g, c, n, tri(1), 0.002, 'warn', { u });
  plate(g, out(0.002), n, { pg: tri(0.97), holes: [tri(0.8)] }, 0.0008, 'rubber', { u });
  plate(g, out(0.002), n, rrect(s * 0.44, s * 0.045), 0.0008, 'rubber', { u }).p[2] -= h * 0.17;
  const w = s * 0.045, wave = strip([0, 1, 2, 3, 4].map(i => [Math.sin(i * Math.PI / 2) * s * 0.03, (i / 4 - 0.5) * s * 0.26]), w);
  for (const i of [-1, 0, 1]) plate(g, out(0.002).map((v, k) => v + u[k] * i * s * 0.12), n, wave, 0.0008, 'rubber', { u }).p[2] += h * 0.045;
}

def({
  type: 'ner', name: 'Neutral earthing resistor', short: 'Earthing resistor', group: 'tx', desig: 'NER1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [{ k: 'dev', label: 'Earths through', opts: [['res', 'A resistor'], ['coil', 'An arc suppression coil']], def: () => 'res', tipOpts: { coil: 'an oil-filled reactor tuned to the network, so an earth fault burns out by itself.' } },
    { k: 'ohm', label: 'Resistance', unit: 'Ω', min: 0.1, max: 1000, step: 0.1, def: () => 20, when: P => !isCoil(P) },
    { k: 'amps', label: 'Coil current', unit: 'A', min: 5, max: 1000, step: 5, def: () => 100, when: isCoil, tip: 'The most it can be tuned to, at the phase voltage.' },
    { k: 'un', label: 'System voltage', unit: 'kV', min: 0.4, max: 132, step: 0.1, def: () => 33, tip: 'Of the winding whose neutral it earths.' },
    { k: 'sec', label: 'Time rating', unit: 's', min: 1, max: 60, step: 1, def: () => 10, when: P => !isCoil(P), tip: 'At the full earth fault current. 10 s is usual.' },
    { k: 'entry', label: 'Neutral entry', opts: [['auto', 'Cable box up to 11 kV, else a bushing'], ['cable', 'Cable box'], ['bush', 'Bushing on the roof']], def: () => 'auto', tipOpts: {
      bush: 'its earthed flange at least 2.9 m up.' } },
    { k: 'sw', label: 'Neutral switch', opts: [['none', 'None'], ['iso', 'Isolator'], ['vc', 'Vacuum contactor']], def: () => 'none', when: P => !isCoil(P), tipOpts: { vc: 'to choose which of several neutrals is earthed.' } },
    { k: 'bund', label: 'Oil containment', opts: [['none', 'None'], ['wall', 'Low walls round the plinth']], def: () => 'wall', when: isCoil, tip: 'Holds 110 % of the oil.' },
    { k: 'mount', label: 'Stands on', opts: [['frame', 'A frame on its pad'], ['ins', 'Insulators on a raised stand']], def: () => 'frame', when: P => !nerCable(P) && !isCoil(P), tipOpts: { ins: 'not earthed, so a fault inside cannot bypass the elements.' } }],
  build(P) {
    if (isCoil(P)) {
      const g = new Geo(), A = asTank(P), T = pad(g, A, auxDims(A)), box = nerCable(P), t = T.term.hv[0], x = T.foot.x - 0.05;
      return { prims: g.p, term: { n: t }, entry: box ? [T.term.hvCable[0][0] + 0.3, 0, -0.9] : [x, t[1], -0.9], boxed: box, foot: T.foot };
    }
    /* Stainless steel elements on rods, stacked in tiers on porcelain standoffs, the tiers in series
       by copper links, inside a ventilated sheet steel enclosure (IP23): angle pillars, bolted covers
       with louvres low and high and vermin mesh behind them, a screened bottom, and a sloped canopy
       over the roof with an air gap so the sun does not heat it and the hot air leaves. The enclosure
       stands on a channel frame over a concrete pad, high enough to put the neutral bushing's
       earthed flange at least 2.9 m up, and is earthed by two studs at opposite corners; or on post
       insulators over a stand. The neutral comes in through a bushing on a terminal chamber at one
       end, the cable rising up a post beside it to an outdoor termination, or by cable into a cable
       box with slip-over CTs on the cable under it (ENWL ES350), and through the neutral switch if
       it has one. The earth end leaves by an insulated bushing at the other end, through a window CT
       and a removable test link, down to the grid. */
    const g = new Geo(), d = new Detail(g), cable = nerCable(P), Z = nerSize(P), Lc = nerSwitch(P), ins = nerRaised(P);
    const { L, W, H, clr, insH, cols, rows, f } = Z, hl = L / 2, hw = W / 2, m = 'galv';
    const hi = ins ? Math.max(0.2, classOf(Z.uph).ins) : 0;             // post insulators for the phase voltage
    const z0 = ins ? STAND + hi + 0.1 : cable ? 0.4 : Math.max(0.45, 2.9 - H - 0.16), zt = z0 + H, fz = z0 - 0.1, zs0 = ins ? STAND - 0.1 : fz;
    const xT = hl + Lc, xE = xT + 0.225;                               // the terminal end, +x
    const right = cable ? xE + 0.45 : xE + 0.95 + 0.004 * P.un;        // duct, or the riser post
    const padR = cable ? right + 0.3 : xE + 0.45;
    const kvB = Math.max(12, P.un * 1.33), tr = 0.2 + kvB / 1500;      // the neutral bushing and its turret (power.js)
    // Copper: 40 x 3 mm for 300 A, more where 10 s at the current asks for it (159 A root second a mm2)
    const amm = Math.min(9000, Z.amps * Math.sqrt(P.sec || 10) / 159), rB = Math.max(0.012, 1.15 * Math.sqrt(Math.max(amm, 120 * Math.min(4, Z.amps / 300)) / Math.PI) / 1000);
    // The neutral cable: 240 mm2 or what the fault asks for (143 a mm2, XLPE), and its insulation
    const rC = Math.min(0.09, 1.1 * Math.sqrt(Math.max(240, amm * 159 / 143) / Math.PI) / 1000 + 0.007 + Math.min(0.018, 0.0022 + 0.00017 * P.un));
    g.box((padR - hl - 0.6) / 2, 0, 0, padR + hl + 0.6, W + 0.6, 0.15, 'conc');
    // Stand: legs at the corners and module joints, a channel frame under the enclosure
    const legX = [], bw = ins ? 0.14 : 0.1;
    for (let i = 0; i <= cols; i++) legX.push(i === 0 ? -hl + 0.06 : i === cols ? hl - 0.06 : -hl + clr + i * MOD);
    if (Lc) legX.push(xT - 0.06);
    const channels = (z, up) => {
      for (const sy of [-1, 1]) {
        g.box(Lc / 2, sy * (hw - 0.06), z, L + Lc, 0.1, 0.1, 'galv').only2d = true;
        steel(d, sy < 0 ? [xT, sy * (hw - 0.01), z + 0.05] : [-hl, sy * (hw - 0.01), z + 0.05], sy < 0 ? [-hl, sy * (hw - 0.01), z + 0.05] : [xT, sy * (hw - 0.01), z + 0.05], upn(0.1).map(([x, y]) => [-x, y]).reverse(), [0, 0, 1]);
      }
      for (const x of up) {
        g.box(x, 0, z, 0.1, W - 0.12, 0.1, 'galv').only2d = true;
        steel(d, [x - Math.sign(x || 1) * -0.03, -hw + 0.02, z + 0.05], [x - Math.sign(x || 1) * -0.03, hw - 0.02, z + 0.05], x > 0 ? upn(0.1) : upn(0.1).map(([a, b]) => [-a, b]).reverse(), [0, 0, 1]);
      }
    };
    for (const x of legX) for (const sy of [-1, 1]) {
      const y = sy * (hw - 0.06);
      g.box(x, y, 0.15, 0.22, 0.22, 0.02, 'steel');
      anchors(g, x, y, 0.17, 0.22);
      if (zs0 > 0.2) g.box(x, y, 0.17, bw, bw, zs0 - 0.17, 'galv');
      if (ins) {
        // A post insulator on the stand, bolted by its flanges to the stand and the enclosure's frame
        const r = insR(hi);
        g.ins(x, y, STAND, hi, r.r * 0.9, r.rc * 0.9);
        for (const [z, a] of [[STAND, 1], [STAND + hi - 0.014, 1]]) d.cyl(x, y, z, Math.min(0.09, r.rc * 1.5), 0.014, 'galv');
      }
    }
    channels(fz, legX);
    if (ins) channels(zs0, legX);
    if (zs0 > 0.9) {
      // Angle bracing, a gusset where it meets each leg; crossed on a raised stand
      const brace = (a, b, up) => { steel(d, a, b, angle(0.05), up); if (ins) steel(d, [a[0], a[1], b[2]].map((v, k) => v + up[k] * 0.008), [b[0], b[1], a[2]].map((v, k) => v + up[k] * 0.008), angle(0.05), up); };
      const lo = 0.27, top = zs0 - 0.06;
      for (let i = 0; i + 1 < legX.length; i++) for (const sy of [-1, 1]) if (legX[i + 1] - legX[i] > 0.4) {
        const y = sy * (hw - 0.06 + bw / 2);
        brace([legX[i], y, lo], [legX[i + 1], y, top], [0, sy, 0]);
      }
      for (const x of [legX[0], legX[legX.length - 1]]) { const X = x + Math.sign(x) * bw / 2; brace([X, -hw + 0.06, lo], [X, hw - 0.06, top], [Math.sign(x), 0, 0]); }
    }

    // The enclosure's outline for the drawings
    g.box(0, 0, z0, L, W, H, 'alu').only2d = true;
    if (Lc) g.box(hl + Lc / 2, 0, z0, Lc, W, H, 'alu').only2d = true;
    d.box(Lc / 2, 0, z0, L + Lc - 0.02, W - 0.02, 0.012, 'fence');               // screened bottom
    // Angle pillars at the corners, tees at the joints, rails at the top and bottom of the ends
    const joints = [...legX.slice(1, cols), ...(Lc ? [hl] : [])], A = LEG(0.05, 0.05, 0.004);
    for (const [x, sx] of [[-hl, -1], [xT, 1]]) for (const sy of [-1, 1]) d.ext([x, sy * hw, z0], [0, 0, 1], H, A, m, { u: sx === sy ? [-sx, 0, 0] : [0, -sy, 0] });
    for (const x of joints) for (const sy of [-1, 1]) d.box(x, sy * (hw - 0.02), z0, 0.06, 0.04, H, m);
    for (const sy of [-1, 1]) for (const z of [z0, zt - 0.05]) d.box(Lc / 2, sy * (hw - 0.021), z, L + Lc - 0.02, 0.04, 0.05, m);
    for (const [x, sx] of [[-hl, -1], [xT, 1]]) for (const z of [z0, zt - 0.05]) d.box(x - sx * 0.021, 0, z, 0.04, W - 0.02, 0.05, m);
    /* The covers. One or two to a bay, one above the other, each a pan proud of the pillars with a
       field of louvres: the air comes in low and leaves high, under the canopy. Between the fields the
       sheet is plain, for the signs. fh how tall a field is, seam where the upper cover starts. */
    const fh = 0.3 * H, zb0 = z0 + 0.13, zb1 = zb0 + fh, zu1 = zt - 0.1, zu0 = zu1 - fh, two = H > 1.5, seam = zu0 - 0.07, tp = 0.012;
    const edge = (w, z1, z2) => {   // bolts round a cover's rim: [across, height]
      const pts = [], nx = Math.max(1, Math.round((w - 0.06) / 0.38)), nz = Math.max(1, Math.round((z2 - z1 - 0.06) / 0.42));
      for (let i = 0; i <= nx; i++) for (const z of [z1 + 0.025, z2 - 0.025]) pts.push([(i / nx - 0.5) * (w - 0.05), z]);
      for (let i = 1; i < nz; i++) for (const s of [-1, 1]) pts.push([s * (w - 0.05) / 2, z1 + 0.025 + (z2 - z1 - 0.05) * i / nz]);
      return pts;
    };
    const cover = (c, n, w, z1, z2, fields, o = {}) => {   // c the middle of the face in plan
      const u = [-n[1], n[0], 0], h = z2 - z1, zm = (z1 + z2) / 2, at = (a, z, t) => [c[0] + u[0] * a + n[0] * t, c[1] + u[1] * a + n[1] * t, z];
      const webs = fields.length && w > 0.7 ? [[-w / 2 + 0.06, -0.025], [0.025, w / 2 - 0.06]] : [[-w / 2 + 0.06, w / 2 - 0.06]];
      plate(g, at(0, zm, 0), n, { pg: rrect(w, h), holes: fields.flatMap(([a, b]) => webs.map(([p, q]) => [[p, a - zm], [q, a - zm], [q, b - zm], [p, b - zm]])) }, tp, m, { u });
      for (const [a, b] of fields) {
        const k = Math.max(2, Math.round((b - a) / 0.075)), ax = [n[1], -n[0], 0], q = strip([[-0.034, 0.034], [0.004, -0.006], [0.004, -0.024]], 0.002);
        for (let i = 0; i < k; i++) d.ext(at(ax[0] * u[0] + ax[1] * u[1] > 0 ? -w / 2 + 0.045 : w / 2 - 0.045, a + (i + 0.36) * (b - a) / k + 0.004, 0), ax, w - 0.09, q, m, { u: n });
        const v = at(0, a - 0.02, -0.045);
        d.box(v[0], v[1], v[2], Math.abs(u[0]) * (w - 0.06) + 0.004, Math.abs(u[1]) * (w - 0.06) + 0.004, b - a + 0.04, 'fence');   // vermin mesh behind
      }
      bolts(g, edge(w, z1, z2).map(([a, z]) => at(a, z, tp)), n, 0.0085);
      if (o.grip) for (const s of w > 0.7 ? [-1, 1] : [0]) d.tube([at(s * w * 0.3 - 0.05, o.grip, tp - 0.002), at(s * w * 0.3 - 0.05, o.grip, tp + 0.035), at(s * w * 0.3 + 0.05, o.grip, tp + 0.035), at(s * w * 0.3 + 0.05, o.grip, tp - 0.002)], 0.005, 'steel');
      return at;
    };
    const lo = z0 + 0.012, up = zt - 0.012, xs = [-hl, ...legX.slice(1, cols), hl], zb = (zb1 + zu0) / 2;
    for (let i = 0; i + 1 < xs.length; i++) for (const sy of [-1, 1]) {
      const a = xs[i] + (i ? 0.004 : 0.012), b = xs[i + 1] - (i + 2 < xs.length || Lc ? 0.004 : 0.012), c = [(a + b) / 2, sy * hw];
      if (two) { cover(c, [0, sy, 0], b - a, lo, seam - 0.004, [[zb0, zb1]], { grip: seam - 0.07 }); cover(c, [0, sy, 0], b - a, seam + 0.004, up, [[zu0, zu1]]); }
      else cover(c, [0, sy, 0], b - a, lo, up, [[zb0, zb1], [zu0, zu1]]);
    }
    if (two) for (const sy of [-1, 1]) d.box(0, sy * (hw - 0.021), seam - 0.025, L - 0.02, 0.04, 0.05, m);    // the rail they meet on
    // The ends come off to reach the elements, by their handles
    for (const sx of Lc ? [-1] : [-1, 1]) cover([sx * hl, 0], [sx, 0, 0], W - 0.024, lo, up, [], { grip: z0 + H * 0.5 });

    // Roof, and a canopy over it on spacers with an air gap; four lifting eyes through it on the frame
    const xc0 = -hl - 0.08, xc1 = cable ? xT + 0.08 : Math.min(xT + 0.08, xE - tr - 0.08), wc = hw + 0.08, ze = zt + 0.075, zr = zt + 0.135, zAt = y => zr - (zr - ze) * Math.abs(y) / wc;
    g.box(Lc / 2, 0, zt, L + Lc + 0.02, W + 0.02, 0.03, 'alu').only2d = true;
    d.box(Lc / 2, 0, zt, L + Lc + 0.02, W + 0.02, 0.03, m);
    g.box((xc0 + xc1) / 2, 0, zt + 0.09, xc1 - xc0, W + 0.16, 0.04, 'alu').only2d = true;
    d.ext([xc0, 0, 0], [1, 0, 0], xc1 - xc0, strip([[-wc, ze - 0.03], [-wc, ze], [0, zr], [wc, ze], [wc, ze - 0.03]], 0.004), m, { u: [0, 1, 0] });
    const eyeX = [-hl + 0.05, Math.min(xT - 0.05, xc1 - 0.08)];
    for (const x of [...eyeX, ...joints.filter(x => x < eyeX[1] - 0.3)]) for (const sy of [-1, 1]) d.box(x, sy * (hw - 0.05), zt + 0.03, 0.05, 0.04, zAt(hw - 0.05) - zt - 0.03, m);
    for (const x of eyeX) for (const sy of [-1, 1]) {
      const y = sy * (hw - 0.05), z = zAt(y);
      d.cyl(x, y, z - 0.004, 0.022, 0.016, 'steel', 0.013);
      d.ringAx([x, y, z + 0.036], [0, 1, 0], 0.022, 0.007, 'steel', [6, 16]);
    }

    /* Elements: modules of tiers on standoffs, linked in series from the earth end (-x, bottom tier
       of the first module) to the neutral end (top tier of the last module) */
    const zi = z0 + 0.12, zp0 = zi + insH + 0.03, ph = PH, pl = PL, zMid = j => zp0 + j * TIER + ph / 2, yw = PACK / 2 - 0.03;
    const mods = [], link = Math.min(0.08, 0.03 + 0.01 * Z.amps / 300), rL = Math.min(0.03, rB);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) mods.push([-hl + clr + (c + 0.5) * MOD, rows > 1 ? (r - 0.5) * (PACK + 0.25) : 0]);
    const exit = f % 2 ? 1 : -1;                                       // the end the top tier leaves at
    // A pack of plates hung on their rods, drawn out across the module (its outline's y runs down)
    const comb = [[-pl / 2 + 0.03, 0]];
    { const n = Z.plates, p = (pl - 0.1) / (n - 1);
      for (let i = 0; i < n; i++) { const x = -pl / 2 + 0.05 + i * p; comb.push([x - Z.t / 2, 0.008], [x - Z.t / 2, ph], [x + Z.t / 2, ph], [x + Z.t / 2, 0.008]); }
      comb.push([pl / 2 - 0.03, 0]); }
    // An edge-wound coil on its former: the turns stand proud of it
    const turns = []; for (let i = 0; i < 9; i++) { const z = 0.03 + i * (2 * yw - 0.06) / 8; turns.push([z - 0.012, 0.028], [z, 0.045], [z + 0.012, 0.028]); }
    mods.forEach(([mx, my], k) => {
      for (const sx of [-1, 1]) {
        const x = mx + sx * (pl / 2 - 0.05);
        d.box(x, my, z0 + 0.012, 0.06, W - 0.1 > PACK + 0.12 && rows < 2 ? W - 0.02 : PACK + 0.2, zi - z0 - 0.012, 'galv');   // bearers across the frame
        for (const sy of [-1, 1]) {
          const y = my + sy * (PACK / 2 - 0.04);
          d.ins(x, y, zi, insH, 0.05, 0.03);
          d.box(x, y, zi + insH, 0.07, 0.07, 0.02, 'galv');
        }
      }
      for (let j = 0; j < f; j++) {
        const z = zp0 + j * TIER;
        if (Z.kind === 'grid') d.ext([mx, my - yw, z + ph], [0, 1, 0], 2 * yw, comb, 'coil', { u: [1, 0, 0] });
        else if (Z.kind === 'coil') for (let i = 0; i < 6; i++) d.rev([mx - pl / 2 + 0.12 + i * (pl - 0.24) / 5, my - yw, z + ph / 2], [0, 1, 0], [[0, 0.028], ...turns, [2 * yw, 0.028]], 'coil', 8);
        else for (let i = 0; i < 10; i++) {
          const x = mx - pl / 2 + 0.08 + i * (pl - 0.16) / 9;
          d.cylAx([x, my - yw, z + ph / 2], [x, my + yw, z + ph / 2], 0.014, 'porcg');
          d.cylAx([x, my - yw + 0.03, z + ph / 2], [x, my + yw - 0.03, z + ph / 2], 0.018, 'coil');          // wire on a ceramic tube
        }
        for (const sx of [-1, 1]) {
          const x = mx + sx * (pl / 2 - 0.012);                                                            // the pack's end frame
          d.ext([x - 0.015, my, z + ph / 2], [1, 0, 0], 0.03, rrect(PACK, ph + 0.02), 'galv', { u: [0, 1, 0], holes: [rrect(PACK - 0.06, ph - 0.03)] });
          if (j) for (const sy of [-1, 1]) d.cyl(x, my + sy * (PACK / 2 - 0.018), z - TIER + ph + 0.01, 0.018, TIER - ph - 0.02, 'porcg');   // insulators between tiers
          d.box(mx + sx * (pl / 2 + 0.01), my, z + 0.02, 0.012, link, ph - 0.015, 'steel');                 // terminal plates
        }
        // Tie rods from frame to frame: plates hang on them, coils rest their formers' ends on them
        const [ry, rz] = Z.kind === 'grid' ? [PACK * 0.32, z + ph - 0.004] : [yw - 0.004, z + ph / 2];
        for (const sy of [-1, 1]) d.cylAx([mx - pl / 2, my + sy * ry, rz], [mx + pl / 2, my + sy * ry, rz], 0.008, 'steel');
        if (j) d.box(mx + (j % 2 ? 1 : -1) * (pl / 2 + 0.018), my, z - TIER + ph / 2, 0.005, link, TIER, 'cu');   // series link
      }
      if (k + 1 < mods.length) {                                         // on to the next module
        const [nx, ny] = mods[k + 1], x = mx + exit * (pl / 2 + 0.02), zz = zMid(f - 1) + 0.14;
        d.tube([[x, my, zMid(f - 1)], [x, my, zz], [nx - pl / 2 - 0.02, ny, zz], [nx - pl / 2 - 0.02, ny, zMid(0)]], rL, 'cu');
      }
    });
    const [lx, ly] = mods[mods.length - 1], nIn = [lx + exit * (pl / 2 + 0.02), ly, zMid(f - 1)];   // the neutral end of the elements

    // Earthing studs at two opposite corners of the frame, copper leads to the grid
    for (const [sx, sy] of [[1, 1], [-1, -1]]) {
      const x = sx > 0 ? xT - 0.06 : -hl + 0.06, y = sy * (hw + 0.01);
      g.box(x, y, zs0 + 0.02, 0.06, 0.03, 0.06, 'brass');
      bolt(g, [x, y + sy * 0.022, zs0 + 0.05], [0, sy, 0], 0.012);
      g.tube([[x, sy * (hw + 0.03), zs0 + 0.05], [x, sy * (hw + 0.03), 0.2], [x + sx * 0.26, sy * (hw + 0.3), -0.4]], 0.01, 'cu').earthTail = true;
    }

    /* The neutral switch's compartment: a door to the front, plain covers behind and on the end */
    const zn = Lc ? Math.min(zt - 0.34, Math.max(z0 + 0.5, z0 + H * 0.62)) : 0;       // the pole's height, behind the window
    if (Lc) {
      const xm = hl + Lc / 2, wd = Lc - 0.1, hd = H - 0.12, zd = z0 + 0.06, zw = zn, iso = P.sw === 'iso';
      cover([xm, hw], [0, 1, 0], Lc - 0.016, lo, up, [], { grip: z0 + H * 0.5 });
      cover([xT, 0], [1, 0, 0], W - 0.024, lo, up, [], { grip: z0 + H * 0.3 });
      const open = [[-wd / 2 + 0.03, -hd / 2 + 0.03], [wd / 2 - 0.03, -hd / 2 + 0.03], [wd / 2 - 0.03, hd / 2 - 0.03], [-wd / 2 + 0.03, hd / 2 - 0.03]], win = (w, h) => rrect(w, h, 0.012).map(([x, y]) => [x, y + zw - zd - hd / 2]);
      plate(g, [xm, -hw, z0 + H / 2], [0, -1, 0], { pg: rrect(Lc - 0.016, H - 0.024), holes: [open] }, 0.006, m, { u: [1, 0, 0] });
      // The door on its seal, hinges on the resistor's side, a swing handle and vent slots low down
      plate(g, [xm, -hw - 0.006, zd + hd / 2], [0, -1, 0], { pg: rrect(wd, hd, 0.01), holes: [open] }, 0.008, 'rubber', { u: [1, 0, 0] });
      plate(g, [xm, -hw - 0.014, zd + hd / 2], [0, -1, 0], { pg: rrect(wd - 0.012, hd - 0.012, 0.01), holes: iso ? [win(0.27, 0.19)] : [] }, 0.019, m, { u: [1, 0, 0] });
      for (const q of [0.1, 0.5, 0.88]) d.cyl(xm - wd / 2 - 0.004, -hw - 0.026, zd + hd * q, 0.01, 0.09, 'steel');
      d.box(xm + wd / 2 - 0.05, -hw - 0.037, zd + hd * 0.5 - 0.09, 0.032, 0.012, 0.18, 'steelw');
      d.box(xm + wd / 2 - 0.05, -hw - 0.048, zd + hd * 0.5 - 0.05, 0.02, 0.014, 0.13, 'steel');
      for (let i = 0; i < 4; i++) d.box(xm, -hw - 0.034, zd + 0.1 + i * 0.045, wd * 0.5, 0.005, 0.01, 'steelw');
      const yd = -hw - 0.033, front = (x, z, o = 0) => [x, yd - o, z];
      const xs0 = hl + 0.14, xs1 = xT - 0.14, zz = zn;
      // Two standoffs on a bearer across the compartment, the pole between them
      for (const x of [xs0 + 0.04, xs1 - 0.04]) { d.box(x, 0, zz - insH - 0.1, 0.06, W - 0.02, 0.05, 'galv'); d.ins(x, 0, zz - insH - 0.05, insH + 0.02, 0.05, 0.03); }
      // What works a raised unit's switch from the ground, up the end leg clear of its bracing
      const rodUp = (foot, mt, za, zb) => {
        const x = xT + 0.1, y = -(hw - 0.06), zi0 = STAND - 0.05, zi1 = STAND + hi + 0.05;
        foot(x, y);
        d.cylAx([x, y, za], [x, y, zi0], 0.011, mt);
        d.ins(x, y, zi0, zi1 - zi0, 0.035, 0.018, 'poly');
        d.cylAx([x, y, zi1], [x, y, zb], 0.011, mt);
        for (const z of [1.6, 2.25]) d.box(x - 0.045, y, z, 0.11, 0.03, 0.02, 'steel');
      };
      if (iso) {
        plate(g, front(xm, zw), [0, -1, 0], { pg: rrect(0.3, 0.22, 0.02), holes: [rrect(0.25, 0.17, 0.012)] }, 0.008, 'steel', { u: [1, 0, 0] });
        for (const x of [xs0 + 0.04, xs1 - 0.04]) d.box(x, 0, zz - 0.03, 0.05, 0.06, 0.07, 'cu');
        d.box((xs0 + xs1) / 2, 0, zz - 0.005, xs1 - xs0 - 0.06, 0.012, link, 'cu');                         // the blade, closed
        /* Its handle: escutcheon, spindle, lever and the padlock that holds it, on the door; on a raised
           unit on the end leg 1.2 m up, a rod with an insulating length across the insulators turning a
           crank on the end cover */
        const handle = (c, n) => {
          const at = (o, z) => [c[0] + n[0] * o, c[1] + n[1] * o, c[2] + z], yaw = Math.atan2(n[0], -n[1]);
          plate(g, c, n, rrect(0.11, 0.17, 0.012), 0.008, 'steelw');
          d.cylAx(at(0.006, 0), at(0.05, 0), 0.016, 'steel');
          d.box(...at(0.05, -0.02), 0.03, 0.014, 0.19, 'valve', yaw);
          d.ringAx(at(0.02, -0.06), [-n[1], n[0], 0], 0.014, 0.003, 'steel', [5, 12]);
          d.box(...at(0.02, -0.105), 0.036, 0.016, 0.034, 'brass', yaw);
        };
        if (ins) rodUp((x, y) => { d.box(x - 0.03, y, 1.12, 0.12, 0.12, 0.2, 'cab'); handle([x + 0.03, y, 1.22], [1, 0, 0]); d.box(xT + 0.055, y, z0 + 0.2, 0.09, 0.09, 0.1, 'tank'); }, 'steel', 1.3, z0 + 0.22);
        else handle(front(xm - 0.05, Math.max(z0 + 0.35, Math.min(1.25, zw - 0.32))), [0, -1, 0]);
      } else {
        // The vacuum bottle in its moulding, its coil and drive under it
        d.cylAx([xs0 + 0.06, 0, zz + 0.02], [xs1 - 0.06, 0, zz + 0.02], 0.055, 'porcg');
        d.box((xs0 + xs1) / 2, 0, zz - insH - 0.12, xs1 - xs0 - 0.12, 0.16, 0.14, 'cab');
        for (const x of [xs0 + 0.04, xs1 - 0.04]) d.box(x, 0, zz - 0.02, 0.04, 0.07, 0.08, 'cu');
        /* Control box on the door, or on the end leg of a raised unit: closed and open lamps, two buttons
           and a selector, its cable down */
        const hk = 0.38, wk = Math.min(0.32, wd - 0.24), box = (c, n, w) => {   // c the middle of its back, at its foot
          const yaw = Math.atan2(n[0], -n[1]), at = (u, z, o) => [c[0] - n[1] * u + n[0] * o, c[1] + n[0] * u + n[1] * o, c[2] + z];
          g.box(c[0] + n[0] * 0.075, c[1] + n[1] * 0.075, c[2], w, 0.15, hk, 'cab', yaw);
          plate(g, at(0, hk / 2, 0.148), n, rrect(w - 0.02, hk - 0.02, 0.008), 0.012, 'paint');
          for (const [x, z, q, r] of [[-0.06, 0.3, 'indC', 0.012], [0.06, 0.3, 'indO', 0.012], [-0.06, 0.22, 'steelw', 0.014], [0.06, 0.22, 'steelw', 0.014], [0, 0.13, 'rubber', 0.017]]) d.cylAx(at(x, z, 0.158), at(x, z, 0.172), r, q);
          gland(g, ...at(0, 0, 0.075), 0.012);
          return at(0, -0.02, 0.075);
        };
        if (ins) rodUp((x, y) => { const q = box([xT + 0.012, y, 1.15], [1, 0, 0], 0.24); d.tube([q, [q[0], q[1], 0.1]], 0.009, 'cable'); d.box(xT + 0.055, y, z0 + 0.2, 0.09, 0.09, 0.1, 'cab'); }, 'cable', 1.52, z0 + 0.22);
        else {
          const q = box([xm - 0.04, yd, Math.max(z0 + 0.3, Math.min(1.15, zw - 0.3))], [0, -1, 0], wk);
          d.tube([q, [q[0], q[1], zs0 + 0.05], [q[0], -hw - 0.03, zs0 - 0.02], [q[0], -hw - 0.03, 0.1]], 0.009, 'cable');
        }
      }
      d.box(xs0 + 0.02, 0, zz - 0.02, 0.05, link, 0.006, 'cu');
      d.tube([[xs0 + 0.02, 0, zz - 0.015], [hl - 0.06, ly, zz - 0.015], [Math.min(hl - 0.06, nIn[0]), ly, zz - 0.015], nIn], rL, 'cu');
    }
    // The neutral's way in from the terminal end, at a height z: to the switch or the elements
    const lead = (x, z) => d.tube(Lc ? [[x, 0, z], [xT - 0.12, 0, z], [xT - 0.12, 0, zn]] : [[x, 0, z], [nIn[0], ly, z], nIn], rL, 'cu');

    let t, entry;
    if (cable) {
      /* Cable box on the end, its gland plate 0.6 m up or more; the CTs on a plate under it round
         the cable, their wiring to a terminal box 1 to 1.5 m up (ENWL ES350, SEC 57-SDMS-01) */
      const xb = xT + 0.165, zc = Math.max(0.65, z0 + 0.1), hc = Math.min(0.8, zt - 0.05 - zc);
      g.box(xb, 0, zc, 0.33, 0.45, hc, 'cab');
      d.box(xb + 0.01, 0, zc + hc, 0.37, 0.49, 0.012, 'cab');             // its own drip roof
      hatch(g, [xb + 0.165, 0, zc + 0.03], [1, 0, 0], 0.4, hc - 0.06);
      g.box(xb, 0, zc - 0.04, 0.31, 0.43, 0.04, 'steel');               // gland plate
      bolts(g, [-1, 1].flatMap(a => [-1, 0, 1].map(b => [xb + a * 0.135, b * 0.19, zc - 0.04])), [0, 0, -1], 0.008);
      gland(g, xb, 0, zc - 0.04, rC);
      g.tube(roundedRun([[xb, 0, zc - 0.04], [xb, 0, -0.2], [xb + 0.3, 0, -0.55], [xb + 0.3, 0, -0.9]], 0.24), rC, 'cable');
      d.cyl(xb, 0, 0.1, rC + 0.025, 0.09, 'duct').bore = rC + 0.015;       // its sleeve through the pad
      d.box(xT + 0.012, 0, zc - 0.46, 0.02, 0.3, 0.42, 'galv');           // CT mounting plate
      for (const k of [0, 1]) {
        const zk = zc - 0.2 - k * 0.17;
        g.cyl(xb, 0, zk, 0.1, 0.12, 'tank').bore = Math.min(0.092, rC + 0.012);       // slip-over CTs
        for (const s of [-1, 1]) d.box(xT + 0.06, s * 0.05, zk + 0.05, 0.08, 0.02, 0.03, 'galv');
      }
      const zk = Math.max(1.0, Math.min(1.3, zt - 0.4));
      const yk = -Math.min(0.37, hw - 0.13);
      g.box(xT + 0.08, yk, zk, 0.14, 0.2, 0.26, 'cab');                    // CT terminal box on the end cover
      hatch(g, [xT + 0.15, yk, zk + 0.02], [1, 0, 0], 0.17, 0.22);
      d.tube([[xb, -0.1, zc - 0.25], [xT + 0.08, yk, zc - 0.25], [xT + 0.08, yk, zk]], 0.012, 'galv');
      gland(g, xT + 0.05, yk - 0.06, zk, 0.011);
      d.tube([[xT + 0.05, yk - 0.06, zk - 0.02], [xT + 0.05, yk - 0.06, 0.1]], 0.008, 'cable');   // to the relay
      g.box(xb + 0.3, 0, -0.9, 0.5, 0.5, 0.75, 'trench');               // duct entry
      lead(xT - 0.02 + 0.1, zc + 0.3);
      t = [xb, 0, zc + hc / 2]; entry = [xb + 0.3, 0, -0.9];
    } else {
      /* Terminal chamber on the end carrying the bushing on a plate over its roof, the neutral CT
         inside it and its wiring down to a terminal box 1 to 1.5 m up; the neutral cable rises up a
         post beside it to an outdoor termination and a short jumper over to the bushing. A raised
         enclosure is not earthed, so it has its CT at the earth end alone. */
      const hb = Math.min(0.75, H - 0.1), wb = Math.max(0.6, 2 * tr + 0.12), lb = Math.max(0.45, 0.225 + tr + 0.06), xb = xT + lb / 2;
      g.box(xb, 0, zt - hb, lb, wb, hb, 'alu').only2d = true;
      d.box(xb, 0, zt - hb, lb, wb, hb, m);
      for (const s of [-1, 1]) gusset(g, [xT + tp, s * (wb / 2 - 0.08), zt - hb], [lb * 0.8, 0, 0], [0, 0, -Math.min(0.28, H - hb - 0.05)], 0.008);
      hatch(g, [xT + lb, 0, zt - hb + 0.05], [1, 0, 0], wb - 0.1, hb - 0.1, m);
      g.box(xE, 0, zt, 0.47, 0.62, 0.03, 'alu').only2d = true;
      plate(g, [xE, 0, zt], [0, 0, 1], rrect(2 * tr + 0.16, 2 * tr + 0.16, 0.02), 0.03, m);
      bolts(g, [-1, 1].flatMap(a => [-1, 0, 1].map(b => [xE + a * (tr + 0.062), b * (tr + 0.062), zt + 0.03])).concat([-1, 1].map(b => [xE, b * (tr + 0.062), zt + 0.03])), [0, 0, 1], 0.01);
      t = bushing(g, xE, 0, zt + 0.03, kvB, { mul: 0.6, turret: 0.1, horns: false });
      if (!ins) {
        const zk = Math.max(1.0, Math.min(1.4, zt - hb - 0.3)), yk = -wb / 2 - 0.12;
        g.box(xE, yk, zk, 0.24, 0.16, 0.28, 'cab');                       // CT terminal box on its own post
        hatch(g, [xE + 0.12, yk, zk + 0.02], [1, 0, 0], 0.13, 0.24);
        g.box(xE, yk, 0.15, 0.16, 0.16, 0.02, 'steel');
        anchors(g, xE, yk, 0.17, 0.15);
        g.box(xE, yk - 0.11, 0.17, 0.06, 0.06, zk + 0.2 - 0.17, 'galv').only2d = true;
        d.box(xE, yk, 0.17, 0.06, 0.06, zk - 0.17, 'galv');
        d.tube([[xE - 0.08, -wb / 2 + 0.05, zt - hb], [xE - 0.08, -wb / 2 + 0.05, zk + 0.36], [xE - 0.08, yk, zk + 0.36], [xE - 0.08, yk, zk + 0.28]], 0.012, 'galv');
        gland(g, xE + 0.07, yk, zk, 0.011);
        d.tube([[xE + 0.07, yk, zk - 0.02], [xE + 0.07, yk, 0.1]], 0.008, 'cable');   // to the relay
      }
      lead(xT + 0.12, zt - 0.2);
      // The riser post and outdoor termination
      const xr = right, Lt = 0.3 + 0.008 * P.un, ri = insR(Lt), zTop = t[2] - 0.05, zB = zTop - Lt - 0.14;
      g.box(xr + 0.06, 0, 0, 0.6, 0.6, 0.15, 'conc');
      g.box(xr + 0.12, 0, 0.15, 0.25, 0.25, 0.02, 'steel');
      anchors(g, xr + 0.12, 0, 0.17, 0.25);
      g.box(xr + 0.12, 0, 0.17, 0.12, 0.12, zB - 0.24, 'galv');
      g.box(xr + 0.04, 0, zB - 0.07, 0.3, 0.2, 0.02, 'galv');             // bracket
      for (const s of [-1, 1]) gusset(g, [xr + 0.06, s * 0.045, zB - 0.07], [-0.13, 0, 0], [0, 0, -0.14], 0.006);
      g.tube([[xr, 0, -0.9], [xr, 0, zB - 0.05]], rC, 'cable');
      for (let z = 0.5; z < zB - 0.3; z += 0.6) {
        d.box(xr + 0.03, 0, z, 0.075, 2 * rC + 0.05, 0.045, 'rubber');      // cable cleats
        bolts(g, [-1, 1].map(s => [xr - 0.0075, s * (rC + 0.012), z + 0.0225]), [-1, 0, 0], 0.006);
      }
      g.cyl(xr, 0, zB - 0.05, Math.max(0.05, rC + 0.012), 0.14, 'rubber', 0.035);        // stress cone and seal
      g.ins(xr, 0, zB + 0.09, Lt, ri.r * 0.9, ri.rc * 0.8, 'poly');
      g.cyl(xr, 0, zTop - 0.05, 0.04, 0.08, 'alu');
      g.box(xr, 0, zTop + 0.03, 0.04, 0.012, 0.07, 'alu');                // palm
      bolts(g, [[xr, -0.006, zTop + 0.05], [xr, -0.006, zTop + 0.082]], [0, -1, 0], 0.008);
      d.tube([[xr, 0.012, zB - 0.02], [xr + 0.05, 0.07, zB - 0.02], [xr + 0.12, 0.066, zB - 0.2]], 0.005, 'cu');   // the screen's bond to the post
      g.tube(roundedRun([[xr, 0, zTop + 0.08], [xr - 0.05, 0, Math.max(zTop, t[2]) + 0.12], [xE + 0.05, 0, Math.max(zTop, t[2]) + 0.12], [xE, 0, t[2] - 0.02]], 0.2), rB, 'cond');
      entry = [xr, 0, -0.9];
    }

    // Earth end: insulated bushing, window CT, removable test link, down to the grid
    const zE = Math.min(zt - 0.3, Math.max(z0 + 0.35, 1.25)), xe = -hl - 0.28, zL = Math.min(1.2, Math.max(0.45, zE - 0.75)), zC = Math.min(zE - 0.42, zL + 0.55), xp = -hl - 0.17;
    const [fx, fy] = mods[0], rE = Math.min(0.045, rB);
    g.box(-hl - 0.01, 0, zE - 0.09, 0.02, 0.18, 0.18, 'alu').only2d = true;   // bushing plate
    plate(g, [-hl - 0.012, 0, zE], [-1, 0, 0], rrect(0.18, 0.18, 0.012), 0.008, 'steel');
    bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [-hl - 0.02, a * 0.07, zE + b * 0.07])), [-1, 0, 0], 0.008);
    /* The earth end stays close to earth potential, but a raised enclosure may rise to the phase voltage:
       its bushing is as long as its post insulators, and the lead drops clear of it to a post that stops
       under them */
    const xi = -hl - (ins ? 0.02 + hi : 0.2);
    g.insAx([-hl - 0.02, 0, zE], [xi, 0, zE], 0.045, 0.022);
    d.tube([[-hl + 0.02, 0, zE], [fx - pl / 2 - 0.08, fy, zE], [fx - pl / 2 - 0.08, fy, zMid(0)], [fx - pl / 2 - 0.01, fy, zMid(0)]], rL, 'cu');
    g.tube(ins ? [[xi, 0, zE], [xi - 0.05, 0, zE - 0.05], [xi - 0.05, 0, STAND], [xe, 0, STAND - 0.2], [xe, 0, zL + 0.2]] : [[xi, 0, zE], [xe, 0, zE - 0.05], [xe, 0, zL + 0.2]], rE, 'cu');
    g.cyl(xe, 0, zC, 0.09, 0.1, 'tank').bore = Math.min(0.08, rE + 0.02);      // window CT round the bar
    for (const s of [-1, 1]) d.box((xe + xp) / 2 + 0.03, s * 0.07, zC + 0.02, 0.17, 0.02, 0.03, 'galv');
    g.box(xp, 0, zL - 0.1, 0.02, 0.2, 0.42, 'galv');                         // test link plate
    g.box(xp, 0, 0.15, 0.16, 0.16, 0.02, 'steel');                           // its post, which carries the CT too
    anchors(g, xp, 0, 0.17, 0.15);
    const zP = ins ? STAND - 0.15 : zE - 0.38;
    g.box(xp, 0, 0.17, 0.06, 0.06, zP - 0.17, 'galv');
    for (const z of [zL - 0.05, zL + 0.17]) {
      d.cylAx([xp - 0.01, 0, z], [xe + 0.025, 0, z], 0.025, 'porcg');
      d.box(xe, 0, z - 0.025, 0.05, 0.05, 0.05, 'brass');
    }
    for (let z = zL + 0.95; z < zP - 0.02; z += 0.8) { d.cylAx([xp - 0.03, 0, z], [xe + rE, 0, z], 0.022, 'porcg'); d.box(xe, 0, z - 0.015, 2 * rE + 0.016, 2 * rE + 0.016, 0.03, 'brass'); }
    g.box(xe - 0.03, 0, zL - 0.04, 0.01, 0.04, 0.26, 'cu');                  // the removable link
    bolts(g, [zL - 0.02, zL + 0.2].map(z => [xe - 0.035, 0, z]), [-1, 0, 0], 0.008);
    g.tube([[xe, 0, zL - 0.05], [xe, 0, 0.2], [xe - 0.25, 0.3, -0.4]], rE, 'cu').earthTail = true;
    if (ins) {
      g.box(xp + 0.03, 0.12, zL + 0.32, 0.16, 0.16, 0.24, 'cab');              // the CT's terminal box, on the post
      hatch(g, [xp + 0.03, 0.2, zL + 0.34], [0, 1, 0], 0.13, 0.2);
      gland(g, xp + 0.03, 0.12, zL + 0.32, 0.011);
      d.tube([[xp + 0.03, 0.12, zL + 0.3], [xp + 0.03, 0.12, 0.1]], 0.008, 'cable');
    }

    /* Danger and hot surface signs on both sides, on the plain sheet between the louvres, and the
       maker's stainless rating plate by the terminal end; on a raised unit at eye level on its legs */
    const hs = Math.min(0.2, zu0 - zb1 - 0.02), iB = Math.floor((xs.length - 1) / 2), xm = (xs[iB] + xs[iB + 1]) / 2 - (cols < 2 ? 0.14 : 0);
    g.box(0, -hw - 0.03, z0 + H * 0.55, 0.3, 0.03, 0.2, 'sign').only2d = true;
    for (const sy of [-1, 1]) {
      const zz = ins ? 1.6 : two ? (zb1 + seam - 0.1) / 2 : zb, x = ins ? legX[1] : xm, y = ins ? hw - 0.06 + bw / 2 : hw + tp, h = ins ? 0.2 : Math.min(0.2, hs);
      const s = placard(g, [x - (ins ? 0 : 0.1), sy * (y + 0.001), zz], [0, sy, 0], 0.3, h, 'hv', { back: 'sign' });
      hotSign(g, ins ? [x, sy * y, zz - 0.24] : [x - 0.1 + s.w / 2 + 0.06 + h * 0.4, sy * y, zz - h * 0.12], [0, sy, 0], h * 0.85);
    }
    const [px, pz] = ins ? [legX[0], 1.6] : [hl - Math.min(0.32, MOD * 0.25), two ? (zb1 + seam - 0.1) / 2 : zb];
    placard(g, [px, -(ins ? hw - 0.06 + bw / 2 : hw + tp) - 0.005, pz], [0, -1, 0], ins ? 0.15 : 0.19, ins ? 0.087 : 0.11, 'np', { back: 'steelw' });
    // Its name and number at that end, on the other side
    placard(g, [px, (ins ? hw - 0.06 + bw / 2 : hw + tp) + 0.005, pz], [0, 1, 0], 0.3, 0.1, 'label', { back: 'alu' });

    return { prims: g.p, term: { n: t }, entry, boxed: cable, foot: { x: Math.max(padR, hl + 0.6), y: hw + 0.3 } };
  },
});
