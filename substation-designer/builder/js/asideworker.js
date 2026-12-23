/* What takes time and needs no page, done beside it: the checks of the design as it stands now
   (checks.js), and a change judged while it is only previewed (verdict.js). Each message is one
   job; the design comes as its text, and what goes back is plain data. The layout keeps what it
   has built (keep.js), so a design that differs little from the last one is quick here too. */

import { layout } from './layout.js';
import { ruleIssues } from './rules.js';
import { runChecks } from './checks.js';
import { judge } from './verdict.js';

let base = null;          // the design last worked on: { text, d, S, rules }
let check = null, look = null, busy = false;
function stand(text) {
  if (!base || base.text !== text) { const d = JSON.parse(text), S = layout(d); base = { text, d, S, rules: ruleIssues(d, S) }; }
  return base;
}
const breathe = () => new Promise(r => setTimeout(r, 0));
// A preview goes before the checks, and of each kind only the newest is worth doing
async function work() {
  if (busy) return;
  busy = true;
  while (look || check) {
    if (look) { const j = look; look = null; send(j.id, () => preview(j)); }
    else {
      const j = check;
      let B = null;
      try { B = stand(j.d); } catch (e) { check = null; send(j.id, () => { throw e; }); continue; }
      await breathe();
      if (check !== j || look) continue;
      check = null;
      send(j.id, () => { const list = runChecks(B.S, B.d, B.rules); return { list, dev: B.S.dev }; });
    }
    await breathe();
  }
  busy = false;
}
function send(id, make) {
  let r;
  try { r = make(); } catch (e) { r = { err: String((e && e.message) || e) }; }
  self.postMessage(Object.assign({ id }, r));
}
function preview(j) {
  const B = stand(j.base), d = JSON.parse(j.d), v = judge(d, B.d, B.S, B.rules, j.o);
  if (v.warn) return { warn: v.warn, cannot: v.cannot };
  // (own: only what these draw is asked for, and goes back with the design; the rest of the scene stays here)
  const own = j.own && new Set(j.own);
  return { d: JSON.stringify(d), prims: own ? v.S.prims.filter(p => own.has(p.o)) : null };
}
self.onmessage = e => {
  const j = e.data;
  if (j.what === 'check') check = j; else look = j;
  work();
};
