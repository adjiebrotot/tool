/* What a designer may set by hand, held to its word: pins and what the neighbours of a change do,
   typed voltages and standards, bays of their own width, joins, plant off the grid, manual
   conductors and what is drawn on the sheets. No browser.

     node substation-designer/_audit/freedom.mjs [part of a case's name] [--verbose]

   Exit code 1 on any failed case. */

import fs from 'node:fs';
import { layout } from '../builder/js/layout.js';
import { runChecks } from '../builder/js/checks.js';
import { ruleIssues } from '../builder/js/rules.js';
import * as M from '../builder/js/model.js';
import * as E from '../builder/js/edit.js';
import { refit } from '../builder/js/refit.js';
import { arrange } from '../builder/js/arrange.js';
import { draw } from '../builder/js/sheet.js';
import { pinBreaks } from '../builder/js/pins.js';
import * as C from '../builder/js/classes.js';
import * as STD from '../builder/js/standards.js';
import { generate } from '../builder/js/generator.js';
import { limited, DEFS } from '../builder/js/library.js';

const args = process.argv.slice(2), verbose = args.includes('--verbose'), only = args.find(a => !a.startsWith('--')) || '';
const T = JSON.parse(fs.readFileSync(new URL('../builder/templates.json', import.meta.url)));
const gen = id => M.normalise(JSON.parse(JSON.stringify(T[id].design)));
let n = 0, bad = 0;
const ok = (name, pass, detail) => { if (only && !name.includes(only)) return; n++; if (!pass) { bad++; console.log('FAIL  ' + name + (detail != null ? '\n        ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); } else if (verbose) console.log('ok    ' + name); };
const part = (name, fn) => { try { fn(); } catch (e) { ok(name, false, String(e && e.stack || e)); } };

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
const worldU = (d, it) => { const y = d.yards[0], r = y.rot * Math.PI / 180; return (it.x - y.x) * Math.cos(r) + (it.y - y.y) * Math.sin(r); };
const bayOf = (d, kind, k = 0, y = 0) => d.yards[y].bays.filter(b => b.kind === kind)[k];

/* ---- 4. Pins and neighbours ------------------------------------------------------------------ */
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
  const h = gen('zone132'), h0 = spots(h); for (const i of h.items) i.pin = true;
  const r3 = commit(h, d => { E.addItem(d, 'mast', -30, 20, { noCheck: true }); });
  ok('land grown to the west moves nothing on the grid', !r3.length && h.site.e0 < 0 && !moved(h0, spots(h)).length, [r3, h.site.e0, moved(h0, spots(h)).length]);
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

console.log((n - bad) + ' of ' + n + ' cases passed');
process.exit(bad ? 1 : 0);
