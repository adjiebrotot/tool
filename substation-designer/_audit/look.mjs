/* A close look at one component, quickly: the piece alone in a studio, lit as the component pages'
   pictures are, from any side and as near as wanted, or a sheet of it with one parameter at each
   of several values, to see what the parameter changes.

     node substation-designer/_audit/look.mjs <type> [--kv 132] [--P '{"variant":"tank"}'] [options]

       --shots 'front;back;top;low;-0.9,-1.1,0.5'   directions to look from, in the piece's own frame
                                (x along the bay, y across it, z up), or these names; default 'front;back'
       --at 'x,y,z'             the point looked at (default: the middle of the piece)
       --r 1.2                  the radius shown round it, m (default: the whole piece)
       --sweep 'mat'            one picture for each option of the parameter, or its least, default and
                                greatest; 'Ur=60,120,198' names the values
       --pose 1                 a switch's moving parts: 0 closed, 1 open, between is part way
       --size 900x700  --out dir  --name base
       --count                  no picture: the pieces and triangles it takes at each voltage class

   Needs a static server over the repo root (PORT, default 8765) and three.js from its CDN. Several
   shots or sweep values come out side by side in one PNG. */

import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const flag = k => { const i = args.indexOf(k); if (i < 0) return false; args.splice(i, 1); return true; };
const kv = +opt('--kv', '132'), P = JSON.parse(opt('--P', '{}')), at = opt('--at', ''), r = +opt('--r', '0'), sweep = opt('--sweep', ''), pose = opt('--pose', '');
const [W, H] = opt('--size', '900x700').split('x').map(Number), out = opt('--out', path.resolve('substation-designer/_audit/out')), shots = opt('--shots', sweep ? 'front' : 'front;back').split(';');
const count = flag('--count'), name = opt('--name', ''), type = args[0];
if (!type) { console.error('usage: look.mjs <type> [--kv 132] [--P json] [--shots ...] [--at x,y,z --r m] [--sweep key]'); process.exit(1); }
const DIRS = { front: [-0.95, -1.15, 0.5], back: [1, 0.9, 0.45], left: [-1, 0, 0.12], right: [1, 0, 0.12], side: [0, -1, 0.1], top: [-0.01, -0.02, 1], low: [-0.8, -1, -0.12] };
const PORT = process.env.PORT || 8765;
fs.mkdirSync(out, { recursive: true });

const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(`http://127.0.0.1:${PORT}/substation-designer/_build/render.html`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.showGLB);

const run = q => page.evaluate(async ({ type, kv, P, pose, dir, at, r, count, draw }) => {
  const { DEFS, resolveParams } = await import('../builder/js/library.js'), { CLASSES, classOf } = await import('../builder/js/classes.js');
  const { model, rig } = await import('../components/cad.js'), d = DEFS[type];
  if (!d) throw new Error('no component ' + type + '; have ' + Object.keys(DEFS).join(' '));
  const tris = glb => { const v = new DataView(glb), J = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, v.getUint32(12, true)))); return J.meshes.reduce((s, m) => s + m.primitives.reduce((t, p) => t + J.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0), 0); };
  const prims = kv => { const c = d.kind === 'bay' ? Object.assign({}, classOf(kv)) : Object.assign({ kv: 132, Um: 145, spanZ: 11.5 }, classOf(132)); return d.build(resolveParams(d, P, c), d.kind === 'bay' ? { c, ph: [-c.p, 0, c.p], W: c.W, live: [], link: null } : { c }).prims.length; };
  if (count) {
    const rows = [];
    for (const k of d.kind === 'bay' ? CLASSES.map(c => c.kv) : [132]) rows.push(`${type} ${d.kind === 'bay' ? k + ' kV' : ''}: ${prims(k)} primitives, ${Math.round(tris(await model(type, k, P, 'x')) / 1000)}k triangles`);
    return rows;
  }
  if (!draw) return d.params.map(p => ({ k: p.k, label: p.label, opts: p.opts ? p.opts.map(o => o[0]) : null, min: p.min, max: p.max, def: resolveParams(d, P, classOf(kv))[p.k] }));
  let glb, moving = null;
  if (pose !== '') { const g = await rig(type, kv, P, 'x'); glb = g.still; moving = g.pose(+pose); } else glb = await model(type, kv, P, 'x');
  const url = URL.createObjectURL(new Blob([glb]));
  // The file's frame is centred on the piece's plan, y up
  const { outline } = await import('../components/cad.js'), bb = (await outline(type, kv, P)).views[0].bb, cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
  await window.showGLB(url, { dir: [dir[0], dir[2], -dir[1]], at: at ? [at[0] - cx, at[2], -(at[1] - cy)] : null, r, extra: moving, flat: true });
  URL.revokeObjectURL(url);
}, { type, kv, P, pose: '', count: false, draw: true, at: null, r: 0, dir: null, ...q });

if (count) console.log((await run({ count: true })).join('\n'));
else {
  const list = [];
  if (sweep) {
    const [k, vals] = sweep.split('='), p = (await run({ draw: false })).find(q => q.k === k);
    if (!p) { console.error('no parameter ' + k); await browser.close(); process.exit(1); }
    const V = vals ? vals.split(',').map(v => p.opts ? v : +v) : p.opts || [...new Set([p.min, p.def, p.max])];
    for (const v of V) for (const s of shots) list.push([`${k} = ${v}`, { P: { ...P, [k]: v }, s }]);
  } else for (const s of shots) list.push([s, { s }]);
  const files = [];
  for (const [label, q] of list) {
    const dir = DIRS[q.s] || q.s.split(',').map(Number);
    await run({ P: q.P || P, dir, at: at ? at.split(',').map(Number) : null, r, pose });
    await page.evaluate(t => { let e = document.getElementById('lbl'); if (!e) { e = document.createElement('div'); e.id = 'lbl'; e.style.cssText = 'position:fixed;left:8px;top:6px;font:14px sans-serif;color:#111;background:#fffc;padding:2px 6px'; document.body.append(e); } e.textContent = t; document.body.style.background = '#e9ecef'; }, `${type} ${kv} kV  ${label}`);
    files.push(await page.screenshot({ clip: { x: 0, y: 0, width: W, height: H } }));
  }
  // Side by side, three to a row
  const cols = Math.min(3, files.length), rows = Math.ceil(files.length / cols);
  await page.setViewportSize({ width: W * cols, height: H * rows });
  await page.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap">${files.map(f => `<img width="${W}" height="${H}" src="data:image/png;base64,${f.toString('base64')}">`).join('')}</body>`);
  const f = path.join(out, (name || `look-${type}-${kv}${sweep ? '-' + sweep.split('=')[0] : ''}`) + '.png');
  await page.screenshot({ path: f });
  console.log('wrote', f);
}
if (errs.length) console.log('page errors:\n' + errs.join('\n'));
await browser.close();
