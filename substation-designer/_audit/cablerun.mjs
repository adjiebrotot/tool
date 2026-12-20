// Every template's cables routed along its trenches (builder/js/cables.js). No browser.
//
// Each cable the builder works out for a template (control multicores from bays and kiosks to the
// control building, LV supplies, transformer LV cables to the switchgear) must find a route in the
// template's trenches and ducts, and no trench may be filled past FULL of its clear section.
//
//   node substation-designer/_audit/cablerun.mjs [template ...] [--verbose]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const B = join(ROOT, 'builder', 'js') + '/';
const { normalise } = await import(B + 'model.js');
const { layout } = await import(B + 'layout.js');
const { itemFoot } = await import(B + 'rules.js');
const { cableRoutes, FULL } = await import(B + 'cables.js');

const args = process.argv.slice(2), verbose = args.includes('--verbose');
const only = args.filter(a => !a.startsWith('--'));
const T = JSON.parse(readFileSync(join(ROOT, 'builder', 'templates.json'), 'utf8'));
let bad = 0;
for (const [k, t] of Object.entries(T)) {
  if (only.length && !only.includes(k)) continue;
  const d = normalise(JSON.parse(JSON.stringify(t.design))), S = layout(d);
  const C = cableRoutes(d, S, itemFoot);
  const lost = C.list.filter(c => !c.ok), pcs = Object.entries(C.byPiece);
  const full = pcs.filter(([, b]) => b.fill > FULL + 0.005 && !b.joint);
  const maxf = Math.max(0, ...pcs.map(([, b]) => b.fill));
  console.log(k.padEnd(8) + ' ' + String(C.list.length).padStart(3) + ' cables, ' + lost.length + ' without a route | ' + pcs.length + ' trench pieces, fullest ' + Math.round(maxf * 100) + '%');
  for (const c of lost) console.log('  LOST ' + c.from.name + ' to ' + c.to.name);
  for (const [id, b] of full) console.log('  FULL ' + ((d.items.find(i => i.id === id) || {}).desig || id) + ' ' + Math.round(b.fill * 100) + '%');
  if (verbose) for (const c of C.list) console.log('  ' + c.from.name + ' to ' + c.to.name + ', ' + c.n + ' x ' + c.kind);
  bad += lost.length + full.length;
}
console.log(bad ? 'FAILED: ' + bad + ' problems' : 'Every cable has a route and no trench is over-full.');
process.exit(bad ? 1 : 0);
