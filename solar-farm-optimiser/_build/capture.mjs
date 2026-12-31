/* Takes the pictures of the main page (img/) and the guide (guides/media/) from the builder itself, on the Merredin
 * Quick Start, light and dark. Serve the repository first (python3 -m http.server 8412), then:
 *   node solar-farm-optimiser/_build/capture.mjs [name ...]     all of them, or the ones named
 * The webp files are written with Python's Pillow. Offline, THREE names a folder holding three@0.170.0. */
import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { mkdirSync, rmSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), BASE = process.env.BASE || 'http://localhost:8412/', want = process.argv.slice(2), TMP = mkdtempSync(join(tmpdir(), 'sf-shots-')), jobs = [];
const W = 1280, H = 800;
/* crop: [x, y, w, h] in page pixels. wide: the width the picture is saved at. */
async function save(p, dir, name, o = {}) { const png = join(TMP, `${name}.png`); await p.screenshot({ path: png, ...(o.crop ? { clip: { x: o.crop[0], y: o.crop[1], width: o.crop[2], height: o.crop[3] } } : {}) }); mkdirSync(join(ROOT, dir), { recursive: true }); jobs.push([png, join(ROOT, dir, `${name}.webp`), o.wide || W, o.q || 82]); }
async function open(b, theme, size = [W, H]) {
  const c = await b.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 2, timezoneId: 'Australia/Perth' }); await c.addInitScript(t => { try { localStorage.setItem('abt-theme', t); } catch (e) { /* none */ } }, theme); const p = await c.newPage(); p.on('pageerror', e => console.log('page error:', String(e).slice(0, 200)));
  await p.route(/googlesyndication|googletagmanager|buymeacoffee|doubleclick|google-analytics/, r => r.abort()); if (process.env.THREE) await p.route(/three@0\.170\.0\//, r => r.fulfill({ path: join(process.env.THREE, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' } })); await p.goto(BASE + 'solar-farm-optimiser/builder/'); await p.waitForFunction(() => document.documentElement.dataset.ready === '1'); return p;
}
const settled = p => p.waitForFunction(() => { const S = SFApp.S; return S.fig && !S.busy && !S.searching; }, null, { timeout: 60000 }), wait = (p, t = 500) => p.waitForTimeout(t);
async function farm(p) { await p.evaluate(() => document.querySelector('#fkStart .fk-dlg-close').click()); await p.evaluate(() => SFApp.quick('merredin')); await settled(p); await wait(p, 900); await p.evaluate(() => document.querySelectorAll('#fkToasts > *').forEach(e => e.remove())); }
const go = async (p, v, t = 700) => { await p.evaluate(v => SFApp.view(v), v); await p.evaluate(() => SFApp.fit()); await wait(p, t); }, tab = (p, k) => p.evaluate(k => document.querySelector(`#fkSide [data-tab="${k}"]`).click(), k);
const GUIDE = {
  start: async p => { await p.evaluate(() => document.querySelector('#fkQuick').click()); await wait(p); },
  screen: async p => { await farm(p); await go(p, 'plan'); await tab(p, 'design'); await wait(p); },
  land: async p => { await farm(p); await go(p, 'map', 2500); await tab(p, 'design'); await wait(p); },
  technology: async p => { await farm(p); await go(p, 'plan'); await p.evaluate(() => { for (const [i, v] of [['panel', 'all'], ['mount', 'all']]) { const e = document.getElementById(i); if ([...e.options].some(o => o.value === v)) { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } } }); await wait(p, 300); await p.evaluate(() => SFApp.run()); await p.waitForFunction(() => SFApp.S.results && !SFApp.S.searching && document.querySelector('#fkWork h2')?.textContent === 'Results', null, { timeout: 90000 }); await wait(p, 600); await p.evaluate(() => { const h = [...document.querySelectorAll('#fkWorkBody h3')].find(e => /each technology/.test(e.textContent)); h.scrollIntoView({ block: 'start' }); }); await wait(p, 300); },
  ground: async p => { await farm(p); await go(p, 'earth'); await tab(p, 'design'); await wait(p); },
  section: async p => { await farm(p); await go(p, 'sec', 1200); },
  results: async p => { await farm(p); await go(p, 'plan'); await p.evaluate(() => SFApp.run()); await p.waitForFunction(() => SFApp.S.results && !SFApp.S.searching && document.querySelector('#fkWork h2')?.textContent === 'Results', null, { timeout: 90000 }); await wait(p, 900); },
  money: async p => { await farm(p); await go(p, 'plan'); await tab(p, 'money'); await wait(p); },
  checks: async p => { await farm(p); await go(p, 'plan'); await tab(p, 'checks'); await wait(p); },
  three: async p => { await farm(p); await go(p, '3d', 6000); }
};
const HERO = {
  'hero-3d': async b => { const p = await open(b, 'light', [1400, 860]); await farm(p); await p.addStyleTag({ content: '#fkApp > :not(#fkCanvas), .fk-top, .fk-viewbar, .sf-tags { display: none !important }' }); await go(p, '3d', 5000);
    const drag = async (dx, dy, button) => { await p.mouse.move(700, 430); await p.mouse.down({ button }); await p.mouse.move(700 + dx, 430 + dy, { steps: 6 }); await p.mouse.up({ button }); await wait(p, 300); }; await p.evaluate(() => SFApp.v3.zoom(2.8)); await drag(30, 150, 'right'); await wait(p, 1500); await save(p, 'img', 'hero-3d', { wide: 1400, q: 80 }); },
  'hero-sheets': async b => {
    const p = await open(b, 'light', [1400, 1000]); await farm(p); const svg = await p.evaluate(async () => { const m = await import('./js/export.js'), d = m.set(), y = await import('./js/yield.js'); return { plan: d.plan[0].svg(), cut: d.cut[0].svg(), rep: y.pages(null)[0].svg() }; });
    for (const [name, k, w, box, wide] of [['hero-plan', 'plan', 1500, [70, 60, 660, 830], 560], ['hero-cut', 'cut', 3700, [1930, 170, 900, 605], 700], ['hero-report', 'rep', 900, [0, 0, 900, 680], 700]]) { const q = await p.context().newPage(); await q.setViewportSize({ width: 1400, height: 1000 }); await q.setContent(`<style>body{margin:0;background:#fff}svg{display:block;width:${w}px;height:auto}</style>${svg[k]}`); if (process.env.FULL) { await q.screenshot({ path: join(process.env.FULL, name + '-full.png'), fullPage: true }); } await q.evaluate(([x, y]) => scrollTo(x, y), box); const s = await q.evaluate(() => [scrollX, scrollY]); await save(q, 'img', name, { crop: [box[0] - s[0], box[1] - s[1], box[2], box[3]], wide }); await q.close(); }
  }
};
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), tasks = [];
for (const [n, f] of Object.entries(HERO)) if (!want.length || want.includes(n)) tasks.push([n, () => f(b)]);
for (const [n, f] of Object.entries(GUIDE)) if (!want.length || want.includes(n)) for (const t of ['light', 'dark']) tasks.push([`${n}-${t}`, async () => { const p = await open(b, t); await f(p); await save(p, 'guides/media', `${n}-${t}`); await p.context().close(); }]);
await Promise.all([0, 1, 2].map(async () => { while (tasks.length) { const [n, f] = tasks.shift(), t = Date.now(); try { await f(); console.log(n, Date.now() - t + ' ms'); } catch (e) { console.log(n, 'FAILED', String(e).slice(0, 300)); process.exitCode = 1; } } }));
await b.close();
execFileSync('python3', ['-c', `import sys, json\nfrom PIL import Image\nfor a, b, w, q in json.loads(sys.argv[1]):\n    i = Image.open(a).convert('RGB'); h = round(i.height * w / i.width); i.resize((w, h), Image.LANCZOS).save(b, 'WEBP', quality=q, method=6); print(b.split('solar-farm-optimiser/')[1], w, h)`, JSON.stringify(jobs)], { stdio: 'inherit' }); rmSync(TMP, { recursive: true });
