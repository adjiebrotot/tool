/* Transmission tower (tower): one component of the library, in a file of its own (library.js
   gathers them). Any support of an overhead line, sized for the line's voltage: the first one
   outside the substation, one further along it, or one inside the fence that carries the line where
   the gantry stands far from it. What it shares with the yard's steelwork (strain strings, bundles,
   earthwire peaks, the line's catenary) is in structures.js.

   What a line can be joined to (term, each a point a phase, the arms from the bottom up): c1, c2 the
   dead ends of its two circuits towards the substation, l1, l2 the ones towards the line, ew its
   peaks, cab the cables of a transition. A suspension string has one clamp for both ways.

   How the line round it bears on it (ctx): approach and away, { c1, c2 } each, where the spans
   behind and beyond go, so its strings pull that way; strung, which sides have a line or a shield
   wire of the design's on them, whose own stub of line is not drawn.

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
   about 9 m apart on a 400 kV one). Every figure is a parameter.

   The steel (tower-steel.js): a lattice body stands on four legs with nothing between their feet, an
   inverted V on each face above them, then a diamond, then crosses that shorten with the width (ADMIE
   400 kV towers, TR-5/A and TR-5/B: legs 8.75 m high on an 11.6 m base). A crossarm's bottom is level and
   its top falls to the tip, its root about 0.28 of its reach deep. What the reader sets shapes it:
   - Bottom crossarm height: a taller tower stands on body extensions, its legs spreading at the same
     slope, so the base and the leg angles grow with it (EirGrid's 400 kV tower MT-008-001 is 6.4 m
     across the base at 27 m high and 10.2 m at 43 m).
   - Line angle: the strings lean to the inside of the turn, the arms outside it reach further so the
     jumper keeps its distance from the body, and the base widens to about twice at 90 degrees (the
     UK's L12 series: 7.1 m for its straight line tower, 7.5 m at 10, 9.1 at 25, 10.9 at 55, 14.5 at 90).
   Leg angles are 143 mm at a 6.5 m base and 200 mm at 10.5 m, a proportion judged from the tables of
   sections; the insulator, bracing and plate sizes with no source beside them are judged too.

   Fittings, as utilities' line hardware and tower specifications have them (POWERGRID sections IV-C,
   IV-F and VI-A, unless another is named):
   - Discs: 255 mm across at 146 mm to 245 kV, 280 mm at 170 mm above (OPTCL: 10 for 132 kV, 15 for 220,
     25 for 400), as many as fit the string's length once its fittings are taken off. Two strings side
     by side from Um 300 kV under tension and from 420 kV hanging.
   - A tension set: a strain plate under the arm tip, shackle, link and yoke, the strings, a yoke, then a
     dead end pressed on each conductor with the jumper's lug bolted under it (MacLean, double dead end).
     From Um 245 kV a pilot string holds the jumper's low point under the arm.
   - A suspension set: a shackle on the hanger plate, the string, a yoke, and a clamp to each conductor
     over 2.2 m of armour rods. Arcing horns from Um 170 kV, a grading ring at the live end from 362 kV.
   - Stockbridge dampers: one a side of a suspension clamp, two at a dead end, the first about 45
     conductor diameters out.
   - Earthwire: a clamp on armour rods, or a preformed dead end each way with a bond between. At a
     terminal tower the fibre earthwire (OPGW) comes down a leg to a joint box above the guard, its spare
     cable coiled beside it, and the fibre runs on down in a guard pipe.
   - Climbing: step bolts at 0.4 m (450 mm at most) up one leg from above the anti-climbing guard.
   - Plates: danger plates below the guard on both transverse faces; the line's name and the tower's
     number, and three phase plates to a circuit, on the first horizontal above it; a circuit colour
     plate under each strung arm.
   - A monopole: a twelve sided shaft in sections up to 12 m, each slipped over the one below by 1.5
     diameters (KPLC and GRDA pole specifications), arms bolted on by flanges, a base plate on anchor
     bolts. A concrete pole is stayed at a dead end, and on the outside of a turn. */

import { norm, sub, lerp, cross, roundedRun } from '../geo.js';
import { Detail, bolts, boltCircle, placard } from './detail.js';
import { steel, circle, rrect, upn, angle } from './shapes.js';
import { panels, Heads, joints, footing, guard, stepBolt, sign, shackle, yoke, damper } from './tower-steel.js';
import { def, DEFS, Geo, r2, classOf, clearanceN, interp } from './common.js';
import { strainLen, bundleN, bundleParts, lineStub, BUNDLE_SP } from './structures.js';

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
    { k: 'kv', label: 'Line voltage', unit: 'kV', min: 11, max: 800, step: 1, def: c => c.kv || 132, tip: 'Sets the clearances, the strings and the default sizes.' },
    { k: 'form', label: 'Structure', opts: [['pole', 'Concrete pole, one circuit flat'], ['mono', 'Steel monopole, two circuits'], ['dc', 'Lattice tower, two circuits'], ['sc', 'Lattice portal, one circuit flat']], def: (c, P) => formFor(umOf(P.kv)), tipOpts: {
      pole: 'up to 52 kV, stayed at a terminal.',
      mono: 'usual from 66 to 132 kV.',
      dc: 'usual from 110 to 400 kV.',
      sc: '500 kV lines, and the cable transition from 66 kV.' } },
    { k: 'duty', label: 'Duty', opts: [['term', 'Terminal (dead end)'], ['susp', 'Suspension']], def: () => 'term', tipOpts: {
      term: 'strained off, with a slack span to the substation.' } },
    { k: 'circ', label: 'Circuits strung', opts: [['2', 'Both sides'], ['l', 'Left arms only'], ['r', 'Right arms only']], def: () => '2', when: P => !isFlat(P.form), tip: 'Looking along the line, away from the substation.' },
    { k: 'dev', label: 'Line angle', unit: '°', min: -90, max: 90, step: 1, def: () => 0, when: P => P.duty !== 'susp' && !(isFlat(P.form) && P.cable === 'yes'), tip: 'Positive to the left, looking along the line. A sharper turn widens the base and lengthens the arms.' },
    { k: 'hb', label: 'Bottom crossarm height', unit: 'm', min: 6, max: 80, step: 0.5, def: (c, P) => towerDims(P.form, umOf(P.kv)).hb, tip: 'Sets the ground clearance under the span.' },
    { k: 'v', label: 'Phase spacing', unit: 'm', min: 0.6, max: 20, step: 0.1, def: (c, P) => towerDims(P.form, umOf(P.kv)).v, tip: P => isFlat(P.form) ? 'Between phases.' : 'Between crossarms.' },
    { k: 'a', label: 'Crossarm reach', unit: 'm', min: 1, max: 15, step: 0.1, def: (c, P) => towerDims(P.form, umOf(P.kv)).a, when: P => !isFlat(P.form), tip: 'From the axis to the insulators. The middle arm reaches 15% further, the upper 30%.' },
    { k: 'ins', label: 'Insulator string length', unit: 'm', min: 0.3, max: 9, step: 0.05, def: (c, P) => strainLen(umOf(P.kv)), tip: 'With its fittings. Doubled from 300 kV.' },
    { k: 'ew', label: 'Earthwires', min: 0, max: 2, step: 1, def: (c, P) => P.form === 'sc' || (P.form === 'dc' && umOf(P.kv) > 170) ? 2 : 1, tip: 'Usually fitted for the first 1 to 2 km out of a substation.' },
    { k: 'cable', label: 'Line connections', opts: [['no', 'Open-air conductors on both sides'], ['yes', 'Cable to overhead transition']], def: () => 'no', when: P => isFlat(P.form), tip: 'Three sealing ends and their arresters on the structure.' },
    { k: 'mat', label: 'Insulators', opts: [['glass', 'Glass cap and pin discs'], ['porc', 'Porcelain discs'], ['poly', 'Composite long rods']], def: (c, P) => umOf(P.kv) <= 72.5 ? 'poly' : 'glass' },
    { k: 'span', label: 'Line shown beyond', unit: 'm', min: 0, max: 200, step: 1, def: () => 8 },
    { k: 'back', label: 'Line shown behind', unit: 'm', min: 0, max: 200, step: 1, def: (c, P) => isFlat(P.form) && P.cable === 'yes' ? 0 : 8, when: P => !isFlat(P.form) || P.cable !== 'yes', tip: 'On the substation side.' },
  ],
  build(P, ctx = {}) {
    const g = new Geo(), dt = new Detail(g), heads = new Heads(g), Um = umOf(P.kv), k = classOf(P.kv), n = clearanceN(k.Um, k.LI, k.SI);
    const N = n.pe / 1000, Ls = Math.max(0.3, P.ins), nb = bundleN(Um), rc = (k.cond || 0.03) / 2;
    const term = { c1: [], c2: [], l1: [], l2: [], ew: [], cab: [] }, form = P.form, flat = isFlat(form), D = towerDims(form, Um);
    const strung = s => flat ? s === 1 : P.circ === '2' || (P.circ === 'l' ? s === 1 : s === -1);
    const trans = flat && P.cable === 'yes', tension = trans || P.duty !== 'susp';
    const sp = BUNDLE_SP, subs = (nb >= 4 ? [[1, 1], [-1, 1], [-1, -1], [1, -1]] : nb === 2 ? [[1, 0], [-1, 0]] : [[0, 0]]).map(([a, b]) => [a * sp / 2, b * sp / 2]);
    const plain = q => { q.only2d = true; return q; };   // the simple shape the drawings keep
    // The stub of line it shows of itself each way, and of the shield wires
    const on = ctx.strung || {}, front = on.line ? 0 : P.span, rear = on.sub ? 0 : P.back, ewFront = on.ewLine ? 0 : front, ewRear = on.ewSub ? 0 : rear;
    /* The line's turn at the tower: it stands square to the middle of the turn, so the line leaves half
       the angle to one side of x and comes in half to the same side. turn 0 to 1 at 90 degrees. */
    const dev = tension && !trans ? P.dev * Math.PI / 180 : 0, turn = Math.abs(dev) * 2 / Math.PI, wide = 1 + 1.04 * turn;
    const way = s => [s * Math.cos(dev / 2), Math.sin(dev / 2), 0];
    const go = (p, L, s, kk) => { const d = way(s); return lineStub(p, L, kk, 0).map(q => [p[0] + d[0] * (q[0] - p[0]), p[1] + d[1] * (q[0] - p[0]), q[2]]); };
    // The dampers of a wire (r its radius) near the clamp it starts at, the first at out
    const damp = (pts, r, out, count) => {
      let run = 0, i = 1, left = count, at = out;
      while (i < pts.length && left) {
        const a = pts[i - 1], b = pts[i], L = Math.hypot(...sub(b, a));
        if (run + L < at) { run += L; i++; continue; }
        damper(dt, lerp(a, b, (at - run) / (L || 1)), norm(sub(b, a)), r);
        left--; at += Math.max(0.6, 0.8 * out);
      }
    };
    // The bundle of a phase along pts
    const put = (pts, tp) => bundleParts(pts, nb, rc, tp || {}).map(q => g.add(q)).filter(q => q.k === 'tube');
    // The span on out of a phase towards +x (or back towards -x), with its dampers
    const stub = (p, L, s, tp) => put(go(p, L, s, 1), tp).forEach(q => damp(q.pts, rc, tension ? Math.max(0.9, 90 * rc) : Math.max(1.35, 90 * rc), tension ? 2 : 1));
    // The pin sits under the crossarm, clear of its bottom chord. Match the slope of the
    // outgoing span and pull the other string towards its gantry, including the sag angle.
    // A tension crossarm is wide at its tip, its strain plate carrying a string each way.
    const pin = form === 'sc' ? Math.max(1, 0.8 + 0.0015 * Um) / 2 : form === 'pole' || !tension ? 0.2 : r2(Math.max(0.25, 0.15 + 0.001 * Um));
    const clamp = (p, target, sign) => {
      const d = target ? sub(target, p) : way(sign);
      d[2] -= (target ? 0.1 : 0.16) * Math.hypot(d[0], d[1]);
      const u = norm(d);
      return p.map((v, i) => v + Ls * u[i]);
    };

    /* ---- Insulators ---- */
    const disc = P.mat !== 'poly', pitch = Um <= 245 ? 0.146 : 0.17, Ri = disc ? (Um <= 245 ? 0.1275 : 0.14) : 0.055 + 0.00005 * Um, Rc = disc ? 0.03 : 0.013 + 0.00002 * Um;
    // (three at least, drawn smaller where a string is set too short for them)
    const count = S => Math.max(3, Math.floor((S - 2 * Math.min(0.06, S * 0.06)) / pitch + 1e-6));
    // The length a string takes of the room S there is for it: whole discs, the rest going to its links
    const fits = S => { if (!disc) return S; const L = count(S) * pitch; return Math.min(S, L > 0.88 ? L + 0.12 : L / 0.88); };
    const string = (p, e, S) => {
      const m = disc ? Math.min(1, (S - 2 * Math.min(0.06, S * 0.06)) / (count(S) * pitch)) : 1, q = g.insAx(p, p.map((v, i) => v + e[i] * S), Ri * m, Rc * m, P.mat);
      if (disc) { q.n = count(S); if (P.mat === 'porc') q.disc = true; }
    };
    const horned = disc && Um >= 170, hornL = Math.min(0.42, 0.13 + 0.0006 * Um);
    // An arcing horn from p: out along o, its end bent over the string along e, a ball on it
    const horn = (p, o, e, bend) => {
      const a = p.map((v, i) => v + o[i] * hornL), b = a.map((v, i) => v + e[i] * bend + o[i] * 0.03);
      g.tube([p, a, b], 0.011, 'galv'); dt.sph(...b, 0.02, 'galv');
    };
    // The grading ring about the live end at c, square to e: round one string, or drawn out round two
    // (n the way they lie), 125 mm clear of the discs (POWERGRID), and the two arms it stands on
    const ring = (c, e, n, half, foot) => {
      const w = cross(e, n), R = Ri + 0.11, r = Um >= 420 ? 0.0375 : 0.02, pts = [];
      for (let i = 0; i <= 20; i++) { const t = 2 * Math.PI * i / 20, x = Math.cos(t), y = Math.sin(t); pts.push(c.map((v, j) => v + n[j] * (R * x + half * Math.sign(Math.round(x * 1e6))) + w[j] * R * y)); }
      g.tube(pts, r, 'alu');
      for (const s of [-1, 1]) dt.cylAx(foot.map((v, i) => v + n[i] * s * half), c.map((v, i) => v + n[i] * s * (half + R)), 0.01, 'alu');
    };

    /* A tension set from the strain plate at a to the dead end at b. each: every conductor has its own
       dead end, as a span drawn here needs; otherwise the set ends on the one point a slack span lands on. */
    const tensionSet = (a, b, each) => {
      const e = norm(sub(b, a)), L = Math.hypot(...sub(b, a)), nn = norm([-e[1], e[0], 0]), w = cross(e, nn), two = Um >= 300;
      const at = (x, y = 0, z = 0) => a.map((v, i) => v + e[i] * x + nn[i] * y + w[i] * z);
      const full = two ? 1.1 : Um >= 170 ? 0.5 : 0.26, fit = Math.min(full, L * 0.35), m = fit / full, S = fits(L - fit), fa = (L - S) * (two ? 0.55 : 0.5), fb = L - fa - S;
      plain(g.cylAx(a, at(fa), 0.02, 'steel')); plain(g.cylAx(at(fa + S), at(L - 0.05 * m), 0.022, 'steel'));
      shackle(dt, a, e, nn, 0.1 * m);
      const yk = [at(fa - 0.17 * m), at(L - fb + 0.18 * m)], b2 = sp / 2 + 0.055;
      if (two) {
        const yaw = Math.atan2(e[1], e[0]);
        for (const p of yk) plain(g.box(p[0], p[1], p[2] - 0.09, 0.06, 0.62, 0.18, 'steel', yaw));
        // Link, triangular yoke, a clevis to each string; at the live end the socket clevises and a yoke again
        const l0 = 0.08 * m, l1 = Math.max(l0 + 0.05, fa - 0.24 * m);
        dt.ext(at(l0, 0, -0.008), w, 0.016, [[-0.03, -0.035], [l1 - l0 + 0.03, -0.035], [l1 - l0 + 0.03, 0.035], [-0.03, 0.035]], 'galv', { u: e });
        yoke(dt, yk[0], e, nn, [[-0.1, -0.05], [-0.1, 0.05], [0.02, b2], [0.1, b2], [0.1, -b2], [0.02, -b2]], [circle(0.035, 10, 0.02, 0)]);
        yoke(dt, yk[1], e, nn, each ? [[-0.09, -b2], [0.09, -b2], [0.09, b2], [-0.09, b2]] : [[-0.09, -b2], [0, -b2], [0.14, -0.05], [0.14, 0.05], [0, b2], [-0.09, b2]], [circle(0.035, 10, 0, 0.1), circle(0.035, 10, 0, -0.1)]);
        for (const s of [-1, 1]) {
          const y = s * sp / 2;
          dt.cylAx(at(fa - 0.1 * m, y), at(fa, y), 0.022, 'galv'); dt.cylAx(at(L - fb, y), at(L - fb + 0.14 * m, y), 0.024, 'galv');
          string(at(fa, y), e, S);
        }
      } else {
        dt.cylAx(at(0.07 * m), at(fa + 0.04), 0.016, 'galv'); dt.cylAx(at(L - fb - 0.04), at(L - 0.03), 0.02, 'galv');   // (each link's ball in the cap of the disc it holds)
        string(at(fa), e, S);
      }
      // The dead ends: pressed on each conductor, each with its eye back to the yoke
      if (nb > 1 && each) for (const [oy, oz] of subs) {
        if (nb >= 4 && oz > 0) yoke(dt, at(L - 0.12, oy), e, w, [[-0.12, -0.06], [-0.12, 0.06], [0, b2], [0.06, b2], [0.06, -b2], [0, -b2]]);
        dt.cylAx(at(nb >= 4 ? L - 0.12 : L - fb + 0.24 * m, oy, oz), at(L - 0.04, oy, oz), 0.02, 'galv');
        dt.cylAx(at(L - 0.05, oy, oz), at(L + 0.42, oy, oz), rc + 0.022, 'alu');
      } else if (two) dt.cylAx(yk[1].map((v, i) => v + e[i] * 0.1), at(L - 0.1), 0.02, 'galv');
      if (nb < 2 || !each) g.cylAx(at(L - 0.1), at(L + (each ? 0.42 : 0.15)), rc + 0.022, 'alu');
      // (on the yokes, where two strings leave nothing between them)
      if (horned) { const bend = Math.min(0.2, S * 0.12); horn(at(two ? fa - 0.1 * m : fa - 0.02), w, e, bend); horn(at(two ? L - fb + 0.12 * m : L - fb + 0.04), w, e.map(v => -v), bend); }
      if (Um >= 362) ring(at(fa + S - pitch), e, nn, two ? sp / 2 : 0, at(L - fb + 0.12 * m));
    };
    /* A suspension set from the plate at A down to its clamps at C (the centre of the bundle). pilot: the
       string that only holds a jumper, one string and no horns. */
    const suspSet = (A, C, pilot = false) => {
      const e = norm(sub(C, A)), L = Math.hypot(...sub(C, A)), nn = [0, 1, 0], big = nb >= 4, two = !pilot && Um >= 420, b2 = sp / 2 + 0.055;
      const at = (x, y = 0) => A.map((v, i) => v + e[i] * x + nn[i] * y), w = cross(e, nn);
      const under = big ? sp / 2 + 0.2 : nb > 1 ? 0.3 : 0.14, top = two ? 0.42 : 0.15, fit = Math.min(under + top, L * 0.5), m = fit / (under + top), S = fits(L - fit), fa = top * m, fb = L - fa - S;
      plain(g.cylAx(A, at(fa), 0.02, 'steel')); plain(g.cylAx(at(fa + S), C, 0.022, 'steel'));
      shackle(dt, A, e, nn, 0.1 * m);
      if (two) {
        for (const x of [fa, fa + S]) plain(g.box(C[0], C[1], at(x)[2] - 0.05, 0.06, 0.6, 0.1, 'steel'));
        dt.cylAx(at(0.08), at(fa - 0.2), 0.02, 'galv');
        yoke(dt, at(fa - 0.13), e, nn, [[-0.1, -0.05], [-0.1, 0.05], [0, b2], [0.07, b2], [0.07, -b2], [0, -b2]], [circle(0.035, 10, 0.01, 0)]);
        for (const s of [-1, 1]) { dt.cylAx(at(fa - 0.08, s * sp / 2), at(fa, s * sp / 2), 0.02, 'galv'); string(at(fa, s * sp / 2), e, S); }
      } else { dt.cylAx(at(0.07 * m), at(fa + 0.04), 0.016, 'galv'); string(at(fa), e, S); }
      // Below: a socket clevis to each string, the yoke, and a clamp under it for each conductor
      const lo = at(L - (big ? sp / 2 + 0.05 : nb > 1 ? 0.2 : 0.09));
      for (const s of two ? [-1, 1] : [0]) dt.cylAx(at(fa + S, s * sp / 2), [lo[0], lo[1] + s * sp / 2, lo[2]], 0.02, 'galv');
      if (big) yoke(dt, C, [0, 0, -1], nn, rrect(sp + 0.12, sp + 0.12, 0.05), [rrect(sp - 0.16, sp - 0.16, 0.06)]);
      else if (nb > 1) yoke(dt, lo, e, nn, two ? [[-0.05, -b2], [0.13, -b2], [0.13, b2], [-0.05, b2]] : [[-0.05, -0.05], [-0.05, 0.05], [0.06, b2], [0.13, b2], [0.13, -b2], [0.06, -b2]], [circle(0.03, 10, 0.05, 0)]);
      for (const [oy, oz] of subs) {
        const p = [C[0], C[1] + oy, C[2] + oz], c = Math.max(0.03, rc);   // (a conductor shows 30 mm in radius at least)
        plain(g.cylAx([p[0] - 0.18, p[1], p[2]], [p[0] + 0.18, p[1], p[2]], rc + 0.025, 'alu'));
        dt.ext([p[0], p[1] - 0.035, p[2]], [0, 1, 0], 0.07, [[-0.2, -0.01], [-0.16, c + 0.022], [0.16, c + 0.022], [0.2, -0.01], [0.09, -c - 0.018], [0.03, -0.1], [-0.03, -0.1], [-0.09, -c - 0.018]], 'alu', { u: [1, 0, 0] });
        if (!pilot) dt.tube([-1.1, 0, 1.1].map(x => [p[0] + x, p[1], p[2] - 0.16 * Math.abs(x)]), c + 0.006, 'alu');   // armour rods, falling with the span
      }
      if (horned && !pilot) { const bend = Math.min(0.24, S * 0.1); horn(at(two ? fa - 0.1 : fa - 0.02), w, e, bend); horn(two ? lo : at(fa + S + 0.04), w, e.map(v => -v), bend); }
      if (Um >= 362 && !pilot) ring(at(fa + S - pitch), e, nn, two ? sp / 2 : 0, at(fa + S + 0.06));
    };
    /* What a string pulls on at the attachment (x, y, z), the underside of the arm: a plate standing along
       the line under the tip, drilled for a shackle each way and a pilot string between. Under a portal's
       girder a channel crosses from chord to chord, with a lug at each end or one in the middle. */
    const strainPlate = (x, y, z) => {
      plain(g.box(x, y, z - 0.1, tension ? 2 * pin + 0.06 : 0.3, 0.16, tension ? 0.14 : 0.12, 'steel'));
      const Y = { u: [1, 0, 0] }, hole = v => circle(0.014, 8, v, 0.08), hang = circle(0.014, 8, 0, 0.1);
      if (form === 'sc') {
        const h = pin - 0.04;
        for (const s of [-1, 1]) steel(dt, [x - s * h, y + s * 0.012, z - 0.07], [x + s * h, y + s * 0.012, z - 0.07], upn(0.14));
        for (const s of tension ? [-1, 1] : [0]) dt.ext([x + s * pin, y - 0.011, z], [0, 1, 0], 0.022, [[s > 0 ? -0.3 : -0.06, 0.015], [s < 0 ? 0.3 : 0.06, 0.015], [s < 0 ? 0.3 : 0.06, 0.13], [s > 0 ? -0.3 : -0.06, 0.13]], 'galv', { ...Y, holes: [circle(0.014, 8, 0, s ? 0.08 : 0.1)] });
        for (const s of [-1, 1]) heads.add([x + s * (h - 0.05), y + 0.05, z - 0.012], [0, 0, 1], 0.016);
        return;
      }
      const h = tension ? pin + 0.06 : 0.12, up = form === 'pole' ? 0 : -0.1;
      dt.ext([x, y - 0.011, z], [0, 1, 0], 0.022, [[-h, up], [h, up], [h, 0.1], [h - 0.05, 0.14], [0.05 - h, 0.14], [-h, 0.1]], 'galv', { ...Y, holes: tension ? [hole(pin), hole(-pin), hang] : [hang] });
      if (form === 'pole') dt.box(x, y, z - 0.012, 0.36, 0.12, 0.012, 'galv');
      for (const s of [-1, 1]) heads.add(form === 'pole' ? [x + s * 0.13, y + 0.04, z + 0.1] : [x + s * (h - 0.04), y + 0.012, z + 0.03], form === 'pole' ? [0, 0, 1] : [0, 1, 0], 0.015);
    };
    /* One phase at its attachment A (the underside of the arm tip, or of the girder): tension
       strings each way and a jumper loop under the arm, or an I string; the line on out of it
       towards +x (and back towards -x when shown). Gives the substation side point the slack
       span lands on (the dead end, or the clamp), and the line side dead end. */
    const phase = (A, list) => {
      const [x, y, z] = A, side = list === term.c1 ? 'c1' : 'c2', beyond = side === 'c1' ? term.l1 : term.l2;
      strainPlate(x, y, z);
      if (!tension) {
        const cl = [x, y, z - Ls];
        suspSet([x, y, z - 0.1], cl);
        if (front > 0) stub(cl, front, 1);
        if (rear > 0) stub(cl, rear, -1);
        list.push(cl); beyond.push(cl);
        return { sub: cl, line: cl };
      }
      const frontPin = [x + pin, y, z - 0.08], rearPin = [x - pin, y, z - 0.08];
      const fwd = clamp(frontPin, ctx.away?.[side]?.[beyond.length], 1), spread = nb > 1 ? 0 : 1.2;
      tensionSet(frontPin, fwd, !on.line);
      if (front > 0) stub(fwd, front, 1, { t0: spread, every: 12 });
      beyond.push(fwd);
      if (trans) { list.push(fwd); return { sub: fwd, line: fwd }; }
      const back = clamp(rearPin, ctx.approach?.[side]?.[list.length], -1);
      tensionSet(rearPin, back, nb < 2 || rear > 0);
      // The jumper joins both clamps in 3D, allowing for different string slopes and yaw. A pilot
      // string holds its middle under the arm where the strings lean away from it.
      const sag = Math.max(0.6, N + 0.35 + Math.max(back[2], fwd[2]) - z), pilot = Um >= 245 && form !== 'pole';
      const jp = Array.from({ length: 19 }, (_, i) => {
        const t = i / 18, p = lerp(back, fwd, t), u = 4 * t * (1 - t);
        p[2] -= sag * u;
        if (pilot && dev) p[1] += (y - p[1]) * u;
        return p;
      });
      // The slack span from the substation lands on the clamp's centre; a span drawn here
      // spreads to its own yoke
      for (const q of put(jp, { t0: nb > 1 && rear > 0 ? 0 : 0.6, t1: nb > 1 && !on.line ? 0 : 0.6 })) {
        for (const [a, b] of [[q.pts[0], q.pts[1]], [q.pts[18], q.pts[17]]]) { const u = norm(sub(b, a)); dt.cylAx(a.map((v, i) => v - u[i] * 0.03), a.map((v, i) => v + u[i] * 0.24), rc + 0.02, 'alu'); }   // the jumper's lug
      }
      if (pilot) suspSet([x, y, z - 0.1], jp[9], true);
      if (rear > 0) stub(back, rear, -1, { t0: spread, every: 12 });
      list.push(back);
      return { sub: back, line: fwd };
    };
    /* Earthwire at a peak: a preformed dead end each way with a bonding jumper between them at a
       tension tower, a suspension clamp on armour rods otherwise; bonded to the peak; on out
       with the line and its dampers */
    const shield = tip => {
      term.ew.push(tip);
      const [x, y, z] = tip, f = way(1), r = way(-1), along = (d, a, dz = 0) => [x + d[0] * a, y + d[1] * a, z + dz - 0.136 * Math.abs(a)];
      dt.ext([x, y - 0.008, z], [0, 1, 0], 0.016, [[-0.05, -0.03], [0.05, -0.03], [0.09, 0.32], [-0.09, 0.32]], 'galv', { u: [1, 0, 0] });
      if (tension) {
        for (const d of trans ? [f] : [f, r]) {
          shackle(dt, tip, d, norm([-d[1], d[0], 0]), 0.09);
          dt.cylAx(along(d, 0.08), along(d, 0.16), 0.014, 'galv');
          dt.cylAx(along(d, 0.14), along(d, 0.85), 0.011, 'alu');
        }
        if (!trans) dt.tube([along(r, 0.45), along(r, 0.3, -0.28), along(f, 0.3, -0.28), along(f, 0.45)], 0.005, 'steelw');
      } else {
        dt.ext([x, y - 0.03, z], [0, 1, 0], 0.06, [[-0.13, -0.005], [-0.1, 0.028], [0.1, 0.028], [0.13, -0.005], [0.05, -0.03], [-0.05, -0.03]], 'alu', { u: [1, 0, 0] });
        dt.tube([along(r, 0.7), tip, along(f, 0.7)], 0.01, 'alu');
      }
      dt.tube([along(f, -0.06), [x - 0.12, y + 0.02, z - 0.12], [x - 0.06, y + 0.012, z - 0.28]], 0.004, 'steelw');   // bond to the steel
      for (const [L, s] of [[ewFront, 1], [trans ? 0 : ewRear, -1]]) if (L > 0) { const w = go(tip, L, s, 0.85); g.tube(w, 0.006, 'steelw'); damp(w, 0.006, tension ? 1.1 : 0.95, tension ? 2 : 1); }
    };
    // An earthwire peak: a lattice taper to a short head, the clamp's plate standing on it
    const peak = (x, y, z0, h, w) => {
      if (h > 0.05) g.lat([x, y, z0], [x, y, z0 + h], w, 'galv', { w2: 0.16, h: w, h2: 0.16, br: 'x', open: 1, leg: 0.05 + 0.012 * w, bar: 0.045 });
      return h > 0.05 ? [x, y, z0 + h + 0.18] : [x, y, z0];
    };
    const zG = 3.6;   // the anti-climbing guard
    const sq = (w, h = w) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * w / 2, b * h / 2, a / Math.SQRT2, b / Math.SQRT2]);
    /* The plates on a lattice face at x = s hx(z), its legs at yc and hy(z) either side: a rail of angle
       across the face where no member is, the danger plate on it below the guard, the line's name and
       number and the phase plates of its circuits above */
    const rail = (hx, hy, yc, z, s) => steel(dt, [s * (hx(z) + 0.004), yc - hy(z), z], [s * (hx(z) + 0.004), yc + hy(z), z], angle(0.05), [0, 0, s]);
    const phasePlates = (x, y0, dy, z, list) => [0, 1, 2].forEach(i => {
      if (!list) return;
      placard(g, [x - 0.008, y0 + dy * i, z - 0.1], [-1, 0, 0], 0.225, 0.225, 'phase', { ph: i, back: 'alu' }); heads.add([x - 0.008, y0 + dy * i, z - 0.03], [-1, 0, 0], 0.006);
    });
    /* The fibre earthwire down to its joint box above the guard, the spare coiled on a bracket beside
       it, and the underground fibre on down in a guard pipe. path from the peak, ending at the box;
       leg(z) the steel it is strapped to. */
    const opgw = (path, leg) => {
      const end = path[path.length - 1], bx = [end[0] - 0.14, end[1], end[2]];
      dt.tube(path, 0.008, 'steelw');
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i], L = Math.hypot(...sub(b, a));
        for (let d = 1.5; d < L; d += 2) { const p = lerp(a, b, d / L); dt.box(p[0] + 0.015, p[1], p[2] - 0.03, 0.06, 0.05, 0.06, 'galv'); }
      }
      g.box(bx[0], bx[1], end[2] - 0.55, 0.2, 0.34, 0.5, 'paint');
      const zc = end[2] - 0.3, yc = bx[1] - 0.52, x = end[0] - 0.05;
      steel(dt, [end[0] + 0.03, end[1] + 0.05, zc], [end[0] + 0.03, yc - 0.34, zc], angle(0.05), [0, 0, 1]);
      steel(dt, [x + 0.08, yc, zc - 0.34], [x + 0.08, yc, zc + 0.34], angle(0.05), [0, -1, 0]);
      for (const r of [0.27, 0.3]) dt.tube(Array.from({ length: 17 }, (_, i) => { const t = i / 16 * 2 * Math.PI; return [x + 0.03, yc + r * Math.cos(t), zc + r * Math.sin(t)]; }), 0.008, 'steelw');
      const a = leg(end[2] - 0.9), b = leg(0.45);
      g.tube([[bx[0], bx[1], end[2] - 0.55], a, b, [b[0] - 0.12, b[1], 0.1], [b[0] - 0.3, b[1], -0.5]], 0.025, 'galv');
      for (const f of [0.1, 0.4, 0.7]) { const p = lerp(a, b, f); dt.box(p[0] + 0.02, p[1], p[2], 0.09, 0.08, 0.04, 'galv'); }
    };
    const out = { prims: g.p, term };

    if (form === 'pole') {
      // A spun concrete pole, a double crossarm of galvanised channels near its top, the phases
      // flat on strain insulators, stayed at a dead end and against a turn
      const H = P.hb, s = P.v, zc = H - 0.45, r0 = r2(0.13 + 0.0085 * H), rt = 0.1;
      // Offset the shaft between phases. A centred shaft cuts through the middle jumper.
      const yp = -s / 2, ye = s + 0.3;
      g.box(0, yp, -0.6, 0.9, 0.9, 0.6, 'conc');
      g.cyl(0, yp, 0, r0, H, 'conc', rt);
      dt.cyl(0, yp, H, rt + 0.012, 0.03, 'galv');   // the cap that keeps water out of the hollow
      for (const u of [-1, 1]) {
        const dx = u * 0.13;
        plain(g.box(dx, 0, zc, 0.075, 2 * ye, 0.1, 'galv'));
        steel(dt, [dx, -u * -ye, zc + 0.05], [dx, -u * ye, zc + 0.05], upn(0.1));
        for (const dy of [-0.42, 1.1]) {
          plain(g.cylAx([dx, yp, zc - 0.8], [dx, yp + dy * s, zc], 0.026, 'galv'));
          steel(dt, [dx + u * 0.015, yp, zc - 0.8], [dx + u * 0.015, yp + dy * s, zc + 0.05], angle(0.05), [u, 0, 0]);
          heads.add([dx + u * 0.02, yp + dy * s, zc + 0.05], [u, 0, 0], 0.015);
        }
        heads.add([u * 0.165, yp, zc - 0.8], [u, 0, 0], 0.017);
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
      // Plates strapped to the shaft; the earthwire bonded down the pole into the ground
      const rAt = z => r0 + (rt - r0) * z / H;
      for (const u of [-1, 1]) sign(g, heads, u * rAt(2.4), yp, 2.6, 0.3, 0.45, 'climb', u);
      sign(g, heads, -rAt(zG + 1), yp, zG + 1.25, 0.45, 0.34, 'tower', -1);
      for (const z of [2.52, 2.24, zG + 1.18, zG + 0.98]) dt.cyl(0, yp, z, rAt(z) + 0.003, 0.02, 'galv');
      if (P.ew > 0) dt.tube([[-rAt(H) * 0.7 - 0.01, yp + rAt(H) * 0.7 + 0.01, H], [-r0 * 0.7 - 0.01, yp + r0 * 0.7 + 0.01, 0.3], [-r0 - 0.2, yp + r0 + 0.2, -0.5]], 0.006, 'cu');
      // A stay runs down to a buried block, an insulator in it above reach and a yellow guard at its foot
      const stay = (ux, uy) => {
        const eye = [ux * 0.12, yp + uy * 0.12, zc - 0.8], anchor = [ux * 0.75 * zc, yp + uy * 0.75 * zc, 0.3], at = lerp(eye, anchor, 0.42), d = norm(sub(anchor, eye));
        g.tube([eye, anchor], 0.009, 'steelw');
        dt.rev(at, d, [[0, 0], [0, 0.03], [0.02, 0.045], [0.07, 0.045], [0.085, 0.03], [0.1, 0.045], [0.15, 0.045], [0.17, 0.03], [0.17, 0]], 'porc', 12);
        g.box(anchor[0], anchor[1], -0.9, 0.5, 0.5, 0.9, 'conc');
        g.cylAx([anchor[0] + d[0] * 0.3, anchor[1] + d[1] * 0.3, anchor[2] + d[2] * 0.3], anchor, 0.014, 'galv');
        g.cylAx(anchor, lerp(anchor, eye, 0.16), 0.045, 'warn');
      };
      if (tension && (trans || (rear === 0 && !(on.sub && on.line)))) stay(-1, 0);
      if (Math.abs(P.dev) >= 5 && dev) stay(0, -Math.sign(dev));
      if (trans) transition(-0.42, zc - Math.max(1.6, N + 1.3), [-s, 0, s], zc - N - 0.2, true);
      heads.draw();
      out.top = H + (P.ew > 0 ? D.ewH : 0);
      out.base = 0.9;
      out.foot = { x: 0.45, y: r2(s + 0.3) }; out.stand = { x: 0.45, y: 0.45 };
      return out;
    }

    // An arm on side s (the outside of a turn when it lies away from the strings) reaches further there
    // by as much as the strings lean in, so the jumper keeps its distance from the body
    const reach = (i, s = 1) => P.a * (1 + 0.15 * i) + Math.max(0, -s * Math.sin(dev / 2)) * Ls, shieldReach = Math.max(reach(2), reach(2, -1)) + Math.max(0.5, 0.12 * P.a);
    if (form === 'mono') {
      // A tapered steel pole on a bored pier; arms three a side, bolted on by flanges
      const zt = P.hb + 2 * P.v, Htop = zt + 0.6 + (P.ew > 0 ? D.ewH : 0), rb = D.b0 / 2 * (1 + 0.35 * turn + 0.5 * Math.max(0, P.hb / D.hb - 1)), rt = Math.max(0.2, rb * 0.42);
      g.cyl(0, 0, -0.5, rb + 0.45, 0.8, 'conc');
      g.cyl(0, 0, 0.3, rb + 0.12, 0.05, 'steel');
      boltCircle(g, [0, 0, 0.35], rb + 0.06, 12, [0, 0, 1], 0.032);
      const rAt = z => rb + (rt - rb) * Math.min(1, z / Htop), poly = r => circle(r, 12);
      plain(g.cyl(0, 0, 0.35, rb, Htop - 0.35, 'galv', rt));
      // The shaft's sections, no longer than a truck carries (12 m), each slipped over the one below
      const sect = Math.max(1, Math.ceil((Htop - 0.35) / 12)), zj = i => 0.35 + (Htop - 0.35) * i / sect;
      for (let i = 0; i < sect; i++) {
        const z0 = i ? zj(i) - 3 * (rAt(zj(i)) + 0.012 * i) : 0.35, z1 = zj(i + 1), o = 0.012 * i;
        dt.ext([0, 0, z0], [0, 0, 1], z1 - z0, poly(rAt(z0) + o), 'galv', { flat: true, s2: [(rAt(z1) + o) / (rAt(z0) + o), (rAt(z1) + o) / (rAt(z0) + o)] });
        // The lugs two jacks pulled the joint home on
        if (i) for (const s of [-1, 1]) for (const z of [z0 + 0.12, z0 - 0.5]) dt.box(0, s * (rAt(z) + o + 0.03), z, 0.05, 0.07, 0.09, 'galv');
      }
      dt.cyl(0, 0, Htop, rt + 0.012 * sect + 0.01, 0.012, 'galv');
      // Clips for a ladder below the guard; step bolts from above it, staggered either side of the line up the pole
      for (const z of [1.5, 2.9]) for (const s of [-1, 1]) { const x = Math.sqrt(rAt(z) ** 2 - 0.0144); dt.box(-x - 0.03, s * 0.12, z, 0.08, 0.012, 0.07, 'galv'); }
      for (let z = zG + 0.35, i = 0; z < zt; z += 0.4, i++) { const t = Math.PI + (i % 2 ? 0.3 : -0.3), r = rAt(z) * 0.966, c = [Math.cos(t), Math.sin(t), 0]; stepBolt(dt, [r * c[0], r * c[1], z], c); }
      // The hand hole at the foot of the shaft (for the earthing and any cable inside), the earth lead
      g.box(rb - 0.02, 0, 0.7, 0.08, 0.34, 0.62, 'steel');
      bolts(g, [[0.1, 0.52], [0.52, 0.52], [0.1, 0.1], [0.52, 0.1]].map(([a, b]) => [rb + 0.02, (a - 0.31) * 0.6, 0.7 + b]), [1, 0, 0], 0.011);
      dt.tube([[rb + 0.1, 0.25, 0.36], [rb + 0.4, 0.25, 0.1], [rb + 0.55, 0.25, -0.5]], 0.008, 'cu');
      for (const u of [-1, 1]) sign(g, heads, u * rAt(2.4), 0, 2.45, 0.3, 0.45, 'climb', u);
      sign(g, heads, -rAt(zG + 1.2) - 0.02, 0, zG + 1.75, 0.45, 0.34, 'tower', -1);
      // An arm from the shaft at zr out to its tip at (s y, z): a tapered twelve sided tube on a flange
      const tube = (s, zr, y, z, r0, r1, m) => {
        const r = rAt(zr), a = [0, s * (r + 0.05), zr], b = [0, s * y, z], d = norm(sub(b, a)), L = Math.hypot(...sub(b, a));
        plain(g.cylAx([0, s * r * 0.8, zr], b, r0, 'galv', r1));
        dt.ext(a, d, L, poly(r0), m, { flat: true, s2: [r1 / r0, r1 / r0] });
        dt.box(0, s * (r + 0.02), zr - r0 * 1.35, r0 * 2.7, 0.06, r0 * 2.7, 'galv');
        for (const x of [-1, 1]) for (const zz of [-1, 0, 1]) heads.add([x * r0 * 1.12, s * (r + 0.05), zr + zz * r0 * 1.08], [0, s, 0], 0.016);
      };
      for (let i = 0; i < 3; i++) {
        const z = P.hb + i * P.v;
        for (const s of [-1, 1]) {
          const a = reach(i, s);
          tube(s, z + 0.1 - 0.1 * a, a + 0.05, z + 0.1, 0.13 + 0.008 * a, 0.075, 'galv');
          if (strung(s)) {
            phase([0, s * a, z], s > 0 ? term.c1 : term.c2);
            const zc = z - 0.1 * a - 0.75; dt.box(0, s * (rAt(zc) + 0.012), zc, 0.1, 0.006, 0.3, s > 0 ? 'indC' : 'warn');
          }
        }
      }
      if (P.ew === 1) shield([0, 0, Htop]);
      else if (P.ew > 1) for (const s of [-1, 1]) {
        tube(s, Htop - 0.3 - 0.06 * shieldReach, shieldReach + 0.04, Htop - 0.12, 0.12, 0.05, 'galv');
        shield([0, s * shieldReach, Htop]);
      }
      // Anti-climb guard on a collar, its hatch at the step bolts; the fibre earthwire down the pole
      const rg = rAt(zG) + 0.03;
      g.cyl(0, 0, zG - 0.06, rg, 0.12, 'steel');
      guard(g, Array.from({ length: 6 }, (_, i) => { const t = Math.PI * i / 3; return [rg * Math.cos(t), rg * Math.sin(t), Math.cos(t), Math.sin(t)]; }), zG, 3, 0.6);
      if (tension && P.ew > 0) {
        const tip = term.ew[term.ew.length - 1], c = Math.SQRT1_2, at = z => [-(rAt(z) + 0.05) * c, (rAt(z) + 0.05) * c, z];
        // (in along the earthwire arm where there is one)
        const zr = Htop - 0.3 - 0.06 * shieldReach, root = P.ew > 1 ? [[-0.09, tip[1] - 0.15, Htop - 0.12], [-0.14, rAt(zr) + 0.12, zr], at(zr - 0.5)] : [at(Htop - 1.2)];
        opgw([[tip[0] - 0.06, tip[1], tip[2]], ...root, at(zG + 2.9)], at);
      }
      heads.draw();
      out.top = Htop;
      out.base = 2 * (rb + 0.45);
      out.foot = { x: rb + 0.45, y: r2(shieldReach + 0.1) }; out.stand = { x: rb + 0.45, y: rb + 0.45 };
      return out;
    }

    // The bracing of a body from its foot at z0 up to z1, wx(z) and wy(z) its widths: the open panels at the
    // foot in heavier angles, the crossed ones over them in lighter, spliced where they change
    const body = (c, z0, z1, wx, wy, leg) => {
      const w = z => Math.max(wx(z), wy(z)), Q = panels(z1 - z0, h => w(h + z0)), last = Q.dia[Q.dia.length - 1], bar = 0.02 + 0.45 * leg, zAt = i => z0 + Q.at[i];
      const run = (i0, i1, leg, more) => g.lat([c[0], c[1], zAt(i0)], [c[0], c[1], zAt(i1)], wx(zAt(i0)), 'galv', { w2: wx(zAt(i1)), h: wy(zAt(i0)), h2: wy(zAt(i1)), at: Q.at.slice(i0, i1 + 1).map(v => v - Q.at[i0]), brs: Q.brs.slice(i0, i1), open: 1, leg, bar: Math.max(0.045, bar * leg / (0.02 + leg)), ...more });
      const top = Q.at.length - 1, half = f => z => f(z) / 2, J = joints(g, heads, c, half(wx), half(wy), leg), J2 = joints(g, heads, c, half(wx), half(wy), leg * 0.85);
      run(0, last, leg, { red: Q.red.slice(0, last), dia: Q.dia, bar });
      if (last < top) run(last, top, leg * 0.85, { bar: bar * 0.85 });
      Q.brs.forEach((b, i) => { if (b === 'x') J2.crossed(zAt(i), zAt(i + 1)); });
      for (const i of Q.dia) { J.nodes(zAt(i), i < top); J.apex(zAt(i), Q.brs[i] === 'v', wy(zAt(i)) < 0.7 * w(zAt(i)) ? [[0, 1], [0, -1]] : undefined); }
      Q.brs.forEach((b, i) => { if (b === 'v') J.nodes(zAt(i + 1)); });
      if (last < top) { J.splice(zAt(last)); if (Q.dia.length > 1) J.splice(zAt(Q.dia[0])); }
      return { tops: Q.tops.map(v => v + z0), last: zAt(last), J2 };
    };
    // Where the plates above the guard hang: the first horizontal there, or a rail across the face
    const board = (tops, hx, hy, yc) => { const z = tops.find(v => v > zG + 0.75 && v < zG + 3.5); if (z) return z; rail(hx, hy, yc, zG + 1.6, -1); return zG + 1.6; };

    if (form === 'sc') {
      // A portal: two tapered lattice legs, a lattice girder across them carrying one circuit flat
      // (the middle phase between the legs), earthwire peaks above the outer phases
      const s = P.v, yl = r2(s * 0.5), gd = r2(Math.min(3, 1.2 + 0.003 * Um)), zb = P.hb, zg = zb + gd;
      const tw = r2(Math.max(1.0, 0.8 + 0.0015 * Um)), bw = tw + (D.b0 * wide - tw) * Math.max(1, (zb - 0.15) / (D.hb - 0.15)), bh = tw * (1 + 0.6 * turn);
      const hx = z => (bw + (tw - bw) * (z - 0.15) / (zb - 0.15)) / 2, hy = z => (bh + (tw - bh) * (z - 0.15) / (zb - 0.15)) / 2, leg = Math.min(0.2, 0.075 + 0.012 * bw);
      for (const y of [-yl, yl]) {
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) footing(g, heads, sx * bw / 2, y + sy * bh / 2, 1.2, sx, sy, (bh - tw) / 2 / (zb - 0.15));
        const B = body([0, y], 0.15, zb, z => 2 * hx(z), z => 2 * hy(z), leg);
        B.J2.nodes(zb, false);
        if (P.ew > 1) shield(peak(0, Math.sign(y) * (s + 0.5), zg, D.ewH, tw));
        // Each leg's guard; the step bolts, hatch and plates on the -y leg
        guard(g, sq(2 * hx(zG), 2 * hy(zG)).map(([a, b, c, d]) => [a, y + b, c, d]), zG, y < 0 ? 0 : -1, 0.55);
        if (y > 0) continue;
        for (let z = zG + 0.35, i = 0; z < zb - 0.2; z += 0.4, i++) i % 2 ? stepBolt(dt, [leg * 0.16 - hx(z), y - hy(z) + leg * 0.55, z], [-1, 0, 0]) : stepBolt(dt, [-hx(z) + leg * 0.55, y - hy(z), z], [0, -1, 0]);
        for (const u of [-1, 1]) { rail(hx, hy, y, 2.72, u); sign(g, heads, u * (hx(2.6) + 0.012), y, 2.7, 0.3, 0.45, 'climb', u); }
        const zP = board([], hx, hy, y);
        sign(g, heads, -hx(zP) - 0.012, y, zP + 0.36, 0.45, 0.34, 'tower', -1);
        phasePlates(-hx(zP) - 0.008, y - 0.24, 0.24, zP - 0.02, true);
      }
      if (P.ew === 1) shield(peak(0, 0, zg, D.ewH, tw));
      // The girder's panel points stand at the legs, the peaks and the middle, others between them
      const end = s + 0.5 + tw / 2, marks = [...new Set([0, end, ...[end - tw, yl - tw / 2, yl + tw / 2].filter(v => v > 0.2 && v < end - 0.2)].flatMap(v => [r2(end - v), r2(end + v)]))].sort((a, b) => a - b), at = [0];
      for (const m of marks) { const a = at[at.length - 1], n = Math.round((m - a) / (gd * 0.95)) || 1; if (m - a > 0.25) for (let i = 1; i <= n; i++) at.push(a + (m - a) * i / n); }
      at[at.length - 1] = 2 * end;
      g.lat([0, -end, zb + gd / 2], [0, end, zb + gd / 2], tw, 'galv', { h: gd, br: 'z', hz: true, at, leg: leg * 0.8, bar: 0.03 + 0.02 * gd });
      [-s, 0, s].forEach(y => phase([0, y, zb], term.c1));
      if (tension && P.ew > 0) {
        const tip = term.ew[term.ew.length - 1], yo = z => yl + hy(z) + 0.05, at = z => [-hx(z) - 0.05, yo(z), z];
        opgw([[tip[0] - 0.06, tip[1], tip[2]], [-tw / 2 - 0.05, tip[1], zg + 0.05], [-tw / 2 - 0.05, yo(zb), zg - 0.1], at(zb), at(zG + 1.7)], at);
      }
      if (trans) transition(-Math.max(2.5, Ls + 1.2), Math.max(2.6, k.sup || 2.6), [-s, 0, s], zb - N - 0.3);
      heads.draw();
      out.top = zg + (P.ew > 0 ? D.ewH + 0.18 : 0);
      out.base = bw + 1.2;
      out.foot = { x: r2(out.base / 2), y: r2(s + 0.6 + tw / 2) }; out.stand = { x: r2(out.base / 2), y: r2(yl + bh / 2 + 0.6) };
      return out;
    }

    // Lattice, double circuit: a square tapered body to the bottom crossarm, a straighter one up
    // through the crossarms, crossarms tapering to their tips, the earthwire arm or peak on top.
    // Set higher than the standard tower, it stands on extensions: the legs run on down at their slope
    const zs = [0, 1, 2].map(i => P.hb + i * P.v), bw = r2(Math.max(1.2, 0.8 + 0.25 * D.b0)), bt = r2(bw * 0.75), zTop = zs[2] + Math.min(2.2, 0.3 * P.v + 0.6);
    const b0 = r2(bw + (D.b0 * wide - bw) * Math.max(1, P.hb / D.hb));
    const wAt = z => z <= P.hb ? b0 + (bw - b0) * z / P.hb : bw + (bt - bw) * (z - P.hb) / (zTop - P.hb), hw = z => wAt(z) / 2;
    const corner = (z, sx, sy, o = 0) => [sx * (hw(z) + o), sy * (hw(z) + o), z], leg = Math.min(0.25, 0.05 + 0.0143 * b0), lc = Math.max(0.07, leg * 0.7);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) footing(g, heads, sx * b0 / 2, sy * b0 / 2, 1.0 + 0.04 * b0, sx, sy, (b0 - bw) / 2 / P.hb);
    const B = body([0, 0], 0.15, P.hb, wAt, wAt, leg), J = joints(g, heads, [0, 0], hw, hw, lc);
    // The cage: a horizontal at the bottom and the top of every crossarm, crossed panels between
    const dA = zs.map((z, i) => r2(Math.min(2.6, 0.28 * reach(i) + 0.5, 0.75 * P.v))), cage = [0], hz = [], dia = [];
    dA[2] = Math.min(dA[2], zTop - zs[2]); if (zTop - zs[2] - dA[2] < 0.4) dA[2] = zTop - zs[2];
    zs.forEach((z, i) => {
      const to = i < 2 ? zs[i + 1] : zTop, a = z - P.hb, m = Math.round((to - z - dA[i]) / (0.64 * wAt(z)));
      hz.push(cage.length - 1); dia.push(cage.length - 1); cage.push(a + dA[i]); hz.push(cage.length - 1);
      if (to - z - dA[i] > 0.05) for (let j = 1, c = Math.max(1, m); j <= c; j++) cage.push(a + dA[i] + (to - z - dA[i]) * j / c);
    });
    cage[cage.length - 1] = zTop - P.hb;
    g.lat([0, 0, P.hb], [0, 0, zTop], bw, 'galv', { w2: bt, at: cage, brs: cage.slice(1).map(() => 'x'), hz, dia, open: 1, leg: lc, bar: Math.max(0.045, lc * 0.6) });
    cage.slice(1).forEach((v, i) => J.crossed(P.hb + cage[i], P.hb + v));
    J.splice(P.hb);
    zs.forEach((z, i) => {
      for (const s of [-1, 1]) {
        const w = wAt(z + dA[i] / 2), a = reach(i, s), h2 = tension ? 0.24 : 0.16;
        g.lat([0, s * w / 2, z + dA[i] / 2], [0, s * a, z + h2 / 2], w, 'galv', { w2: tension ? 2 * pin + 0.1 : 0.35, h: dA[i], h2, br: 'z', hz: true, open: 1, plumb: true, leg: 0.045 + 0.006 * a, bar: 0.045 + 0.001 * a });
        J.nodes(z, true, [[0, s]]); J.nodes(z + dA[i], z + dA[i] < zTop - 0.1, [[0, s]]);
        if (strung(s)) {
          phase([0, s * a, z], s > 0 ? term.c1 : term.c2);
          // The circuit's colour plate, hung from the horizontal under the arm
          dt.box(0, s * (hw(z) + 0.004), z - 0.32, 0.1, 0.006, 0.3, s > 0 ? 'indC' : 'warn');
        }
      }
    });
    let path = null;
    if (P.ew > 1) {
      // The body runs on up a short way, and an arm each side of it reaches out over the outer phases,
      // level on top and rising to the tip underneath
      const ze = zTop + D.ewH * 0.55, ye = shieldReach, zH = ze + 0.75, dE = Math.min(zH - zTop, 0.16 * ye + 0.5), bh = bt * 0.85, zr = zH - dE, at = zr - zTop > 0.4 ? [0, zr - zTop, zH - zTop] : [0, zH - zTop], h2 = 0.16;
      g.lat([0, 0, zTop], [0, 0, zH], bt, 'galv', { w2: bh, at, brs: at.slice(1).map(() => 'x'), hz: [1], dia: [at.length - 1], open: 1, leg: lc * 0.85, bar: Math.max(0.045, lc * 0.5) });
      const w = bt + (bh - bt) * (zH - dE / 2 - zTop) / (zH - zTop);
      for (const s of [-1, 1]) {
        g.lat([0, s * w / 2, zH - dE / 2], [0, s * ye, zH - h2 / 2], w, 'galv', { w2: 0.3, h: dE, h2, br: 'z', hz: true, open: 1, plumb: true, leg: 0.04 + 0.004 * ye, bar: 0.045 });
        shield([0, s * ye, ze + 0.85]);
      }
      out.top = ze + 0.85;
      path = [[-0.06, ye, ze + 0.85], [-0.2, ye - 0.3, zH + 0.03], [-w / 2 - 0.04, w / 2, zH + 0.03], corner(zTop, -1, 1, 0.05)];
    } else if (P.ew > 0) {
      const tip = peak(0, 0, zTop, D.ewH, bt);
      shield(tip);
      out.top = tip[2];
      path = [[-0.06, 0, tip[2]], [-0.14, 0.1, tip[2] - 0.35], corner(zTop, -1, 1, 0.05)];
    } else out.top = zTop;
    // At a terminal tower the fibre earthwire comes down the leg away from the step bolts
    const zJ = Math.min(zG + 1.7, P.hb - 1), down = z => corner(z, -1, 1, 0.045);
    if (path && tension) opgw(path.concat([down(P.hb), down(zJ)]), down);
    // Anti-climbing guard round the body with its hatch at the step bolt leg; step bolts on the two
    // faces of that leg in turn from above the guard to the top of the body; the plates
    guard(g, sq(wAt(zG)), zG, 0);
    for (let z = zG + 0.35, i = 0; z < zTop - 0.3; z += 0.4, i++) { const [x, y] = corner(z, -1, -1); i % 2 ? stepBolt(dt, [x, y + lc * 0.55, z], [-1, 0, 0]) : stepBolt(dt, [x + lc * 0.55, y, z], [0, -1, 0]); }
    for (const u of [-1, 1]) {
      // (on a rail from the leg to the diagonal beside it: nothing else crosses the open panel)
      const z = 2.72, x = u * (hw(z) + 0.004), y0 = hw(z), y1 = Math.max(0, hw(0.15) * (1 - (z - 0.15) / (B.tops[0] - 0.15)));
      steel(dt, [x, u * y0, z], [x, u * y1, z], angle(0.05), [0, 0, 1]);
      sign(g, heads, x + u * 0.006, u * (y0 + y1) / 2, z - 0.02, 0.3, 0.45, 'climb', u);
    }
    const zP = board(B.tops, hw, hw, 0), x = -hw(zP) - 0.004;
    sign(g, heads, x - 0.004, -0.75, zP - 0.02, 0.45, 0.34, 'tower', -1);
    for (const s of [-1, 1]) phasePlates(x, s * (hw(zP) - leg - 0.75), -s * 0.24, zP - 0.02, strung(s));
    heads.draw();
    out.base = b0 + 1.2;
    out.foot = { x: r2(out.base / 2), y: r2(Math.max(out.base / 2, shieldReach + 0.1)) }; out.stand = { x: r2(out.base / 2), y: r2(out.base / 2) };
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
        for (const yy of [yLo + 0.1, yHi - 0.1]) {
          g.box(x0 - 0.45, yy, zp + 1.0, 1.9, 0.05, 0.05, 'steel');
          dt.box(x0 - 0.45, yy, zp + 0.5, 1.9, 0.035, 0.035, 'steel');
          for (const xx of [x0 + 0.45, x0 - 0.45, x0 - 1.35]) dt.box(xx, yy, zp - 0.02, 0.05, 0.05, 1.02, 'steel');
        }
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
          g.tube([[xa, ya, zp], [-0.2, ya * 0.3, zp - 0.3], [-0.2, ya * 0.3, 0]], 0.008, 'cu');
        } else {
          // The cable: up out of the ground in a guard to the gland, cleated to the leg
          g.tube([[x0, y, -1.2], [x0, y, zp - 0.4]], rCab, 'cable');
          g.box(x0, y, 0, 0.3, 0.3, Math.min(2.4, zp - 0.5), 'steel');
          g.tube([[xa, ya, zp], [xa - 0.3, ya, zp - 0.1], [xa - 0.3, ya, 0]], 0.008, 'cu');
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
// Discs come at their own spacing: the shed pitch is a long rod's
DEFS.tower.params.find(p => p.k === 'shedPitch').when = P => P.mat === 'poly';
