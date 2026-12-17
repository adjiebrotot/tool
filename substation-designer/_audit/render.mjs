/* Render the Substation Designer's views for a template to PNG, for looking at by eye.

     node substation-designer/_audit/render.mjs [template ...] [--views plan,sec,side,sld,3d] [--out dir] [--prot] [--tl] [--qb '{"lvConn":"bush"}']

   Needs a static server over the repo root (PORT, default 8765; `python3 -m http.server 8765`
   from the repo root). Each sheet is drawn as it prints (draw(..., { print: true })) and
   rasterised at 2 px per paper mm; the 3D view is a screenshot of the canvas. Templates default
   to zone132 and bh400; pass ids from generator.js TEMPLATES, or "all". --prot turns on the
   single line diagram's protection and metering layer (draw.prot); --tl draws the lines and
   towers outside the fence (draw.tl); --qb lays Quick Builder options over the template's. */

import pw from '/opt/node22/lib/node_modules/playwright/index.js';
const { chromium } = pw;
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const views = opt('--views', 'plan,sec,side,sld,3d').split(',');
const prot = args.includes('--prot'); if (prot) args.splice(args.indexOf('--prot'), 1);
const tl = args.includes('--tl'); if (tl) args.splice(args.indexOf('--tl'), 1);
const qb = JSON.parse(opt('--qb', '{}'));
const out = opt('--out', path.resolve('substation-designer/_audit/out'));
const pxmm = +opt('--pxmm', '2');
const PORT = process.env.PORT || 8765;
let tpls = args.length ? args : ['zone132', 'bh400'];
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/report-only Content Security Policy/.test(m.text())) errs.push(m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/substation-designer/builder/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.SDB && window.SDB.S);
if (tpls[0] === 'all') tpls = await page.evaluate(async () => (await import('./js/generator.js')).TEMPLATES.map(t => t.id));

for (const id of tpls) {
  const list = await page.evaluate(async ({ id, prot, tl, qb }) => {
    const G = await import('./js/generator.js');
    const t = G.TEMPLATES.find(x => x.id === id);
    if (!t) throw new Error('no template ' + id);
    const d = G.generate({ ...t.o, ...qb });
    if (prot) d.draw = Object.assign({}, d.draw, { prot: true });
    if (tl) d.draw = Object.assign({}, d.draw, { tl: true });
    window.SDB.load(d, 'render ' + id);
    document.getElementById('sdbStart').hidden = true;
    const { viewsOf } = await import('./js/sheet.js');
    return viewsOf(window.SDB.S).map(v => v.id);
  }, { id, prot, tl, qb });
  const want = [];
  if (views.includes('plan')) want.push('plan');
  if (views.includes('sld')) want.push('sld');
  const secs = list.filter(v => v.startsWith('sec:'));
  if (views.includes('sec')) want.push(...secs.slice(0, 3));
  if (views.includes('side')) want.push(...list.filter(v => v.startsWith('side:')).slice(0, 1));
  for (const v of want) {
    const svg = await page.evaluate(async ({ v }) => {
      const { draw } = await import('./js/sheet.js');
      return draw(window.SDB.S, window.SDB.d, v, { print: true }).svg;
    }, { v });
    const file = path.join(out, `${id}-${v.replace(/[:]/g, '-')}`);
    fs.writeFileSync(file + '.svg', svg);
    const p2 = await browser.newPage();
    const m = svg.match(/width="([\d.]+)mm" height="([\d.]+)mm"/);
    const W = Math.round(+m[1] * pxmm), H = Math.round(+m[2] * pxmm);
    await p2.setViewportSize({ width: W, height: H });
    await p2.setContent(`<html><body style="margin:0;background:#fff">${svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, `width="${W}" height="${H}"`)}</body></html>`);
    await p2.screenshot({ path: file + '.png' });
    await p2.close();
    console.log('wrote', file + '.png');
  }
  if (views.includes('3d')) {
    await page.evaluate(() => document.querySelector('[data-view="3d"]').click());
    await page.waitForTimeout(6000);
    const file = path.join(out, `${id}-3d.png`);
    await page.screenshot({ path: file });
    console.log('wrote', file);
    await page.evaluate(() => document.querySelector('[data-view="plan"]').click());
  }
}
if (errs.length) console.log('page errors:\n' + errs.join('\n'));
await browser.close();
