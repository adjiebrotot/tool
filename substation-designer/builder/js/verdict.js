/* A change judged before it is made: what it moves to keep the arrangement (refit.js), how the
   design is laid out then, and whether it newly breaks a rule that is not let through. The same
   for a change committed and for one only previewed while a part is dragged over a drawing. */

import { layout } from './layout.js';
import { ruleIssues, newBlocks } from './rules.js';
import { refit, keepDiagonal } from './refit.js';
import { settleLine } from './perimeter.js';

// Rules about where things stand on the plan: a change made on the single line diagram does not
// wait for them (its plan is provisional until Arrange lays it out)
export const PLACE_RULES = new Set(['road-over', 'stands-on', 'in-bay']);
// A change laid out, the bus disconnectors that were on the diagonal kept on it (refit.js)
export function laidOut(d, S0, S = null) {
  S = S || layout(d);
  return keepDiagonal(d, S0, S) ? layout(d) : S;
}
/* d: the design as the change leaves it, brought into order here; was, S0, rules0: the one it is
   made on. sld: made on the diagram, where places are not waited for (fresh: a site not laid out
   yet, where nothing is moved for it). Gives the scene, or the words of what refuses it (warn). */
export function judge(d, was, S0, rules0, o = {}) {
  let S, shift = null;
  try { settleLine(d, was); if (!o.fresh) shift = refit(d, was, S0); S = laidOut(d, S0); } catch (e) { return { warn: 'That cannot go there.', cannot: true }; }
  try {
    const nb = newBlocks(rules0 || [], ruleIssues(d, S)).filter(f => !(PLACE_RULES.has(f.rule) && (o.sld || f.ids.some(id => shift && shift.has(id)))));
    if (nb.length) return { warn: nb[0].title + '. ' + nb[0].text };
  } catch (e) { console.error(e); }
  return { S };
}
