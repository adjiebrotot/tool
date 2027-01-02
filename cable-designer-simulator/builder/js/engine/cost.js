/* What a cable weighs and costs, from its layers, and what a watt lost costs over the years. */

import { layers, fillCable } from './cable.js';

const PI = Math.PI;
/* Density, kg/m3. 'other': swelling tapes and bedding */
export const DENSITY = { cu: 8890, al: 2703, pb: 11340, steel: 7850, ss: 7900, bronze: 8800, xlpe: 922, pe: 950, pvc: 1400, pp: 910, other: 1100 };
/* US$/kg. Copper, aluminium and lead: LME cash, 18 December 2026. The rest is assumed. */
export const PRICE = { cu: 11.866, al: 2.925, pb: 1.847, steel: 1.0, ss: 3.5, bronze: 10, xlpe: 2.0, pe: 1.5, pvc: 1.2, pp: 1.5, other: 1.5 };
/* A cable with no price of its own costs its materials times this. */
export const MAKE = 3;

/* Kilograms of each material in a metre of cable */
export function mass(c0) {
  const c = fillCable(c0), L = layers(c), m = {}, add = (k, v) => { m[k] = (m[k] || 0) + v; }, ring = q => PI * (q.r1 ** 2 - q.r0 ** 2), ins = c.ins.mat in DENSITY ? c.ins.mat : 'xlpe';
  const metal = q => { const k = q.key === 'ms' ? c.ms.mat : q.key === 'sh' ? { pb: 'pb', al: 'al', cal: 'al', cu: 'cu', ss: 'ss' }[c.sh.type] : { steel: 'steel', tape: 'steel', ss: 'ss', al: 'al', cu: 'cu' }[c.arm.type]; return [k, q.A * q.lay * DENSITY[k] * 1e-6]; };
  add(c.con.mat, c.con.area * c.cores * DENSITY[c.con.mat] * 1e-6);
  for (const q of L.core) {
    if (q.key === 'con' || q.key === 'duct') continue;
    if (q.metal) { const [k, v] = metal(q); add(k, v * c.cores); continue; }
    const own = ['cs', 'ins', 'is'].includes(q.key), d = own ? ins : q.key === 'ij' ? 'pe' : 'other'; add(own ? ins : 'pe' === d ? 'pe' : 'other', ring(q) * c.cores * DENSITY[d] * 1e-6);
  }
  for (const q of L.outer) {
    if (q.key === 'fill') { add('pp', Math.max(0, PI * L.Rf ** 2 - c.cores * PI * L.rCore ** 2) * 0.5 * DENSITY.pp * 1e-6); continue; }   // half of it is air
    if (q.metal) { const [k, v] = metal(q); add(k, v); continue; }
    const k = q.key === 'jk' ? (c.jk.mat in DENSITY ? c.jk.mat : 'pe') : q.key === 'ij' ? 'pe' : 'other'; add(k, ring(q) * DENSITY[k] * 1e-6);
  }
  return m;
}
export const weight = c => Object.values(mass(c)).reduce((a, b) => a + b, 0);
/* US$ of material in a metre */
export const material = (c, price = PRICE) => Object.entries(mass(c)).reduce((s, [k, v]) => s + v * price[k], 0);

/* Today's value of one watt lost at the typed load over the years of service (IEC 60287-3-2): joule for the losses that
   follow the current, diel for those of the insulation, which never stop. price: per kWh. llf: mean loss over peak loss. */
export function lossValue({ price, years, rate, llf }) {
  const q = 1 / (1 + rate), sum = Math.abs(q - 1) < 1e-12 ? years : (1 - q ** years) / (1 - q), a = 8760 * price / 1000 * sum / (1 + rate); return { joule: a * llf, diel: a };
}
