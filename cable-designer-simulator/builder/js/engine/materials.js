/* Material data. Resistivity in ohm.m at 20 C with its temperature coefficient in 1/K, thermal
   resistivity in K.m/W, volumetric heat capacity in MJ/m3K. Values from IEC 60287-1-1:2023 and
   60287-2-1:2023, and from CIGRE TB 880 where the standard gives none. */

export const METAL = {
  cu: { name: 'Copper', rho: 1.7241e-8, a: 3.93e-3, cv: 3.45, k: 384.6, mu: 1 },
  al: { name: 'Aluminium', rho: 2.84e-8, a: 4.03e-3, cv: 2.5, k: 237, mu: 1 },
  pb: { name: 'Lead', rho: 21.4e-8, a: 4.0e-3, cv: 1.45, k: 33.4, mu: 1 },
  steel: { name: 'Steel', rho: 13.8e-8, a: 4.5e-3, cv: 3.8, k: 36.1, mu: 400 },
  ss: { name: 'Stainless steel', rho: 70e-8, a: 1e-3, cv: 3.8, k: 14.4, mu: 1 },
  bronze: { name: 'Bronze', rho: 3.5e-8, a: 3.0e-3, cv: 3.4, k: 60, mu: 1 }
};
/* Conductor metal differs for aluminium: IEC 60287 uses 2.8264e-8 for conductors, 2.84e-8 for sheaths. */
export const CONDUCTOR = { cu: METAL.cu, al: { ...METAL.al, rho: 2.8264e-8 } };

/* eps and tan as functions of U0 in kV, rho as a function of U0 */
export const INSULATION = {
  xlpe: { name: 'XLPE', eps: () => 2.5, tan: u => u > 18 ? 0.001 : 0.004, rho: () => 3.5, cv: 2.4, lim: 90, em: 105, sc: 250, sig: 1e-16, sa: 0.084, sb: 0.0645 },
  epr: { name: 'EPR', eps: () => 3, tan: u => u > 18 ? 0.005 : 0.02, rho: u => u > 1.8 ? 5 : 3.5, cv: 2.0, lim: 90, em: 130, sc: 250, sig: 1e-15, sa: 0.08, sb: 0.03 },
  pe: { name: 'PE', eps: () => 2.3, tan: () => 0.001, rho: () => 3.5, cv: 2.4, lim: 70, em: 80, sc: 130, sig: 1e-16, sa: 0.084, sb: 0.0645 },
  pvc: { name: 'PVC', eps: () => 8, tan: () => 0.1, rho: u => u > 1.8 ? 6 : 5, cv: 1.7, lim: 70, em: 100, sc: 160, sig: 1e-13, sa: 0.1, sb: 0.01 },
  oil: { name: 'Oil-filled paper', eps: u => u > 87 ? 3.5 : 3.6, tan: u => u > 160 ? 0.0028 : u > 87 ? 0.003 : 0.0035, rho: () => 5, cv: 2.0, lim: 85, em: 90, sc: 250, sig: 1e-15, sa: 0.1, sb: 0.03 },
  ppl: { name: 'PPL (paper polypropylene)', eps: () => 2.8, tan: () => 0.0014, rho: () => 5.5, cv: 2.0, lim: 85, em: 90, sc: 250, sig: 1e-15, sa: 0.1, sb: 0.03 },
  mi: { name: 'Mass-impregnated paper', eps: () => 4, tan: () => 0.01, rho: () => 6, cv: 2.0, lim: 55, em: 65, sc: 160, sig: 1e-15, sa: 0.1, sb: 0.03 }
};
export const JACKET = {
  pe: { name: 'PE', rho: () => 3.5, cv: 2.4 },
  pvc: { name: 'PVC', rho: u => u > 20 ? 6 : 5, cv: 1.7 },
  cr: { name: 'Polychloroprene', rho: () => 5.5, cv: 2.0 },
  pp: { name: 'Polypropylene yarn', rho: () => 6, cv: 1.8 },
  semi: { name: 'Semiconducting PE', rho: () => 2.5, cv: 2.4 }
};
/* U, V, Y of IEC 60287-2-1 for the space between a cable and its duct */
export const DUCT = {
  pvc: { name: 'PVC', rho: 6, U: 1.87, V: 0.312, Y: 0.0037 },
  pe: { name: 'PE', rho: 3.5, U: 1.87, V: 0.312, Y: 0.0037 },
  fibre: { name: 'Fibre', rho: 4.8, U: 5.2, V: 0.91, Y: 0.010 },
  earth: { name: 'Earthenware', rho: 1.2, U: 1.87, V: 0.28, Y: 0.0036 },
  steel: { name: 'Steel', rho: 0.0277, U: 5.2, V: 1.4, Y: 0.011, metal: 'steel' },
  ss: { name: 'Stainless steel', rho: 0.07, U: 5.2, V: 1.4, Y: 0.011, metal: 'ss' },
  al: { name: 'Aluminium', rho: 0.0042, U: 5.2, V: 1.4, Y: 0.011, metal: 'al' }
};
export const FILL = { air: { name: 'Air' }, bentonite: { name: 'Bentonite', rho: 0.9, cv: 2.6 }, water: { name: 'Water', rho: 0.25, cv: 4.18 }, sand: { name: 'Sand', rho: 1.2, cv: 1.8 } };
export const SOIL_CV = 2.0;

/* DC resistance at 20 C, ohm/km: IEC 60228, class 2 */
const R_CU = [[1.5, 12.1], [2.5, 7.41], [4, 4.61], [6, 3.08], [10, 1.83], [16, 1.15], [25, 0.727], [35, 0.524], [50, 0.387], [70, 0.268], [95, 0.193], [120, 0.153], [150, 0.124], [185, 0.0991], [240, 0.0754], [300, 0.0601], [400, 0.047], [500, 0.0366], [630, 0.0283], [800, 0.0221], [1000, 0.0176], [1200, 0.0151], [1400, 0.0129], [1600, 0.0113], [1800, 0.0101], [2000, 0.009], [2500, 0.0072]];
const R_AL = [[10, 3.08], [16, 1.91], [25, 1.2], [35, 0.868], [50, 0.641], [70, 0.443], [95, 0.32], [120, 0.253], [150, 0.206], [185, 0.164], [240, 0.125], [300, 0.1], [400, 0.0778], [500, 0.0605], [630, 0.0469], [800, 0.0367], [1000, 0.0291], [1200, 0.0247], [1400, 0.0212], [1600, 0.0186], [1800, 0.0165], [2000, 0.0149], [2500, 0.0127]];
/* The table where it has the size, else the metal's resistivity with the table's allowance for stranding. */
export function r20(mat, area) {
  const t = (mat === 'al' ? R_AL : R_CU).find(q => Math.abs(q[0] - area) < 1e-9);
  return t ? t[1] : CONDUCTOR[mat].rho * 1e9 / area * 1.033;
}
/* What a hole in the middle leaves of the skin effect, IEC 60287-1-1, table 2. */
export const hole = (d, di) => di > 0 && d > di ? (d - di) / (d + di) * ((d + 2 * di) / (d + di)) ** 2 : 1;
/* ks and kp of IEC 60287-1-1 for the shapes offered, dry insulation or impregnated. con: a hollow conductor's own size */
export function ksKp(mat, shape, impregnated, con) {
  if (shape === 'hollow' && con) return [hole(+con.d, +con.di), impregnated ? 0.8 : 1];
  if (shape === 'milliken') return mat === 'al' ? [0.25, 0.15] : [0.435, 0.37];
  return [1, impregnated ? 0.8 : 1];
}
