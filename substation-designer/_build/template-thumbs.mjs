/* The Quick Builder's template pictures (the start dialog's Templates), drawn once here instead
   of in the reader's browser: each template generated, laid out and drawn on its plan by the
   builder itself, cropped to the site, and saved for the day and the night theme as

     builder/img/tpl/<template id>-light.webp, <template id>-dark.webp

     node substation-designer/_build/template-thumbs.mjs [template id ...]

   Needs a static server over the repo root (PORT, default 8765; `python3 -m http.server 8765`).
   Re-run after changing a template (generator.js TEMPLATES) or how the plan is drawn. */

import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', 'builder', 'img', 'tpl');
const PORT = process.env.PORT || 8765;
const only = process.argv.slice(2);
const W = 400, H = 250;   // CSS px; drawn at 2 px each
fs.mkdirSync(OUT, { recursive: true });

const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(`http://127.0.0.1:${PORT}/substation-designer/builder/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.SDB && window.SDB.S);
const ids = await page.evaluate(async () => (await import('./js/generator.js')).TEMPLATES.map(t => t.id));
for (const id of ids.filter(i => !only.length || only.includes(i))) {
  await page.evaluate(async ({ id, W, H }) => {
    const [{ TEMPLATES, generate }, { layout }, { draw }] = await Promise.all([import('./js/generator.js'), import('./js/layout.js'), import('./js/sheet.js')]);
    const t = TEMPLATES.find(x => x.id === id);
    const d = generate(t.o);
    d.draw.sheetOn = false; d.draw.labels = false; d.draw.dims = false;
    const S = layout(d);
    const out = draw(S, d, 'plan', { idp: 'sdT' + id });
    // The site, not the empty sheet round it, at 16:10
    const r = out.map, x0 = r.ox - 2, y0 = r.oy - d.site.D * r.k - 2, w = d.site.W * r.k + 4, hh = d.site.D * r.k + 4;
    let w2 = w, h2 = hh;
    if (w2 / h2 < 1.6) w2 = h2 * 1.6; else h2 = w2 / 1.6;
    const vb = (x0 - (w2 - w) / 2).toFixed(1) + ' ' + (y0 - (h2 - hh) / 2).toFixed(1) + ' ' + w2.toFixed(1) + ' ' + h2.toFixed(1);
    const svg = out.svg.replace(/viewBox="[^"]*"/, 'viewBox="' + vb + '" preserveAspectRatio="xMidYMid meet"').replace(/<g class="sd-overlay"><\/g>/, '').replace(/ data-o="[^"]*"/g, '');
    let box = document.getElementById('tplShot');
    if (!box) {
      box = document.createElement('div');
      box.id = 'tplShot';
      box.className = 'sdb-tpl-thumb';
      box.style.cssText = `position:fixed;left:0;top:0;z-index:99999;width:${W}px;height:${H}px;border:0;border-radius:0`;
      document.body.appendChild(box);
    }
    box.innerHTML = svg;
  }, { id, W, H });
  for (const theme of ['light', 'dark']) {
    await page.evaluate(light => document.body.classList.toggle('light', light), theme === 'light');
    await page.waitForTimeout(150);
    const png = path.join(OUT, `${id}-${theme}.png`), webp = png.replace(/\.png$/, '.webp');
    await page.locator('#tplShot').screenshot({ path: png });
    execFileSync('python3', ['-I', '-c', 'import sys\nfrom PIL import Image\nImage.open(sys.argv[1]).convert("RGB").save(sys.argv[2], "WEBP", quality=80, method=6)', png, webp]);
    fs.unlinkSync(png);
    console.log(path.relative(path.join(HERE, '..'), webp), (fs.statSync(webp).size / 1024).toFixed(0) + ' KB');
  }
}
if (errs.length) console.log('page errors:\n' + errs.join('\n'));
await browser.close();
