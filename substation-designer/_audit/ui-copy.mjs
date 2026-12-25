/* The words of the builder as a designer meets them, on each basis of the clearances. The ui-copy
   skill's checker reads the source; this reads what the source makes of it.

     node substation-designer/_audit/ui-copy.mjs        (needs the static server, PORT or 8765)

   1. Without a browser: every parameter tooltip of every component, at three voltages, on each basis
      and with each option chosen: within 150 characters, and naming no basis but the one in use.
   2. In the builder: the same for each kind of thing selected (its tooltips, titles and help lines),
      the site, the yard, the Quick Builder, the drawing style, the toolbar and what Arrange asks;
      no tooltip left empty, and no HV, LV, CT or the like marked for an explanation.
      LONG=1 lists the longest. */

import assert from 'node:assert/strict';
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import { DEFS, resolveParams } from '../builder/js/library.js';

const AIM = 150, OTHER = { iec: /\bAS(?:\/NZS)? ?2067|Austral/, au: /\bIEC 61936/ };
const bare = t => t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const bad = [], long = [];
function judge(where, basis, t) {
  if (t.length > AIM) bad.push(where + ' (' + basis + '): ' + t.length + ' characters: ' + t);
  if (OTHER[basis].test(t)) bad.push(where + ' (' + basis + ') names the other basis: ' + t);
  long.push([t.length, where + ': ' + t]);
}

let n = 0;
for (const d of Object.values(DEFS)) for (const basis of ['iec', 'au']) for (const [kv, Um] of [[33, 36], [132, 145], [400, 420]]) {
  const c = { kv, Um, basis, spanZ: 11, sup: 2.5, ins: 1.2, p: 3 }, R = resolveParams(d, {}, c);
  for (const p of d.params) for (const v of p.opts ? p.opts.map(o => o[0]) : [R[p.k]]) {
    const P = Object.assign({}, R, { [p.k]: v }), say = t => typeof t === 'function' ? t(P, c) : t;
    const own = (say(p.tipOpts) || {})[v], t = own ? p.opts.find(o => o[0] === v)[1] + ': ' + own : say(p.tip);
    if (t) { n++; judge(d.type + '.' + p.k, basis, bare(t)); }
  }
}
console.log(n + ' component tooltips read');

const browser = await pw.chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${process.env.PORT || 8765}/substation-designer/builder/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.SDB?.S);
  // What a root shows: its tooltips, its titles and the lines of help under its fields
  await page.evaluate(() => {
    window.wordsIn = root => {
      const out = [], put = (w, t) => { if (t != null) out.push([w, t]); };
      for (const e of root.querySelectorAll('.tip-icon')) put('tip', e.getAttribute('data-tip') || '');
      for (const e of root.querySelectorAll('[title]')) put('title', e.title);
      for (const e of root.querySelectorAll('p, .field-sub, .sdb-empty')) if (!e.closest('.sdb-chk, footer')) put('line', e.textContent);
      for (const e of root.querySelectorAll('abbr.abbr')) put('abbr', e.textContent);
      return out;
    };
  });
  const seen = async (where, basis, sel) => {
    const list = await page.evaluate(s => [...document.querySelectorAll(s)].flatMap(r => window.wordsIn(r)), sel);
    assert.ok(list.length || where === 'export', where + ': nothing found under ' + sel);
    for (const [w, t] of list) {
      if (w === 'tip' && !bare(t)) bad.push(where + ' (' + basis + ') has an empty tooltip');
      else if (w === 'abbr') { if (!['FGL', 'PLC'].includes(t)) bad.push(where + ' marks ' + t + ' for an explanation'); }
      else if (bare(t)) judge(where + ' ' + w, basis, bare(t));
    }
  };
  await seen('Quick Builder', 'iec', '#sdbStart');
  await seen('toolbar', 'iec', '#sdbTop, .sdb-toolbar, .sdb-viewbar, .sdb-stage');
  await page.evaluate(async () => (await import('./js/ui/works.js')).askWorks({ keys: ['building', 'masts', 'roads', 'trenches', 'kiosks', 'lights', 'cameras'] }, {}, () => {}));
  await seen('Arrange', 'iec', '#sdbWorks');
  await page.keyboard.press('Escape');
  for (const basis of ['iec', 'au']) {
    const ids = await page.evaluate(async basis => {
      const { blankDesign, newYard, newEl } = await import('./js/model.js');
      const { DEFS } = await import('./js/library.js');
      const app = window.SDB, d = blankDesign(), y = newYard(d, 132), bay = { id: 'b1', name: 'Line', kind: 'line', side: 1, col: 0, eq: [] };
      y.clr = { basis }; d.yards.push(y); y.bays.push(bay);
      for (const def of Object.values(DEFS)) {
        if (def.kind === 'bay') bay.eq.push(newEl(d, def.type, 5 * (bay.eq.length + 1)));
        else if (def.type === 'wire') (d.wires = d.wires || []).push({ id: 'iwire', type: 'wire', x: 100, y: 80, a: { at: [0, 0] }, b: { at: [8, 0] }, P: {} });
        else d.items.push({ id: 'i' + def.type, type: def.type, x: 60 + d.items.length % 3 * 20, y: 8 + Math.floor(d.items.length / 3) * 15, P: {} });
      }
      app.load(d, 'Words');
      document.getElementById('sdbStart').hidden = true;
      return [null, y.id, 'b1', ...[...Object.values(app.S.items), ...Object.values(app.S.wires), ...Object.values(app.S.els)].map(R => (R.item || R.el).id)];
    }, basis);
    for (const id of ids) {
      const what = await page.evaluate(id => { const app = window.SDB; app.select(id); const R = id && (app.S.items[id] || app.S.els[id] || app.S.wires[id]); return R ? R.defn.name : id ? 'yard or bay' : 'site'; }, id);
      await seen(what, basis, '.sdb-insp');
    }
  }
  assert.deepEqual(errors, [], 'page errors');
} finally { await browser.close(); }

const uniq = [...new Set(bad)];
if (process.env.LONG) for (const [k, t] of [...new Map(long.map(l => [l[1], l])).values()].sort((a, b) => b[0] - a[0]).slice(0, 25)) console.log(String(k).padStart(4) + '  ' + t);
if (uniq.length) { console.log(uniq.join('\n')); console.log('\nFAIL: ' + uniq.length); process.exit(1); }
console.log('PASS: ' + long.length + ' texts on both bases, none over ' + AIM + ' characters');
