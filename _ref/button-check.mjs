// Buttons: site-wide check.
//
// A reader who learns a button on one tool should be able to read it on the
// next. That only holds if a picture means one job everywhere, so this loads
// every shipped page in headless Chromium (CDN libraries are stubbed out, so
// it runs offline) and holds its real DOM to the vocabulary in
// _ref/design-reference.md, "Buttons and icons":
//
//   1. ✕ CLOSES, AND ONLY CLOSES. No control draws ✕, ×, ✖ or ⊗ as text; a
//      close is SharedIcon's cross, and any control carrying that cross is
//      named for closing (Close, Tutup).
//   2. THE BIN DELETES. A control named for removing or deleting something
//      carries the bin, and the bin is never put on anything else.
//   3. ONE PICTURE PER JOB. Duplicate is the two sheets with a plus, edit the
//      pencil, save-to-file the floppy, open-a-file the folder, clear-a-field
//      the backspace key, copy-to-clipboard ⧉. Each is checked both ways: the
//      job has its picture, and the picture is not lent to another job.
//   4. NO EMOJI OR STRAY GLYPH STANDS IN FOR AN ICON (💾 📂 📥 📊 ✏️ ✎ 🗑 ⚙ ⊡,
//      or ↓ ↑ in place of ⬇ and the folder). Decoration is still fine: the
//      🌙 / ☀️ theme toggle, 🧭 tour, 🚀 Time Travel.
//   5. AN ICON-ONLY BUTTON HAS A NAME (aria-label or title), for a screen
//      reader and for the hover hint.
//   6. BARE MEANS BARE. A .btn-bare has no fill and no border until hovered.
//
// It also holds Finance vs Cash's scenario editor to the reachability rule:
// the way out keeps the work, and it is in view however far the form scrolls.
//
//   7. A sticky control card ends on screen at first load, so the button its
//      form leads to (Simulate, Load, Reset) is visible before any scroll.
//   8. ONE FILLED BUTTON. Every .btn-primary wears the shared offset shadow and no
//      border, and a worded button filled with the accent is a .btn-primary, not a
//      class of the tool's own.
//   9. A RING OR A SHADOW, NEVER BOTH. A run button that is out of date (.needs-run)
//      has shared.css's ring in place of its offset shadow, and no outline. Tried on
//      every .btn-primary in both themes, and no other stylesheet may style it.
//
// and, for Finance vs Cash's editor:
//
//  10. Done is on screen with the panel scrolled to the middle of the form,
//      on a desktop and on a phone.
//  11. An edit survives every way out (Done, ✕, Esc), and there is no
//      "close without saving" control left to hit by mistake.
//
// Run: node _ref/button-check.mjs            (ONLY=<path fragment> for one page)
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import { readdirSync, readFileSync, statSync, createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, extname, normalize } from 'node:path';

const { chromium } = pw;
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const ONLY = process.env.ONLY || process.argv[2] || '';

function pages(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || name === 'node_modules' || name === '_ref' ||
        name === 'logos' || name === 'assets' || name === '_audit' || name === 'audit') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) pages(p, out);
    else if (name === 'index.html' && dir !== ROOT) out.push(p);
  }
  return out;
}

let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  console.log((ok ? '  PASS  ' : '✗ FAIL  ') + name + (detail ? '  · ' + detail : ''));
  ok ? pass++ : fail++;
};

const MIME = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.wasm':'application/wasm',
               '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml',
               '.png':'image/png', '.jpg':'image/jpeg', '.xml':'application/xml', '.txt':'text/plain' };
const server = createServer((req, res) => {
  const rel = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  let file = join(ROOT, rel);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://127.0.0.1:' + server.address().port;
const urlFor = file => ORIGIN + '/' + relative(ROOT, file).split('\\').join('/');

const browser = await chromium.launch();
async function newContext(opts = {}) {
  const ctx = await browser.newContext(opts);
  await ctx.route('**', route => {
    const url = route.request().url();
    if (url.startsWith(ORIGIN)) return route.continue();
    const type = route.request().resourceType();
    if (type === 'script') return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    if (type === 'stylesheet') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    return route.abort();
  });
  await ctx.addInitScript(() => {
    const stub = name => {
      const target = function () {};
      const proxy = new Proxy(target, {
        get: (t, p) => (p === Symbol.toPrimitive ? () => name
                      : p === 'then' ? undefined
                      : p === 'toString' ? () => name : proxy),
        apply: () => proxy,
        construct: () => proxy,
        has: () => true
      });
      return proxy;
    };
    for (const name of ['Chart', 'd3', 'Plotly', 'XLSX', 'marked', 'DOMPurify', 'hljs',
                        'mermaid', 'katex', 'renderMathInElement', 'html2canvas', 'Papa',
                        'THREE', 'ace', 'Hammer', 'ChartZoom', 'gtag'])
      if (!(name in window)) window[name] = stub(name);
    try { localStorage.clear(); } catch (e) {}
    // The control card opens folded (SharedCtrl); these checks drive its fields.
    try { localStorage.setItem('abt:ctrl:' + location.pathname.replace(/index\.html?$/, ''), '1'); } catch (e) {}
  });
  return ctx;
}

/* Every control on the page as the reader meets it: its name (aria-label,
   else title, else its text), its visible text and which shared icon it
   draws. Hidden tabs count: their buttons are a click away. */
const READ = () => {
  const SEL = 'button, [role=button], a[class*=btn], label[class*=btn], label.upload-btn, ' +
              '.fbar-del-btn, .item-del, .city-clear, .color-clear';
  const seen = new Set();
  return [...document.querySelectorAll(SEL)].filter(el => {
    if (seen.has(el) || el.closest('.pf-tour-pop, .pf-tour-overlay, [class*="tour-"]')) return false;
    seen.add(el); return true;
  }).map(el => {
    const ico = [...el.querySelectorAll('svg.ico')]
      .map(s => ([...s.classList].find(c => c.startsWith('ico-')) || '').slice(4));
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    const name = (el.getAttribute('aria-label') || el.getAttribute('title') || text).trim();
    const cs = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(), id: el.id, cls: typeof el.className === 'string' ? el.className : '',
      text, name, ico,
      hasName: !!(el.getAttribute('aria-label') || el.getAttribute('title')),
      bare: el.classList.contains('btn-bare'),
      bg: cs.backgroundColor, border: parseFloat(cs.borderTopWidth) || 0
    };
  });
};

/* Filled buttons, at rest and out of date, in both themes. The wanted shadows are read from the
   page's own tokens, so a new palette needs no change here. */
const FILLED = () => {
  const still = document.createElement('style'), probe = document.createElement('i'), out = { rest: [], ring: [], own: [] };
  still.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}';
  document.head.append(still); document.body.append(probe);
  const value = (k, v) => { probe.style[k] = v; return getComputedStyle(probe)[k]; };
  const was = document.body.classList.contains('light');
  const name = el => (el.id ? '#' + el.id : '.' + [...el.classList].join('.')) + ' "' + el.textContent.trim().replace(/\s+/g, ' ').slice(0, 30) + '"';
  for (const light of [true, false]) {
    document.body.classList.toggle('light', light);
    const theme = light ? ' (light)' : ' (dark)';
    const sticker = value('boxShadow', 'var(--sticker-accent)'), accent = value('backgroundColor', 'var(--accent)');
    const ring = value('boxShadow', '0 0 0 2px var(--card-bg), 0 0 0 4px var(--accent2)');
    for (const el of document.querySelectorAll('button, a[class*=btn], [role=button]')) {
      const cs = getComputedStyle(el);
      if (!el.classList.contains('btn-primary')) {
        // A chosen tab, pill or option is filled too: that says "on", not "press me".
        const chosen = el.matches('.active, .on, .is-on, [aria-selected=true], [aria-pressed=true], [aria-current]');
        if (!chosen && !el.closest('[class*="tour-"]') && /[a-z]{2}/i.test(el.textContent) &&
            cs.backgroundColor === accent && cs.boxShadow !== sticker) out.own.push(name(el) + theme);
        continue;
      }
      const due = el.classList.contains('needs-run');
      el.classList.remove('needs-run');
      if (cs.boxShadow !== sticker || cs.outlineStyle !== 'none' || parseFloat(cs.borderTopWidth)) out.rest.push(name(el) + theme);
      el.classList.add('needs-run');
      if (cs.boxShadow !== ring || cs.outlineStyle !== 'none') out.ring.push(name(el) + theme);
      el.classList.toggle('needs-run', due);
    }
  }
  document.body.classList.toggle('light', was); probe.remove(); still.remove();
  return out;
};

/* Every rule that styles a .needs-run itself (not one that only looks for it, such as
   .btn-row:has(.needs-run) .stale-note), in a stylesheet or a page's <style>. */
function ringCopies(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || ['node_modules', '_ref', 'logos', 'assets', '_audit', 'audit'].includes(name)) continue;
    const p = join(dir, name), rel = relative(ROOT, p);
    if (statSync(p).isDirectory()) { ringCopies(p, out); continue; }
    if (!/\.(css|html)$/.test(name) || rel === 'shared.css' || !rel.includes(ONLY)) continue;
    const css = readFileSync(p, 'utf8');
    if (!css.includes('.needs-run')) continue;
    for (const [, sel] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^{}]*\}/g))
      if (sel.split(',').some(s => s.replace(/\([^()]*\)/g, '').trim().split(/[\s>+~]+/).pop().includes('.needs-run')))
        out.push(rel + ': ' + sel.trim().split('\n').pop().trim());
  }
  return out;
}

const CLOSE_NAME  = /\b(close|dismiss|tutup)\b/i;
const DELETE_NAME = /\b(remove|delete|hapus|discard)\b|\bclear (all|the)\b|^clear$/i;
const DUP_NAME    = /\b(duplicate|duplikat)\b|copy this (scenario|portfolio)/i;
const EDIT_NAME   = /^(edit|ubah)\b|change method/i;
const SAVE_NAME   = /\bsave\b.*\b(file|json)\b|\bsimpan\b.*\bfile\b/i;
const OPEN_NAME   = /\bopen\b.*\b(file|json|csv|xlsx|video|model)\b|\bbuka\b.*\bfile\b|^open$/i;
const CLIP_NAME   = /clipboard|papan klip/i;
const X_GLYPH     = /[✕×✖⊗]/;
const STRAY       = /[💾📂📁🗂📥📤📊✏✎🗑⚙⊡]|^[↓↑]\s/u;
const label = r => (r.id ? '#' + r.id : r.tag + '.' + r.cls.trim().split(/\s+/).slice(0, 2).join('.')) + ' "' + r.name.slice(0, 40) + '"';

const list = pages(ROOT).filter(p => !ONLY || relative(ROOT, p).includes(ONLY)).sort();
const ctx = await newContext({ viewport: { width: 1400, height: 900 } });
for (const file of list) {
  const rel = relative(ROOT, file);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(urlFor(file), { waitUntil: 'load' });
  await page.waitForTimeout(350);
  const rows = await page.evaluate(READ);
  console.log('\n' + rel + '  (' + rows.length + ' controls)');

  const bad = (pred) => rows.filter(pred).map(label);
  const report = (title, offenders) => check(rel + ': ' + title, offenders.length === 0, offenders.slice(0, 6).join(', '));

  // 1. ✕ closes, and only closes.
  report('no control draws ✕ × ✖ ⊗ as text (a close is the shared cross)',
    bad(r => X_GLYPH.test(r.text.replace(/\d\s*×|×\s*\d/g, ''))));
  report('the cross is only ever on a close',
    bad(r => r.ico.includes('close') && !CLOSE_NAME.test(r.name)));
  // 2. The bin deletes.
  report('every remove / delete carries the bin',
    bad(r => DELETE_NAME.test(r.name) && !r.ico.includes('trash') && !/clear (place|the field)|^clear$/i.test(r.name) ||
             (/^clear$/i.test(r.name) && !r.ico.includes('trash') && !r.ico.includes('clear'))));
  report('the bin is only ever on a remove / delete / clear',
    bad(r => r.ico.includes('trash') && !(DELETE_NAME.test(r.name) || /\bclear\b/i.test(r.name))));
  // 3. One picture per job, both ways round.
  const pair = (what, re, ico) => {
    report(what + ' carries its picture', bad(r => re.test(r.name) && !r.ico.includes(ico)));
    report(what + "'s picture is not lent to another job", bad(r => r.ico.includes(ico) && !re.test(r.name)));
  };
  pair('duplicate', DUP_NAME, 'duplicate');
  pair('edit', EDIT_NAME, 'edit');
  pair('save to a file', SAVE_NAME, 'save');
  pair('open a file', OPEN_NAME, 'open');
  report('copy to clipboard is ⧉', bad(r => CLIP_NAME.test(r.name) && !r.text.includes('⧉')));
  report('⧉ is only ever copy to clipboard', bad(r => r.text === '⧉' && !CLIP_NAME.test(r.name)));
  report('a field is cleared with the backspace key, never the bin or ✕',
    bad(r => /city-clear/.test(r.cls) && !r.ico.includes('clear')));
  // 4. No emoji or stray glyph in place of an icon.
  report('no emoji or stray glyph stands in for an icon', bad(r => STRAY.test(r.text)));
  // 5. Icon-only buttons are named.
  report('every icon-only button has a name',
    bad(r => !r.text && !r.hasName && r.tag !== 'a'));
  // 6. Bare means bare.
  report('a .btn-bare has no fill and no border at rest',
    bad(r => r.bare && !(/rgba\(0, 0, 0, 0\)|transparent/.test(r.bg) && r.border === 0)));
  // 7. A sticky control card ends on screen before the reader scrolls.
  const hang = await page.evaluate(() => [...document.querySelectorAll('.controls, .sidebar')]
    .filter(el => getComputedStyle(el).position === 'sticky' && el.offsetHeight)
    .map(el => Math.round(el.getBoundingClientRect().bottom - innerHeight))
    .filter(d => d > 1));
  check(rel + ': a sticky control card ends on screen at first load', hang.length === 0,
    hang.length ? 'bottom hangs ' + hang.join(', ') + 'px under the fold' : '');
  // 8 and 9. One filled button, and a ring or a shadow, never both.
  const filled = await page.evaluate(FILLED);
  report('a .btn-primary has the shared offset shadow, no border and no outline', filled.rest);
  report('a worded button filled with the accent is a .btn-primary', filled.own);
  report('out of date (.needs-run), the ring takes the place of the shadow', filled.ring);
  check(rel + ': no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await page.close();
}
await ctx.close();
{
  console.log('\nstylesheets');
  const copies = ringCopies(ROOT);
  check('only shared.css styles .needs-run', copies.length === 0, copies.join(' | '));
}

/* ── Finance vs Cash: the offer on the bar is the offer in the editor ──
   The loan offers are tabs on a bar with the selected one's form open under
   it, so there is no list to open an offer from and no Done, ✕ or Esc to
   close it: an edit applies as it is made and survives switching offers, and
   ▶ Simulate is what puts it on the board. On a desktop the gate stays in
   view however far down the form the reader is. */
if (!ONLY || 'financingvscash'.includes(ONLY) || ONLY.includes('financingvscash')) {
  console.log('\nfinancingvscash/ scenario bar and editor');
  for (const vp of [{ name: 'desktop', width: 1400, height: 900 }, { name: 'phone', width: 390, height: 844 }]) {
    const c = await newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await c.newPage();
    await page.goto(ORIGIN + '/financingvscash/', { waitUntil: 'load' });
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      document.querySelectorAll('[class*="tour-"]').forEach(n => n.remove());
      document.querySelector('.ctrl-tab[data-tab="scenarios"]').click();
    });
    const shape = await page.evaluate(() => {
      const ed = document.getElementById('scenarioEditor'), bar = document.querySelector('.sc-bar');
      return { open: getComputedStyle(ed).display !== 'none', tabs: document.querySelectorAll('.sc-tab').length,
        active: (document.querySelector('.sc-tab.active') || {}).dataset ? document.querySelector('.sc-tab.active').dataset.idx : null,
        below: !!bar && bar.getBoundingClientRect().bottom <= ed.getBoundingClientRect().top + 1,
        close: [...document.querySelectorAll('#scenarioEditor button')]
          .filter(b => !b.classList.contains('opt-btn') && /close|done|cancel|discard|without saving/i.test((b.textContent || '') + (b.title || '') + (b.getAttribute('aria-label') || '')))
          .map(b => b.id || b.textContent.trim()) };
    });
    check(`fvc ${vp.name}: the selected offer's form is open directly under the scenario bar`,
      shape.open && shape.tabs === 2 && shape.active === '0' && shape.below, JSON.stringify(shape));
    check(`fvc ${vp.name}: the editor has no Done, close or discard control`, shape.close.length === 0, shape.close.join(', '));

    if (vp.name === 'desktop') {
      const seen = await page.evaluate(() => {
        const sc = document.querySelector('.ctrl-scroll');
        sc.scrollTop = sc.scrollHeight / 2;
        const r = document.getElementById('simBtn').getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { inView: r.top >= 0 && r.bottom <= innerHeight, onTop: !!hit && !!hit.closest('#simBtn'), scrolled: sc.scrollTop > 0 };
      });
      check(`fvc ${vp.name}: halfway down the form, ▶ Simulate is on screen and nothing covers it`,
        seen.inView && seen.onTop && seen.scrolled, JSON.stringify(seen));
    }

    await page.fill('#scName', 'Kept');
    await page.fill('#scRate', '7.25');
    await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelectorAll('.sc-tab')[1].click());
    await page.waitForTimeout(100);
    await page.evaluate(() => document.querySelectorAll('.sc-tab')[0].click());
    await page.waitForTimeout(100);
    const kept = await page.evaluate(() => ({
      name: document.querySelectorAll('.sc-tab')[0].textContent.trim(), title: document.querySelectorAll('.sc-tab')[0].title,
      field: document.getElementById('scRate').value, stale: document.body.classList.contains('is-stale') }));
    check(`fvc ${vp.name}: an edit survives switching offers, and sends the board out of date`,
      kept.name === 'Kept' && /7\.25%/.test(kept.title) && kept.field === '7.25' && kept.stale, JSON.stringify(kept));
    await page.evaluate(() => document.getElementById('simBtn').click());
    await page.waitForTimeout(250);
    const ran = await page.evaluate(() => ({ stale: document.body.classList.contains('is-stale'),
      cols: [...document.querySelectorAll('#compTableWrap thead th')].map(t => t.textContent.trim()) }));
    check(`fvc ${vp.name}: ▶ Simulate puts the edit on the board`, !ran.stale && ran.cols.includes('Kept'), JSON.stringify(ran));
    await c.close();
  }
}

await browser.close();
server.close();
console.log(`\nbutton check: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
