/* What a designer may set by hand, held to its word: pins and what the neighbours of a change do,
   typed voltages and standards, bays of their own width, joins, plant off the grid, manual
   conductors and what is drawn on the sheets. No browser.

     node substation-designer/_audit/freedom.mjs [a part, or part of a case's name] [--verbose]

   Exit code 1 on any failed case. */

import fs from 'node:fs';
import { layout } from '../builder/js/layout.js';
import { runChecks } from '../builder/js/checks.js';
import { ruleIssues } from '../builder/js/rules.js';
import * as M from '../builder/js/model.js';
import * as E from '../builder/js/edit.js';
import { refit } from '../builder/js/refit.js';
import { arrange } from '../builder/js/arrange.js';
import { draw, viewsOf, viewShapes, sheetOf, stdNotes } from '../builder/js/sheet.js';
import * as K from '../builder/js/marks.js';
import * as SH from '../builder/js/sheetset.js';
import { dxf } from '../builder/js/dxf.js';
import { pinBreaks } from '../builder/js/pins.js';
import * as C from '../builder/js/classes.js';
import * as STD from '../builder/js/standards.js';
import { generate, QB_DEFAULTS } from '../builder/js/generator.js';
import { liveWires } from '../builder/js/sldjoin.js';
import { limited, DEFS } from '../builder/js/library.js';
import * as CN from '../builder/js/conductors.js';
import { CONN_KINDS, CONN_GROUPS, inTrench } from '../builder/js/parts/connection.js';
import { trenchWith } from '../builder/js/cableway.js';
import { schedule } from '../builder/js/schedule.js';
import * as SA from '../builder/js/standalone.js';
import * as GRP from '../builder/js/group.js';
import { designations } from '../builder/js/names.js';
import { fixesOf } from '../builder/js/fixes.js';
import * as SL from '../builder/js/sldedit.js';
import * as NET from '../builder/js/net.js';
import { isSecurity } from '../builder/js/perimeter.js';
import { brownfield, checked } from './brownfield.mjs';

const args = process.argv.slice(2), verbose = args.includes('--verbose'), only = args.find(a => !a.startsWith('--')) || '';
const T = JSON.parse(fs.readFileSync(new URL('../builder/templates.json', import.meta.url)));
const gen = id => M.normalise(JSON.parse(JSON.stringify(T[id].design)));
const again = d => M.normalise(JSON.parse(JSON.stringify(d)));
let n = 0, bad = 0;
const PARTS = ['pins', 'standard', 'bays', 'conductors', 'points', 'ends', 'arrangements', 'ground', 'sheets', 'cad', 'drawn'];   // (named alone, that part runs alone)
let cur = '';
const ok = (name, pass, detail) => { if (only && cur !== only && !name.includes(only)) return; n++; if (!pass) { bad++; console.log('FAIL  ' + name + (detail != null ? '\n        ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); } else if (verbose) console.log('ok    ' + name); };
const part = (name, fn) => { cur = name; if (PARTS.includes(only) && only !== name) return; try { fn(); } catch (e) { ok(name, false, String(e && e.stack || e)); } };

// Where everything stands on the designer's grid: id -> [E, N]
const spots = d => {
  const S = layout(d), g = M.gridOf(d), at = new Map(), f = p => [p[0] + g[0], p[1] + g[1]].map(v => Math.round(v * 100) / 100);
  for (const i of d.items) at.set(i.id, f([i.x, i.y]));
  for (const [id, R] of Object.entries(S.els)) at.set(id, f(R.F.toWorld([R.el.x, 0, 0])));
  return at;
};
const moved = (a, b) => [...a].filter(([id, p]) => b.has(id) && Math.hypot(p[0] - b.get(id)[0], p[1] - b.get(id)[1]) > 0.011).map(v => v[0]);
// A change made as the app makes it (app.js commit): the edit, then its neighbours, then the pins
function commit(d, fn, stay = !!d.nb) {
  const was = M.clone(d), S0 = layout(was);
  fn(d);
  refit(d, was, S0, true, { stay });
  return pinBreaks(was, S0, d, layout(d));
}
const commitId = (d, fn) => { let id = null; commit(d, q => { id = fn(q); }); return id; };
// Whether a stand-alone group keeps its distances to a yard's bays through a change
const near2 = (d, y, g) => { const f = q => { const S = layout(q), p = SA.midFree(y, g).p; return S.bays.filter(b => b.yardId === y.id && !b.bay.free).slice(0, 4).map(b => Math.hypot(b.F.origin[0] - p[0], b.F.origin[1] - p[1])); }, a = f(d); return q => f(q).every((v, i) => Math.abs(v - a[i]) < 0.05); };
const worldU = (d, it) => { const y = d.yards[0], r = y.rot * Math.PI / 180; return (it.x - y.x) * Math.cos(r) + (it.y - y.y) * Math.sin(r); };
const bayOf = (d, kind, k = 0, y = 0) => d.yards[y].bays.filter(b => b.kind === kind)[k];

/* ---- 4. Pins and neighbours ------------------------------------------------------------------ */
// A yard drawn by hand, bay by bay
const site = (kv, scheme, kinds, W = 260, D = 420) => {
  const d = M.bareDesign(); d.site.W = W; d.site.D = D;
  const id = E.addYard(d, kv, [60, 90]), y = d.yards.find(v => v.id === id); E.setScheme(d, y, scheme);
  if (!y.buses.length) E.addBus(d, y.id);
  for (const q of kinds) commit(d, w => E.addBay(w, y.id, q, {}));
  return again(d);
};

part('pins', () => {
  const wide = d => { d.yards[0].fig.W = 14; d.yards[0].fig.p = 3.2; };
  const a = gen('zone132'), a0 = spots(a); commit(a, wide);
  const b = gen('zone132'); b.nb = 'never'; commit(b, wide);
  const c = gen('zone132'); c.nb = 'never'; commit(c, d => { d.items.find(i => i.type === 'tx').x += 5; });
  const free = moved(a0, spots(a)).length, kept = moved(a0, spots(b));
  ok('neighbours never move: only the bays that were widened go', kept.length < free / 2 && kept.every(id => M.findAny(b, id).kind === 'el'), [free, kept.length]);
  ok('neighbours never move: a transformer moved by hand moves nothing else', moved(a0, spots(c)).length === 1, moved(a0, spots(c)));
  // A gantry put into a transformer bay: the transformer moves out for it, unless it stands there already
  const add = d => E.addEquipment(d, bayOf(d, 'tx').id, 'gantry'), tx = d => d.items.find(i => i.type === 'tx');
  const e = gen('zone132'), r1 = commit(e, add), e1 = moved(a0, spots(e));
  const f = gen('zone132'); tx(f).pin = true; const r2 = commit(f, add), f1 = moved(a0, spots(f));
  const g = gen('zone132'); tx(g).st = 'ex'; commit(g, add); const g1 = moved(a0, spots(g));
  ok('a gantry in a transformer bay moves its transformer out', !r1.length && e1.includes(tx(e).id), e1.length);
  ok('a pinned transformer stays, and so does an existing one', !r2.length && !f1.includes(tx(f).id) && !g1.includes(tx(g).id), [r2, f1.length, g1.length]);
  // Every kind of thing pinned, moved by the edit itself: told of, by how much
  const by = (pin, edit) => { const d = gen('zone132'); pin(d).pin = true; return commit(d, edit); };
  const near = (r, m) => r.length === 1 && Math.abs(r[0].by - m) < 0.02;
  ok('a pinned item is not moved', near(by(tx, d => { tx(d).x += 2; }), 2));
  ok('a pinned bay is not moved along its busbars', by(d => bayOf(d, 'line'), d => { bayOf(d, 'line').col = 9; }).length === 1 && by(d => bayOf(d, 'line'), d => E.moveBay(d, bayOf(d, 'line').id, bayOf(d, 'tx').col, -1)).length === 1);
  ok('a pinned piece of equipment is not moved along its bay', near(by(d => bayOf(d, 'line').eq.find(q => q.type === 'cb'), d => { bayOf(d, 'line').eq.find(q => q.type === 'cb').x += 1; }), 1));
  ok('a pinned switchyard is not moved, nor turned', near(by(d => d.yards[0], d => { d.yards[0].y += 3; }), 3) && by(d => d.yards[0], d => { d.yards[0].rot = 90; }).length === 1);
  const road = d => d.items.find(i => i.type === 'road');
  ok('a pinned road is not moved', by(road, d => { road(d).y += 1; }).length === 1);
  ok('a pinned thing is not taken away', by(tx, d => { d.items.splice(d.items.indexOf(tx(d)), 1); })[0].by === null);
  ok('taking the pin off lets it go', !by(tx, d => { delete tx(d).pin; tx(d).x += 2; }).length);
  // Land that grows to the west moves the site's own origin, and nothing on the designer's grid
  const h = gen('zone132'), h0 = spots(h); for (const i of h.items) if (!isSecurity(i)) i.pin = true;   // (a fence that is pinned holds the land)
  const r3 = commit(h, d => { E.addItem(d, 'mast', -30, 20, { noCheck: true }); });
  const stood = moved(h0, spots(h)).filter(id => !isSecurity(h.items.find(i => i.id === id) || {}));   // (but the fence, and what lights and watches it)
  ok('land grown to the west moves nothing on the grid', !r3.length && h.site.e0 < 0 && !stood.length, [r3, h.site.e0, stood]);
  // Arrange works round what is pinned
  const k = gen('zone132'); for (const i of k.items) i.pin = true; for (const y of k.yards) y.pin = true;
  const k0 = spots(k); k.arr = { fresh: true, np: [...k.yards, ...k.items].map(v => v.id), nw: [] };
  arrange(k); ok('Arrange leaves what is pinned', !moved(k0, spots(k)).length, moved(k0, spots(k)).length);
  ok('pins and the neighbours setting are kept in the file', (() => { const d = gen('zone132'); d.nb = 'ask'; d.yards[0].pin = true; bayOf(d, 'line').pin = true; const q = M.normalise(JSON.parse(JSON.stringify(d))); return q.nb === 'ask' && q.yards[0].pin && bayOf(q, 'line').pin; })());
});

/* ---- 5. Typed voltage, insulation and clearances, and named standards ------------------------- */
const found = (d, S = layout(d)) => { const r = ruleIssues(d, S); return runChecks(S, d, r); };
const errs = d => found(d).filter(f => f.sev === 'error');
part('standard', () => {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const [kv, Um, LI, SI] of [[70, 72.5, 325, 0], [138, 145, 650, 0], [230, 245, 1050, 0], [345, 362, 1175, 950], [380, 420, 1425, 1050], [6.6, 7.2, 60, 0], [765, 800, 2100, 1550]]) {
    const d = M.normalise({ yards: [{ id: 'y1', kv, buses: [], bays: [] }] }), y = d.yards[0];
    ok('a file with ' + kv + ' kV opens as ' + kv + ' kV', same([y.kv, y.Um, y.LI, y.SI], [kv, Um, LI, SI]), [y.kv, y.Um, y.LI, y.SI]);
  }
  for (const c of C.CLASSES) ok('the ' + c.kv + ' kV class keeps its own Um', C.umFor(c.kv) === c.Um && C.classOf(c.kv) === c, [C.umFor(c.kv), c.Um]);
  ok('a level between two rows of the table takes N between theirs', C.clearanceN(145, 600, 0).pe === 1200 && C.clearanceN(420, 1425, 1000).pe === 3150, [C.clearanceN(145, 600, 0).pe, C.clearanceN(420, 1425, 1000).pe]);
  const y = Object.assign({}, C.classOf(132), { clr: { basis: 'iec', N: 1500, base: 2400, H: 3900, ref: 'Utility standard' } }), sf = C.safety(y);
  ok('typed clearances go before the basis, and the others follow N', same([sf.N, sf.Npp, sf.H, sf.base, sf.E, sf.C, sf.T], [1500, 1300, 3900, 2400, 3000, 2500, 1600]) && sf.ref === 'Utility standard, else IEC 61936-1', sf);
  // A clearance typed higher than the design has is told of, by the source it was given
  const d = gen('zone132'); d.yards[0].clr = { basis: 'iec', H: 9000, ref: 'Utility standard' };
  const low = found(d).filter(f => f.code === 'live-low');
  ok('the checks use a typed clearance and cite its source', low.length > 5 && low.every(f => f.ref === 'Utility standard'), low.slice(0, 1));
  // A named standard: read off one yard, given to another, kept in the file
  const e = gen('zone132'); Object.assign(e.yards[0], { kv: 138, Um: 145, clr: { basis: 'au', N: 1400 }, fig: { W: 13, p: 3.2 }, kinds: { tx: { W: 16 } } });
  const s = STD.readStandard(e.yards[0], 'Utility 138'), f = gen('zone132'); STD.applyStandard(f, f.yards[0], s);
  const g = M.normalise(JSON.parse(JSON.stringify(f)));
  ok('a standard given to a switchyard sets all of its figures', STD.follows(f.yards[0], s) && f.yards[0].kv === 138 && f.yards[0].kinds.tx.W === 16, f.yards[0].fig);
  ok('a file carries the standards it uses', g.stds.length === 1 && g.yards[0].std === 'Utility 138' && STD.follows(g.yards[0], g.stds[0]), g.stds);
  g.yards[0].LI = 550; ok('a figure changed after it no longer follows its standard', !STD.follows(g.yards[0], g.stds[0]));
  // A figure past what can be drawn is told of, never cut in silence
  const h = gen('zone132'), cb = h.yards[0].bays.flatMap(b => b.eq).find(q => q.type === 'cb'); cb.P = Object.assign({}, cb.P, { Ir: 20000, supH: 0.1 });
  ok('a figure in a file past its limits is a finding', found(h).filter(v => v.code === 'limited' && v.o === cb.id).length === 2);
  ok('an 8,000 A breaker and a 1.2 m support are drawn as typed', !limited(DEFS.cb, { Ir: 8000, supH: 1.2 }).length);
  const T0 = T.zone132.options;
  for (const [kv, lv] of [[70, 20], [138, 13.8], [115, 22]]) { const q = generate({ ...T0, kv, lv, lvMode: 'indoor' }); ok('Quick start lays out ' + kv + '/' + lv + ' kV', q && !errs(M.normalise(JSON.parse(JSON.stringify(q)))).length); }
});

/* ---- 6. Bays of their own width and phase spacing --------------------------------------------- */
part('bays', () => {
  const Y = d => d.yards[0], grid = d => M.colGrid(Y(d)), xs = d => { const S = layout(d); return new Map(S.bays.filter(b => b.yardId === Y(d).id && !b.bay.inline).map(b => [b.id, b.F])); };
  const cols = d => [...new Set(Y(d).bays.filter(b => !b.inline).map(b => b.col))].sort((a, b) => a - b);
  // One bay wider: its column, the grid's edges, the bays past it, the busbars and the transformer
  const a = gen('zone132'), t = bayOf(a, 'tx'), W = Y(a).fig.W, a0 = spots(a), f0 = xs(a);
  commit(a, () => { t.W = 18; t.p = 4; });
  const G = grid(a), f1 = xs(a), S = layout(a);
  ok('a wider bay widens its own column alone', G.w(t.col) === 18 && cols(a).filter(i => i !== t.col).every(i => G.w(i) === W), cols(a).map(G.w));
  ok('it is drawn at its own width and phase spacing', f1.get(t.id).W === 18 && Math.abs(f1.get(t.id).ph[2] - 4) < 1e-9 && Math.abs(f0.get(t.id).ph[2] - 4) > 0.5);
  ok('its neighbours on both sides of the busbars keep theirs', Y(a).bays.filter(b => !b.inline && b !== t).every(b => Math.abs(f1.get(b.id).ph[2] - f0.get(b.id).ph[2]) < 1e-9));
  ok('the busbars reach over every column', S.yards[0].buses.every(b => Math.abs(b.u1 - b.u0 - G.edge(Math.max(...cols(a)) + 1) + G.edge(Math.min(...cols(a)))) < 3));
  ok('its transformer stands on its centre line', (() => { const it = a.items.find(i => i.id === t.feeds.item); return Math.abs(worldU(a, it) - G.mid(t.col)) < 0.05; })());
  ok('it breaks no clearance', !errs(a).length, errs(a).slice(0, 3).map(f => f.title));
  // The structure grid's dimensions say each width
  const svg = draw(S, a, 'plan').svg || draw(S, a, 'plan'), dims = [...svg.matchAll(/>(\d+(?:[.,]\d+)?)</g)].map(m => +m[1].replace(',', '.'));
  ok('the plan dimensions each column as it is', dims.includes(18) && dims.includes(W), dims.slice(0, 40));
  // By kind of bay, and a bay's own over it
  const b = gen('zone132'); commit(b, d => { Y(d).kinds = { tx: { W: 16, p: 3.5 } }; bayOf(d, 'tx', 1).W = 17; });
  ok('a kind of bay has a width of its own, and one bay over it', M.bayFigs(Y(b), bayOf(b, 'tx')).W === 16 && M.bayFigs(Y(b), bayOf(b, 'tx')).p === 3.5 && M.bayFigs(Y(b), bayOf(b, 'tx', 1)).W === 17);
  const kept = M.normalise(JSON.parse(JSON.stringify(b)));
  ok('both are kept in the file', Y(kept).kinds.tx.W === 16 && bayOf(kept, 'tx', 1).W === 17);
  // A pinned or an existing bay keeps its width and its place as the switchyard's figures change
  for (const [how, mark] of [['pinned', b => { b.pin = true; }], ['existing', b => { b.st = 'ex'; }]]) for (const w of [15, 10.5]) {
    const d = gen('zone132'), l = bayOf(d, 'line', 1), at = spots(d); mark(l);
    const p0 = xs(d).get(l.id).origin, br = commit(d, () => { Y(d).fig.W = w; }), g1 = M.gridOf(d), p1 = xs(d).get(l.id).origin;
    ok('a ' + how + ' bay keeps its width and place as the others go to ' + w + ' m', !br.length && M.bayFigs(Y(d), l).W === W && Math.hypot(p1[0] + g1[0] - p0[0], p1[1] + g1[1] - p0[1]) < 0.02 && grid(d).w(cols(d)[0]) === w, [br, M.bayFigs(Y(d), l).W, p0, p1, g1]);
    ok('the others moved about the ' + how + ' bay', moved(at, spots(d)).length > 5);
  }
  // A bay put in before a pinned one: the pinned one stays, those before it go back
  const e = gen('zone132'), l = bayOf(e, 'line', 1); l.pin = true;
  const r = commit(e, d => { const n = E.addBay(d, Y(d).id, 'line', { insert: l.col, side: l.side }); return n; });
  ok('a bay put in before a pinned one leaves it where it stands', !r.length, r);
});

/* ---- 10. Conductors run by hand -------------------------------------------------------------- */
part('conductors', () => {
  const found = (d, S, code) => runChecks(S, d, ruleIssues(d, S)).filter(c => c.code === code || c.rule === code);
  const byName = (d, name) => d.yards[0].bays.find(b => b.name === name), el = (b, desig) => b.eq.find(e => e.desig === desig).id;
  // What a component's connection points are, and what each takes
  {
    const d = gen('sec132'), S = layout(d), P = CN.points(S), b = byName(d, 'Line 1'), tx = d.items.find(i => i.type === 'tx');
    ok('conductors: a breaker has a point each side, for bare conductors at its voltage', ['a', 'b'].every(t => P.some(p => p.o === el(b, 'Q0') && p.t === t && p.takes.join() === 'cond,tube' && p.kv === 132 && p.ph.length === 3)));
    ok('conductors: a transformer has its windings, its neutral and its base', ['hv', 'lv', 'n', 'base'].every(t => P.some(p => p.o === tx.id && p.t === t)), P.filter(p => p.o === tx.id).map(p => p.t).join());
    ok('conductors: a cabled winding takes a cable, at its own voltage', P.some(p => p.o === tx.id && p.t === 'lv' && p.takes.join() === 'cable' && p.kv === 33));
    ok('conductors: a gantry peak takes a shield wire', P.some(p => p.t === 'peak0' && p.takes.join() === 'ew'));
    ok('conductors: every point has a name and stands somewhere', P.every(p => p.label && p.p.every(isFinite)));
  }
  // Two points joined, and routed
  {
    const d = gen('sec132'), S0 = layout(d), y = d.yards[0], b = byName(d, 'Transformer 1'), tx = d.items.find(i => i.type === 'tx'), H = S0.yards[0].sf.H / 1000;
    const last = b.eq.reduce((m, e) => e.x > m.x ? e : m);
    delete b.feeds;
    const said0 = CN.syncFeeds(d), S1 = layout(d), w = CN.addWire(d, CN.pointOf(S1, { o: last.id, t: last.type === 'sa' ? 't' : 'b' }), CN.pointOf(S1, { o: tx.id, t: 'hv' })), said = CN.syncFeeds(d);
    ok('conductors: from a bay to a winding, the bay feeds it', !said0 && /Connected/.test(said || '') && b.feeds && b.feeds.item === tx.id && b.feeds.by === w.id, JSON.stringify(b.feeds));
    const S = layout(d), R = S.wires[w.id];
    ok('conductors: each phase starts and ends on its own terminal', R.paths.length === 3 && R.paths.every(p => Math.hypot(p[0][0] - R.route[0][0], p[0][1] - R.route[0][1]) < 4 && R.ends[1].ph.some(q => Math.hypot(q[0] - p.at(-1)[0], q[1] - p.at(-1)[1], q[2] - p.at(-1)[2]) < 0.01)));
    ok('conductors: the tool\u2019s own route keeps every clearance there', !R.bad && !found(d, S, 'wire').length && !found(d, S, 'height').some(f => f.o === w.id), R.bad);
    ok('conductors: the bay draws none of its own to the winding as well', !CN.runsOf(S, b.id).some(r => r.key.endsWith('.hv')));
    CN.dropWires(d, v => v.id === w.id); CN.syncFeeds(d);
    ok('conductors: taken away, the bay feeds nothing', !b.feeds && !d.wires);
  }
  // Bends of the designer's own, kept through a save and as what it is on moves
  {
    const d = gen('sec132'), S0 = layout(d), b = byName(d, 'Line 1'), key = CN.runsOf(S0, b.id).find(r => r.key === el(b, 'Q0') + '.b>' + el(b, 'T1') + '.a').key, w = CN.runByHand(d, S0, b.id, key);
    w.pts = [[2, 1.5, 6.2]];
    const e = M.normalise(JSON.parse(JSON.stringify(d))), S = layout(e), R = S.wires[w.id];
    ok('conductors: one of a bay\u2019s own taken over, run by hand in its place', !!R && CN.runsOf(S, b.id).find(r => r.key === key).off === true && !found(e, S, 'conn-open').length);
    ok('conductors: its bend stands where it was put, at the height given', !R.auto && R.bends.length === 1 && Math.abs(R.bends[0][2] - 6.2) < 1e-6);
    const q0 = byName(e, 'Line 1').eq.find(v => v.desig === 'Q0'), at0 = R.route[0].slice(); q0.x += 0.5;
    const R2 = layout(e).wires[w.id];
    ok('conductors: an end stays on its terminal as it moves', Math.abs(Math.hypot(R2.route[0][0] - at0[0], R2.route[0][1] - at0[1]) - 0.5) < 0.01 && Math.hypot(R2.bends[0][0] - R.bends[0][0], R2.bends[0][1] - R.bends[0][1]) < 1e-6);
    const S2 = layout(e); E.removeAny(e, q0.id); CN.letGoWires(e, S2);
    ok('conductors: what it was on gone, the end stays there loose', !e.wires[0].a.o && !!e.wires[0].a.at && found(e, layout(e), 'conn-loose').length === 1);
    const f = gen('sec132'), S3 = layout(f), k3 = byName(f, 'Line 1'); E.removeAny(f, k3.id + '~' + key.replace(/e\d+/g, v => v));
    ok('conductors: one taken out and not replaced is told of', found(f, layout(f), 'conn-open').length === 1, S3 && JSON.stringify(k3.runs));
    k3.runs = { [key]: { d: 45, n: 2, spec: 'AAC 850' } };
    const g = M.normalise(JSON.parse(JSON.stringify(f))), r = CN.runsOf(layout(g), k3.id).find(v => v.key === key);
    ok('conductors: a bay\u2019s own takes a size and a make of its own', r.d === 45 && r.n === 2 && schedule(layout(g), g).some(v => /AAC 850, Ø45 mm, 2 a phase/.test(v.spec)));
  }
  // What a point expects, and the phases
  {
    const d = gen('sec132'), S = layout(d), b1 = byName(d, 'Line 1'), b2 = byName(d, 'Line 2'), tx = d.items.find(i => i.type === 'tx'), at = (o, t) => CN.pointOf(S, { o, t });
    const kv = CN.addWire(d, at(el(b1, 'G1'), 't'), at(tx.id, 'lv'), { kind: 'cond' }), rev = CN.addWire(d, at(el(b1, 'G1'), 't'), at(el(b2, 'G1'), 't'));
    kv.P.kind = 'cond';
    let L = layout(d);
    ok('conductors: two voltages joined is an error', found(d, L, 'conn-kv').length === 1);
    ok('conductors: a kind a point does not take is told of', found(d, L, 'conn-type').length >= 1);
    ok('conductors: ends in opposite phase order are told of', found(d, L, 'conn-phase').some(f => f.o === rev.id));
    rev.P.ord = 'keep'; L = layout(d);
    ok('conductors: crossed over, L1 is on L1', !found(d, L, 'conn-phase').some(f => f.o === rev.id) && [0, 1, 2].every(k => Math.hypot(...L.wires[rev.id].paths[k].at(-1).map((v, i) => v - L.wires[rev.id].ends[1].ph[k][i])) < 0.01));
    ok('conductors: the kind follows the points', CN.kindFor(at(el(b1, 'G1'), 'peak0'), at(el(b2, 'G1'), 'peak0'), 'cond') === 'ew' && CN.kindFor(at(tx.id, 'lv'), null, 'cond') === 'cable');
  }
  // A tie between two bays' disconnectors, whose terminals lie along it: clear as the tool runs it,
  // and as clear with a bend pulled out of it, L1 on L1 and at the height it had. And one to a busbar
  {
    const d = gen('zone132'), S = layout(d), b1 = byName(d, 'Line 1'), b2 = byName(d, 'Line 2'), at = (b, n, t) => CN.pointOf(S, { o: el(b, n), t }), errs = (d, S) => runChecks(S, d, ruleIssues(d, S)).filter(c => c.sev === 'error').map(c => c.title), was = errs(d, S).length;
    const w = CN.addWire(d, at(b1, 'Q9', 'a'), at(b2, 'Q9', 'a')), L = layout(d), z = L.wires[w.id].z;
    ok('conductors: a tie between two bays finds a clear way', L.wires[w.id].bad === 0 && errs(d, L).length === was, L.wires[w.id].bad);
    for (const dy of [-2, 1, 3]) {
      w.pts = [[0, 0, z], [w.b && (CN.pointOf(S, w.b).p[0] - w.x) / 2, dy, z], [CN.pointOf(S, w.b).p[0] - w.x, 0, z]];
      const B = layout(d);
      ok('conductors: bent by ' + dy + ' m it keeps its phases, its height and its clearances', !B.wires[w.id].flip && B.wires[w.id].z === z && errs(d, B).length === was, errs(d, B));
    }
  }
  // With the rest of the design
  {
    const d = gen('sec132'), S = layout(d), b1 = byName(d, 'Line 1'), b2 = byName(d, 'Line 2'), at = (o, t) => CN.pointOf(S, { o, t });
    const ew = CN.addWire(d, at(el(b1, 'G1'), 'peak1'), at(el(b2, 'G1'), 'peak1')), bld = d.items.find(i => i.type === 'bld'), ct = CN.addWire(d, at(el(b1, 'Q0'), 'base'), CN.pointOf(S, { o: bld.id, t: 'base' }), { kind: 'ctrl' });
    let L = layout(d); ruleIssues(d, L);
    ok('conductors: a control cable takes the trenches and is counted in them', ct.P.kind === 'ctrl' && L.wires[ct.id].via.length > 0 && L.cables.list.some(c => c.why === ct.desig), L.wires[ct.id].via);
    ok('conductors: a shield wire hangs from peak to peak', L.wires[ew.id].P.kind === 'ew' && L.wires[ew.id].paths.length === 1);
    const inb = CN.runByHand(d, S, b1.id, CN.runsOf(S, b1.id).find(r => /\.b>\w+\.a$/.test(r.key)).key), n = d.wires.length;
    const id = E.duplicateBay(d, b1.id), nb = M.findAny(d, id).bay;
    ok('conductors: a copied bay has its own copy of the ones inside it', d.wires.length === n + 1 && nb.eq.some(e => e.id === d.wires.at(-1).a.o) && Object.keys(nb.runs || {}).every(k => k.match(/\be\d+/g).every(q => nb.eq.some(e => e.id === q))), JSON.stringify(nb.runs));
    inb.pts = [[1, 1]];
    const p0 = [inb.x + M.gridOf(d)[0], inb.y + M.gridOf(d)[1]], tx = d.items.find(i => i.type === 'tx'); tx.x = -20;
    E.fitLand(d, layout(d), { x0: -30, y0: -30, x1: d.site.W, y1: d.site.D });
    ok('conductors: land that grows to the west moves none of them', Math.hypot(inb.x + M.gridOf(d)[0] - p0[0], inb.y + M.gridOf(d)[1] - p0[1]) < 0.02);
    const svg = draw(layout(d), d, 'plan', { print: true }).svg, R = schedule(layout(d), d);
    ok('conductors: drawn on the plan by name, and in the schedule', svg.replace(/<[^>]+>/g, ' ').includes(ew.desig) && R.some(r => r.item === 'Shield wire' && r.desig === ew.desig && r.qty > 5));
    ok('conductors: in the DXF as well', /LINE/.test(dxf(layout(d), d, 'plan')));
  }
});

/* ---- 8. Busbar arrangements, and joins on the single line diagram ------------------------------ */
part('arrangements', () => {
  const find = (d, S = layout(d)) => runChecks(S, d, ruleIssues(d, S)), has = (l, code) => l.filter(c => c.code === code || c.rule === code);
  const sldOf = d => draw(layout(d), d, 'sld').svg;
  // The conductors that carry the circuit, each on the diagram: as a line of its own or in the bay
  const shown = (d, g) => liveWires(d).filter(w => !g.includes('data-o="' + w.id + '"')).map(w => w.desig);
  // The schemes with two breakers or a ring, laid out whole
  for (const [nm, o] of [['a double breaker at 400 kV', { kv: 400, scheme: 'dbrk', lines: 3, txs: 2, mva: 300 }], ['a ring of four', { kv: 220, scheme: 'ring', lines: 2, txs: 2, mva: 160 }], ['a ring of six', { kv: 220, scheme: 'ring', lines: 4, txs: 2, mva: 160 }], ['a ring at 132 kV', { kv: 132, scheme: 'ring', lines: 2, txs: 1, mva: 60 }]]) {
    const r = generate(Object.assign({}, QB_DEFAULTS, { lvMode: 'none' }, o)), d = r && again(r), l = d ? find(d).filter(c => c.sev === 'error') : [];
    ok('arrangements: ' + nm + ' is laid out with no error', !!d && !l.length, l.slice(0, 4).map(c => c.title));
    if (!d) continue;
    const y = d.yards[0], cb = y.bays.flatMap(b => b.eq).filter(e => e.type === 'cb' || e.type === 'cbdt').length, n = o.lines + o.txs;
    ok('arrangements: ' + nm + ' has its breakers', cb === (o.scheme === 'dbrk' ? 2 * n : Math.max(n, 4)) || o.scheme === 'ring' && cb >= n, [cb, n]);
  }
  // By hand, bay by bay, in every scheme: nothing refused, and every bay on the diagram
  for (const scheme of Object.keys(M.SCHEMES)) {
    const d = M.bareDesign(); d.site.W = 260; d.site.D = 220;
    const y = M.newYard(d, 132, { scheme, x: 90, y: 100 }); d.yards.push(y);
    if (!y.buses.length) E.addBus(d, y.id);
    for (const k of ['line', 'tx', 'line', 'cable']) E.addBay(d, y, k);
    const e = again(d), g = sldOf(e), l = has(find(e), 'no-tie');
    ok('arrangements: ' + scheme + ' drawn by hand', e.yards[0].bays.every(b => g.includes('data-o="' + b.id + '"')) && !/NaN|undefined/.test(g), e.yards[0].bays.map(b => b.name));
    ok('arrangements: ' + scheme + (scheme === 'own' ? ' ties a bay to nothing' : ' ties its bays'), scheme === 'own' ? l.length === e.yards[0].bays.length : !l.length, l.map(c => c.title));
  }
  // An arrangement of the designer's own: two busbars, bays joined by hand to one, to the other, across them, to one another
  {
    const d = M.bareDesign(); d.site.W = 180; d.site.D = 150;
    const y = M.newYard(d, 132, { scheme: 'own', x: 60, y: 60 }); y.buses = [{ id: 'u1', name: 'Bus 1', s: 0 }, { id: 'u2', name: 'Bus 2', s: 30 }]; d.yards.push(y);
    for (const k of ['line', 'line', 'tx', 'coupler']) E.addBay(d, y, k);
    const first = i => y.bays[i].eq[0].id, last = i => y.bays[i].eq.at(-1).id;
    const join = (a, b) => { const S = layout(d), A = CN.pointOf(S, a); let B = CN.pointOf(S, b); if (B.t === 'u') B = CN.pointOf(S, { o: B.o, t: 'u', u: CN.alongBus(B.bus, A.p).u }); return CN.addWire(d, A, B); };
    join({ o: first(0), t: 'a' }, { o: 'u1', t: 'u', u: 0 });
    ok('arrangements: a bay joined by hand to a busbar is tied to it', [...CN.busesOf(d, y.bays[0])].join() === 'u1' && has(find(d), 'no-tie').length === 3, has(find(d), 'no-tie').map(c => c.title));
    join({ o: first(1), t: 'a' }, { o: first(0), t: 'a' });
    ok('arrangements: and one joined to that bay, through it', [...CN.busesOf(d, y.bays[1])].join() === 'u1' && !CN.busesOf(d, y.bays[1], false).size);
    join({ o: first(2), t: 'a' }, { o: 'u2', t: 'u', u: 0 }); join({ o: first(3), t: 'a' }, { o: 'u1', t: 'u', u: 0 });
    ok('arrangements: a coupler joined to one busbar is told of', has(find(d), 'coupler-one-bus').length === 1);
    join({ o: last(3), t: 'b' }, { o: 'u2', t: 'u', u: 0 });
    ok('arrangements: joined to both, it is a coupler', !has(find(d), 'coupler-one-bus').length && !has(find(d), 'no-tie').length);
    ok('arrangements: every join shows on the diagram', !shown(d, sldOf(d)).length, shown(d, sldOf(d)));
  }
  // Any two points of a substation joined, a dozen at a time: every join is on the diagram, in good time
  const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(20261);
  for (const id of Object.keys(T)) {
    const d = gen(id), S = layout(d), P = CN.points(S).filter(p => ['a', 'b', 't', 'hv', 'lv', 'tv'].includes(p.t) && !(S.els[p.o] && S.els[p.o].defn.role === 'support')), U = Object.keys(S.buses).map(o => CN.pointOf(S, { o, t: 'u', u: 5 })).filter(Boolean);
    for (let i = 0; i < 12 && P.length > 1; i++) {
      const a = P[Math.floor(rnd() * P.length)], b = i % 4 ? P[Math.floor(rnd() * P.length)] : U[Math.floor(rnd() * U.length)];
      if (a !== b && a && b) CN.addWire(d, a, b);
    }
    const S1 = layout(d), t0 = performance.now(), g = draw(S1, d, 'sld').svg, ms = performance.now() - t0, miss = shown(d, g);
    ok('arrangements: ' + id + ', a dozen joins at random all show', !miss.length && !/NaN|undefined/.test(g), miss);
    ok('arrangements: ' + id + ', and in good time', ms < 2500, Math.round(ms) + ' ms');
  }
});

/* ---- 9. Off the grid: a switchyard at any angle, busbars with bends, equipment on its own ------- */
/* What may be joined to what (connect.js): a conductor goes from one connection point to another that
   takes its kind, at its voltage, with room for it; a cable has a trench all its way; what stands
   off the diagram meets the yard only where a circuit leaves it. */
part('points', () => {
  const found = (d, S, code) => runChecks(S, d, ruleIssues(d, S)).filter(c => c.code === code || c.rule === code);
  const byName = (d, name) => d.yards[0].bays.find(b => b.name === name), el = (b, desig) => b.eq.find(e => e.desig === desig).id;
  const kinds = CONN_KINDS.map(k => k[0]);
  ok('points: every kind is in one group of the parts list', CONN_GROUPS.flatMap(g => g[1]).sort().join() === kinds.slice().sort().join());
  for (const id of ['zone132', 'bh400', 'gis150']) {
    const d = gen(id), S = layout(d), P = CN.points(S);
    ok('points: ' + id + ', what each takes is a kind there is', P.every(p => p.takes.every(k => kinds.includes(k)) && new Set(p.takes).size === p.takes.length));
    let n = 0, off = [], loose = [];
    for (const k of kinds) for (const a of CN.startPoints(d, S, k).filter(p => p.t !== 'u').filter((_, i) => i % 7 === 0)) {
      const to = CN.validPoints(d, S, k, a);
      if (!to.length) loose.push(k + ' ' + a.label);
      for (const b of to) { n++; if (!b.takes.includes(k) || b.o === a.o && k !== 'ew' || CN.hasLevel(k) && a.kv && b.kv && !CN.sameKv(a.kv, b.kv)) off.push([k, a.label, b.label]); }
    }
    ok('points: ' + id + ', an end offered takes the kind, on another component, at the start\u2019s voltage', n > 20 && !off.length, off.slice(0, 3));
    ok('points: ' + id + ', a start offered has somewhere to go', !loose.length, loose);
  }
  const d = gen('zone132'), S = layout(d), b1 = byName(d, 'Line 1'), b2 = byName(d, 'Line 2'), at = (o, t) => CN.pointOf(S, { o, t }), tx = d.items.find(i => i.type === 'tx'), ner = d.items.find(i => i.type === 'ner');
  const why = (k, a, b) => CN.mates(d, S, k, a, b);
  ok('points: an earthing resistor takes a neutral cable, from a neutral of its voltage and nothing else', at(ner.id, 'n').takes.join() === 'neu' && !why('neu', at(tx.id, 'ln'), at(ner.id, 'n')) && !!why('neu', at(tx.id, 'n'), at(ner.id, 'n')) && CN.validPoints(d, S, 'neu', at(ner.id, 'n')).every(p => p.kv === 33 && p.neutral === 'wind') && kinds.filter(k => k !== 'neu').every(k => !CN.validPoints(d, S, k).some(p => p.o === ner.id && p.t === 'n')));
  ok('points: two voltages are refused, with the voltages in the words', /33 kV.*132 kV/.test(why('cond', at(el(b1, 'Q0'), 'a'), CN.points(S).find(p => p.kv === 33 && p.takes.includes('cond'))) || ''));
  ok('points: a bay\u2019s own conductor is not run twice', !!why('cond', at(el(b1, 'T5'), 't'), at(el(b1, 'F1'), 't')) && !why('cond', at(el(b1, 'T5'), 't'), at(el(b2, 'T5'), 't')));
  // No shield wire until one is run, and that one on its own
  {
    const e = again(d), L0 = layout(e), w = CN.addWire(e, at(el(b1, 'G1'), 'peak0'), at(el(b2, 'G1'), 'peak0'), { kind: 'ew' }), L = layout(e);
    // (the small steel rods of a close view are 3D only; a shield wire is on the drawings too, as shield.js has it)
    ok('points: a new design has no shield wire, and has the one that is run', M.blankDesign().site.ew === 'none' && !L0.ew.n && !L0.prims.some(p => p.m === 'steelw' && p.k === 'tube' && !p.only3d && (p.L === 'eq' || p.L === 'cond' || p.L === 'bus' || p.L === 'tl')) && L.wires[w.id].paths.length === 1 && !found(e, L, 'ew-loose').length && !found(e, L, 'conn-mate').length);
    const s = JSON.parse(JSON.stringify(e)); delete s.site.ew; delete s.wires;
    ok('points: one saved before has its shield wires still', layout(M.normalise(s)).ew.n > 0);
  }
  // A tower: a line from a gantry's dead ends or another tower, on either side of it, and shield wires at its peaks
  {
    const e = again(d), g = at(el(b1, 'G1'), 'end');
    e.items.push({ id: 'tw9', type: 'tower', desig: 'TW9', yard: g.yard, x: g.p[0], y: g.p[1] + 40, rot: 0, P: {} });
    const f = M.normalise(e); let L = layout(f);
    const T = CN.pointOf(L, { o: 'tw9', t: 'c1' });
    ok('points: a tower takes a line from a gantry\u2019s dead ends, a conductor from equipment as any component does, and nothing at another voltage', T.ext === 'off' && !CN.mates(f, L, 'line', CN.pointOf(L, g), T) && !CN.mates(f, L, 'cond', CN.pointOf(L, { o: el(b1, 'Q0'), t: 'a' }), T) && !!CN.mates(f, L, 'line', CN.pointOf(L, { o: el(b1, 'Q0'), t: 'a' }), T) && CN.validPoints(f, L, 'line', T).length > 1 && CN.validPoints(f, L, 'line', T).every(p => CN.sameKv(p.kv, 132)));
    ok('points: a tower joined to nothing is told of', found(f, L, 'tower-free').length === 1);
    CN.addWire(f, CN.pointOf(L, g), T, { kind: 'line' }); L = layout(f);
    ok('points: joined, it is not, and the span may cross the fence', !found(f, L, 'tower-free').length && !found(f, L, 'conn-mate').length && !found(f, L, 'boundary').length && !found(f, L, 'item-out').length);
  }
  // Every form of tower, for a line and for a cable: both sides of a circuit and the peaks are joined,
  // from the gantry through one tower to the next, inside the fence and past it
  {
    const V = M.normalise(generate({ ...T.zone132.qb, siteMode: 'fixed', W: 200, D: 260, plainLines: true })), SV = layout(V), gid = el(byName(V, 'Line 1'), 'G1'), g = CN.pointOf(SV, { o: gid, t: 'end' });
    const rot = Math.atan2(g.dir[1], g.dir[0]) * 180 / Math.PI, near = [30, 66], was = new Set(runChecks(SV, V, ruleIssues(V, SV)).map(c => c.code + c.title));
    const stand = (P, over = {}) => {
      const e = again(V);
      near.forEach((k, i) => e.items.push({ id: 'tw' + i, type: 'tower', desig: 'TW' + (i + 1), yard: g.yard, x: g.p[0] + g.dir[0] * k, y: g.p[1] + g.dir[1] * k, rot, P: { ...P }, ...(i ? {} : over) }));
      return M.normalise(e);
    };
    const run = (e, k, a, b) => { const L = layout(e), A = CN.pointOf(L, a), B = CN.pointOf(L, b), no = !A || !B ? 'no point' : CN.mates(e, L, k, A, B); if (!no) CN.addWire(e, A, B, { kind: k }); return no; };
    const fresh = e => { const L = layout(e); return runChecks(L, e, ruleIssues(e, L)).filter(c => !was.has(c.code + c.title)); };
    for (const P of [{ form: 'dc' }, { form: 'dc', duty: 'susp' }, { form: 'sc' }, { form: 'mono' }, { form: 'mono', duty: 'susp' }, { form: 'pole' }]) for (const tl of [false, true]) {
      const e = stand(P); e.draw = { ...e.draw, tl };
      const no = [run(e, 'line', { o: gid, t: 'end' }, { o: 'tw0', t: 'c1' }), run(e, 'line', { o: 'tw0', t: P.duty === 'susp' ? 'c1' : 'l1' }, { o: 'tw1', t: 'c1' })].filter(Boolean);
      if (CN.pointOf(layout(e), { o: 'tw0', t: 'tip' })) no.push(...[run(e, 'ew', { o: gid, t: 'peak0' }, { o: 'tw0', t: 'tip' }), run(e, 'ew', { o: 'tw0', t: 'tip' }, { o: 'tw1', t: 'tip' })].filter(Boolean));
      const L = layout(e), paths = e.wires.map(w => L.wires[w.id].paths.length), bad = fresh(e).filter(c => c.sev !== 'info' && c.code !== 'shield-out');
      ok('points: ' + [P.form, P.duty, tl && 'lines drawn'].filter(Boolean).join(' ') + ', towers join on both sides and at the peak, with nothing found', !no.length && e.wires.length >= 2 && e.wires.every((w, i) => paths[i] === (w.P.kind === 'ew' ? 1 : 3)) && !bad.length, [no, bad.map(c => c.title)]);
    }
    // A phase keeps its arm through a tower, and a second circuit goes on the other side of a double one
    const e = stand({ form: 'dc' }); run(e, 'line', { o: gid, t: 'end' }, { o: 'tw0', t: 'c1' }); run(e, 'line', { o: 'tw0', t: 'l1' }, { o: 'tw1', t: 'c1' });
    const L = layout(e), ends = e.wires.map(w => L.wires[w.id]).map(R => R.to.map((k, i) => [k, R.phase[i]].join('')).sort().join());
    ok('points: a phase keeps its arm through a tower', ends[0] === ends[1] && L.arms.get('tw0:1').join() === L.arms.get('tw1:1').join(), [ends, [...L.arms]]);
    ok('points: the other circuit of a double tower is free', !run(e, 'line', { o: 'tw0', t: 'l2' }, { o: 'tw1', t: 'c2' }) && !found(e, layout(e), 'conn-full').length);
    run(e, 'line', { o: 'tw0', t: 'l1' }, { o: 'tw1', t: 'l1' });
    ok('points: a second span on one side of a circuit is told of', found(e, layout(e), 'conn-full').length > 0);
    // Where one may not stand
    const put = over => { const q = stand({ form: 'sc' }, over); run(q, 'line', { o: gid, t: 'end' }, { o: 'tw0', t: 'c1' }); return fresh(q).map(c => c.code); };
    const road = V.items.find(i => i.type === 'road'), fence = Math.max(...SV.site.fence.map(p => p[1])), bay = byName(V, 'Line 2'), q9 = CN.pointOf(SV, { o: el(bay, 'Q9'), t: 'a' }).p;
    ok('points: a tower across the fence is told of, one clear of it on either side is not', put({ y: fence }).includes('item-out') && !put({ y: fence - 8 }).includes('item-out') && !put({ y: fence + 8 }).includes('item-out'));
    ok('points: one on a road or in a bay is told of', put({ x: road.x, y: road.y }).includes('road-over') && put({ x: q9[0], y: q9[1] }).includes('in-bay'), [put({ x: road.x, y: road.y }), put({ x: q9[0], y: q9[1] })]);
    ok('points: a line through the steel of a tower turned about is told of', put({ rot: rot + 180 }).some(c => c.startsWith('wire')) && !put({}).some(c => c.startsWith('wire')));
  }
  // A cable goes by the trenches, and has one laid where there is none
  {
    for (const k of kinds.filter(inTrench)) {
      const e = again(d); let L = layout(e), dug = 0, run = 0, off = [];
      for (const a of CN.startPoints(e, L, k).filter((_, i) => i % 9 === 0).slice(0, 4)) {
        const to = CN.validPoints(e, L, k, a), b = to[to.length >> 1];
        if (!b) continue;
        const w = CN.addWire(e, a, b, { kind: k }); dug += trenchWith(e, L, w).length; L = layout(e); run++;
        ruleIssues(e, L);
        if (!L.wires[w.id].via.length || found(e, L, 'cable-off').length) off.push(a.label + ' to ' + b.label);
        ok('points: ' + k + ', the trench is there and no other is laid', !trenchWith(e, L, w).length);
      }
      ok('points: ' + k + ' runs in the trenches all its way', run > 0 && !off.length, off);
    }
  }
  // An older design, with ends on nothing: it opens, draws, and says so
  {
    const e = again(d); e.wires = [{ id: 'w9', type: 'wire', desig: 'C9', x: 20, y: 20, P: { kind: 'cable', lay: 'direct' }, a: { at: [0, 0] }, b: { at: [12, 4] }, pts: [[6, 0]] }, { id: 'w8', type: 'wire', desig: 'C8', x: 20, y: 24, P: {}, a: { o: el(b1, 'T5'), t: 't' }, b: { at: [3, 4], z: 6 } }];
    const f = M.normalise(e), L = layout(f);
    ok('points: a loose end of an older design is kept, and told of', !!L.wires.w9 && !!L.wires.w8 && f.wires[0].pts.length === 1 && found(f, L, 'conn-loose').length === 2);
  }
});

part('ends', () => {
  // A bay stands at the busbar's end wherever its busbars are one row, however they are named; with
  // several, not on an arrangement of the reader's own nor where a transfer busbar takes the bypass
  for (const scheme of ['sbb', 'own', 'mtb']) for (const at of ['start', 'end']) {
    const d = site(132, 'sbb', ['line', 'line', 'line'], 140, 110), y = d.yards[0], b = y.bays.find(v => v.kind === 'line'); y.scheme = scheme;
    ok('one busbar, ' + scheme + ': a bay stands at its ' + at, E.canStand(y, b) && E.standBay(d, b.id, at) === true && !!again(d).yards[0].bays.find(v => v.id === b.id).end);
  }
  for (const [scheme, can] of [['dbb', true], ['mtb', false], ['own', false]]) {
    const d = site(132, scheme === 'own' ? 'dbb' : scheme, ['line', 'line'], 140, 110), y = d.yards[0]; y.scheme = scheme;
    ok('two busbars, ' + scheme + ': ' + (can ? 'a' : 'no') + ' bay at the end', y.buses.length > 1 && E.canStand(y, y.bays.find(v => v.kind === 'line')) === can);
  }
});
// How many a connection point takes (connect.js SLOTS, crowd), and what changing one does
part('slots', () => {
  const found = (d, S, code) => runChecks(S, d, ruleIssues(d, S)).filter(c => c.code === code || c.rule === code);
  const byName = (d, name) => d.yards[0].bays.find(b => b.name === name), el = (b, desig) => b.eq.find(e => e.desig === desig).id;
  const labels = l => l.map(c => c.p.label);
  for (const id of ['zone132', 'dbb150', 'mtb220', 'bh400', 'gis150']) {
    const d = gen(id), S = layout(d), over = CN.points(S).filter(p => { const c = CN.circuitsAt(d, S, p); return p.slots && c.n > p.slots || p.supply && c.in.length > p.supply; });
    ok('slots: ' + id + ', nothing the tool lays out is over what a point is made for', !over.length, over.map(p => p.label));
  }
  const d = gen('zone132'), S = layout(d), b1 = byName(d, 'Line 1'), b2 = byName(d, 'Line 2'), t1 = byName(d, 'Transformer 1'), at = (o, t, L = S) => CN.pointOf(L, { o, t }), txs = d.items.filter(i => i.type === 'tx'), [tx, tx2] = txs, ners = d.items.filter(i => i.type === 'ner');
  const crowd = (k, a, b, e = d, L = S) => CN.crowd(e, L, k, a, b);
  // One circuit on a set of bushings, a side of a breaker, a CT
  const hv = at(tx.id, 'hv'), q9 = at(el(b1, 'Q9'), 'a'), c0 = crowd('cond', q9, hv);
  ok('slots: a second bay on a set of bushings is asked about, not refused', !CN.mates(d, S, 'cond', q9, hv) && labels(c0).join() === hv.label && c0[0].on.length === 1 && c0[0].on[0].bay === t1.id && CN.validPoints(d, S, 'cond', q9).find(p => p.key === hv.key).busy === true);
  ok('slots: so is a second one on a breaker\u2019s side, with the bay\u2019s own named', labels(crowd('cond', q9, at(el(b2, 'Q0'), 'b'))).length === 1 && /own conductor/.test(CN.heldWords(d, crowd('cond', q9, at(el(b2, 'Q0'), 'b'))[0].on[0])));
  // Any number on a busbar, on an earth stud and a kiosk's control side
  {
    const e = again(d), bus = d.yards[0].buses[0].id, L = layout(e); let none = true;
    for (let i = 0; i < 4; i++) { const u = CN.pointOf(L, { o: bus, t: 'u', u: 4 + 3 * i }); none = none && !crowd('cond', null, u, e, L).length; CN.addWire(e, u, [30 + i, 40, 5], { kind: 'cond' }); }
    ok('slots: a busbar takes any number', none);
    const k = d.items.find(i => i.type === 'kiosk'), K = at(k.id, 'base'), P = CN.points(S).filter(p => p.t === 'base' && p.takes.includes('ctrl') && p.o !== k.id).slice(0, 6), f = again(d);
    ok('slots: a kiosk takes any number of control cables', P.every(p => { const n = crowd('ctrl', p, K, f, S).length; CN.addWire(f, p, K, { kind: 'ctrl' }); return !n; }) && f.wires.length === 6);
  }
  // A disconnector: one more, and then it asks
  {
    const e = again(d), L = layout(e), A = at(el(b1, 'Q9'), 'a', L), B = at(el(b2, 'Q9'), 'a', L), first = crowd('cond', A, B, e, L).length;
    CN.addWire(e, A, B, { kind: 'cond' });
    const L2 = layout(e), more = crowd('cond', CN.pointOf(L2, { o: el(b1, 'Q9'), t: 'a' }), CN.pointOf(L2, { o: d.yards[0].buses[0].id, t: 'u', u: 5 }), e, L2);
    ok('slots: a disconnector\u2019s side takes one more conductor, and a third asks which goes', !first && !found(e, L2, 'conn-full').length && more.length === 1 && more[0].slots === 2 && more[0].on.length === 2);
  }
  // Changed: what was there is taken off, and what is run stands alone
  {
    const e = again(d); for (const x of c0[0].on) CN.takeAway(e, x);
    CN.addWire(e, q9, hv, { kind: 'cond' }); CN.syncFeeds(e);
    const L = layout(M.normalise(e));
    ok('slots: changed, the bay that fed the winding lets go of it', !e.yards[0].bays.find(b => b.id === t1.id).feeds && CN.circuitsAt(e, L, CN.pointOf(L, { o: tx.id, t: 'hv' })).n === 1 && !found(e, L, 'conn-full').length && !found(e, L, 'feed-twice').length);
    const g = again(d), o = crowd('cond', at(d.yards[0].buses[0].id, 'u'), at(el(b1, 'T1'), 'a'))[0].on;
    for (const x of o) CN.takeAway(g, x);
    ok('slots: changed on a bay\u2019s own conductor, that one is left out of the bay', o.length === 1 && g.yards[0].bays.find(b => b.id === b1.id).runs[o[0].key].off === true && !CN.circuitsAt(g, layout(g), at(el(b1, 'T1'), 'a')).n);
    const h = again(d); CN.addWire(h, q9, hv, { kind: 'cond' }); CN.syncFeeds(h);
    const H = layout(h);
    ok('slots: both kept, Checks says so', found(h, H, 'conn-full').length + found(h, H, 'feed-twice').length === 1);
  }
  // A tap to an arrester takes no slot, until it is led on to a second circuit
  {
    const e = again(d), id = SA.addFree(e, e.yards[0].id, 'sa', [hv.p[0] + 7, hv.p[1]]), f = M.normalise(e); let L = layout(f);
    const sa = f.yards[0].free[0].eq[0].id, T = CN.pointOf(L, { o: sa, t: 't' }), H = CN.pointOf(L, { o: tx.id, t: 'hv' });
    const tap = crowd('cond', H, T, f, L).length;
    CN.addWire(f, H, T, { kind: 'cond' }); L = layout(f);
    const on = crowd('cond', CN.pointOf(L, { o: sa, t: 't' }), CN.pointOf(L, { o: el(b1, 'Q9'), t: 'a' }), f, L);
    ok('slots: a tap to an arrester is no circuit, and led on to a bay it is one on the bushings', !!id && !tap && !found(f, L, 'conn-full').length && labels(on).includes(hv.label), [tap, labels(on)]);
  }
  // One in and many out: a kiosk's supply, a board's two
  {
    const src = CN.points(S).filter(p => p.rank === 3), k = d.items.find(i => i.type === 'kiosk'), K = at(k.id, 'base'), bld = at(d.items.find(i => i.type === 'bld').id, 'ce'), k2 = at(d.items.filter(i => i.type === 'kiosk')[1].id, 'base'), e = again(d);
    ok('slots: the design has a supply to run', src.length > 0);
    const n1 = crowd('lv', bld, K, e).length; CN.addWire(e, bld, K, { kind: 'lv' });
    const n2 = crowd('lv', src[0], K, e), n3 = crowd('lv', K, k2, e).length, n4 = crowd('lv', bld, k2, e).length;
    ok('slots: a kiosk has one LV supply in, and feeds others on', !n1 && n2.length === 1 && n2[0].supply && n2[0].on.length === 1 && !n3 && !n4);
    const g = again(d); let asked = [];
    for (let i = 0; i < 3; i++) { const l = crowd('lv', src[0], bld, g); asked.push(l.filter(c => c.supply).length); CN.addWire(g, src[0], bld, { kind: 'lv' }); }
    ok('slots: a board has a normal and a standby supply, and a third asks', asked.join() === '0,0,1', asked);
  }
  // Neutrals: one resistor each, and the lead the tool lays counts
  if (ners.length > 1) {
    const r = ners.find(n => n.id !== tx.ner), a = crowd('neu', at(tx.id, 'ln'), at(r.id, 'n'));
    ok('slots: a neutral earthed already can only be changed, and the resistor it goes to asks too', a.length === 2 && a.some(c => c.only) && a.some(c => c.p.neutral === 'ner' && c.on[0].item === tx2.id));
    const e = again(d); for (const c of a) for (const x of c.on) CN.takeAway(e, x);
    ok('slots: changed, both leads are let go', !e.items.find(i => i.id === tx.id).ner && !e.items.find(i => i.id === tx2.id).ner);
  }
});
part('ground', () => {
  const bad = d => { const S = layout(d); return runChecks(S, d, ruleIssues(d, S)).filter(f => f.sev === 'error' || f.sev === 'block'); };
  const near = (a, b, e = 0.03) => Math.hypot(a[0] - b[0], a[1] - b[1]) < e;
  const nan = d => { const S = layout(d); const no = v => Array.isArray(v) ? v.some(no) : typeof v === 'number' && !Number.isFinite(v); return S.prims.some(p => no([p.p, p.c, p.pts, p.pg])); };
  const flat = v => v && typeof v === 'object' ? Array.isArray(v) ? v.map(flat) : Object.fromEntries(Object.keys(v).sort().filter(k => k !== 'seq' && !(/^[en]0$/.test(k) && !v[k])).map(k => [k, flat(v[k])])) : v, kept = d => JSON.stringify(flat(again(d))) === JSON.stringify(flat(d));
  const pairs = d => { const P = [...Object.values(layout(d).els)].map(R => [R.el.id, R.F.toWorld([R.el.x, 0, 0])]); return new Map(P); };
  const rigid = (a, b, ids) => { const L = ids.filter(id => a.has(id) && b.has(id)), d = (m, i, j) => Math.hypot(m.get(i)[0] - m.get(j)[0], m.get(i)[1] - m.get(j)[1]); return L.every((id, k) => !k || Math.abs(d(a, L[0], id) - d(b, L[0], id)) < 0.06); };
  // Any angle: everything of the yard keeps its place in it, and nothing new is wrong
  for (const key of ['zone132', 'dbb150']) for (const deg of [17, 45, 213.5]) {
    const d = gen(key), a = pairs(d), ids = d.yards[0].bays.flatMap(b => b.eq.map(e => e.id)), tx = d.items.find(i => i.type === 'tx'), fb = d.yards[0].bays.find(b => b.feeds && b.feeds.item === tx.id), end = () => pairs(d).get(fb.eq[fb.eq.length - 1].id), was = Math.hypot(tx.x - end()[0], tx.y - end()[1]), onGrid = () => { const p = E.midYard(d, d.yards[0]).p, g = M.gridOf(d); return [p[0] + g[0], p[1] + g[1]]; }, mid = onGrid();
    commit(d, q => E.turnYard(q, q.yards[0].id, deg));
    ok(key + ' turned to ' + deg + '\u00b0 keeps its shape', d.yards[0].rot === deg && rigid(a, pairs(d), ids) && !nan(d));
    ok(key + ' turned to ' + deg + '\u00b0 takes its transformers with it', Math.abs(Math.hypot(tx.x - end()[0], tx.y - end()[1]) - was) < 0.05 && near(onGrid(), mid, 0.05), [mid, onGrid()]);
    ok(key + ' turned to ' + deg + '\u00b0 is saved as it stands', kept(d));
    const e = bad(d).filter(f => ['phases', 'wire', 'bay-gap', 'live-low', 'foundation', 'height', 'portal-steel'].includes(f.code)); ok(key + ' turned to ' + deg + '\u00b0 keeps its clearances', !e.length, e.map(f => f.title));
  }
  // Bends: the bays past one turn with it, the rest stay, their plant with them
  for (const type of ['strung', 'tubular']) for (const [deg, at] of [[30, 3], [-40, 4], [20, 2]]) {
    const d = gen('zone132'), y = d.yards[0]; y.busType = type;
    d.items = d.items.filter(i => !['road', 'trench', 'fw', 'mast', 'kiosk', 'bld'].includes(i.type)); d.yards.length = 1;
    const a = pairs(d); commit(d, q => { q.yards[0].bends = [{ at, deg }]; });
    const b = pairs(d), fst = y.bays.filter(v => v.col < at).flatMap(v => v.eq.map(e => e.id)), S = layout(d), nm = type + ' busbar bent ' + deg + '\u00b0 at ' + at;
    ok(nm + ': the bays before it stay', fst.every(id => near(a.get(id), b.get(id))));
    ok(nm + ': every bay runs square off its leg', S.bays.every(B => { const q = S.yards[0].G, w = M.bayDeg(y, B.bay, q); return Math.abs(Math.cos(B.F.yaw - w * Math.PI / 180) - 1) < 1e-6; }));
    ok(nm + ': one busbar the whole way', S.buses[y.buses[0].id].phases.every(p => p.length > 2 && p.every((v, i) => !i || Math.hypot(v[0] - p[i - 1][0], v[1] - p[i - 1][1]) < 80)));
    const e = bad(d).filter(f => ['phases', 'wire', 'wire-steel', 'portal-steel', 'height', 'foundation'].includes(f.code)); ok(nm + ': clear of its own steel', !e.length, e.map(f => f.title));
    ok(nm + ': a side elevation for each leg', viewsOf(S, d).filter(v => /^side:/.test(v.id)).length === 2 && viewsOf(S, d).every(v => draw(S, d, v.id, { print: true }).svg.length > 2000));
    ok(nm + ': saved as it stands', kept(d) && !nan(d));
  }
  {
    // The corner never closes up on the structures beside it, and a bend outside the bays is not built
    const d = gen('zone132'), y = d.yards[0]; y.bends = [{ at: 3, deg: 60, run: 1 }];
    ok('a run too short for the corner is made up to what it needs', M.bendRun(y, y.bends[0]).run === M.bendRun(y, y.bends[0]).least && M.bendRun(y, y.bends[0]).least > 2);
    y.bends = [{ at: 40, deg: 30 }]; ok('a bend past the last bay is not built', !M.bendsOf(y).length && layout(d).yards[0].G.straight);
    // A column put in before a bend moves it on, one taken out moves it back
    y.bends = [{ at: 3, deg: 30 }]; const id = commitId(d, q => E.addBay(q, y.id, 'line', { insert: 1 }));
    ok('a bay put in before a bend moves it on', d.yards[0].bends[0].at === 4, d.yards[0].bends);
    commit(d, q => E.reorderBays(q, y.id, y.bays.filter(b => !b.inline).sort((p, q2) => q2.col - p.col).map(b => b.id)));
    ok('bays put in another order go round the corner', !nan(d) && !!M.findAny(d, id));
    // Its plant follows a bay from leg to leg
    const f = gen('zone132'), v = f.yards[0], b = v.bays.find(k => k.feeds), it = () => f.items.find(i => i.id === b.feeds.item), last = () => { const S = layout(f), B = S.bays.find(k => k.id === b.id); return B.F.toWorld([Math.max(...b.eq.map(e => e.x)), 0, 0]); }, gap = () => Math.hypot(it().x - last()[0], it().y - last()[1]);
    const g0 = gap(); v.bends = [{ at: 3, deg: 50 }]; commit(f, q => { E.moveBay(q, b.id, 4, b.side); });
    ok('a transformer goes round the corner with its bay', Math.abs(gap() - g0) < 0.6, [g0, gap()]);
    // The busbar a conductor is tied to is found on the leg it is on
    const S = layout(f), B = S.buses[v.buses[0].id], end = B.phases[1].at(-1), P = CN.pointAt(S, [end[0], end[1]], 0.4, 'cond');
    ok('a conductor takes hold of the busbar past a bend', !!P && P.o === B.id && near(P.p, end, 2), P && P.p);
  }
  {
    // Equipment on its own: put down, added to, joined, moved, turned, copied, named, drawn, saved
    const d = gen('zone132'), y = d.yards[0], n0 = layout(d).bays.length;
    const e1 = SA.addFree(d, y.id, 'cvt', [8, 20], { deg: 0 }), g = M.findAny(d, e1).bay;
    ok('equipment stands where it is put', near(layout(d).els[e1].F.toWorld([0, 0, 0]), [8, 20]) && layout(d).bays.length === n0 + 1 && M.isFree(g));
    const e2 = E.addEquipment(d, g.id, 'sa'), e3 = E.addEquipment(d, g.id, 'es', { after: e1 });
    ok('more goes in line with it, clear of what is there', g.eq.length === 3 && (x => x(e3) > x(e1) && x(e2) > x(e3))(id => g.eq.find(e => e.id === id).x) && !bad(d).some(f => f.code === 'overlap'));
    ok('it has a tag past the bays', designations(d).bays[g.id] === '=A' + String(y.bays.length + 1).padStart(2, '0'), designations(d).bays[g.id]);
    const at0 = SA.midFree(y, g); commit(d, q => SA.moveFree(q, g.id, 3, -2)); ok('moved by hand it goes as far as it is moved', near(SA.midFree(y, g).p, [at0.p[0] + 3, at0.p[1] - 2]));
    commit(d, q => SA.turnFree(q, g.id, 37)); ok('turned about its middle', near(SA.midFree(y, g).p, [at0.p[0] + 3, at0.p[1] - 2]) && SA.midFree(y, g).deg === 37);
    ok('connected to nothing it says so', runChecks(layout(d), d).some(f => f.code === 'free-open' && f.o === g.id));
    const S = layout(d), w = CN.addWire(d, CN.pointOf(S, { o: e1, t: 't' }), CN.pointAt(S, layout(d).buses[y.buses[0].id].phases[1][0], 3, 'cond'), { kind: 'cond', yard: y.id });
    ok('a conductor joins it to the busbar', !runChecks(layout(d), d).some(f => f.code === 'free-open') && /data-o="w/.test(draw(layout(d), d, 'sld').svg), w && w.id);
    ok('it is on the plan, the diagram and in the schedule', ['plan', 'sld'].every(v => draw(layout(d), d, v).svg.includes('data-o="' + e2 + '"')) && JSON.stringify(schedule(layout(d), d)).includes(g.name));
    const c = E.duplicateBay(d, g.id), cg = M.findAny(d, c).bay; ok('a copy stands beside it', cg.eq.length === 3 && !near(SA.midFree(y, cg).p, SA.midFree(y, g).p, 2) && M.isFree(cg));
    const made = GRP.duplicateGroup(d, [c], [0, 9]); GRP.moveGroup(d, [c, d.items[0].id], 1, 1); GRP.turnGroup(d, [c, ...made]); ok('sets take it with plant', made.length === 1 && !nan(d));
    ok('all of it is saved', kept(d));
    // A yard turned or moved takes it along; a bay put in leaves it where it is
    const before = near2(d, y, g); commit(d, q => E.turnYard(q, y.id, 25)); ok('it turns with its switchyard', before(d));
    const p1 = SA.midFree(d.yards[0], g).p, g1 = M.gridOf(d); commit(d, q => E.addBay(q, y.id, 'line', { insert: 0 })); const p2 = SA.midFree(d.yards[0], g).p, g2 = M.gridOf(d);
    ok('it stays when a bay is put in', near([p1[0] + g1[0], p1[1] + g1[1]], [p2[0] + g2[0], p2[1] + g2[1]], 0.05), [p1, p2]);
    for (const e of g.eq.slice()) E.removeAny(d, e.id); ok('emptied, it goes', !M.findAny(d, g.id));
    // Too close to what is live
    const q = gen('zone132'), Bq = layout(q).buses[q.yards[0].buses[0].id].phases[0][0]; SA.addFree(q, q.yards[0].id, 'sa', [Bq[0] + 1, Bq[1]], { deg: 0, P: { support: 5 } });
    ok('live parts of its own are held off the busbar', bad(q).some(f => f.code === 'wire' || f.code === 'wire-steel' || f.code === 'foundation'), bad(q).map(f => f.code));
  }
  {
    // A bay, and one piece of a bay, taken out of the columns
    const d = gen('zone132'), y = d.yards[0], b = y.bays.find(v => v.kind === 'line'), a = pairs(d), ids = b.eq.map(e => e.id);
    const id = SA.standAlone(d, b.id); ok('a bay stood on its own does not move', !!id && !y.bays.includes(b) && ids.every(i => near(a.get(i), pairs(d).get(i))) && !nan(d));
    const b2 = y.bays.find(v => v.kind === 'line'), sa = b2.eq.find(e => e.type === 'sa'), at = pairs(d).get(sa.id); SA.standAlone(d, sa.id);
    ok('nor does a piece taken out of one', near(at, pairs(d).get(sa.id)) && !b2.eq.includes(sa) && y.free.length === 2, [at, pairs(d).get(sa.id)]);
    ok('every sheet still draws', viewsOf(layout(d), d).every(v => draw(layout(d), d, v.id, { print: true }).svg.length > 2000) && dxf(layout(d), d, 'plan').length > 1e4);
  }
  {
    // Arrange lays out a bent and turned yard, and leaves what stands on its own in its place in it
    const d = gen('zone132'); E.turnYard(d, d.yards[0].id, 20); SA.addFree(d, d.yards[0].id, 'sa', [6, 6]); const f0 = JSON.stringify(d.yards[0].free);
    arrange(d); ok('Arrange keeps an angle', d.yards[0].rot === 20 && JSON.stringify(d.yards[0].free) === f0 && !nan(d));
  }
});

/* ---- 7 and 11. What the designer puts on the sheets -------------------------------------------- */
part('sheets', () => {
  const svgOf = (d, v, o) => { const r = draw(layout(d), d, v, o); return r.svg || r; };
  // Every kind of mark is kept, drawn and written to the DXF, and holds no figure of its own
  const d = gen('zone132');
  d.cuts = [{ id: 'c900', a: [10, 30], b: [90, 45], side: 1, depth: 0, name: 'Across the bays' }];
  const place = v => v === 'plan' ? 1 : 0.1;
  d.marks = [];
  for (const v of ['plan', 'sld', 'cut:c900']) {
    for (const [k, D] of Object.entries(K.MARKS)) if (k !== 'sym' && D.on(v)) d.marks.push({ id: 'm' + (900 + d.marks.length), v, k, p: [[20, 12], [45, 25], [30, 38]].slice(0, k === 'line' ? 3 : D.n).map(p => p.map(q => q * place(v))), off: ['dim', 'ang'].includes(k) ? 9 : D.off ? [9, 9] : undefined, s: D.words ? 'Words of ' + k : k === 'dim' ? 'MIN' : undefined, value: 99 });
    for (const sym of K.symbolsFor(v)) d.marks.push({ id: 'm' + (900 + d.marks.length), v, k: 'sym', sym, p: [[5 + d.marks.length % 40, 5].map(q => q * place(v))] });
  }
  const want = d.marks.length, e = again(d);
  ok('every kind of mark is kept in the file', e.marks.length === want, [e.marks.length, want]);
  ok('a dimension keeps no figure', !e.marks.some(m => 'value' in m));
  for (const v of ['plan', 'sld', 'cut:c900']) {
    const g = svgOf(e, v, { print: true }), x = dxf(layout(e), e, v), its = e.marks.filter(m => m.v === v);
    ok('the marks are drawn on ' + v, (g.match(/class="sd-mkg/g) || []).length === its.length && !/NaN|undefined/.test(g), [(g.match(/class="sd-mkg/g) || []).length, its.length]);
    ok('the marks are in the DXF of ' + v, /G-DRFT/.test(x) && /G-ANNO-NOTE/.test(x) && x.includes('Words of text') && !/NaN|undefined/.test(x));
  }
  // A dimension measures what it is taken to, and follows it
  const a = gen('zone132'), it = a.items.find(i => i.type === 'aux' || i.type === 'auxtx' || i.type === 'mastlps') || a.items.find(i => i.w && i.d && i.x);
  const Sa = layout(a), sh = viewShapes(Sa, 'plan', a).shapes, p0 = K.pointAt(Sa, a, sh, 'plan', [it.x, it.y], it.id);
  a.marks = [{ id: 'm900', v: 'plan', k: 'dim', p: [[0, it.y], p0], off: 5 }];
  const len = q => { const Q = layout(q); return K.measure(Q, q, viewShapes(Q, 'plan', q).shapes, q.marks[0]); }, l0 = len(a);
  ok('a dimension is measured from the drawing', Math.abs(l0 - it.x) < 0.01, [l0, it.x]);
  it.x += 3;
  ok('it follows the plant it is taken to', p0[2] === it.id && Math.abs(len(a) - l0 - 3) < 0.01, len(a));
  const b0 = JSON.parse(JSON.stringify(a)), Sb = layout(a); E.removeAny(a, it.id);
  K.letGo(Sb, b0, a, id => !!M.findAny(a, id), v => viewShapes(Sb, v, b0).shapes);
  ok('and stays where it was when that plant goes', a.marks[0].p[1].length === 2 && Math.abs(a.marks[0].p[1][0] - it.x) < 0.01, a.marks[0].p);
  // The scale is the paper's and the drawing's: a scale that does not fit is not used
  for (const scale of [50, 73, 1e-3, 1e9]) { const q = gen('zone132'); q.draw.scale = scale; const r = draw(layout(q), again(q), 'plan'); ok('a plan scale of 1:' + scale + ' that does not fit the sheet is not used', r.map.scale !== scale && [200, 250, 500, 1000, 1250, 2000].includes(r.map.scale), r.map.scale); }
  // A section line: its own sheet, seen both ways, gone with the line
  const c = again(d), Sc = layout(c), V = viewsOf(Sc, c).find(v => v.id === 'cut:c900');
  ok('a section line has a sheet of its own', !!V && /-301$/.test(sheetOf(Sc, c, 'cut:c900').no), V);
  const w = viewShapes(Sc, 'cut:c900', c).shapes.length; c.cuts[0].side = -1; const w2 = viewShapes(Sc, 'cut:c900', c).shapes.length;
  ok('it sees what stands on the side it looks to', w > 20 && w2 > 20 && w !== w2, [w, w2]);
  c.cuts[0].depth = 0.5; ok('and no further than it is told', viewShapes(Sc, 'cut:c900', c).shapes.length < w2);
  E.removeAny(c, 'c900'); SH.pruneSheets(c);
  ok('what was drawn on its sheet goes with it', !c.cuts && !c.marks.some(m => m.v === 'cut:c900') && c.marks.length > 10);
  // Notes, the standard notes left out, the revisions
  const r = gen('zone132'); r.notes = [{ s: 'Galvanised to AS 1214.', on: '' }, { s: 'On the plan alone.', on: 'plan' }]; r.noteOff = ['prelim'];
  r.revs = [{ r: 'A', date: '2026-01-02', s: 'First issue' }, { r: 'B', date: '2026-03-04', s: 'Bay added', drn: 'AB' }];
  const R = again(r), pl = svgOf(R, 'plan'), sl = svgOf(R, 'sld'), words = g => g.replace(/<[^>]+>|\u2063/g, ' ').replace(/\s+/g, ' ');
  ok('own notes print where they are put', /galvanised to/i.test(words(pl)) && /on the plan alone/i.test(words(pl)) && /galvanised to/i.test(words(sl)) && !/on the plan alone/i.test(words(sl)));
  ok('a standard note can be left out', stdNotes(layout(R), R, viewShapes(layout(R), 'plan', R)).some(q => q[0] === 'prelim') && !/PRELIMINARY LAYOUT/i.test(words(pl)));
  ok('every revision is in the table', /FIRST ISSUE/i.test(words(pl)) && /BAY ADDED/i.test(words(pl)));
  ok('the next revision follows the last', [['A', 'B'], ['Z', 'AA'], ['0', '1'], ['P1', 'P2'], ['C02', 'C03']].every(([x, z]) => SH.nextRev(x) === z), ['A', 'Z', '0', 'P1', 'C02'].map(SH.nextRev));
  // A design saved with a survey under its plan, which the tool no longer has, opens without it
  const old = again(Object.assign(JSON.parse(JSON.stringify(R)), { under: [{ id: 'u900', name: 'Survey', kind: 'cad', a: 'a1b2c3d4', x: 0, y: 0, w: 10, h: 10, k: 1, rot: 0, op: 0.5 }] }));
  ok('a design with a background from before opens without it', !old.under && svgOf(old, 'plan') === svgOf(R, 'plan'));
});

/* ---- Drawn by hand on the plan from a blank site ------------------------------------------------ */
part('cad', () => {
  // Every sheet of a brownfield design as a DXF: the register its own table, a drawn section's tags
  // and heights, and no character a code page could turn into another
  const d = brownfield(T.sec132.design), S = checked(d).S;
  const vs = ['plan', 'sld', 'dev', ...viewsOf(S, d).map(v => v.id)].filter((v, i, l) => l.indexOf(v) === i), X = Object.fromEntries(vs.map(v => [v, dxf(S, d, v)]));
  ok('every sheet has its DXF', vs.length > 8 && vs.every(v => X[v].length > 3000 && !/NaN|undefined|Infinity/.test(X[v])), vs.length);
  ok('in ASCII, its × and Ω by their codes', vs.every(v => /^[\r\n\x20-\x7e]*$/.test(X[v])) && /\\U\+00D7/.test(X.sld));
  ok('the register is its table', /DEVIATION REGISTER/.test(X.dev) && /G-ANNO-TABL/.test(X.dev) && !/E-EQPT/.test(X.dev));
  ok('a drawn section has its tags and heights', /=A0\d-[A-Z]\d/.test(X['cut:c901']) && /H = \d/.test(X['cut:c901']));
});

part('drawn', () => {
  const all = d => { const S = layout(d); return { S, c: runChecks(S, d, ruleIssues(d, S)) }; };
  const errs = d => all(d).c.filter(c => c.sev === 'error' || c.sev === 'block').map(c => c.code + ': ' + c.title);
  // Whatever the voltage and the scheme, the bays drawn stand clear of each other and of the busbars
  for (const [kv, scheme] of [[70, 'dbb'], [150, 'dbb'], [275, 'ring'], [275, 'dbrk'], [500, 'bh'], [345, 'mtb'], [230, 'dbb']]) {
    const d = site(kv, scheme, ['line', 'line', 'line']), b = errs(d).filter(t => /clearance|too low/.test(t));
    ok(kv + ' kV ' + scheme + ' drawn by hand keeps its clearances', !b.length && d.yards[0].buses.length === (scheme === 'sbb' ? 1 : 2), b.slice(0, 4));
  }
  { const d = site(132, 'sbb', ['line']), y = d.yards[0]; E.setScheme(d, y, 'dbb'); ok('a scheme changed under bays that stand leaves their busbar as it is', y.buses.length === 1 && y.scheme === 'dbb'); }
  { const d = site(275, 'ring', ['line', 'line', 'line', 'line', 'line', 'line']); ok('two circuits on one corner of a ring are told of', ruleIssues(d, layout(d)).some(r => r.rule === 'ring-share')); }
  { const d = site(275, 'ring', ['line', 'line', 'line', 'line']); ok('one on each corner is as it should be', !ruleIssues(d, layout(d)).some(r => r.rule === 'ring-share')); }
  // The one-step fixes: each puts right what it is offered for
  const fix = (d, code, label) => { const { S, c } = all(d), hit = c.find(q => q.code === code), f = hit && fixesOf(S, d, hit).find(q => label.test(q.label)); if (!f) return hit ? 'no fix ' + fixesOf(S, d, hit).map(q => q.label) : 'no finding'; commit(d, q => f.run(q)); return null; };
  const has = (d, code) => all(d).c.some(q => q.code === code);
  const d = site(132, 'sbb', ['line', 'line'], 140, 110), b = E.addItem(d, 'bld', 24, 70);
  ok('a building goes in', !!b);
  let e = fix(d, 'no-kiosk', /each of/); ok('a kiosk goes by each bay', !e && !has(d, 'no-kiosk') && d.items.filter(i => i.type === 'kiosk').length === 2, e);
  NET.addRoute(d, 'trench', [32, 70], [44, 70]);
  e = fix(d, 'cut-off', /to all/); ok('and a trench reaches them', !e && !has(d, 'cut-off'), e);
  const h = site(132, 'dbb', ['line', 'line', 'tx', 'coupler'], 160, 200);
  // (none and no shield wire, a new design: and with a shield wire on each structure, as one was before)
  const hw = again(h); delete hw.site.ew;
  e = fix(h, 'no-shield', /masts/); ok('masts go where nothing shields the yard', !e && !has(h, 'no-shield') && !has(h, 'shield-out') && h.items.some(i => i.type === 'mast'), e);
  e = fix(hw, 'shield-out', /masts/); ok('masts go where the rolling sphere touches', !e && !has(hw, 'shield-out') && hw.items.some(i => i.type === 'mast'), e);
  ok('the shield wire peaks on the portals stay with them', h.site.peaks !== false);
  { const q = again(d); q.site.peaks = false; ok('and are left out when told so', again(q).site.peaks === false && layout(again(q)).peaks === false); }
  { const q = site(132, 'sbb', ['line'], 140, 110), g = q.site; NET.addRoute(q, 'road', [g.gateSide === 'E' ? 0 : 140, 30], [70, 30]); e = fix(q, 'road-fence', /gate/); ok('the gate goes to the road that crosses the fence', !e && !has(q, 'road-fence'), e); }
  // Parts put down on the plan of a site drawn on the plan stay where they are: nothing waits for Arrange
  const w = M.blankDesign(), step = fn => { const s0 = SL.sigOf(w); fn(w); SL.track(w, s0, false); };
  step(q => { const y = E.addYard(q, 132, [40, 40]); E.addBus(q, y); q.items.length; }); step(q => E.addItem(q, 'bld', 100, 80));
  ok('what is put on the plan does not wait for Arrange', !(w.arr && ((w.arr.np || []).length || (w.arr.nw || []).length)) || (w.arr.fresh && again(w).arr.pl.length > 0), w.arr);
  // A piece on its own takes its phases from the first conductor run to it, whichever way it faces
  for (const rot of [0, 90, 180, 270]) {
    const q = site(132, 'sbb', ['line', 'line'], 140, 110), y = q.yards[0], S0 = layout(q), sa = y.bays[1].eq.find(v => v.type === 'sa'), at = S0.els[sa.id].toWorld([sa.x, 0, 0]);
    const id = SA.addFree(q, y.id, 'sa', [at[0] + 22, at[1]]), own = y.free[0]; own.free.rot = rot;
    const P = t => CN.points(layout(q)).find(v => v.o === t && v.t === 't'); CN.addWire(q, P(sa.id), P(own.eq[0].id));
    ok('a stand-alone piece turned ' + rot + '\u00b0 joins phase to phase', !!id && !ruleIssues(q, layout(q)).some(r => r.rule === 'conn-phase'));
  }
});

console.log((n - bad) + ' of ' + n + ' cases passed');
process.exit(bad ? 1 : 0);
