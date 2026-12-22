/* Reference designations, the way IEC 81346 builds them for a substation: a function aspect for
   where a thing sits (=A for the highest voltage switchyard, =B the next, and so on; =A01, =A02
   for its bays in order along the busbars) and a product aspect for what it is (-Q0 the breaker,
   -Q1 a busbar disconnector, -T1 the current transformers, as the parts name themselves). The
   letter codes are the older ones of DIN 40719-2 that most utilities keep, not IEC 81346-2's
   classes (QA a breaker, QB a disconnector, BC a current transformer), so the sheets say so. Put
   together, =A01-Q0 is the breaker of the first bay of the highest voltage yard, the same tag on
   the plan, the sections, the single line diagram and the schedule.

   Nothing here is saved: the tags are worked out from the design each time, so they follow the
   yards and bays as they are. */

import { colOf } from './model.js';

const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';

// { yards: { yardId: 'A' }, bays: { bayId: '=A01' } } for a design.
export function designations(d) {
  const yards = {}, bays = {};
  const order = d.yards.slice().sort((a, b) => b.kv - a.kv || a.id.localeCompare(b.id, 'en', { numeric: true }));
  order.forEach((y, i) => {
    const L = LETTERS[i] || 'Z' + i;
    yards[y.id] = L;
    const list = y.bays.slice().sort((a, b) => colOf(y, a) - colOf(y, b) || b.side - a.side || (a.inline ? 1 : 0) - (b.inline ? 1 : 0));
    // (what stands on its own counts on after the bays)
    list.concat(y.free || []).forEach((b, k) => { bays[b.id] = '=' + L + String(k + 1).padStart(2, '0'); });
  });
  return { yards, bays };
}

// The full tag of a piece of bay equipment: =A01-Q0. el.desig is the part's own code (Q0, T1).
export function eqTag(names, bayId, desig) {
  const b = names.bays[bayId] || '';
  const p = String(desig || '');
  return b + (p ? '-' + p.replace(/^-/, '') : '');
}
