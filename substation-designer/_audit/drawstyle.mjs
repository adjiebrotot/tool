// node substation-designer/_audit/drawstyle.mjs   (WORDS=1: the Indonesian words alone, in seconds)
// The drawing style (builder/js/drawstyle.js, the Drawing style modal):
//   1. a design without style keys reads as the old drawings did, and bad keys are dropped;
//   2. figures, levels, scales and dates come out the way each standard and language writes them;
//   3. every template draws on every standard, language and unit with nothing undefined;
//   4. every word the sheets print in Bahasa Indonesia is given in Indonesian (the names a reader
//      typed aside), listing any that is not, the brownfield design and every arrangement of
//      _audit/brownfield.mjs among them; and every rule has its title for the deviations.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layout } from '../builder/js/layout.js';
import { normalise } from '../builder/js/model.js';
import { draw, viewsOf } from '../builder/js/sheet.js';
import { dxf } from '../builder/js/dxf.js';
import { generate } from '../builder/js/generator.js';
import * as DS from '../builder/js/drawstyle.js';
import { idKnown } from '../builder/js/drawwords.js';
import { runChecks } from '../builder/js/checks.js';
import { ruleIssues } from '../builder/js/rules.js';
import { FOUND } from '../builder/js/findwords.js';
import { brownfield, arrangementsByHand } from './brownfield.mjs';

const presets = JSON.parse(readFileSync(new URL('../builder/templates.json', import.meta.url)));
let n = 0;

/* 1. Old designs and bad keys */
const base = DS.styleOf({ draw: { sheet: 'A1' } });
assert.equal(base.std, 'iso'); assert.equal(base.lang, 'en-AU'); assert.equal(base.units, 'metric'); assert.equal(base.dimu, 'm');
assert.equal(base.dec, '.'); assert.equal(base.case, 'upper'); assert.equal(base.pal, 'std');
for (const k of DS.SHOW_KEYS) assert.equal(base[k], true, k);
const dirty = normalise({ yards: [], items: [], draw: { std: 'din', lang: 'fr', units: 'parsec', tsize: 9, lw: '1.4', pal: 'custom', col: { paper: 'nope', ink: '#000' }, notes: 'no', zones: false, font: 'comic' } });
assert.equal(dirty.draw.std, undefined); assert.equal(dirty.draw.lang, undefined); assert.equal(dirty.draw.units, undefined); assert.equal(dirty.draw.tsize, undefined);
assert.equal(dirty.draw.lw, 1.4); assert.equal(dirty.draw.col.paper, '#FFFFFF'); assert.equal(dirty.draw.col.ink, '#000000');
assert.equal(dirty.draw.notes, undefined); assert.equal(dirty.draw.zones, false); assert.equal(dirty.draw.font, undefined);
// An untouched design saves no style key
const plain = normalise(JSON.parse(JSON.stringify(presets.zone132.design)));
for (const k of DS.LOOK_KEYS.concat(DS.SHOW_KEYS, ['screen'])) assert.equal(plain.draw[k], undefined, k);
n++;

/* 2. Figures */
const S = o => DS.styleOf({ draw: o });
assert.equal(DS.len(12.5, base), '12.50');
assert.equal(DS.len(12.5, S({ std: 'as' })), '12500');
assert.equal(DS.len(12.5, S({ units: 'imperial' })), '41\'-0"');
assert.equal(DS.ftin(0.03), '1.2"');
assert.equal(DS.level(8.5, base), '+8.500'); assert.equal(DS.level(0, base, true), '±0.000');
assert.equal(DS.level(8.5, S({ std: 'as' })), 'RL 8.500'); assert.equal(DS.level(8.5, S({ std: 'asme' })), 'EL. 8.500');
assert.equal(DS.scaleText(500, base), '1:500'); assert.equal(DS.scaleText(96, S({ units: 'imperial' })), '1/8" = 1\'-0"'); assert.equal(DS.scaleText(240, S({ units: 'imperial' })), '1" = 20\'-0"');
assert.equal(DS.dateText('2026-12-19', base), '19 Dec 2026'); assert.equal(DS.dateText('2026-12-19', S({ lang: 'en-US' })), '12/19/2026'); assert.equal(DS.dateText('2026-12-19', S({ lang: 'id' })), '19 Des 2026');
const idm = S({ lang: 'id', case: 'mixed' });
assert.equal(DS.say('Lettering to AS 1100.101, 2.5 mm and 1,250.5 m', idm).includes('AS 1100.101'), true);
assert.equal(DS.say('Bay width 12.90 m', S({ dec: ',', case: 'mixed' })), 'Bay width 12,90 m');
assert.equal(DS.say('0.2S, 5P20, IEEE C37.2', S({ dec: ',' })), '0,2S, 5P20, IEEE C37.2');
assert.equal(DS.say('150 mm crushed rock', S({ units: 'imperial', case: 'mixed' })), '5.9" crushed rock');
assert.equal(DS.caps('132 kV, 1 s, 0.2S'), '132 kV, 1 s, 0.2S');
assert.equal(DS.say('Busbar earth', S({ lang: 'en-US', case: 'mixed' })), 'Bus ground');
assert.equal(DS.sheetFor('asme', 'A1'), 'D'); assert.equal(DS.sheetFor('iso', 'E'), 'A0'); assert.equal(DS.sheetFor('asme', 'auto'), 'auto');
assert.equal(DS.matchTemplate({ std: 'asme', lang: 'en-US', units: 'imperial', phases: 'ABC' }).id, 'us');
assert.equal(DS.matchTemplate({}).id, 'abt');
n++;

/* 3. Every template on every standard, language and unit */
const looks = [{}, ...DS.TEMPLATES.map(t => t.style), { term: 'tick', dimText: 'horiz', pal: 'blue', case: 'mixed', font: 'verdana' },
  { zones: false, north: false, sbar: false, legend: false, notes: false, ctab: false, etab: false, kplan: false, refs: false, revs: false }];
let sheets = 0;
// WORDS=1 skips this part, for a quick look at the words alone
if (!process.env.WORDS) for (const [id, p] of Object.entries(presets)) for (const look of looks) {
  const src = JSON.parse(JSON.stringify(p.design));
  Object.assign(src.draw, look, { sheet: DS.sheetFor(look.std || 'iso', src.draw.sheet) });
  const d = normalise(src), sc = layout(d);
  for (const v of viewsOf(sc).map(x => x.id).concat('sld')) {
    const a = draw(sc, d, v, { print: true }).svg, b = draw(sc, d, v, {}).svg;
    assert.ok(!/NaN|undefined/.test(a + b), id + ' ' + v + ' ' + JSON.stringify(look));
    sheets++;
  }
  assert.ok(!/NaN|undefined/.test(dxf(sc, d, 'plan', {})), id + ' dxf');
}
n++;

/* 4. The Indonesian words */
const seen = new Set();
DS.collectWords(seen);
const designs = Object.values(presets).map(p => p.design);
for (const o of [{ kv: 132, scheme: 'dbb', lines: 2, txs: 2, lvMode: 'indoor' }, { kv: 275, scheme: 'bh', lines: 4, txs: 2 }, { kv: 33, scheme: 'sbb', lvMode: 'indoor', lines: 2, txs: 1 }]) {
  try { const g = generate(o); if (g) designs.push(g); } catch (e) { /* a refusal is not this audit's */ }
}
designs.push(brownfield(presets.sec132.design), ...arrangementsByHand());
const typed = new Set(['ABC', 'XY']);
for (const src0 of designs) for (const extra of [{ lang: 'id' }, { lang: 'id', prot: true, tl: true, egrid: true, std: 'as' }]) {
  const src = JSON.parse(JSON.stringify(src0));
  Object.assign(src.draw, extra);
  const d = normalise(src), sc = layout(d);
  for (const k of ['title', 'project', 'client', 'site', 'status', 'drawn', 'checked', 'approved', 'designed']) if (d.meta[k]) typed.add(d.meta[k]);
  runChecks(sc, d, ruleIssues(d, sc));
  for (const v of viewsOf(sc, d).map(x => x.id).concat('sld')) draw(sc, d, v, { print: true });
}
DS.collectWords(null);
const UNITS = /\b(kV|kA|kVA|MVA|MVAr|Mvar|var|varh|mm|mH|pF|Hz|XLPE|ONAN|ONAF|OFAF|ODAF|OLTC|Cu|SF6|Dyn\d+|YN\w+|Ur|Um|LIWV|SIWV|IEC|IEEE|ANSI|NER\d*|CAM\d*|FGL|FFL|RL|EL|ft|in|AVR)\b/g;
const english = t => /[a-z]{3,}/i.test(t.replace(UNITS, '')) && !/^\d+[A-Z]+$/.test(t) && !/^\d{1,2} \w{3} \d{4}$/.test(t);
const missing = [...new Set([...seen].map(t => t.replace(/\u2063/g, '').trim()))]
  .filter(t => t && english(t) && !typed.has(t) && !idKnown(t)).sort();
if (missing.length) {
  console.log('Not in Indonesian yet (' + missing.length + '):');
  for (const t of missing.slice(0, 200)) console.log('  ' + JSON.stringify(t));
}
assert.equal(missing.length, 0, missing.length + ' texts on the Indonesian sheets are still in English');
// Every rule that can be accepted as a deviation has its title for the drawing, in both languages
const codes = new Set();
for (const f of ['checks', 'rules', 'conductors', 'clearances']) for (const m of readFileSync(new URL('../builder/js/' + f + '.js', import.meta.url), 'utf8').matchAll(/\badd\((?:'(error|warn|block)', '([a-z-]+)'|'([a-z-]+)', '(error|warn)')/g)) codes.add(m[2] || m[3]);
assert.ok(codes.size > 90, 'the rules are read from the source');
assert.deepEqual([...codes].filter(c => !FOUND[c] || FOUND[c].length !== 2), [], 'rules without a title for the drawing');
n++;

console.log('drawstyle: ' + n + ' sections passed, ' + sheets + ' sheets drawn in every look, ' + seen.size + ' texts checked in Indonesian');
