/* Designs with what a designer may do by hand in them, for the audits that draw every sheet: a
   brownfield yard with each status, pins, accepted findings, a barrier fence, an earthing transformer
   and equipment on its own, joined by conductors of every kind; and each busbar arrangement. */
import { layout } from '../builder/js/layout.js';
import { runChecks } from '../builder/js/checks.js';
import { ruleIssues } from '../builder/js/rules.js';
import * as M from '../builder/js/model.js';
import * as E from '../builder/js/edit.js';
import * as SA from '../builder/js/standalone.js';
import * as CN from '../builder/js/conductors.js';
import { accept } from '../builder/js/findings.js';
import { STATUS } from '../builder/js/status.js';
import { SYMBOLS } from '../builder/js/marks.js';
import { addEarthing } from '../builder/js/fixes.js';

export const checked = d => { const S = layout(d), c = runChecks(S, d, ruleIssues(d, S)); return { S, c }; };

// src: a template with a transformer and lines (sec132)
export function brownfield(src) {
  const d = M.normalise(JSON.parse(JSON.stringify(src))), y = d.yards[0], tx = d.items.find(i => i.type === 'tx');
  Object.keys(STATUS).forEach((s, i) => { if (y.bays[i]) y.bays[i].st = s; });
  y.pin = true; y.bays[0].W = 14; y.bays[0].p = 3.4;
  const free = SA.addFree(d, y.id, 'sa', [10, 14]), cb = SA.addFree(d, y.id, 'cb', [10, 26]);
  E.addItem(d, 'barrier', 24, 14, { noCheck: true }); E.addItem(d, 'fw', 30, 14, { noCheck: true });
  try { addEarthing(d, tx, 'zig'); } catch (e) { /* its neutral is taken */ }
  const S = layout(d), P = CN.points(S), of = (o, t) => P.find(p => p.o === o && (!t || p.t === t)), own = b => M.findAny(d, b).bay.eq[0].id;
  if (free && cb) CN.addWire(d, of(own(free), 't'), of(own(cb), 'a'));
  const g = y.bays.flatMap(b => b.eq).filter(e => e.type === 'gantry');
  if (g.length > 1) CN.addWire(d, of(g[0].id, 'peak0'), of(g[1].id, 'peak0'));
  const bld = d.items.find(i => i.type === 'bld'), q = y.bays[0].eq.find(e => e.type === 'cb');
  if (bld && q) { CN.addWire(d, of(q.id, 'base'), of(bld.id, 'base'), { kind: 'ctrl' }); CN.addWire(d, of(q.id, 'base'), of(bld.id, 'base'), { kind: 'earth' }); }
  CN.addWire(d, [12, 40, 6], [22, 40, 6], { kind: 'tube' }); CN.addWire(d, [12, 44, 0], [22, 44, 0], { kind: 'cable' });
  d.cuts = [{ id: 'c901', a: [5, 30], b: [90, 33], side: 1, depth: 0 }];
  d.notes = [];
  d.marks = Object.keys(SYMBOLS).map((sym, i) => ({ id: 'm' + (900 + i), v: 'plan', k: 'sym', sym, p: [[4 * i, 4]] }));
  for (const e of y.bays[0].eq) if (e.type === 'ct') e.P = Object.assign({}, e.P, { supH: 1.5 });
  // Everything found is accepted, so the drawing lists it
  const open = checked(d).c.filter(c => c.sev !== 'info');
  accept(d, open, 'ABC', 'XY', '2026-02-03');
  return M.normalise(JSON.parse(JSON.stringify(d)));
}

// Every scheme drawn by hand, bay by bay, its busbars turned and bent
export function arrangementsByHand() {
  return Object.keys(M.SCHEMES).map(scheme => {
    const d = M.blankDesign(); d.site.W = 260; d.site.D = 260;
    const y = M.newYard(d, 132, { scheme, x: 90, y: 100 }); d.yards.push(y);
    if (!y.buses.length) E.addBus(d, y.id);
    for (const k of ['line', 'tx', 'line', 'cable']) E.addBay(d, y, k);
    if (scheme === 'own') for (const b of y.bays.slice(0, 2)) { const S = layout(d), A = CN.pointOf(S, { o: b.eq[0].id, t: 'a' }), B = CN.pointOf(S, { o: y.buses[0].id, t: 'u', u: 0 }); if (A && B) CN.addWire(d, A, CN.pointOf(S, { o: B.o, t: 'u', u: CN.alongBus(B.bus, A.p).u })); }
    if (scheme === 'sbb') { y.rot = 17; y.bends = [{ at: 2, deg: 40 }]; }
    return M.normalise(JSON.parse(JSON.stringify(d)));
  });
}
