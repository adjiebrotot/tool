/* The three-winding transformer in a station: three voltage levels drawn on the single line diagram
   by hand and arranged, for the voltages in use; what the checks say when it is wrong and what their
   remedies do; its neutrals and its delta earthed; and one dropped on every ready design. No browser.

     node substation-designer/_audit/threewinding.mjs [--verbose]

   The unit by itself is parts/tx3.mjs. Exit code 1 on any failed case. */

import fs from 'node:fs';
import { blankDesign, normalise, clone } from '../builder/js/model.js';
import { layout } from '../builder/js/layout.js';
import { sldScene } from '../builder/js/sld.js';
import * as SL from '../builder/js/sldedit.js';
import { arrange } from '../builder/js/arrange.js';
import { runChecks } from '../builder/js/checks.js';
import { ruleIssues, itemFoot, gapBetween } from '../builder/js/rules.js';
import { fixesOf, addEarthing } from '../builder/js/fixes.js';
import { schedule } from '../builder/js/schedule.js';
import { setVoltage } from '../builder/js/ui/standard.js';

const verbose = process.argv.includes('--verbose');
const WORKS = { building: true, roads: true, trenches: true, kiosks: true, lights: true, cameras: true };   // (picked in Arrange)
let n = 0, bad = 0;
const ok = (name, pass, detail) => { n++; if (!pass) bad++; if (!pass || verbose) console.log((pass ? '  ok   ' : '  FAIL ') + name + (pass || detail == null ? '' : ': ' + detail)); };
const found = d => { const S = layout(d); sldScene(S, d); return { S, C: runChecks(S, d, ruleIssues(d, S)) }; };
const errsOf = d => found(d).C.filter(c => c.sev === 'error').map(c => c.title);
const units = d => d.items.filter(i => i.type === 'tx3');

/* Drawn as a reader draws it: the HV yard and two lines, the two lower levels (a yard, or an indoor
   board), the transformers on the HV busbar, and a run from each lower winding to its busbar */
function draw(kvs, count, boards, order = 'levels') {
  const d = normalise(Object.assign(blankDesign(), { arr: { fresh: true } }));
  const hit = () => sldScene(layout(d), d).hit;
  const drop = (part, m, o) => { const sig = SL.sigOf(d), t = SL.dropTarget(d, hit(), part, { m, o, kind: 'sld' }); if (t.warn) throw new Error(t.warn); const r = SL.applyDrop(d, part, t); SL.track(d, sig, true); return r && (r.id || r); };
  drop({ kind: 'yard' }, [0, 0], null);
  const hv = d.yards[0], low = []; setVoltage(hv, kvs[0]);
  for (let i = 0; i < 2; i++) drop({ kind: 'bay', type: 'line' }, [1000, 0], hv.buses[0].id);
  const levels = () => { for (const k of [0, 1]) { const had = new Set(d.yards.map(y => y.id)); drop({ kind: boards[k] ? 'board' : 'yard' }, [0, 400 + 500 * k], null); const y = d.yards.find(v => !had.has(v.id)); setVoltage(y, kvs[k + 1]); low.push(y); } };
  if (order === 'levels') levels();
  for (let i = 0; i < count; i++) drop({ kind: 'item', type: 'tx3' }, [1000, 0], hv.buses[0].id);
  if (order !== 'levels') levels();
  for (const [k, w] of ['mv', 'lv'].entries()) for (const T of hit().terms.filter(t => t.w === w)) {
    const sig = SL.sigOf(d), t = SL.wireTarget(d, hit(), { kind: 'term', item: T.item, w }, { m: [T.x, T.y + 10], o: low[k].buses[0].id, kind: 'sld' });
    if (t.warn != null) throw new Error(w + ': ' + t.warn);
    SL.applyWire(d, t); SL.track(d, sig, true);
  }
  for (const y of low) for (let i = 0; i < 3; i++) drop({ kind: 'bay', type: 'cable' }, [5000, 0], y.buses[0].id);
  arrange(d, WORKS);
  return d;
}

const SITES = [[[132, 33, 11], 2, [0, 1]], [[220, 66, 33], 2, [0, 0]], [[132, 33, 11], 2, [1, 1]], [[110, 35, 10], 3, [0, 1]], [[220, 132, 20], 1, [0, 1]], [[150, 20, 20], 2, [1, 1]], [[132, 66, 11], 2, [0, 1], 'units']];
let site;
for (const a of SITES) {
  const name = a[0].join('/') + ' kV, ' + a[1] + ' off' + (a[3] ? ', drawn before its levels' : '');
  let d; try { d = draw(...a); } catch (e) { ok(name, false, e.stack.split('\n').slice(0, 3).join(' ')); continue; }
  site = site || d;
  const { S, C } = found(d), e = C.filter(c => c.sev === 'error');
  ok(name + ': no error', !e.length, e.map(c => c.title + ' (' + (c.text || '') + ')').join('; '));
  const warns = C.filter(c => c.sev === 'warn' && c.code !== 'no-shield');   // (its lightning protection is the reader's to place)
  ok(name + ': nothing to put right but its lightning protection', !warns.length, warns.map(c => c.title).join('; '));
  ok(name + ': every winding feeds its level', units(d).length === a[1] && units(d).every(t => ['hv', 'mv', 'lv'].every((w, k) => d.yards.some(y => y.kv === a[0][k] && y.bays.some(b => b.feeds && b.feeds.item === t.id && b.feeds.w === w)))));
  const T = units(d).map(t => itemFoot(S.items[t.id]));
  ok(name + ': the units stand clear of each other', T.every((p, i) => T.every((q, j) => i >= j || gapBetween(p, q) > 0)));
  const kept = normalise(JSON.parse(JSON.stringify(d)));
  ok(name + ': the same once saved and opened', JSON.stringify(kept) === JSON.stringify(normalise(clone(kept))) && errsOf(kept).length === 0, errsOf(kept).join('; '));
}

/* What is wrong with it is told, and is not there before */
const base = found(site).C.map(c => c.code), t0 = d => units(d)[0];
const told = (name, mut, code) => { const d = clone(site); mut(d, t0(d)); const l = found(d).C.map(c => c.code); ok(name + ' [' + code + ']', !base.includes(code) && l.includes(code), l.join()); return d; };
told('a lower winding rated above the HV', (d, t) => { t.P.mvaM = 90; }, 'winding-mva');
told('the MV and LV voltages the wrong way round', (d, t) => { t.P.mv = 11; t.P.lv = 33; }, 'winding-kv');
told('a feed at the voltage of the other winding', (d, t) => { t.P.mv = 11; t.P.lv = 33; }, 'feed-kv');
// (a hall's cables to open bushings come up in sealing ends beside the unit, which is no mismatch)
{ const d = clone(site), t = t0(d); t.P.lvTerm = 'bush'; const { S, C } = found(d), b = d.yards.flatMap(y => y.bays).find(b => b.feeds && b.feeds.item === t.id && b.feeds.w === 'lv');
  ok('open bushings on a level fed by cable have sealing ends', S.ends.some(e => e.item === t.id && e.o === b.id) && !C.some(c => c.code === 'end-mismatch'), C.map(c => c.code).join()); }
told('a bay that ends in sealing ends before open bushings', (d, t) => { t.P.mvTerm = 'bush'; }, 'end-mismatch');
told('a bund too small for its oil', (d, t) => { t.P.bundD = 0.1; }, 'bund');
{ // Two units too near for their oil: the wall offered between them puts it right
  const d = told('two units too near for their oil', (e, t) => { t.x += 9; }, 'oil-tx'), { S, C } = found(d), c = C.find(v => v.code === 'oil-tx'), f = c && fixesOf(S, d, c)[0];
  if (f) f.run(d);
  ok('a fire wall between them puts it right', f && !found(d).C.some(v => v.code === 'oil-tx'));
}
{ // Impedances that no winding arrangement gives
  const d = clone(site); Object.assign(t0(d).P, { z: 10, zhl: 6, zml: 30 }); const l = found(d).C.map(c => c.code);
  ok('impedances that do not go together [winding-z]', l.includes('winding-z'), l.join());
}

/* Earthing: a resistor on each star, an earthing transformer on the delta, each its own */
{ const d = clone(site), t = t0(d); addEarthing(d, t, 'ner'); addEarthing(d, t, 'zig');
  const M = d.items.find(i => i.id === t.nerM), E = d.items.find(i => i.id === t.et);
  ok('the MV neutral has a resistor and the delta an earthing transformer', M && M.type === 'ner' && +M.P.un === 33 && E && E.type === 'zig' && +E.P.hv === 11 && !t.ner, JSON.stringify([t.ner, t.nerM, t.et]));
  ok('neither brings an error', !errsOf(d).length, errsOf(d).join('; ')); }
{ const d = clone(site), t = t0(d); t.P.vector = 'YNyn0yn0+d11'; addEarthing(d, t, 'ner'); addEarthing(d, t, 'ner');
  ok('two stars take a resistor each', t.ner && t.nerM && t.ner !== t.nerM && !errsOf(d).length, JSON.stringify([t.ner, t.nerM]) + errsOf(d).join('; ')); }
{ const S = schedule(layout(site), site), s = JSON.stringify(S); ok('it is in the schedule by its name and three ratings', /[Tt]hree-winding/.test(s) && /60\/60\/20/.test(s) && /132\/33\/11/.test(s)); }

/* One dropped on each ready design, then Arrange: nothing broken */
const T = JSON.parse(fs.readFileSync(new URL('../builder/templates.json', import.meta.url)));
for (const [id, t] of Object.entries(T)) {
  const d = normalise(clone(t.design || t)), hv = d.yards[0];
  const target = SL.dropTarget(d, sldScene(layout(d), d).hit, { kind: 'item', type: 'tx3' }, { m: [1e5, 0], o: hv.buses[0].id, kind: 'sld' });
  if (target.warn) { ok(id + ': one more unit', false, target.warn); continue; }
  const sig = SL.sigOf(d); SL.applyDrop(d, { kind: 'item', type: 'tx3' }, target); SL.track(d, sig, true); arrange(d, WORKS);
  const e = errsOf(d); ok(id + ': a three-winding unit dropped on its busbar and arranged', units(d).length === 1 && !e.length, e.join('; '));
}

console.log(n - bad + '/' + n + ' passed');
process.exit(bad ? 1 : 0);
