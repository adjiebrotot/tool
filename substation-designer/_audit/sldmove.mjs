/* Plant moved on the single line diagram (sld.js shiftOf, item.sldAt).

     node substation-designer/_audit/sldmove.mjs [part/parts]

   Every piece of plant the diagram lets move, on the templates and on designs drawn as a reader draws
   them (three-winding and phase-shifting transformers, banks and reactors above and below their
   busbar, a bay in line at its end, plant on no bay, plant joined by hand), is moved left, right, up,
   down and far, and the design put through its saved form. Then:
     the piece   its symbol and its words stand as far from its own place as the design says, as they were
     its wires   every conductor is still square, and joins what it joined, nothing more and nothing less
     the rest    no other symbol changes, but to go up or down with its level
     no longer   a move left over from another bay changes nothing, nor one of no length
   It also draws transformers side by side with their resistors and reads their words: none over another's. */

import { generate, TEMPLATES, QB_DEFAULTS } from '../builder/js/generator.js';
import { normalise, blankDesign } from '../builder/js/model.js';
import { setVoltage } from '../builder/js/ui/standard.js';
import { layout } from '../builder/js/layout.js';
import { sldScene, SLD_TS_MAX } from '../builder/js/sld.js';
import { draw } from '../builder/js/sheet.js';
import * as SL from '../builder/js/sldedit.js';
import * as E from '../builder/js/edit.js';
import { addEarthing } from '../builder/js/fixes.js';
import { addWire, pointOf } from '../builder/js/conductors.js';

const [part, parts] = (process.argv[2] || '0/1').split('/').map(Number), clone = o => JSON.parse(JSON.stringify(o));
let n = 0, bad = 0;
const ok = (what, yes, why = '') => { n++; if (!yes) { bad++; console.log('FAIL ' + what + (why ? ': ' + why : '')); } };

/* ---- Designs drawn on the diagram ---- */
function drawn() {
  const d = normalise(Object.assign(blankDesign(), { arr: { fresh: true } })), hit = () => sldScene(layout(d), d).hit;
  return { d, hit, drop(p, m, o) { const had = new Set(d.items.map(i => i.id)), t = SL.dropTarget(d, hit(), p, { m, o, kind: 'sld' }); if (t.warn) throw new Error(t.warn); SL.applyDrop(d, p, t); return d.items.find(i => !had.has(i.id)); } };
}
function wire(D, item, w, bus) {
  const t = SL.wireTarget(D.d, D.hit(), { kind: 'term', item, w }, { m: [0, 0], o: bus, kind: 'sld' });
  if (t.warn != null) throw new Error(t.warn);
  SL.applyWire(D.d, t);
}
const DESIGNS = {
  'three windings, earthed': () => {
    const D = drawn(), d = D.d; D.drop({ kind: 'yard' }, [0, 0], null); setVoltage(d.yards[0], 132);
    const T = [0, 1].map(() => D.drop({ kind: 'item', type: 'tx3' }, [1000, 0], d.yards[0].buses[0].id));
    for (const [k, w, kv] of [[1, 'mv', 33], [2, 'lv', 11]]) { D.drop({ kind: k > 1 ? 'board' : 'yard' }, [0, 400 * k], null); setVoltage(d.yards[k], kv); for (const t of T) wire(D, t.id, w, d.yards[k].buses[0].id); }
    addEarthing(d, T[0], 'ner'); addEarthing(d, T[1], 'zig');
    return d;
  },
  'phase shifters and banks': () => {
    const D = drawn(), d = D.d; D.drop({ kind: 'yard' }, [0, 0], null); setVoltage(d.yards[0], 220);
    const bus = d.yards[0].buses[0].id;
    for (const type of ['pst', 'reactor', 'capbank', 'hfilter', 'statcom', 'syncon']) D.drop({ kind: 'item', type }, [1000, 0], bus);
    D.drop({ kind: 'yard' }, [0, 400], null); setVoltage(d.yards[1], 220);
    wire(D, d.items.find(i => i.type === 'pst').id, 'lv', d.yards[1].buses[0].id);
    // (one of them turned up from its busbar)
    const c = d.items.find(i => i.type === 'capbank'), b = d.yards[0].bays.find(q => q.feeds && q.feeds.item === c.id); b.sldDir = -1;
    // (and one in line at the busbar's end)
    const r = d.items.find(i => i.type === 'reactor'), e = d.yards[0].bays.find(q => q.feeds && q.feeds.item === r.id);
    if (E.standBay(d, e.id, 'end') !== true) throw new Error('not stood at the end');
    return d;
  },
  'on no bay, and joined by hand': () => {
    const D = drawn(), d = D.d; D.drop({ kind: 'yard' }, [0, 0], null); setVoltage(d.yards[0], 132);
    D.drop({ kind: 'bay', type: 'line' }, [1000, 0], d.yards[0].buses[0].id);
    const T = [0, 1, 2].map(() => D.drop({ kind: 'item', type: 'tx' }, [0, 900], null)), t3 = D.drop({ kind: 'item', type: 'tx3' }, [0, 900], null);
    addEarthing(d, T[0], 'zig'); addEarthing(d, T[1], 'ner'); void t3;
    const S = layout(d); addWire(d, pointOf(S, { o: T[2].id, t: 'hv' }), pointOf(S, { o: d.yards[0].buses[0].id, t: 'u', u: 5 }));
    return d;
  },
};

/* ---- What a diagram says ---- */
const scene = d => sldScene(layout(d), d), near = (a, b) => Math.abs(a - b) < 0.02;
const isWire = p => p.t === 'pl' && /sd-(cond|cable|bus)\b/.test(p.cls);
// The nets of the drawing: the conductors that meet, one's end on the other, and the points on each
function nets(sc) {
  const W = sc.prims.filter(isWire).map(p => p.pts), up = W.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i]; return i; };
  const on = (q, pts) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; if (q[0] > Math.min(a[0], b[0]) - 0.02 && q[0] < Math.max(a[0], b[0]) + 0.02 && q[1] > Math.min(a[1], b[1]) - 0.02 && q[1] < Math.max(a[1], b[1]) + 0.02) return true; } return false; };
  const box = W.map(p => [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))]);
  for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++) {
    const a = box[i], b = box[j];
    if (a[0] > b[2] + 0.1 || b[0] > a[2] + 0.1 || a[1] > b[3] + 0.1 || b[1] > a[3] + 0.1) continue;
    if ([W[i][0], W[i].at(-1)].some(q => on(q, W[j])) || [W[j][0], W[j].at(-1)].some(q => on(q, W[i]))) up[root(i)] = root(j);
  }
  const by = new Map();
  for (const p of sc.hit.ports) W.forEach((pts, i) => { if (on([p.x, p.y], pts)) { const k = root(i); if (!by.has(k)) by.set(k, new Set()); by.get(k).add(p.o + '.' + p.t); } });
  // (two nets drawn along the same line would read as one)
  const run = [];
  for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++) if (root(i) !== root(j)) {
    const a = box[i], b = box[j];
    if (a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3]) continue;
    for (let k = 1; k < W[i].length; k++) for (let m = 1; m < W[j].length; m++) for (const [u, v] of [[0, 1], [1, 0]]) {
      const [p, q, r, s] = [W[i][k - 1], W[i][k], W[j][m - 1], W[j][m]];
      if (near(p[v], q[v]) && near(r[v], s[v]) && near(p[v], r[v]) && Math.min(Math.max(p[u], q[u]), Math.max(r[u], s[u])) - Math.max(Math.min(p[u], q[u]), Math.min(r[u], s[u])) > 0.2) run.push([r, s].flat().map(z => z.toFixed(1)).join(','));
    }
  }
  return { key: [...by.values()].map(s => [...s].sort().join(' ')).sort().join('\n'), run, skew: W.filter(p => p.some((q, i) => i && !near(q[0], p[i - 1][0]) && !near(q[1], p[i - 1][1]))).length };
}
// An owner's symbol and words from a point (a dot is on the conductor it is tapped from, which stays)
const looks = (sc, o, x, y) => sc.prims.filter(p => p.o === o && (p.t === 'c' && !/sd-dot/.test(p.cls) || p.t === 'tx')).map(p => (p.t === 'c' ? 'c' + [p.c[0] - x, p.c[1] - y, p.r].map(v => v.toFixed(2)) : p.s + [p.x - x, p.y - y].map(v => v.toFixed(2)))).sort().join('|').replace(/-0\.00/g, '0.00');

const MOVES = [[-13, 0], [31, 0], [0, 12], [0, -9], [-24, 17], [70, 23], [160, -60]];
const list = [...TEMPLATES.map(t => [t.id, () => generate(t.o)]), ['three 132/33', () => generate(Object.assign({}, QB_DEFAULTS, { kv: 132, lv: 33, txs: 3 }))], ...Object.entries(DESIGNS)].filter((_, i) => i % parts === part);
for (const [name, make] of list) {
  let d;
  try { d = normalise(clone(make())); } catch (e) { ok(name, false, e.stack.split('\n').slice(0, 2).join(' ')); continue; }
  const S0 = layout(d), A = sldScene(S0, d), N = nets(A), own = new Map(A.hit.moves.map(m => [m.id, m]));
  ok(name + ': plant to move', own.size > 0);
  ok(name + ': as it was, its conductors square and apart', !N.skew && !N.run.length, N.skew + ' askew, ' + N.run.slice(0, 2).join(' '));
  const all = [...new Set(A.prims.filter(p => p.o && p.t === 'c' && !/sd-dot/.test(p.cls)).map(p => p.o))];
  for (const m of own.values()) for (const [x, y] of MOVES) {
    const what = name + ', ' + d.items.find(i => i.id === m.id).desig + ' by ' + x + ', ' + y, c = clone(d);
    c.items.find(i => i.id === m.id).sldAt = { x, y, by: m.by };
    const q = normalise(clone(c)), B = scene(q), g = B.hit.moves.find(v => v.id === m.id), M = nets(B);
    const at = [Math.min(Math.max(x, m.lim[0]), m.lim[2]), Math.min(Math.max(y, m.lim[1]), m.lim[3])];
    ok(what + ': there', g && near(g.dx, at[0]) && near(g.dy, at[1]), g && g.dx + ', ' + g.dy + ' for ' + at);
    if (!g) continue;
    // (the page draws a move from the layout it has: the same diagram)
    if (x === MOVES[0][0]) ok(what + ': the same without laying out again', JSON.stringify(sldScene(S0, q).prims) === JSON.stringify(B.prims));
    ok(what + ': as it was', looks(A, m.id, m.x, m.y) === looks(B, m.id, g.x + g.dx, g.y + g.dy));
    ok(what + ': square', !M.skew, M.skew + ' askew');
    ok(what + ': joined to what it was', M.key === N.key, M.key.split('\n').filter(l => !N.key.includes(l)).slice(0, 2).join(' / '));
    ok(what + ': no conductor along another', !M.run.length, M.run.slice(0, 2).join(' '));
    // (what goes with it moves; all else only up or down with its level)
    const it = d.items.find(i => i.id === m.id), et = d.items.find(i => i.id === it.et), with_ = new Set([m.id, it.ner, it.nerM, it.et, et && et.ner]);
    const off = all.filter(o => !with_.has(o)).filter(o => { const f = S => S.prims.find(p => p.o === o && p.t === 'c' && !/sd-dot/.test(p.cls)).c, a = f(A), b = f(B); return !near(a[0], b[0]) || looks(A, o, ...a) !== looks(B, o, ...b); });
    ok(what + ': the rest as it was', !off.length, off.join(' '));
  }
  // Left over from another bay, of no length, or nonsense: as if it were not there
  const it = [...own.values()][0], key = s => JSON.stringify(s.prims);
  for (const [w, v] of [['another bay', { x: 20, y: 20, by: 'gone' }], ['no length', { x: 0, y: 0, by: it.by }], ['nonsense', { x: 'a', y: null }], ['a word', 'left']]) {
    const c = clone(d); c.items.find(i => i.id === it.id).sldAt = v;
    ok(name + ', moved by ' + w, key(scene(normalise(c))) === key(A));
  }
  // The sheet and its print take a moved piece in
  const c = clone(d); c.items.find(i => i.id === it.id).sldAt = { x: -150, y: 0, by: it.by };
  const q = normalise(c), S = layout(q), R = draw(S, q, 'sld', { print: true }), w = R.map.scn, a = R.map.toPaper(w.x0, w.y0), b = R.map.toPaper(w.x0 + w.W, w.y0 + w.H);
  ok(name + ', moved far: on the sheet', a[0] > 0 && a[1] > 0 && b[0] < R.map.SW && b[1] < R.map.SH);
}

/* ---- Side by side, words clear of words ---- */
const cw = s => [...s].reduce((w, c) => w + (/[A-Z]/.test(c) ? 0.68 : /[a-z]/.test(c) ? (/[ijlft]/.test(c) ? 0.3 : 0.52) : /\d/.test(c) ? 0.56 : c === ' ' ? 0.28 : 0.34), 0);
const words = [];
for (const [kv, lv] of [[132, 33], [132, 11], [230, 66], [500, 132], [33, 11]]) for (const txs of [2, 3]) for (const scheme of ['sbb', 'dbb', 'bh']) for (const lvMode of ['indoor', 'none']) words.push({ kv, lv, txs, scheme, lvMode });
for (const o of words.filter((_, i) => i % parts === part)) {
  const name = o.kv + '/' + o.lv + ' kV, ' + o.txs + ' transformers, ' + o.scheme + ', ' + o.lvMode;
  let d; try { d = normalise(generate(Object.assign({}, QB_DEFAULTS, o))); } catch (e) { ok(name, false, e.message); continue; }
  const T = scene(d).prims.filter(p => p.t === 'tx' && !p.rot).map(p => { const w = cw(p.s) * p.size * SLD_TS_MAX * (/sd-sb/.test(p.cls) ? 1.08 : 1), x = p.anchor === 'end' ? p.x - w : p.anchor === 'middle' ? p.x - w / 2 : p.x; return { o: p.o, s: p.s, b: [x + 0.2, p.y - p.size * 0.84, x + w - 0.2, p.y] }; });
  const on = [];
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const a = T[i].b, b = T[j].b; if (T[i].o !== T[j].o && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) on.push(T[i].s + ' on ' + T[j].s); }
  ok(name + ': words clear', !on.length, on[0]);
}
console.log((n - bad) + ' of ' + n + ' checks passed' + (parts > 1 ? ' (part ' + part + ' of ' + parts + ')' : ''));
process.exit(bad ? 1 : 0);
