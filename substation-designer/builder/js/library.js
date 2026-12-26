/* The component library. Each component is parametric: its parameters have defaults worked out
   from the yard it sits in (the voltage class figures in classes.js), and a value the reader
   types replaces the default for that one component only. build() turns the parameters into
   primitives (geo.js) in the component's own frame:

     x  along the bay, from the busbar side (a) to the line side (b)
     y  across the bay; the three phases sit at ctx.ph (offsets in metres)
     z  up from the finished ground level (FGL)

   and gives back, per phase, its terminals (a and b for equipment in series with the bay, t for
   equipment teed off it) and what the clearance checks need: the lowest live part (lowZ), the
   base of the lowest insulation (insBase), how far live parts reach across the bay from the
   phase centre line, closed (halfW) and with an open blade (reach).

   Dimensions of the disconnectors follow a manufacturer's published table (column spacing,
   insulator height and overall height by Um, interpolated); the rest are typical orders of size
   for outdoor air-insulated equipment, there to be changed.

   The components themselves live in parts/, one file each, named for the component; what a
   family of them shares (the breakers' poles, the transformers' oil and bund sizing) is in the
   family's file there (breakers.js, power.js and so on), which each component imports. This
   module gathers them. */

import { DEFS, SWITCH_STATE, stateOf, stateTag } from './parts/common.js';
import './parts/breaker-live-tank.js';
import './parts/breaker-dead-tank.js';
import './parts/hybrid-module.js';
import { kneeLeast } from './parts/disconnector.js';
import './parts/earthing-switch.js';
import './parts/current-transformer.js';
import './parts/voltage-transformer.js';
import './parts/capacitor-voltage-transformer.js';
import './parts/surge-arrester.js';
import './parts/line-trap.js';
import './parts/post-insulator.js';
import './parts/cable-sealing-end.js';
import './parts/line-gantry.js';
import './parts/transmission-tower.js';
import './parts/lightning-mast.js';
import './parts/power-transformer.js';
import './parts/three-winding-transformer.js';
import './parts/phase-shifting-transformer.js';
import './parts/shunt-reactor.js';
import './parts/synchronous-condenser.js';
import './parts/fire-wall.js';
import './parts/barrier.js';
import './parts/noise-wall.js';
import './parts/capacitor-bank.js';
import './parts/harmonic-filter.js';
import './parts/gas-air-bushing.js';
import './parts/statcom.js';
import './parts/earthing-resistor.js';
import './parts/earthing-transformer.js';
import './parts/auxiliary-transformer.js';
import './parts/control-building.js';
import './parts/marshalling-kiosk.js';
import './parts/diesel-generator.js';
import './parts/fence.js';
import './parts/gate.js';
import './parts/light.js';
import './parts/cctv.js';
import './parts/road.js';
import './parts/cable-trench.js';
import './parts/duct-crossing.js';
import './parts/connection.js';
export { DEFS, SWITCH_STATE, stateOf, stateTag };

// Line traps are installed only on the selected carrier phases. A gantry
// spans all three phases as a single structure.
export function bayQuantity(R) {
  return R.el.type === 'gantry' ? 1 : R.el.type === 'lt' ? R.live.length : 3;
}

// The lists a component is picked from run in this order; a type not named here follows the rest.
const ORDER = ['cb', 'cbdt', 'hyb', 'ds', 'es', 'ct', 'vt', 'cvt', 'sa', 'lt', 'pi', 'cse', 'gab', 'gantry', 'tower', 'wire', 'tx', 'tx3', 'pst', 'reactor', 'bld', 'kiosk', 'fw', 'nwall', 'barrier', 'mast', 'fence', 'gate', 'light', 'cctv', 'trench', 'road', 'capbank', 'hfilter', 'statcom', 'syncon', 'zig', 'ner', 'aux'];
{
  const all = Object.assign({}, DEFS);
  for (const k of Object.keys(DEFS)) delete DEFS[k];
  for (const k of ORDER) if (all[k]) DEFS[k] = all[k];
  for (const k of Object.keys(all)) if (!DEFS[k]) DEFS[k] = all[k];
}

// A whole bay, as the palette offers it: its kind and what it holds from the busbar outwards.
export const BAY_KINDS = {
  line: { name: 'Overhead line bay', short: 'Line bay' },
  cable: { name: 'Cable feeder bay', short: 'Cable bay' },
  tx: { name: 'Transformer bay', short: 'Transformer bay' },
  coupler: { name: 'Bus coupler bay', short: 'Bus coupler' },
  spare: { name: 'Future bay (space kept)', short: 'Future bay' },
};

/* Resolve a component's parameters: the reader's values over the defaults, in parameter order,
   so a default may use the parameters before it. */
export function resolveParams(defn, given, c) {
  const P = {};
  for (const p of defn.params) {
    const v = given ? given[p.k] : undefined;
    if (v !== undefined && v !== null && v !== '' && (p.opts || p.text || Number.isFinite(+v)) && (!p.opts || p.opts.some(o => o[0] === v))) {
      P[p.k] = p.opts || p.text ? v : clampNum(+v, p);
    } else {
      P[p.k] = typeof p.def === 'function' ? p.def(c, P) : p.def;
      if (P[p.k] === undefined && p.opts) P[p.k] = p.opts[0][0];
    }
  }
  // A pantograph has no integral ground blades in this model. Keep the saved
  // options dormant when changing variants or removing a blade.
  if (defn.type === 'ds') {
    if (P.variant === 'pg') P.es = 'none';
    if (P.variant === 'kn') P.A = Math.max(P.A, kneeLeast(P, c, given && Number.isFinite(parseFloat(given.A))));   // room for its three columns and its arm
    if (!['a', 'both'].includes(P.es)) P.earthA = 'open';
    if (!['b', 'both'].includes(P.es)) P.earthB = 'open';
  }
  return P;
}
// The parameters given past their limits, which resolveParams holds to them: [{ p, given, used }]
export function limited(defn, given) {
  const out = [];
  for (const p of defn.params) {
    if (p.opts || p.text || !given || given[p.k] == null || given[p.k] === '' || !Number.isFinite(+given[p.k])) continue;
    const used = clampNum(+given[p.k], p);
    if (Math.abs(used - given[p.k]) > 1e-9) out.push({ p, given: +given[p.k], used });
  }
  return out;
}
function clampNum(v, p) {
  if (!isFinite(v)) return typeof p.def === 'function' ? 0 : p.def;
  if (p.min != null && v < p.min) v = p.min;
  if (p.max != null && v > p.max) v = p.max;
  return v;
}
