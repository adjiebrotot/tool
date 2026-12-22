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
import * as UN from '../builder/js/underlay.js';
import { dxf } from '../builder/js/dxf.js';
import { pinBreaks } from '../builder/js/pins.js';
import * as C from '../builder/js/classes.js';
import * as STD from '../builder/js/standards.js';
import { generate } from '../builder/js/generator.js';
import { limited, DEFS } from '../builder/js/library.js';

const args = process.argv.slice(2), verbose = args.includes('--verbose'), only = args.find(a => !a.startsWith('--')) || '';
const T = JSON.parse(fs.readFileSync(new URL('../builder/templates.json', import.meta.url)));
const gen = id => M.normalise(JSON.parse(JSON.stringify(T[id].design)));
let n = 0, bad = 0;
const PARTS = ['pins', 'standard', 'bays', 'sheets'];   // (named alone, that part runs alone)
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

/* ---- 7 and 11. What the designer puts on the sheets -------------------------------------------- */
part('sheets', () => {
  const again = d => M.normalise(JSON.parse(JSON.stringify(d))), svgOf = (d, v, o) => { const r = draw(layout(d), d, v, o); return r.svg || r; };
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
  // A survey as a background: read from a DXF, set to scale, set out by two points
  const X = dxf(layout(R), R, 'plan'), D = UN.readDxf(X);
  ok('a DXF is read as a background', D.l.length > 100 && D.t.length > 10 && D.k === 1 && D.w > 100, [D.l.length, D.t.length, D.k, D.w]);
  const u = { id: 'u900', name: 'Survey', kind: 'cad', a: UN.keep({ l: D.l, t: D.t }), x: 0, y: 0, w: D.w, h: D.h, k: 1, rot: 0, op: 0.5 };
  UN.scaleBy(u, [0, 0], [10, 0], 25);
  const q0 = UN.outOf(u, [0, 0]), q1 = UN.outOf(u, [10, 0]);
  ok('a background is set to scale from a known distance', Math.abs(Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) - 25) < 1e-6);
  UN.fitTwo(u, UN.outOf(u, [0, 0]), UN.outOf(u, [30, 40]), [5, 5], [5, 55]);
  ok('and set out by two points', [[0, 0, 5, 5], [30, 40, 5, 55]].every(([x, z, E0, N0]) => { const p = UN.outOf(u, [x, z]); return Math.hypot(p[0] - E0, p[1] - N0) < 0.01; }), [UN.outOf(u, [0, 0]), UN.outOf(u, [30, 40])]);
  R.under = [u]; ok('it is drawn under the plan and kept', /sd-ucad/.test(svgOf(again(R), 'plan')) && !/sd-ucad/.test(svgOf(again(R), 'sld')));
});

console.log((n - bad) + ' of ' + n + ' cases passed');
process.exit(bad ? 1 : 0);
