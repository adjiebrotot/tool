/* Every change a reader can make to a design that already stands, one at a time, on the
   Quick Builder's ready designs, and what it does to the arrangement around it. No browser.

     node substation-designer/_audit/midedit.mjs [template ...] [--every n] [--part k] [--all]
       [--only text] [--list] [--refused] [--raw]

   Each change is made the way the app makes it (app.js commit: the edit, then refit.js, then the
   rules that can refuse it), and the design after it is held to what the design before it kept:

     diagonal   a bus disconnector on the diagonal under its busbar stays on it
     spacing    neighbours along a bay keep their working clearance
     plant      plant at the end of a bay stays on its column, turned to it, clear of its last piece
     neutral    an earthing resistor stays beside its transformer, clear of it
     kiosk      a kiosk stays beside its bay, off its equipment
     incomer    a lower voltage incomer stays in line with its transformer
     checks     no new error of the design checks (checks.js), but for a change the rules tell of as
                it is made (rules.js NOTED: plant put in a building's way, a gantry in a bus section),
                which the reader puts right or accepts

   Of some thousands of changes a run tries one in forty, spread over the designs and the kinds of
   change (about a minute); --all tries every one, --every 9 one in nine, --part 3 picks which ninth.
   --list prints every failure, --only runs the changes whose label holds a text, --raw leaves the
   refit out (what the change alone does), --refused names the changes the rules turned down. */

import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { layout } from '../builder/js/layout.js';
import { runChecks } from '../builder/js/checks.js';
import { ruleIssues, newBlocks, NOTED, itemFoot, overlapArea, gapBetween, eqFits } from '../builder/js/rules.js';
import { normalise, figs, isEnd, findAny, clone } from '../builder/js/model.js';
import { DEFS, resolveParams } from '../builder/js/library.js';
import { isIndoor } from '../builder/js/indoor.js';
import { levelsFor, classOf } from '../builder/js/classes.js';
import { gap, lenOf } from '../builder/js/generator.js';
import * as E from '../builder/js/edit.js';
import * as GRP from '../builder/js/group.js';

const args = process.argv.slice(2), opt = k => args.includes(k);
const val = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const only = val('--only'), EVERY = opt('--all') || only ? 1 : +(val('--every') || 40), PART = +(val('--part') || 0);
const names = args.filter((a, i) => !a.startsWith('--') && !['--only', '--part', '--every'].includes(args[i - 1]));
const T = JSON.parse(fs.readFileSync(new URL('../builder/templates.json', import.meta.url)));
const refitMod = opt('--raw') ? null : await import('../builder/js/refit.js').catch(e => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; return null; });

/* ---- Run: four processes side by side, each design in shares ---- */
if (!process.env.MIDEDIT_ONE) {
  const ids = names.length ? names : Object.keys(T), t0 = Date.now(), SHARES = only ? 1 : 4;
  const list = Array.from({ length: SHARES }, (_, k) => ids.map(id => [id, k])).flat(), sum = new Map(ids.map(id => [id, { n: 0, refused: 0, failed: 0, tally: {}, crash: '' }]));
  let i = 0;
  const one = ([id, k]) => new Promise(done => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), id, ...args.filter(a => !names.includes(a))], { env: Object.assign({}, process.env, { MIDEDIT_ONE: k + '/' + SHARES }) });
    let s = '', e = '';
    p.stdout.on('data', b => { s += b; }); p.stderr.on('data', b => { e += b; });
    p.on('close', () => {
      const lines = s.split('\n').filter(Boolean), S = sum.get(id), last = lines.length && lines[lines.length - 1][0] === '{' ? JSON.parse(lines.pop()) : null;
      if (lines.length) console.log(lines.join('\n'));
      if (!last) S.crash += e.slice(0, 600);
      else { for (const q of ['n', 'refused', 'failed']) S[q] += last[q]; for (const [a, b] of Object.entries(last.tally)) S.tally[a] = (S.tally[a] || 0) + b; }
      done();
    });
  });
  const lane = async () => { while (i < list.length) await one(list[i++]); };
  await Promise.all(Array.from({ length: 4 }, lane));
  let bad = 0;
  for (const [id, r] of sum) {
    if (r.failed || r.crash) bad++;
    console.log(id.padEnd(8), String(r.n).padStart(4) + ' changes, ' + String(r.refused).padStart(3) + ' refused, ' + (r.crash ? 'CRASHED ' + r.crash : r.failed ? r.failed + ' broke the arrangement: ' + Object.entries(r.tally).map(([a, b]) => a + ' ' + b).join(', ') : 'all held'));
  }
  console.log((bad ? bad + ' of ' + ids.length + ' designs broke' : 'Every arrangement held') + '  (' + Math.round((Date.now() - t0) / 1000) + ' s)');
  process.exit(bad ? 1 : 0);
}

/* ---- The changes ----
   own: the clearances a figure the reader set to a size of their own takes away by itself (a support
   too low, insulation too short, a gantry's phases too close), which the checks are there to say. */
const R2 = v => Math.round(v * 100) / 100;
const SIZE = /too low|clearance|for their oil|phases too close|open blade too close|, under (?:N|\d+ mm phase)/, OIL = /too close (?:to|for their oil)/;
// (a transformer that comes with a new bay and is wider than it: the app says it waits for Arrange)
const NEWTX = /too close (?:to|for their oil)|^TR\d+ is inside/;
const move = (d, ...a) => { const r = E.moveBay(d, ...a); if (r !== true) throw new Error('that place is taken'); };
function* edits(d) {
  const Y = (d2, id) => d2.yards.find(y => y.id === id), It = (d2, id) => d2.items.find(i => i.id === id), El = (d2, id) => findAny(d2, id).el;
  for (const y of d.yards) {
    const n = y.kv + ' kV', c = figs(y), indoor = isIndoor(y);
    for (const rot of [90, 180, 270]) yield [n + ' yard: turned ' + rot, d2 => { Y(d2, y.id).rot = (y.rot + rot) % 360; }];
    yield [n + ' yard: moved by its origin', d2 => { const v = Y(d2, y.id); v.x += 4; v.y += 3; }, { own: OIL, skip: 'incomer' }];   // (the other yards stay)
    if (indoor) continue;
    for (const l of levelsFor(y.Um)) if (l.LI !== y.LI || l.SI !== y.SI) yield [n + ' yard: LIWV ' + l.LI + (l.SI ? ' SIWV ' + l.SI : ''), d2 => { Object.assign(Y(d2, y.id), { LI: l.LI, SI: l.SI }); }];
    yield [n + ' yard: ' + (y.busType === 'tubular' ? 'strung' : 'tubular') + ' busbars', d2 => { Y(d2, y.id).busType = y.busType === 'tubular' ? 'strung' : 'tubular'; }];
    for (const t of ['cb', 'db', 'vb', 'pg', 'kn']) if (t !== y.dsType) yield [n + ' yard: disconnectors ' + t, d2 => { Y(d2, y.id).dsType = t; }];
    for (const t of ['cb', 'cbdt']) if (t !== E.yardBreaker(y)) yield [n + ' yard: breakers ' + t, d2 => { E.setBreakers(d2, Y(d2, y.id), t); }];
    for (const k of ['p', 'W', 'pitch', 'sup', 'ins', 'busZ', 'spanZ', 'bp', 'cond', 'tube']) for (const f of [0.85, 1.25]) yield [n + ' yard: ' + k + ' × ' + f, d2 => { Y(d2, y.id).fig[k] = Math.round(c[k] * f * 1000) / 1000; }, { own: SIZE, skip: k === 'W' ? 'incomer' : '' }];
    if (Object.keys(y.fig).length) yield [n + ' yard: default figures', d2 => { Y(d2, y.id).fig = {}; }];
    yield [n + ' yard: AS 2067', d2 => { Y(d2, y.id).clr = { basis: 'au' }; }, { own: SIZE }];
    yield [n + ' yard: N 20% up', d2 => { Y(d2, y.id).clr = { basis: 'custom', Npe: Math.round(1.2 * 1000 * (classOf(y.kv).p * 0.43)), Npp: Math.round(1.2 * 1000 * (classOf(y.kv).p * 0.5)) }; }, { own: SIZE }];
    for (const u of y.buses) {
      const B = d2 => Y(d2, y.id).buses.find(v => v.id === u.id);
      for (const ds of [-1.5, 1.5]) yield [n + ' ' + u.name + ': offset ' + ds, d2 => { B(d2).s = R2(u.s + ds); }, { own: SIZE }];
      for (const dz of [-0.5, 1]) yield [n + ' ' + u.name + ': height ' + dz, d2 => { B(d2).z = R2(c.busZ + dz); }, { own: SIZE }];
      yield [n + ' ' + u.name + ': the other type', d2 => { B(d2).type = (u.type || y.busType) === 'tubular' ? 'strung' : 'tubular'; }];
      if (y.buses.length > 1) yield [n + ' ' + u.name + ': deleted', d2 => { E.removeAny(d2, u.id); }];
    }
    yield [n + ' yard: a busbar added', d2 => { E.addBus(d2, y.id); }, { own: y.scheme === 'bh' ? /\bBus 3\b/ : null }];
    // Bays: one of each make-up
    const seen = new Set();
    for (const kind of ['line', 'cable', 'tx', 'coupler', 'spare']) for (const side of [1, -1]) {
      if (y.scheme === 'bh' && side < 0) continue;
      yield [n + ' yard: a ' + kind + ' bay added, side ' + side, d2 => E.addBay(d2, y.id, kind, { side }), { place: 1, own: NEWTX }];
      const mid = y.bays.filter(b => !b.inline && !isEnd(b)).map(b => b.col).sort((a, b) => a - b)[1];
      if (mid != null && side > 0) yield [n + ' yard: a ' + kind + ' bay put in at column ' + mid, d2 => E.addBay(d2, y.id, kind, { insert: mid }), { place: 1, own: NEWTX, skip: 'incomer' }];   // (the incomers past it stand a column on)
    }
    for (const bay of y.bays) {
      const key = bay.kind + '/' + bay.side + '/' + (bay.end || 0) + '/' + (bay.inline ? 'i' : '') + bay.eq.map(e => e.type + (e.bus || '')).join(',') + (bay.feeds ? bay.feeds.w : '');
      if (seen.has(key)) continue;
      seen.add(key);
      const m = n + ' ' + bay.name;
      yield [m + ': deleted', d2 => { E.removeAny(d2, bay.id); }];
      yield [m + ': duplicated', d2 => E.duplicateBay(d2, bay.id), { place: 1, own: NEWTX }];
      if (!bay.inline) {
        const at = col => [bay.id, ...y.bays.filter(b => b.col === col).map(b => b.id)];
        const cols = y.bays.filter(b => b !== bay && !b.inline && !isEnd(b)).map(b => b.col), max = Math.max(-1, ...cols) + 1;
        yield [m + ': to the other side', d2 => move(d2, bay.id, bay.col, -bay.side), { by: [bay.id], own: OIL }];
        yield [m + ': to a free column', d2 => move(d2, bay.id, max, bay.side), { by: [bay.id], own: OIL }];
        if (cols.length) yield [m + ': swapped with column ' + cols[0], d2 => move(d2, bay.id, cols[0], bay.side), { by: at(cols[0]), own: OIL }];
        if (cols.length) yield [m + ': swapped to the other side of column ' + cols[cols.length - 1], d2 => move(d2, bay.id, cols[cols.length - 1], -bay.side), { by: at(cols[cols.length - 1]), own: OIL }];
        for (const at of ['start', 'end', 'col']) yield [m + ': stood at ' + at, d2 => { const r = E.standBay(d2, bay.id, at); if (r !== true) throw new Error('no'); }, { by: [bay.id], skip: 'incomer' }];
      }
      const eq = bay.eq.slice().sort((a, b) => a.x - b.x);
      for (const type of ['cb', 'ds', 'es', 'ct', 'vt', 'cvt', 'sa', 'lt', 'pi', 'cse', 'gantry']) {
        if (eqFits(y, bay, type)?.level === 'block') continue;
        yield [m + ': ' + type + ' added', d2 => E.addEquipment(d2, bay.id, type)];
        for (const e of eq) yield [m + ': ' + type + ' added after ' + e.desig, d2 => E.addEquipment(d2, bay.id, type, { after: e.id })];
        for (let i = 1; i < eq.length; i++) if (!bay.inline) yield [m + ': ' + type + ' dropped between ' + eq[i - 1].desig + ' and ' + eq[i].desig, d2 => E.addEquipment(d2, bay.id, type, { x: R2(eq[i - 1].x + 0.8) })];
      }
      const main = eq.filter(e => !e.bus && !e.link);
      for (let i = 1; i < main.length; i++) yield [m + ': ' + main[i - 1].desig + ' and ' + main[i].desig + ' change places', d2 => { const ids = main.map(e => e.id); [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; E.reorderEq(d2, bay.id, ids); }];
      for (const e of eq) {
        const q = m + ' ' + e.desig;
        yield [q + ': deleted', d2 => { E.removeAny(d2, e.id); }, { own: e.type === 'gantry' ? /clearance/ : null }];   // (what a gantry held up)
        yield [q + ': duplicated', d2 => E.duplicateEl ? E.duplicateEl(d2, e.id) : (id => { const f = findAny(d2, id); f.el.P = clone(e.P || {}); f.el.rot = e.rot; })(E.addEquipment(d2, bay.id, e.type, { after: e.id }))];
        for (const dx of [-1, 1]) yield [q + ': moved ' + dx + ' m', d2 => { El(d2, e.id).x = R2(e.x + dx); }, { by: [e.id], own: new RegExp('clearance|\\b' + e.desig + '\\b.*foundations clash') }];
        yield [q + ': turned', d2 => { El(d2, e.id).rot = e.rot === 180 ? 0 : 180; }];
        if (e.type === 'ds' && e.bus && !e.link && y.scheme !== 'mtb' && bay.kind !== 'coupler' && y.scheme !== 'bh') for (const u of y.buses) if (u.id !== e.bus && y.buses.some(v => v.id !== u.id && Math.abs(v.s - u.s) > 0.1)) yield [q + ': tied to ' + u.name, d2 => { El(d2, e.id).bus = u.id; }];
        if ((e.type === 'cse' || e.type === 'gantry') && ['line', 'cable'].includes(bay.kind) && S0.els[e.id]?.exit) yield [q + ': the other line end', d2 => { const f = findAny(d2, e.id); E.retermLine(f.yard, f.bay, f.el, e.type === 'cse' ? 'gantry' : 'cse'); }];
        for (const [w, P] of params(DEFS[e.type], e.P, c)) if (!(bay.inline && P.variant === 'pg')) yield [q + ': ' + w, d2 => { Object.assign(El(d2, e.id).P, P); }, { own: w === 'support beam' ? new RegExp(SIZE.source + '|foundations clash') : SIZE }];   // (a beam's masts stand where the busbar's own may)
      }
    }
  }
  // Several things picked together on the plan (group.js)
  const tx = d.items.filter(i => i.type === 'tx').map(i => i.id), ys = d.yards.map(y => y.id), every = d.items.map(i => i.id).concat(ys);
  const G = { own: /too close (?:to|for their oil)|clearance/ };
  if (tx.length > 1) {
    yield ['every transformer moved together', d2 => { GRP.moveGroup(d2, tx, 1, 1); }, { by: tx, own: OIL }];
    yield ['every transformer turned together', d2 => { GRP.turnGroup(d2, tx); }, { by: tx, ...G }];
    yield ['every transformer deleted together', d2 => { GRP.removeGroup(d2, tx); }, { own: /neutral earthing/ }];
    yield ['every transformer copied together', d2 => { GRP.duplicateGroup(d2, tx, [30, 0]); }, { own: OIL }];
  }
  yield ['every switchyard moved together', d2 => { GRP.moveGroup(d2, ys, 4, 3); }, { own: OIL }];
  yield ['the whole site moved', d2 => { GRP.moveGroup(d2, every, 5, 4); }];
  yield ['the whole site turned', d2 => { GRP.turnGroup(d2, every); }];
  const kinds = new Set();
  for (const it of d.items) {
    const defn = DEFS[it.type];
    if (defn.route || kinds.has(it.type)) continue;
    kinds.add(it.type);
    const y = d.yards.find(v => v.id === it.yard) || d.yards[0], q = it.desig || it.type;
    yield [q + ': deleted', d2 => { E.removeAny(d2, it.id); }, { own: /neutral earthing/ }];
    yield [q + ': turned', d2 => { const o = It(d2, it.id); o.rot = (o.rot + 90) % 360; }, { by: [it.id], own: it.type === 'tx' ? /too close (?:to|for their oil)|clearance/ : OIL }];
    yield [q + ': moved', d2 => { const o = It(d2, it.id); o.x += 1; o.y += 1; }, { by: [it.id], own: OIL }];
    if (['road', 'trench', 'mast', 'fw', 'dg', 'bld'].includes(it.type)) continue;
    for (const [w, P] of params(defn, it.P, y ? figs(y) : classOf(132))) if (!/^(hv|lv) /.test(w)) yield [q + ': ' + w, d2 => {
      const o = It(d2, it.id), was = it.type === 'tx' ? E.txCabled(d2, o) : null;
      o.P = Object.assign({}, o.P, P); if (was) E.retermTx(d2, o, was);
    }, { own: /too low|clearance|too close (?:to|for their oil)/ }];
    if (it.type === 'tx') for (const mva of [10, 30, 60, 120, 250, 500]) yield [q + ': ' + mva + ' MVA', d2 => { const o = It(d2, it.id); o.P = Object.assign({}, o.P, { mva }); }, { own: OIL }];
    if (it.type === 'tx') for (const mva of [30, 250]) yield ['every transformer: ' + mva + ' MVA', d2 => { for (const o of d2.items) if (o.type === 'tx') o.P = Object.assign({}, o.P, { mva }); }, { own: OIL }];
  }
}
// Each option of a component, and each size a quarter up and a fifth down
function params(defn, P0, c) {
  const out = [], P = resolveParams(defn, P0, c);
  for (const p of defn.params) {
    if (p.text || ['state', 'earthA', 'earthB', 'phases'].includes(p.k) || (p.when && !p.when(P))) continue;
    if (p.opts) { for (const o of p.opts) if (o[0] !== P[p.k]) out.push([p.k + ' ' + o[0], { [p.k]: o[0] }]); }
    else if (p.unit === 'm' || p.k === 'oil' || p.k === 'radN') for (const f of [0.8, 1.25]) {
      const v = Math.min(p.max ?? 1e9, Math.max(p.min ?? 0, Math.round(P[p.k] * f / (p.step || 0.01)) * (p.step || 0.01)));
      if (Math.abs(v - P[p.k]) > 1e-6) out.push([p.k + ' ' + R2(v), { [p.k]: R2(v) }]);
    }
  }
  return out;
}

/* ---- The app's commit, without the app ---- */
const PLACE = new Set(['road-over', 'stands-on', 'in-bay']);
function commit(d0, S0, rules0, fn, o) {
  let d = clone(d0);
  try { fn(d); } catch (e) { return { refused: e.message }; }
  if (JSON.stringify(d) === JSON.stringify(d0)) return { refused: 'nothing changed' };
  let moved = null;
  if (refitMod) moved = refitMod.refit(d, d0, S0);
  if (JSON.stringify(d) === JSON.stringify(d0)) return { refused: 'nothing changed' };
  let S = layout(d);
  if (refitMod && refitMod.keepDiagonal(d, S0, S)) S = layout(d);
  const rules = ruleIssues(d, S);
  let nb = newBlocks(rules0, rules);
  if (o.place) nb = nb.filter(f => !PLACE.has(f.rule));
  if (moved && moved.size) nb = nb.filter(f => !(PLACE.has(f.rule) && f.ids.some(id => moved.has(id))));
  if (nb.length) return { refused: nb[0].title };
  return { d, S, rules };
}

/* ---- What the arrangement keeps ---- */
const last = bay => bay.eq.reduce((m, e) => Math.max(m, e.x), 0);
function standing(d, S) {
  const M = { stag: new Set(), gaps: new Map(), plant: new Map(), ner: new Map(), kiosk: new Map(), inc: new Map() };
  for (const [id, R] of Object.entries(S.els)) if (R.stag) M.stag.add(id);
  for (const y of d.yards) {
    if (isIndoor(y)) continue;
    const c = figs(y);
    for (const bay of y.bays) {
      const main = bay.eq.filter(e => !e.bus && !e.link).sort((a, b) => a.x - b.x);
      for (let i = 1; i < main.length; i++) M.gaps.set(main[i].id, [main[i].x - main[i - 1].x - gap(c, main[i - 1], main[i]), main[i].x - main[i - 1].x - (lenOf(c, main[i].type, main[i].P) + lenOf(c, main[i - 1].type, main[i - 1].P)) / 2]);
      const it = bay.feeds && d.items.find(i => i.id === bay.feeds.item);
      if (!it) continue;
      const B = S.bays.find(b => b.id === bay.id), R = S.items[it.id];
      const o = B.F.origin, dx = Math.cos(B.F.yaw), dy = Math.sin(B.F.yaw), l = p => [(p[0] - o[0]) * dx + (p[1] - o[1]) * dy, -(p[0] - o[0]) * dy + (p[1] - o[1]) * dx];
      const at = l([it.x, it.y]), near = Math.min(...itemFoot(R).map(p => l(p)[0]));
      const turn = (((it.rot - B.F.yaw * 180 / Math.PI - (bay.feeds.w === 'hv' || it.type !== 'tx' ? 180 : 0)) % 360) + 540) % 360 - 180;
      if (bay.feeds.w === 'hv' && at[0] > last(bay)) M.plant.set(it.id, { off: at[1], turn, room: near - last(bay), bay: bay.id });
      else if (bay.feeds.w === 'lv') M.inc.set(it.id, { off: at[1], turn, room: near - last(bay), bay: bay.id });
    }
  }
  for (const it of d.items) {
    if (it.type === 'tx' && it.ner) { const n = d.items.find(i => i.id === it.ner); if (n) M.ner.set(it.id, { far: gapBetween(itemFoot(S.items[n.id]), itemFoot(S.items[it.id])), hit: overlapArea(itemFoot(S.items[n.id]), itemFoot(S.items[it.id])) }); }
    if (it.type === 'kiosk' && it.bays && it.bays.length) {
      const f = findAny(d, it.bays[0]); if (!f || f.kind !== 'bay' || isIndoor(f.yard)) continue;
      // (from each breaker of its bay: a diameter has three kiosks)
      const B = S.bays.find(b => b.id === f.bay.id);
      M.kiosk.set(it.id, new Map(B.placed.filter(R => R.el.type === 'cb' || R.el.type === 'cbdt').map(R => { const o = B.F.toWorld([R.el.x, 0, 0]); return [R.el.id, Math.hypot(it.x - o[0], it.y - o[1])]; })));
    }
  }
  return M;
}
function broken(d0, S0, M0, err0, r, o) {
  const { d, S } = r, by = o.by || [], M = standing(d, S), out = [];
  const nm = id => { const f = findAny(d, id); return f ? (f.el ? f.bay.name + ' ' + f.el.desig : f.bay ? f.bay.name : f.item ? f.item.desig : id) : id; };
  for (const id of M0.stag) { const f = findAny(d, id); if (f && f.el.bus && f.el.type === 'ds' && !M.stag.has(id) && !by.includes(id) && !f.bay.eq.some(e => e !== f.el && e.type === 'ds' && e.bus === f.el.bus) && resolveParams(DEFS.ds, f.el.P, figs(f.yard)).variant !== 'pg' && !isEnd(f.bay) && !f.yard.bays.some(b => b !== f.bay && b.col === f.bay.col && E.backToBack(f.yard, b, f.bay.side))) out.push(['diagonal', nm(id) + ' fell back off the diagonal']); }
  for (const y of d.yards) if (!isIndoor(y)) for (const b of y.bays) for (const e of b.eq) if (e.type === 'ds' && e.bus && !e.link && !b.inline && !isEnd(b) && !M0.stag.has(e.id) && !findAny(d0, e.id) && !M.stag.has(e.id) && !S.els[e.id].defn.reachesBus(S.els[e.id].P)) out.push(['diagonal', nm(e.id) + ' is new and stands off the diagonal']);
  for (const [id, g] of M.gaps) { if (by.includes(id)) continue; const was = M0.gaps.get(id), f = findAny(d, id), main = f.bay.eq.filter(e => !e.bus && !e.link).sort((a, b) => a.x - b.x), prev = main[main.indexOf(f.el) - 1]; if (by.includes(prev.id)) continue; if (g[0] < -0.02 && !(was && g[0] >= was[0] - 0.02)) out.push(['spacing', nm(id) + ' is ' + R2(-g[0]) + ' m short of its clearance from ' + prev.desig + (g[1] < 0 ? ', and overlaps it' : '')]); }
  for (const [id, p] of M0.plant) {
    const q = M.plant.get(id), it = d.items.find(i => i.id === id);
    if (!it || by.includes(id) || !d.yards.some(y => y.bays.some(b => b.feeds && b.feeds.item === id && b.feeds.w === 'hv'))) continue;
    if (!q) { out.push(['plant', nm(id) + ' no longer stands past the end of its bay']); continue; }
    if (Math.abs(q.off - p.off) > 0.05 && !by.includes(q.bay)) out.push(['plant', nm(id) + ' is ' + R2(q.off - p.off) + ' m off its bay']);
    if (Math.abs(((q.turn - p.turn) + 540) % 360 - 180) > 0.5) out.push(['plant', nm(id) + ' is turned ' + Math.round(q.turn - p.turn) + '° from its bay']);
    if (q.room < Math.min(p.room, 2.4) - 0.05) out.push(['plant', nm(id) + ' is ' + R2(q.room) + ' m past the last piece of its bay (it was ' + R2(p.room) + ')']);
  }
  for (const [id, p] of M0.inc) {
    const q = M.inc.get(id);
    if (!q || by.includes(id) || by.includes(q.bay)) continue;
    if (Math.abs(q.off - p.off) > 0.6 && Math.abs(p.turn) < 1 && Math.abs(q.off) > Math.abs(p.off) + 0.6) out.push(['incomer', nm(q.bay) + ' is ' + R2(q.off) + ' m off ' + nm(id) + ' (it was ' + R2(p.off) + ')']);
    if (q.room < Math.min(p.room, 2.4) - 0.05) out.push(['incomer', nm(id) + ' is ' + R2(q.room) + ' m past the last piece of ' + nm(q.bay) + ' (it was ' + R2(p.room) + ')']);
  }
  // (one across a road from its transformer goes with the road)
  for (const [id, p] of M0.ner) { const q = M.ner.get(id); if (!q || by.includes(id) || by.includes(d.items.find(i => i.id === id).ner)) continue; if (q.hit > 0.01) out.push(['neutral', nm(id) + ' stands on its earthing resistor']); else if (q.far > p.far + (p.far > 5 ? 12 : 2)) out.push(['neutral', nm(id) + ' is ' + R2(q.far) + ' m from its earthing resistor (it was ' + R2(p.far) + ')']); }
  for (const [id, p] of M0.kiosk) { const now = M.kiosk.get(id), cb = [...p].sort((a, b) => a[1] - b[1])[0]; if (!now || !cb || by.includes(id) || !now.has(cb[0])) continue; const q = now.get(cb[0]); if (q > cb[1] + 3) out.push(['kiosk', nm(id) + ' is ' + R2(q) + ' m from its breaker (it was ' + R2(cb[1]) + ')']); }
  const had = new Set(rules0.map(f => f.rule + ':' + f.ids.slice().sort()));
  if (!r.rules.some(f => NOTED.has(f.rule) && !had.has(f.rule + ':' + f.ids.slice().sort()))) for (const c of errors(r)) if (!err0.has(c.key) && !(o.own && o.own.test(c.title))) out.push(['checks', c.title]);
  return out.filter(b => b[0] !== o.skip);
}
const errors = r => runChecks(r.S, r.d, r.rules).filter(c => c.sev === 'error').map(c => ({ key: c.o + '|' + c.title, title: c.title + ': ' + c.text.slice(0, 110) }));

/* ---- One template ---- */
const id = names[0], d0 = normalise(T[id].design);
const S0 = layout(d0), rules0 = ruleIssues(d0, S0), M0 = standing(d0, S0), err0 = new Set(errors({ d: d0, S: S0, rules: rules0 }).map(c => c.key));
let n = 0, refused = 0, failed = 0, at = -1;
const [share, shares] = process.env.MIDEDIT_ONE.split('/').map(Number);
const tally = {};
for (const [label, fn, o = {}] of edits(d0)) {
  if (only && !label.includes(only)) continue;
  at++;
  if ((at + PART) % EVERY || Math.floor((at + PART) / EVERY) % shares !== share) continue;
  const r = commit(d0, S0, rules0, fn, o);
  if (r.refused) { refused++; if (opt('--refused')) console.log('  - ' + label + ': ' + r.refused); continue; }
  n++;
  const bad = broken(d0, S0, M0, err0, r, o);
  if (!bad.length) continue;
  failed++;
  for (const k of new Set(bad.map(b => b[0]))) tally[k] = (tally[k] || 0) + 1;
  if (opt('--list')) { console.log('  ' + id + '  ' + label); for (const b of bad.slice(0, 6)) console.log('      ' + b[0] + ': ' + b[1]); if (bad.length > 6) console.log('      and ' + (bad.length - 6) + ' more'); }
}
console.log(JSON.stringify({ n, refused, failed, tally }));
