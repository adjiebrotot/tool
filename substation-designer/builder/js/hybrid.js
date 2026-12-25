/* What a hybrid switchgear module (hyb) holds. It is one piece of equipment and several devices: a
   circuit breaker, the disconnectors and earthing switches either side of it and its current
   transformers. The rules, the single line diagram, the schedule and the plates ask here, so each
   takes the module for the same things.

     a is the end towards the busbar, b the end towards the line, whichever way the bay runs.
     sides    which ends have a disconnector: a three-position switch, closed, open or earthed.
              Earthed, it stands open and connects the breaker's side of it to earth
     swA, swB where each stands in service
     es       a fast-acting earthing switch on the circuit, outside the disconnector (b), or none
     earthB   where it stands
     cts      the ends with current transformers, between the breaker and the disconnector */

export const HYB = { state: 'closed', sides: 'both', swA: 'closed', swB: 'closed', es: 'b', earthB: 'open', cts: 'b' };
export const isHyb = e => !!e && e.type === 'hyb';
const val = (P, k) => (P && P[k] != null ? P[k] : HYB[k]);
export const hasSw = (P, s) => ['both', s].includes(val(P, 'sides'));
export const hasCt = (P, s) => ['both', s].includes(val(P, 'cts'));
export const hasEs = P => val(P, 'es') === 'b';
const sw = (P, s) => val(P, s === 'a' ? 'swA' : 'swB');

/* Its devices in order from the busbar out, each { k: its kind as a part (cb, ds, es, ct), s: its
   end, d: its designation, closed }. An earthing switch comes on the side of the disconnector it
   earths: the breaker's for a three-position switch, the circuit's for the fast one. */
export function devices(P) {
  const out = [], three = s => sw(P, s);
  if (hasSw(P, 'a')) out.push({ k: 'ds', s: 'a', d: 'Q1', closed: three('a') === 'closed' }, { k: 'es', s: 'a', d: 'Q51', closed: three('a') === 'earthed' });
  if (hasCt(P, 'a')) out.push({ k: 'ct', s: 'a', d: hasCt(P, 'b') ? 'T2' : 'T1' });
  out.push({ k: 'cb', s: null, d: 'Q0', closed: val(P, 'state') === 'closed' });
  if (hasCt(P, 'b')) out.push({ k: 'ct', s: 'b', d: 'T1' });
  if (hasSw(P, 'b')) out.push({ k: 'es', s: 'b', d: 'Q52', closed: three('b') === 'earthed' }, { k: 'ds', s: 'b', d: 'Q9', closed: three('b') === 'closed' });
  if (hasEs(P)) out.push({ k: 'es', s: 'b', d: 'Q8', closed: val(P, 'earthB') === 'closed', fast: true });
  return out;
}
