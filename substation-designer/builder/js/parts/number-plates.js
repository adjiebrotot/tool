/* The number plates and the phase plates on what stands in the yard: where they hang. What each says
   is plates.js, the sizes they are made in signs.js.

   Utilities mark a yard so that a person on the ground can tell, before a hand goes to anything, which
   piece they stand at and which phase is which:
   - A number on every piece of high voltage equipment: switchgear, instrument transformers, power
     transformers, banks and busbars. Switchgear carries two, one either way it is come up to
     (ElectraNet 1-11-FR-12, 5.1.10). Black on white, characters 75 mm high or more, on the pillar or
     the mechanism box; a transformer's 155 mm on its tank (Transpower TP.OG 41.10).
   - The phases on every current and voltage transformer's structure and on a number of the busbar's
     supports, to be seen from two directions or more (ElectraNet), at the first connection of an
     incoming circuit, on the busbars, at the power transformers and at the last connection of an
     outgoing one (TasNetworks), and at a line's dead end on its gantry (We Energies). They are small
     square plates on the steel, about 2 m above ground on a column.
   - Every gantry's columns and beam with the bay's name, and the masts and floodlight poles (ElectraNet).

   So here a pole's plate is on its own column or, where the three stand on one frame, on the beam
   under it, on both faces along the bay. The number is under the middle pole's plate, or on the beam
   beside it. None hangs on an insulator, and each is fixed to steel. 3D only: the drawings letter the
   same things in their own way. */

import { Detail, placard } from './detail.js';
import { legR, legW, PLINTH } from './common.js';

const PH = 0.225;                    // a phase plate at eye level (m)
const EYE = 2.05, GAP = 0.05;        // the middle of a plate on a column, and between two plates
export const NUMBER = ['tag', 0.45, 0.15];  // [kind, the room it has]: a piece's number
const middle = ph => ph.indexOf([...ph].sort((a, b) => a - b)[Math.floor(ph.length / 2)]);

/* One plate facing s along x, its middle at (y, z), on a packer from the steel at x0 out to the plate's
   plane x. A wide board has one near either end; tall: so has any plate, flat bars that high, from chord to
   chord of a girder. */
export function hangPlate(g, x0, x, y, z, s, [kind, w, h], o = {}, tall = 0) {
  const q = placard(g, [x, y, z], [s, 0, 0], w, h, kind, { back: 'alu', ...o }), t = Math.abs(x - x0) - 0.004, d = new Detail(g);
  if (t > 0.001) for (const v of tall || q.w > 0.7 ? [-0.36 * q.w, 0.36 * q.w] : [0]) d.box((x0 + x - s * 0.004) / 2, y + v, z - (tall || q.h * 0.6) / 2, t, tall ? 0.05 : Math.min(0.09, q.w * 0.3), tall || q.h * 0.6, 'galv');
  return q;
}

/* On a column of its own: a pole's phase plate at eye level (k its phase, null for none) and under it
   the plate `under`, [kind, w, h]. x, y and h the column's place and top, style and r as pedestal() was
   given them, or half(z), its half width (wy its width across the bay, where that is not the same). sides the faces along the bay, -1 and 1. */
export function columnPlates(g, { x, y, h, style, r, half, wy }, k, { sides = [-1, 1], under = null } = {}) {
  const lat = style === 'lattice', rr = r || legR(h), at = half || (z => lat ? legW(h) / 2 : rr * (1 - 0.18 * Math.max(0, z - PLINTH) / Math.max(0.1, h - PLINTH)));
  const zp = Math.min(EYE, h - 0.06 - PH / 2), zu = k == null ? zp : zp - PH / 2 - GAP - (under ? under[2] / 2 : 0);
  const put = (z, s, what, o) => {
    if (z - what[2] / 2 < PLINTH + 0.25) return;
    // (across a lattice column's face a flat bar from leg to leg carries it)
    if (lat) new Detail(g).box(x + s * (at(z) + 0.004), y, z - 0.02, 0.008, wy || 2 * at(z), 0.04, 'galv');
    hangPlate(g, x + s * (at(z) - 0.02), x + s * (at(z) + 0.014), y, z, s, what, o);
  };
  for (const s of sides) {
    if (k != null) put(zp, s, ['phase', PH, PH], { ph: k });
    if (under) put(zu, s, under);
  }
}

/* On a beam across the poles ph: each pole's phase plate under it, and between the middle pole and the
   one before it the plate `beside`. faces: the beam's, [x, side], and where its web is behind that; z its middle and room the height a
   plate has there; tall as in hangPlate(), off how far a plate stands off the steel. */
export function beamPlates(g, faces, ph, z, room, { beside = NUMBER, tall = 0, big = PH, off = 0.006, skip } = {}) {
  const m = middle(ph), order = [...ph].sort((a, b) => a - b), y0 = order[order.indexOf(ph[m]) - 1];
  for (const [x, s, web = x - s * 0.004] of faces) {
    let w = 0;
    ph.forEach((y, k) => { if (!skip || !skip(k)) w = hangPlate(g, web, x + s * off, y, z, s, ['phase', big, room], { ph: k }, tall).w; });
    const free = y0 == null ? 0 : ph[m] - y0 - w - 2 * GAP;
    // (a touch nearer the middle pole, whose steel it stays on where the poles are set out on the diagonal: layout.js)
    if (beside && free > 0.15) hangPlate(g, web, x + s * off, (ph[m] + y0) / 2 + 0.02, z, s, [beside[0], Math.min(beside[1], free), Math.min(beside[2], room)], beside[3], tall);
  }
}

/* The plates of a piece on one of common.js's supports. sup what support() gave back (null: a column
   under each pole), xs its places along the bay, h its top, r the columns' radius where one was given.
   sides: the faces to use; numbers: those that carry its number too. */
export function supportPlates(g, ctx, P, sup, xs, h, { sides = [-1, 1], numbers = sides, r } = {}) {
  const ph = ctx.ph, lo = Math.min(...xs), hi = Math.max(...xs), m = middle(ph);
  if (!sup) ph.forEach((y, k) => { for (const s of sides) columnPlates(g, { x: s < 0 ? lo : hi, y, h, style: P.supStyle, r }, k, { sides: [s], under: k === m && numbers.includes(s) ? NUMBER : null }); });
  else if (sup.truss) { const { x, face, z, d } = sup.truss; beamPlates(g, sides.map(s => [x + s * face, s]), ph, z, Math.max(0.1, d - 0.04), d > 0.2 ? { tall: d, off: 0.03 } : {}); }
  else beamPlates(g, sides.map(s => [(s < 0 ? lo : hi) + s * sup.face, s, (s < 0 ? lo : hi) + s * sup.web]), ph, h - sup.bd / 2, sup.bd + 0.01);
}

/* On a gantry's or a portal's girder, over the strings: each phase's plate, and the name board (kind
   board: 'bay' or 'bus'; none for the phases alone) between the middle phase and the one before it, on
   both faces, to be read from the ground. x the girder's middle along the bay, face its half width, zBot
   its underside and d its depth. bars: the plates hang on flat bars from chord to chord (or flange to
   flange), not on a side of the beam. col, the radius of a gantry's one column: the phase on its line has
   its plate there. */
export function girderPlates(g, { x, face, zBot, d, bars, ph, board, col }) {
  // (on a beam's side clear over the strings' vangs, structures.js and gantry-steel.js strainPlate)
  const lo = bars ? 0.06 : 0.12, room = d - lo - (bars ? 0.06 : 0.02), z = zBot + lo + room / 2, big = d >= 0.7 ? 0.45 : 0.3, on = y => col && Math.abs(y) < col;
  beamPlates(g, [[x - face, -1], [x + face, 1]], ph, z, room, { big, off: bars ? 0.04 : 0.008, tall: bars ? 2 * (zBot + d - z) : 0, skip: k => on(ph[k]), beside: board && [board, 1.8, room] });
  ph.forEach((y, k) => { if (on(y)) for (const s of [-1, 1]) hangPlate(g, x + s * (col - 0.02), x + s * (col + 0.014), y, z, s, ['phase', big, room], { ph: k }); });
}
