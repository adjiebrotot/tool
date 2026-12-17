// Run after changes to Quick Builder layouts. The start dialog draws each template's
// sketches itself, from its options (builder/js/ui/preview.js).
// --check compares the shipped templates against freshly generated designs.
import { readFileSync, writeFileSync } from 'node:fs';
import { QB_DEFAULTS, TEMPLATES, generate } from '../builder/js/generator.js';

const file = new URL('../builder/templates.json', import.meta.url);
const rows = TEMPLATES.map(t => {
  const options = { ...QB_DEFAULTS, ...t.o };
  const design = generate(options);
  delete design.meta.date;   // normalise supplies the date on the day the template is opened
  return JSON.stringify(t.id) + ':' + JSON.stringify({ options, design });
});
const json = '{\n' + rows.join(',\n') + '\n}\n';
if (process.argv.includes('--check')) {
  if (readFileSync(file, 'utf8') !== json) throw new Error('Refresh templates with node substation-designer/_build/template-designs.mjs');
} else writeFileSync(file, json);
