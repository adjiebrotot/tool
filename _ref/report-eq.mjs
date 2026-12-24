// The downloaded report's formulas, drawn ahead of time as vectors, so a report needs no maths
// library. <tool>/report-eq.json holds the LaTeX by name; this writes <tool>/report-eq.js.
//   npm i mathjax-full@3.2.2          (anywhere outside the repository)
//   MATHJAX=<that folder>/node_modules node _ref/report-eq.mjs <tool> [--check]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const ROOT = path.resolve(import.meta.dirname, '..');
const tool = process.argv[2], check = process.argv.includes('--check');
if (!tool || !process.env.MATHJAX) { console.error('MATHJAX=<…/node_modules> node _ref/report-eq.mjs <tool> [--check]'); process.exit(2); }
const need = createRequire(path.join(path.resolve(process.env.MATHJAX), 'x.js'));
const { mathjax } = need('mathjax-full/js/mathjax.js'), { TeX } = need('mathjax-full/js/input/tex.js'), { SVG } = need('mathjax-full/js/output/svg.js');
const { liteAdaptor } = need('mathjax-full/js/adaptors/liteAdaptor.js'), { RegisterHTMLHandler } = need('mathjax-full/js/handlers/html.js');
const { AllPackages } = need('mathjax-full/js/input/tex/AllPackages.js');
const dom = liteAdaptor(); RegisterHTMLHandler(dom);
const doc = mathjax.document('', { InputJax: new TeX({ packages: AllPackages }), OutputJax: new SVG({ fontCache: 'none' }) });
const src = JSON.parse(fs.readFileSync(path.join(ROOT, tool, 'report-eq.json'), 'utf8'));
// Each letter's outline is written once, in shapes, and named in a formula as ~n~.
const out = {}, shapes = [], at = new Map();
const shape = (d) => { if (!at.has(d)) { at.set(d, shapes.length); shapes.push(d); } return '~' + at.get(d) + '~'; };
for (const [k, tex] of Object.entries(src)) {
  let svg = dom.innerHTML(doc.convert(tex, { display: !k.startsWith('s_') }));
  if (/data-mjx-error|merror/.test(svg)) { console.error('LaTeX error in ' + k + ': ' + tex); process.exit(1); }
  const [x, y, w, h] = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number);
  svg = svg.replace(/^<svg[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}">`)
    .replace(/ data-[a-z-]+="[^"]*"/g, '').replace(/currentColor/g, '#1F2A3D')
    .replace(/ d="([^"]{40,})"/g, (_, d) => ` d="${shape(d)}"`);
  // em wide, em tall, and em above the baseline: the page sets the size.
  out[k] = { w: +(w / 1000).toFixed(3), h: +(h / 1000).toFixed(3), up: +(-y / 1000).toFixed(3), svg };
}
const text = `/* Written by _ref/report-eq.mjs from report-eq.json: edit that and run it again. */\nToolReport.equations(${JSON.stringify(tool)}, ${JSON.stringify(shapes)}, ${JSON.stringify(out).replace(/("[\w]+":\{"w")/g, '\n$1')});\n`;
const file = path.join(ROOT, tool, 'report-eq.js');
if (check) { const same = fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text; console.log(same ? 'up to date' : 'OUT OF DATE'); process.exit(same ? 0 : 1); }
fs.writeFileSync(file, text);
console.log(path.relative(ROOT, file), text.length, 'bytes,', Object.keys(out).length, 'formulas');
