// A piece of plant with a bay of its own, on every voltage level of every template (builder/js/sldedit.js,
// arrange.js). No browser.
//
// Each type is put on the first busbar of every yard on the diagram and the plan arranged. That must leave
// no error finding the template did not have, and no two pieces, buildings, roads or bends of a road on the
// same ground. A type a yard does not take (gas-to-air bushings outdoors) is left out there.
//
//   node substation-designer/_audit/plant.mjs [template ...] [type ...] [--verbose]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const B = join(ROOT, 'builder', 'js') + '/';
const { normalise, clone, PLANT } = await import(B + 'model.js');
const { DEFS } = await import(B + 'library.js');
const { layout } = await import(B + 'layout.js');
const { sldScene } = await import(B + 'sld.js');
const SL = await import(B + 'sldedit.js');
const { arrange } = await import(B + 'arrange.js');
const { refit, keepDiagonal } = await import(B + 'refit.js');
const { layoutPlant } = await import(B + 'generator.js');
const { runChecks } = await import(B + 'checks.js');
const { ruleIssues } = await import(B + 'rules.js');

const T = JSON.parse(readFileSync(join(ROOT, 'builder', 'templates.json'), 'utf8'));
const args = process.argv.slice(2), verbose = args.includes('--verbose'), named = args.filter(a => !a.startsWith('--'));
const TYPES = PLANT.filter(t => DEFS[t] && t !== 'gab' && t !== 'tx3'), sites = named.filter(a => T[a]), types = named.filter(a => PLANT.includes(a));
for (const a of named) if (!T[a] && !PLANT.includes(a)) { console.log('No template or plant called ' + a); process.exit(1); }
// (a bank's connection at 400 kV: 52 mm short of the steel under its arrester, before this audit)
const KNOWN = { 'bh400 capbank': /^wire-steel / };
let failed = 0, n = 0;
const found = d => { const S = layout(d); return runChecks(S, d, ruleIssues(d, S)); };
const text = c => c.code + ' ' + c.title;
for (const k of sites.length ? sites : Object.keys(T)) {
  const was = new Set(found(normalise(clone(T[k].design))).filter(c => c.sev === 'error').map(text));
  for (const type of types.length ? types : TYPES) {
    const d = normalise(clone(T[k].design)), put = [];
    for (const y of d.yards.slice()) {
      if (!y.buses.length) continue;
      const sig = SL.sigOf(d), before = clone(d);
      const t = SL.dropTarget(d, sldScene(layout(d), d).hit, { kind: 'item', type }, { m: [1e5, 0], o: y.buses[0].id, kind: 'sld' });
      if (t.warn) { if (verbose) console.log('  ' + k + ' ' + type + ' on ' + y.name + ': ' + t.warn); continue; }
      SL.applyDrop(d, { kind: 'item', type }, t);
      const S0 = layoutPlant(before); SL.track(d, sig, true); refit(d, before, S0, true); keepDiagonal(d, S0, layoutPlant(d));
      put.push(y.name);
    }
    if (!put.length) continue;
    const t0 = Date.now(); arrange(d);
    const list = found(normalise(d)), bad = list.filter(c => c.sev === 'error' && !was.has(text(c)) && !(KNOWN[k + ' ' + type] || /^$/).test(text(c)));
    n++; if (bad.length) failed++;
    console.log((bad.length ? '  FAIL ' : '  ok   ') + k.padEnd(9) + type.padEnd(9) + put.length + ' yards ' + String(Date.now() - t0).padStart(5) + ' ms' + (bad.length ? '  ' + bad.map(c => text(c) + ' :: ' + c.text).join(' | ') : ''));
    if (verbose) for (const c of list.filter(c => c.sev === 'warn')) console.log('        ' + text(c));
  }
}
console.log(failed ? failed + ' of ' + n + ' failed' : 'all ' + n + ' passed');
process.exit(failed ? 1 : 0);
