/* One component on its own, as a maker's outline drawing shows it: plan, front elevation (along
   the bay, x across the page) and side elevation (across the bay, y across the page), drawn from
   the same primitives the tool's plan, sections and 3D use, plus a 3D close-up from the app.

     node substation-designer/_audit/part.mjs <type> [--kv 132] [--P '{"variant":"double"}'] [--out dir] [--no3d]

   Needs a static server over the repo root (PORT, default 8765; `python3 -m http.server 8765`).
   Writes <out>/<type>-<kv>.png (the three views, 1:50 at 4 px per paper mm by default) and
   <out>/<type>-<kv>-3d.png. Bay equipment is built with three phases at the yard's phase
   spacing; site items (transformer, building, kiosk...) on their own. */

import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const flag = k => { const i = args.indexOf(k); if (i < 0) return false; args.splice(i, 1); return true; };
const kv = +opt('--kv', '132');
const Pin = JSON.parse(opt('--P', '{}'));
const out = opt('--out', path.resolve('substation-designer/_audit/out'));
const scale = +opt('--scale', '50');
const pxmm = +opt('--pxmm', '4');
const no3d = flag('--no3d');
const type = args[0];
if (!type) { console.error('usage: part.mjs <type> [--kv 132] [--P json]'); process.exit(1); }
const PORT = process.env.PORT || 8765;
fs.mkdirSync(out, { recursive: true });

const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 950 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/report-only Content Security Policy/.test(m.text())) errs.push(m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/substation-designer/builder/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.SDB && window.SDB.S);

const res = await page.evaluate(async ({ type, kv, Pin, scale }) => {
  const { DEFS, resolveParams } = await import('./js/library.js');
  const { classOf } = await import('./js/classes.js');
  const { project, bboxOf } = await import('./js/project.js');
  const defn = DEFS[type];
  if (!defn) return { err: 'no component ' + type + '; have ' + Object.keys(DEFS).join(' ') };
  const c = Object.assign({}, classOf(kv)); c.dsType = 'cb'; c.busType = 'strung';
  const P = resolveParams(defn, Pin, c);
  const ctx = { c, ph: [-c.p, 0, c.p], W: c.W, live: [], link: null };
  const o = defn.build(P, ctx);
  const prims = o.prims;
  const k = 1000 / scale;   // paper mm per metre
  const views = [
    { name: 'PLAN', sh: project(prims, { mode: 'plan' }), flipY: true },
    { name: 'FRONT ELEVATION (along the bay)', sh: project(prims, { mode: 'elev', o: [0, 0], h: [1, 0], dmin: -1e9, dmax: 1e9 }) },
    { name: 'SIDE ELEVATION (across the bay)', sh: project(prims, { mode: 'elev', o: [0, 0], h: [0, -1], dmin: -1e9, dmax: 1e9 }) },
  ];
  let x = 15, H = 0;
  const parts = [];
  for (const v of views) {
    const bb = bboxOf(v.sh);
    const w = (bb.x1 - bb.x0) * k, h = (bb.y1 - bb.y0) * k;
    const X = u => x + (u - bb.x0) * k, Y = v.flipY ? (u => 25 + (bb.y1 - u) * k) : (u => 25 + (bb.y1 - u) * k);
    const P2 = p => X(p[0]).toFixed(2) + ',' + Y(p[1]).toFixed(2);
    const sorted = v.sh.slice().sort((a, b) => (b.d || 0) - (a.d || 0));
    let g = '';
    for (const s of sorted) {
      const cls = s.cls || 'eq';
      const stroke = cls === 'cond' ? '#173f8a' : cls === 'conc' ? '#666' : cls === 'ins' ? '#7b3a22' : '#111';
      const sw = cls === 'sub' || s.sub ? 0.13 : cls === 'eq' ? 0.35 : 0.25;
      const fill = s.open || s.t === 'line' ? 'none' : '#fff';
      if (s.t === 'line') g += `<polyline points="${s.pts.map(P2).join(' ')}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`;
      else if (s.t === 'circle') g += `<circle cx="${X(s.c[0])}" cy="${Y(s.c[1])}" r="${Math.max(0.05, s.r * k)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
      else if (s.t === 'ring') g += `<circle cx="${X(s.c[0])}" cy="${Y(s.c[1])}" r="${s.r * k}" fill="none" stroke="${stroke}" stroke-width="${sw}"/><circle cx="${X(s.c[0])}" cy="${Y(s.c[1])}" r="${s.r0 * k}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`;
      else g += `<${s.open ? 'polyline' : 'polygon'} points="${s.pts.map(P2).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${s.hid ? ' stroke-dasharray="1.5 0.8"' : ''}/>`;
    }
    if (!v.flipY) g += `<line x1="${x - 5}" y1="${Y(0)}" x2="${x + w + 5}" y2="${Y(0)}" stroke="#111" stroke-width="0.5"/>`;
    g += `<text x="${x + w / 2}" y="${25 + h + 9}" font-size="4" text-anchor="middle" font-family="Arial" font-weight="bold">${v.name}</text>`;
    g += `<text x="${x + w / 2}" y="${25 + h + 14}" font-size="3" text-anchor="middle" font-family="Arial">${(bb.x1 - bb.x0).toFixed(2)} × ${(bb.y1 - bb.y0).toFixed(2)} m</text>`;
    parts.push(g);
    x += w + 20; H = Math.max(H, h);
  }
  const SW = x, SH = H + 45;
  const title = `<text x="15" y="12" font-size="5" font-family="Arial" font-weight="bold">${defn.name} — ${kv} kV (Um ${c.Um}) — 1:${scale}</text><text x="15" y="18" font-size="3" font-family="Arial">${Object.entries(P).map(([a, b]) => a + '=' + b).join('  ')}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SW} ${SH}" width="${SW}mm" height="${SH}mm"><rect width="${SW}" height="${SH}" fill="#fff"/>${title}${parts.join('')}</svg>`;
  return { svg, SW, SH, kind: defn.kind, live: ctx.live, term: o.term };
}, { type, kv, Pin, scale });
if (res.err) { console.error(res.err); await browser.close(); process.exit(1); }

const base = path.join(out, `${type}-${kv}`);
fs.writeFileSync(base + '.svg', res.svg);
{
  const W = Math.round(res.SW * pxmm), H = Math.round(res.SH * pxmm);
  const p2 = await browser.newPage({ viewport: { width: Math.min(W, 6000), height: Math.min(H, 6000) } });
  await p2.setContent(`<html><body style="margin:0;background:#fff">${res.svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, `width="${W}" height="${H}"`)}</body></html>`);
  await p2.screenshot({ path: base + '.png', fullPage: true });
  await p2.close();
  console.log('wrote', base + '.png');
}
console.log('live:', JSON.stringify(res.live));
console.log('term:', JSON.stringify(res.term));

if (!no3d) {
  // The part in the app: a bay holding it alone (bay equipment) or the item on its own site
  const at = await page.evaluate(async ({ type, kv, Pin }) => {
    const M = await import('./js/model.js');
    const { DEFS } = await import('./js/library.js');
    const d = M.blankDesign();
    d.site.W = 60; d.site.D = 60;
    const defn = DEFS[type];
    if (defn.kind === 'bay') {
      const y = M.newYard(d, kv, { x: 10, y: 10 });
      y.buses = [];
      const kind = ['cse'].includes(type) ? 'cable' : ['lt', 'gantry', 'cvt'].includes(type) ? 'line' : 'line';
      y.bays.push({ id: 'b1', name: 'Bay', kind, col: 0, side: 1, eq: [Object.assign(M.newEl(d, type, 10), { P: Pin })] });
      d.yards.push(y);
    } else {
      d.items.push({ id: 'i1', type, x: 30, y: 30, rot: 0, desig: defn.desig, P: Pin });
    }
    window.SDB.load(d, 'part', {});
    document.getElementById('sdbStart').hidden = true;
    for (const id of ['sdbPalette', 'sdbSide']) document.getElementById(id).style.display = 'none';
    // Centre of what was built
    let x0 = Infinity, y0 = Infinity, z1 = 0, x1 = -Infinity, y1 = -Infinity;
    for (const p of window.SDB.S.prims) {
      if (!p.o || p.L === 'site' && type !== 'road' && type !== 'trench') continue;
      if (defn.kind === 'bay' ? !(window.SDB.S.els[p.o]) : p.o !== 'i1') continue;
      const pts = p.c ? [p.c] : p.p ? [p.p, p.q || p.p] : p.pts || [];
      for (const q of pts) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); z1 = Math.max(z1, q[2] || 0); }
    }
    return { c: [(x0 + x1) / 2, (y0 + y1) / 2, z1 / 2], R: Math.max(x1 - x0, y1 - y0, z1) };
  }, { type, kv, Pin });
  await page.evaluate(() => document.querySelector('[data-view="3d"]').click());
  await page.waitForFunction(() => document.querySelector('#sdbThree canvas'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const shots = [['-3d', [-0.9, -1.1, 0.55]], ['-3d-b', [1.0, 0.5, 0.35]]];
  for (const [suf, dir] of shots) {
    const L = Math.hypot(...dir), D = at.R * 1.5 + 4;
    await page.evaluate(({ c, dir, D, L }) => window.SDB.view3d.look(c, [c[0] + dir[0] / L * D, c[1] + dir[1] / L * D, c[2] + dir[2] / L * D]), { c: at.c, dir, D, L });
    await page.waitForTimeout(600);
    await page.screenshot({ path: base + suf + '.png', clip: { x: 0, y: 70, width: 1400, height: 850 } });
    console.log('wrote', base + suf + '.png');
  }
}
if (errs.length) console.log('page errors:\n' + errs.join('\n'));
await browser.close();
