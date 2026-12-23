/* Cable sealing end (cse): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js.

   Three outdoor terminations on a platform, and as many again behind them for each further cable a
   phase has. From the top down, a fluid filled one (Um above 52 kV, or porcelain):
   - the top bolt, crimped or shear bolted to the conductor, so its diameter goes by the conductor:
     30 mm to 500 mm2, 40 mm below 1200 mm2, 50 mm from there (Pfisterer DOC145-C45, DOC170-C58);
   - the head plate, the hollow insulator and its cast flange. One insulator takes a wide range of cable
     (nkt FEV 145: 34.5 to 108 mm over the insulation, to 2500 mm2), so the cable changes nothing here;
   - a square base plate on four cast resin support insulators, 112 mm high together (Pfisterer), so
     the cable's sheath touches no steel and can be tested;
   - the entrance bell with the sheath's earth terminal, and a shrink sleeve closing it to the cable, at
     most 500 mm in all below the plate (Pfisterer);
   - the cable in aluminium cleats, bent into the ground at ten times its diameter (ABB, table 19).
   Up to 52 kV a composite one is slip-on: silicone sheds on the cable itself.
   Lengths by Um, base plate to head plate: nkt FEV 1.06 m at 72.5 kV, 1.71 at 145, 2.64 at 245, 4.98 at
   420 and 550. Heaviest 1850 kg, so from 245 kV the head has lifting eyes. */

import { roundedRun, rounded, place } from '../geo.js';
import { Detail, hatch, bolts, boltCircle, placard } from './detail.js';
import { rrect, circle, lug, strip, upn, angle, ipe, plate, steel, pad as tpad } from './shapes.js';
import { def, SUPH, r2, SUPPORT, MAT, PLINTH, Geo, insR, legW, clearanceN, support, anchors, pad, riser, interp } from './common.js';
import { cableText } from './line.js';

/* Outside diameter (mm) of a single core XLPE cable with a copper wire screen, by Um and conductor
   section: 240, 630, 1000, 1600, 2500 mm2. ABB XLPE land cable systems, tables 22 to 32 (2500 mm2 at 52
   and 72.5 kV carried on from 2000). Under 52 kV the same cable less its thinner insulation, 3.4 mm at
   12 kV and 5.5 at 24 kV against 8.0 (IEC 60502-2). The high voltages start at 500 to 800 mm2: a
   smaller conductor takes thicker insulation, so the cable gets no thinner. */
const OD = [[12, 39, 52, 62, 76, 89], [24, 43, 56, 66, 80, 93], [36, 48, 61, 71, 85, 98], [52, 48, 61, 71, 85, 98], [72.5, 50, 63, 73, 87, 100], [123, 64, 72, 82, 97, 110], [145, 68, 76.5, 86, 101, 114],
  [170, 76, 81, 91, 105.5, 118.5], [245, 94, 96, 105, 119, 132], [300, 98, 98, 107, 121, 134], [362, 106, 106, 111, 124, 137], [420, 116, 116, 119, 128, 141], [550, 125, 125, 125, 136, 149]];
const AREAS = [240, 630, 1000, 1600, 2500];

/* What a cable's text says: { n, area, d, bolt }. n cables a phase (1 to 4 are drawn), the conductor's
   section in mm2 (a figure in kcmil is turned into it), the cable's outside diameter and the top
   bolt's, in metres. "2 x 1600 mm2 Al XLPE", "1x1C x 630", "800 mm2" and "2000 kcmil" are all read. */
export function cableOf(text, Um) {
  const s = String(text || '').replace(/(\d)[\s,](?=\d{3}(?!\d))/g, '$1'), k = /kcmil|mcm/i.test(s) ? 0.5067 : 1;
  const nums = [...s.matchAll(/\d+(?:\.\d+)?/g)].map(m => +m[0]), size = nums.filter(v => v >= 16), m = /^\D*(\d{1,2})\s*(?:no\.?\s*)?[×x*]/i.exec(s);
  const area = Math.max(50, Math.min(3500, size.length ? size[0] * k : 1000)), n = m ? Math.max(1, Math.min(4, +m[1])) : 1;
  const row = interp(OD, Um), q = Math.sqrt(area), at = AREAS.map(Math.sqrt);
  let i = 1;
  while (i < at.length - 1 && q > at[i]) i++;
  const d = row[i - 1] + (row[i] - row[i - 1]) * (q - at[i - 1]) / (at[i] - at[i - 1]);
  return { n, area, d: Math.max(22, d) / 1000, bolt: area <= 500 ? 0.03 : area < 1200 ? 0.04 : 0.05 };
}

/* The bonding lead's outside diameter (m): the first of the sizes made, 120, 240, 300 and 500 mm2
   (Prysmian), that carries the yard's fault current for its time, 143 A/mm2 for one second (copper in
   XLPE, 90 to 250 degrees C) */
const LEADS = [[120, 0.02], [240, 0.026], [300, 0.029], [500, 0.036]];
const leadOf = c => { const a = (c.Ik || 40) * 1000 * Math.sqrt(c.tk || 1) / 143; return (LEADS.find(v => a <= v[0]) || LEADS[LEADS.length - 1])[1]; };

const range = n => Array.from({ length: n }, (_, i) => i);
const only2d = q => { q.only2d = true; return q; };

/* The sizes everything else is measured from. The base plate and the spacing of the support insulators
   grow with Um: 420 and 345 mm to 170 kV, 600 and 500 mm at 245 to 300 kV, 700 and 600 mm from 362 kV
   (Sudkabel, Pfisterer), and with a longer, so wider, insulator than usual for the voltage. */
function sizes(P, c) {
  const C = cableOf(P.cable, c.Um), ri = insR(P.insH), rc = ri.rc * 1.6, slip = c.Um <= 52 && P.mat === 'poly';
  const [BP0, SO0, soH] = interp([[36, 0.34, 0.26, 0.11], [170, 0.42, 0.345, 0.13], [245, 0.6, 0.5, 0.15], [300, 0.6, 0.5, 0.15], [362, 0.7, 0.6, 0.17]], c.Um);
  // The insulator narrows a little to the top; ra its cast collar at the foot, Rb the flange under it
  const tp = P.mat === 'porc' ? [1.04, 0.94] : [1, 1], ra = rc * tp[0] * 1.24, Rb = ra + Math.min(0.05, 0.025 + ra * 0.12);
  const BP = slip ? BP0 : Math.max(BP0, 2 * Rb + 0.02), SO = SO0 + BP - BP0, MP = Math.max(0.5, BP + 0.1);
  // From 245 kV a ring grades the head
  const ring = c.Um >= 245 ? 0.3 + 0.0004 * c.Um : 0, rw = 0.035 + 0.00004 * Math.max(0, c.Um - 245);
  /* Further cables of a phase stand behind the first at the same potential, so what sets them apart is
     room for a jointer between their stands, and between their rings */
  const dx = Math.max(1, MP + 0.5, ring ? 2 * (ring + rw) + 0.3 : 0);
  return { C, ri, rc, slip, BP, SO, soH, tp, ra, Rb, MP, ring, rw, dx, rCab: C.d / 2, rs: C.bolt / 2 };
}

def({
  type: 'cse', name: 'Cable sealing end', short: 'Cable sealing end', group: 'line', desig: 'X1', role: 'end', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Termination height', unit: 'm', min: 0.3, max: 8, step: 0.05, def: c => r2(c.ins * 1.25), tip: 'Base plate to head plate. Makers list about 1.1 m at 72.5 kV, 1.7 m at 145 kV, 2.6 m at 245 kV and 5 m at 420 kV. A polluted site needs a longer one, for its creepage.' },
    { k: 'cable', label: 'Cable', text: true, eg: ['1 × 400 mm² Cu XLPE', '1 × 2500 mm² Cu XLPE', '2 × 1600 mm² Al XLPE'], def: c => cableText(c), tip: 'Cables per phase and conductor size, e.g. 2 × 1600 mm² Cu XLPE. The size sets the cable\'s diameter, so its bend, cleats and entrance, and the top bolt. Each further cable has its own termination behind the first, and its own link box (4 at most are drawn).' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    { k: 'guard', label: 'Anti-climb guard', opts: [['no', 'None'], ['mesh', 'Mesh guard round the structure']], def: () => 'no', tip: 'A mesh screen round the foot of the support, so no one climbs to the live terminations.' },
    { k: 'deck', label: 'Platform', opts: [['dead', 'Worked from with the circuit dead'], ['live', 'Reached while live']], def: () => 'dead', tip: '', tipOpts: {
      dead: 'it sits 1.3 m under the terminations, its ladder behind a locked gate opened under a permit.',
      live: 'it drops so the insulation base stays 2.25 m up and the live parts H above it (IEC 61936-1 7.2.4).' } },
    { ...MAT, tip: 'Porcelain is brown and heavy, on cemented flanges. Composite is a glass fibre tube with silicone sheds. Up to 52 kV a composite termination slips onto the cable and has no base plate.' }],
  // The bay's first terminations stand at its middle, any further ones behind them (+x)
  len: (P, c) => { const z = sizes(P, c); return 1.8 + 2 * (z.C.n - 1) * z.dx; },
  build(P, ctx) {
    const g = new Geo(), d = new Detail(g), c = ctx.c, z0 = P.supH, zt = z0 + P.insH, term = [], ph = ctx.ph, indiv = P.support === 'individual';
    const { C, ri, rc, slip, BP, SO, soH, tp, ra, Rb, MP, ring, rw, dx, rCab, rs } = sizes(P, c), sets = range(C.n), back = (C.n - 1) * dx;
    const yLo = Math.min(...ph), yHi = Math.max(...ph), mid = (yLo + yHi) / 2;
    // The structure: legs and beams carrying a working platform a jointer stands on, about
    // 1.3 m under the base plates of the terminations, used with the circuit dead. If it is to
    // be reached live, it drops until the insulation base is 2.25 m and the live parts H over it.
    const N = clearanceN(c.Um, c.LI, c.SI, c.clr).pe, H = Math.max(N + 2250, 2500) / 1000;
    const zp = P.deck === 'live' ? Math.max(0.6, Math.min(z0 - 2.25, z0 + P.insH - H)) : Math.max(0.6, z0 - 1.3);
    const hx = 0.8, xR = hx + back, xs = [-0.55, ...sets.map(i => 0.55 + i * dx)], strips = indiv ? ph.map(y => [y - 0.6, y + 0.6]) : [[yLo - 0.75, yHi + 0.75]];
    const arm = 0.14, st = MP / 2 - 0.04;   // the crosshead's depth; the stand's legs, out from its middle
    const zPl = slip ? z0 - 0.15 : z0 - 0.09 - soH;                    // top of the mounting plate
    // The entrance bell under the base plate, the sealing sleeve below it onto the sheath
    const rb = Math.max(0.05, rCab * 1.35), re = rb * 1.25, LB = Math.max(0.26, 0.22 + 0.0006 * c.Um), LS = 0.25 + 0.0003 * c.Um;
    const zE = slip ? z0 - 0.07 : z0 - 0.09 - LB - LS;                  // the lowest part of the termination
    const zb = slip ? z0 - 0.04 : zPl - 0.1;                            // the sheath's earth terminal
    /* The cable's riser: a channel xc behind the cable, its web to the cable, up to the last cleat under
       the termination. The bonding lead comes down inside it, at xl */
    const xc = Math.max(0.12, re + 0.012), rl = leadOf(c) / 2, xl = xc + 0.006 + rl + 0.003, zc = Math.max(0.3, slip ? zPl - 0.2 : zE - 0.12), zg = -0.35;
    const lx = xR + 0.35, boxes = sets.map(i => mid + (i - (C.n - 1) / 2) * 0.95);   // the link boxes

    structure();
    for (const [i, ly] of boxes.entries()) linkBox(ly, i);
    if (P.guard === 'mesh') mesh();
    ph.forEach((y, k) => {
      for (const i of sets) {
        // Each is built about its own cable, then set down at its place along the bay
        const one = new Geo();
        termination(one, k, i * dx, i);
        for (const q of i ? place(one.p, [i * dx, y, 0], 0) : place(one.p, [0, y, 0], 0)) g.p.push(q);
        if (i) jumper(y, i);
      }
      const t = [-0.25, y, zt + 0.2];
      term.push({ t, a: t, b: t });
      ctx.live.push({ k, lowZ: zt, insBase: z0, halfW: Math.max(ri.r * 1.2, ring ? 0.34 + 0.0004 * c.Um : 0) });
    });
    // ends: where each phase's cable runs on below ground, away from the yard
    return { prims: g.p, term, ends: ph.map(y => [1.6 + back, y, -1.2]) };

    /* The platform: grating on beams across the bay (on one frame) or on a crosshead over each pedestal,
       bearers under the terminations' stands, rails and toe boards, and the ladder */
    function structure() {
      support(g, ctx, P, xs, indiv ? zp - arm : zp);
      const beam = indiv ? 0.037 : Math.max(0.2, legW(zp) * 0.7) / 2, S = upn(0.1);
      // A common platform over a wide phase spacing gets a leg under each beam at each phase too
      if (!indiv && yHi - yLo > 5) for (const y of ph.slice(1, -1)) for (const x of xs) {
        const w = legW(zp), zl = zp - (zp > 4 ? 0.3 : 0.22);
        pad(g, x, y, w + 0.24, PLINTH);
        g.box(x, y, PLINTH, w + 0.14, w + 0.14, 0.03, 'steel');
        anchors(g, x, y, PLINTH + 0.03, w + 0.14);
        g.lat([x, y, PLINTH + 0.03], [x, y, zl], w);
      }
      if (indiv) for (const [ya, yb] of strips) for (const x of xs) {
        only2d(g.box(x, (ya + yb) / 2, zp - arm, 0.073, yb - ya, arm, 'steel'));
        steel(g, [x, ya, zp - arm / 2], [x, yb, zp - arm / 2], ipe(arm), [0, 0, 1], 'steel');
      }
      for (const y of ph) for (const s of [-1, 1]) for (let i = 1; i < xs.length; i++) steel(g, [xs[i - 1] + beam, y + s * st, zp - 0.05], [xs[i] - beam, y + s * st, zp - 0.05], s > 0 ? S : S.map(v => [-v[0], v[1]]).reverse(), [0, 0, 1], 'steel');
      const xm = back / 2, L = xR + hx, rail = 0.024;
      strips.forEach(([ya, yb], j) => {
        const ym = (ya + yb) / 2;
        g.box(xm, ym, zp, L, yb - ya, 0.04, 'steelw');
        for (let x = -hx + 0.03; x < xR; x += 0.052) d.box(x, ym, zp + 0.04, 0.009, yb - ya, 0.009, 'galv');
        // Tube rails and posts on the outer edge and the ends, and a gap at the ladder's head. On the
        // bay side the two rails lift out, so a termination can be brought in
        g.cylAx([xR, ya, zp + 1], [xR, yb, zp + 1], rail, 'steel');
        g.cylAx([xR, ya, zp + 0.5], [xR, yb, zp + 0.5], 0.017, 'steel');
        d.box(xR, ym, zp + 0.04, 0.015, yb - ya, 0.13, 'galv');
        for (const z of [0.5, 0.95]) d.cylAx([-hx, ya, zp + z], [-hx, yb, zp + z], 0.013, 'warn');
        for (let y = ya + 1.3; y < yb - 0.15; y += 1.3) { d.cyl(xR, y, zp, 0.021, 1, 'steel'); if (Math.abs(((y - ya) / 1.3) % 2) < 0.01) d.cyl(-hx, y, zp, 0.021, 0.96, 'steel'); }
        for (const yy of [ya, yb]) {
          for (const x of [-hx, xR]) g.cyl(x, yy, zp, rail, 1.02, 'steel');
          for (const [xa, xb] of !j && yy === ya ? [[-hx, -0.3], [0.3, xR]] : [[-hx, xR]]) {
            g.cylAx([xa, yy, zp + 1], [xb, yy, zp + 1], rail, 'steel');
            d.cylAx([xa, yy, zp + 0.5], [xb, yy, zp + 0.5], 0.017, 'steel');
            d.box((xa + xb) / 2, yy, zp + 0.04, xb - xa, 0.015, 0.13, 'galv');
            if (Math.abs(xa) < 0.31 || Math.abs(xb) < 0.31) d.cyl(Math.abs(xa) < 0.31 ? xa : xb, yy, zp, rail, 1, 'steel');
          }
        }
      });
      // The ladder up to the platform at its end, a locked gate at its head when it is worked dead
      const ya = strips[0][0], yl = ya - 0.25;
      for (const x of [-0.22, 0.22]) {
        g.box(x, yl, 0, 0.05, 0.05, zp + 1, 'steel');
        for (const z of [zp + 0.01, zp + 0.98]) d.cylAx([Math.sign(x) * 0.22, yl, z], [Math.sign(x) * (z > zp + 0.5 ? 0.3 : 0.22), ya, z], 0.012, 'steel');
      }
      for (let z = 0.3; z < zp; z += 0.3) g.cylAx([-0.22, yl, z], [0.22, yl, z], 0.013, 'steel');
      d.box(0, (yl + ya) / 2, zp + 0.01, 0.4, ya - yl - 0.03, 0.025, 'galv');   // the step across to the deck
      if (P.deck !== 'live') {
        g.box(0, yl + 0.05, zp + 0.05, 0.44, 0.03, 0.9, 'fence');
        g.box(0.15, yl + 0.02, zp + 0.55, 0.12, 0.04, 0.1, 'warn');
        placard(g, [0, yl + 0.033, zp + 0.8], [0, -1, 0], 0.225, 0.15, 'hv', { back: 'steelw' });
      }
    }

    /* A link box on a short stand at the foot of the structure: the three leads of one group of cables
       come up through its floor, to the links and the sheath voltage limiters inside */
    function linkBox(ly, i) {
      pad(g, lx, ly, 0.5);
      g.box(lx, ly, 0.15, 0.08, 0.08, 0.35, 'steel');
      d.box(lx, ly, 0.15, 0.2, 0.2, 0.012, 'steel');
      bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [lx + a * 0.07, ly + b * 0.07, 0.162])), [0, 0, 1], 0.012);
      g.box(lx, ly, 0.5, 0.3, 0.6, 0.45, 'cab');
      d.box(lx + 0.01, ly, 0.95, 0.36, 0.64, 0.012, 'cab');
      hatch(g, [lx + 0.15, ly, 0.52], [1, 0, 0], 0.56, 0.4);
      // Its earth conductor up from the grid, its danger notice, the circuit's name on the first
      riser(g, lx + 0.05, ly + 0.06, 0.48);
      placard(g, [lx + 0.18, ly - 0.13, 0.86], [1, 0, 0], 0.1, 0.07, 'hv');
      if (!i) placard(g, [lx - 0.151, ly, 0.8], [-1, 0, 0], 0.3, 0.1, 'label');
    }

    // Mesh guard on the four sides, below the live terminations, on posts at 2.5 m or closer
    function mesh() {
      const gh = Math.min(2.4, z0 - 0.3), xa = -(hx + 0.4), xb = lx + 0.55, ya = Math.min(yLo - 1.1, boxes[0] - 0.7), yb = Math.max(yHi + 1.1, boxes[C.n - 1] + 0.7);
      g.box((xa + xb) / 2, ya, 0, xb - xa, 0.03, gh, 'fence');
      g.box((xa + xb) / 2, yb, 0, xb - xa, 0.03, gh, 'fence');
      g.box(xa, (ya + yb) / 2, 0, 0.03, yb - ya, gh, 'fence');
      g.box(xb, (ya + yb) / 2, 0, 0.03, yb - ya, gh, 'fence');
      const nx = Math.ceil((xb - xa) / 2.5), ny = Math.ceil((yb - ya) / 2.5);
      for (const y of [ya, yb]) for (let i = 0; i <= nx; i++) d.cyl(xa + (xb - xa) * i / nx, y, 0, 0.03, gh + 0.03, 'galv');
      for (const x of [xa, xb]) for (let i = 1; i < ny; i++) d.cyl(x, ya + (yb - ya) * i / ny, 0, 0.03, gh + 0.03, 'galv');
      placard(g, [xa - 0.017, mid, gh * 0.7], [-1, 0, 0], 0.45, 0.3, 'keepout');
    }

    /* One termination, its cable and its bonding lead, about its own axis. X is how far behind the
       phase's first it stands, i which of the phase's cables it is */
    function termination(g, k, X, i) {
      const d = new Detail(g);
      stand(g, d);
      if (slip) slipOn(g, d); else filled(g, d);
      head(g, d, i);
      cable(g, d, X, i);
      lead(g, d, k, X, i);
    }

    /* The stand from the platform to the mounting plate: four angle legs on the bearers, two channels
       and two angles round the head. The plate is slotted from the cable's hole to one side, so no
       steel closes round the single core cable */
    function stand(g, d) {
      const z1 = zp + 0.04, zu = zPl - 0.012, h = zu - z1, A = angle(0.06), U = upn(0.08), low = h > 0.16;
      only2d(g.box(0, 0, z1, MP, MP, 0.04, 'steel'));
      only2d(g.box(0, 0, zPl - 0.04, MP, MP, 0.04, 'steel'));
      const at = [-1, 1].flatMap(sx => [-1, 1].map(sy => [sx, sy]));
      for (const [sx, sy] of at) {
        only2d(g.box(sx * st, sy * st, zp + 0.08, 0.06, 0.06, Math.max(0.02, zPl - 0.04 - zp - 0.08), 'steel'));
        // (the heel of each angle outwards)
        const S = A.map(([x, y]) => [-sx * (x - 0.03), -sy * (y - 0.03)]);
        d.ext([sx * st, sy * st, z1], [0, 0, 1], Math.max(0.02, h), sx * sy > 0 ? S : S.reverse(), 'steel', { u: [1, 0, 0] });
        d.box(sx * st, sy * st, z1, 0.12, 0.09, 0.01, 'steel');
      }
      bolts(g, at.flatMap(([sx, sy]) => [-1, 1].map(b => [sx * st - sx * 0.02 + b * 0.028, sy * (st - 0.03), z1 + 0.01])), [0, 0, 1], 0.01);
      if (low) {
        for (const s of [-1, 1]) {
          steel(d, [-MP / 2, s * (st - 0.03), zu - 0.04], [MP / 2, s * (st - 0.03), zu - 0.04], s > 0 ? U.map(v => [-v[0], v[1]]).reverse() : U, [0, 0, 1], 'steel');
          d.box(s * (st + 0.027), 0, zu - 0.06, 0.006, 2 * st, 0.06, 'steel');
        }
      }
      // A tall stand is tied half way up and braced on its two sides
      if (h > 1.5) for (const s of [-1, 1]) {
        for (const q of [[[s * st, -st], [s * st, st]], [[-st, s * st], [st, s * st]]]) d.cylAx([...q[0], z1 + h / 2], [...q[1], z1 + h / 2], 0.016, 'steel');
        d.cylAx([-st, s * st, z1 + 0.06], [st, s * st, z1 + h / 2], 0.014, 'steel');
        d.cylAx([st, s * st, z1 + h / 2], [-st, s * st, zu - 0.1], 0.014, 'steel');
      }
      const e = (slip ? rCab * 1.25 : re) + 0.03, w = slip ? rl + 0.006 : 0.012, a0 = Math.asin(w / e), m = MP / 2, arc = range(17).map(j => { const t = -a0 - (2 * Math.PI - 2 * a0) * j / 16; return [e * Math.cos(t), e * Math.sin(t)]; });
      d.ext([0, 0, zu], [0, 0, 1], 0.012, [[m, -m], [m, -w], ...arc, [m, w], [m, m], [-m, m], [-m, -m]].reverse(), 'steel', { u: [1, 0, 0] });
      // The rating plate on the bay side of the stand, a kerb round the opening in the grating
      if (low) placard(g, [-st - 0.031, 0, zu - 0.07], [-1, 0, 0], 0.14, 0.09, 'np', { back: 'steelw' });
      const ro = zE < zp + 0.08 ? re + 0.02 : rCab * 1.3 + 0.012, x1 = xc + 0.06;
      d.ext([0, 0, zp + 0.035], [0, 0, 1], 0.05, [[-ro - 0.012, -ro - 0.012], [x1, -ro - 0.012], [x1, ro + 0.012], [-ro - 0.012, ro + 0.012]], 'galv', { u: [1, 0, 0], holes: [[[-ro, -ro], [x1 - 0.008, -ro], [x1 - 0.008, ro], [-ro, ro]]] });
    }

    /* A fluid filled termination up to its head plate. A hollow porcelain or composite insulator, a
       silicone stress cone inside its foot */
    function filled(g, d) {
      const soR = Math.max(0.035, (BP - SO) * 0.42), corners = [-1, 1].flatMap(sx => [-1, 1].map(sy => [sx * SO / 2, sy * SO / 2])), porc = P.mat === 'porc';
      const L = P.insH, col = Math.min(0.075, L * 0.09);
      // The base plate on its support insulators, bolted from above and from under the mounting plate
      for (const [x, y] of corners) g.ins(x, y, zPl, soH, soR, soR * 0.62, 'porc');
      bolts(g, corners.map(p => [...p, z0 - 0.06]), [0, 0, 1], 0.015);
      bolts(g, corners.map(p => [...p, zPl - 0.012]), [0, 0, -1], 0.013);
      only2d(g.box(0, 0, z0 - 0.09, BP, BP, 0.03, 'alu'));
      plate(d, [0, 0, z0 - 0.09], [0, 0, 1], rrect(BP, BP, 0.03), 0.03, 'alu');
      // The cast flange: cemented round porcelain on a flat rim, or a cone bonded to the glass fibre tube
      only2d(g.cyl(0, 0, z0 - 0.06, Rb, 0.06, 'alu'));
      const F = porc
        ? [[0, 0], [0, Rb], [0.022, Rb, 0.005], [0.022, ra + 0.01, 0.006], [0.055, ra + 0.004, 0.006], [0.06 + col, ra, 0.006], [0.06 + col, rc * tp[0] * 1.1]]
        : [[0, 0], [0, Rb], [0.016, Rb, 0.004], [0.022, Rb - 0.012, 0.004], [0.02 + col * 0.8, ra + 0.004, 0.02], [0.06 + col, ra, 0.008], [0.06 + col, rc]];
      d.rev([0, 0, z0 - 0.06], [0, 0, 1], rounded(F, 3), 'alu', 28);
      boltCircle(g, [0, 0, z0 - 0.06 + (porc ? 0.022 : 0.02)], Rb - 0.018, 8, [0, 0, 1], 0.011);
      if (porc) for (const [z, r] of [[z0 + col, tp[0]], [zt - col - 0.005, tp[1]]]) d.cyl(0, 0, z, rc * r * 1.2, 0.005, 'conc');
      // Its filling plug
      d.cylAx([0, -ra + 0.004, z0 - 0.018], [0, -ra - 0.026, z0 - 0.018], 0.013, 'brass').hex = true;
      Object.assign(g.ins(0, 0, z0, L, ri.r * 1.15, rc, P.mat), { bare: true, tp });   // (the castings cover its ends)
      /* The entrance bell, flanged up to the base plate, and the shrink sleeve over its neck and the
         sheath joint, down onto the cable's jacket */
      only2d(g.cyl(0, 0, z0 - 0.09 - LB, rb, LB, 'alu', re));
      only2d(g.cyl(0, 0, zE, rCab * 1.08, LS + 0.03, 'rubber', rb * 0.98));
      const zs = z0 - 0.09, D = zs - zb;
      d.rev([0, 0, zs], [0, 0, -1], rounded([[0, 0], [0, re + 0.022], [0.014, re + 0.022, 0.003], [0.014, re, 0.004], [LB * 0.4, re, 0.02], [LB * 0.56, rb, 0.02], [LB * 0.9, rb]], 3), 'alu', 24);
      boltCircle(g, [0, 0, zs - 0.014], re + 0.011, 8, [0, 0, -1], 0.007);
      const top = Math.max(LB * 0.62, D + 0.045);
      d.rev([0, 0, zs], [0, 0, -1], rounded([[top, rb * 0.9], [top, rb + 0.006, 0.004], [LB, rb + 0.008, 0.03], [LB + LS * 0.45, rCab + 0.011, 0.04], [LB + LS, rCab + 0.007, 0.004], [LB + LS, rCab * 0.9]], 3), 'rubber', 20);
    }

    /* A slip-on termination: sheds moulded in silicone and pushed over the cable's insulation, its
       stress cone inside the swelling at their foot, and the cable held in a cleat on the plate */
    function slipOn(g, d) {
      only2d(g.cyl(0, 0, zPl, rCab * 1.3, 0.08, 'alu'));
      cleat(g, d, zPl + 0.035, 0, true);
      only2d(g.cyl(0, 0, z0 - 0.07, rCab * 1.12, 0.12, 'poly'));
      d.rev([0, 0, z0 - 0.07], [0, 0, 1], rounded([[0, rCab * 0.9], [0, rCab + 0.004, 0.003], [0.03, rCab + 0.005, 0.01], [0.06, rCab + 0.013, 0.02], [0.1, rCab + 0.013, 0.01], [0.125, rCab + 0.004]], 3), 'poly', 20);
      g.ins(0, 0, z0 + 0.05, P.insH - 0.17, rCab + 0.045, rCab * 1.12, 'poly').bare = true;
      g.cyl(0, 0, zt - 0.12, rCab * 1.12, 0.1, 'poly', rCab * 0.75);
      // The crimped lug's barrel on the conductor
      g.cyl(0, 0, zt - 0.03, rCab * 0.6, 0.1, 'alu', rs * 1.2);
      // Constant force spring and braid on the wire screen, under the sheds
      d.cyl(0, 0, zb - 0.045, rCab * 1.05, 0.022, 'cu');
    }

    // The head plate and the top bolt, and from 245 kV the ring that grades them
    function head(g, d, i) {
      if (!slip) {
        const at = rc * tp[1] * 1.24, Rh = at + 0.02, col = Math.min(0.075, P.insH * 0.09), Rf = ri.rc * 1.9;
        only2d(g.cyl(0, 0, zt, Rf, 0.04, 'alu'));
        only2d(g.cyl(0, 0, zt + 0.04, Rf * 1.06, 0.08, 'alu', Rf * 0.6));
        const b = Math.max(rs * 1.5, 0.03), dome = Math.max(b + 0.02, Rh * 0.62);
        d.rev([0, 0, zt], [0, 0, 1], rounded([[-col, rc * tp[1] * 0.9], [-col, at, 0.005], [-0.012, at, 0.005], [-0.006, Rh, 0.004], [0.024, Rh, 0.008], [0.026, dome, 0.006], [0.062, dome, 0.022], [0.075, b, 0.008], [0.13, b, 0.004], [0.13, 0]], 3), 'alu', 28);
        const rh = (Rh + dome) / 2;
        boltCircle(g, [0, 0, zt + 0.024], rh, 8, [0, 0, 1], 0.009);
        d.cyl(0, -(dome + b) / 2, zt + 0.055, 0.01, 0.03, 'brass').hex = true;   // the vent the fluid is filled to
        if (ring) {
          for (const s of [-1, 1]) d.ringAx([0, s * rh, zt + 0.052], [1, 0, 0], 0.02, 0.006, 'galv');
          // Bent flat straps out from the head plate and down to the ring
          const t = 0.008, w = 0.05, zr = zt - 0.15 + rw, dz = zr - zt - 0.024;
          for (const v of [1, 3, 5, 7].map(q => q * Math.PI / 4)) {
            const ca = Math.cos(v), sa = Math.sin(v);
            d.ext([-sa * w / 2, ca * w / 2, zt + 0.024 + t / 2], [sa, -ca, 0], w, strip([[rh - 0.02, 0], [Rh + 0.02, 0], [Rh + 0.04, -0.012], [ring - 0.045, dz + 0.014], [ring - 0.028, dz], [ring + 0.024, dz]], t), 'alu', { u: [ca, sa, 0] });
            bolts(g, [[ca * ring, sa * ring, zr + t]], [0, 0, 1], 0.01);
          }
          g.ring(0, 0, zt - 0.15, ring, rw);
        }
      }
      // The bolt: a collar, and the last 100 mm or more turned to the size its clamp takes
      const zs = zt + 0.2, zk = slip ? zt + 0.07 : zt + 0.12, Lb = slip ? 0.22 : 0.18;
      only2d(g.cyl(0, 0, zk, rs, Lb, 'alu'));
      d.rev([0, 0, zk], [0, 0, 1], [[0, rs * 1.25], [0.02, rs * 1.25], [0.024, rs], [Lb - 0.005, rs], [Lb, rs - 0.005], [Lb, 0]], 'alu', 18);
      /* The clamp: a split block bored to the bolt, with a drilled pad towards the busbar (-x). On the
         first, the bay conductor's compression lug lies on the pad, its barrel ending at the terminal */
      only2d(g.box(0, 0, zs - 0.04, rs * 2 + 0.05, rs * 2 + 0.05, 0.08, 'alu'));
      only2d(g.box(-rs - 0.07, 0, zs - 0.02, 0.12, 0.06, 0.04, 'alu'));
      const w = rs * 2 + 0.036, y1 = rs + 0.03;
      d.ext([0, 0, zs - 0.04], [0, 0, 1], 0.08, [[-w / 2, -y1], [-0.002, -y1], [-0.002, -rs * 0.9], [0.002, -rs * 0.9], [0.002, -y1], [w / 2, -y1], [w / 2, y1], [0.002, y1], [0.002, rs * 0.9], [-0.002, rs * 0.9], [-0.002, y1], [-w / 2, y1]], 'alu', { u: [1, 0, 0] });
      bolts(g, [-1, 1].flatMap(s => [-0.02, 0.02].map(z => [w / 2, s * (rs + 0.016), zs + z])), [1, 0, 0], 0.009);
      const holes = tpad(d, [-w / 2 + 0.004, 0, zs - 0.022], [-1, 0, 0], [0, 0, 1], 0.2 - w / 2, 0.096, 0.02, 'alu', { p: 0.045, r: 0.007 });
      if (!i) {
        plate(d, [-0.2, 0, zs - 0.012], [0, 0, 1], rrect(0.13, 0.09, 0.008).map(([x, y]) => [x + 0.065, y]), 0.016, 'alu', { u: [1, 0, 0] });
        g.cylAx([-0.18, 0, zs], [-0.25, 0, zs], 0.037, 'alu', 0.03);
        bolts(g, holes.map(p => [p[0], p[1], zs + 0.004]), [0, 0, 1], 0.011);
        bolts(g, holes.map(p => [p[0], p[1], zs - 0.032]), [0, 0, -1], 0.011);
      } else bolts(g, holes.map(p => [p[0], p[1], zs + 0.001]), [0, 0, 1], 0.011);
    }

    // From the bolt of a phase's cable in front to the pad of the one behind it, at one potential
    function jumper(y, i) {
      const zs = zt + 0.2, xa = (i - 1) * dx + rs + 0.018, xb = i * dx - 0.2, r = Math.max(0.012, (c.cond || 0.03) / 2), s = Math.min(0.07, (xb - xa) * 0.12);
      g.tube(range(9).map(j => { const u = j / 8; return [xa + 0.06 + (xb + 0.01 - xa - 0.06) * u, y, zs + 0.004 + r * 0.4 + 4 * s * u * (1 - u)]; }), r, 'cond');
      d.cylAx([xa - 0.004, y, zs], [xa + 0.09, y, zs + r * 0.4 + 0.012], r * 1.4, 'alu');
      plate(d, [xb - 0.002, y, zs - 0.012], [0, 0, 1], [[0, -0.035], [0.11, -0.035], [0.11, 0.035], [0, 0.035]], 0.014, 'alu', { u: [1, 0, 0] });
    }

    /* A two part aluminium cleat with a rubber lining, its two bolts through to the channel at xc. No
       steel closes round a single core cable */
    function cleat(g, d, z, foot = xc, flat = false) {
      const r = rCab * 1.06 + 0.004, w = r + 0.034, f = r + 0.016, h = 0.06;
      if (!flat) only2d(g.box(foot / 2 + rCab * 0.3, 0, z - 0.035, foot - rCab * 0.6, 0.16, 0.07, 'alu'));
      const xb = flat ? f : foot;
      d.ext([0, 0, z - h / 2], [0, 0, 1], h, [[-f, -r * 0.6], [-0.03, -r - 0.012], [-0.03, -w], [xb - 0.02, -w], [xb, -w], [xb, w], [-0.03, w], [-0.03, r + 0.012], [-f, r * 0.6]], 'alu', { u: [1, 0, 0], holes: [circle(r, 16)] });
      d.cyl(0, 0, z - h / 2 - 0.004, r + 0.0015, h + 0.008, 'rubber');
      bolts(g, [-1, 1].map(s => [-0.03, s * (r + 0.022), z]), [-1, 0, 0], 0.009);
    }

    /* The cable: up out of the ground through a duct mouth, against its channel behind an aluminium guard
       over the first 2 m, and into the termination. Below ground it turns out of the yard at ten times
       its diameter, the least a cable takes once laid (ABB: 15 while it is pulled in) */
    function cable(g, d, X, i) {
      const xe = 1.6 + back - X, zd = -1.2, off = (i - (C.n - 1) / 2) * Math.max(0.25, 2 * C.d), R = Math.min(10 * C.d, xe - 0.05), top = slip ? z0 + 0.1 : z0 - 0.1;
      const arc = range(13).map(j => { const t = Math.PI / 2 * j / 12, x = R * (1 - Math.cos(t)); return [x, off * x / xe, zd + R * (1 - Math.sin(t))]; });
      g.tube([[0, 0, top], ...arc, [xe, off, zd]], rCab, 'cable');
      const lean = Math.max(0, R - Math.sqrt(Math.max(0, R * R - Math.max(0, zd + R) ** 2))), rd = rCab * 1.45 + 0.01;
      only2d(g.cyl(0, 0, -0.3, rCab + 0.03, 0.36, 'duct', rCab * 1.6 + 0.03));
      d.rev([lean * 0.6, 0, -0.35], [0, 0, 1], [[0, rd - 0.006], [0, rd], [0.38, rd], [0.41, rd + 0.012], [0.41, rd + 0.004], [0.3, rd - 0.006]], 'duct', 20);
      // The channel, on a foot at the ground
      const S = upn(0.08), ztc = Math.min(zPl - 0.03, Math.max(zc + 0.05, zp + 0.08));
      only2d(g.box(0.16, 0, 0, 0.08, 0.08, zp, 'steel'));
      steel(g, [xc, 0, 0.012], [xc, 0, ztc], S.map(v => [-v[0], v[1]]).reverse(), [0, -1, 0], 'steel');
      d.box(xc + 0.01, 0, -0.1, 0.07, 0.22, 0.1, 'conc');
      d.box(xc + 0.01, 0, 0, 0.06, 0.18, 0.012, 'steel');
      bolts(g, [-1, 1].map(s => [xc + 0.02, s * 0.068, 0.012]), [0, 0, 1], 0.011);
      // The guard: one folded sheet round the cleats, its lips bolted to the channel
      const gh = Math.min(2, zp - 0.15), gw = rCab * 1.06 + 0.046, gx = -(rCab * 1.06 + 0.034);
      if (gh > 0.3) {
        only2d(g.box(-rCab - 0.012, 0, 0.06, 0.006, 2 * rCab + 0.07, gh - 0.06, 'galv'));
        for (const s of [-1, 1]) only2d(g.box((0.12 - rCab - 0.012) / 2, s * (rCab + 0.035), 0.06, 0.12 + rCab + 0.012, 0.006, gh - 0.06, 'galv'));
        d.ext([0, 0, 0.06], [0, 0, 1], gh - 0.06, strip([[xc - 0.002, 0.045], [xc - 0.002, gw], [gx, gw], [gx, -gw], [xc - 0.002, -gw], [xc - 0.002, -0.045]].reverse(), 0.003), 'galv', { u: [1, 0, 0] });
        bolts(g, [0.12, gh / 2 + 0.03, gh - 0.06].flatMap(z => [-1, 1].map(s => [xc - 0.0035, s * (gw - 0.014), z])), [-1, 0, 0], 0.007);
      }
      /* Cleats at a metre or closer (KEI: 1 to 1.5 m), the last taking the cable's weight just under the
         termination, none where the platform is in the way */
      const z1 = Math.min(0.42, zc), n = Math.max(1, Math.ceil((zc - z1) / 1)), at = zc - z1 < 0.25 ? [zc] : range(n + 1).map(j => z1 + (zc - z1) * j / n);
      for (const z of at) cleat(g, d, z > zp - 0.14 && z < zp + 0.13 && zc - z > 0.05 ? zp - 0.16 : z);
    }

    /* The bonding lead, insulated like the sheath: from the sheath's terminal down inside the channel,
       through a duct under the yard and up into the bottom of its link box, to the voltage limiter */
    function lead(g, d, k, X, i) {
      const port = boxes[i] + (k - (ph.length - 1) / 2) * 0.38 / Math.max(1, ph.length - 1) - ph[k], xr = lx - 0.08 - X, y = 0;
      const xo = xc + 0.055 + rl, za = Math.min(0.34, zb - 0.1), zt1 = zb - 0.012;
      // The terminal: a drilled tab on the bell (on a slip-on one, the braid's own lug on the plate)
      const x0 = slip ? rCab : rb * 0.92;
      plate(d, [x0, 0, zb], [0, 0, 1], lug(xl - x0, 0.036, 0.006), 0.008, slip ? 'cu' : 'galv', { u: [1, 0, 0] });
      bolts(g, [[xl, 0, zb + 0.008]], [0, 0, 1], 0.011);
      d.cyl(xl, y, zb - 0.055, rl * 0.85, 0.055, 'brass');
      const run = roundedRun([[xl, y, zt1 - 0.03], [xl, y, za], [xo, y, za - 0.16], [xo, y, zg], [xr, y, zg], [xr, (y + port) / 2, zg], [xr, port, zg], [xr, port, 0.52]], 0.1);
      only2d(g.tube(run, rl, 'cu'));   // (a thin line on the drawings, where a cable's own line is the power cable)
      d.tube(run, rl, 'cable');
      g.cyl(xr, port, -0.05, rl + 0.01, 0.5, 'galv');
      d.cyl(xr, port, 0.45, rl + 0.014, 0.05, 'brass').hex = true;
      for (let z = za + 0.35; z < Math.min(zb - 0.15, zc); z += 0.9) d.box(xl, y, z, 2 * rl + 0.012, 0.064, 0.03, 'galv');
    }
  },
});
