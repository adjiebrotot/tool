/* Another view asked for while a part just let go is still being made, and everything else a hurried
   reader does in that moment, in a browser. Needs Playwright, and the site served (python3 -m
   http.server 8765 from the repository's root, or PORT).

     node substation-designer/_audit/switch.mjs [template ...] [--seeds 6] [--from 1] [--3d]

   Each seed is a run of random steps (parts dropped, views asked for with their keys and buttons, a
   button pressed and not let go on, undo, redo, a press on the sheet, another section) with random
   gaps from none to a fifth of a second, so one lands in the middle of another. What is left is held
   to the same steps made one at a time, each to its end: one design, one undo list, one selection,
   the view asked for last, and each sheet as it is drawn whole. On the way, a view's button is lit
   as soon as it is asked for, and no view is shown without what was let go before it was asked for.
   Then a change that is turned down with another view asked for, and the page closed straight after a
   drop and a switch: the part is there, on that view, when it is opened again.

   --3d takes the 3D view in (needs three.js: THREE=<folder of three@0.170.0>, or the CDN). */

import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require('playwright'); } catch (_) { return require('/opt/node22/lib/node_modules/playwright'); } })();

const args = process.argv.slice(2), val = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : +args[i + 1]; };
const three = args.includes('--3d'), seeds = val('--seeds', 6), from = val('--from', 1), only = args.filter((a, i) => !a.startsWith('--') && !['--seeds', '--from'].includes(args[i - 1]));
const browser = await chromium.launch(Object.assign({ args: three ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [] }, process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}));
let bad = 0;
for (const id of only.length ? only : ['zone132', 'bh400', 'gis150']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load|net::/.test(m.text())) errors.push(m.text()); });
  await page.route(/^https:/, r => {
    const m = r.request().url().match(/three@[\d.]+\/(.*)$/);
    if (m && process.env.THREE) return r.fulfill({ body: fs.readFileSync(process.env.THREE + '/' + m[1]), contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } });
    return m && three ? r.continue() : r.abort();
  });
  await page.goto(`http://127.0.0.1:${process.env.PORT || 8765}/substation-designer/builder/`);
  await page.waitForFunction(() => window.SDB && SDB.S);
  const { n, mid, made, out, count } = await page.evaluate(async ({ id, seeds, from, three }) => {
    const at = f => import('./js/' + f), G = await at('generator.js'), D = await at('sheet.js'), { normalise } = await at('model.js'), { dragging, PART_MIME } = await at('ui/stage.js');
    const out = [], $ = s => document.querySelector(s), host = $('#sdbStage'), nap = t => new Promise(r => setTimeout(r, t)), frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    const design = G.generate(G.TEMPLATES.find(t => t.id === id).o), text = () => JSON.stringify(SDB.d).replace(/,"seq":\d+/, '').replace(/"e0":0,/, '');
    const bare = el => {
      const c = el.cloneNode(true);
      for (const q of c.querySelectorAll('.sd-ports,.sd-grips,.sd-rt-handles,.sd-handles,.sd-pins')) q.remove();
      for (const q of c.querySelectorAll('.sd-overlay')) q.innerHTML = '';
      for (const q of c.querySelectorAll('[class]')) { q.classList.remove('is-sel', 'is-err', 'is-hov', 'is-offer'); if (!q.getAttribute('class')) q.removeAttribute('class'); }
      c.removeAttribute('viewBox'); c.removeAttribute('preserveAspectRatio');
      return c.outerHTML;
    };
    const whole = () => { const v = SDB.view === 'sec' ? SDB.sec : SDB.view, box = document.createElement('div'); box.innerHTML = D.draw(SDB.S, SDB.d, v, { secBay: SDB.sec }).svg; return host.children.length === 1 && bare(host.firstElementChild) === bare(box.firstElementChild); };
    const in3d = () => SDB.view === '3d' && (!$('#sdbThree canvas, #sdbCanvas canvas') || !$('#sdbCanvasMsg').hidden || SDB.view3d.stale);
    const idle = async () => { for (let i = 0, ok = 0; i < 3000 && ok < 4; i++) { await nap(5); ok = SDB.busy() || in3d() ? 0 : ok + 1; } };
    const key = (k, o = {}) => document.body.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)));
    const point = (el, type, x = 0, y = 0) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, buttons: type === 'pointerdown' ? 1 : 0, clientX: x, clientY: y }));
    const drop = (part, x, y) => {
      const to = SDB.view === '3d' ? $('#sdbThree') : host, ev = t => { const dt = new DataTransfer(); dt.setData(PART_MIME, JSON.stringify(part)); dragging.part = part; to.dispatchEvent(new DragEvent(t, { clientX: x, clientY: y, dataTransfer: dt, bubbles: true, cancelable: true })); };
      ev('dragover'); ev('drop'); dragging.part = null;
    };
    const VIEWS = ['sld', 'plan', 'sec', '3d'].slice(0, three ? 4 : 3), PARTS = [['item', 'mast'], ['item', 'tx'], ['bay', 'line'], ['bay', 'tx'], ['eq', 'ct'], ['eq', 'cb'], ['bus'], ['item', 'kiosk'], ['item', 'road']];
    let n = 0, mid = 0, made = 0, asked = '', seen = 'plan', now = '', owed = null, last = '';
    // Every frame: a view that has come is drawn as the design stands, with what was let go before it (owed: the design without it)
    (function watch() { if (SDB.view !== seen) { seen = SDB.view; if (SDB.view !== '3d' && !SDB.stage.current(SDB.stage.viewId())) out.push(now + ': the ' + seen + ' was shown before it was up to date'); if (owed && text() === owed) out.push(now + ': the ' + seen + ' was shown without the part let go before it'); owed = null; } requestAnimationFrame(watch); })();
    // Where on the plan each part can be put, as the design is opened
    const spots = [];
    SDB.load(JSON.parse(JSON.stringify(design)), 'A template'); SDB.setView('plan'); await idle();
    for (const [kind, type] of PARTS) for (let i = 0, k = 0; i < 40 && k < 3; i++) {
      const p = { x: 470 + (i * 97) % 480, y: 210 + (i * 61) % 460 }, was = SDB.soon, before = text();
      SDB.soon = (act, tidy) => { SDB.soon = was; if (tidy) tidy(); act(); };
      drop({ kind, type }, p.x, p.y); SDB.soon = was; SDB.settle();
      if (text() !== before) { spots.push([kind, type, p.x, p.y]); k++; SDB.doUndo(); SDB.settle(); }
      if (i % 5 === 4) await frame();
    }
    SDB.setView('sld'); SDB.setView('plan'); await idle();
    // A step: what it is called, and what it does (gap: how long a button is held)
    const step = rnd => {
      const pick = l => l[Math.floor(rnd() * l.length)], after = /^drop/.test(last), r = after ? 0.36 + rnd() * 0.5 : rnd() * 0.9 + (rnd() < 0.3 ? 0.1 : 0);
      if (r < 0.36) { const [kind, type, x, y] = rnd() < 0.85 ? pick(spots) : [...pick(PARTS).concat(undefined).slice(0, 2), 480 + Math.floor(rnd() * 420), 300 + Math.floor(rnd() * 300)]; return ['drop ' + (type || kind) + ' at ' + x + ',' + y, async () => {
        drop({ kind, type }, x, y); }]; }
      if (r < 0.62) { const v = pick(VIEWS); return ['key ' + v, async () => { asked = v; key(String(['sld', 'plan', 'sec', '3d'].indexOf(v) + 1)); }]; }
      if (r < 0.76) { const v = pick(VIEWS), hold = Math.floor(rnd() * 70); return ['button ' + v, async slow => { const b = $('#sdbViews [data-view="' + v + '"]'); point(b, 'pointerdown'); if (slow) await nap(hold); point(b, 'pointerup'); asked = v; b.click(); }]; }
      if (r < 0.8) { const v = pick(VIEWS); return ['button ' + v + ' let go of elsewhere', async slow => { point($('#sdbViews [data-view="' + v + '"]'), 'pointerdown'); if (slow) await nap(30); point(document.body, 'pointerup'); }]; }
      if (r < 0.88) return ['undo', async () => key('z', { ctrlKey: true })];
      if (r < 0.92) return ['redo', async () => key('y', { ctrlKey: true })];
      if (r < 0.96) return ['press on the sheet', async () => { if (SDB.view === '3d') return; point(host, 'pointerdown', 500, 760); point(host, 'pointerup', 500, 760); }];
      return ['next section', async () => { const s = $('#sdbSection'), l = [...s.options]; if (SDB.view !== 'sec' || !l.length) return; s.value = l[(s.selectedIndex + 1) % l.length].value; s.dispatchEvent(new Event('change', { bubbles: true })); }];
    };
    const random = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const state = () => ({ design: text(), view: SDB.view, section: SDB.view === 'sec' ? SDB.sec : '', selected: SDB.sel, undo: SDB.undo.map(u => u.label).join(' | '), redo: SDB.redo.map(u => u.label).join(' | ') });
    $('#sdbStart').hidden = true;
    for (let seed = from; seed < from + seeds; seed++) {
      const ends = [], names = [], did = [];
      for (const hurried of [false, true]) {
        SDB.load(JSON.parse(JSON.stringify(design)), 'A template'); SDB.undo.length = 0; SDB.redo.length = 0; SDB.select(null);
        if (three) { SDB.openView('3d'); await idle(); SDB.view3d.fit(); await frame(); }
        SDB.setView('plan'); await idle();
        const rnd = random(seed), gaps = random(seed + 999); asked = 'plan'; names.length = 0; last = ''; owed = null; let bare0 = null;
        for (let i = 0; i < 14; i++) {
          const [what, f] = step(rnd), gap = [0, 0, 4, 15, 40, 90, 200][Math.floor(gaps() * 7)];
          names.push(what + ' +' + gap); last = what;
          const busy = SDB.busy(), before = text();
          now = 'seed ' + seed + ', ' + names.join(', ');
          // (a view asked for while the drop before it is still being made: it comes with the part)
          if (hurried) { if (/^drop/.test(what)) bare0 = did[i] ? before : null; else if (/^(key|button \S+$)/.test(what)) { if (busy && bare0 && before === bare0) { owed = bare0; seen = SDB.view; } } else owed = bare0 = null; }
          // (nobody drops a part on a 3D view that is not there yet)
          if (three && hurried && /^drop/.test(what)) await idle();
          await f(hurried); n++;
          if (!hurried) { SDB.settle(); if (three) await idle(); did[i] = /^drop/.test(what) && text() !== before; if (did[i]) made++; continue; }
          if (/^(key|button)/.test(what) && busy) mid++;
          // Asked for: lit at once, whatever is still being made
          if (/^key|^button \S+$/.test(what)) { const b = $('#sdbViews .active'); if (!b || b.dataset.view !== asked) if (SDB.view !== asked && !(asked === 'sec')) out.push('seed ' + seed + ', ' + names.join(', ') + ': the button is not lit'); }
          if (gap) await nap(gap);
        }
        await idle(); await frame();
        ends.push(state());
        const say = w => out.push('seed ' + seed + (hurried ? '' : ' (one at a time)') + ': ' + w + '. After ' + names.join(', '));
        if ($('.is-landing') || $('.is-turning') || $('.is-turning .sdb-turn') || $('.sd-overlay .sd-gh') || $('#sdbStage .is-drag')) say('something was left over');
        if (SDB.view !== '3d' && !whole()) say('the ' + SDB.view + ' is not as it is drawn whole');
        for (const v of ['sld', 'sec', 'plan']) { SDB.openView(v); await idle(); if (!whole()) say('the ' + v + ' gone back to is not as it is drawn whole'); }
      }
      for (const k of Object.keys(ends[0])) if (ends[0][k] !== ends[1][k]) { const [a, b] = [ends[0][k] || '', ends[1][k] || '']; let i = 0; while (i < a.length && a[i] === b[i]) i++; out.push('seed ' + seed + ': another ' + k + ', ' + String(b).slice(Math.max(0, i - 40), i + 60) + ' for ' + String(a).slice(Math.max(0, i - 40), i + 60) + '. After ' + names.join(', ')); }
    }
    // A change that is turned down as it is made (a pinned piece it would move), with another view asked for meanwhile
    {
      SDB.load(JSON.parse(JSON.stringify(design)), 'A template'); SDB.setView('plan'); SDB.commit('Pin', d => { d.items.find(i => i.type === 'tx').pin = true; }); await idle();
      const [kind, type, x, y] = spots.find(s => s[1] === 'mast') || spots[0], own = SDB.dropPart, undo = SDB.undo.length;
      SDB.dropPart = () => SDB.commit('Into the pin', d => { d.items.find(i => i.type === 'tx').x += 6; });
      // (it is read in again as it was, which may write its keys in another order)
      const read = d => JSON.stringify(normalise(JSON.parse(JSON.stringify(d)))), before = read(SDB.d);
      drop({ kind, type }, x, y); const busy = SDB.busy(); key('1'); await idle(); SDB.dropPart = own;
      if (!busy) out.push('turned down: not made in steps');
      if (SDB.view !== 'sld' || !whole()) out.push('turned down: the view asked for is not there');
      if (read(SDB.d) !== before || SDB.undo.length !== undo) out.push('turned down: the design changed');
      if (!/is pinned/.test(document.body.textContent)) out.push('turned down: nothing said so');
      if ($('.is-landing, .sd-overlay .sd-gh')) out.push('turned down: the part was left on the drawing');
    }
    // The page closed straight after: a part let go, and another view asked for (read again below)
    SDB.load(JSON.parse(JSON.stringify(design)), 'A template'); SDB.setView('plan'); await idle(); await nap(600);
    const [kind, type, x, y] = spots.find(s => s[1] === 'mast') || spots[0], count = text().length;
    drop({ kind, type }, x, y); key('1');
    if (!SDB.busy() || text().length !== count) out.push('closed: the change was made before the page was closed');
    return { n, mid, made, out, count };
  }, { id, seeds, from, three });
  await page.reload();
  await page.waitForFunction(() => window.SDB && SDB.S);
  const kept = await page.evaluate(() => ({ size: JSON.stringify(SDB.d).replace(/,"seq":\d+/, '').replace(/"e0":0,/, '').length, view: SDB.view }));
  if (kept.size <= count) out.push('closed straight after a drop: the part was not saved');
  if (kept.view !== 'sld') out.push('closed straight after a view was asked for: it opens on ' + kept.view);
  for (const e of [...out, ...errors]) { bad++; console.log('  ' + id + ': ' + e.slice(0, 900)); }
  console.log(id + ': ' + seeds + ' runs, ' + n + ' steps, ' + made + ' drops made, ' + mid + ' views asked for in the middle of a change');
  await page.close();
}
await browser.close();
console.log(bad ? bad + ' faults' : 'Whatever was asked for in between, it ends as it does one step at a time.');
process.exit(bad ? 1 : 0);
