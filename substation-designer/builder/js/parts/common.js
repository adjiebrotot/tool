/* Shared pieces of the component library: the registry every part file adds to, the
   interpolation tables, structures and parameter helpers more than one component uses. */

import { Geo, insR, span } from '../geo.js';
import { classOf, clearanceN } from '../classes.js';
export { Geo, insR, span, classOf, clearanceN };

export const r2 = v => Math.round(v * 100) / 100;

// Linear interpolation of a [Um, ...values] table at Um.
export function interp(rows, Um) {
  if (Um <= rows[0][0]) return rows[0].slice(1);
  for (let i = 1; i < rows.length; i++) {
    if (Um <= rows[i][0]) {
      const a = rows[i - 1], b = rows[i], t = (Um - a[0]) / (b[0] - a[0]);
      return a.slice(1).map((v, j) => v + (b[j + 1] - v) * t);
    }
  }
  return rows[rows.length - 1].slice(1);
}
// Disconnector column spacing A, overall height B and insulator height C (mm) by Um (kV).
export const DS_CB = [[36, 700, 1000, 450], [72.5, 1000, 1400, 750], [123, 1500, 1813, 1250], [145, 1700, 2093, 1450], [170, 2000, 2261, 1700], [245, 2600, 3131, 2300], [300, 2600, 3281, 2300], [420, 4100, 4580, 3223], [550, 5200, 5800, 4200]];
export const DS_DB = [[36, 950, 795, 500], [72.5, 1500, 1326, 1000], [123, 1800, 1744, 1150], [145, 2130, 1917, 1430], [170, 2450, 2417, 1800], [245, 3200, 2980, 2500], [300, 3200, 2980, 2500], [420, 5280, 4595, 3500], [550, 6600, 5700, 4400]];

/* ---- Structures ------------------------------------------------------------------------ */
export function legR(h) { return 0.07 + 0.012 * h; }
export function pad(g, x, y, w = 0.8) { g.box(x, y, 0, w, w, 0.15, 'conc'); }
export function pedestal(g, x, y, h) {
  pad(g, x, y);
  g.cyl(x, y, 0.15, legR(h), h - 0.17, 'steel');
  g.box(x, y, h - 0.02, 0.42, 0.42, 0.02, 'steel');
}
/* A common three-phase support: two legs at the ends of the phase row, a beam across, at each
   x in xs. Individual: one pedestal per phase at each x. */
export function support(g, ctx, P, xs, h, dx) {
  const ph = ctx.ph, off = dx || ph.map(() => 0);
  if (P.support === 'individual') {
    ph.forEach((y, k) => xs.forEach(x => pedestal(g, x + off[k], y, h)));
    return null;
  }
  const y0 = ph[0] - 0.6, y1 = ph[ph.length - 1] + 0.6, bd = h > 4 ? 0.35 : 0.25;
  for (const x of xs) {
    pad(g, x, y0); pad(g, x, y1);
    g.cyl(x, y0, 0.15, legR(h), h - bd - 0.15, 'steel');
    g.cyl(x, y1, 0.15, legR(h), h - bd - 0.15, 'steel');
    g.box(x, (y0 + y1) / 2, h - bd, 0.22, y1 - y0 + 0.3, bd, 'steel');
  }
  return { y0, y1 };
}
export function cabinet(g, x, y, z = 0.9, w = 0.6, d = 0.45, h = 1.1) { g.box(x, y, z, w, d, h, 'cab'); }

/* ---- Parameter helpers ------------------------------------------------------------------- */
export const SUPPORT = { k: 'support', label: 'Support structure', opts: [['common', 'Common, one for three phases'], ['individual', 'One per phase']] };
export const SUPH = { k: 'supH', label: 'Support height', unit: 'm', min: 1.5, max: 12, step: 0.05, def: c => c.sup, tip: 'Ground to the base of the insulation. IEC 61936-1 asks the lowest insulation to be at least 2.25 m up where people walk.' };
export const MAT = { k: 'mat', label: 'Insulation', opts: [['porc', 'Porcelain'], ['poly', 'Composite (silicone)']], def: () => 'porc' };

/* ---- Bay equipment ------------------------------------------------------------------------ */

export const DEFS = {};
export function def(o) { DEFS[o.type] = o; return o; }
