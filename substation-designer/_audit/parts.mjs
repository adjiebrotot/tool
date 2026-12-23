/* Every parameter of every component does something you can see, and does what it does in life.

     node substation-designer/_audit/parts.mjs [type ...] [--list]

   No server or browser. First, for every parameter of every type, the piece is built at each of the
   parameter's options (or its least, default and greatest, or a text's examples, its eg) and one of
   them must change what stands in the 3D model, in some variant and at some voltage. A parameter that
   only says something (a ratio on a rating plate, a drawing tag) is in SAYS with where it shows.
   --list prints how many primitives each one changes. Then _audit/parts/<type>.mjs is run for each
   type that has one: what that parameter should do, in figures. */

import fs from 'node:fs';
import { DEFS, make, solid } from './parts/lib.mjs';

// type.key: where it shows instead
export const SAYS = JSON.parse(fs.readFileSync(new URL('./parts/says.json', import.meta.url), 'utf8'));
// Values to try in a text parameter that the model reads, unless it lists its own (eg); any other is tried with 'A' and 'B'
const TEXT = {
  'ct.ratio': ['600/1 A', '4000/1 A', '1200-600-300/1 A'],
  'ct.cores': ['0.2S', '5P20, 5P20, TPY, TPY, 0.5, 0.2S'],
  'vt.ratio': ['132/√3 : 0.11/√3 kV', '132/√3 : 0.11/√3 : 0.11/√3 : 0.11/3 kV'],
  'vt.cls': ['0.2/3P', '0.1 300 VA/0.5 100 VA/3P 100 VA'],
  'cvt.ratio': ['132/√3 : 0.11/√3 kV', '132/√3 : 0.11/√3 : 0.11/√3 : 0.11/3 kV'],
  'cvt.cls': ['0.2/3P', '0.2 25 VA/3P 25 VA', '0.2 200 VA/3P 50 VA'],
};
const args = process.argv.slice(2), list = args.includes('--list'), only = args.filter(a => !a.startsWith('--'));
let bad = 0, n = 0;
const S = (type, P, kv) => solid(make(type, P, kv)).map(q => JSON.stringify(q, (k, v) => (typeof v === 'number' ? +v.toFixed(5) : v)));
for (const [type, d] of Object.entries(DEFS)) {
  if (only.length && !only.includes(type)) continue;
  // The settings a parameter may need to matter: each option or example of the others, one at a time
  const others = [{}, ...d.params.flatMap(p => (p.opts ? p.opts.map(o => o[0]) : p.eg || []).map(v => ({ [p.k]: v })))];
  for (const p of d.params) {
    let most = 0;
    const vals = P0 => { const c = make(type, P0).P[p.k]; return p.opts ? p.opts.map(o => o[0]) : p.text ? p.eg || TEXT[type + '.' + p.k] || ['A', 'B'] : [p.min, c, p.max].filter(v => v != null); };
    // (one that shows only for certain settings may need two of them at once)
    const pairs = p.when ? others.flatMap((a, i) => others.slice(1, i).map(b => ({ ...b, ...a }))) : [];
    search: for (const kv of d.kind === 'bay' ? [132, 400, 33] : [132]) for (const o of [...others, ...pairs]) {
      if (p.k in o) continue;
      const vs = vals(o), base = S(type, { ...o, [p.k]: vs[0] }, kv), was = new Set(base);
      for (const v of vs.slice(1)) { const now = S(type, { ...o, [p.k]: v }, kv); most = Math.max(most, now.filter(q => !was.has(q)).length + Math.max(0, base.length - now.length)); }
      if (most) break search;
    }
    n++;
    const says = SAYS[type + '.' + p.k];
    if (list) console.log(`${type}.${p.k}: ${most || says || 'nothing'}`);
    if (!most && !says) { bad++; console.log(`${type}.${p.k} (${p.label}) changes nothing in the model`); }
    if (most && says) console.log(`${type}.${p.k} changes ${most} primitives: take it out of says.json`);
  }
}
console.log(`${n} parameters, ${bad} that change nothing.`);
for (const f of fs.readdirSync(new URL('./parts/', import.meta.url)).filter(f => f.endsWith('.mjs') && f !== 'lib.mjs')) {
  const type = f.slice(0, -4);
  if (only.length && !only.includes(type)) continue;
  try { await import('./parts/' + f); console.log(type + ': its parameters do what they should'); } catch (e) { bad++; console.log(type + ': ' + (e.message || e).split('\n')[0] + '\n  ' + ((e.stack || '').match(/parts\/\w+\.mjs:\d+/) || [''])[0]); }
}
if (bad) process.exitCode = 1;
