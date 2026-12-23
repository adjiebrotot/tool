/* Earthing transformer (zig): one component of the library, in a file of its own (library.js
   gathers them). Its tank and fittings are the auxiliary transformer's.

   A delta winding has no neutral, so the system it supplies has nothing to earth. A zigzag
   (interconnected star) transformer across that system makes one: to a balanced load it is an open
   circuit but for its magnetising current, and to an earth fault a low impedance, the fault current
   sharing over its three legs. Its neutral goes to earth, straight or through a resistor (the item
   its ner names). It stands beside the transformer whose winding it earths (that item's et), joined
   to the winding's terminals by cable, or on a bay of its own on the busbar.

   It is rated for the earth fault current for a short time (IEC 60076-6: 10 s is usual, 30 s where
   back-up protection is slow), so its tank is a small one for the kVA that current means: about a
   sixteenth of √3 × U/√3 × In for 10 s, plus the station service winding it may carry. */

import { def, Geo } from './common.js';
import { pad } from './auxiliary-transformer.js';
import { auxDims } from './small-tank.js';

export const zigKva = P => Math.max(50, Math.round(P.hv * P.amps * (P.sec > 10 ? 0.09 : 0.06) / 10) * 10) + (P.aux || 0);
def({
  type: 'zig', name: 'Earthing transformer (zigzag)', short: 'Earthing transformer', group: 'tx', desig: 'ET1', kind: 'item',
  grips: { rot: true },
  params: [{ k: 'hv', label: 'System voltage', unit: 'kV', min: 1, max: 66, step: 0.1, def: () => 33, tip: 'Of the winding or busbar whose earth it makes.' },
    { k: 'amps', label: 'Neutral current', unit: 'A', min: 50, max: 5000, step: 10, def: () => 400, tip: 'The earth fault current it carries for its time rating. The resistor on its neutral, if there is one, sets what flows.' },
    { k: 'sec', label: 'Time rating', unit: 's', min: 1, max: 60, step: 1, def: () => 10, tip: 'How long it carries that current: 10 s, or 30 s behind slow back-up protection.' },
    { k: 'aux', label: 'Station service winding', unit: 'kVA', min: 0, max: 1600, step: 10, def: () => 0, tip: 'A low voltage winding on the same core supplies the station. 0 for none.' },
    { k: 'hvTerm', label: 'Connection', opts: [['cable', 'Cable box (dead front)'], ['bush', 'Open bushings']], def: () => 'cable', tip: 'Open bushings stand within reach: they need a barrier fence round the unit.' }],
  build(P) {
    const g = new Geo(), A = { kva: zigKva(P), hv: P.hv, mount: 'pad', hvTerm: P.hvTerm, tank: 'auto', neutral: true, lvKva: P.aux, noLv: !P.aux };
    return pad(g, A, auxDims(A));
  },
});
