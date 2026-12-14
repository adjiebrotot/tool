/* The component pages' files: every variant of every component in components-list.mjs at every
   size, made by the builder itself, so a download is the same piece the tool draws.

     node substation-designer/_build/components-assets.mjs [slug ...] [--no-render]

   Needs a static server over the repo root (PORT, default 8765; `python3 -m http.server 8765`)
   and three.js from its CDN. No download is stored: a page makes its DXF and GLB files on click
   from the builder's own code (components/cad.js), the same code this script measures with.
   For each variant at the size its page shows (main) it writes, under components/<slug>/img/:

   and for the size a page shows (main), under components/<slug>/img/:

     <base>.svg      the outline drawing at 1:50 on white
     <base>.webp     a 3D render on a transparent background (--no-render skips it)

   and _build/components.json: each component's parameters with their labels, units and defaults
   at every size in components-list.mjs, and the overall size of the piece, for the pages.
   Re-run after changing a part in builder/js/parts/, then components-pages.mjs. */

import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { COMPONENTS, fileBase } from './components-list.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(HERE, '..');
const PORT = process.env.PORT || 8765;
const args = process.argv.slice(2);
const noRender = args.includes('--no-render');
const only = args.filter(a => !a.startsWith('--'));
const list = only.length ? COMPONENTS.filter(c => only.includes(c.slug)) : COMPONENTS;
const JSON_OUT = path.join(HERE, 'components.json');
const data = fs.existsSync(JSON_OUT) ? JSON.parse(fs.readFileSync(JSON_OUT, 'utf8')) : {};

const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(`http://127.0.0.1:${PORT}/substation-designer/builder/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.SDB && window.SDB.S && window.SDB.view3d);

/* ---- In the builder: one piece on its own ------------------------------------------------- */
async function make(type, kv, P, name) {
  return page.evaluate(async ({ type, kv, P, name }) => {
    const { outline, model } = await import('../components/cad.js');
    const { views, P: R } = await outline(type, kv, P);
    const buf = new Uint8Array(await model(type, kv, P, name));
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    const plan = views[0].bb, front = views[1].bb, side = views[2].bb;
    return { glb: btoa(bin), views, P: R, size: { L: plan.x1 - plan.x0, W: plan.y1 - plan.y0, H: Math.max(front.y1, side.y1) } };
  }, { type, kv, P, name });
}

async function paramsOf(type) {
  return page.evaluate(async type => {
    const { DEFS } = await import('./js/library.js');
    const d = DEFS[type];
    return { name: d.name, desig: d.desig, kind: d.kind, params: d.params.map(p => ({ k: p.k, label: p.label, unit: p.unit || '', tip: p.tip || '', opts: p.opts || null, text: !!p.text })) };
  }, type);
}

/* ---- SVG for the page: the three views at 1:50 on white ----------------------------------- */
function svgSheet(views) {
  const k = 20, pad = 8, gap = 14;   // paper mm per metre at 1:50, margins
  let x = pad, H = 0;
  const parts = [];
  const f = v => v.toFixed(1);
  for (const v of views) {
    const { bb } = v, w = (bb.x1 - bb.x0) * k, h = (bb.y1 - bb.y0) * k;
    H = Math.max(H, h);
    parts.push({ v, x, w, h });
    x += w + gap;
  }
  const SW = x - gap + pad, SH = H + pad * 2 + 12;
  let g = '';
  for (const { v, x, w, h } of parts) {
    const { bb } = v, top = pad + (H - h);
    const X = u => x + (u - bb.x0) * k, Y = u => top + (bb.y1 - u) * k, P2 = p => f(X(p[0])) + ',' + f(Y(p[1]));
    for (const s of v.sh.slice().sort((a, b) => b.d - a.d)) {
      const cls = s.cls === 'cond' ? 'c' : s.cls === 'conc' ? 'f' : s.cls === 'ins' ? 'i' : s.sub || s.cls === 'thin' || s.cls === 'sym' ? 't' : 'e';
      const dash = s.hid ? ' stroke-dasharray="3 1.6"' : '';
      if (s.t === 'circle') g += `<circle class="${cls}" cx="${f(X(s.c[0]))}" cy="${f(Y(s.c[1]))}" r="${f(Math.max(0.1, s.r * k))}"${dash}/>`;
      else if (s.t === 'ring') g += `<circle class="${cls} o" cx="${f(X(s.c[0]))}" cy="${f(Y(s.c[1]))}" r="${f(s.r * k)}"/><circle class="${cls} o" cx="${f(X(s.c[0]))}" cy="${f(Y(s.c[1]))}" r="${f(s.r0 * k)}"/>`;
      else if (s.pts && s.pts.length > 1) g += `<${s.t === 'line' || s.open ? 'polyline' : 'polygon'} class="${cls}${s.t === 'line' || s.open ? ' o' : ''}" points="${s.pts.map(P2).join(' ')}"${dash}/>`;
    }
    if (v.name !== 'PLAN') g += `<line class="gl" x1="${f(x - 4)}" y1="${f(Y(0))}" x2="${f(x + w + 4)}" y2="${f(Y(0))}"/>`;
    g += `<text x="${f(x + w / 2)}" y="${f(pad + H + 9)}">${v.name}</text>`;
  }
  const css = 'polygon,circle{fill:#fff;stroke:#1d2430;stroke-width:.45;stroke-linejoin:round}polyline,.o{fill:none;stroke:#1d2430;stroke-width:.45}.c{stroke:#1f4fa3}.f{stroke:#7a7f87}.i{stroke:#8a3b20}.t{stroke-width:.2}.gl{stroke:#1d2430;stroke-width:.7}text{font:600 5px Arial,sans-serif;fill:#1d2430;text-anchor:middle;letter-spacing:.04em}';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(SW)} ${f(SH)}" width="${Math.round(SW * 3)}" height="${Math.round(SH * 3)}"><style>${css}</style><rect width="100%" height="100%" fill="#fff"/>${g}</svg>`;
}

/* ---- A 3D render of the GLB on a transparent background ----------------------------------- */
let rpage = null;
async function render(glbPath, out) {
  if (!rpage) {
    rpage = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    rpage.on('pageerror', e => errs.push('render: ' + e));
    await rpage.goto(`http://127.0.0.1:${PORT}/substation-designer/_build/render.html`, { waitUntil: 'domcontentloaded' });
    await rpage.waitForFunction(() => window.showGLB);
  }
  const url = '/' + path.relative(path.join(TOOL, '..'), glbPath).split(path.sep).join('/');
  await rpage.evaluate(u => window.showGLB(u), url);
  const png = out.replace(/\.webp$/, '.png');
  await rpage.screenshot({ path: png, omitBackground: true, clip: { x: 0, y: 0, width: 1200, height: 900 } });
  // Trim the empty margin, keep a little air, and write webp (Pillow)
  execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA')
bb = im.getbbox()
pad = 24
im = im.crop((max(0, bb[0]-pad), max(0, bb[1]-pad), min(im.width, bb[2]+pad), min(im.height, bb[3]+pad)))
im.save(sys.argv[2], 'WEBP', quality=82, method=6)
`, png, out]);
  fs.unlinkSync(png);
}

/* ---- Every component ---------------------------------------------------------------------- */
const TMP = fs.mkdtempSync(path.join(HERE, '.render-'));
for (const C of list) {
  const dir = path.join(TOOL, 'components', C.slug);
  fs.mkdirSync(path.join(dir, 'img'), { recursive: true });
  const meta = await paramsOf(C.type);
  const rec = { ...meta, files: {} };
  for (const V of C.variants) {
    for (const Z of C.sizes) {
      const base = fileBase(C, V, Z);
      const title = [C.name, V.label, Z.label].filter(Boolean).join(', ');
      const r = await make(C.type, Z.kv || 132, Object.assign({}, Z.P || {}, V.P), title);
      const glb = Buffer.from(r.glb, 'base64');
      rec.files[base] = { variant: V.id, size: Z.id, title, P: r.P, dims: { L: +r.size.L.toFixed(2), W: +r.size.W.toFixed(2), H: +r.size.H.toFixed(2) }, glb: glb.length };
      if (Z.id === C.main) {
        fs.writeFileSync(path.join(dir, 'img', base + '.svg'), svgSheet(r.views));
        if (!noRender) {
          const g = path.join(TMP, base + '.glb');
          fs.writeFileSync(g, glb);
          await render(g, path.join(dir, 'img', base + '.webp'));
        }
      }
      console.log(base, (glb.length / 1024).toFixed(0) + ' KB GLB');
    }
  }
  data[C.slug] = rec;
}
fs.rmSync(TMP, { recursive: true, force: true });
fs.writeFileSync(JSON_OUT, JSON.stringify(data, null, 1));
if (errs.length) console.log('page errors:\n' + errs.join('\n'));
await browser.close();
