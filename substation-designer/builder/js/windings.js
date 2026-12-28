/* What a transformer's windings and neutrals are, in one place for everything that asks: what a bay
   feeds, what each winding carries, which neutral a resistor earths. A two-winding transformer (tx) has
   an HV and an LV; a three-winding one (tx3) an MV between them, on the LV's side of its tank. */

import { DEFS, resolveParams } from './library.js';
import { figs, allBays, feedsOf } from './model.js';
import { groups3, tx3Dims } from './parts/three-winding-transformer.js';
import { pstOutline } from './parts/phase-shifting-transformer.js';
import { oilGeom, hvNeutral, lvNeutral, hvCable, lvCable, bankGapOf } from './parts/power.js';

const near = (a, kv) => Math.abs(a - kv) <= 0.15 * kv;
export const isTx = t => t === 'tx' || t === 'tx3';
/* Plant that may hold oil: a phase-shifting transformer, a shunt reactor, and the step-up transformer of a
   STATCOM or a synchronous condenser too (its oil in out.oil, none at 0, and its ground in out.oilAt,
   [x0, y0, x1, y1] in the item's own frame: the rest of the plant is not what burns). */
export const isOily = t => isTx(t) || ['pst', 'reactor', 'statcom', 'syncon'].includes(t);
export const oilIn = R => (R.out && R.out.oil != null ? +R.out.oil : +R.P.oil) || 0;
export const oilGround = (R, foot) => { const b = R.out && R.out.oilAt; return b ? [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(p => R.toWorld([p[0], p[1], 0])) : foot(R); };
/* A phase-shifting transformer has two sides at one voltage: 'hv' is its source side, 'lv' its load side.
   No winding of it is a lower one (isLow answers for a transformer's), so what asks where the lower voltage
   goes asks lowFeed. */
export const windsOf = t => (t === 'tx3' ? ['hv', 'mv', 'lv'] : t === 'tx' || t === 'pst' ? ['hv', 'lv'] : ['hv']);
// A feed's winding (bay.feeds.w): 'mv' or 'lv', and anything else is the HV
export const windOf = w => (w === 'lv' || w === 'mv' ? w : 'hv');
export const isLow = w => w === 'lv' || w === 'mv';
export const twoEnded = t => t === 'pst';
// What a side is called: 'HV side', and on a phase-shifting transformer 'source side' or 'load side'
export const sideName = (t, w) => (twoEnded(t) ? (isLow(w) ? 'load' : 'source') : windOf(w).toUpperCase()) + ' side';
// The side of one the next bay takes: its source side, then its load side
export const freeSide = (d, it) => (twoEnded(it.type) && d.yards.some(y => allBays(y).some(b => feedsOf(b).some(f => f.item === it.id && !isLow(f.w)))) ? 'lv' : 'hv');
export const lowFeed = (d, f) => !!f && isLow(f.w) && !twoEnded((d.items.find(i => i.id === f.item) || {}).type);
// What a winding is rated at, and its voltage (P: the transformer's values)
export const mvaOf = (P, w) => +(w === 'mv' && P.mvaM != null ? P.mvaM : w === 'lv' && P.mvaL != null ? P.mvaL : P.mva) || 0;
export const kvOf = (P, w) => +P[windOf(w)] || 0;
// Whether a winding is cabled at the tank: a cable box or a cable connection
// (a phase-shifting transformer, told by its angle, has open bushings on both sides)
export const cabled = (P, w) => (P.ang != null ? false : w === 'hv' ? hvCable(P) : lvCable(w === 'mv' ? { lvTerm: P.mvTerm, lv: P.mv } : P));
/* A placed transformer's values, as a search over the design reads them: what is set on a two-winding
   unit, and on a three-winding one with what it takes from its switchyard, whose windings follow. */
export function valuesOf(d, it) {
  if (it.type !== 'tx3' && it.type !== 'pst') return it.P || {};
  const y = (it.yard && d.yards.find(v => v.id === it.yard)) || d.yards[0];
  return resolveParams(DEFS[it.type], it.P || {}, y ? figs(y) : { kv: 132 });
}
/* The first transformer with a winding of kv (within 15%) that ok(it, w) lets through, looking at the
   windings the sides ask for ('low': MV and LV, 'hv'): { it, w }, or null */
export function findWinding(d, kv, side, ok) {
  for (const it of d.items) {
    if (!isTx(it.type)) continue;
    const P = valuesOf(d, it);
    const w = windsOf(it.type).filter(k => (side === 'low' ? isLow(k) : k === side) && near(+P[k], kv) && ok(it, k)).sort((a, b) => Math.abs(P[a] - kv) - Math.abs(P[b] - kv))[0];
    if (w) return { it, w };
  }
  return null;
}
// 132/11 kV, 132/33/11 kV
export const ratio = (type, P) => windsOf(type).map(w => P[w]).join('/');
export const ratings = (type, P) => type === 'tx3' && !(P.mvaM === P.mva && P.mvaL === P.mva) ? windsOf(type).map(w => mvaOf(P, w)).join('/') : String(P.mva);

/* The neutrals: { t the terminal, w its winding, k the item's field that names the resistor on it (an HV
   neutral has none: it is earthed straight) }. brought(type, P): those that come out through the cover. */
const NEUTRALS = { tx: [{ t: 'n', w: 'hv' }, { t: 'ln', w: 'lv', k: 'ner' }], tx3: [{ t: 'n', w: 'hv' }, { t: 'mn', w: 'mv', k: 'nerM' }, { t: 'ln', w: 'lv', k: 'ner' }], zig: [{ t: 'n', w: 'hv', k: 'ner' }], pst: [{ t: 'n', w: 'hv' }] };
export const neutralsOf = type => NEUTRALS[type] || [];
export const resistorsOf = type => neutralsOf(type).filter(n => n.k);
export function brought(type, P) {
  if (type === 'pst') return P.kind === 'hex' ? [] : neutralsOf(type);
  const v = P.vector == null ? 'YNd1' : P.vector, G = type === 'tx3' ? groups3(v) : { n: hvNeutral(v), ln: lvNeutral(v) };
  return neutralsOf(type).filter(n => type === 'zig' || G[n.t]);
}
// The winding a transformer's earthing transformer (item.et) is across: the LV, or an MV of its voltage
export const earthedBy = (type, P, kv) => (type === 'tx3' && kv > 0 && near(+P.mv, kv) && !near(+P.lv, kv) ? 'mv' : 'lv');

/* A transformer's outline in plan, from the figures its drawing uses (parts/power.js oilGeom), and foot:
   how long it stands along its row, which its fire separation is measured from */
export function outlineOf(type, P) {
  if (type === 'pst') return pstOutline(P);
  const G = oilGeom(type === 'tx3' ? tx3Dims(P) : { L: P.L, W: P.W, H: P.H, radN: P.radN, bundM: P.bundM, oil: P.oil, ...(P.coolGap > 0 ? { radOne: P.coolAt === 'l' ? -1 : 1, bankGap: bankGapOf(P), mva: P.mva } : {}) });
  // (the room it asks for either side is what its cooler bank's side takes)
  if (G.bank) return Object.assign({}, G, { by: G.by + Math.abs(G.at), foot: 2 * (G.bank.y1 + 0.2) });
  return Object.assign({}, G, { foot: type === 'tx3' ? 2 * Math.max(P.L / 2 + G.radD + 0.5, G.cy + G.cr + 0.1) : P.L + 2 * G.radD + 1.0 });
}
