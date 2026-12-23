/* Earthing transformer (zig): one component of the library, in a file of its own (library.js
   gathers them). Its tank and fittings are the auxiliary transformer's (small-tank.js).

   A delta winding has no neutral, so the system it supplies has nothing to earth. A zigzag
   (interconnected star) transformer across that system makes one: to a balanced load it is an open
   circuit but for its magnetising current, and to an earth fault a low impedance, the fault current
   sharing over its three legs. Its neutral goes to earth, straight or through a resistor (the item
   its ner names). It stands beside the transformer whose winding it earths (that item's et), joined
   to the winding's terminals by cable, or on a bay of its own on the busbar.

   It is rated for the earth fault current for a short time (IEC 60076-6: 10 s is usual, 30 s where
   back-up protection is slow) and a few per cent of it for good (IEEE 32: 3 % for a 10 s unit, 7 %
   for a 1 min one), so its tank is a small one for the kVA that current means (zigKva below).
   Fittings: the neutral on a porcelain bushing of a lower class than the lines' (24 kV on a 33 kV
   unit, Tianan) with a current transformer round its lead under the cover, wired to the terminal box;
   taps only with a station service winding. National Grid's EE SPEC 142 (seen only as search
   results quote it) asks for a conservator, a dehydrating breather, a gas and oil relay and a pressure
   relief device; makers also seal small ones. */

import { def, Geo } from './common.js';
import { pad } from './auxiliary-transformer.js';
import { auxDims, auxMass } from './small-tank.js';

/* The continuous rating whose tank it takes: a sixteenth of the voltage times the current for 10 s,
   half as much again for 30 s, and in between and beyond on the curve through those two. From 800 kVA
   it grows as the square root, which gives a 34.5 kV unit of 3600 A, 10 s and 300 kVA the oil of the
   real one (Tianan: 2.28 m long, 1750 kg of oil, 7.0 t). */
export const zigKva = P => {
  const s = P.hv * P.amps * 0.06 * Math.pow(P.sec / 10, 0.369);
  return Math.max(50, Math.round((s <= 800 ? s : 800 * Math.sqrt(s / 800)) / 10) * 10) + (P.aux || 0);
};
const asAux = P => ({ kva: zigKva(P), hv: P.hv, mount: 'pad', hvTerm: P.hvTerm, tank: P.tank || 'auto', bund: P.bund, neutral: true, lvKva: P.aux, noLv: !P.aux });
export const zigMass = P => auxMass(asAux(P));
def({
  type: 'zig', name: 'Earthing transformer (zigzag)', short: 'Earthing transformer', group: 'tx', desig: 'ET1', kind: 'item',
  grips: { rot: true },
  params: [{ k: 'hv', label: 'System voltage', unit: 'kV', min: 1, max: 66, step: 0.1, def: () => 33, tip: 'Of the winding or busbar whose earth it makes.' },
    { k: 'amps', label: 'Neutral current', unit: 'A', min: 50, max: 5000, step: 10, def: () => 400, tip: 'The earth fault current it carries for its time rating; more makes a larger tank. The resistor on its neutral, if there is one, sets what flows.' },
    { k: 'sec', label: 'Time rating', unit: 's', min: 1, max: 60, step: 1, def: () => 10, tip: 'How long it carries that current: 10 s, or 30 s behind slow back-up protection. Longer takes more copper, so a larger tank and more oil.' },
    { k: 'aux', label: 'Station service winding', unit: 'kVA', min: 0, max: 1600, step: 10, def: () => 0, tip: 'A low voltage winding on the same core supplies the station, with taps on the cover and a cable box on the end. 0 for none.' },
    { k: 'hvTerm', label: 'Connection', opts: [['cable', 'Cable box (dead front)'], ['bush', 'Open bushings']], def: () => 'cable', tip: 'Open bushings stand within reach: they need a barrier fence round the unit.' },
    { k: 'tank', label: 'Oil preservation', opts: [['auto', 'By size'], ['sealed', 'Hermetically sealed'], ['cons', 'Conservator']], def: () => 'auto', tip: 'Many utilities ask for a conservator with a gas relay and a breather whatever the size. By size seals it up to about 3.15 MVA and 36 kV.' },
    { k: 'bund', label: 'Oil containment', opts: [['none', 'None'], ['wall', 'Low walls round the plinth']], def: () => 'none', tip: 'Walls that hold 110 % of the oil, with a locked drain valve outside.' }],
  build(P) {
    const g = new Geo(), A = asAux(P);
    return pad(g, A, auxDims(A));
  },
});
