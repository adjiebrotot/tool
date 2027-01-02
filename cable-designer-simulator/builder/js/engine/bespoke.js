/* A cable sized layer by layer: another conductor in a ready cable, then each layer by its rule. Millimetres. */

import { layers, fillCable, usualD, u0 } from './cable.js';
import { dielectric } from './rating.js';
import { shortCircuit } from './studies.js';

const clone = o => JSON.parse(JSON.stringify(o)), r1 = v => Math.round(v * 10) / 10;
/* The sizes tried, mm2: IEC 60228 */
export const SIZES = [50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630, 800, 1000, 1200, 1400, 1600, 2000, 2500];
/* Copper from here up is a Milliken conductor, unless the list says otherwise */
export const SEGMENT = 1200;
/* Above this rated voltage, kV, the insulation follows the electric stress, and a wire screen has a foil over it */
export const HV = 36;
export const FOIL = 0.2;

/* ---- Insulation ---- */
/* The least thickness that holds U0 / (r ln(R / r)) at the conductor screen, r being the radius over it ... */
export const insIn = (U0, r, E) => r * (Math.exp(U0 / (r * E)) - 1);
/* ... and U0 / (R ln(R / r)) at the insulation screen, found by halving */
export const insOut = (U0, r, E) => { let a = 0.5, b = 80; for (let i = 0; i < 60; i++) { const t = (a + b) / 2; if (U0 / ((r + t) * Math.log((r + t) / r)) > E) a = t; else b = t; } return b; };
/* Both, up to the next half millimetre */
export const insByStress = (U0, r, [Ein, Eout] = [8, 4]) => Math.ceil(Math.max(insIn(U0, r, Ein), insOut(U0, r, Eout)) * 2 - 0.02) / 2;
/* IEC 60502-2 up to 33 kV: [rated voltage, thickness for a size]; null above */
const STD = [[6, a => a <= 185 ? 2.5 : a <= 240 ? 2.6 : a <= 300 ? 2.8 : a <= 400 ? 3 : 3.2], [11, () => 3.4], [15, () => 4.5], [22, () => 5.5], [33, () => 8]];
export const insByStd = (U, area) => { const q = STD.find(z => U <= z[0] * 1.001); return q ? q[1](area) : null; };
export const insT = (U, area, r, stress) => insByStd(U, area) ?? insByStress(U / Math.sqrt(3), r, stress);
/* The stress a cable has, kV/mm: [at the conductor screen, at the insulation screen] */
export const stressOf = c0 => { const c = fillCable(c0), q = dielectric(c, layers(c), 50); return [q.E, q.Eo]; };

/* ---- Jacket and sheath ---- D: the diameter under it */
export const jacketT = (D, U) => Math.max(U > HV ? 2.5 : 1.8, r1(0.035 * D + 1));
export const leadT = D => Math.max(1.2, Math.ceil((0.03 * D + 0.8) * 10) / 10);

/* ---- What the metal over the insulation holds in an earth fault ---- kA for t seconds, IEC 60949.
   A foil over wires is left out: it carries sheath current, and is no path for a fault. */
export const screenHolds = (c0, t) => { const c = fillCable(c0), q = shortCircuit(c, layers(c), { tsc: t }).sh; return !q ? 0 : c.ms.type !== 'none' && c.sh.type === 'al' && c.sh.t <= 0.3 ? q.parts[0].I : q.I; };
/* As many wires as the fault needs; once they would touch, thicker ones. least: no fewer than these while the wire stays the same */
export function fitScreen(c, kA, t, least = 0) {
  if (c.ms?.type !== 'wire') return; const d0 = c.ms.d, holds = n => { c.ms.n = n; return screenHolds(c, t); };
  for (const d of [d0, 1, 1.2, 1.35, 1.5, 1.8, 2, 2.3, 2.6, 3].filter(v => v >= d0)) {
    c.ms.d = d; const L = layers(fillCable(c)), q = [...L.core, ...L.outer].find(z => z.key === 'ms'), most = Math.floor(Math.PI * (q.r0 + q.r1) / d / 1.1); if (holds(most) < kA) continue;
    let lo = 1, hi = most; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (holds(m) >= kA) hi = m; else lo = m; } c.ms.n = d === d0 ? Math.max(hi, least) : hi; return;
  }
}

/* ---- Another conductor in the same cable ---- */
export const armRoom = c => { const q = layers(c).outer.find(z => z.key === 'arm'); return q ? Math.floor(Math.PI * (q.r0 + q.r1) / ((c.arm.flat ? c.arm.w : c.arm.d) * q.lay)) : 0; };
export function resize(base, { mat, area }) {
  const c = clone(base); c.con = { ...c.con, mat, area, r20: null, a: null, ks: null, kp: null };
  if (c.sys !== 'dc' && c.cores === 1 && c.con.shape !== 'hollow') c.con.shape = mat === 'cu' && area >= SEGMENT ? 'milliken' : c.con.shape === 'milliken' ? 'compact' : c.con.shape;
  c.con.d = usualD(c); return c;
}
/* The same wires in the armour, as many as the new diameter has room for */
function rearm(c, base) { if (c.arm && c.arm.type !== 'none' && c.arm.type !== 'tape') c.arm.n = Math.max(3, Math.floor(armRoom(fillCable(c)) * base.arm.n / armRoom(fillCable(base)))); return c; }

/* ---- The whole cable ----
   k: { mat, area, screen: 'wire' | 'alw' | 'al' | 'pb' | 'keep' }
   o: { insulation, jacket: 'work' | 'keep', stress: [in, out] kV/mm, fault: [kA, s] | null }
   The screen of a cable of several cores is kept, as is insulation that is not XLPE, EPR or PE. */
export function bespoke(base, k, o = {}) {
  const c = resize(base, k), thick = r => layers({ ...fillCable(c), jk: { ...fillCable(c).jk, t: 0 }, ...r }).De;
  if (o.insulation !== 'keep' && ['xlpe', 'epr', 'pe'].includes(c.ins?.mat ?? 'xlpe')) { const f = fillCable(c); c.ins = { ...c.ins, t: insT(f.U, k.area, f.con.d / 2 + (f.tape.t || 0) + f.cs.t, o.stress) }; }
  const keep = !k.screen || k.screen === 'keep' || c.cores > 1;
  if (keep) { if (o.fault && c.ms?.type === 'wire') fitScreen(c, ...o.fault, base.ms.n); }
  else if (k.screen === 'wire' || k.screen === 'alw') { c.ms = { type: 'wire', mat: k.screen === 'alw' ? 'al' : 'cu', n: 30, d: 1, lay: 600 }; c.sh = c.U > HV ? { type: 'al', t: FOIL, rho: null, a: null } : { type: 'none' }; if (o.fault) fitScreen(c, ...o.fault); }
  else {
    c.ms = { type: 'none' }; c.sh = { type: k.screen, t: k.screen === 'pb' ? leadT(thick({ ms: { type: 'none' }, sh: { type: 'none' } })) : 0.8, rho: null, a: null };
    if (o.fault) for (let i = 0; i < 400 && screenHolds(c, o.fault[1]) < o.fault[0]; i++) c.sh.t = +(c.sh.t + 0.1).toFixed(1);
  }
  if (o.jacket !== 'keep') c.jk = { ...c.jk, t: jacketT(thick({}), c.U) }; rearm(c, base); delete c.tpl; return c;
}
