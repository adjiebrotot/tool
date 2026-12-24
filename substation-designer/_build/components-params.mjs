/* The parameters of a component as its page lists them: label, unit, options and what each does,
   in the words of the builder's own tooltips. A tooltip that follows the voltage, the basis of the
   clearances or the part's other choices is read at the size the page shows, on the IEC basis.

     node substation-designer/_build/components-params.mjs

   refreshes those words in components.json after a tooltip in builder/js/parts/ changed, with no
   browser and nothing drawn again; then run components-pages.mjs. components-assets.mjs takes the
   same function for a full run. */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENTS, fileBase } from './components-list.mjs';
import { CLASSES } from '../builder/js/classes.js';
import { DEFS } from '../builder/js/library.js';

export function paramsOf(C, files) {
  const d = DEFS[C.type], Z = C.sizes.find(z => z.id === C.main) || C.sizes[0], k = CLASSES.find(c => c.kv === (Z.kv || 132));
  const P0 = (files[fileBase(C, C.variants[0], Z)] || {}).P || {}, c = { kv: k.kv, Um: k.Um, basis: 'iec' };
  const say = (t, P) => typeof t === 'function' ? t(P, c) : t;
  const params = d.params.map(p => {
    let tipOpts = null;
    // (each option's words as the builder shows them with that option chosen)
    if (p.tipOpts) for (const [v] of p.opts) { const w = (say(p.tipOpts, Object.assign({}, P0, { [p.k]: v })) || {})[v]; if (w) (tipOpts = tipOpts || {})[v] = w; }
    return { k: p.k, label: p.label, unit: p.unit || '', tip: say(p.tip, P0) || '', tipOpts, opts: p.opts || null, text: !!p.text };
  });
  return { name: d.name, desig: d.desig, kind: d.kind, params };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'components.json');
  const data = JSON.parse(fs.readFileSync(out, 'utf8'));
  for (const C of COMPONENTS) if (data[C.slug]) data[C.slug] = { ...paramsOf(C, data[C.slug].files), files: data[C.slug].files };
  fs.writeFileSync(out, JSON.stringify(data, null, 1));
  console.log('components.json: the words of ' + Object.keys(data).length + ' components');
}
