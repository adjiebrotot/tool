/* Surge arresters, line traps, post insulators and cable sealing ends.

   Outlines follow the makers' outline drawings: station-class metal-oxide arresters (IEC 60099-4,
   applied to IEC 60099-5; the Siemens 3EL and Hitachi Energy PEXLIM families), air-core line traps
   (IEC 60353; Trench), station post insulators (IEC 60273) and outdoor cable terminations
   (IEC 60840 / IEC 62067). Sizes are typical orders by Um, there to be changed: the chosen maker's
   outline drawing replaces them at detailed design.

   Every build() gives back, per phase, its terminals and what the checks use: the lowest live part
   (lowZ), the base of its insulation (insBase, the earthed end) and how far live parts reach
   across the bay from the phase centre line (halfW).

   Each component is in a file of its own (surge-arrester.js, line-trap.js, post-insulator.js, cable-sealing-end.js); this file
   holds the pieces they share. */

import { Geo, insR, def, r2, interp, clearanceN, pad, pedestal, support, SUPPORT, SUPH, MAT } from './common.js';
import { cvtDims, cvtStack } from './instr.js';

// A metal flange, a thin disc, at height z.
export const flange = (g, y, z, r, m = 'alu', h = 0.05) => g.cyl(0, y, z, r, h, m);
// A flat terminal pad centred at x, at height z.
export const tpad = (g, x, y, z, m = 'alu') => g.box(x, y, z - 0.015, 0.16, 0.12, 0.03, m);
// A steel base plate the equipment bolts to on its support, from z.
export const base = (g, y, z, s = 0.6) => g.box(0, y, z, s, s, 0.04, 'steel');
// A flat terminal pad standing on edge (vertical), its face across x, centred at height z.
export const vpad = (g, x, y, z, m = 'alu') => g.box(x, y, z - 0.08, 0.03, 0.12, 0.16, m);
// Which phases (k 0, 1, 2 as L1, L2, L3) a phase selection takes
export const onPhase = (sel, k) => sel === 'all' || sel === 'yes' || String(sel || '').includes('L' + (k + 1));
// Three points spaced evenly on a circle of radius R (a tripod), from angle a0.
export const tri = (R, a0 = Math.PI / 2) => [0, 1, 2].map(i => [Math.cos(a0 + i * 2 * Math.PI / 3) * R, Math.sin(a0 + i * 2 * Math.PI / 3) * R]);

/* ---- Surge arrester ------------------------------------------------------------------------
   Rated voltage Ur by Um and the housing height of a station arrester of that Ur (a higher Ur is
   taller in proportion), from the Hitachi Energy PEXLIM and Siemens 3EL2 tables: about 0.72 m at
   72.5 kV, 1.1 m at 145 kV, 1.85 m at 245 kV, 3.0 m at 420 kV. From 72.5 kV the system is
   solidly earthed and Ur is about 0.8 Um. A 33 kV system is usually earthed through a resistor
   or reactor (the NER), so the healthy phases rise to the full line voltage during an earth
   fault and Ur is taken at Um, 36 kV (0.97 Us for faults cleared within 10 s). SL, SM and SH are
   the station classes of IEC 60099-4:2014 (AS 1307.2), rated by thermal energy Wth and
   repetitive charge transfer Qrs. */
const SA_UR = [[36, 36], [72.5, 60], [123, 108], [145, 120], [170, 144], [245, 198], [300, 240], [362, 288], [420, 336], [550, 420]];
export const SA_H = [[36, 0.5], [72.5, 0.74], [123, 0.96], [145, 1.1], [170, 1.3], [245, 1.85], [300, 2.2], [362, 2.6], [420, 3.0], [550, 3.9]];
export const saUr = c => Math.round(interp(SA_UR, c.Um)[0]);

/* ---- Line trap -----------------------------------------------------------------------------
   An air-core coil (IEC 60353): an open aluminium winding between a top and a bottom spider, the
   tuning device inside, a flat glass-fibre bird barrier grid across the top where one is
   ordered. The size follows the rated current Ir and the inductance, from the Tesmec BLT table:
   1250 A at 0.2 mH is 0.77 m across and 0.86 m tall, 3150 A at 0.2 mH 1.37 by 1.16 m, and each
   0.1 mH more adds about 0.07 m across and 0.09 m in height. Power line carrier couples one phase
   to earth or two phases to each other, so the trap sits in series only in the coupled phases. */
export const LT_MOUNT = [['post', 'On its own post insulators'], ['cvt', 'On top of the CVT'], ['hang', 'Hung from the gantry beam']];
export const LT_D = [[400, 0.55, 0.7], [800, 0.65, 0.78], [1250, 0.766, 0.859], [2000, 1.172, 0.884], [3150, 1.372, 1.164], [4000, 1.55, 1.3]];
export const PHASE_SEL = [['L1L2', 'L1 and L2 (phase to phase)'], ['L2L3', 'L2 and L3 (phase to phase)'], ['L1L3', 'L1 and L3 (phase to phase)'], ['L1', 'L1 (phase to earth)'], ['L2', 'L2 (phase to earth)'], ['L3', 'L3 (phase to earth)'], ['all', 'All three phases']];

/* ---- Cable sealing end ---------------------------------------------------------------------
   The cable size follows the feeder current: one copper XLPE cable per phase up to about 1.4 kA
   (conductor sizes from IEC 60228), more cables in parallel above that. */
/* A cable is sized for the circuit it carries, not for the switchgear rating: about half the
   feeder bay's rated current, single-core copper XLPE laid in trefoil. */
export function cableText(c) {
  const I = c.Irf ? Math.max(400, c.Irf * 0.5) : 800, A = [[450, 240], [600, 400], [800, 630], [900, 800], [1000, 1000], [1100, 1200], [1250, 1600], [1400, 2000], [1600, 2500]];
  const n = Math.max(1, Math.ceil(I / 1600)), per = I / n, a = (A.find(r => per <= r[0]) || A[A.length - 1])[1];
  return n + ' × ' + a + ' mm² Cu XLPE';
}
