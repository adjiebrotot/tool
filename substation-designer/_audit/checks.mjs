/* Every template through the Quick Builder, laid out, checked and drawn, with what the checks
   found: a regression net for any change to a part, the layout, the rules or the sheet.

     node substation-designer/_audit/checks.mjs [template ...] [--verbose]

   Needs a static server over the repo root (PORT, default 8765). Prints, per template, the
   number of errors, warnings and rule findings and (with --verbose, or for errors always)
   their titles; draws every sheet of the template (plan, SLD, each section and elevation) and
   fails on any exception or page error. Exit code 1 when a template throws, a sheet fails to
   draw, or the page logs an error. */

import pw from '/opt/node22/lib/node_modules/playwright/index.js';

const args = process.argv.slice(2);
const verbose = args.includes('--verbose');
const want = args.filter(a => !a.startsWith('--'));
const PORT = process.env.PORT || 8765;

const browser = await pw.chromium.launch();
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/report-only Content Security Policy/.test(m.text())) errs.push(m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/substation-designer/builder/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.SDB && window.SDB.S);

const res = await page.evaluate(async ({ want }) => {
  const G = await import('./js/generator.js');
  const { layout } = await import('./js/layout.js');
  const { runChecks } = await import('./js/checks.js');
  const { draw, viewsOf } = await import('./js/sheet.js');
  const out = [];
  for (const t of G.TEMPLATES) {
    if (want.length && !want.includes(t.id)) continue;
    const r = { id: t.id, err: [], warn: [], sheets: 0, fail: [] };
    try {
      const d = G.generate(t.o);
      const S = layout(d);
      for (const f of runChecks(S, d)) {
        if (f.sev === 'error') r.err.push(f.title);
        else if (f.sev === 'warn') r.warn.push(f.title);
      }
      for (const v of viewsOf(S).map(v => v.id).concat(['sld'])) {
        try { const o = draw(S, d, v, { print: true }); if (!o || !o.svg || o.svg.length < 500) r.fail.push(v + ': empty'); else r.sheets++; }
        catch (e) { r.fail.push(v + ': ' + (e && e.stack || e)); }
      }
    } catch (e) { r.fail.push('generate/layout: ' + (e && e.stack || e)); }
    out.push(r);
  }
  return out;
}, { want });

let bad = 0;
for (const r of res) {
  console.log(`${r.id.padEnd(9)} errors ${String(r.err.length).padStart(2)}  warnings ${String(r.warn.length).padStart(2)}  sheets ${r.sheets}${r.fail.length ? '  FAILED ' + r.fail.length : ''}`);
  for (const t of r.err) console.log('    error: ' + t);
  if (verbose) for (const t of r.warn) console.log('    warn:  ' + t);
  for (const f of r.fail) console.log('    FAIL:  ' + f);
  if (r.fail.length) bad++;
}
if (errs.length) { console.log('page errors:\n  ' + errs.join('\n  ')); bad++; }
await browser.close();
process.exit(bad ? 1 : 0);
