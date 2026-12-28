/* A picture to trace, in a browser: what is pressed while it is measured or moved, and what is left
   when another view, an undo, another design or another tool comes in. Needs Playwright, and the site
   served (python3 -m http.server 8765 from the repository's root, or PORT).

     node substation-designer/_audit/underlay.mjs

     the views    the diagram and the section select, pan and answer the middle button with the tool on
     the marks    two of them end it; scaled, undone, redone, turned and moved, they stay on the picture
     its end      another view, Esc, a road or a conductor, the picture gone: no tool, no mark on its own
     a phone      one finger marks, two move and zoom the sheet and mark nothing */

import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require('playwright'); } catch (_) { return require('/opt/node22/lib/node_modules/playwright'); } })();

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64');
const DIST = 'Distance between the points';
let n = 0, bad = 0;
const ok = (what, yes, got) => { n++; if (!yes) { bad++; console.log('FAIL ' + what + (got === undefined ? '' : ': ' + JSON.stringify(got).slice(0, 400))); } };

async function open(o = {}) {
  const c = await browser.newContext(Object.assign({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }, o)), page = await c.newPage();
  page.on('pageerror', e => ok('no error on the page', false, e.message));
  await page.route(/^https:/, r => r.abort());
  await page.goto(`http://127.0.0.1:${process.env.PORT || 8765}/substation-designer/builder/`);
  await page.waitForFunction(() => window.SDB && SDB.S);
  await load(page);
  return page;
}
const load = p => p.evaluate(async () => { const G = await import('./js/generator.js'); SDB.load(G.generate(G.TEMPLATES.find(t => t.id === 'dist66').o), 'A template'); document.querySelector('#sdbStart').hidden = true; });
const settled = p => p.evaluate(async () => { const f = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); await f(); while (document.querySelector('.is-turning')) await f(); await f(); });
const state = p => p.evaluate(DIST => {
  const h = document.querySelector('#sdbStage'), g = h.querySelector('.sd-under-pt'), l = [...document.querySelectorAll('.sdb-insp *, #sdbInsp *')].find(q => !q.children.length && q.textContent.trim() === DIST);
  let r = l; while (r && !r.querySelector('input')) r = r.parentElement;
  return { on: h.classList.contains('is-tracing'), marks: g ? g.querySelectorAll('circle').length : 0, at: g ? g.innerHTML : '', u: SDB.d.under && { x: SDB.d.under.x, y: SDB.d.under.y, w: SDB.d.under.w }, view: SDB.view, sel: SDB.sel, dist: r ? +r.querySelector('input').value : null, lit: [...document.querySelectorAll('.sdb-insp-actions .active')].map(q => q.textContent) };
}, DIST);
const press = async (p, t) => { await p.getByRole('button', { name: t, exact: true }).first().click(); await settled(p); };
async function picture(p) {
  await p.setInputFiles('#sdbOpenInput', { name: 'site.png', mimeType: 'image/png', buffer: png });
  await p.waitForFunction(() => SDB.d.under && SDB.view === 'plan' && document.querySelector('#sdbStage').classList.contains('is-tracing') && document.querySelector('.sd-under'));
  await settled(p);
}
const box = p => p.evaluate(() => document.querySelector('#sdbStage svg').getAttribute('viewBox'));
// A press and a pull from a place with nothing on it, and whether the sheet came with it
async function pull(p, button = 'left') {
  const at = await p.evaluate(() => { const r = document.querySelector('#sdbStage').getBoundingClientRect(); for (let y = r.bottom - 90; y > r.top; y -= 20) for (let x = r.left + 60; x < r.right - 200; x += 20) { const q = document.elementFromPoint(x, y); if (q && q.closest('#sdbStage') && !q.closest('[data-o]:not([data-o="site"])')) return [x, y]; } });
  const was = await box(p); await p.mouse.move(...at); await p.mouse.down({ button }); await p.mouse.move(at[0] + 60, at[1] - 40, { steps: 4 }); await p.mouse.up({ button }); await settled(p);
  return was !== await box(p);
}
async function pick(p) {   // a piece on the sheet, by a click
  const at = await p.evaluate(() => { SDB.select(null); for (const e of document.querySelectorAll('#sdbStage svg [data-o]:not([data-o="site"])')) { const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, q = r.width && r.width < 60 && document.elementFromPoint(x, y); if (q && q.closest('[data-o]') === e) return [x, y]; } });
  if (!at) return null;
  await p.mouse.click(...at); await settled(p);
  return (await state(p)).sel;
}

const p = await open(); let s;
// The other views, with the tool on when they were asked for
for (const v of ['SLD', 'Section']) {
  await p.evaluate(() => { SDB.d.under && SDB.commit('Remove the picture', d => { delete d.under; }, { style: true }); }); await picture(p);
  await press(p, v); s = await state(p);
  ok(v + ': the tool ends', !s.on && !s.lit.length, s);
  ok(v + ': a pull moves the sheet', await pull(p));
  const w = await box(p); await p.mouse.move(500, 380); await p.mouse.move(620, 420, { steps: 3 }); await settled(p);
  ok(v + ': the pointer alone does not', w === await box(p));
  ok(v + ': a click selects', !!await pick(p));
  await press(p, 'Plan'); s = await state(p); ok(v + ', then the plan: the tool stays off', !s.on && !s.marks, s);
}
// Two marks, kept on the picture
await p.evaluate(() => SDB.select(null));
await press(p, 'Measure two points');
ok('measuring: the middle button moves the sheet', await pull(p, 'middle'));
await p.mouse.click(500, 400); s = await state(p); ok('one mark', s.on && s.marks === 1, s);
await p.mouse.click(700, 400); s = await state(p); ok('two marks end it', !s.on && s.marks === 2, s);
const was = s;
await p.evaluate(DIST => { let r = [...document.querySelectorAll('*')].find(q => !q.children.length && q.textContent.trim() === DIST); while (!r.querySelector('input')) r = r.parentElement; const i = r.querySelector('input'); i.value = '40'; for (const t of ['input', 'change']) i.dispatchEvent(new Event(t, { bubbles: true })); }, DIST); await settled(p);
s = await state(p); ok('scaled to what is typed', s.u.w !== was.u.w && Math.abs(s.dist - 40) < 0.02, s);
await p.evaluate(() => SDB.doUndo()); await settled(p); s = await state(p); ok('undone: the marks where they were', s.u.w === was.u.w && s.at === was.at, [s.at, was.at]);
await p.evaluate(() => SDB.doRedo()); await settled(p); s = await state(p); ok('redone: 40 m again', Math.abs(s.dist - 40) < 0.02, s);
await press(p, 'Turn that line level or upright');
await press(p, 'Move it'); const from = (await state(p)).u;
await p.mouse.move(600, 450); await p.mouse.down(); await p.mouse.move(660, 420, { steps: 4 }); await p.mouse.up(); await settled(p);
s = await state(p); ok('moved, its marks with it', s.u.x > from.x && s.u.y > from.y && s.on && s.marks === 2 && Math.abs(s.dist - 40) < 0.05, s);
// What ends the tool
await press(p, 'Measure two points'); await p.mouse.click(500, 400); await p.keyboard.press('Escape'); await settled(p);
s = await state(p); ok('Esc: off, no mark on its own', !s.on && !s.marks && !s.lit.length, s);
for (const [what, go] of [['a road', () => SDB.startRoute('road')], ['a conductor', () => SDB.startWire('cond')]]) {
  await p.evaluate(() => SDB.select(null)); await press(p, 'Measure two points'); await p.evaluate(go); s = await state(p); ok(what + ' drawn: off', !s.on, s);
}
await p.evaluate(() => { SDB.stage.stopRoute(); SDB.startRoute('road'); }); await p.evaluate(() => SDB.select(null)); await press(p, 'Measure two points');
s = await state(p); ok('measured while a road is drawn: the road ends', s.on && !await p.evaluate(() => SDB.stage.drawing), s);
await press(p, 'Remove'); s = await state(p); ok('the picture removed: off, no marks', !s.on && !s.marks && !s.u, s);
await picture(p); await p.evaluate(() => SDB.doUndo()); await settled(p); s = await state(p); ok('the picture undone: off', !s.on && !s.u, s); ok('then a click selects', !!await pick(p));
await picture(p); await press(p, 'Move it'); await p.evaluate(() => SDB.doUndo()); await settled(p); ok('undone while it is moved: a pull moves the sheet', await pull(p));
await picture(p); await load(p); await settled(p); await p.evaluate(() => SDB.select(null)); s = await state(p); ok('another design: off', !s.on && !s.marks, s);
await p.context().close();

// Fingers
const t = await open({ viewport: { width: 900, height: 900 }, hasTouch: true }), cdp = await t.context().newCDPSession(t), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
await t.evaluate(() => SDB.setView('plan')); await picture(t);
const [x, y] = await t.evaluate(() => { const r = document.querySelector('#sdbStage').getBoundingClientRect(), on = (x, y) => { const q = document.elementFromPoint(x, y); return q && q.closest('#sdbStage'); }; for (let y = r.top + 100; y < r.bottom; y += 40) for (let x = r.left + 60; x < r.right - 160; x += 30) if (on(x, y) && on(x + 120, y)) return [x, y]; });
const w = await box(t);
await touch('touchStart', [[x, y]]); await touch('touchStart', [[x, y], [x + 60, y]]); for (let i = 1; i <= 5; i++) await touch('touchMove', [[x - i * 4, y], [x + 60 + i * 12, y]]); await touch('touchEnd', []); await settled(t);
s = await state(t); ok('two fingers move and zoom the sheet, and mark nothing', w !== await box(t) && s.on && !s.marks, s);
await touch('touchStart', [[x, y]]); await touch('touchEnd', []); await settled(t); s = await state(t); ok('one finger marks', s.on && s.marks === 1, s);
await browser.close();
console.log((n - bad) + ' of ' + n + ' checks passed');
process.exit(bad ? 1 : 0);
